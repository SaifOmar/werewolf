import { Phase, SOCKET_EVENTS, TimerOption } from "@werewolf/shared";
import { Manager } from "../../entities/Manager";
import { Game } from "../../entities/game/Game";
import { registerGameHandlers } from "../../socket/socketHandlers/gameHandlers";
import { registerPlayerHandlers } from "../../socket/socketHandlers/playerHandlers";
import type { SocketContext } from "../../socket/socketHandlers/shared";
import { Werewolf } from "../../entities/roles/Werewolf";
import { Seer } from "../../entities/roles/Seer";

type EventHandler = (...args: any[]) => void;

function createMockSocket(id: string) {
  const handlers = new Map<string, EventHandler>();
  const emitted: Array<{ event: string; payload: any }> = [];
  const rooms = new Set<string>();
  let disconnected = false;

  const socket: any = {
    id,
    rooms,
    playerId: undefined as string | undefined,
    on: (event: string, fn: EventHandler) => {
      handlers.set(event, fn);
    },
    emit: (event: string, payload: any) => {
      emitted.push({ event, payload });
    },
    join: (room: string) => {
      rooms.add(room);
    },
    leave: (room: string) => {
      rooms.delete(room);
    },
    disconnect: () => {
      disconnected = true;
    },
    trigger: (event: string, payload?: any) => {
      const fn = handlers.get(event);
      if (!fn) throw new Error(`No handler for ${event}`);
      fn(payload);
    },
    getEmitted: () => emitted,
    isDisconnected: () => disconnected,
  };
  return socket;
}

function attachHandlers(manager: Manager, io: any, socket: any) {
  let currentGameCode: string | null = null;
  let currentPlayerId: string | null = null;
  const ctx: SocketContext = {
    socket,
    io,
    manager,
    getCurrentGameCode: () => currentGameCode,
    setCurrentGameCode: (c) => { currentGameCode = c; },
    getCurrentPlayerId: () => currentPlayerId,
    setCurrentPlayerId: (id) => { currentPlayerId = id; },
  };
  registerGameHandlers(ctx);
  registerPlayerHandlers(ctx);
  return ctx;
}

