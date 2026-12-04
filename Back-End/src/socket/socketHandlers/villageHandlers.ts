import { SOCKET_EVENTS, Phase, VILLAGE_WORLD, VILLAGE_EMOTES } from "@werewolf/shared";
import type { PlayerId, VillageEmote, VillagePosition } from "@werewolf/shared";
import { SocketContext, safeHandler, getGameOrThrow, requireSession } from "./shared";
import { Game } from "../../entities/game/Game";

const MOVE_THROTTLE_MS = 25;
const EMOTE_COOLDOWN_MS = 500;

const positionsByGame = new Map<string, Map<PlayerId, VillagePosition>>();
const lastMoveAtByGame = new Map<string, Map<PlayerId, number>>();
const lastEmoteAtByGame = new Map<string, Map<PlayerId, number>>();

function getGameMap<T>(store: Map<string, Map<PlayerId, T>>, gameCode: string): Map<PlayerId, T> {
  let gameMap = store.get(gameCode);
  if (!gameMap) {
    gameMap = new Map();
    store.set(gameCode, gameMap);
  }
  return gameMap;
}

function isVillagePhase(phase: Phase): boolean {
  return phase === Phase.Waiting || phase === Phase.Discussion;
}

function removePlayerFromGameMaps(gameCode: string, playerId: PlayerId): void {
  positionsByGame.get(gameCode)?.delete(playerId);
  lastMoveAtByGame.get(gameCode)?.delete(playerId);
  lastEmoteAtByGame.get(gameCode)?.delete(playerId);
}

export function clampVillagePosition(x: number, y: number): { x: number; y: number } {
  const dx = x - VILLAGE_WORLD.CENTER_X;
  const dy = y - VILLAGE_WORLD.CENTER_Y;
  const distanceRatio = Math.sqrt(
    (dx / VILLAGE_WORLD.WALK_RADIUS_X) ** 2 + (dy / VILLAGE_WORLD.WALK_RADIUS_Y) ** 2,
  );

  let clampedX = x;
  let clampedY = y;

  if (distanceRatio > 1) {
    clampedX = VILLAGE_WORLD.CENTER_X + dx / distanceRatio;
    clampedY = VILLAGE_WORLD.CENTER_Y + dy / distanceRatio;
  }

  const campDx = clampedX - VILLAGE_WORLD.CENTER_X;
  const campDy = clampedY - VILLAGE_WORLD.CENTER_Y;
  const campDistance = Math.sqrt(campDx ** 2 + campDy ** 2);

  if (campDistance < VILLAGE_WORLD.CAMPFIRE_RADIUS) {
    if (campDistance === 0) {
      clampedX = VILLAGE_WORLD.CENTER_X;
      clampedY = VILLAGE_WORLD.CENTER_Y + VILLAGE_WORLD.CAMPFIRE_RADIUS;
    } else {
      clampedX = VILLAGE_WORLD.CENTER_X + (campDx / campDistance) * VILLAGE_WORLD.CAMPFIRE_RADIUS;
      clampedY = VILLAGE_WORLD.CENTER_Y + (campDy / campDistance) * VILLAGE_WORLD.CAMPFIRE_RADIUS;
    }
  }

  return { x: clampedX, y: clampedY };
}

export function getDefaultSpawnPosition(index: number, total: number): VillagePosition {
  const count = total > 0 ? total : 1;
  const angle = (Math.PI * 2 * index) / count - Math.PI / 2;
  const x = VILLAGE_WORLD.CENTER_X + Math.cos(angle) * VILLAGE_WORLD.SPAWN_RADIUS_X;
  const y = VILLAGE_WORLD.CENTER_Y + Math.sin(angle) * VILLAGE_WORLD.SPAWN_RADIUS_Y;

  return {
    x,
    y,
    facing: Math.cos(angle) >= 0 ? "right" : "left",
    moving: false,
  };
}

export function clearVillageStateForGame(gameCode: string): void {
  positionsByGame.delete(gameCode);
  lastMoveAtByGame.delete(gameCode);
  lastEmoteAtByGame.delete(gameCode);
}

