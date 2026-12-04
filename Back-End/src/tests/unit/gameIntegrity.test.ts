import { Phase, Team } from "@werewolf/shared";
import { Game } from "../../entities/game";
import { BuildGameSnapshot } from "../../entities/game/Game";
import { Player } from "../../entities/Player";
import { Drunk, Warlock, Troublemaker, Robber, Insomniac, Seer, SeerActionType, Joker, Oracle, Werewolf, Minion, Mason, createDrunkAction, createWarlockAction, createTroublemakerAction, createRobberAction, createInsomniacAction, createJokerAction } from "../../entities/roles";

const logger = { info: jest.fn(), log: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() };
const makeGame = () => new Game(logger as any, { sockets: { sockets: new Map() } } as any);

describe("game integrity", () => {
  it("keeps blind swaps hidden while recording roles Robber and Insomniac see", () => {
    const game = makeGame();
    const drunk = new Player("Drunk"); const drunkRole = new Drunk(); const drunkCard = new Werewolf();
    drunk.AddRole(drunkRole); game.players = [drunk]; game.groundRoles = [drunkCard];
    drunkRole.performAction()(game, drunk, createDrunkAction("ground-0"));
    expect(drunk.getKnownRole()).toBe(drunkRole);
    expect(BuildGameSnapshot(game, drunk.id).playerPrivateData?.currentRole).toBe("Drunk");

    const warlock = new Player("Warlock"); const victim = new Player("Warlock Victim");
    warlock.AddRole(new Warlock()); victim.AddRole(new Mason()); game.players = [warlock, victim]; game.groundRoles = [new Minion()];
    (warlock.getRole() as Warlock).performAction()(game, warlock, createWarlockAction({ id: victim.id }));
    expect(victim.getKnownRole().name).toBe("Mason");

    const trouble = new Player("Troublemaker"); const a = new Player("A"); const b = new Player("B");
    trouble.AddRole(new Troublemaker()); a.AddRole(new Mason()); b.AddRole(new Werewolf()); game.players = [trouble, a, b];
    (trouble.getRole() as Troublemaker).performAction()(game, trouble, createTroublemakerAction(a, b));
    expect(a.getKnownRole().name).toBe("Mason"); expect(b.getKnownRole().name).toBe("Werewolf");

    const robber = new Player("Robber"); const robbed = new Player("Robbed");
    robber.AddRole(new Robber()); robbed.AddRole(new Werewolf()); game.players = [robber, robbed];
    (robber.getRole() as Robber).performAction()(game, robber, createRobberAction(robbed));
    expect(robber.getKnownRole().name).toBe("Werewolf"); expect(robbed.getKnownRole().name).toBe("Werewolf");

    const insomnia = new Player("Insomniac"); const insomniaRole = new Insomniac(); insomnia.AddRole(insomniaRole); insomnia.setRole(new Mason());
    insomniaRole.performAction()(game, insomnia, createInsomniacAction());
    expect(insomnia.getKnownRole().name).toBe("Mason");
  });

  it("uses stable ground positions in snapshots and role actions", () => {
    const game = makeGame(); const player = new Player("Player"); player.AddRole(new Drunk());
    game.players = [player]; game.phase = Phase.Night; game.groundRoles = [new Mason(), new Werewolf(), new Minion()];
    expect(BuildGameSnapshot(game, player.id).groundCards.map((card) => card.id)).toEqual(["ground-0", "ground-1", "ground-2"]);
    (player.getRole() as Drunk).performAction()(game, player, createDrunkAction("ground-1"));
    expect(BuildGameSnapshot(game, player.id).groundCards.map((card) => card.id)).toEqual(["ground-0", "ground-1", "ground-2"]);
    const seer = new Seer();
    const seen = seer.performAction()(game, player, { type: SeerActionType.SeeGroundRoles, groundRole1: { id: "ground-0" } as any, groundRole2: { id: "ground-2" } as any });
    expect(seen.groundRole1).toBe("Mason"); expect(seen.groundRole2).toBe("Minion");
    const joker = new Joker(); expect(joker.performAction()(game, player, createJokerAction("ground-1")).groundRole).toBe("Drunk");
    const warlock = new Warlock(); game.players.push(new Player("Victim")); game.players[1].AddRole(new Mason());
    warlock.performAction()(game, player, createWarlockAction({ id: game.players[1].id }));
    expect(BuildGameSnapshot(game).groundCards.map((card) => card.id)).toEqual(["ground-0", "ground-1", "ground-2"]);
  });

  it("preserves draw and no-werewolf verdicts", () => {
    const game = makeGame(); const p1 = new Player("One"); const p2 = new Player("Two"); p1.AddRole(new Mason()); p2.AddRole(new Werewolf());
    game.players = [p1, p2]; game.votes = [{ voter: p1.id, vote: p1.id }, { voter: p2.id, vote: p2.id }];
    game.finish();
    expect(BuildGameSnapshot(game).isDraw).toBe(true); expect(BuildGameSnapshot(game).eliminatedPlayerId).toBeNull();
    p2.AddRole(new Mason()); game.votes = [{ voter: p1.id, vote: "noWerewolf" }, { voter: p2.id, vote: "noWerewolf" }];
    game.finish();
    expect(BuildGameSnapshot(game).isDraw).toBe(false); expect(BuildGameSnapshot(game).eliminatedPlayerId).toBeNull();
  });

  it("keeps Oracle visions free of player names", () => {
    const cases: Array<[string, Record<string, unknown>]> = [
      ["Werewolf", { werewolves: [{ name: "Alice" }] }], ["Minion", { werewolves: [{ name: "Alice" }] }],
      ["Mason", { masons: [{ name: "Alice" }] }], ["Troublemaker", { player1Name: "Alice", player2Name: "Bob" }],
      ["Warlock", { targetName: "Alice" }],
    ];
    for (const [role, result] of cases) {
      const game = makeGame(); const oracle = new Player("Oracle Player"); const actor = new Player("Alice");
      oracle.AddRole(new Oracle()); actor.AddRole({ name: role, team: Team.Village } as any); actor.lastActionResult = result; game.players = [oracle, actor];
      const vision = new Oracle().performAction()(game, oracle, { type: "oracle" });
      expect(vision.message).not.toContain("Alice"); expect(vision.message).not.toContain("Bob"); expect(vision.message).not.toContain("Oracle Player");
    }
  });

  it("filters roleQueue to roles actually in the deck for the current player count", () => {
    const startWithCount = (count: number) => {
      const game = makeGame();
      for (let i = 0; i < count; i++) {
        const p = new Player(`P${i}`);
        game.players.push(p);
        game.readyPlayers.set(p.id, true);
      }
      game.start();
      const queue = [...game.roleQueue];
      if (game.roleRevealTimeout) clearTimeout(game.roleRevealTimeout);
      return queue;
    };

    expect(startWithCount(6)).toEqual(["Werewolf", "Minion", "Seer", "Mason", "Robber", "Troublemaker", "Drunk"]);
    expect(startWithCount(8)).toEqual(["Werewolf", "Minion", "Clone", "Seer", "Mason", "Robber", "Troublemaker", "Drunk", "Insomniac"]);
    expect(startWithCount(12)).toEqual(["Werewolf", "Minion", "Clone", "Seer", "Mason", "Robber", "Troublemaker", "Drunk", "Warlock", "Insomniac", "Joker", "Oracle"]);
  });
});
