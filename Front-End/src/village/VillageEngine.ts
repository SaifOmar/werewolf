import { Application, Container, Point } from "pixi.js";
import { VILLAGE_WORLD, type VillagePosition } from "@werewolf/shared";
import { createVillageAvatar, createVillageEnvironment, createWalkTargetMarker, type DynamicLight } from "./villageArt";
import { createNightEffects } from "./nightEffects";
import { getRoleTeamColor, NO_WEREWOLF_SPOT } from "./resultsReplay";
import type {
  NightChoreographyCue,
  NightInteractable,
  NightState,
  ResultsRevealState,
  RoleRevealSceneState,
  SuspectTag,
  VillageAvatarHandle,
  VillageMode,
  VillagePlayerView,
  VoteBeamLine,
} from "./types";
import { villageEvents } from "./villageEvents";

export interface VillageEngineOptions {
  container: HTMLElement;
  localPlayerId: string;
  mode: VillageMode;
  players: VillagePlayerView[];
  onLocalMove: (pos: VillagePosition) => void;
  onProximityChange?: (target: NightInteractable | null) => void;
  onInteractableTrigger?: (target: NightInteractable) => void;
}

interface Actor {
  view: VillagePlayerView;
  avatar: VillageAvatarHandle;
  position: VillagePosition;
  target: VillagePosition;
  home: { x: number; y: number };
}

interface ScriptWaypoint {
  x: number;
  y: number;
  speed: number;
  onArrive?: () => void;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

const toCssHex = (color: number): string => `#${color.toString(16).padStart(6, "0")}`;

const SUSPECT_TAG_META: Record<SuspectTag, { label: string; color: number }> = {
  sus: { label: "? SUS", color: 0xe8c84a },
  wolf: { label: "WOLF", color: 0xd93838 },
  safe: { label: "SAFE", color: 0x3ddc84 },
  joker: { label: "JOKER", color: 0xb784f7 },
};

export class VillageEngine {
  private readonly options: VillageEngineOptions;
  private app: Application | null = null;
  private destroyed = false;
  private initPending = false;
  private elapsedSec = 0;
  private localPlayerId: string;
  private mode: VillageMode;
  private players: VillagePlayerView[];
  private worldContainer = new Container();
  private actorLayer = new Container();
  private environment = createVillageEnvironment();
  private walkMarker = createWalkTargetMarker();
  private nightEffects = createNightEffects();
  private actors = new Map<string, Actor>();
  private localPosition: VillagePosition = { x: VILLAGE_WORLD.CENTER_X, y: VILLAGE_WORLD.CENTER_Y - 120, facing: "right", moving: false };
  private walkTarget: { x: number; y: number } | null = null;
  private joystick = { x: 0, y: 0 };
  private keys = new Set<string>();
  private lastMoveAt = 0;
  private wasMoving = false;
  private cameraX: number = VILLAGE_WORLD.CENTER_X;
  private cameraY: number = VILLAGE_WORLD.CENTER_Y;
  private cameraScale = 0;
  private cameraInitialized = false;
  private nightState: NightState = { isAwake: false, canMove: false, interactables: [], cue: null };
  private roleState: RoleRevealSceneState | null = null;
  private resultsState: ResultsRevealState | null = null;
  private lastCueId: string | null = null;
  private lastEliminationKey: string | null = null;
  private nearestInteractableId: string | null = null;
  private pendingInteractTarget: NightInteractable | null = null;
  private suspectTags: Record<string, SuspectTag> = {};
  private scriptWaypoints: ScriptWaypoint[] = [];
  private unsubscribers: Array<() => void> = [];

  constructor(options: VillageEngineOptions) {
    this.options = options;
    this.localPlayerId = options.localPlayerId;
    this.mode = options.mode;
    this.players = options.players;
  }

  async init(): Promise<void> {
    if (this.app || this.destroyed) return;
    const app = new Application();
    this.app = app;
    this.initPending = true;
    try {
      await app.init({ preference: "webgpu", background: "#07060a", antialias: true, resolution: Math.min(window.devicePixelRatio || 1, 2), autoDensity: true, resizeTo: this.options.container });
    } catch (error) {
      this.initPending = false;
      if (this.app === app) this.app = null;
      throw error;
    }
    this.initPending = false;
    if (this.destroyed) {
      app.destroy(true, { children: true });
      if (this.app === app) this.app = null;
      return;
    }
    app.canvas.style.touchAction = "none";
    app.canvas.style.display = "block";
    this.actorLayer.sortableChildren = true;
    // Mount all 2.5D Y-sortable world props (buildings, trees, campfire, card table, lamps) into the shared depth layer!
    for (const prop of this.environment.sortableProps) {
      prop.node.zIndex = prop.sortY;
      this.actorLayer.addChild(prop.node);
    }
    this.worldContainer.addChild(
      this.environment.groundLayer,
      this.walkMarker.root,
      this.actorLayer,
      this.environment.atmosphereLayer,
      this.nightEffects.root,
    );
    app.stage.addChild(this.worldContainer);
    this.options.container.appendChild(app.canvas);
    this.setPlayers(this.players);
    this.unsubscribers = [
      villageEvents.onState((positions) => this.applyPositions(positions)),
      villageEvents.onMove((payload) => this.applyMove(payload)),
      villageEvents.onEmote((payload) => this.actors.get(payload.playerId)?.avatar.showEmote(payload.emote)),
    ];
    this.applyPositions(villageEvents.getLatestPositions());
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onWindowBlur);
    app.canvas.addEventListener("pointerdown", this.onPointerDown);
    app.ticker.add(this.tick);
  }

