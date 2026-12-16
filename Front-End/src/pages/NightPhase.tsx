import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import VillageCanvas from "../components/VillageCanvas";
import {
  CardTableRitual,
  RitualRevealOverlay,
  RoleCardPeekModal,
  SuspectPinboard,
} from "../components/NightRitualOverlays";
import { buildNightChoreographyCue } from "../village/nightChoreography";
import {
  buildCardTableAction,
  buildNightInteractables,
  formatNightResultBanner,
  getEffectiveNightRole,
  getNightObjectiveText,
  getRoleAccentColor,
  resolveInteractableAction,
} from "../village/nightInteractables";
import type { CardTableMode, NightInteractable } from "../village/types";
import { useGameStore } from "../store/gameStore";
import { gameActions } from "../store/sockets";
import { sandboxController } from "../sandbox/sandboxController";
import { soundEngine } from "../utils/soundEngine";
import "./NightPhase.css";

const playRoleActionSfx = (role: string) => {
  switch (role.toLowerCase()) {
    case "werewolf":
      soundEngine.playHowl();
      break;
    case "seer":
    case "oracle":
    case "mason":
    case "minion":
      soundEngine.playMystic();
      break;
    case "robber":
    case "troublemaker":
    case "drunk":
      soundEngine.playSwap();
      break;
    case "warlock":
    case "clone":
      soundEngine.playHex();
      break;
    default:
      soundEngine.playCardFlip();
      break;
  }
};

