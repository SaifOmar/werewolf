import { useState, useEffect, useRef, useCallback, type ComponentType } from "react";
import { useParams, useNavigate } from "react-router-dom";


import ActionComplete from "../components/roles/ActionComplete";
import WerewolfAction from "../components/roles/WerewolfAction";
import MinionAction from "../components/roles/MinionAction";
import CloneAction from "../components/roles/CloneAction";
import SeerAction from "../components/roles/SeerAction";
import MasonAction from "../components/roles/MasonAction";
import RobberAction from "../components/roles/RobberAction";
import TroublemakerAction from "../components/roles/TroublemakerAction";
import DrunkAction from "../components/roles/DrunkAction";
import InsomniacAction from "../components/roles/InsomniacAction";
import JokerAction from "../components/roles/JokerAction";
import WarlockAction from "../components/roles/WarlockAction";
import OracleAction from "../components/roles/OracleAction";
import NightRoleProgress from "../components/roles/NightRoleProgress";
// import VoiceChat from "../components/VoiceChat";
import "./NightPhase.css";

import { useGameStore } from "../store/gameStore";
import { gameActions } from "../store/sockets";

// ===== TYPES =====

interface CloneResult {
  clonedRole: string;
  clonedRoleTeam: string;
  needsSecondAction: boolean;
  autoResult: { message: string } | null;
  groundCards: Array<{ id: string; label: string }> | null;
  otherPlayers: Array<{ id: string; name: string }> | null;
  message: string;
}

// ===== ROLE ACTION COMPONENT MAP =====

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ROLE_COMPONENTS: Record<string, ComponentType<any>> = {
  werewolf: WerewolfAction,
  minion: MinionAction,
  clone: CloneAction,
  seer: SeerAction,
  mason: MasonAction,
  robber: RobberAction,
  troublemaker: TroublemakerAction,
  drunk: DrunkAction,
  insomniac: InsomniacAction,
  joker: JokerAction,
  warlock: WarlockAction,
  oracle: OracleAction,
};

// Roles that show their action component in the "done" state
const ROLES_WITH_PERSISTENT_ACTION = new Set(["werewolf", "minion", "seer", "mason", "robber", "troublemaker", "drunk", "joker", "clone", "insomniac", "warlock", "oracle"]);
// ===== HELPERS =====

// ===== COMPONENT =====

