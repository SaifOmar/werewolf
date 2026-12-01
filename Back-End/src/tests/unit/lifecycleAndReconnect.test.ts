import { Phase, SOCKET_EVENTS } from "@werewolf/shared";
import { Manager } from "../../entities/Manager";
import { Game } from "../../entities/game/Game";
import { registerGameHandlers } from "../../socket/socketHandlers/gameHandlers";
import { registerPlayerHandlers } from "../../socket/socketHandlers/playerHandlers";
import { registerConnectionHandler } from "../../socket/socketHandlers/connectionHandler";
import type { SocketContext } from "../../socket/socketHandlers/shared";

type EventHandler = (...args: any[]) => void;

function createMockSocket(id: string) {
  const handlers = new Map<string, EventHandler>();
  const emitted: Array<{ event: string; payload: any }> = [];
  const rooms = new Set<string>();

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
    disconnect: () => {},
    trigger: (event: string, ...args: any[]) => {
      const fn = handlers.get(event);
      if (!fn) throw new Error(`No handler for ${event}`);
      fn(...args);
    },
    getEmitted: () => emitted,
  };
  return socket;
}

function attachAll(manager: Manager, io: any, socket: any) {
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
  registerConnectionHandler(ctx);
  return ctx;
}

describe("SAI-32: Mid-game Leave/DC Policy, Reconnect Races, Ping & Room Cleanup", () => {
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

  it("removes player & transfers host when leaving in Waiting, but keeps player disconnected mid-game", () => {
    const sHost = createMockSocket("s1");
    const sGuest = createMockSocket("s2");
    socketsMap.set(sHost.id, sHost);
    socketsMap.set(sGuest.id, sGuest);
    attachAll(manager, io, sHost);
    attachAll(manager, io, sGuest);

    sHost.trigger(SOCKET_EVENTS.CLIENT.JOIN_GAME, { gameCode: game.code, playerName: "HostA" });
    sGuest.trigger(SOCKET_EVENTS.CLIENT.JOIN_GAME, { gameCode: game.code, playerName: "GuestB" });

    // Waiting leave: Host leaves -> removed & host transferred to GuestB
    sHost.trigger(SOCKET_EVENTS.CLIENT.LEAVE_GAME, { gameCode: game.code });
    expect(game.players.length).toBe(1);
    expect(game.host).toBe(game.players[0].id);
    expect(sGuest.getEmitted().some((e: any) => e.event === SOCKET_EVENTS.SERVER.HOST_TRANSFERRED)).toBe(true);

    // Mid-game leave: player stays in game.players, marked disconnected
    game.phase = Phase.Night;
    sGuest.trigger(SOCKET_EVENTS.CLIENT.LEAVE_GAME, { gameCode: game.code });
    expect(game.players.length).toBe(1);
    expect(game.connectedPlayers.has(game.players[0].id)).toBe(false);
  });

  it("ignores stale socket disconnect after rapid reconnect so active host is not stripped", () => {
    const sOld = createMockSocket("sOld");
    const sNew = createMockSocket("sNew");
    const sOther = createMockSocket("sOther");
    socketsMap.set(sOld.id, sOld);
    socketsMap.set(sNew.id, sNew);
    socketsMap.set(sOther.id, sOther);
    attachAll(manager, io, sOld);
    attachAll(manager, io, sNew);
    attachAll(manager, io, sOther);

    sOld.trigger(SOCKET_EVENTS.CLIENT.JOIN_GAME, { gameCode: game.code, playerName: "HostA" });
    sOther.trigger(SOCKET_EVENTS.CLIENT.JOIN_GAME, { gameCode: game.code, playerName: "OtherB" });
    const host = game.players[0];

    // Rejoin on new socket before old socket fires disconnect
    sNew.trigger(SOCKET_EVENTS.CLIENT.REJOIN_GAME, {
      gameCode: game.code,
      playerId: host.id,
      playerName: host.name,
      sessionToken: host.sessionToken,
    });

    // Old socket disconnects late -> must be ignored
    sOld.trigger("disconnect");
    expect(game.connectedPlayers.has(host.id)).toBe(true);
    expect(game.hostTransferTimeout).toBeNull();
  });

  it("invokes PING_MEASURE ack and emits lightweight PINGS_UPDATE without full snapshot emit", () => {
    const s1 = createMockSocket("s1");
    socketsMap.set(s1.id, s1);
    attachAll(manager, io, s1);

    s1.trigger(SOCKET_EVENTS.CLIENT.JOIN_GAME, { gameCode: game.code, playerName: "PingUser" });

    let ackCalled = false;
    s1.trigger(SOCKET_EVENTS.CLIENT.PING_MEASURE, { gameCode: game.code, playerId: game.players[0].id }, () => {
      ackCalled = true;
    });
    expect(ackCalled).toBe(true);

    const snapshotsBefore = s1.getEmitted().filter((e: any) => e.event === SOCKET_EVENTS.SERVER.UPDATE_GAME_SNAPSHOT).length;
    s1.trigger(SOCKET_EVENTS.CLIENT.REPORT_PING, { gameCode: game.code, ping: 42 });
    const snapshotsAfter = s1.getEmitted().filter((e: any) => e.event === SOCKET_EVENTS.SERVER.UPDATE_GAME_SNAPSHOT).length;
    const pingUpdates = s1.getEmitted().filter((e: any) => e.event === SOCKET_EVENTS.SERVER.PINGS_UPDATE);

    expect(game.gamePings[game.players[0].id]).toBe(42);
    expect(snapshotsAfter).toBe(snapshotsBefore);
    expect(pingUpdates.length).toBe(1);
    expect(pingUpdates[0].payload.pings[game.players[0].id]).toBe(42);
  });

  it("expires abandoned Waiting rooms past TTL while keeping recently active games alive", () => {
    const staleWaiting = manager.createGame();
    staleWaiting.lastActivityAt = Date.now() - 31 * 60 * 1000;

    const activeGame = manager.createGame();
    activeGame.phase = Phase.Night;
    activeGame.touchActivity();

    (manager as any).deleteFinishedGames();

    expect(manager.getGameByCode(staleWaiting.code)).toBeNull();
    expect(manager.getGameByCode(activeGame.code)).not.toBeNull();
    activeGame.destroy();
  });
});