  setPlayers(players: VillagePlayerView[]): void {
    this.players = players;
    const activeIds = new Set(players.map((player) => player.id));
    for (const [id, actor] of this.actors) {
      if (!activeIds.has(id)) {
        this.actorLayer.removeChild(actor.avatar.root);
        actor.avatar.root.destroy({ children: true });
        this.actors.delete(id);
      }
    }
    players.forEach((view, index) => {
      const angle = (index / Math.max(players.length, 1)) * Math.PI * 2 - Math.PI / 2;
      const home = {
        x: VILLAGE_WORLD.CENTER_X + Math.cos(angle) * VILLAGE_WORLD.SPAWN_RADIUS_X,
        y: VILLAGE_WORLD.CENTER_Y + Math.sin(angle) * VILLAGE_WORLD.SPAWN_RADIUS_Y,
      };
      let actor = this.actors.get(view.id);
      const wasReady = actor?.view.isReady ?? false;
      if (!actor) {
        const position: VillagePosition = {
          x: home.x,
          y: home.y,
          facing: Math.cos(angle) >= 0 ? "left" : "right",
          moving: false,
        };
        const avatar = createVillageAvatar(view.id, view.name);
        actor = { view, avatar, position, target: { ...position }, home };
        this.actors.set(view.id, actor);
        this.actorLayer.addChild(avatar.root);
        if (view.id === this.localPlayerId && !this.cameraInitialized) {
          this.localPosition = { ...position };
        }
      } else if (this.mode === "role" && !wasReady && view.isReady) {
        const px = view.id === this.localPlayerId ? this.localPosition.x : actor.position.x;
        const py = view.id === this.localPlayerId ? this.localPosition.y : actor.position.y;
        this.nightEffects.spawnHalo(px, py, 0x6dd66d, 1.8);
        this.nightEffects.spawnBurst(px, py - 22, 0xe8c84a, "READY", 1.25);
      }
      actor.home = home;
      actor.view = view;
      actor.avatar.setName(view.name);
      actor.avatar.setStatus({ isReady: view.isReady, isHost: view.isHost, isConnected: view.isConnected, isLocal: view.id === this.localPlayerId });
    });
    this.syncNightSleepState();
    this.syncSuspectBadges();
    this.syncResultsVisuals();
  }

  setSuspectTags(tags: Record<string, SuspectTag>): void {
    this.suspectTags = tags;
    this.syncSuspectBadges();
  }

  private syncSuspectBadges(): void {
    if (this.mode === "results") return;
    for (const [id, actor] of this.actors) {
      const tag = this.suspectTags[id];
      if (tag && SUSPECT_TAG_META[tag]) {
        const meta = SUSPECT_TAG_META[tag];
        actor.avatar.setRoleBadge(meta.label, meta.color);
      } else {
        actor.avatar.setRoleBadge(null);
      }
    }
  }

  setMode(mode: VillageMode): void {
    const prev = this.mode;
    this.mode = mode;
    if (prev !== mode) {
      this.scriptWaypoints = [];
      this.pendingInteractTarget = null;
      this.nightEffects.clear();
      this.lastCueId = null;
      this.lastEliminationKey = null;
      if (mode === "role" || mode === "night" || mode === "vote" || mode === "results") {
        this.walkTarget = null;
        this.joystick = { x: 0, y: 0 };
        this.resetActorsToHome();
      }
      if (mode !== "results") {
        this.syncSuspectBadges();
      }
      this.syncNightSleepState();
      this.syncResultsVisuals();
    }
  }

  setNightState(state: NightState): void {
    const wasCanMove = this.nightState.canMove;
    this.nightState = state;
    if (!state.canMove && wasCanMove) {
      this.walkTarget = null;
      this.pendingInteractTarget = null;
      this.joystick = { x: 0, y: 0 };
      if (this.nearestInteractableId !== null) {
        this.nearestInteractableId = null;
        this.options.onProximityChange?.(null);
      }
    }
    if (this.pendingInteractTarget && !state.interactables.some((i) => i.id === this.pendingInteractTarget?.id)) {
      this.pendingInteractTarget = null;
    }
    if (this.mode === "night" || this.mode === "vote" || this.mode === "role") {
      this.nightEffects.setInteractables(state.canMove ? state.interactables : [], this.nearestInteractableId);
    }
    if (this.mode === "vote") {
      this.syncLocalVoteBeam();
    }
    this.syncNightSleepState();
    if ((this.mode === "night" || this.mode === "vote") && state.cue && state.cue.id !== this.lastCueId) {
      this.lastCueId = state.cue.id;
      this.playNightCue(state.cue);
    }
  }

  setRoleState(state: RoleRevealSceneState | null): void {
    const prev = this.roleState;
    this.roleState = state;
    if (this.mode !== "role" || !state) return;
    const styleChanged = prev?.style !== state.style;
    if (styleChanged) {
      this.walkTarget = null;
      this.pendingInteractTarget = null;
      this.joystick = { x: 0, y: 0 };
      this.scriptWaypoints = [];
      if (state.style !== "walk" || !state.hasDrawn) {
        this.resetActorsToHome();
      }
      if (state.style === "deal") {
        this.nightEffects.spawnShockwave(VILLAGE_WORLD.CENTER_X, VILLAGE_WORLD.CENTER_Y - 58, 0xe8c84a, 155, 1.1);
        this.nightEffects.spawnBurst(VILLAGE_WORLD.CENTER_X, VILLAGE_WORLD.CENTER_Y - 58, 0xe8c84a, undefined, 1.2);
      }
    }
    if (state.style === "walk" && state.hasDrawn && !prev?.hasDrawn) {
      this.nightEffects.spawnShockwave(VILLAGE_WORLD.CENTER_X, VILLAGE_WORLD.CENTER_Y - 58, 0xe8c84a, 165, 1.15);
      this.nightEffects.spawnBurst(VILLAGE_WORLD.CENTER_X, VILLAGE_WORLD.CENTER_Y - 58, 0xe8c84a, "FATE DRAWN", 1.4);
    }
    if (state.style === "walk" && state.confirmed && !prev?.confirmed) {
      const localActor = this.actors.get(this.localPlayerId);
      if (localActor) {
        this.scriptWaypoints = [{ x: localActor.home.x, y: localActor.home.y, speed: 250 }];
      }
    }
    if (state.peeking && !prev?.peeking) {
      const originX = state.style === "deal" ? VILLAGE_WORLD.CENTER_X : this.localPosition.x;
      const originY = state.style === "deal" ? VILLAGE_WORLD.CENTER_Y - 58 : this.localPosition.y;
      this.nightEffects.spawnShockwave(originX, originY, state.accentColor, 340, 1.35);
      this.nightEffects.spawnHalo(this.localPosition.x, this.localPosition.y, state.accentColor, 1.8);
      if (state.teamTone === "villain") {
        this.nightEffects.spawnPredatorEyes(VILLAGE_WORLD.CENTER_X, 185, 1.9);
      }
    }
  }

