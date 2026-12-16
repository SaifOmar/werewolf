import { useState, useCallback, useEffect, useRef, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import VillageCanvas from "../components/VillageCanvas";
import { buildVoteInteractables } from "../village/resultsReplay";
import type { NightInteractable } from "../village/types";
import { useGameStore } from "../store/gameStore";
import { gameActions } from "../store/sockets";
import { sandboxController } from "../sandbox/sandboxController";
import { soundEngine } from "../utils/soundEngine";
import { triggerHaptic } from "../utils/haptics";
import LeaveConfirmModal from "../components/LeaveConfirmModal";
import "./Vote.css";

function Vote() {
  const { gameCode: routeGameCode } = useParams();
  const navigate = useNavigate();

  const storeGameCode = useGameStore((s) => s.gameCode);
  const gameCode = routeGameCode || storeGameCode || "";
  const playerId = useGameStore((s) => s.playerId) || "";
  const sandboxMode = useGameStore((s) => s.sandboxMode);
  const isHost = useGameStore((s) => s.isHost);
  const storePlayers = useGameStore((s) => s.players);
  const hasVotedStore = useGameStore((s) => s.hasVoted);
  const setHasVoted = useGameStore((s) => s.setHasVoted);
  const votedForId = useGameStore((s) => s.votedForId);
  const setVotedForId = useGameStore((s) => s.setVotedForId);

  const [localVotedId, setLocalVotedId] = useState<string | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [showForceConfirm, setShowForceConfirm] = useState(false);
  const [forcing, setForcing] = useState(false);
  const forceTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (forceTimeoutRef.current) clearTimeout(forceTimeoutRef.current);
  }, []);

  const resolvedVotedId = votedForId ?? localVotedId;
  const hasVoted = hasVotedStore || localVotedId !== null;
  const canVote = !hasVoted;

  const castVote = useCallback(
    (targetId: string) => {
      if (!canVote || (!gameCode && !sandboxMode)) return;
      soundEngine.playVote();
      triggerHaptic([16, 40, 20]);
      setLocalVotedId(targetId);
      setHasVoted(true);
      setVotedForId(targetId);
      setListOpen(false);
      if (sandboxMode) {
        sandboxController.castLocalVote(targetId);
        return;
      }
      gameActions.vote({ gameCode: gameCode!, playerId, votedPlayerId: targetId });
    },
    [canVote, gameCode, sandboxMode, playerId, setHasVoted, setVotedForId],
  );

  const handleVoteInteract = useCallback(
    (target: NightInteractable) => {
      if (!target.playerId) return;
      castVote(target.playerId);
    },
    [castVote],
  );

  const handleForceVotes = useCallback(() => {
    if (forcing || (!gameCode && !sandboxMode)) return;
    soundEngine.playClick();
    setShowForceConfirm(false);
    if (sandboxMode) {
      sandboxController.forceVotes();
      return;
    }
    setForcing(true);
    gameActions.forceVotes({ gameCode: gameCode!, playerId });
    forceTimeoutRef.current = setTimeout(() => setForcing(false), 3000);
  }, [forcing, gameCode, sandboxMode, playerId]);

  const interactables = useMemo(
    () =>
      buildVoteInteractables({
        players: storePlayers,
        localPlayerId: playerId,
        canVote,
      }),
    [storePlayers, playerId, canVote],
  );

  const voteState = useMemo(
    () => ({
      isAwake: true,
      canMove: canVote,
      interactables,
      cue: null,
      votedTargetId: resolvedVotedId,
    }),
    [canVote, interactables, resolvedVotedId],
  );

  const votedPlayers = new Set(storePlayers.filter((p) => p.hasVoted).map((p) => p.id));
  const totalPlayers = storePlayers.length;
  const totalVoted = votedPlayers.size + (!votedPlayers.has(playerId) && hasVoted ? 1 : 0);
  const missingVotes = Math.max(0, totalPlayers - totalVoted);
  const others = storePlayers.filter((p) => p.id !== playerId);

  const votedLabel =
    resolvedVotedId === "noWerewolf"
      ? "No Werewolf"
      : storePlayers.find((p) => p.id === resolvedVotedId)?.name || "Unknown";

  return (
    <div className="vote-page vote-page--village">
      <VillageCanvas
        gameCode={gameCode || ""}
        localPlayerId={playerId}
        mode="vote"
        players={storePlayers}
        nightState={voteState}
        onNightInteract={handleVoteInteract}
      />
      <div className="vote-vignette" />

      <div className="vote-hud">
        <div className="vote-hud-bar">
          <div className="vote-hud-left">
            <h1 className="vote-hud-title">THE VOTE</h1>
            <span className="vote-hud-count">
              {totalVoted}/{totalPlayers} VOTED
            </span>
          </div>

          <div className="vote-hud-right">
            {canVote && (
              <button
                className={`vote-hud-pill${listOpen ? " vote-hud-pill--open" : ""}`}
                onClick={() => setListOpen((o) => !o)}
              >
                {listOpen ? "HIDE LIST" : "QUICK VOTE"}
              </button>
            )}
            {isHost && missingVotes > 0 && (
              <button
                className="vote-hud-force"
                onClick={() => setShowForceConfirm(true)}
                disabled={forcing}
              >
                {forcing ? "FORCING..." : `FORCE (${missingVotes})`}
              </button>
            )}
          </div>
        </div>

        <div className={`vote-hud-banner${canVote ? " vote-hud-banner--active" : ""}`}>
          {canVote
            ? "Walk to a suspect (or NO WEREWOLF north) to cast your vote."
            : `VERDICT SEALED: ${votedLabel.toUpperCase()} — Waiting for ${missingVotes} player${missingVotes === 1 ? "" : "s"}...`}
        </div>

        {canVote && listOpen && (
          <div className="vote-hud-drawer">
            {others.map((p) => (
              <button key={p.id} className="vote-hud-row" onClick={() => castVote(p.id)}>
                <span>{p.name}</span>
                {votedPlayers.has(p.id) && <span className="vote-voted-badge">VOTED</span>}
              </button>
            ))}
            <button className="vote-hud-row vote-hud-row--nowolf" onClick={() => castVote("noWerewolf")}>
              <span>No Werewolf</span>
              <span className="vote-hud-row-sub">All wolves on ground</span>
            </button>
          </div>
        )}
      </div>

      {showForceConfirm && (
        <div className="vote-force-overlay" onClick={() => setShowForceConfirm(false)}>
          <div className="vote-force-modal" onClick={(e) => e.stopPropagation()}>
            <h3 className="vote-force-modal-title">FORCE VOTES</h3>
            <p className="vote-force-modal-text">
              <span className="vote-force-modal-count">{missingVotes}</span> player{missingVotes !== 1 ? "s" : ""} haven't voted yet. Their votes will be assigned randomly.
            </p>
            <div className="vote-force-modal-buttons">
              <button className="vote-force-modal-no" onClick={() => setShowForceConfirm(false)}>
                WAIT
              </button>
              <button className="vote-force-modal-yes" onClick={handleForceVotes}>
                FORCE IT
              </button>
            </div>
          </div>
        </div>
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

export default Vote;
