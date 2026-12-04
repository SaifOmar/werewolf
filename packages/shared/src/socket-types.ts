import type {
  PlayerId,
  Settings,
  UpdateGamePayload,
  VillageEmotePayload,
  VillageFacing,
  VillagePlayerMovePayload,
  VillagePosition,
} from "./game-types";
import type { VillageEmote } from "./game-constants";

export interface JoinGameData {
  gameCode: string;
  playerName: string;
}

export interface RejoinGameData {
  gameCode: string;
  playerId: string;
  playerName: string;
  sessionToken: string;
}

export interface ClientToServerEvents {
  joinGame: (data: JoinGameData) => void;
  rejoinGame: (data: RejoinGameData) => void;
  leaveGame: (data: { gameCode: string; playerId: PlayerId }) => void;
  startGame: (data: { gameCode: string; playerId: PlayerId }) => void;
  confirmRoleReveal: (data: { gameCode: string; playerId: PlayerId }) => void;
  performAction: (data: { gameCode: string; playerId: PlayerId; action: any }) => void;
  vote: (data: { gameCode: string; playerId: PlayerId; votedPlayerId: PlayerId }) => void;
  restartGame: (data: { gameCode: string; playerId: PlayerId }) => void;
  skipToVote: (data: { gameCode: string; playerId: PlayerId }) => void;
  playerReady: (data: { gameCode: string; playerId: PlayerId; ready: boolean }) => void;
  kickPlayer: (data: { gameCode: string; hostId: PlayerId; kickedPlayerId: PlayerId }) => void;
  settingsUpdate: (data: { gameCode: string; playerId: PlayerId; settings: Settings }) => void;
  pingMeasure: (data: { gameCode: string; playerId: string }, callback?: () => void) => void;
  reportPing: (data: { gameCode: string; playerId: string; ping: number }) => void;
  forceVotes: (data: { gameCode: string; playerId: string }) => void;
  changeName: (data: { gameCode: string; playerId: string; newName: string }) => void;

  // TODO: revaemp
  voiceJoin: (data: { gameCode: string; playerId: PlayerId }) => void;
  voiceOffer: (data: { to: PlayerId; offer: any }) => void;
  voiceAnswer: (data: { to: PlayerId; answer: any }) => void;
  voiceIce: (data: { to: PlayerId; candidate: any }) => void;
  voiceLeave: (data: { playerId: PlayerId }) => void;
  villageMove: (data: { gameCode: string; x: number; y: number; facing: VillageFacing; moving: boolean }) => void;
  villageEmote: (data: { gameCode: string; emote: VillageEmote }) => void;
  villageSyncRequest: (data: { gameCode: string }) => void;
}

export interface ServerToClientEvents {
  updateGameSnapShot: (snapShot: UpdateGamePayload) => void;
  error: (data: { message: string }) => void;
  kicked: (data: { message: string }) => void;
  hostTransferred: (data: { message: string }) => void;
  pingsUpdate: (data: { pings: Record<string, number> }) => void;

  // TODO: revaemp
  voiceNewPeer: (data: { playerId: PlayerId }) => void;
  voiceOffer: (data: { from: PlayerId; offer: any }) => void;
  voiceAnswer: (data: { from: PlayerId; answer: any }) => void;
  voiceIce: (data: { from: PlayerId; candidate: any }) => void;
  voiceLeave: (data: { playerId: PlayerId }) => void;
  voiceExistingPeers: (data: { players: PlayerId[] }) => void;
  villageState: (data: { positions: Record<PlayerId, VillagePosition> }) => void;
  villagePlayerMove: (data: VillagePlayerMovePayload) => void;
  villageEmote: (data: VillageEmotePayload) => void;
}
