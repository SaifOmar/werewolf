import { CLONE_ACTIVE_ROLES, ROLE_NAMES, Team, type VillageEmote, type VillagePosition } from "@werewolf/shared";
import { characters } from "../characters";
import { useGameStore, type PlayerInfo } from "../store/gameStore";
import { villageEvents } from "../village/villageEvents";

export const SANDBOX_ROLES = [
  ROLE_NAMES.WEREWOLF,
  ROLE_NAMES.MINION,
  ROLE_NAMES.CLONE,
  ROLE_NAMES.SEER,
  ROLE_NAMES.MASON,
  ROLE_NAMES.ROBBER,
  ROLE_NAMES.TROUBLEMAKER,
  ROLE_NAMES.DRUNK,
  ROLE_NAMES.WARLOCK,
  ROLE_NAMES.INSOMNIAC,
  ROLE_NAMES.JOKER,
  ROLE_NAMES.ORACLE,
] as const;

export const SANDBOX_LOCAL_ID = "p-saif-0";
export const SANDBOX_CODE = "MOON77";

const BASE_PLAYERS: PlayerInfo[] = [
  { id: SANDBOX_LOCAL_ID, name: "Saif", isReady: true, isHost: true, hasConfirmedRole: false, hasVoted: false, ping: 32, isConnected: true },
  { id: "p-nour-1", name: "Nour", isReady: true, isHost: false, hasConfirmedRole: false, hasVoted: false, ping: 48, isConnected: true },
  { id: "p-kareem-2", name: "Kareem", isReady: true, isHost: false, hasConfirmedRole: false, hasVoted: false, ping: 64, isConnected: true },
  { id: "p-omar-3", name: "Omar", isReady: true, isHost: false, hasConfirmedRole: false, hasVoted: false, ping: 41, isConnected: true },
  { id: "p-ziad-4", name: "Ziad", isReady: true, isHost: false, hasConfirmedRole: false, hasVoted: false, ping: 78, isConnected: true },
  { id: "p-mona-5", name: "Mona", isReady: false, isHost: false, hasConfirmedRole: false, hasVoted: false, ping: 55, isConnected: true },
  { id: "p-lina-6", name: "Lina", isReady: false, isHost: false, hasConfirmedRole: false, hasVoted: false, ping: 39, isConnected: true },
];

const INITIAL_POSITIONS: Record<string, VillagePosition> = {
  "p-saif-0": { x: 446, y: 318, facing: "right", moving: false },
  "p-nour-1": { x: 332, y: 446, facing: "right", moving: false },
  "p-omar-3": { x: 448, y: 562, facing: "right", moving: false },
  "p-kareem-2": { x: 758, y: 318, facing: "left", moving: false },
  "p-ziad-4": { x: 756, y: 562, facing: "left", moving: false },
  "p-mona-5": { x: 874, y: 442, facing: "left", moving: false },
  "p-lina-6": { x: 882, y: 586, facing: "left", moving: false },
};

const BOT_WAYPOINTS: Record<string, Array<{ x: number; y: number }>> = {
  "p-nour-1": [
    { x: 332, y: 446 },
    { x: 390, y: 392 },
    { x: 312, y: 486 },
  ],
  "p-kareem-2": [
    { x: 758, y: 318 },
    { x: 716, y: 368 },
    { x: 794, y: 344 },
  ],
  "p-omar-3": [
    { x: 448, y: 562 },
    { x: 398, y: 520 },
    { x: 476, y: 586 },
  ],
  "p-mona-5": [
    { x: 874, y: 442 },
    { x: 836, y: 386 },
    { x: 896, y: 478 },
  ],
  "p-lina-6": [
    { x: 882, y: 586 },
    { x: 822, y: 526 },
    { x: 892, y: 604 },
  ],
};

interface SimPlayer {
  id: string;
  name: string;
  originalRole: string;
  currentRole: string;
  knownRole: string;
  lastActionResult: Record<string, unknown> | null;
  hasActed: boolean;
  wasClone: boolean;
  cloneAwaitingSecond: boolean;
  cloneFirstResult: Record<string, unknown> | null;
}

const getRoleTeam = (role: string): Team => {
  const r = role.toLowerCase();
  if (r === "werewolf" || r === "minion") return Team.Villain;
  if (r === "joker") return Team.Neutral;
  return Team.Village;
};

const getRoleDescription = (role: string): string => {
  const found = characters.find((c) => c.id === role.toLowerCase());
  return found?.ability || "";
};

