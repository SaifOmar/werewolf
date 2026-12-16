import { Phase, SOCKET_EVENTS, VILLAGE_WORLD } from "@werewolf/shared";
import { Manager } from "../../entities/Manager";
import { Player } from "../../entities/Player";
import { Game } from "../../entities/game/Game";
import {
  clampVillagePosition,
  clearVillageStateForGame,
  getDefaultSpawnPosition,
  registerVillageHandlers,
} from "../../socket/socketHandlers/villageHandlers";
import type { SocketContext } from "../../socket/socketHandlers/shared";

type EventHandler = (...args: any[]) => void;
type Broadcast = { room: string; event: string; payload: any };

function createMockSocket(id: string) {
  const handlers = new Map<string, EventHandler>();
  const emitted: Array<{ event: string; payload: any }> = [];
  const broadcasts: Broadcast[] = [];
  const volatileBroadcasts: Broadcast[] = [];
  const rooms = new Set<string>();

  const socket: any = {
    id,
    rooms,
    on: (event: string, fn: EventHandler) => {
      handlers.set(event, fn);
    },
    emit: (event: string, payload: any) => {
      emitted.push({ event, payload });
    },
    to: (room: string) => ({
      emit: (event: string, payload: any) => {
        broadcasts.push({ room, event, payload });
      },
      volatile: {
        emit: (event: string, payload: any) => {
          volatileBroadcasts.push({ room, event, payload });
        },
      },
    }),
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
    getBroadcasts: () => broadcasts,
    getVolatileBroadcasts: () => volatileBroadcasts,
  };

  return socket;
}

function createMockIo() {
  const emitted: Broadcast[] = [];
  return {
    sockets: { sockets: new Map() },
    to: (room: string) => ({
      emit: (event: string, payload: any) => {
        emitted.push({ room, event, payload });
      },
    }),
    getEmitted: () => emitted,
  };
}

function attachVillageHandlers(manager: Manager, io: any, socket: any, gameCode: string, playerId: string): SocketContext {
  let currentGameCode: string | null = gameCode;
  let currentPlayerId: string | null = playerId;

  const ctx: SocketContext = {
    socket,
    io,
    manager,
    getCurrentGameCode: () => currentGameCode,
    setCurrentGameCode: (code) => {
      currentGameCode = code;
    },
    getCurrentPlayerId: () => currentPlayerId,
    setCurrentPlayerId: (id) => {
      currentPlayerId = id;
    },
  };

  registerVillageHandlers(ctx);
  return ctx;
}

function addPlayer(game: Game, name: string): Player {
  const player = new Player(name);
  game.players.push(player);
  if (!game.host) game.host = player.id;
  return player;
}