function NightPhase() {
  const { gameCode } = useParams();
  const navigate = useNavigate();

  const playerId = useGameStore((s) => s.playerId) || "";
  const hasAlreadyActed = useGameStore((s) => s.hasPerformedAction);
  const roleQueue = useGameStore((s) => s.roleQueue);
  const storeGroundCards = useGameStore((s) => s.groundCards);
  const storePlayers = useGameStore((s) => s.players);
  const storeInitialActiveRole = useGameStore((s) => s.initialActiveRole);
  const currentActiveRoleStartedAt = useGameStore((s) => s.currentActiveRoleStartedAt);
  const storeLastActionResult = useGameStore((s) => s.lastActionResult);
  const myRole = useGameStore((s) => s.originalRole) || useGameStore((s) => s.roleName) || "";

  const [showSplash, setShowSplash] = useState(!hasAlreadyActed);
  const [actionResult, setActionResult] = useState<Record<string, unknown> | null>(hasAlreadyActed ? storeLastActionResult : null);
  const [groundCards, setGroundCards] = useState<Array<{ id: string; label: string }>>(storeGroundCards || []);
  const [roleTimer, setRoleTimer] = useState<number>(0);

  // Phase info modal
  const [showPhaseInfo, setShowPhaseInfo] = useState(false);

  // Clone two-phase state
  const cloneResult = (myRole.toLowerCase() === "clone" && storeLastActionResult && "clonedRole" in storeLastActionResult ? storeLastActionResult as unknown as CloneResult : null);
  const awaitingCloneResultRef = useRef(false);

  // Queue-level tracking
  const [activeRole, setActiveRole] = useState<string>(storeInitialActiveRole || "");
  const [queueTimer, setQueueTimer] = useState<number>(0);

  // Derive isMyTurn from current state (no useState needed)
  const isMyTurn = !hasAlreadyActed &&
    storeInitialActiveRole?.toLowerCase() === myRole.toLowerCase();

  // Splash screen timer — dismiss immediately when it becomes our turn so it never eats our timer
  useEffect(() => {
    if (!showSplash) return;
    if (isMyTurn) {
      setShowSplash(false);
      return;
    }
    const timer = setTimeout(() => {
      setShowSplash(false);
    }, 1500);
    return () => clearTimeout(timer);
  }, [showSplash, isMyTurn]);

  // Sync active role from store
  useEffect(() => {
    if (storeInitialActiveRole) setActiveRole(storeInitialActiveRole);
  }, [storeInitialActiveRole]);

  // Sync ground cards from store
  useEffect(() => {
    if (storeGroundCards) setGroundCards(storeGroundCards);
  }, [storeGroundCards]);

  // Sync action result from store (for rejoin)
  useEffect(() => {
    if (hasAlreadyActed && storeLastActionResult) {
      setActionResult(storeLastActionResult);
    }
  }, [hasAlreadyActed, storeLastActionResult]);

  // Per-role countdown timer from currentActiveRoleStartedAt
  useEffect(() => {
    if (!currentActiveRoleStartedAt || !storeInitialActiveRole) {
      setRoleTimer(0);
      setQueueTimer(0);
      return;
    }
    const seconds = roleQueue.find(r => r.roleName.toLowerCase() === storeInitialActiveRole.toLowerCase())?.seconds ?? 10;
    const tick = () => {
      const elapsed = Math.floor(Math.max(0, Date.now() - currentActiveRoleStartedAt) / 1000);
      const remaining = Math.max(seconds - elapsed, 0);
      setRoleTimer(remaining);
      setQueueTimer(remaining);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [currentActiveRoleStartedAt, storeInitialActiveRole, roleQueue]);

  // ===== HANDLERS =====

  const handleAction = useCallback(
    (action: Record<string, unknown>) => {
      gameActions.performAction({ gameCode: gameCode!, playerId, action });
    },
    [gameCode, playerId],
  );

  const handleCloneFirstAction = useCallback(
    (action: Record<string, unknown>) => {
      awaitingCloneResultRef.current = true;
      gameActions.performAction({ gameCode: gameCode!, playerId, action });
    },
    [gameCode, playerId],
  );

  // ===== RENDER HELPERS =====

  const renderActionComponent = () => {
    const roleLower = myRole.toLowerCase();
    const Component = ROLE_COMPONENTS[roleLower];
    if (!Component) return null;

    const locked = !isMyTurn && !hasAlreadyActed;
    const baseProps = { onAction: handleAction, locked };

    switch (roleLower) {
      case "werewolf":
        return <Component {...baseProps} playerId={playerId} players={storePlayers} groundCards={groundCards} actionResult={actionResult} />;
      case "minion":
        return <Component {...baseProps} playerId={playerId} players={storePlayers} actionResult={actionResult} />;
      case "clone":
        return <Component {...baseProps} playerId={playerId} players={storePlayers} groundCards={groundCards} onCloneFirstAction={handleCloneFirstAction} cloneResult={cloneResult} actionResult={actionResult} />;
      case "seer":
        return <Component {...baseProps} playerId={playerId} players={storePlayers} groundCards={groundCards} actionResult={actionResult} />;
      case "mason":
        return <Component {...baseProps} playerId={playerId} players={storePlayers} actionResult={actionResult} />;
      case "robber":
        return <Component {...baseProps} playerId={playerId} players={storePlayers} actionResult={actionResult} />;
      case "troublemaker":
        return <Component {...baseProps} playerId={playerId} players={storePlayers} actionResult={actionResult} />;
      case "drunk":
        return <Component {...baseProps} playerId={playerId} players={storePlayers} groundCards={groundCards} actionResult={actionResult} />;
      case "joker":
        return <Component {...baseProps} playerId={playerId} players={storePlayers} groundCards={groundCards} actionResult={actionResult} />;
      case "insomniac":
        return <Component {...baseProps} actionResult={actionResult} />;
      case "warlock":
        return <Component {...baseProps} playerId={playerId} players={storePlayers} groundCards={groundCards} actionResult={actionResult} />;
      case "oracle":
        return <Component {...baseProps} actionResult={actionResult} />;
      default:
        return <Component {...baseProps} />;
    }
  };

  const roleMaxSeconds = roleQueue.find(r => r.roleName === storeInitialActiveRole)?.seconds ?? 10;
  const timerFraction = roleMaxSeconds > 0 ? roleTimer / roleMaxSeconds : 0;
  const isUrgent = roleTimer <= 5;

  // Determine if this role uses a persistent action component (visual post-action state)
  const roleLower = myRole.toLowerCase();
  const hasPersistentAction = ROLES_WITH_PERSISTENT_ACTION.has(roleLower);

  const showActionComponent = isMyTurn || hasAlreadyActed || hasPersistentAction;
  const showGenericResult = hasAlreadyActed && actionResult && !hasPersistentAction;

  // ===== RENDER =====

  return (
    <div className="np-page">
      <div className="np-vignette" />

      {/* ===== SPLASH SCREEN ===== */}
      {showSplash && (
        <div className="np-splash">
          <div className="np-splash-content">
            <span className="np-splash-text">LET THE NIGHT BEGIN</span>
          </div>
        </div>
      )}

      {/* ===== MAIN CONTENT (hidden during splash) ===== */}
      {!showSplash && (
        <>
          {/* Header — moon removed, divider kept */}
          <div className="np-header">
            <div className="np-header-inner">
              <h1 className="np-phase-title">NIGHT PHASE</h1>
              <div className="np-header-divider" />
              <p className="np-role-label">{myRole ? myRole.toUpperCase() : "UNKNOWN"}</p>
            </div>
            <button className="np-info-btn" onClick={() => setShowPhaseInfo(true)} aria-label="Phase info">
              !
            </button>
          </div>

          {/* Timer bar — only when it's your turn */}
          {isMyTurn && roleTimer > 0 && (
            <div className="np-timer">
              <div className="np-timer-track">
                <div className={`np-timer-fill ${isUrgent ? "np-timer-fill--urgent" : "np-timer-fill--normal"}`} style={{ transform: `scaleX(${timerFraction})` }} />
              </div>
              <span className={`np-timer-text ${isUrgent ? "np-timer-text--urgent" : "np-timer-text--normal"}`}>{roleTimer}s</span>
            </div>
          )}

          {/* Content */}
          <div className="np-content">
            {showActionComponent ? (
              <div className="np-content-inner">
                <div className="np-action-enter">{renderActionComponent()}</div>
                {roleQueue.length > 0 && (
                  <div className="np-progress-below">
                    <NightRoleProgress roleQueue={roleQueue} activeRole={activeRole} timer={queueTimer} myRole={myRole} />
                  </div>
                )}
              </div>
            ) : (
              <div className="np-waiting-layout">
                {showGenericResult && (
                  <div className="np-result-section">
                    <ActionComplete result={actionResult} />
                  </div>
                )}
                {roleQueue.length > 0 && <NightRoleProgress roleQueue={roleQueue} activeRole={activeRole} timer={queueTimer} myRole={myRole} />}
              </div>
            )}
          </div>
        </>
      )}

      {/* ===== PHASE INFO MODAL ===== */}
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
              <p className="np-phase-flavor">The village sleeps. Roles wake one by one to perform their secret actions.</p>

              <div className="np-phase-item">
                <div>
                  <span className="np-phase-item-title">YOUR ACTION</span>
                  <p className="np-phase-item-desc">When it's your turn, perform your role's unique ability. Each role has a limited time window to act before the game auto-performs for you.</p>
                </div>
              </div>

              <div className="np-phase-item">
                <div>
                  <span className="np-phase-item-title">PLAYER CIRCLE</span>
                  <p className="np-phase-item-desc">All other players' cards are spread around you face-down. Tap on them to interact based on your role's ability.</p>
                </div>
              </div>

              <div className="np-phase-item">
                <div>
                  <span className="np-phase-item-title">ACTIVE ROLE TRACKER</span>
                  <p className="np-phase-item-desc">The face-up card at the bottom shows which role is currently acting. Roles are called in a fixed order from Werewolf to Joker.</p>
                </div>
              </div>

              <div className="np-phase-item">
                <div>
                  <span className="np-phase-item-title">ROLE DETAILS</span>
                  <p className="np-phase-item-desc">Tap the face-up active role card to open a detail view and check what that role's ability does.</p>
                </div>
              </div>

              <div className="np-phase-item">
                <div>
                  <span className="np-phase-item-title">TIMER</span>
                  <p className="np-phase-item-desc">When it's your turn a timer bar appears at the top. If time runs out, the game picks a random valid action for you.</p>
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

      {/* Leave button */}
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