function buildVillageState(gameCode: string, game: Game): Record<PlayerId, VillagePosition> {
  const positions = getGameMap(positionsByGame, gameCode);
  const currentPlayerIds = new Set(game.players.map((player) => player.id));

  for (const playerId of positions.keys()) {
    if (!currentPlayerIds.has(playerId)) {
      removePlayerFromGameMaps(gameCode, playerId);
    }
  }

  game.players.forEach((player, index) => {
    if (!positions.has(player.id)) {
      positions.set(player.id, getDefaultSpawnPosition(index, game.players.length));
    }
  });

  return Object.fromEntries(positions);
}

export function registerVillageHandlers(ctx: SocketContext): void {
  const { socket, io, manager } = ctx;

  socket.on(SOCKET_EVENTS.CLIENT.VILLAGE_SYNC_REQUEST, safeHandler("villageSyncRequest", socket, (data: { gameCode?: string }) => {
    const { gameCode } = requireSession(ctx, data?.gameCode);
    const game = getGameOrThrow(manager, gameCode);

    if (game.players.length === 0) {
      clearVillageStateForGame(gameCode);
      socket.emit(SOCKET_EVENTS.SERVER.VILLAGE_STATE, { positions: {} });
      return;
    }

    socket.emit(SOCKET_EVENTS.SERVER.VILLAGE_STATE, { positions: buildVillageState(gameCode, game) });
  }));

  socket.on(SOCKET_EVENTS.CLIENT.VILLAGE_MOVE, safeHandler("villageMove", socket, (data: { gameCode?: string; x?: number; y?: number; facing?: string; moving?: boolean }) => {
    const { gameCode, playerId } = requireSession(ctx, data?.gameCode);
    const game = getGameOrThrow(manager, gameCode);

    if (!isVillagePhase(game.phase)) return;

    if (game.players.length === 0) {
      clearVillageStateForGame(gameCode);
      return;
    }

    const { x, y, facing, moving } = data ?? {};
    if (typeof x !== "number" || !Number.isFinite(x)) return;
    if (typeof y !== "number" || !Number.isFinite(y)) return;
    if (facing !== "left" && facing !== "right") return;
    if (typeof moving !== "boolean") return;

    const now = Date.now();
    const lastMoveAt = getGameMap(lastMoveAtByGame, gameCode);
    const lastMove = lastMoveAt.get(playerId);
    if (lastMove !== undefined && now - lastMove < MOVE_THROTTLE_MS && moving !== false) return;
    lastMoveAt.set(playerId, now);

    const clamped = clampVillagePosition(x, y);
    getGameMap(positionsByGame, gameCode).set(playerId, {
      x: clamped.x,
      y: clamped.y,
      facing,
      moving,
    });

    socket.to(game.code).volatile.emit(SOCKET_EVENTS.SERVER.VILLAGE_PLAYER_MOVE, {
      playerId,
      x: clamped.x,
      y: clamped.y,
      facing,
      moving,
    });
  }));

  socket.on(SOCKET_EVENTS.CLIENT.VILLAGE_EMOTE, safeHandler("villageEmote", socket, (data: { gameCode?: string; emote?: string }) => {
    const { gameCode, playerId } = requireSession(ctx, data?.gameCode);
    const game = getGameOrThrow(manager, gameCode);

    if (!isVillagePhase(game.phase)) return;

    if (game.players.length === 0) {
      clearVillageStateForGame(gameCode);
      return;
    }

    if (!data?.emote || !(VILLAGE_EMOTES as readonly string[]).includes(data.emote)) return;

    const now = Date.now();
    const lastEmoteAt = getGameMap(lastEmoteAtByGame, gameCode);
    const lastEmote = lastEmoteAt.get(playerId);
    if (lastEmote !== undefined && now - lastEmote < EMOTE_COOLDOWN_MS) return;
    lastEmoteAt.set(playerId, now);

    io.to(game.code).emit(SOCKET_EVENTS.SERVER.VILLAGE_EMOTE, {
      playerId,
      emote: data.emote as VillageEmote,
      sentAt: now,
    });
  }));
}