function NightPhase() {
  const { gameCode: routeGameCode } = useParams();
  const navigate = useNavigate();

  const storeGameCode = useGameStore((s) => s.gameCode);
  const gameCode = routeGameCode || storeGameCode || "";
  const playerId = useGameStore((s) => s.playerId) || "";
  const sandboxMode = useGameStore((s) => s.sandboxMode);
  const hasAlreadyActed = useGameStore((s) => s.hasPerformedAction);
  const roleQueue = useGameStore((s) => s.roleQueue);
  const storeGroundCards = useGameStore((s) => s.groundCards);
  const storePlayers = useGameStore((s) => s.players);
  const activeRole = useGameStore((s) => s.initialActiveRole) || "";
  const currentActiveRoleStartedAt = useGameStore((s) => s.currentActiveRoleStartedAt);
  const storeLastActionResult = useGameStore((s) => s.lastActionResult);
  const myRole = useGameStore((s) => s.originalRole || s.roleName || "");
  const suspectTags = useGameStore((s) => s.suspectTags);
  const setSuspectTag = useGameStore((s) => s.setSuspectTag);
  const clearSuspectTags = useGameStore((s) => s.clearSuspectTags);

  const [showSplash, setShowSplash] = useState(!hasAlreadyActed && !sandboxMode);
  const [roleTimer, setRoleTimer] = useState<number>(0);
  const [showPhaseInfo, setShowPhaseInfo] = useState(false);
  const [submittedState, setSubmittedState] = useState<{
    role: string;
    startedAt: number | null;
    action: Record<string, unknown>;
  } | null>(null);
  const [selectedState, setSelectedState] = useState<{
    role: string;
    startedAt: number | null;
    ids: string[];
  }>({ role: "", startedAt: null, ids: [] });
  const [cardTableMode, setCardTableMode] = useState<CardTableMode | null>(null);
  const [peekOpen, setPeekOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [dismissedRevealKey, setDismissedRevealKey] = useState<string | null>(null);
  const [wakeBannerRole, setWakeBannerRole] = useState<string | null>(null);

  const prevTurnRef = useRef(false);
  const lastHeartbeatSecRef = useRef(-1);

  const cloneResult =
    storeLastActionResult && "clonedRole" in storeLastActionResult
      ? storeLastActionResult
      : null;

  const { effectiveRole, isCloneSecondPhase } = getEffectiveNightRole(myRole, cloneResult);
  const isMyTurn =
    !hasAlreadyActed &&
    (activeRole.toLowerCase() === myRole.toLowerCase() ||
      (activeRole.toLowerCase() === "clone" && isCloneSecondPhase));

  const submittedAction =
    submittedState &&
    (submittedState.role === myRole || isCloneSecondPhase) &&
    (hasAlreadyActed || storeLastActionResult !== null || submittedState.startedAt === currentActiveRoleStartedAt)
      ? submittedState.action
      : null;

  const selectedPlayerIds = useMemo(
    () =>
      selectedState.role === effectiveRole && selectedState.startedAt === currentActiveRoleStartedAt
        ? selectedState.ids
        : [],
    [selectedState, effectiveRole, currentActiveRoleStartedAt],
  );

  const hasSubmittedFinal =
    hasAlreadyActed ||
    (submittedAction !== null && !(isCloneSecondPhase && submittedAction.type === "clone"));
  const resultBanner = useMemo(
    () =>
      formatNightResultBanner({
        role: effectiveRole || myRole,
        actionResult: storeLastActionResult,
        cloneResult,
      }),
    [effectiveRole, myRole, storeLastActionResult, cloneResult],
  );

  const revealKey =
    resultBanner && resultBanner.revealedCards && resultBanner.revealedCards.length > 0
      ? `${myRole}:${resultBanner.title}:${resultBanner.detail}:${resultBanner.revealedCards.join(",")}`
      : null;

  const showRevealOverlay = Boolean(revealKey && dismissedRevealKey !== revealKey);
  const activeCardTableMode = isMyTurn && !hasSubmittedFinal ? cardTableMode : null;
  const canMove = isMyTurn && !hasSubmittedFinal && activeCardTableMode === null && !showRevealOverlay;

  useEffect(() => {
    if (!showSplash) return;
    if (isMyTurn) {
      const immediate = setTimeout(() => setShowSplash(false), 0);
      return () => clearTimeout(immediate);
    }
    const timer = setTimeout(() => setShowSplash(false), 1400);
    return () => clearTimeout(timer);
  }, [showSplash, isMyTurn]);

  useEffect(() => {
    if (isMyTurn && !prevTurnRef.current) {
      soundEngine.playWake();
      prevTurnRef.current = true;
      const showId = window.setTimeout(() => {
        setWakeBannerRole(myRole);
        setDismissedRevealKey(null);
        setNotesOpen(false);
        setPeekOpen(false);
      }, 0);
      const hideId = window.setTimeout(() => setWakeBannerRole(null), 1500);
      return () => {
        window.clearTimeout(showId);
        window.clearTimeout(hideId);
      };
    }
    if (!isMyTurn) {
      prevTurnRef.current = false;
    }
  }, [isMyTurn, myRole]);

  useEffect(() => {
    if (!currentActiveRoleStartedAt || !activeRole) {
      const clear = setTimeout(() => setRoleTimer(0), 0);
      return () => clearTimeout(clear);
    }
    const seconds = roleQueue.find((r) => r.roleName.toLowerCase() === activeRole.toLowerCase())?.seconds ?? 10;
    const tick = () => {
      const elapsed = Math.floor(Math.max(0, Date.now() - currentActiveRoleStartedAt) / 1000);
      setRoleTimer(Math.max(seconds - elapsed, 0));
    };
    const start = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(start);
      clearInterval(id);
    };
  }, [currentActiveRoleStartedAt, activeRole, roleQueue]);

  const activeRoleIndex = roleQueue.findIndex((r) => r.roleName.toLowerCase() === activeRole.toLowerCase());
  const myRoleIndex = roleQueue.findIndex((r) => r.roleName.toLowerCase() === myRole.toLowerCase());
  const wakingSoon =
    !isMyTurn &&
    !hasSubmittedFinal &&
    activeRoleIndex >= 0 &&
    myRoleIndex === activeRoleIndex + 1 &&
    roleTimer > 0 &&
    roleTimer <= 4;

  useEffect(() => {
    const shouldBeat = (isMyTurn && canMove && roleTimer > 0 && roleTimer <= 5) || wakingSoon;
    if (shouldBeat && roleTimer !== lastHeartbeatSecRef.current) {
      lastHeartbeatSecRef.current = roleTimer;
      soundEngine.playHeartbeat();
    }
    if (!shouldBeat) {
      lastHeartbeatSecRef.current = -1;
    }
  }, [isMyTurn, canMove, roleTimer, wakingSoon]);

  const dispatchNightAction = useCallback(
    (action: Record<string, unknown>, roleForSfx: string) => {
      setDismissedRevealKey(null);
      setSubmittedState({ role: myRole, startedAt: currentActiveRoleStartedAt, action });
      playRoleActionSfx(roleForSfx);
      if (sandboxMode) {
        sandboxController.performLocalNightAction(action);
      } else if (gameCode) {
        gameActions.performAction({ gameCode, playerId, action });
      }
    },
    [myRole, currentActiveRoleStartedAt, sandboxMode, gameCode, playerId],
  );

  const interactables = useMemo(
    () =>
      buildNightInteractables({
        role: effectiveRole,
        localPlayerId: playerId,
        players: storePlayers,
        selectedPlayerIds,
        canAct: canMove,
      }),
    [effectiveRole, playerId, storePlayers, selectedPlayerIds, canMove],
  );

  const handleNightInteract = useCallback(
    (target: NightInteractable) => {
      if (!canMove) return;
      const resolved = resolveInteractableAction({
        role: effectiveRole,
        isCloneSecondPhase,
        target,
        selectedPlayerIds,
        groundCards: storeGroundCards,
      });
      if (resolved.openCardTable) {
        soundEngine.playClick();
        setCardTableMode(resolved.openCardTable);
        return;
      }
      if (resolved.nextSelectedPlayerIds) {
        soundEngine.playClick();
        setSelectedState({ role: effectiveRole, startedAt: currentActiveRoleStartedAt, ids: resolved.nextSelectedPlayerIds });
      }
      if (resolved.action) {
        dispatchNightAction(resolved.action, effectiveRole);
      }
    },
    [canMove, effectiveRole, isCloneSecondPhase, selectedPlayerIds, storeGroundCards, currentActiveRoleStartedAt, dispatchNightAction],
  );

  const handleCardTableComplete = useCallback(
    (selectedIds: string[]) => {
      if (!activeCardTableMode) return;
      const action = buildCardTableAction(activeCardTableMode, selectedIds);
      const roleForSfx = effectiveRole;
      setCardTableMode(null);
      if (action) {
        dispatchNightAction(action, roleForSfx);
      }
    },
    [activeCardTableMode, effectiveRole, dispatchNightAction],
  );

  const nightCue = useMemo(
    () =>
      buildNightChoreographyCue({
        role: myRole,
        localPlayerId: playerId,
        players: storePlayers,
        submittedAction,
        actionResult: storeLastActionResult,
        cloneResult,
      }),
    [myRole, playerId, storePlayers, submittedAction, storeLastActionResult, cloneResult],
  );

  const roleAccentColor = useMemo(() => getRoleAccentColor(effectiveRole || myRole), [effectiveRole, myRole]);

  const nightState = useMemo(
    () => ({
      isAwake: isMyTurn,
      canMove,
      interactables,
      cue: nightCue,
      lanternColor: roleAccentColor,
      tetherFromPlayerId: effectiveRole === "troublemaker" ? selectedPlayerIds[0] ?? null : null,
      tetherColor: 0xff8c42,
    }),
    [isMyTurn, canMove, interactables, nightCue, roleAccentColor, effectiveRole, selectedPlayerIds],
  );

  const objectiveText = getNightObjectiveText({
    role: effectiveRole,
    isMyTurn,
    hasActed: hasSubmittedFinal,
    activeRole,
    selectedCount: selectedPlayerIds.length,
    wakingSoon,
  });

  const roleMaxSeconds = roleQueue.find((r) => r.roleName.toLowerCase() === activeRole.toLowerCase())?.seconds ?? 10;
  const timerFraction = roleMaxSeconds > 0 ? roleTimer / roleMaxSeconds : 0;
  const isUrgent = roleTimer <= 5;
  const taggedCount = Object.keys(suspectTags).length;
  const accentHex = `#${roleAccentColor.toString(16).padStart(6, "0")}`;

  return (
    <div className={`np-page np-page--village${wakingSoon ? " np-page--waking" : ""}`}>
      <VillageCanvas
        gameCode={gameCode || ""}
        localPlayerId={playerId}
        mode="night"
        players={storePlayers}
        nightState={nightState}
        onNightInteract={handleNightInteract}
      />
      <div className="np-vignette" />
      {wakingSoon && <div className="np-wake-pulse" />}

      {showSplash && (
        <div className="np-splash">
          <div className="np-splash-content">
            <span className="np-splash-text">LET THE NIGHT BEGIN</span>
          </div>
        </div>
      )}

      {wakeBannerRole && (
        <div className="np-wake-banner" style={{ "--np-accent": accentHex } as React.CSSProperties}>
          <span className="np-wake-kicker">EYES OPEN</span>
          <span className="np-wake-title">{wakeBannerRole.toUpperCase()}</span>
        </div>
      )}

      {!showSplash && (
        <div className="np-hud">
          <div className="np-hud-bar">
            <div className="np-hud-role">
              <span className="np-hud-kicker">YOUR ROLE</span>
              <span className="np-hud-role-name" style={{ color: accentHex }}>
                {(isCloneSecondPhase ? `${myRole} → ${effectiveRole}` : myRole || "UNKNOWN").toUpperCase()}
              </span>
            </div>

            <div className="np-hud-turn">
              <span className={`np-hud-active${isMyTurn ? " np-hud-active--mine" : ""}`}>
                {isMyTurn ? "YOUR TURN" : activeRole ? `${activeRole.toUpperCase()} AWAKE` : "SLEEPING"}
              </span>
              {roleTimer > 0 && (
                <div className="np-hud-timer-row">
                  <div className="np-timer-track">
                    <div
                      className={`np-timer-fill ${isUrgent ? "np-timer-fill--urgent" : "np-timer-fill--normal"}`}
                      style={{ transform: `scaleX(${timerFraction})` }}
                    />
                  </div>
                  <span className={`np-timer-text ${isUrgent ? "np-timer-text--urgent" : "np-timer-text--normal"}`}>
                    {roleTimer}s
                  </span>
                </div>
              )}
            </div>

            <button className="np-info-btn np-info-btn--inline" onClick={() => setShowPhaseInfo(true)} aria-label="Phase info">
              !
            </button>
          </div>

          {roleQueue.length > 0 && (
            <div className="np-queue-strip" aria-label="Night role order">
              {roleQueue.map((item, idx) => {
                const isDone = activeRoleIndex > idx;
                const isCurrent = activeRoleIndex === idx;
                const isMine = item.roleName.toLowerCase() === myRole.toLowerCase();
                return (
                  <div
                    key={item.roleName}
                    className={`np-queue-chip${isCurrent ? " np-queue-chip--active" : ""}${isDone ? " np-queue-chip--done" : ""}${isMine ? " np-queue-chip--mine" : ""}`}
                  >
                    <span className="np-queue-chip-name">{item.roleName}</span>
                    {isDone && <span className="np-queue-chip-mark">✓</span>}
                    {isCurrent && roleTimer > 0 && <span className="np-queue-chip-time">{roleTimer}s</span>}
                    {isMine && !isCurrent && !isDone && <span className="np-queue-chip-dot" />}
                  </div>
                );
              })}
            </div>
          )}

          <div
            className={`np-objective-pill${isMyTurn && canMove ? " np-objective-pill--active" : ""}${wakingSoon ? " np-objective-pill--soon" : ""}`}
          >
            {objectiveText}
          </div>

          {resultBanner && !showRevealOverlay && (
            <button
              type="button"
              className={`np-result-pill${revealKey ? " np-result-pill--clickable" : ""}`}
              onClick={() => {
                if (revealKey) {
                  soundEngine.playClick();
                  setDismissedRevealKey(null);
                }
              }}
            >
              <span className="np-result-pill-title">{resultBanner.title}</span>
              <span className="np-result-pill-detail">{resultBanner.detail}</span>
              {revealKey && <span className="np-result-pill-hint">TAP TO VIEW CARD</span>}
            </button>
          )}
        </div>
      )}

      {!showSplash && (
        <div className="np-dream-tools">
          <button
            type="button"
            className="np-tool-btn"
            onClick={() => {
              soundEngine.playCardFlip();
              setNotesOpen(false);
              setPeekOpen(true);
            }}
          >
            MY CARD
          </button>
          <button
            type="button"
            className={`np-tool-btn${notesOpen ? " np-tool-btn--active" : ""}`}
            onClick={() => {
              soundEngine.playClick();
              setPeekOpen(false);
              setNotesOpen((o) => !o);
            }}
          >
            NOTES{taggedCount > 0 ? ` (${taggedCount})` : ""}
          </button>
        </div>
      )}

      {activeCardTableMode && (
        <CardTableRitual
          mode={activeCardTableMode}
          groundCards={storeGroundCards}
          onComplete={handleCardTableComplete}
          onCancel={() => {
            soundEngine.playClick();
            setCardTableMode(null);
          }}
        />
      )}

      {showRevealOverlay && resultBanner && resultBanner.revealedCards && (
        <RitualRevealOverlay
          title={resultBanner.title}
          detail={resultBanner.detail}
          revealedCards={resultBanner.revealedCards}
          accentColor={resultBanner.accentColor}
          onDismiss={() => {
            soundEngine.playClick();
            setDismissedRevealKey(revealKey);
          }}
        />
      )}

      {peekOpen && myRole && (
        <RoleCardPeekModal
          roleName={isCloneSecondPhase ? effectiveRole : myRole}
          onClose={() => {
            soundEngine.playClick();
            setPeekOpen(false);
          }}
        />
      )}

      {notesOpen && (
        <SuspectPinboard
          players={storePlayers}
          localPlayerId={playerId}
          suspectTags={suspectTags}
          onSelectTag={setSuspectTag}
          onClearAll={clearSuspectTags}
          onClose={() => setNotesOpen(false)}
        />
      )}

      {showPhaseInfo && (
        <div className="np-phase-overlay" onClick={() => setShowPhaseInfo(false)}>
          <div className="np-phase-modal" onClick={(e) => e.stopPropagation()}>
            <div className="np-phase-header">
              <h2 className="np-phase-title-modal">NIGHT PHASE</h2>
              <button className="np-phase-close" onClick={() => setShowPhaseInfo(false)}>
                ✕
              </button>
            </div>
            <div className="np-phase-body">
              <p className="np-phase-flavor">The village sleeps. When your role wakes, tap any glowing target or walk through the dark clearing to perform your secret ritual.</p>

              <div className="np-phase-item">
                <div>
                  <span className="np-phase-item-title">TAP OR WALK IN SECRET</span>
                  <p className="np-phase-item-desc">Tap a glowing villager, landmark, or the Card Table to glide there and trigger your ritual automatically — or roam freely with WASD, thumbstick, or E.</p>
                </div>
              </div>

              <div className="np-phase-item">
                <div>
                  <span className="np-phase-item-title">WHILE SLEEPING</span>
                  <p className="np-phase-item-desc">Open MY CARD to review your identity or tag hunches in NOTES. Your marks appear privately above villagers on your map through Discussion and Vote.</p>
                </div>
              </div>

              <div className="np-phase-item">
                <div>
                  <span className="np-phase-item-title">TIMER</span>
                  <p className="np-phase-item-desc">If time runs out before you act, the game picks a valid action for you automatically.</p>
                </div>
              </div>
            </div>
            <div className="np-phase-footer">
              <button className="np-phase-dismiss" onClick={() => setShowPhaseInfo(false)}>
                GOT IT
              </button>
            </div>
          </div>
        </div>
      )}

      <button
        className="rr-leave-btn"
        onClick={() => {
          if (sandboxMode) {
            sandboxController.stop();
          } else {
            gameActions.leaveGame({ gameCode: gameCode!, playerId });
            useGameStore.getState().reset();
          }
          navigate("/");
        }}
      >
        LEAVE
      </button>
    </div>
  );
}

export default NightPhase;