const shuffle = <T,>(items: T[]): T[] => {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

class SandboxController {
  private active = false;
  private simPlayers: SimPlayer[] = [];
  private groundRoles: string[] = [];
  private roleQueue: Array<{ roleName: string; seconds: number }> = [];
  private queueIndex = -1;
  private votes: Array<{ voter: string; vote: string }> = [];
  private timers: Array<ReturnType<typeof setTimeout>> = [];
  private strollInterval: ReturnType<typeof setInterval> | null = null;
  private strollStep = 0;
  private timerMinutes = 5;

  isActive(): boolean {
    return this.active;
  }

  private clearTimers(): void {
    this.timers.forEach((t) => clearTimeout(t));
    this.timers = [];
  }

  private schedule(fn: () => void, ms: number): void {
    const id = setTimeout(() => {
      this.timers = this.timers.filter((item) => item !== id);
      if (this.active) fn();
    }, ms);
    this.timers.push(id);
  }

  private startStrolling(): void {
    this.stopStrolling();
    this.strollStep = 0;
    const emotes: VillageEmote[] = ["howl", "sus", "wave", "point", "sweat", "alert"];
    const botIds = ["p-nour-1", "p-kareem-2", "p-ziad-4", "p-omar-3", "p-mona-5", "p-lina-6"];
    this.strollInterval = setInterval(() => {
      if (!this.active) return;
      const phase = useGameStore.getState().phase;
      if (phase !== "waiting" && phase !== "discussion") return;
      this.strollStep += 1;
      for (const [id, pts] of Object.entries(BOT_WAYPOINTS)) {
        const next = pts[this.strollStep % pts.length];
        const prev = pts[(this.strollStep - 1 + pts.length) % pts.length];
        villageEvents.emitMove({
          playerId: id,
          x: next.x,
          y: next.y,
          facing: next.x < prev.x ? "left" : "right",
          moving: true,
        });
      }
      if (this.strollStep % 2 === 0) {
        const chosen = botIds[this.strollStep % botIds.length];
        villageEvents.emitEmote({
          playerId: chosen,
          emote: emotes[this.strollStep % emotes.length],
          sentAt: Date.now(),
        });
      }
    }, 2400);
  }

  private stopStrolling(): void {
    if (this.strollInterval) {
      clearInterval(this.strollInterval);
      this.strollInterval = null;
    }
  }

  start(options?: { allReady?: boolean; initialPhase?: "waiting" | "night"; role?: string }): void {
    this.clearTimers();
    this.active = true;
    const allReady = options?.allReady ?? true;
    const players = BASE_PLAYERS.map((p) => ({
      ...p,
      isReady: allReady ? true : p.isReady,
      hasConfirmedRole: false,
      hasVoted: false,
    }));

    useGameStore.getState().reset();
    useGameStore.setState({
      sandboxMode: true,
      gameCode: SANDBOX_CODE,
      playerId: SANDBOX_LOCAL_ID,
      playerName: "Saif",
      isHost: true,
      phase: "waiting",
      connectionStatus: "connected",
      lastError: null,
      timerSeconds: this.timerMinutes * 60,
      players,
    });

    this.schedule(() => {
      villageEvents.emitState(INITIAL_POSITIONS);
    }, 80);
    this.schedule(() => {
      villageEvents.emitEmote({ playerId: "p-nour-1", emote: "howl", sentAt: Date.now() });
    }, 450);

    this.startStrolling();

    if (options?.initialPhase === "night") {
      this.testNightRole(options.role || ROLE_NAMES.SEER);
    }
  }

  stop(): void {
    this.active = false;
    this.clearTimers();
    this.stopStrolling();
    villageEvents.clear();
    useGameStore.getState().reset();
  }

  toggleLocalReady(): void {
    const state = useGameStore.getState();
    const nextPlayers = state.players.map((p) =>
      p.id === SANDBOX_LOCAL_ID ? { ...p, isReady: !p.isReady } : { ...p, isReady: true },
    );
    useGameStore.setState({ players: nextPlayers });
  }

  renameLocal(newName: string): void {
    const state = useGameStore.getState();
    useGameStore.setState({
      playerName: newName,
      players: state.players.map((p) => (p.id === SANDBOX_LOCAL_ID ? { ...p, name: newName } : p)),
    });
  }

  updateTimer(minutes: number): void {
    this.timerMinutes = minutes;
    useGameStore.setState({ timerSeconds: minutes * 60 });
  }

  private dealDeck(preferredLocalRole?: string): void {
    const localRole = preferredLocalRole || SANDBOX_ROLES[Math.floor(Math.random() * SANDBOX_ROLES.length)];
    const r = localRole.toLowerCase();

    const guaranteedBots: string[] = [];
    if (r === "werewolf") guaranteedBots.push("Werewolf", "Seer", "Robber", "Troublemaker");
    else if (r === "mason") guaranteedBots.push("Mason", "Werewolf", "Seer", "Robber");
    else if (r === "minion") guaranteedBots.push("Werewolf", "Werewolf", "Seer", "Robber");
    else if (r === "clone") guaranteedBots.push("Seer", "Robber", "Troublemaker", "Warlock", "Werewolf");
    else if (r === "insomniac") guaranteedBots.push("Werewolf", "Robber", "Troublemaker", "Seer");
    else if (r === "oracle") guaranteedBots.push("Werewolf", "Seer", "Robber", "Troublemaker");
    else guaranteedBots.push("Werewolf", "Werewolf", "Seer", "Robber", "Troublemaker");

    const poolCandidates = shuffle(
      SANDBOX_ROLES.filter((role) => role.toLowerCase() !== r && !guaranteedBots.includes(role)),
    );
    const botRoles = [...guaranteedBots];
    while (botRoles.length < 6 && poolCandidates.length > 0) {
      botRoles.push(poolCandidates.shift()!);
    }
    const finalBotRoles = shuffle(botRoles.slice(0, 6));

    const groundPool = shuffle(
      SANDBOX_ROLES.filter(
        (role) => role.toLowerCase() !== r && !finalBotRoles.includes(role),
      ),
    );
    while (groundPool.length < 3) {
      groundPool.push(ROLE_NAMES.MASON);
    }
    this.groundRoles = groundPool.slice(0, 3);

    const storePlayers = useGameStore.getState().players.length > 0 ? useGameStore.getState().players : BASE_PLAYERS;
    this.simPlayers = storePlayers.map((p, idx) => {
      const assigned = idx === 0 ? localRole : finalBotRoles[idx - 1];
      return {
        id: p.id,
        name: p.name,
        originalRole: assigned,
        currentRole: assigned,
        knownRole: assigned,
        lastActionResult: null,
        hasActed: false,
        wasClone: false,
        cloneAwaitingSecond: false,
        cloneFirstResult: null,
      };
    });

    const deckNames = new Set<string>([
      ...this.simPlayers.map((p) => p.originalRole),
      ...this.groundRoles,
    ]);
    this.roleQueue = SANDBOX_ROLES.filter((role) => deckNames.has(role)).map((role) => ({
      roleName: role,
      seconds: role.toLowerCase() === localRole.toLowerCase() ? 25 : 4,
    }));
    this.queueIndex = -1;
    this.votes = [];
  }

  startGame(preferredRole?: string): void {
    this.clearTimers();
    this.dealDeck(preferredRole);
    const local = this.simPlayers[0];
    const players = useGameStore.getState().players.map((p) => ({
      ...p,
      isReady: true,
      hasConfirmedRole: false,
      hasVoted: false,
    }));

    useGameStore.setState({
      phase: "role",
      roleName: local.knownRole,
      originalRole: local.originalRole,
      roleTeam: getRoleTeam(local.originalRole),
      roleDescription: getRoleDescription(local.originalRole),
      hasConfirmedRole: false,
      roleRevealEndsAt: Date.now() + 30000,
      hasPerformedAction: false,
      lastActionResult: null,
      initialActiveRole: null,
      currentActiveRoleStartedAt: null,
      roleQueue: this.roleQueue,
      groundCards: this.groundRoles.map((_, i) => ({ id: `ground-${i}`, label: `Ground Card ${i + 1}` })),
      hasVoted: false,
      votedForId: null,
      winners: null,
      isDraw: false,
      eliminatedPlayerId: null,
      votes: [],
      playerRoles: [],
      actionHistory: [],
      suspectTags: {},
      players,
    });

    players.slice(1).forEach((bot, idx) => {
      this.schedule(() => {
        const cur = useGameStore.getState().players;
        useGameStore.setState({
          players: cur.map((p) => (p.id === bot.id ? { ...p, hasConfirmedRole: true } : p)),
        });
      }, 1200 + idx * 750);
    });
  }

  confirmRoleReveal(): void {
    const cur = useGameStore.getState().players;
    useGameStore.setState({
      hasConfirmedRole: true,
      players: cur.map((p) => ({ ...p, hasConfirmedRole: true })),
    });
    this.schedule(() => this.startNight(), 1050);
  }

  startNight(): void {
    this.clearTimers();
    if (this.simPlayers.length === 0) {
      this.dealDeck();
    }
    const local = this.simPlayers[0];
    this.queueIndex = -1;
    useGameStore.setState({
      phase: "night",
      roleName: local.knownRole,
      originalRole: local.originalRole,
      roleTeam: getRoleTeam(local.originalRole),
      roleDescription: getRoleDescription(local.originalRole),
      roleQueue: this.roleQueue,
      groundCards: this.groundRoles.map((_, i) => ({ id: `ground-${i}`, label: `Ground Card ${i + 1}` })),
      hasPerformedAction: false,
      lastActionResult: null,
      initialActiveRole: null,
      currentActiveRoleStartedAt: null,
    });
    this.schedule(() => this.advanceNightSlot(), 650);
  }

  testNightRole(roleName: string): void {
    this.clearTimers();
    this.dealDeck(roleName);
    const local = this.simPlayers[0];
    const targetIdx = this.roleQueue.findIndex(
      (item) => item.roleName.toLowerCase() === local.originalRole.toLowerCase(),
    );

    for (let i = 0; i < targetIdx; i += 1) {
      this.runBotSlot(this.roleQueue[i].roleName);
    }

    this.queueIndex = targetIdx;
    const slot = this.roleQueue[targetIdx];
    useGameStore.setState({
      phase: "night",
      roleName: local.knownRole,
      originalRole: local.originalRole,
      roleTeam: getRoleTeam(local.originalRole),
      roleDescription: getRoleDescription(local.originalRole),
      roleQueue: this.roleQueue,
      groundCards: this.groundRoles.map((_, i) => ({ id: `ground-${i}`, label: `Ground Card ${i + 1}` })),
      hasPerformedAction: false,
      lastActionResult: null,
      initialActiveRole: slot ? slot.roleName : local.originalRole,
      currentActiveRoleStartedAt: Date.now(),
      hasVoted: false,
      votedForId: null,
      winners: null,
      isDraw: false,
      eliminatedPlayerId: null,
      votes: [],
      playerRoles: [],
      actionHistory: [],
    });

    if (slot) {
      this.schedule(() => {
        if (!local.hasActed) {
          this.autoActPlayer(local);
          this.syncLocalNightStore();
        }
        this.advanceNightSlot();
      }, slot.seconds * 1000);
    }
  }

  skipToMyTurn(): void {
    if (useGameStore.getState().phase !== "night") return;
    const local = this.simPlayers[0];
    if (!local) return;
    const targetIdx = this.roleQueue.findIndex(
      (item) => item.roleName.toLowerCase() === local.originalRole.toLowerCase(),
    );
    if (targetIdx < 0) return;

    this.clearTimers();
    if (this.queueIndex < targetIdx) {
      for (let i = Math.max(0, this.queueIndex); i < targetIdx; i += 1) {
        this.runBotSlot(this.roleQueue[i].roleName);
      }
      this.queueIndex = targetIdx - 1;
      this.advanceNightSlot();
      return;
    }

    for (let i = Math.max(0, this.queueIndex); i < this.roleQueue.length; i += 1) {
      this.runBotSlot(this.roleQueue[i].roleName);
    }
    this.startDiscussion();
  }

  private advanceNightSlot(): void {
    this.clearTimers();
    this.queueIndex += 1;
    if (this.queueIndex >= this.roleQueue.length) {
      this.startDiscussion();
      return;
    }

    const slot = this.roleQueue[this.queueIndex];
    const local = this.simPlayers[0];
    const isLocalSlot = local && local.originalRole.toLowerCase() === slot.roleName.toLowerCase();

    useGameStore.setState({
      initialActiveRole: slot.roleName,
      currentActiveRoleStartedAt: Date.now(),
    });

    if (isLocalSlot) {
      this.runBotSlot(slot.roleName, true);
      this.schedule(() => {
        if (!local.hasActed) {
          this.autoActPlayer(local);
          this.syncLocalNightStore();
        }
        this.advanceNightSlot();
      }, slot.seconds * 1000);
    } else {
      this.schedule(() => {
        this.runBotSlot(slot.roleName);
      }, 1400);
      this.schedule(() => {
        this.advanceNightSlot();
      }, slot.seconds * 1000);
    }
  }

  private runBotSlot(roleName: string, excludeLocal = false): void {
    const bots = this.simPlayers.filter(
      (p) =>
        (!excludeLocal || p.id !== SANDBOX_LOCAL_ID) &&
        p.id !== SANDBOX_LOCAL_ID &&
        !p.hasActed &&
        p.originalRole.toLowerCase() === roleName.toLowerCase(),
    );
    bots.forEach((bot) => this.autoActPlayer(bot));
  }

  performLocalNightAction(action: Record<string, unknown>): void {
    const local = this.simPlayers[0];
    if (!local || local.hasActed) return;
    const isCloneFirst = action.type === "clone";
    const isCloneFollowUp = local.cloneAwaitingSecond;

    let result: Record<string, unknown>;
    if (isCloneFollowUp) {
      result = this.executeAction(local, local.currentRole, action);
      local.cloneAwaitingSecond = false;
      local.lastActionResult = {
        ...(local.cloneFirstResult ?? {}),
        secondActionResult: result,
        message: (result.message as string) || (local.cloneFirstResult?.message as string),
      };
      local.hasActed = true;
    } else {
      result = this.executeAction(local, local.originalRole, action);
      local.lastActionResult = result;
      if (isCloneFirst && result.needsSecondAction === true) {
        local.cloneAwaitingSecond = true;
        local.cloneFirstResult = result;
        this.syncLocalNightStore();
        return;
      }
      local.hasActed = true;
    }

    this.syncLocalNightStore();
    this.clearTimers();
    this.schedule(() => this.advanceNightSlot(), 4200);
  }

  private syncLocalNightStore(): void {
    const local = this.simPlayers[0];
    if (!local) return;
    useGameStore.setState({
      roleName: local.knownRole,
      hasPerformedAction: local.hasActed,
      lastActionResult: local.lastActionResult,
    });
  }

  private autoActPlayer(actor: SimPlayer): void {
    if (actor.hasActed) return;
    const others = this.simPlayers.filter((p) => p.id !== actor.id);
    const role = actor.originalRole.toLowerCase();
    let action: Record<string, unknown> = { type: role };

    if (role === "seer") {
      if (Math.random() > 0.45 && others.length > 0) {
        const target = others[Math.floor(Math.random() * others.length)];
        action = { type: "seer_player_role", targetPlayer: { id: target.id } };
      } else {
        action = { type: "seer_ground_roles", groundRole1: { id: "ground-0" }, groundRole2: { id: "ground-1" } };
      }
    } else if (role === "robber") {
      const target = others.find((p) => p.id === SANDBOX_LOCAL_ID && actor.id !== SANDBOX_LOCAL_ID && Math.random() < 0.45)
        ?? others[Math.floor(Math.random() * others.length)];
      action = { type: "robber", targetPlayer: { id: target.id } };
    } else if (role === "troublemaker") {
      const pair = shuffle(others).slice(0, 2);
      action = { type: "troublemaker", player1: { id: pair[0].id }, player2: { id: pair[1].id } };
    } else if (role === "drunk") {
      const idx = Math.floor(Math.random() * this.groundRoles.length);
      action = { type: "drunk", targetRoleId: `ground-${idx}` };
    } else if (role === "warlock") {
      const target = others[Math.floor(Math.random() * others.length)];
      action = { type: "warlock", targetPlayer: { id: target.id } };
    } else if (role === "joker") {
      const idx = Math.floor(Math.random() * this.groundRoles.length);
      action = { type: "joker", targetRoleId: `ground-${idx}` };
    } else if (role === "clone") {
      const target = others[Math.floor(Math.random() * others.length)];
      action = { type: "clone", targetPlayer: { id: target.id } };
    }

    const res = this.executeAction(actor, actor.originalRole, action);
    if (role === "clone" && res.needsSecondAction === true && typeof res.clonedRole === "string") {
      const secondRole = res.clonedRole.toLowerCase();
      let secondAction: Record<string, unknown> | null = null;
      if (secondRole === "seer") {
        const target = others[Math.floor(Math.random() * others.length)];
        secondAction = { type: "seer_player_role", targetPlayer: { id: target.id } };
      } else if (secondRole === "robber") {
        const target = others[Math.floor(Math.random() * others.length)];
        secondAction = { type: "robber", targetPlayer: { id: target.id } };
      } else if (secondRole === "troublemaker") {
        const pair = shuffle(others).slice(0, 2);
        secondAction = { type: "troublemaker", player1: { id: pair[0].id }, player2: { id: pair[1].id } };
      } else if (secondRole === "drunk") {
        secondAction = { type: "drunk", targetRoleId: "ground-0" };
      } else if (secondRole === "warlock") {
        const target = others[Math.floor(Math.random() * others.length)];
        secondAction = { type: "warlock", targetPlayer: { id: target.id } };
      }
      if (secondAction) {
        const secondResult = this.executeAction(actor, res.clonedRole, secondAction);
        actor.lastActionResult = {
          ...res,
          secondActionResult: secondResult,
          message: (secondResult.message as string) || (res.message as string),
        };
      } else {
        actor.lastActionResult = res;
      }
    } else {
      actor.lastActionResult = res;
    }
    actor.hasActed = true;
  }

  private resolveGroundIndex(id: unknown): number {
    if (typeof id !== "string") return 0;
    const m = /^ground-(\d+)$/.exec(id);
    if (m) {
      const idx = Number(m[1]);
      if (idx >= 0 && idx < this.groundRoles.length) return idx;
    }
    return 0;
  }

  private executeAction(
    actor: SimPlayer,
    roleName: string,
    action: Record<string, unknown>,
  ): Record<string, unknown> {
    const role = roleName.toLowerCase();
    const getTarget = (raw: unknown): SimPlayer | undefined => {
      const id = typeof raw === "object" && raw !== null ? (raw as { id?: string }).id : undefined;
      return this.simPlayers.find((p) => p.id === id);
    };

    switch (role) {
      case "werewolf": {
        const otherWolves = this.simPlayers.filter(
          (p) => p.id !== actor.id && p.currentRole.toLowerCase() === "werewolf",
        );
        if (otherWolves.length > 0) {
          return {
            isAlone: false,
            werewolves: otherWolves.map((w) => ({ id: w.id, name: w.name })),
            message: `The other Werewolves are: ${otherWolves.map((w) => w.name).join(", ")}`,
          };
        }
        const card = this.groundRoles[0] || ROLE_NAMES.SEER;
        return {
          isAlone: true,
          groundCard: card,
          message: `You are alone. You saw a ${card} on the ground`,
        };
      }

      case "minion": {
        const wolves = this.simPlayers.filter((p) => p.currentRole.toLowerCase() === "werewolf");
        return {
          werewolves: wolves.map((w) => ({ id: w.id, name: w.name })),
          message: wolves.length > 0
            ? `The Werewolves are: ${wolves.map((w) => w.name).join(", ")}`
            : "There are no Werewolves among the players",
        };
      }

      case "mason": {
        const masons = this.simPlayers.filter(
          (p) => p.id !== actor.id && p.originalRole.toLowerCase() === "mason",
        );
        return {
          masons: masons.map((m) => ({ id: m.id, name: m.name })),
          message: masons.length > 0
            ? `Fellow Mason: ${masons.map((m) => m.name).join(", ")}`
            : "You are the only Mason",
        };
      }

      case "seer": {
        if (action.type === "seer_player_role") {
          const target = getTarget(action.targetPlayer);
          if (target) {
            return {
              actionType: "player",
              playerName: target.name,
              role: target.currentRole,
              team: getRoleTeam(target.currentRole),
              message: `${target.name} is a ${target.currentRole}`,
            };
          }
        }
        const g1 = this.groundRoles[this.resolveGroundIndex((action.groundRole1 as { id?: string } | undefined)?.id)] || ROLE_NAMES.MASON;
        const g2 = this.groundRoles[this.resolveGroundIndex((action.groundRole2 as { id?: string } | undefined)?.id)] || ROLE_NAMES.DRUNK;
        return {
          actionType: "ground",
          groundRole1: g1,
          groundRole2: g2,
          message: `You saw ${g1} and ${g2} on the ground`,
        };
      }

      case "robber": {
        const target = getTarget(action.targetPlayer);
        if (!target) return { message: "No player robbed" };
        const stolen = target.currentRole;
        target.currentRole = actor.currentRole;
        actor.currentRole = stolen;
        actor.knownRole = stolen;
        return {
          newRole: stolen,
          newTeam: getRoleTeam(stolen),
          targetPlayerId: target.id,
          targetPlayerName: target.name,
          message: `You stole the ${stolen} role from ${target.name}`,
        };
      }

      case "troublemaker": {
        const p1 = getTarget(action.player1);
        const p2 = getTarget(action.player2);
        if (!p1 || !p2) return { message: "No swap performed" };
        const temp = p1.currentRole;
        p1.currentRole = p2.currentRole;
        p2.currentRole = temp;
        return {
          player1Id: p1.id,
          player2Id: p2.id,
          player1Name: p1.name,
          player2Name: p2.name,
          message: `You swapped ${p1.name} and ${p2.name}'s roles`,
        };
      }

      case "drunk": {
        const idx = this.resolveGroundIndex(action.targetRoleId);
        const prev = actor.currentRole;
        actor.currentRole = this.groundRoles[idx];
        this.groundRoles[idx] = prev;
        return {
          success: true,
          message: "You swapped your role with a ground card",
        };
      }

      case "warlock": {
        const target = getTarget(action.targetPlayer);
        if (!target) return { message: "No hex cast" };
        const idx = Math.floor(Math.random() * this.groundRoles.length);
        const targetRole = target.currentRole;
        target.currentRole = this.groundRoles[idx];
        this.groundRoles[idx] = targetRole;
        return {
          targetId: target.id,
          targetName: target.name,
          message: `You swapped ${target.name}'s role with a random ground card`,
        };
      }

      case "joker": {
        const idx = this.resolveGroundIndex(action.targetRoleId);
        const card = this.groundRoles[idx];
        return {
          groundRole: card,
          message: `You saw a ${card} on the ground`,
        };
      }

      case "insomniac": {
        const changed = actor.currentRole !== actor.originalRole;
        actor.knownRole = actor.currentRole;
        return {
          originalRole: actor.originalRole,
          currentRole: actor.currentRole,
          hasChanged: changed,
          message: changed
            ? `Your role changed from ${actor.originalRole} to ${actor.currentRole}`
            : `Your role is still ${actor.currentRole}`,
        };
      }

      case "oracle": {
        const otherResults = this.simPlayers.filter((p) => p.id !== actor.id && p.lastActionResult);
        if (otherResults.length === 0) {
          return { hasVision: false, message: "The spirits are silent — no visions came tonight." };
        }
        const picked = otherResults[Math.floor(Math.random() * otherResults.length)];
        const vision = this.formatOracleVision(picked.originalRole, picked.lastActionResult!);
        return {
          hasVision: true,
          sourceRole: picked.originalRole,
          vision,
          message: vision,
        };
      }

      case "clone": {
        const target = getTarget(action.targetPlayer);
        if (!target) return { message: "No target cloned" };
        const copied = target.originalRole;
        actor.currentRole = copied;
        actor.knownRole = copied;
        actor.wasClone = true;
        const needsSecondAction = CLONE_ACTIVE_ROLES.includes(copied.toLowerCase());
        return {
          clonedRole: copied,
          clonedRoleTeam: getRoleTeam(copied),
          targetPlayerId: target.id,
          targetPlayerName: target.name,
          needsSecondAction,
          message: needsSecondAction
            ? `You cloned ${target.name} and became a ${copied}. Now perform their ritual!`
            : `You cloned ${target.name} and became a ${copied}.`,
        };
      }

      default:
        return { message: "Action performed" };
    }
  }

  private formatOracleVision(roleName: string, res: Record<string, unknown>): string {
    switch (roleName.toLowerCase()) {
      case "werewolf":
        return res.isAlone
          ? `The Werewolf saw a ${String(res.groundCard)} on the ground.`
          : "The Werewolf spotted their pack in the dark.";
      case "seer":
        return res.actionType === "player"
          ? `The Seer saw a ${String(res.role)}.`
          : `The Seer saw ${String(res.groundRole1)} and ${String(res.groundRole2)} on the ground.`;
      case "robber":
        return `The Robber stole a ${String(res.newRole)}.`;
      case "troublemaker":
        return "The Troublemaker swapped two sleeping villagers.";
      case "warlock":
        return "The Warlock cursed a villager with a center card.";
      default:
        return `The ${roleName} acted in the dark.`;
    }
  }

  startDiscussion(): void {
    this.clearTimers();
    if (this.simPlayers.length === 0) this.dealDeck();
    const totalSeconds = this.timerMinutes * 60;
    useGameStore.setState({
      phase: "discussion",
      timerSeconds: totalSeconds,
      currentTimerSec: totalSeconds,
      startedAt: Date.now(),
      initialActiveRole: null,
      currentActiveRoleStartedAt: null,
    });
    this.schedule(() => {
      villageEvents.emitState(INITIAL_POSITIONS);
    }, 80);
  }

  startVote(): void {
    this.clearTimers();
    if (this.simPlayers.length === 0) this.dealDeck();
    this.votes = [];
    const players = useGameStore.getState().players.map((p) => ({ ...p, hasVoted: false }));
    useGameStore.setState({
      phase: "vote",
      hasVoted: false,
      votedForId: null,
      players,
    });
    players.slice(1).forEach((bot, idx) => {
      this.schedule(() => {
        if (useGameStore.getState().phase !== "vote") return;
        this.castBotVote(bot.id);
      }, 900 + idx * 450);
    });
  }

  private castBotVote(botId: string): void {
    if (this.votes.some((v) => v.voter === botId)) return;
    const others = this.simPlayers.filter((p) => p.id !== botId);
    const wolves = others.filter((p) => p.currentRole.toLowerCase() === "werewolf");
    const target =
      wolves.length > 0 && Math.random() < 0.55
        ? wolves[Math.floor(Math.random() * wolves.length)].id
        : Math.random() < 0.14
          ? "noWerewolf"
          : others[Math.floor(Math.random() * others.length)].id;

    this.votes.push({ voter: botId, vote: target });
    const players = useGameStore.getState().players.map((p) =>
      p.id === botId ? { ...p, hasVoted: true } : p,
    );
    useGameStore.setState({ players });

    if (this.votes.length >= this.simPlayers.length) {
      this.schedule(() => this.finishResults(), 450);
    }
  }

  castLocalVote(targetId: string): void {
    if (this.votes.some((v) => v.voter === SANDBOX_LOCAL_ID)) return;
    this.votes.push({ voter: SANDBOX_LOCAL_ID, vote: targetId });
    const players = useGameStore.getState().players.map((p) =>
      p.id === SANDBOX_LOCAL_ID ? { ...p, hasVoted: true } : p,
    );
    useGameStore.setState({ hasVoted: true, votedForId: targetId, players });

    const unvotedBots = this.simPlayers.filter(
      (p) => p.id !== SANDBOX_LOCAL_ID && !this.votes.some((v) => v.voter === p.id),
    );
    if (unvotedBots.length === 0) {
      this.schedule(() => this.finishResults(), 500);
    } else {
      unvotedBots.forEach((b, i) => {
        this.schedule(() => this.castBotVote(b.id), 350 + i * 220);
      });
    }
  }

  forceVotes(): void {
    this.simPlayers.forEach((p) => {
      if (!this.votes.some((v) => v.voter === p.id)) {
        const others = this.simPlayers.filter((o) => o.id !== p.id);
        const pick = others[Math.floor(Math.random() * others.length)]?.id || "noWerewolf";
        this.votes.push({ voter: p.id, vote: pick });
      }
    });
    this.finishResults();
  }

  finishResults(): void {
    this.clearTimers();
    if (this.simPlayers.length === 0) this.dealDeck();
    if (this.votes.length === 0) {
      this.simPlayers.forEach((p) => {
        const others = this.simPlayers.filter((o) => o.id !== p.id);
        this.votes.push({ voter: p.id, vote: others[Math.floor(Math.random() * others.length)].id });
      });
    }

    const tally = new Map<string, number>();
    this.votes.forEach((v) => tally.set(v.vote, (tally.get(v.vote) ?? 0) + 1));
    const maxVotes = Math.max(...Array.from(tally.values()));
    const top = Array.from(tally.entries()).filter(([, count]) => count === maxVotes);

    let winners: Team = Team.Villain;
    let isDraw = false;
    let eliminatedPlayerId: string | null = null;

    if (top.length > 1) {
      isDraw = true;
      const tiedIds = top.map(([id]) => id).filter((id) => id !== "noWerewolf");
      const allWolves =
        tiedIds.length > 0 &&
        tiedIds.every((id) => this.simPlayers.find((p) => p.id === id)?.currentRole === "Werewolf");
      const jokerTied = tiedIds.some(
        (id) => getRoleTeam(this.simPlayers.find((p) => p.id === id)?.currentRole || "") === Team.Neutral,
      );
      winners = allWolves ? Team.Village : jokerTied ? Team.Neutral : Team.Villain;
    } else {
      const voted = top[0][0];
      if (voted === "noWerewolf") {
        const hasWolf = this.simPlayers.some((p) => p.currentRole === "Werewolf");
        winners = hasWolf ? Team.Villain : Team.Village;
      } else {
        eliminatedPlayerId = voted;
        const targetRole = this.simPlayers.find((p) => p.id === voted)?.currentRole || "";
        const targetTeam = getRoleTeam(targetRole);
        if (targetTeam === Team.Neutral) winners = Team.Neutral;
        else if (targetRole === "Minion") winners = Team.Villain;
        else if (targetTeam === Team.Villain) winners = Team.Village;
        else winners = Team.Villain;
      }
    }

    const actionHistory: Array<{ role: string; playerName: string; description: string }> = [];
    for (const roleName of SANDBOX_ROLES) {
      const actors = this.simPlayers.filter((p) => p.originalRole === roleName);
      for (const p of actors) {
        if (!p.lastActionResult) continue;
        actionHistory.push({
          role: roleName,
          playerName: p.name,
          description: String(p.lastActionResult.message || "Performed their action"),
        });
      }
    }

    useGameStore.setState({
      phase: "results",
      winners,
      isDraw,
      eliminatedPlayerId,
      votes: [...this.votes],
      playerRoles: this.simPlayers.map((p) => ({
        playerId: p.id,
        name: p.name,
        role: p.currentRole,
      })),
      actionHistory,
    });
  }

  jumpToPhase(phase: "waiting" | "role" | "night" | "discussion" | "vote" | "results"): void {
    switch (phase) {
      case "waiting":
        this.start({ allReady: true });
        break;
      case "role":
        this.startGame();
        break;
      case "night":
        this.testNightRole(useGameStore.getState().originalRole || ROLE_NAMES.SEER);
        break;
      case "discussion":
        if (this.simPlayers.length === 0) this.dealDeck();
        this.simPlayers.forEach((p) => this.autoActPlayer(p));
        this.syncLocalNightStore();
        this.startDiscussion();
        break;
      case "vote":
        if (this.simPlayers.length === 0) this.dealDeck();
        this.startVote();
        break;
      case "results":
        if (this.simPlayers.length === 0) this.dealDeck();
        this.simPlayers.forEach((p) => this.autoActPlayer(p));
        this.finishResults();
        break;
    }
  }
}

export const sandboxController = new SandboxController();
