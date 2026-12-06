import { useEffect } from "react";
import type { VillageEmote, VillagePosition } from "@werewolf/shared";
import { useGameStore, type PlayerInfo } from "../store/gameStore";
import { villageEvents } from "../village/villageEvents";
import WaitingRoom from "./WaitingRoom";

const DEMO_PLAYERS: PlayerInfo[] = [
  { id: "p-host-01", name: "Saif", isReady: true, isHost: true, hasConfirmedRole: false, hasVoted: false, ping: 32, isConnected: true },
  { id: "p-ally-02", name: "Nour", isReady: true, isHost: false, hasConfirmedRole: false, hasVoted: false, ping: 48, isConnected: true },
  { id: "p-ally-03", name: "Omar", isReady: true, isHost: false, hasConfirmedRole: false, hasVoted: false, ping: 64, isConnected: true },
  { id: "p-ally-04", name: "Lina", isReady: false, isHost: false, hasConfirmedRole: false, hasVoted: false, ping: 41, isConnected: true },
  { id: "p-ally-05", name: "Ziad", isReady: true, isHost: false, hasConfirmedRole: false, hasVoted: false, ping: 78, isConnected: true },
  { id: "p-ally-06", name: "Mona", isReady: false, isHost: false, hasConfirmedRole: false, hasVoted: false, ping: 55, isConnected: true },
  { id: "p-ally-07", name: "Kareem", isReady: true, isHost: false, hasConfirmedRole: false, hasVoted: false, ping: 39, isConnected: true },
];

const INITIAL_POSITIONS: Record<string, VillagePosition> = {
  "p-host-01": { x: 545, y: 492, facing: "right", moving: false },
  "p-ally-02": { x: 446, y: 376, facing: "right", moving: false },
  "p-ally-03": { x: 742, y: 382, facing: "left", moving: false },
  "p-ally-04": { x: 684, y: 505, facing: "left", moving: true },
  "p-ally-05": { x: 472, y: 552, facing: "right", moving: false },
  "p-ally-06": { x: 760, y: 478, facing: "left", moving: true },
  "p-ally-07": { x: 604, y: 266, facing: "right", moving: false },
};

const BOT_WAYPOINTS: Record<string, Array<{ x: number; y: number }>> = {
  "p-ally-04": [
    { x: 684, y: 505 },
    { x: 735, y: 440 },
    { x: 655, y: 540 },
  ],
  "p-ally-06": [
    { x: 760, y: 478 },
    { x: 690, y: 345 },
    { x: 810, y: 415 },
  ],
  "p-ally-02": [
    { x: 446, y: 376 },
    { x: 412, y: 445 },
    { x: 486, y: 340 },
  ],
};

function ArtPreview() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const allReady = params.get("ready") === "all";
    const players = allReady ? DEMO_PLAYERS.map((p) => ({ ...p, isReady: true })) : DEMO_PLAYERS;

    useGameStore.setState({
      gameCode: "MOON77",
      playerId: "p-host-01",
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

    // Fire showcase emotes shortly after mount so emotes are visible live & in captures
    const emoteTimer1 = window.setTimeout(() => {
      villageEvents.emitEmote({ playerId: "p-ally-02", emote: "wave", sentAt: Date.now() });
      villageEvents.emitEmote({ playerId: "p-ally-03", emote: "sus", sentAt: Date.now() });
    }, 450);

    // Gentle bot stroll + occasional emotes so the Waiting Room feels alive!
    let step = 0;
    const emotes: VillageEmote[] = ["wave", "sus", "howl", "point", "sweat"];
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
        const botIds = ["p-ally-02", "p-ally-03", "p-ally-05", "p-ally-07"];
        const chosen = botIds[step % botIds.length];
        villageEvents.emitEmote({ playerId: chosen, emote: emotes[step % emotes.length], sentAt: Date.now() });
      }
    }, 2400);

    return () => {
      window.clearTimeout(emitTimer);
      window.clearTimeout(emoteTimer1);
      window.clearInterval(strollInterval);
    };
  }, []);

  return <WaitingRoom />;
}

export default ArtPreview;
