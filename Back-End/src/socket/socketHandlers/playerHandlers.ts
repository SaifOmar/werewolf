import { timingSafeEqual } from "crypto";
import { SOCKET_EVENTS, Phase, ERROR_MESSAGES, VALIDATION } from "@werewolf/shared";
import type { RejoinGameData, Settings } from "@werewolf/shared";
import { SocketContext, transferHostIfNeeded, safeHandler, getGameOrThrow, assertHost, requireSession } from "./shared";
import { BuildGameSnapshot } from "../../entities/game/Game";
import { PlayerSocket } from "../../types/socket.types";

function tokensMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function registerPlayerHandlers(ctx: SocketContext): void {
  const { socket, io, manager } = ctx;

  socket.on(SOCKET_EVENTS.CLIENT.REJOIN_GAME, safeHandler("rejoinGame", socket, (data: RejoinGameData) => {
    if (!data || typeof data !== "object") {
      throw new Error("Invalid rejoin payload");
    }
    const { gameCode, playerId, sessionToken } = data;
    if (typeof gameCode !== "string" || typeof playerId !== "string" || typeof sessionToken !== "string" || !sessionToken) {
      throw new Error("Invalid session token");
    }

    const game = getGameOrThrow(manager, gameCode);
    const player = game.players.find((p) => p.id === playerId);

    if (!player) {
      if (game.phase === Phase.Waiting) {
        throw new Error("Player not found. Try joining normally.");
      } else {
        throw new Error("Game has already started");
      }
    }

    if (!tokensMatch(sessionToken, player.sessionToken)) {
      throw new Error("Invalid session token");
    }

    const prevGameCode = ctx.getCurrentGameCode();
    if (prevGameCode && prevGameCode !== game.code) {
      socket.leave(prevGameCode);
    }

    // Evict any older socket bound to this player in the room
    io.sockets.sockets.forEach((otherSocket: PlayerSocket) => {
      if (otherSocket.id !== socket.id && otherSocket.playerId === player.id && otherSocket.rooms.has(game.code)) {
        otherSocket.leave(game.code);
        otherSocket.disconnect(true);
      }
    });

    ctx.setCurrentGameCode(game.code);
    ctx.setCurrentPlayerId(player.id);
    (socket as any).playerId = player.id;

    socket.join(game.code);

    game.connectPlayer(player.id, socket.id);
    socket.emit(SOCKET_EVENTS.SERVER.UPDATE_GAME_SNAPSHOT, BuildGameSnapshot(game, player.id));

    console.log(`🔄 Player ${player.name} (${player.id}) rejoined game ${game.code} in phase ${game.phase}`);
  }));

  socket.on(SOCKET_EVENTS.CLIENT.SETTINGS_UPDATE, safeHandler("settingsUpdate", socket, (data: { gameCode?: string; settings?: Settings }) => {
    const { gameCode, playerId } = requireSession(ctx, data?.gameCode);
    const game = getGameOrThrow(manager, gameCode);
    assertHost(playerId, game);

    game.updateSettings(data?.settings as Settings);

    console.log(`🔄 Settings updated in game ${gameCode}`);
  }));

  socket.on(SOCKET_EVENTS.CLIENT.CHANGE_NAME, safeHandler("changeName", socket, (data: { gameCode?: string; newName?: string }) => {
    const { gameCode, playerId } = requireSession(ctx, data?.gameCode);
    const game = getGameOrThrow(manager, gameCode);

    if (game.phase !== Phase.Waiting) {
      throw new Error("Cannot change name after game started");
    }

    if (typeof data?.newName !== "string") {
      throw new Error(`Name must be ${VALIDATION.PLAYER_NAME_MIN_LENGTH}-${VALIDATION.PLAYER_NAME_MAX_LENGTH} characters`);
    }

    const trimmed = data.newName.trim();
    if (trimmed.length < VALIDATION.PLAYER_NAME_MIN_LENGTH || trimmed.length > VALIDATION.PLAYER_NAME_MAX_LENGTH) {
      throw new Error(`Name must be ${VALIDATION.PLAYER_NAME_MIN_LENGTH}-${VALIDATION.PLAYER_NAME_MAX_LENGTH} characters`);
    }

    const duplicate = game.players.find((p) => p.id !== playerId && p.name.toLowerCase() === trimmed.toLowerCase());
    if (duplicate) {
      throw new Error("Name already taken");
    }

    const player = game.getPlayerById(playerId);
    player.name = trimmed;
    game.emit();

    console.log(`✏️ Player ${playerId} changed name to "${trimmed}"`);
  }));

  socket.on(SOCKET_EVENTS.CLIENT.KICK_PLAYER, safeHandler("kickPlayer", socket, (data: { gameCode?: string; kickedPlayerId?: string }) => {
    const { gameCode, playerId } = requireSession(ctx, data?.gameCode);
    const game = getGameOrThrow(manager, gameCode);
    if (game.phase !== Phase.Waiting) throw new Error("Can only kick players before game starts");
    assertHost(playerId, game);

    const kickedPlayerId = data?.kickedPlayerId;
    if (typeof kickedPlayerId !== "string" || !kickedPlayerId) {
      throw new Error("Player not found in game");
    }
    if (kickedPlayerId === playerId) {
      throw new Error("Host cannot kick themselves");
    }

    const player = game.kickPlayer(kickedPlayerId);
    if (!player) throw new Error("Player not found in game");

    console.log(`Player ${player.name} kicked from game ${gameCode}`);
  }));

  socket.on(SOCKET_EVENTS.CLIENT.LEAVE_GAME, safeHandler("leaveGame", socket, (data: { gameCode?: string }) => {
    const { gameCode, playerId } = requireSession(ctx, data?.gameCode);
    const game = getGameOrThrow(manager, gameCode);

    const player = game.players.find((p) => p.id === playerId);
    if (!player) throw new Error("Player not found in game");

    socket.leave(gameCode);
    ctx.setCurrentGameCode(null);
    ctx.setCurrentPlayerId(null);
    (socket as any).playerId = undefined;

    if (game.phase === Phase.Waiting) {
      const wasHost = game.host === playerId;
      game.removePlayerInWaiting(playerId);
      if (wasHost && game.host && game.host !== playerId) {
        io.sockets.sockets.forEach((otherSocket: PlayerSocket) => {
          if (otherSocket.playerId === game.host && otherSocket.rooms.has(game.code)) {
            otherSocket.emit(SOCKET_EVENTS.SERVER.HOST_TRANSFERRED, {
              message: `${player.name} left the lobby. You are now the host!`,
            });
          }
        });
      }
      console.log(`Player ${player.name} left waiting lobby ${gameCode}`);
    } else {
      // Mid-game policy: keep player in game.players, mark disconnected so auto-actions/force-votes handle them
      game.disconnectPlayer(playerId, socket.id);
      console.log(`Player ${player.name} disconnected mid-game from ${gameCode}`);
    }
  }));

  socket.on(SOCKET_EVENTS.CLIENT.PLAYER_READY, safeHandler("playerReady", socket, (data: { gameCode?: string; ready?: boolean }) => {
    const { gameCode, playerId } = requireSession(ctx, data?.gameCode);
    const game = getGameOrThrow(manager, gameCode);
    const player = game.getPlayerById(playerId);
    const explicitReady = typeof data?.ready === "boolean" ? data.ready : undefined;
    game.playerReady(playerId, explicitReady);
    console.log(`Player ${playerId} : ${player.name} ${game.readyPlayers.get(playerId) ? "is ready" : "is not ready"}`);
  }));

  socket.on(SOCKET_EVENTS.CLIENT.PING_MEASURE, (_data: any, callback?: () => void) => {
    if (typeof callback === "function") {
      callback();
    }
  });

  socket.on(SOCKET_EVENTS.CLIENT.REPORT_PING, safeHandler("reportPing", socket, (data: { gameCode?: string; ping?: number }) => {
    const { gameCode, playerId } = requireSession(ctx, data?.gameCode);
    if (typeof data?.ping !== "number" || !Number.isFinite(data.ping) || data.ping < 0 || data.ping > 60_000) {
      return;
    }
    const game = getGameOrThrow(manager, gameCode);

    if (!game.gamePings) game.gamePings = {};
    if (!game.gamePingTimestamps) game.gamePingTimestamps = {};
    game.gamePings[playerId] = Math.round(data.ping);
    game.gamePingTimestamps[playerId] = Date.now();

    game.emitPingsIfDue();
  }));
}
