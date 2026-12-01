import { SOCKET_EVENTS, ERROR_MESSAGES, VALIDATION, Phase } from "@werewolf/shared";
import type { JoinGameData } from "@werewolf/shared";
import { SocketContext, safeHandler, getGameOrThrow, assertHost, requireSession } from "./shared";
import { Game } from "../../entities/game/Game";

const RANDOM_NAMES = [
  "Silver Fang",
  "Moon Walker",
  "Night Watch",
  "Red Cloak",
  "Shadow Seer",
  "Quiet Mason",
  "Hollow Oak",
  "Timber Wolf",
  "Lantern Jack",
  "Ash Hunter",
  "Frost Bite",
  "Dusk Raven",
];

function pickRandomName(game: Game): string {
  const taken = new Set(game.players.map((p) => p.name.toLowerCase()));
  const available = RANDOM_NAMES.filter((n) => !taken.has(n.toLowerCase()));
  if (available.length > 0) return available[Math.floor(Math.random() * available.length)];
  return `Wolf${Math.floor(Math.random() * 9000) + 1000}`;
}

export function registerGameHandlers(ctx: SocketContext): void {
  const { socket, manager } = ctx;

  socket.on(SOCKET_EVENTS.CLIENT.JOIN_GAME, safeHandler("joinGame", socket, (data: JoinGameData) => {
    if (!data || typeof data !== "object") {
      throw new Error(ERROR_MESSAGES.UNKNOWN_ERROR);
    }
    const { gameCode } = data;
    let playerName = typeof data.playerName === "string" ? data.playerName : "";

    if (typeof gameCode !== "string" || gameCode.length !== VALIDATION.GAME_CODE_LENGTH) {
      throw new Error(ERROR_MESSAGES.UNKNOWN_ERROR);
    }

    if (!manager.canJoinGame(gameCode)) {
      throw new Error(ERROR_MESSAGES.GAME_ALREADY_STARTED);
    }

    const game = getGameOrThrow(manager, gameCode);

    const trimmedInput = playerName.trim();
    if (trimmedInput.length > VALIDATION.PLAYER_NAME_MAX_LENGTH) {
      throw new Error(`Name must be ${VALIDATION.PLAYER_NAME_MIN_LENGTH}-${VALIDATION.PLAYER_NAME_MAX_LENGTH} characters`);
    }

    if (trimmedInput.length < VALIDATION.PLAYER_NAME_MIN_LENGTH) {
      playerName = pickRandomName(game);
    } else {
      playerName = trimmedInput;
    }

    const taken = game.players.some((p) => p.name.toLowerCase() === playerName.trim().toLowerCase());
    if (taken) {
      playerName = pickRandomName(game);
    }

    const resolvedName = playerName.trim();
    const joined = manager.joinGame(gameCode, resolvedName, socket);
    if (!joined) {
      throw new Error(ERROR_MESSAGES.UNKNOWN_ERROR);
    }

    const player = game.players.find((p) => p.name === resolvedName);
    if (!player) {
      throw new Error(ERROR_MESSAGES.PLAYER_NOT_FOUND);
    }

    ctx.setCurrentGameCode(game.code);
    ctx.setCurrentPlayerId(player.id);
    (socket as any).playerId = player.id;

    console.log(`✅ Player ${resolvedName} joined game ${game.code}`);
  }));

  socket.on(SOCKET_EVENTS.CLIENT.START_GAME, safeHandler("startGame", socket, (data: { gameCode?: string }) => {
    const { gameCode, playerId } = requireSession(ctx, data?.gameCode);
    const game = getGameOrThrow(manager, gameCode);
    assertHost(playerId, game);
    game.start();
    console.log(`Game ${gameCode} started`);
  }));

  socket.on(SOCKET_EVENTS.CLIENT.CONFIRM_ROLE_REVEAL, safeHandler("confirmRoleReveal", socket, (data: { gameCode?: string }) => {
    const { gameCode, playerId } = requireSession(ctx, data?.gameCode);
    const game = getGameOrThrow(manager, gameCode);
    game.confirmPlayerRoleReveal(playerId);
  }));

  socket.on(SOCKET_EVENTS.CLIENT.PERFORM_ACTION, safeHandler("performAction", socket, (data: { gameCode?: string; action?: any }) => {
    const { gameCode, playerId } = requireSession(ctx, data?.gameCode);
    const action = data?.action;
    if (!action || typeof action !== "object" || typeof action.type !== "string") {
      throw new Error("Invalid action payload");
    }

    const game = getGameOrThrow(manager, gameCode);
    if (game.phase !== Phase.Night) {
      throw new Error("Cannot perform action in this phase");
    }

    const player = game.getPlayerById(playerId);
    if (game.confirmedPlayerPerformActions.includes(playerId)) {
      throw new Error(`Player ${playerId} has already performed their action`);
    }

    const isCloneFirstAction = action.type === "clone";
    const isCloneFollowUp = (player as any)._cloneAwaitingSecondAction === true;

    const activeRole = (game.currentActiveRole || "").toLowerCase();
    const expectedRole = isCloneFollowUp
      ? "clone"
      : player.getOriginalRole()?.name?.toLowerCase();
    if (!activeRole || !expectedRole || activeRole !== expectedRole) {
      throw new Error(ERROR_MESSAGES.NOT_YOUR_TURN);
    }

    console.log(`Player ${player.name} (${player.getRole().name}) performing action [type: ${action.type}, cloneFollowUp: ${isCloneFollowUp}]`);

    let actionResult: any;
    if (isCloneFollowUp) {
      const clonedRole = player.getRole();
      actionResult = clonedRole.performAction()(game, player, action);

      (player as any)._cloneAwaitingSecondAction = false;

      const cloneFirstResult = (player as any)._cloneFirstResult;
      (player as any).lastActionResult = {
        ...cloneFirstResult,
        secondActionResult: actionResult,
        message: actionResult.message || cloneFirstResult.message,
      };
    } else {
      actionResult = player.performOriginalAction(game, action);
      (player as any).lastActionResult = actionResult;
    }

    if (isCloneFirstAction && actionResult?.needsSecondAction) {
      (player as any)._cloneAwaitingSecondAction = true;
      (player as any)._cloneFirstResult = actionResult;
      game.emit();
      return;
    }

    game.playerPerformAction(playerId);
  }));

  socket.on(SOCKET_EVENTS.CLIENT.VOTE, safeHandler("vote", socket, (data: { gameCode?: string; votedPlayerId?: string }) => {
    const { gameCode, playerId } = requireSession(ctx, data?.gameCode);
    if (typeof data?.votedPlayerId !== "string" || !data.votedPlayerId) {
      throw new Error("Invalid vote target");
    }
    const game = getGameOrThrow(manager, gameCode);
    game.playerVote(playerId, data.votedPlayerId);
    console.log(`Player ${playerId} voted in game ${gameCode}`);
  }));

  socket.on(SOCKET_EVENTS.CLIENT.FORCE_VOTES, safeHandler("forceVotes", socket, (data: { gameCode?: string }) => {
    const { gameCode, playerId } = requireSession(ctx, data?.gameCode);
    const game = getGameOrThrow(manager, gameCode);
    assertHost(playerId, game);
    game.forceVotes(playerId);
  }));

  socket.on(SOCKET_EVENTS.CLIENT.RESTART_GAME, safeHandler("restartGame", socket, (data: { gameCode?: string }) => {
    const { gameCode, playerId } = requireSession(ctx, data?.gameCode);
    const game = getGameOrThrow(manager, gameCode);
    assertHost(playerId, game);
    game.restart();
    console.log(`Game ${gameCode} restarted`);
  }));

  socket.on(SOCKET_EVENTS.CLIENT.SKIP_TO_VOTE, safeHandler("skipToVote", socket, (data: { gameCode?: string }) => {
    const { gameCode, playerId } = requireSession(ctx, data?.gameCode);
    const game = getGameOrThrow(manager, gameCode);
    assertHost(playerId, game);
    game.skipToVote(playerId);
  }));
}
