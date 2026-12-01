import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useGameStore } from "../store/gameStore";
import { gameActions } from "../store/sockets";
import LeaveConfirmModal from "../components/LeaveConfirmModal";

// import VoiceChat from "../components/VoiceChat";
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
  const { gameCode } = useParams();

  const navigate = useNavigate();

  const playerId = useGameStore((s) => s.playerId) || "";
  const isHost = useGameStore((s) => s.isHost);
  const winners = useGameStore((s) => s.winners) || "";
  const isDraw = useGameStore((s) => s.isDraw);
  const eliminatedPlayerId = useGameStore((s) => s.eliminatedPlayerId);
  const votes = useGameStore((s) => s.votes);
  const playerRoles = useGameStore((s) => s.playerRoles);
  const actionHistory = useGameStore((s) => s.actionHistory);
  const reset = useGameStore((s) => s.reset);

  const [showVotes, setShowVotes] = useState(false);
  const [showSequence, setShowSequence] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [restartError, setRestartError] = useState(false);
  const restartTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);

  useEffect(() => () => { if (restartTimeout.current) clearTimeout(restartTimeout.current); }, []);

  const handleRestart = () => {
    setRestarting(true);
    setRestartError(false);
    gameActions.restartGame({ gameCode: gameCode!, playerId });
    restartTimeout.current = setTimeout(() => { setRestarting(false); setRestartError(true); }, 8000);
  };

  const isLoading = !winners && !isDraw;
  const isNoWerewolfVote = !isLoading && !isDraw && !eliminatedPlayerId;
  const mostVotedPlayer = eliminatedPlayerId ? playerRoles.find((p) => p.playerId === eliminatedPlayerId) : null;
  const myRole = playerRoles.find((p) => p.playerId === playerId);

  const didIWin = () => {
    if (!myRole) return false;
    const myTeam = getTeam(myRole.role);
    return winners === myTeam;
  };

  const winnerLabel = () => {
    switch (winners) {
      case "villain":
        return "Werewolves Win";
      case "village":
        return "Village Wins";
      case "neutral":
        return "Joker Wins";
      default:
        return winners;
    }
  };

  const getPlayerName = (id: string) => {
    if (id === "noWerewolf" || id === "No Werewolf") return "No Werewolf";
    const p = playerRoles.find((pr) => pr.playerId === id);
    return p?.name || id;
  };

  return (
    <div className="res-page">
      <div className="res-vignette" />
      <div className="res-content">
        {isLoading ? <div className="res-banner"><h1 className="res-winner-text">LOADING RESULTS...</h1></div> : <>
        {/* Winner banner */}
        <div className="res-banner">
          <h1 className={`res-winner-text ${getWinnerColorClass(winners)}`}>{winnerLabel()}</h1>
          <p className="res-personal-result">{didIWin() ? "You won" : "You lost"}</p>
        </div>

        {/* Eliminated / Draw / No Werewolf */}
        {isDraw ? (
          <div className="res-eliminated">
            <p className="res-eliminated-label">VOTE RESULT</p>
            <p className="res-eliminated-name">Draw</p>
            <p className="res-eliminated-role res-color--neutral">No one was eliminated</p>
          </div>
        ) : isNoWerewolfVote ? (
          <div className="res-eliminated">
            <p className="res-eliminated-label">VILLAGE DECISION</p>
            <p className="res-eliminated-name">No Werewolf</p>
            <p className="res-eliminated-role res-color--neutral">The village believes all werewolves are on the ground</p>
          </div>
        ) : (
          mostVotedPlayer && (
            <div className="res-eliminated">
              <p className="res-eliminated-label">ELIMINATED</p>
              <p className="res-eliminated-name">{mostVotedPlayer.name}</p>
              <p className={`res-eliminated-role ${getColorClass(mostVotedPlayer.role)}`}>{mostVotedPlayer.role}</p>
            </div>
          )
        )}

        {/* All roles */}
        <div className="res-section">
          <div className="res-role-list">
            {playerRoles.map((p) => (
              <div key={p.playerId} className="res-role-row">
                <span className="res-role-name">{p.name}</span>
                <span className={`res-role-value ${getColorClass(p.role)}`}>{p.role}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Game sequence */}
        {actionHistory.length > 0 && (
          <div className="res-section">
            <button className="res-toggle-btn" onClick={() => setShowSequence(!showSequence)}>
              <span>{showSequence ? "HIDE" : "SHOW"} NIGHT SEQUENCE</span>
              <span className="res-toggle-arrow">{showSequence ? "▲" : "▼"}</span>
            </button>
            {showSequence && (
              <div className="res-sequence-list">
                {actionHistory.map((item, i) => (
                  <div key={i} className="res-sequence-row" style={{ animationDelay: `${i * 0.05}s` }}>
                    <div className="res-sequence-marker">
                      <span className="res-sequence-dot" />
                      {i < actionHistory.length - 1 && <span className="res-sequence-line" />}
                    </div>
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
            )}
          </div>
        )}

        {/* Vote breakdown */}
        <div className="res-section">
          <button className="res-toggle-btn" onClick={() => setShowVotes(!showVotes)}>
            <span>{showVotes ? "HIDE" : "SHOW"} VOTE DETAILS</span>
            <span className="res-toggle-arrow">{showVotes ? "▲" : "▼"}</span>
          </button>
          {showVotes && (
            <div className="res-vote-list">
              {votes.map((v, i) => (
                <div key={i} className="res-vote-row">
                  <span className="res-voter-name">{getPlayerName(v.voter)}</span>
                  <span className="res-arrow">→</span>
                  <span className="res-voted-name">{getPlayerName(v.vote)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="res-actions">
          {isHost && (
            <button className="res-restart-btn" onClick={handleRestart} disabled={restarting}>
              {restarting ? "RESTARTING..." : "PLAY AGAIN"}
            </button>
          )}
          {restartError && <p role="alert">Restart failed. Please try again.</p>}
          <button
            className="res-home-btn"
            onClick={() => setShowLeaveConfirm(true)}
          >
            BACK TO HOME
          </button>
        </div>
        </>}
      </div>
      {showLeaveConfirm && <LeaveConfirmModal onCancel={() => setShowLeaveConfirm(false)} onConfirm={() => { gameActions.leaveGame({ gameCode: gameCode!, playerId }); reset(); navigate("/"); }} />}
    </div>
  );
}

export default Results;
