import { useEffect } from "react";
import type { VillageEmote, VillagePosition } from "@werewolf/shared";
import { useGameStore, type PlayerInfo } from "../store/gameStore";
import { villageEvents } from "../village/villageEvents";
import WaitingRoom from "./WaitingRoom";

// Spread-out 7-player Waiting Room showcase matching Turn 2's airy composition (Mona & Lina unready -> 2 NOT READY!)
const DEMO_PLAYERS: PlayerInfo[] = [
  { id: "p-saif-0", name: "Saif", isReady: true, isHost: true, hasConfirmedRole: false, hasVoted: false, ping: 32, isConnected: true },
  { id: "p-nour-1", name: "Nour", isReady: true, isHost: false, hasConfirmedRole: false, hasVoted: false, ping: 48, isConnected: true },
  { id: "p-kareem-2", name: "Kareem", isReady: true, isHost: false, hasConfirmedRole: false, hasVoted: false, ping: 64, isConnected: true },
  { id: "p-omar-3", name: "Omar", isReady: true, isHost: false, hasConfirmedRole: false, hasVoted: false, ping: 41, isConnected: true },
  { id: "p-ziad-4", name: "Ziad", isReady: true, isHost: false, hasConfirmedRole: false, hasVoted: false, ping: 78, isConnected: true },
  { id: "p-mona-5", name: "Mona", isReady: false, isHost: false, hasConfirmedRole: false, hasVoted: false, ping: 55, isConnected: true },
  { id: "p-lina-6", name: "Lina", isReady: false, isHost: false, hasConfirmedRole: false, hasVoted: false, ping: 39, isConnected: true },
];

const INITIAL_POSITIONS: Record<string, VillagePosition> = {
  "p-saif-0": { x: 446, y: 318, facing: "right", moving: false },
  "p-nour-1": { x: 332, y: 446, facing: "right", moving: false },
  "p-omar-3": { x: 448, y: 562, facing: "right", moving: false },
  "p-kareem-2": { x: 758, y: 318, facing: "left", moving: false },
  "p-ziad-4": { x: 756, y: 562, facing: "left", moving: false },
  "p-mona-5": { x: 874, y: 442, facing: "left", moving: false },
  "p-lina-6": { x: 882, y: 586, facing: "left", moving: false },
};

const BOT_WAYPOINTS: Record<string, Array<{ x: number; y: number }>> = {
  "p-mona-5": [
    { x: 874, y: 442 },
    { x: 836, y: 386 },
    { x: 896, y: 478 },
  ],
  "p-lina-6": [
    { x: 882, y: 586 },
    { x: 822, y: 526 },
    { x: 892, y: 604 },
  ],
  "p-omar-3": [
    { x: 448, y: 562 },
    { x: 398, y: 520 },
    { x: 476, y: 586 },
  ],
};

function ArtPreview() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const allReady = params.get("ready") === "all";
    const players = allReady ? DEMO_PLAYERS.map((p) => ({ ...p, isReady: true })) : DEMO_PLAYERS;

    useGameStore.setState({
      gameCode: "MOON77",
      playerId: "p-saif-0",
      playerName: "Saif",
      isHost: true,
      phase: "waiting",
      connectionStatus: "connected",
      lastError: null,
      players,
    });

    const emitTimer = window.setTimeout(() => {
      villageEvents.emitState(INITIAL_POSITIONS);
    }, 80);

    // Pop signature HOWL emote beside Nour shortly after mount
    const emoteTimer1 = window.setTimeout(() => {
      villageEvents.emitEmote({ playerId: "p-nour-1", emote: "howl", sentAt: Date.now() });
    }, 450);

    let step = 0;
    const emotes: VillageEmote[] = ["howl", "sus", "wave", "point", "sweat"];
    const strollInterval = window.setInterval(() => {
      step += 1;
      for (const [id, pts] of Object.entries(BOT_WAYPOINTS)) {
        const next = pts[step % pts.length];
        const prev = pts[(step - 1 + pts.length) % pts.length];
        villageEvents.emitMove({
          playerId: id,
          x: next.x,
          y: next.y,
          facing: next.x < prev.x ? "left" : "right",
          moving: true,
        });
      }
      if (step % 2 === 0) {
        const botIds = ["p-nour-1", "p-kareem-2", "p-ziad-4", "p-omar-3"];
        const chosen = botIds[step % botIds.length];
        villageEvents.emitEmote({ playerId: chosen, emote: emotes[step % emotes.length], sentAt: Date.now() });
      }
    }, 2600);

    return () => {
      window.clearTimeout(emitTimer);
      window.clearTimeout(emoteTimer1);
      window.clearInterval(strollInterval);
    };
  }, []);

  return <WaitingRoom />;
}

export default ArtPreview;