  setResultsState(state: ResultsRevealState): void {
    this.resultsState = state;
    this.syncResultsVisuals();
    if (this.mode === "results" && state.replayStep && state.replayStep.cue.id !== this.lastCueId) {
      this.lastCueId = state.replayStep.cue.id;
      this.playReplayCue(state.replayStep.actorId, state.replayStep.cue);
    }
  }

  setLocalPlayerId(playerId: string): void {
    this.localPlayerId = playerId;
    this.setPlayers(this.players);
  }

  setJoystickVector(dx: number, dy: number): void {
    const magnitude = Math.hypot(dx, dy);
    const scale = magnitude > 1 ? 1 / magnitude : 1;
    this.joystick = { x: dx * scale, y: dy * scale };
    if (magnitude > 0) this.walkTarget = null;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.unsubscribers.forEach((unsubscribe) => unsubscribe());
    this.unsubscribers = [];
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onWindowBlur);
    const app = this.app;
    if (app && !this.initPending) {
      app.canvas.removeEventListener("pointerdown", this.onPointerDown);
      app.ticker.remove(this.tick);
      app.destroy(true, { children: true });
      this.app = null;
    }
    this.actors.clear();
  }

  private applyPositions(positions: Record<string, VillagePosition>): void {
    if (this.mode === "role" || this.mode === "night" || this.mode === "vote" || this.mode === "results") return;
    Object.entries(positions).forEach(([id, position]) => {
      if (id === this.localPlayerId) {
        this.localPosition = { ...position };
        if (!this.cameraInitialized) {
          this.cameraX = position.x;
          this.cameraY = position.y;
          this.cameraInitialized = true;
        }
        return;
      }
      const actor = this.actors.get(id);
      if (actor) {
        actor.position = { ...position };
        actor.target = { ...position };
      }
    });
  }

  private applyMove(payload: { playerId: string } & VillagePosition): void {
    if (this.mode === "role" || this.mode === "night" || this.mode === "vote" || this.mode === "results") return;
    if (payload.playerId === this.localPlayerId) return;
    const actor = this.actors.get(payload.playerId);
    if (actor) actor.target = { x: payload.x, y: payload.y, facing: payload.facing, moving: payload.moving };
  }

  private resolveTargetPoint(targetId: string): { x: number; y: number } | null {
    if (targetId === "noWerewolf" || targetId === "No Werewolf") {
      return { x: NO_WEREWOLF_SPOT.x, y: NO_WEREWOLF_SPOT.y };
    }
    const actor = this.actors.get(targetId);
    if (actor) return { x: actor.home.x, y: actor.home.y - 16 };
    for (const a of this.actors.values()) {
      if (a.view.name.toLowerCase() === targetId.toLowerCase()) {
        return { x: a.home.x, y: a.home.y - 16 };
      }
    }
    return null;
  }

  private syncLocalVoteBeam(): void {
    const targetId = this.nightState.votedTargetId;
    if (!targetId) {
      this.nightEffects.setVoteBeams([]);
      return;
    }
    const fromActor = this.actors.get(this.localPlayerId);
    const toPoint = this.resolveTargetPoint(targetId);
    if (!fromActor || !toPoint) {
      this.nightEffects.setVoteBeams([]);
      return;
    }
    this.nightEffects.setVoteBeams([
      {
        fromX: fromActor.home.x,
        fromY: fromActor.home.y - 16,
        toX: toPoint.x,
        toY: toPoint.y,
        color: targetId === "noWerewolf" ? 0xe8c84a : 0xd93838,
      },
    ]);
  }

  private syncResultsVisuals(): void {
    if (this.mode !== "results" || !this.resultsState) return;
    const { playerRoles, votes, eliminatedPlayerId, isDraw, winners, replayStep } = this.resultsState;
    for (const pr of playerRoles) {
      const actor = this.actors.get(pr.playerId);
      if (actor) {
        actor.avatar.setRoleBadge(pr.role, getRoleTeamColor(pr.role));
      }
    }
    if (replayStep) {
      this.nightEffects.setVoteBeams([]);
      return;
    }
    const beams: VoteBeamLine[] = [];
    for (const v of votes) {
      const fromPoint = this.resolveTargetPoint(v.voter);
      const toPoint = this.resolveTargetPoint(v.vote);
      if (fromPoint && toPoint) {
        beams.push({
          fromX: fromPoint.x,
          fromY: fromPoint.y,
          toX: toPoint.x,
          toY: toPoint.y,
          color: v.vote === "noWerewolf" || v.vote === "No Werewolf" ? 0xe8c84a : 0xd93838,
        });
      }
    }
    this.nightEffects.setVoteBeams(beams);
    const elimKey = `${winners}:${eliminatedPlayerId ?? ""}:${isDraw}`;
    if (elimKey !== this.lastEliminationKey && (winners || isDraw)) {
      this.lastEliminationKey = elimKey;
      if (eliminatedPlayerId) {
        const elimActor = this.actors.get(eliminatedPlayerId);
        if (elimActor) {
          const role = playerRoles.find((p) => p.playerId === eliminatedPlayerId)?.role ?? "ELIMINATED";
          const color = getRoleTeamColor(role);
          this.nightEffects.spawnHalo(elimActor.home.x, elimActor.home.y, color, 4.5);
          this.nightEffects.spawnBurst(elimActor.home.x, elimActor.home.y - 18, color, `OUT · ${role}`, 3.2);
        }
      } else if (isDraw) {
        this.nightEffects.spawnBurst(VILLAGE_WORLD.CENTER_X, VILLAGE_WORLD.CENTER_Y - 30, 0xe8c84a, "DRAW", 2.8);
      } else {
        this.nightEffects.spawnBurst(NO_WEREWOLF_SPOT.x, NO_WEREWOLF_SPOT.y, 0xe8c84a, "NO WEREWOLF", 2.8);
      }
    }
  }

  private playReplayCue(actorId: string, cue: NightChoreographyCue): void {
    const originActor = this.actors.get(actorId);
    const ox = originActor?.home.x ?? VILLAGE_WORLD.CENTER_X;
    const oy = originActor?.home.y ?? VILLAGE_WORLD.CENTER_Y;
    const tablePos = { x: VILLAGE_WORLD.CENTER_X, y: VILLAGE_WORLD.CENTER_Y - 58 };
    const color = cue.color ?? 0xe8c84a;
    const targets = (cue.targetPlayerIds ?? [])
      .map((id) => this.actors.get(id))
      .filter((a): a is Actor => Boolean(a));
    this.nightEffects.spawnHalo(ox, oy, color, 1.8);
    if (cue.kind === "troublemaker_swap" && targets[0] && targets[1]) {
      this.nightEffects.spawnSwapArc(targets[0].home.x, targets[0].home.y - 16, targets[1].home.x, targets[1].home.y - 16, color, 1.7);
      this.nightEffects.spawnBurst((targets[0].home.x + targets[1].home.x) / 2, (targets[0].home.y + targets[1].home.y) / 2 - 20, color, cue.label, 1.7);
    } else if (cue.kind === "sneak_swap" && targets[0]) {
      this.nightEffects.spawnSwapArc(ox, oy - 16, targets[0].home.x, targets[0].home.y - 16, color, 1.7);
      this.nightEffects.spawnBurst(targets[0].home.x, targets[0].home.y - 18, color, cue.label, 1.7);
    } else if (cue.kind === "warlock_hex" && targets[0]) {
      this.nightEffects.spawnBeam(ox, oy - 18, targets[0].home.x, targets[0].home.y - 18, color, 1.5);
      this.nightEffects.spawnSwapArc(targets[0].home.x, targets[0].home.y - 16, tablePos.x, tablePos.y, color, 1.7);
      this.nightEffects.spawnBurst(targets[0].home.x, targets[0].home.y - 20, color, cue.label, 1.7);
    } else if (cue.kind === "sneak_table") {
      this.nightEffects.spawnBeam(ox, oy - 18, tablePos.x, tablePos.y, color, 1.5);
      this.nightEffects.spawnBurst(tablePos.x, tablePos.y, color, cue.label, 1.7);
    } else if (targets.length > 0) {
      targets.forEach((t, idx) => {
        this.nightEffects.spawnBeam(ox, oy - 18, t.home.x, t.home.y - 18, color, 1.7);
        this.nightEffects.spawnHalo(t.home.x, t.home.y, color, 1.8);
        if (idx === 0) this.nightEffects.spawnBurst(t.home.x, t.home.y - 20, color, cue.label, 1.7);
      });
    } else {
      this.nightEffects.spawnBurst(ox, oy - 20, color, cue.label, 1.7);
    }
  }

  private resetActorsToHome(): void {
    for (const [id, actor] of this.actors) {
      const facing = actor.home.x >= VILLAGE_WORLD.CENTER_X ? "left" : "right";
      const pos: VillagePosition = { x: actor.home.x, y: actor.home.y, facing, moving: false };
      actor.position = { ...pos };
      actor.target = { ...pos };
      if (id === this.localPlayerId) {
        this.localPosition = { ...pos };
      }
    }
  }

  private syncNightSleepState(): void {
    const isNight = this.mode === "night";
    const localAwake = this.nightState.isAwake || this.scriptWaypoints.length > 0;
    for (const [id, actor] of this.actors) {
      if (!isNight) {
        actor.avatar.setSleeping(false);
      } else {
        actor.avatar.setSleeping(id !== this.localPlayerId || !localAwake);
      }
    }
  }

  private playNightCue(cue: NightChoreographyCue): void {
    const localActor = this.actors.get(this.localPlayerId);
    const home = localActor ? { ...localActor.home } : { x: this.localPosition.x, y: this.localPosition.y };
    const startX = this.localPosition.x;
    const startY = this.localPosition.y;
    const tablePos = { x: VILLAGE_WORLD.CENTER_X, y: VILLAGE_WORLD.CENTER_Y - 58 };
    const color = cue.color ?? 0xe8c84a;
    const targets = (cue.targetPlayerIds ?? [])
      .map((id) => this.actors.get(id))
      .filter((a): a is Actor => Boolean(a));

    this.scriptWaypoints = [];

    switch (cue.kind) {
      case "sneak_table": {
        this.nightEffects.spawnShockwave(startX, startY, color, 240, 1.3);
        this.nightEffects.spawnBurst(tablePos.x, tablePos.y, color, cue.label, 2.0);
        this.scriptWaypoints.push({ x: home.x, y: home.y, speed: 270 });
        break;
      }
      case "sneak_swap": {
        const target = targets[0];
        if (!target) {
          this.nightEffects.spawnBurst(startX, startY - 16, color, cue.label, 1.8);
          break;
        }
        this.nightEffects.spawnSwapArc(home.x, home.y - 16, target.home.x, target.home.y - 16, color, 1.8);
        this.nightEffects.spawnBurst(target.home.x, target.home.y - 18, color, cue.label, 2.0);
        this.scriptWaypoints.push({ x: home.x, y: home.y, speed: 280 });
        break;
      }
      case "troublemaker_swap": {
        const t1 = targets[0];
        const t2 = targets[1];
        if (!t1 || !t2) {
          this.nightEffects.spawnBurst(startX, startY - 16, color, cue.label, 1.8);
          break;
        }
        this.nightEffects.spawnHalo(t1.home.x, t1.home.y, color, 2.0);
        this.nightEffects.spawnHalo(t2.home.x, t2.home.y, color, 2.0);
        this.nightEffects.spawnSwapArc(t1.home.x, t1.home.y - 16, t2.home.x, t2.home.y - 16, color, 2.0);
        this.nightEffects.spawnBurst((t1.home.x + t2.home.x) / 2, (t1.home.y + t2.home.y) / 2 - 20, color, cue.label, 2.0);
        this.scriptWaypoints.push({ x: home.x, y: home.y, speed: 290 });
        break;
      }
      case "seer_beam": {
        const target = targets[0];
        if (target) {
          this.nightEffects.spawnBeam(startX, startY - 18, target.home.x, target.home.y - 18, color, 1.8);
          this.nightEffects.spawnHalo(target.home.x, target.home.y, color, 2.4);
          this.nightEffects.spawnShockwave(target.home.x, target.home.y, color, 160, 1.3);
          this.nightEffects.spawnBurst(target.home.x, target.home.y - 20, color, cue.label, 2.2);
          this.scriptWaypoints.push({ x: home.x, y: home.y, speed: 280 });
        } else {
          this.nightEffects.spawnBurst(tablePos.x, tablePos.y, color, cue.label, 2.0);
        }
        break;
      }
      case "pack_reveal":
      case "mason_bond": {
        this.nightEffects.spawnHalo(startX, startY, color, 2.4);
        this.nightEffects.spawnShockwave(startX, startY, color, cue.kind === "pack_reveal" ? 380 : 320, 1.7);
        targets.forEach((target, idx) => {
          this.nightEffects.spawnHalo(target.home.x, target.home.y, color, 2.8);
          this.nightEffects.spawnBeam(startX, startY - 18, target.home.x, target.home.y - 18, color, 2.2);
          if (cue.kind === "pack_reveal") {
            this.nightEffects.spawnPredatorEyes(target.home.x, target.home.y, 3.2);
          }
          if (idx === 0) {
            this.nightEffects.spawnBurst(target.home.x, target.home.y - 20, color, cue.label, 2.2);
          }
        });
        this.scriptWaypoints.push({ x: home.x, y: home.y, speed: 260 });
        break;
      }
      case "warlock_hex": {
        const target = targets[0];
        if (target) {
          this.nightEffects.spawnBeam(startX, startY - 18, target.home.x, target.home.y - 18, color, 1.6);
          this.nightEffects.spawnShockwave(target.home.x, target.home.y, color, 180, 1.4);
          this.nightEffects.spawnSwapArc(target.home.x, target.home.y - 16, tablePos.x, tablePos.y, color, 1.9);
          this.nightEffects.spawnBurst(target.home.x, target.home.y - 20, color, cue.label, 2.0);
          this.scriptWaypoints.push({ x: home.x, y: home.y, speed: 280 });
        } else {
          this.nightEffects.spawnBurst(tablePos.x, tablePos.y, color, cue.label, 1.8);
        }
        break;
      }
      case "clone_mirror": {
        const target = targets[0];
        if (target) {
          this.nightEffects.spawnBeam(target.home.x, target.home.y - 18, startX, startY - 18, color, 1.7);
          this.nightEffects.spawnShockwave(startX, startY, color, 170, 1.2);
          this.nightEffects.spawnBurst(startX, startY - 20, color, cue.label, 2.0);
        } else {
          this.nightEffects.spawnBurst(startX, startY - 20, color, cue.label, 1.8);
        }
        break;
      }
      case "self_peek": {
        this.nightEffects.spawnHalo(startX, startY, color, 2.2);
        this.nightEffects.spawnShockwave(startX, startY, color, 260, 1.5);
        this.nightEffects.spawnBurst(startX, startY - 20, color, cue.label, 2.2);
        this.scriptWaypoints.push({ x: home.x, y: home.y, speed: 260 });
        break;
      }
    }
    this.syncNightSleepState();
  }

  private updateNightScript(deltaSec: number): boolean {
    const next = this.scriptWaypoints[0];
    if (!next) {
      this.localPosition.moving = false;
      return false;
    }
    const dx = next.x - this.localPosition.x;
    const dy = next.y - this.localPosition.y;
    const dist = Math.hypot(dx, dy);
    const step = next.speed * deltaSec;
    if (dist <= step + 2) {
      this.localPosition.x = next.x;
      this.localPosition.y = next.y;
      this.scriptWaypoints.shift();
      next.onArrive?.();
      if (this.scriptWaypoints.length === 0) {
        this.localPosition.moving = false;
        this.syncNightSleepState();
        return false;
      }
      return true;
    }
    this.localPosition.x += (dx / dist) * step;
    this.localPosition.y += (dy / dist) * step;
    if (Math.abs(dx) > 0.01) this.localPosition.facing = dx < 0 ? "left" : "right";
    this.localPosition.moving = true;
    return true;
  }

  private updateNightProximity(): void {
    const isInteractivePhase = this.mode === "night" || this.mode === "vote" || this.mode === "role";
    if (!isInteractivePhase || !this.nightState.canMove) {
      if (this.nearestInteractableId !== null) {
        this.nearestInteractableId = null;
        this.nightEffects.setInteractables([], null);
        this.options.onProximityChange?.(null);
      }
      return;
    }
    let best: NightInteractable | null = null;
    let bestDist = Infinity;
    for (const item of this.nightState.interactables) {
      const dist = Math.hypot(this.localPosition.x - item.x, this.localPosition.y - item.y);
      if (dist <= item.radius && dist < bestDist) {
        best = item;
        bestDist = dist;
      }
    }
    const nextId = best?.id ?? null;
    if (nextId !== this.nearestInteractableId) {
      this.nearestInteractableId = nextId;
      this.nightEffects.setInteractables(this.nightState.interactables, nextId);
      this.options.onProximityChange?.(best);
    }
  }

  private tick = (ticker: { deltaMS: number }): void => {
    const deltaSec = Math.min(ticker.deltaMS / 1000, 0.1);
    this.elapsedSec += deltaSec;
    const isPrivateScene = this.mode === "role" || this.mode === "night" || this.mode === "vote" || this.mode === "results";
    const canRoamLocal = (this.mode === "night" || this.mode === "vote" || this.mode === "role") && this.nightState.canMove && this.scriptWaypoints.length === 0;
    const moving = isPrivateScene
      ? canRoamLocal
        ? this.updateLocal(deltaSec, false)
        : this.updateNightScript(deltaSec)
      : this.updateLocal(deltaSec, true);
    const lanternColor = this.nightState.lanternColor ?? 0xffc864;
    const dynamicLights: DynamicLight[] = [];
    for (const [id, actor] of this.actors) {
      const px = id === this.localPlayerId ? this.localPosition.x : actor.position.x;
      const py = id === this.localPlayerId ? this.localPosition.y : actor.position.y;
      const isAwakeActor =
        this.mode !== "night" || (id === this.localPlayerId && (this.nightState.isAwake || this.scriptWaypoints.length > 0));
      if (isAwakeActor) {
        const isLocal = id === this.localPlayerId;
        if (this.mode === "role") {
          const isRolePeeking = Boolean(this.roleState?.peeking);
          const isSpotlightLocal = isLocal && this.roleState?.style === "spotlight" && !this.roleState.confirmed;
          if (isLocal && isRolePeeking) {
            dynamicLights.push({
              x: px,
              y: py - 16,
              radius: 260,
              color: toCssHex(this.roleState!.accentColor),
              intensity: 0.98,
            });
          } else if (isSpotlightLocal) {
            dynamicLights.push({
              x: px,
              y: py - 16,
              radius: 185,
              color: "#e8c84a",
              intensity: 0.68,
            });
          } else if (actor.view.isReady) {
            dynamicLights.push({
              x: px,
              y: py - 14,
              radius: 112,
              color: "#7dd48e",
              intensity: isRolePeeking ? 0.2 : 0.48,
            });
          } else {
            dynamicLights.push({
              x: px,
              y: py - 14,
              radius: isLocal ? 105 : 64,
              color: "#e89e48",
              intensity: isRolePeeking ? 0.1 : isLocal ? 0.38 : 0.2,
            });
          }
        } else {
          dynamicLights.push({
            x: px,
            y: py - 14,
            radius: this.mode === "night" ? 195 : isLocal ? 92 : 64,
            color: this.mode === "night" ? toCssHex(lanternColor) : "#e89e48",
            intensity: this.mode === "night" ? 0.92 : isLocal ? 0.34 : 0.2,
          });
        }
      }
    }
    const roleMoodOverride = this.mode === "role" && this.roleState?.peeking ? -0.92 : undefined;
    this.environment.updateWithLights(this.elapsedSec, this.mode, dynamicLights, roleMoodOverride);
    this.walkMarker.update(deltaSec);
    if (this.mode === "night") {
      const localAwake = this.nightState.isAwake || this.scriptWaypoints.length > 0;
      this.nightEffects.setLantern(localAwake, this.localPosition.x, this.localPosition.y - 14, lanternColor);
      this.nightEffects.setDreamAmbience(!localAwake);
      const tetherActor =
        this.nightState.canMove && this.nightState.tetherFromPlayerId
          ? this.actors.get(this.nightState.tetherFromPlayerId)
          : undefined;
      if (tetherActor) {
        this.nightEffects.setTether(
          tetherActor.home,
          { x: this.localPosition.x, y: this.localPosition.y },
          this.nightState.tetherColor ?? 0xff8c42,
        );
      } else {
        this.nightEffects.setTether(null, null);
      }
      this.updateNightProximity();
    } else if (this.mode === "vote") {
      this.nightEffects.setLantern(false, this.localPosition.x, this.localPosition.y - 14);
      this.nightEffects.setDreamAmbience(false);
      this.nightEffects.setTether(null, null);
      this.updateNightProximity();
    } else if (this.mode === "role") {
      const lanternOn = Boolean(this.roleState?.peeking) || (this.roleState?.style === "spotlight" && !this.roleState.confirmed);
      const lanternHex = this.roleState?.peeking ? this.roleState.accentColor : 0xe8c84a;
      this.nightEffects.setLantern(lanternOn, this.localPosition.x, this.localPosition.y - 14, lanternHex);
      this.nightEffects.setDreamAmbience(false);
      this.nightEffects.setTether(null, null);
      this.updateNightProximity();
    } else {
      this.nightEffects.setLantern(false, this.localPosition.x, this.localPosition.y - 14);
      this.nightEffects.setDreamAmbience(false);
      this.nightEffects.setTether(null, null);
    }
    if (this.pendingInteractTarget && (this.mode === "night" || this.mode === "vote" || this.mode === "role") && this.nightState.canMove) {
      const target = this.pendingInteractTarget;
      const dist = Math.hypot(this.localPosition.x - target.x, this.localPosition.y - target.y);
      if (dist <= target.radius) {
        this.pendingInteractTarget = null;
        this.walkTarget = null;
        this.options.onInteractableTrigger?.(target);
      }
    }
    this.nightEffects.update(this.elapsedSec, deltaSec);
    for (const [id, actor] of this.actors) {
      if (id !== this.localPlayerId && !isPrivateScene) {
        const amount = 1 - Math.exp(-12 * deltaSec);
        actor.position.x += (actor.target.x - actor.position.x) * amount;
        actor.position.y += (actor.target.y - actor.position.y) * amount;
        actor.position.facing = actor.target.facing;
        actor.position.moving = actor.target.moving;
      }
      actor.avatar.root.position.set(id === this.localPlayerId ? this.localPosition.x : actor.position.x, id === this.localPlayerId ? this.localPosition.y : actor.position.y);
      actor.avatar.root.zIndex = actor.avatar.root.y;
      const pos = id === this.localPlayerId ? this.localPosition : actor.position;
      actor.avatar.setPose(pos.facing, id === this.localPlayerId ? moving : pos.moving, this.elapsedSec);
      actor.avatar.update(this.elapsedSec, deltaSec);
    }
    this.actorLayer.sortChildren();
    this.updateCamera(deltaSec);
  };

  private updateLocal(deltaSec: number, emitNetwork: boolean): boolean {
    const inputX = (this.keys.has("d") || this.keys.has("arrowright") ? 1 : 0) - (this.keys.has("a") || this.keys.has("arrowleft") ? 1 : 0) + this.joystick.x;
    const inputY = (this.keys.has("s") || this.keys.has("arrowdown") ? 1 : 0) - (this.keys.has("w") || this.keys.has("arrowup") ? 1 : 0) + this.joystick.y;
    const hasManualInput = Math.hypot(inputX, inputY) > 0.01;
    let dx = inputX;
    let dy = inputY;
    const speed = this.mode === "night" ? 285 : 210;
    let step = speed * deltaSec;
    let usingInput = hasManualInput;
    if (hasManualInput) {
      this.walkTarget = null;
      this.pendingInteractTarget = null;
      const magnitude = Math.hypot(dx, dy);
      if (magnitude > 1) {
        dx /= magnitude;
        dy /= magnitude;
      }
    } else if (this.walkTarget) {
      dx = this.walkTarget.x - this.localPosition.x;
      dy = this.walkTarget.y - this.localPosition.y;
      const distance = Math.hypot(dx, dy);
      if (distance <= 3) {
        this.walkTarget = null;
      } else {
        dx /= distance;
        dy /= distance;
        step = Math.min(distance, step);
        usingInput = true;
      }
    }
    let moved = false;
    if (usingInput) {
      const prevX = this.localPosition.x;
      const prevY = this.localPosition.y;
      this.localPosition.x += dx * step;
      this.localPosition.y += dy * step;
      if (Math.abs(dx) > 0.01) this.localPosition.facing = dx < 0 ? "left" : "right";
      this.constrainLocal();
      const actualDist = Math.hypot(this.localPosition.x - prevX, this.localPosition.y - prevY);
      moved = actualDist > 0.25;
      if (!hasManualInput && this.walkTarget && actualDist < 0.25) {
        this.walkTarget = null;
      }
    }
    const moving = moved;
    this.localPosition.moving = moving;
    if (emitNetwork) {
      const now = performance.now();
      if (moving && now - this.lastMoveAt >= 65) {
        this.options.onLocalMove({ ...this.localPosition });
        this.lastMoveAt = now;
      } else if (!moving && this.wasMoving) {
        this.options.onLocalMove({ ...this.localPosition, moving: false });
        this.lastMoveAt = now;
      }
    }
    this.wasMoving = moving;
    return moving;
  }

  private constrainLocal(): void {
    const resolved = this.clampWalkPoint(this.localPosition.x, this.localPosition.y);
    this.localPosition.x = resolved.x;
    this.localPosition.y = resolved.y;
  }

  private updateCamera(deltaSec: number): void {
    const app = this.app;
    if (!app) return;
    const { width, height } = app.screen;
    const isPrivate = this.mode === "role" || this.mode === "night" || this.mode === "vote" || this.mode === "results";
    const isRoleSpotlight = this.mode === "role" && this.roleState?.style === "spotlight" && !this.roleState.confirmed;
    const followLocal =
      !isPrivate ||
      isRoleSpotlight ||
      ((this.mode === "night" || this.mode === "vote" || this.mode === "role") && this.nightState.canMove);
    const minCoverScale = Math.max(width / VILLAGE_WORLD.WIDTH, height / VILLAGE_WORLD.HEIGHT);
    const isRolePeeking = this.mode === "role" && Boolean(this.roleState?.peeking);
    const peekZoom = isRolePeeking ? (isRoleSpotlight ? 1.09 : 1.15) : 1;
    const baseScale = (isRoleSpotlight
      ? clamp(Math.min(width / 540, height / 440), 1.05, 1.65)
      : !followLocal
        ? clamp(Math.min(width / 820, height / 660), 0.56, 1.15)
        : this.mode === "waiting"
          ? clamp(Math.min(width / 1060, height / 760), 0.72, 1.24)
          : clamp(Math.min(width / 820, height / 640), 0.72, 1.24)) * peekZoom;
    const targetScale = Math.max(baseScale, minCoverScale);
    const lerpFactor = 1 - Math.exp(-5 * deltaSec);
    if (this.cameraScale <= 0) {
      this.cameraScale = targetScale;
    } else {
      this.cameraScale += (targetScale - this.cameraScale) * lerpFactor;
    }
    const scale = Math.max(this.cameraScale, minCoverScale);
    this.worldContainer.scale.set(scale);
    let focusX: number;
    let focusY: number;
    if (isRoleSpotlight) {
      const desktopOffset = width >= 780 ? (width * 0.16) / targetScale : 0;
      const mobileOffsetY = width < 780 ? (height * 0.08) / targetScale : -18;
      focusX = this.localPosition.x + desktopOffset;
      focusY = this.localPosition.y + mobileOffsetY;
    } else if (followLocal) {
      focusX = this.mode === "waiting" ? this.localPosition.x * 0.42 + VILLAGE_WORLD.CENTER_X * 0.58 : this.localPosition.x;
      focusY = this.mode === "waiting" ? this.localPosition.y * 0.35 + VILLAGE_WORLD.CENTER_Y * 0.65 : this.localPosition.y;
    } else {
      focusX = VILLAGE_WORLD.CENTER_X;
      focusY = this.mode === "role" ? VILLAGE_WORLD.CENTER_Y - 12 : VILLAGE_WORLD.CENTER_Y;
    }
    this.cameraX += (focusX - this.cameraX) * lerpFactor;
    this.cameraY += (focusY - this.cameraY) * lerpFactor;
    const halfW = width / scale / 2;
    const halfH = height / scale / 2;
    const targetX = halfW * 2 >= VILLAGE_WORLD.WIDTH ? VILLAGE_WORLD.CENTER_X : clamp(this.cameraX, halfW, VILLAGE_WORLD.WIDTH - halfW);
    const targetY = halfH * 2 >= VILLAGE_WORLD.HEIGHT ? VILLAGE_WORLD.CENTER_Y : clamp(this.cameraY, halfH, VILLAGE_WORLD.HEIGHT - halfH);
    this.worldContainer.position.set(width / 2 - targetX * scale, height / 2 - targetY * scale);
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (event.target instanceof Element && event.target.closest("input, textarea, [contenteditable]")) return;
    const key = event.key.toLowerCase();
    if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
      this.keys.add(key);
      event.preventDefault();
    }
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.key.toLowerCase());
  };

  private onWindowBlur = (): void => {
    this.keys.clear();
  };

  private onPointerDown = (event: PointerEvent): void => {
    if (this.mode === "results") return;
    if ((this.mode === "night" || this.mode === "vote" || this.mode === "role") && !this.nightState.canMove) return;
    if (event.pointerType === "touch" && event.isPrimary === false) return;
    const canvas = this.app?.canvas;
    if (!canvas) return;
    const startX = event.clientX;
    const startY = event.clientY;
    const pointerId = event.pointerId;
    const cancel = (cancelEvent: PointerEvent) => {
      if (cancelEvent.pointerId !== pointerId) return;
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
    };
    const up = (upEvent: PointerEvent) => {
      if (upEvent.pointerId !== pointerId) return;
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      if (this.destroyed) return;
      if (Math.hypot(upEvent.clientX - startX, upEvent.clientY - startY) > 14) return;
      const bounds = canvas.getBoundingClientRect();
      const local = this.worldContainer.toLocal(new Point(upEvent.clientX - bounds.left, upEvent.clientY - bounds.top));
      if ((this.mode === "night" || this.mode === "vote" || this.mode === "role") && this.nightState.canMove) {
        let hit: NightInteractable | null = null;
        let hitDist = Infinity;
        for (const item of this.nightState.interactables) {
          const dist = Math.hypot(local.x - item.x, local.y - item.y);
          const pickRadius = Math.max(item.radius * 0.85, 62);
          if (dist <= pickRadius && dist < hitDist) {
            hit = item;
            hitDist = dist;
          }
        }
        if (hit) {
          const playerDist = Math.hypot(this.localPosition.x - hit.x, this.localPosition.y - hit.y);
          if (playerDist <= hit.radius) {
            this.pendingInteractTarget = null;
            this.walkTarget = null;
            this.options.onInteractableTrigger?.(hit);
            return;
          }
          this.pendingInteractTarget = hit;
          const clampedHit = this.clampWalkPoint(hit.x, hit.y);
          this.walkTarget = clampedHit;
          this.joystick = { x: 0, y: 0 };
          this.walkMarker.trigger(clampedHit.x, clampedHit.y);
          return;
        }
      }
      this.pendingInteractTarget = null;
      const targetPt = this.clampWalkPoint(local.x, local.y);
      this.walkTarget = targetPt;
      this.joystick = { x: 0, y: 0 };
      this.walkMarker.trigger(targetPt.x, targetPt.y);
    };
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
  };

  private clampWalkPoint(x: number, y: number): { x: number; y: number } {
    let tx = x;
    let ty = y;
    const cx = VILLAGE_WORLD.CENTER_X;
    const cy = VILLAGE_WORLD.CENTER_Y;
    for (let pass = 0; pass < 2; pass += 1) {
      const dx = tx - cx;
      const dy = ty - cy;
      const ellipse = Math.hypot(dx / VILLAGE_WORLD.WALK_RADIUS_X, dy / VILLAGE_WORLD.WALK_RADIUS_Y);
      if (ellipse > 1) {
        tx = cx + dx / ellipse;
        ty = cy + dy / ellipse;
      }
      const fireDx = tx - cx;
      const fireDy = ty - cy;
      const fireDistance = Math.hypot(fireDx, fireDy);
      if (fireDistance < VILLAGE_WORLD.CAMPFIRE_RADIUS) {
        const divisor = fireDistance || 1;
        tx = cx + ((fireDx || 0) / divisor) * VILLAGE_WORLD.CAMPFIRE_RADIUS;
        ty = cy + ((fireDy || -1) / divisor) * VILLAGE_WORLD.CAMPFIRE_RADIUS;
      }
      for (const obs of this.environment.obstacles) {
        const odx = tx - obs.x;
        const ody = ty - obs.y;
        const norm = Math.hypot(odx / obs.rx, ody / obs.ry);
        if (norm < 1) {
          if (norm < 0.0001) {
            ty = obs.y + (obs.y >= cy ? -obs.ry : obs.ry);
          } else {
            tx = obs.x + odx / norm;
            ty = obs.y + ody / norm;
          }
        }
      }
    }
    return { x: tx, y: ty };
  }
}
