import { useState, useEffect, useRef, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Team } from "@werewolf/shared";
// import VoiceChat from "../components/VoiceChat";
import "./Discussion.css";

import { useGameStore } from "../store/gameStore";
import { gameActions } from "../store/sockets";
import { sandboxController } from "../sandbox/sandboxController";
import { soundEngine } from "../utils/soundEngine";
import { SuspectPinboard } from "../components/NightRitualOverlays";
import LeaveConfirmModal from "../components/LeaveConfirmModal";
import VillageCanvas from "../components/VillageCanvas";

// ===== HELPERS =====

function formatTime(s: number): string {
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function getTimerState(secondsLeft: number): "normal" | "warning" | "urgent" {
  if (secondsLeft <= 30) return "urgent";
  if (secondsLeft <= 60) return "warning";
  return "normal";
}

function getRoleTeam(role: string): Team {
  const villains = ["werewolf", "minion"];
  if (villains.includes(role.toLowerCase())) return Team.Villain;
  if (role.toLowerCase() === "joker") return Team.Neutral;
  return Team.Village;
}

// SVG circle math
const RING_RADIUS = 70;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

// ===== COMPONENT =====

function Discussion() {
  const { gameCode: routeGameCode } = useParams();
  const navigate = useNavigate();

  const storeGameCode = useGameStore((s) => s.gameCode);
  const gameCode = routeGameCode || storeGameCode || "";
  const playerId = useGameStore((s) => s.playerId) || "";
  const sandboxMode = useGameStore((s) => s.sandboxMode);
  const players = useGameStore((s) => s.players);
  const isHost = useGameStore((s) => s.isHost);
  const suspectTags = useGameStore((s) => s.suspectTags);
  const setSuspectTag = useGameStore((s) => s.setSuspectTag);
  const clearSuspectTags = useGameStore((s) => s.clearSuspectTags);
  const totalSeconds = useGameStore((s) => s.timerSeconds) || 360;
  const storeStartedAt = useGameStore((s) => s.startedAt);
  const roleName = useGameStore((s) => s.roleName) || "";
  const actionResult = useGameStore((s) => s.lastActionResult) as { message?: string } | null;

  const fallbackStartedAt = useRef(Date.now());
  const startedAt = storeStartedAt ?? fallbackStartedAt.current;

  const [secondsLeft, setSecondsLeft] = useState(() => {
    const elapsed = Math.floor((Date.now() - startedAt) / 1000);
    return Math.max(totalSeconds - elapsed, 0);
  });
  const [showResult, setShowResult] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [skipping, setSkipping] = useState(false);
  const [showPhaseInfo, setShowPhaseInfo] = useState(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const skipTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // FIX #1: Track whether the component is still mounted
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Timer synced to server timestamp
  useEffect(() => {
    const initialElapsed = Math.floor((Date.now() - startedAt) / 1000);
    const initialRemaining = Math.max(totalSeconds - initialElapsed, 0);
    setSecondsLeft(initialRemaining);

    // FIX #2: Don't start the interval if time is already up
    if (initialRemaining <= 0) return;

    intervalRef.current = setInterval(() => {
      // FIX #1: Guard against setting state on unmounted component
      if (!mountedRef.current) return;
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      const remaining = Math.max(totalSeconds - elapsed, 0);
      setSecondsLeft(remaining);
      if (remaining <= 0 && intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    }, 1000);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [startedAt, totalSeconds]);

  const skipToVote = useCallback(() => {
    if (skipping) return;
    soundEngine.playClick();
    if (sandboxMode) {
      sandboxController.startVote();
      return;
    }
    setSkipping(true);
    gameActions.skipToVote({ gameCode: gameCode!, playerId });
    skipTimeoutRef.current = setTimeout(() => {
      setSkipping(false);
      setSecondsLeft(Math.max(totalSeconds - Math.floor((Date.now() - startedAt) / 1000), 0));
    }, 8000);
  }, [skipping, sandboxMode, gameCode, playerId, totalSeconds, startedAt]);

  useEffect(() => () => { if (skipTimeoutRef.current) clearTimeout(skipTimeoutRef.current); }, []);

  // Derived
  const timerState = getTimerState(secondsLeft);
  const progress = totalSeconds > 0 ? secondsLeft / totalSeconds : 0;
  const dashOffset = RING_CIRCUMFERENCE - progress * RING_CIRCUMFERENCE;
  const roleTeam = roleName ? getRoleTeam(roleName) : Team.Village;

  return (
    <div className="disc-page disc-page--village">
      <VillageCanvas gameCode={gameCode || ""} localPlayerId={playerId} mode="discussion" players={players} />
      <div className="disc-vignette" />

      <div className="disc-hud">
        <div className="disc-hud-bar">
          <div className="disc-hud-timer">
            <div className="disc-timer-ring disc-timer-ring--compact">
              <svg viewBox="0 0 160 160">
                <circle className="disc-ring-bg" cx="80" cy="80" r={RING_RADIUS} />
                <circle className={`disc-ring-progress disc-ring-progress--${timerState}`} cx="80" cy="80" r={RING_RADIUS} strokeDasharray={RING_CIRCUMFERENCE} strokeDashoffset={dashOffset} />
              </svg>
              <span className={`disc-timer-text disc-timer-text--${timerState}`}>{formatTime(secondsLeft)}</span>
            </div>
            <div className="disc-hud-meta">
              <h1 className="disc-title disc-title--compact">DISCUSSION</h1>
              {secondsLeft === 0 && <p className="disc-times-up disc-times-up--compact">Moving to vote...</p>}
            </div>
          </div>

          <div className="disc-hud-actions">
            <button
              className="disc-skip-btn disc-skip-btn--compact"
              onClick={() => {
                soundEngine.playClick();
                setNotesOpen((o) => !o);
              }}
            >
              NOTES{Object.keys(suspectTags).length > 0 ? ` (${Object.keys(suspectTags).length})` : ""}
            </button>
            {isHost && secondsLeft > 0 && (
              <button className="disc-skip-btn disc-skip-btn--compact" onClick={skipToVote} disabled={skipping}>
                {skipping ? "SKIPPING..." : "SKIP TO VOTE"}
              </button>
            )}
            <button className="disc-info-btn disc-info-btn--inline" onClick={() => setShowPhaseInfo(true)} aria-label="Phase info">
              !
            </button>
          </div>
        </div>

        {roleName && (
          <div className="disc-recap disc-recap--floating">
            <button className="disc-recap-toggle" onClick={() => setShowResult(!showResult)}>
              <span>{showResult ? "HIDE" : "SHOW"} NIGHT RECAP</span>
              <span className="disc-recap-arrow">{showResult ? "▲" : "▼"}</span>
            </button>

            {showResult && (
              <div className="disc-recap-content">
                <div className="disc-recap-role">
                  <span className="disc-recap-label">YOUR ROLE</span>
                  <span className={`disc-recap-role-name disc-recap-role-name--${roleTeam}`}>{roleName}</span>
                </div>
                {actionResult?.message && (
                  <div>
                    <span className="disc-recap-label">WHAT HAPPENED</span>
                    <p className="disc-recap-message">{actionResult.message}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Phase info modal */}
      {showPhaseInfo && (
        <div className="disc-phase-overlay" onClick={() => setShowPhaseInfo(false)}>
          <div className="disc-phase-modal" onClick={(e) => e.stopPropagation()}>
            <div className="disc-phase-header">
              <h2 className="disc-phase-title-modal">DISCUSSION</h2>
              <button className="disc-phase-close" onClick={() => setShowPhaseInfo(false)}>
                ✕
              </button>
            </div>
            <div className="disc-phase-body">
              <p className="disc-phase-flavor">The village is awake. Time to find the wolves or throw everyone off your trail.</p>

              <div className="disc-phase-item">
                <div>
                  <span className="disc-phase-item-title">TALK IT OUT</span>
                  <p className="disc-phase-item-desc">This is where everyone discusses, accuses, defends, and bluffs. Use what you learned during the night to figure out who the werewolves are or mislead the village if you are one.</p>
                </div>
              </div>

              <div className="disc-phase-item">
                <div>
                  <span className="disc-phase-item-title">NIGHT RECAP</span>
                  <p className="disc-phase-item-desc">Tap "SHOW NIGHT RECAP" to review your role and what happened during your night action. Only you can see your own recap.</p>
                </div>
              </div>

              <div className="disc-phase-item">
                <div>
                  <span className="disc-phase-item-title">TIMER</span>
                  <p className="disc-phase-item-desc">The circular timer counts down the discussion period. When it hits zero, voting begins automatically. The host can skip to vote early if everyone is ready.</p>
                </div>
              </div>
            </div>
            <div className="disc-phase-footer">
              <button className="disc-phase-dismiss" onClick={() => setShowPhaseInfo(false)}>
                GOT IT
              </button>
            </div>
          </div>
        </div>
      )}

      {notesOpen && (
        <SuspectPinboard
          players={players}
          localPlayerId={playerId}
          suspectTags={suspectTags}
          onSelectTag={setSuspectTag}
          onClearAll={clearSuspectTags}
          onClose={() => setNotesOpen(false)}
        />
      )}

      <button className="rr-leave-btn" onClick={() => setShowLeaveConfirm(true)}>
        LEAVE
      </button>
      {showLeaveConfirm && (
        <LeaveConfirmModal
          onCancel={() => setShowLeaveConfirm(false)}
          onConfirm={() => {
            if (sandboxMode) {
              sandboxController.stop();
            } else {
              gameActions.leaveGame({ gameCode: gameCode!, playerId });
              useGameStore.getState().reset();
            }
            navigate("/");
          }}
        />
      )}
    </div>
  );
}

export default Discussion;
