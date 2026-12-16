import type { Container } from "pixi.js";
import type { VillageEmote, VillageFacing } from "@werewolf/shared";

export type VillageMode = "waiting" | "discussion" | "night" | "vote" | "results";

export type NightChoreographyKind =
  | "sneak_table"
  | "sneak_swap"
  | "troublemaker_swap"
  | "seer_beam"
  | "pack_reveal"
  | "mason_bond"
  | "warlock_hex"
  | "clone_mirror"
  | "self_peek";

export interface NightChoreographyCue {
  id: string;
  kind: NightChoreographyKind;
  targetPlayerIds?: string[];
  color?: number;
  label?: string;
}

export interface NightInteractable {
  id: string;
  kind: "player" | "table" | "hotspot";
  x: number;
  y: number;
  radius: number;
  color: number;
  label: string;
  actionLabel: string;
  selected?: boolean;
  playerId?: string;
}

export interface NightState {
  isAwake: boolean;
  canMove: boolean;
  interactables: NightInteractable[];
  cue: NightChoreographyCue | null;
  votedTargetId?: string | null;
}

export interface ReplayStep {
  actorId: string;
  cue: NightChoreographyCue;
  caption: string;
}

export interface ResultsRevealState {
  playerRoles: Array<{ playerId: string; name: string; role: string }>;
  votes: Array<{ voter: string; vote: string }>;
  eliminatedPlayerId: string | null;
  isDraw: boolean;
  winners: string;
  replayStep: ReplayStep | null;
}

export interface VoteBeamLine {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  color: number;
}

export interface VillagePlayerView {
  id: string;
  name: string;
  isReady: boolean;
  isHost: boolean;
  isConnected: boolean;
}

export interface VillageEnvironmentHandle {
  root: Container;
  update: (elapsedSec: number, mode: VillageMode) => void;
}

export interface VillageAvatarStatus {
  isReady: boolean;
  isHost: boolean;
  isConnected: boolean;
  isLocal: boolean;
}

export interface VillageAvatarHandle {
  root: Container;
  setName: (name: string) => void;
  setStatus: (status: VillageAvatarStatus) => void;
  setSleeping: (sleeping: boolean) => void;
  setRoleBadge: (role: string | null, color?: number) => void;
  setPose: (facing: VillageFacing, moving: boolean, elapsedSec: number) => void;
  showEmote: (emote: VillageEmote) => void;
  update: (elapsedSec: number, deltaSec: number) => void;
}

export interface WalkTargetMarkerHandle {
  root: Container;
  trigger: (x: number, y: number) => void;
  update: (deltaSec: number) => void;
}

export interface NightEffectsHandle {
  root: Container;
  setLantern: (visible: boolean, x: number, y: number, color?: number) => void;
  setInteractables: (items: NightInteractable[], nearestId: string | null) => void;
  setVoteBeams: (beams: VoteBeamLine[]) => void;
  spawnBeam: (fromX: number, fromY: number, toX: number, toY: number, color: number, durationSec?: number) => void;
  spawnBurst: (x: number, y: number, color: number, label?: string, durationSec?: number) => void;
  spawnSwapArc: (x1: number, y1: number, x2: number, y2: number, color: number, durationSec?: number) => void;
  spawnHalo: (x: number, y: number, color: number, durationSec?: number) => void;
  update: (elapsedSec: number, deltaSec: number) => void;
  clear: () => void;
}
