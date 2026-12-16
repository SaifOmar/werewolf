import { useState, useEffect, useCallback, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import VillageCanvas from "../components/VillageCanvas";
import { buildNightChoreographyCue } from "../village/nightChoreography";
import {
  buildNightInteractables,
  formatNightResultBanner,
  getEffectiveNightRole,
  getNightObjectiveText,
  resolveInteractableAction,
} from "../village/nightInteractables";
import type { NightInteractable } from "../village/types";
import { useGameStore } from "../store/gameStore";
import { gameActions } from "../store/sockets";
import "./NightPhase.css";

function NightPhase() {
  const { gameCode } = useParams();
  const navigate = useNavigate();

  const playerId = useGameStore((s) => s.playerId) || "";
  const hasAlreadyActed = useGameStore((s) => s.hasPerformedAction);
  const roleQueue = useGameStore((s) => s.roleQueue);
  const storeGroundCards = useGameStore((s) => s.groundCards);
  const storePlayers = useGameStore((s) => s.players);
  const activeRole = useGameStore((s) => s.initialActiveRole) || "";
  const currentActiveRoleStartedAt = useGameStore((s) => s.currentActiveRoleStartedAt);
  const storeLastActionResult = useGameStore((s) => s.lastActionResult);
  const myRole = useGameStore((s) => s.originalRole || s.roleName || "");

  const [showSplash, setShowSplash] = useState(!hasAlreadyActed);
  const [roleTimer, setRoleTimer] = useState<number>(0);
  const [showPhaseInfo, setShowPhaseInfo] = useState(false);
  const [submittedAction, setSubmittedAction] = useState<Record<string, unknown> | null>(null);
  const [selectedPlayerIds, setSelectedPlayerIds] = useState<string[]>([]);

  const cloneResult =
    myRole.toLowerCase() === "clone" && storeLastActionResult && "clonedRole" in storeLastActionResult
      ? storeLastActionResult
      : null;

  const isMyTurn = !hasAlreadyActed && activeRole.toLowerCase() === myRole.toLowerCase();
  const { effectiveRole, isCloneSecondPhase } = getEffectiveNightRole(myRole, cloneResult);
  const hasSubmittedFinal = hasAlreadyActed || (submittedAction !== null && !(myRole.toLowerCase() === "clone" && isCloneSecondPhase && submittedAction.type === "clone"));
  const canMove = isMyTurn && !hasSubmittedFinal;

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
      if (!canMove || !gameCode) return;
      const resolved = resolveInteractableAction({
        role: effectiveRole,
        isCloneSecondPhase,
        target,
        selectedPlayerIds,
        groundCards: storeGroundCards,
      });
      if (resolved.nextSelectedPlayerIds) {
        setSelectedPlayerIds(resolved.nextSelectedPlayerIds);
      }
      if (resolved.action) {
        setSubmittedAction(resolved.action);
        gameActions.performAction({ gameCode, playerId, action: resolved.action });
      }
    },
    [canMove, gameCode, effectiveRole, isCloneSecondPhase, selectedPlayerIds, storeGroundCards, playerId],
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

  const nightState = useMemo(
    () => ({
      isAwake: isMyTurn,
      canMove,
      interactables,
      cue: nightCue,
    }),
    [isMyTurn, canMove, interactables, nightCue],
  );

  const objectiveText = getNightObjectiveText({
    role: effectiveRole,
    isMyTurn,
    hasActed: hasSubmittedFinal,
    activeRole,
    selectedCount: selectedPlayerIds.length,
  });

  const resultBanner = useMemo(
    () =>
      formatNightResultBanner({
        role: effectiveRole || myRole,
        actionResult: storeLastActionResult,
        cloneResult,
      }),
    [effectiveRole, myRole, storeLastActionResult, cloneResult],
  );

  const roleMaxSeconds = roleQueue.find((r) => r.roleName.toLowerCase() === activeRole.toLowerCase())?.seconds ?? 10;
  const activeRoleIndex = roleQueue.findIndex((r) => r.roleName.toLowerCase() === activeRole.toLowerCase());
  const timerFraction = roleMaxSeconds > 0 ? roleTimer / roleMaxSeconds : 0;
  const isUrgent = roleTimer <= 5;

  return (
    <div className="np-page np-page--village">
      <VillageCanvas
        gameCode={gameCode || ""}
        localPlayerId={playerId}
        mode="night"
        players={storePlayers}
        nightState={nightState}
        onNightInteract={handleNightInteract}
      />
      <div className="np-vignette" />

      {showSplash && (
        <div className="np-splash">
          <div className="np-splash-content">
            <span className="np-splash-text">LET THE NIGHT BEGIN</span>
          </div>
        </div>
      )}

      {!showSplash && (
        <div className="np-hud">
          <div className="np-hud-bar">
            <div className="np-hud-role">
              <span className="np-hud-kicker">YOUR ROLE</span>
              <span className="np-hud-role-name">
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

          <div className={`np-objective-pill${isMyTurn && canMove ? " np-objective-pill--active" : ""}`}>
            {objectiveText}
          </div>

          {resultBanner && (
            <div className="np-result-pill">
              <span className="np-result-pill-title">{resultBanner.title}</span>
              <span className="np-result-pill-detail">{resultBanner.detail}</span>
            </div>
          )}
        </div>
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
              <p className="np-phase-flavor">The village sleeps. When your role wakes, move through the dark clearing to perform your secret action.</p>

              <div className="np-phase-item">
                <div>
                  <span className="np-phase-item-title">MOVE IN SECRET</span>
                  <p className="np-phase-item-desc">Walk with WASD, tap-to-walk, or the mobile thumbstick. Other players cannot see you moving at night.</p>
                </div>
              </div>

              <div className="np-phase-item">
                <div>
                  <span className="np-phase-item-title">INTERACT</span>
                  <p className="np-phase-item-desc">Approach a glowing landmark, the center card table, or a sleeping villager, then tap the Action button (or press E).</p>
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
          gameActions.leaveGame({ gameCode: gameCode!, playerId });
          useGameStore.getState().reset();
          navigate("/");
        }}
      >
        LEAVE
      </button>
    </div>
  );
}

export default NightPhase;