describe("SAI-29 & SAI-30: Security, Auth, Phase/Turn & Input Validation", () => {
  let manager: Manager;
  let socketsMap: Map<string, any>;
  let io: any;
  let game: Game;

  beforeEach(() => {
    socketsMap = new Map();
    io = { sockets: { sockets: socketsMap } };
    manager = new Manager();
    manager.setSocketIO(io);
    game = manager.createGame();
  });

  afterEach(() => {
    game.destroy();
  });

  it("generates exact 6-character alphanumeric game codes", () => {
    for (let i = 0; i < 20; i++) {
      const g = manager.createGame();
      expect(g.code).toMatch(/^[a-z0-9]{6}$/);
      g.destroy();
    }
  });

  it("prevents non-host from spoofing hostId on startGame and kickPlayer", () => {
    const sHost = createMockSocket("s1");
    const sGuest = createMockSocket("s2");
    socketsMap.set(sHost.id, sHost);
    socketsMap.set(sGuest.id, sGuest);
    attachHandlers(manager, io, sHost);
    attachHandlers(manager, io, sGuest);

    sHost.trigger(SOCKET_EVENTS.CLIENT.JOIN_GAME, { gameCode: game.code, playerName: "HostUser" });
    sGuest.trigger(SOCKET_EVENTS.CLIENT.JOIN_GAME, { gameCode: game.code, playerName: "GuestUser" });

    // Guest tries to spoof hostId to kick Host
    sGuest.trigger(SOCKET_EVENTS.CLIENT.KICK_PLAYER, {
      gameCode: game.code,
      hostId: game.host,
      kickedPlayerId: game.host,
    });
    expect(game.players.length).toBe(2);
    expect(sGuest.getEmitted().some((e: any) => e.event === "error")).toBe(true);

    // Host tries to kick themselves
    sHost.trigger(SOCKET_EVENTS.CLIENT.KICK_PLAYER, {
      gameCode: game.code,
      hostId: game.host,
      kickedPlayerId: game.host,
    });
    expect(game.players.length).toBe(2);
  });

  it("rejects REJOIN_GAME without valid sessionToken and allows valid sessionToken", () => {
    const s1 = createMockSocket("s1");
    const sAttacker = createMockSocket("sAttacker");
    const sLegit = createMockSocket("sLegit");
    socketsMap.set(s1.id, s1);
    socketsMap.set(sAttacker.id, sAttacker);
    socketsMap.set(sLegit.id, sLegit);
    attachHandlers(manager, io, s1);
    attachHandlers(manager, io, sAttacker);
    attachHandlers(manager, io, sLegit);

    s1.trigger(SOCKET_EVENTS.CLIENT.JOIN_GAME, { gameCode: game.code, playerName: "Alice" });
    const alice = game.players[0];

    // Attacker with wrong token is rejected
    sAttacker.trigger(SOCKET_EVENTS.CLIENT.REJOIN_GAME, {
      gameCode: game.code,
      playerId: alice.id,
      playerName: alice.name,
      sessionToken: "wrong-token",
    });
    expect(sAttacker.getEmitted().some((e: any) => e.event === "error")).toBe(true);
    expect(sAttacker.getEmitted().some((e: any) => e.event === SOCKET_EVENTS.SERVER.UPDATE_GAME_SNAPSHOT)).toBe(false);

    // Legit socket with real sessionToken succeeds and evicts old socket
    sLegit.trigger(SOCKET_EVENTS.CLIENT.REJOIN_GAME, {
      gameCode: game.code,
      playerId: alice.id,
      playerName: alice.name,
      sessionToken: alice.sessionToken,
    });
    expect(sLegit.getEmitted().some((e: any) => e.event === SOCKET_EVENTS.SERVER.UPDATE_GAME_SNAPSHOT)).toBe(true);
    expect(s1.isDisconnected()).toBe(true);
  });

  it("resets allPlayersReady when a player un-readies or a new player joins", () => {
    const s1 = createMockSocket("s1");
    const s2 = createMockSocket("s2");
    const s3 = createMockSocket("s3");
    socketsMap.set(s1.id, s1);
    socketsMap.set(s2.id, s2);
    socketsMap.set(s3.id, s3);
    attachHandlers(manager, io, s1);
    attachHandlers(manager, io, s2);
    attachHandlers(manager, io, s3);

    s1.trigger(SOCKET_EVENTS.CLIENT.JOIN_GAME, { gameCode: game.code, playerName: "P1" });
    s2.trigger(SOCKET_EVENTS.CLIENT.JOIN_GAME, { gameCode: game.code, playerName: "P2" });

    s1.trigger(SOCKET_EVENTS.CLIENT.PLAYER_READY, { gameCode: game.code, ready: true });
    s2.trigger(SOCKET_EVENTS.CLIENT.PLAYER_READY, { gameCode: game.code, ready: true });
    expect(game.allPlayersReady).toBe(true);

    // Un-readying resets allPlayersReady
    s2.trigger(SOCKET_EVENTS.CLIENT.PLAYER_READY, { gameCode: game.code, ready: false });
    expect(game.allPlayersReady).toBe(false);

    // Explicit ready: false stays false (not toggle)
    s2.trigger(SOCKET_EVENTS.CLIENT.PLAYER_READY, { gameCode: game.code, ready: false });
    expect(game.readyPlayers.get(game.players[1].id)).toBe(false);

    s2.trigger(SOCKET_EVENTS.CLIENT.PLAYER_READY, { gameCode: game.code, ready: true });
    expect(game.allPlayersReady).toBe(true);

    // New player joining resets allPlayersReady
    s3.trigger(SOCKET_EVENTS.CLIENT.JOIN_GAME, { gameCode: game.code, playerName: "P3" });
    expect(game.allPlayersReady).toBe(false);
  });

  it("enforces phase checks, vote target validation, no self-vote, and valid TimerOption", () => {
    const s1 = createMockSocket("s1");
    const s2 = createMockSocket("s2");
    socketsMap.set(s1.id, s1);
    socketsMap.set(s2.id, s2);
    attachHandlers(manager, io, s1);
    attachHandlers(manager, io, s2);

    s1.trigger(SOCKET_EVENTS.CLIENT.JOIN_GAME, { gameCode: game.code, playerName: "P1" });
    s2.trigger(SOCKET_EVENTS.CLIENT.JOIN_GAME, { gameCode: game.code, playerName: "P2" });

    // Invalid timer rejected
    expect(() => game.updateSettings({ timer: "Short" as any })).toThrow();
    expect(() => game.updateSettings({ timer: 99 as any })).toThrow();
    expect(() => game.updateSettings({ timer: TimerOption.Long })).not.toThrow();

    // Out-of-phase vote & confirmRoleReveal rejected
    expect(() => game.playerVote(game.players[0].id, game.players[1].id)).toThrow();
    expect(() => game.confirmPlayerRoleReveal(game.players[0].id)).toThrow();

    // During Vote phase: self-vote and invalid target rejected without polluting game.votes
    game.players[0].AddRole(new Werewolf());
    game.players[1].AddRole(new Seer());
    game.phase = Phase.Vote;

    expect(() => game.playerVote(game.players[0].id, game.players[0].id)).toThrow();
    expect(() => game.playerVote(game.players[0].id, "non-existent-id")).toThrow();
    expect(game.votes.length).toBe(0);
  });

  it("enforces turn order & duplicate-action prevention before mutating role state", () => {
    const s1 = createMockSocket("s1");
    const s2 = createMockSocket("s2");
    socketsMap.set(s1.id, s1);
    socketsMap.set(s2.id, s2);
    attachHandlers(manager, io, s1);
    attachHandlers(manager, io, s2);

    s1.trigger(SOCKET_EVENTS.CLIENT.JOIN_GAME, { gameCode: game.code, playerName: "WolfP" });
    s2.trigger(SOCKET_EVENTS.CLIENT.JOIN_GAME, { gameCode: game.code, playerName: "SeerP" });

    const p1 = game.players[0];
    const p2 = game.players[1];
    p1.AddRole(new Werewolf());
    p2.AddRole(new Seer());
    game.phase = Phase.Night;
    game.currentActiveRole = "Werewolf";

    // Seer tries to act on Werewolf's turn -> rejected
    s2.trigger(SOCKET_EVENTS.CLIENT.PERFORM_ACTION, {
      gameCode: game.code,
      action: { type: "seer_player_role", targetPlayer: { id: p1.id } },
    });
    expect(game.confirmedPlayerPerformActions).not.toContain(p2.id);
    expect(p2.lastActionResult).toBeNull();

    // Seer's turn: invalid self-target throws but does NOT lock player out
    game.currentActiveRole = "Seer";
    s2.trigger(SOCKET_EVENTS.CLIENT.PERFORM_ACTION, {
      gameCode: game.code,
      action: { type: "seer_player_role", targetPlayer: { id: p2.id } },
    });
    expect(game.confirmedPlayerPerformActions).not.toContain(p2.id);

    // Valid Seer action succeeds once
    s2.trigger(SOCKET_EVENTS.CLIENT.PERFORM_ACTION, {
      gameCode: game.code,
      action: { type: "seer_player_role", targetPlayer: { id: p1.id } },
    });
    expect(game.confirmedPlayerPerformActions).toContain(p2.id);

    // Second Seer action rejected
    const errorsBefore = s2.getEmitted().filter((e: any) => e.event === "error").length;
    s2.trigger(SOCKET_EVENTS.CLIENT.PERFORM_ACTION, {
      gameCode: game.code,
      action: { type: "seer_player_role", targetPlayer: { id: p1.id } },
    });
    const errorsAfter = s2.getEmitted().filter((e: any) => e.event === "error").length;
    expect(errorsAfter).toBe(errorsBefore + 1);
  });
});
