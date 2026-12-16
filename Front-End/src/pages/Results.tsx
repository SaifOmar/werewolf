import { useState, useEffect, useRef, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import VillageCanvas from "../components/VillageCanvas";
import { buildReplaySteps } from "../village/resultsReplay";
import { useGameStore } from "../store/gameStore";
import { gameActions } from "../store/sockets";
import { sandboxController } from "../sandbox/sandboxController";
import { soundEngine } from "../utils/soundEngine";
import LeaveConfirmModal from "../components/LeaveConfirmModal";
import "./Results.css";

function getTeam(role: string): string {
  const villains = ["werewolf", "minion"];
  if (villains.includes(role.toLowerCase())) return "villain";
  if (role.toLowerCase() === "joker") return "neutral";
  return "village";
}

function getColorClass(role: string): string {
  const team = getTeam(role);
  if (team === "villain") return "res-color--villain";
  if (team === "neutral") return "res-color--neutral";
  return "res-color--village";
}

function getWinnerColorClass(winners: string): string {
  if (winners === "villain") return "res-color--villain";
  if (winners === "neutral") return "res-color--neutral";
  return "res-color--village";
}

function Results() {
  const { gameCode: routeGameCode } = useParams();
  const navigate = useNavigate();

  const storeGameCode = useGameStore((s) => s.gameCode);
  const gameCode = routeGameCode || storeGameCode || "";
  const playerId = useGameStore((s) => s.playerId) || "";
  const sandboxMode = useGameStore((s) => s.sandboxMode);
  const isHost = useGameStore((s) => s.isHost);
  const storePlayers = useGameStore((s) => s.players);
  const winners = useGameStore((s) => s.winners) || "";
  const isDraw = useGameStore((s) => s.isDraw);
  const eliminatedPlayerId = useGameStore((s) => s.eliminatedPlayerId);
  const votes = useGameStore((s) => s.votes);
  const playerRoles = useGameStore((s) => s.playerRoles);
  const actionHistory = useGameStore((s) => s.actionHistory);
  const reset = useGameStore((s) => s.reset);

  const [detailsOpen, setDetailsOpen] = useState(false);
  const [replayIndex, setReplayIndex] = useState<number | null>(null);
  const [restarting, setRestarting] = useState(false);
  const [restartError, setRestartError] = useState(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const restartTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (restartTimeout.current) clearTimeout(restartTimeout.current);
  }, []);

  const replaySteps = useMemo(
    () => buildReplaySteps(actionHistory, storePlayers),
    [actionHistory, storePlayers],
  );

  useEffect(() => {
    if (replayIndex === null) return;
    const timer = setTimeout(() => {
      setReplayIndex((idx) => {
        if (idx === null) return null;
        return idx + 1 < replaySteps.length ? idx + 1 : null;
      });
    }, 1900);
    return () => clearTimeout(timer);
  }, [replayIndex, replaySteps.length]);

  const activeReplayStep = replayIndex !== null ? replaySteps[replayIndex] ?? null : null;

  const resultsState = useMemo(
    () => ({
      playerRoles,
      votes,
      eliminatedPlayerId,
      isDraw,
      winners,
      replayStep: activeReplayStep,
    }),
    [playerRoles, votes, eliminatedPlayerId, isDraw, winners, activeReplayStep],
  );

  const handleRestart = () => {
    soundEngine.playClick();
    if (sandboxMode) {
      sandboxController.start({ allReady: true });
      return;
    }
    setRestarting(true);
    setRestartError(false);
    gameActions.restartGame({ gameCode: gameCode!, playerId });
    restartTimeout.current = setTimeout(() => {
      setRestarting(false);
      setRestartError(true);
    }, 8000);
  };

  const isLoading = !winners && !isDraw;
  const isNoWerewolfVote = !isLoading && !isDraw && !eliminatedPlayerId;
  const mostVotedPlayer = eliminatedPlayerId ? playerRoles.find((p) => p.playerId === eliminatedPlayerId) : null;
  const myRole = playerRoles.find((p) => p.playerId === playerId);
  const didIWin = myRole ? winners === getTeam(myRole.role) : false;

  useEffect(() => {
    if (!isLoading) {
      soundEngine.playResults(didIWin);
    }
  }, [isLoading, didIWin]);

  const winnerLabel =
    winners === "villain"
      ? "Werewolves Win"
      : winners === "village"
        ? "Village Wins"
        : winners === "neutral"
          ? "Joker Wins"
          : winners;

  const getPlayerName = (id: string) => {
    if (id === "noWerewolf" || id === "No Werewolf") return "No Werewolf";
    return playerRoles.find((pr) => pr.playerId === id)?.name || id;
  };

  return (
    <div className="res-page res-page--village">
      <VillageCanvas
        gameCode={gameCode || ""}
        localPlayerId={playerId}
        mode="results"
        players={storePlayers}
        resultsState={resultsState}
      />
      <div className="res-vignette" />

      <div className="res-hud-top">
        {isLoading ? (
          <div className="res-hud-banner">
            <h1 className="res-hud-winner">LOADING RESULTS...</h1>
          </div>
        ) : (
          <div className="res-hud-banner">
            <div className="res-hud-headline">
              <h1 className={`res-hud-winner ${getWinnerColorClass(winners)}`}>{winnerLabel}</h1>
              <span className="res-hud-outcome">{didIWin ? "YOU WON" : "YOU LOST"}</span>
            </div>
            <div className="res-hud-sub">
              {isDraw ? (
                <span>Draw — No one was eliminated</span>
              ) : isNoWerewolfVote ? (
                <span>Village voted No Werewolf</span>
              ) : mostVotedPlayer ? (
                <span>
                  Eliminated: <strong>{mostVotedPlayer.name}</strong> (
                  <span className={getColorClass(mostVotedPlayer.role)}>{mostVotedPlayer.role}</span>)
                </span>
              ) : null}
            </div>
          </div>
        )}

        {activeReplayStep && (
          <div className="res-replay-caption">
            <span className="res-replay-step-count">
              NIGHT REPLAY {(replayIndex ?? 0) + 1}/{replaySteps.length}
            </span>
            <span>{activeReplayStep.caption}</span>
          </div>
        )}

        {detailsOpen && !isLoading && (
          <div className="res-hud-drawer">
            <div className="res-hud-drawer-section">
              <span className="res-hud-drawer-label">FINAL ROLES</span>
              <div className="res-role-list">
                {playerRoles.map((p) => (
                  <div key={p.playerId} className="res-role-row">
                    <span className="res-role-name">{p.name}</span>
                    <span className={`res-role-value ${getColorClass(p.role)}`}>{p.role}</span>
                  </div>
                ))}
              </div>
            </div>

            {votes.length > 0 && (
              <div className="res-hud-drawer-section">
                <span className="res-hud-drawer-label">VOTES</span>
                <div className="res-vote-list">
                  {votes.map((v, i) => (
                    <div key={i} className="res-vote-row">
                      <span className="res-voter-name">{getPlayerName(v.voter)}</span>
                      <span className="res-arrow">→</span>
                      <span className="res-voted-name">{getPlayerName(v.vote)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {actionHistory.length > 0 && (
              <div className="res-hud-drawer-section">
                <span className="res-hud-drawer-label">NIGHT LOG</span>
                <div className="res-sequence-list">
                  {actionHistory.map((item, i) => (
                    <div key={i} className="res-sequence-row">
                      <div className="res-sequence-body">
                        <div className="res-sequence-header">
                          <span className={`res-sequence-role ${getColorClass(item.role)}`}>{item.role}</span>
                          <span className="res-sequence-separator">—</span>
                          <span className="res-sequence-player">{item.playerName}</span>
                        </div>
                        <p className="res-sequence-desc">{item.description}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {!isLoading && (
        <div className="res-hud-bottom">
          <div className="res-hud-actions">
            {replaySteps.length > 0 && (
              <button
                className={`res-hud-btn${activeReplayStep ? " res-hud-btn--active" : ""}`}
                onClick={() => {
                  setDetailsOpen(false);
                  setReplayIndex((idx) => (idx === null ? 0 : null));
                }}
              >
                {activeReplayStep ? "STOP REPLAY" : "REPLAY NIGHT"}
              </button>
            )}
            <button
              className={`res-hud-btn${detailsOpen ? " res-hud-btn--active" : ""}`}
              onClick={() => setDetailsOpen((o) => !o)}
            >
              {detailsOpen ? "HIDE DETAILS" : "DETAILS"}
            </button>
            {isHost && (
              <button className="res-hud-btn res-hud-btn--primary" onClick={handleRestart} disabled={restarting}>
                {restarting ? "RESTARTING..." : "PLAY AGAIN"}
              </button>
            )}
            <button className="res-hud-btn res-hud-btn--leave" onClick={() => setShowLeaveConfirm(true)}>
              HOME
            </button>
          </div>
          {restartError && (
            <p className="res-hud-error" role="alert">
              Restart failed. Please try again.
            </p>
          )}
        </div>
      )}

      {showLeaveConfirm && (
        <LeaveConfirmModal
          onCancel={() => setShowLeaveConfirm(false)}
          onConfirm={() => {
            if (sandboxMode) {
              sandboxController.stop();
            } else {
              gameActions.leaveGame({ gameCode: gameCode!, playerId });
              reset();
            }
            navigate("/");
          }}
        />
      )}
    </div>
  );
}

export default Results;