describe("villageHandlers", () => {
  let manager: Manager;
  let io: any;
  let game: Game;

  beforeEach(() => {
    io = createMockIo();
    manager = new Manager();
    manager.setSocketIO(io);
    game = manager.createGame();
  });

  afterEach(() => {
    clearVillageStateForGame(game.code);
    game.destroy();
  });

  describe("clampVillagePosition", () => {
    it("clamps points far outside the oval back inside it", () => {
      const clamped = clampVillagePosition(
        VILLAGE_WORLD.CENTER_X + VILLAGE_WORLD.WALK_RADIUS_X * 5,
        VILLAGE_WORLD.CENTER_Y + VILLAGE_WORLD.WALK_RADIUS_Y * 5,
      );

      const ratio =
        ((clamped.x - VILLAGE_WORLD.CENTER_X) / VILLAGE_WORLD.WALK_RADIUS_X) ** 2 +
        ((clamped.y - VILLAGE_WORLD.CENTER_Y) / VILLAGE_WORLD.WALK_RADIUS_Y) ** 2;

      expect(ratio).toBeLessThanOrEqual(1 + 1e-9);
    });

    it("pushes points inside the campfire circle outside of it", () => {
      const nearCenter = clampVillagePosition(VILLAGE_WORLD.CENTER_X + 10, VILLAGE_WORLD.CENTER_Y + 10);
      const distance = Math.hypot(
        nearCenter.x - VILLAGE_WORLD.CENTER_X,
        nearCenter.y - VILLAGE_WORLD.CENTER_Y,
      );

      expect(distance).toBeCloseTo(VILLAGE_WORLD.CAMPFIRE_RADIUS);

      const atCenter = clampVillagePosition(VILLAGE_WORLD.CENTER_X, VILLAGE_WORLD.CENTER_Y);
      expect(atCenter.x).toBe(VILLAGE_WORLD.CENTER_X);
      expect(atCenter.y).toBeCloseTo(VILLAGE_WORLD.CENTER_Y + VILLAGE_WORLD.CAMPFIRE_RADIUS);
    });

    it("preserves valid points", () => {
      const x = VILLAGE_WORLD.CENTER_X + 200;
      const y = VILLAGE_WORLD.CENTER_Y - 120;

      expect(clampVillagePosition(x, y)).toEqual({ x, y });
    });
  });

  describe("registerVillageHandlers", () => {
    it("syncs spawn positions for players and prunes removed players", () => {
      const first = addPlayer(game, "First");
      const second = addPlayer(game, "Second");
      const socket = createMockSocket("s1");
      attachVillageHandlers(manager, io, socket, game.code, first.id);

      socket.trigger(SOCKET_EVENTS.CLIENT.VILLAGE_SYNC_REQUEST, { gameCode: game.code });

      const stateEvents = socket
        .getEmitted()
        .filter((event: any) => event.event === SOCKET_EVENTS.SERVER.VILLAGE_STATE);
      expect(stateEvents).toHaveLength(1);

      const positions = stateEvents[0].payload.positions;
      expect(Object.keys(positions).sort()).toEqual([first.id, second.id].sort());
      expect(positions[first.id]).toEqual(getDefaultSpawnPosition(0, 2));
      expect(positions[second.id]).toEqual(getDefaultSpawnPosition(1, 2));

      for (const position of Object.values(positions) as any[]) {
        const ratio =
          ((position.x - VILLAGE_WORLD.CENTER_X) / VILLAGE_WORLD.WALK_RADIUS_X) ** 2 +
          ((position.y - VILLAGE_WORLD.CENTER_Y) / VILLAGE_WORLD.WALK_RADIUS_Y) ** 2;
        expect(ratio).toBeLessThanOrEqual(1);
        expect(
          Math.hypot(position.x - VILLAGE_WORLD.CENTER_X, position.y - VILLAGE_WORLD.CENTER_Y),
        ).toBeGreaterThan(VILLAGE_WORLD.CAMPFIRE_RADIUS);
        expect(position.moving).toBe(false);
      }

      game.players = game.players.filter((player) => player.id !== second.id);
      socket.trigger(SOCKET_EVENTS.CLIENT.VILLAGE_SYNC_REQUEST, { gameCode: game.code });

      const updatedState = socket
        .getEmitted()
        .filter((event: any) => event.event === SOCKET_EVENTS.SERVER.VILLAGE_STATE)[1];
      expect(Object.keys(updatedState.payload.positions)).toEqual([first.id]);
    });

    it("updates and broadcasts clamped positions during Waiting and Discussion", () => {
      const first = addPlayer(game, "First");
      const socket = createMockSocket("s1");
      attachVillageHandlers(manager, io, socket, game.code, first.id);

      const nowSpy = jest.spyOn(Date, "now").mockReturnValue(10_000);

      socket.trigger(SOCKET_EVENTS.CLIENT.VILLAGE_MOVE, {
        gameCode: game.code,
        x: VILLAGE_WORLD.CENTER_X + VILLAGE_WORLD.WALK_RADIUS_X * 3,
        y: VILLAGE_WORLD.CENTER_Y,
        facing: "right",
        moving: true,
      });

      let broadcasts = socket.getVolatileBroadcasts();
      expect(broadcasts).toHaveLength(1);
      expect(broadcasts[0].room).toBe(game.code);
      expect(broadcasts[0].event).toBe(SOCKET_EVENTS.SERVER.VILLAGE_PLAYER_MOVE);
      expect(broadcasts[0].payload.playerId).toBe(first.id);
      expect(broadcasts[0].payload.x).toBeCloseTo(VILLAGE_WORLD.CENTER_X + VILLAGE_WORLD.WALK_RADIUS_X);
      expect(broadcasts[0].payload.y).toBeCloseTo(VILLAGE_WORLD.CENTER_Y);
      expect(broadcasts[0].payload.facing).toBe("right");
      expect(broadcasts[0].payload.moving).toBe(true);

      game.phase = Phase.Discussion;
      nowSpy.mockReturnValue(10_100);

      socket.trigger(SOCKET_EVENTS.CLIENT.VILLAGE_MOVE, {
        gameCode: game.code,
        x: VILLAGE_WORLD.CENTER_X + 200,
        y: VILLAGE_WORLD.CENTER_Y + 100,
        facing: "left",
        moving: false,
      });

      broadcasts = socket.getVolatileBroadcasts();
      expect(broadcasts).toHaveLength(2);
      expect(broadcasts[1].payload).toEqual({
        playerId: first.id,
        x: VILLAGE_WORLD.CENTER_X + 200,
        y: VILLAGE_WORLD.CENTER_Y + 100,
        facing: "left",
        moving: false,
      });

      socket.trigger(SOCKET_EVENTS.CLIENT.VILLAGE_SYNC_REQUEST, { gameCode: game.code });
      const syncedPositions = socket
        .getEmitted()
        .filter((event: any) => event.event === SOCKET_EVENTS.SERVER.VILLAGE_STATE)[0].payload.positions;

      expect(syncedPositions[first.id]).toEqual({
        x: VILLAGE_WORLD.CENTER_X + 200,
        y: VILLAGE_WORLD.CENTER_Y + 100,
        facing: "left",
        moving: false,
      });

      nowSpy.mockRestore();
    });

    it("silently ignores movement and emotes during Night", () => {
      const first = addPlayer(game, "First");
      const socket = createMockSocket("s1");
      attachVillageHandlers(manager, io, socket, game.code, first.id);

      game.phase = Phase.Night;

      socket.trigger(SOCKET_EVENTS.CLIENT.VILLAGE_MOVE, {
        gameCode: game.code,
        x: VILLAGE_WORLD.CENTER_X + 200,
        y: VILLAGE_WORLD.CENTER_Y + 100,
        facing: "right",
        moving: true,
      });
      socket.trigger(SOCKET_EVENTS.CLIENT.VILLAGE_EMOTE, { gameCode: game.code, emote: "howl" });

      expect(socket.getVolatileBroadcasts()).toHaveLength(0);
      expect(socket.getBroadcasts()).toHaveLength(0);
      expect(io.getEmitted()).toHaveLength(0);
      expect(socket.getEmitted().filter((event: any) => event.event === SOCKET_EVENTS.SERVER.ERROR)).toHaveLength(0);
    });

    it("ignores invalid emotes and broadcasts valid emotes to the game room", () => {
      const first = addPlayer(game, "First");
      const socket = createMockSocket("s1");
      attachVillageHandlers(manager, io, socket, game.code, first.id);

      const nowSpy = jest.spyOn(Date, "now").mockReturnValue(20_000);

      socket.trigger(SOCKET_EVENTS.CLIENT.VILLAGE_EMOTE, { gameCode: game.code, emote: "dance" });
      expect(io.getEmitted()).toHaveLength(0);

      socket.trigger(SOCKET_EVENTS.CLIENT.VILLAGE_EMOTE, { gameCode: game.code, emote: "wave" });
      expect(io.getEmitted()).toHaveLength(1);
      expect(io.getEmitted()[0]).toEqual({
        room: game.code,
        event: SOCKET_EVENTS.SERVER.VILLAGE_EMOTE,
        payload: { playerId: first.id, emote: "wave", sentAt: 20_000 },
      });

      nowSpy.mockRestore();
    });
  });
});
