import type {
  PlayerId,
  VillageEmotePayload,
  VillagePlayerMovePayload,
  VillagePosition,
} from "@werewolf/shared";

type StateListener = (positions: Record<PlayerId, VillagePosition>) => void;
type MoveListener = (payload: VillagePlayerMovePayload) => void;
type EmoteListener = (payload: VillageEmotePayload) => void;

const stateListeners = new Set<StateListener>();
const moveListeners = new Set<MoveListener>();
const emoteListeners = new Set<EmoteListener>();

let latestPositions: Record<PlayerId, VillagePosition> = {};

export const villageEvents = {
  getLatestPositions: () => latestPositions,

  clear: () => {
    latestPositions = {};
  },

  emitState: (positions: Record<PlayerId, VillagePosition>) => {
    latestPositions = { ...positions };
    stateListeners.forEach((fn) => fn(latestPositions));
  },

  emitMove: (payload: VillagePlayerMovePayload) => {
    latestPositions = {
      ...latestPositions,
      [payload.playerId]: {
        x: payload.x,
        y: payload.y,
        facing: payload.facing,
        moving: payload.moving,
      },
    };
    moveListeners.forEach((fn) => fn(payload));
  },

  emitEmote: (payload: VillageEmotePayload) => {
    emoteListeners.forEach((fn) => fn(payload));
  },

  onState: (fn: StateListener) => {
    stateListeners.add(fn);
    return () => {
      stateListeners.delete(fn);
    };
  },

  onMove: (fn: MoveListener) => {
    moveListeners.add(fn);
    return () => {
      moveListeners.delete(fn);
    };
  },

  onEmote: (fn: EmoteListener) => {
    emoteListeners.add(fn);
    return () => {
      emoteListeners.delete(fn);
    };
  },
};
