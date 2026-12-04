import type { NightChoreographyCue, NightChoreographyKind } from "./types";

export interface NightCueInput {
  role: string;
  localPlayerId: string;
  players: Array<{ id: string; name: string }>;
  submittedAction: Record<string, unknown> | null;
  actionResult: Record<string, unknown> | null;
  cloneResult: Record<string, unknown> | null;
}

interface CueSeed {
  kind: NightChoreographyKind;
  targetPlayerIds?: string[];
  color?: number;
  label?: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

const asRecord = (value: unknown): Record<string, unknown> | null => (isRecord(value) ? value : null);

const resolvePlayerId = (players: NightCueInput["players"], value: unknown): string | null => {
  if (typeof value !== "string" || value.length === 0) return null;
  const match = players.find((player) => player.id === value || player.name === value);
  return match ? match.id : null;
};

const resolveTargetId = (players: NightCueInput["players"], raw: unknown): string | null => {
  const record = asRecord(raw);
  if (!record) return resolvePlayerId(players, raw);
  return resolvePlayerId(players, record.id) ?? resolvePlayerId(players, record.name) ?? resolvePlayerId(players, record.playerName);
};

const collectPlayerIds = (players: NightCueInput["players"], raw: unknown): string[] => {
  if (!Array.isArray(raw)) return [];
  const ids: string[] = [];
  for (const entry of raw) {
    const id = resolveTargetId(players, entry);
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids;
};

const resolveResultTargetId = (players: NightCueInput["players"], result: Record<string, unknown> | null, idKey: string, nameKey: string): string | null =>
  resolvePlayerId(players, result?.[idKey]) ?? resolvePlayerId(players, result?.[nameKey]);

const createCue = (role: string, seed: CueSeed, hasResult: boolean, prefix: string): NightChoreographyCue => {
  const targetPlayerIds = seed.targetPlayerIds ?? [];
  const cue: NightChoreographyCue = {
    id: `${prefix}${role}:${seed.kind}:${targetPlayerIds.join(",")}:${hasResult ? "result" : "pending"}`,
    kind: seed.kind,
  };
  if (seed.targetPlayerIds) cue.targetPlayerIds = seed.targetPlayerIds;
  if (seed.color !== undefined) cue.color = seed.color;
  if (seed.label !== undefined) cue.label = seed.label;
  return cue;
};

const buildCue = (input: NightCueInput, prefix: string): NightChoreographyCue | null => {
  const { players, role, submittedAction: action, actionResult: result, cloneResult } = input;

  if (!action && !result && !cloneResult) return null;

  const hasResult = Boolean(result || cloneResult);

  switch (role.toLowerCase()) {
    case "werewolf": {
      if (result && result.isAlone === true) {
        return createCue(role, { kind: "sneak_table", color: 0xc43a3a, label: String(result.groundCard ?? "") || "PEEK" }, hasResult, prefix);
      }
      const werewolves = collectPlayerIds(players, result?.werewolves);
      if (werewolves.length > 0) {
        return createCue(role, { kind: "pack_reveal", targetPlayerIds: werewolves, color: 0xd93838, label: "PACK" }, hasResult, prefix);
      }
      return null;
    }
    case "minion": {
      const werewolves = collectPlayerIds(players, result?.werewolves);
      if (werewolves.length > 0) {
        return createCue(role, { kind: "pack_reveal", targetPlayerIds: werewolves, color: 0xd93838, label: "WOLVES" }, hasResult, prefix);
      }
      if (result) {
        return createCue(role, { kind: "self_peek", color: 0xb03030, label: "NO WOLVES" }, hasResult, prefix);
      }
      return null;
    }
    case "mason": {
      const masons = collectPlayerIds(players, result?.masons);
      if (masons.length > 0) {
        return createCue(role, { kind: "mason_bond", targetPlayerIds: masons, color: 0x3ddc84, label: "MASON" }, hasResult, prefix);
      }
      if (result) {
        return createCue(role, { kind: "self_peek", color: 0x3ddc84, label: "LONE MASON" }, hasResult, prefix);
      }
      return null;
    }
    case "seer": {
      const actionTargetId = resolveTargetId(players, action?.targetPlayer);
      const isPlayerPeek = Boolean(actionTargetId) || result?.actionType === "player";
      if (isPlayerPeek) {
        const targetId = actionTargetId ?? resolvePlayerId(players, result?.playerName);
        return createCue(role, { kind: "seer_beam", targetPlayerIds: targetId ? [targetId] : [], color: 0x58c4ff, label: result?.role ? String(result.role) : "VISION" }, hasResult, prefix);
      }
      const isGroundPeek = action?.type === "seer_ground_roles" || Boolean(action?.groundRole1) || Boolean(action?.groundRole2) || result?.actionType === "ground";
      if (isGroundPeek) {
        return createCue(role, { kind: "sneak_table", color: 0x58c4ff, label: "CARDS" }, hasResult, prefix);
      }
      return null;
    }
    case "robber": {
      const targetId = resolveTargetId(players, action?.targetPlayer) ?? resolveResultTargetId(players, result, "targetPlayerId", "targetPlayerName");
      if (!targetId) return null;
      return createCue(role, { kind: "sneak_swap", targetPlayerIds: [targetId], color: 0xe8c84a, label: result?.newRole ? String(result.newRole) : "SWAP" }, hasResult, prefix);
    }
    case "troublemaker": {
      const id1 = resolveTargetId(players, action?.player1) ?? resolveResultTargetId(players, result, "player1Id", "player1Name");
      const id2 = resolveTargetId(players, action?.player2) ?? resolveResultTargetId(players, result, "player2Id", "player2Name");
      if (!id1 || !id2) return null;
      return createCue(role, { kind: "troublemaker_swap", targetPlayerIds: [id1, id2], color: 0xff8c42, label: "SWAPPED" }, hasResult, prefix);
    }
    case "drunk": {
      if (!action && !result) return null;
      return createCue(role, { kind: "sneak_table", color: 0xd49b38, label: "SWAPPED" }, hasResult, prefix);
    }
    case "warlock": {
      const targetId = resolveTargetId(players, action?.targetPlayer) ?? resolveResultTargetId(players, result, "targetId", "targetName");
      if (!targetId) return null;
      return createCue(role, { kind: "warlock_hex", targetPlayerIds: [targetId], color: 0xa855f7, label: "HEXED" }, hasResult, prefix);
    }
    case "joker": {
      if (!action && !result) return null;
      const card = result?.card ?? result?.groundRole;
      return createCue(role, { kind: "sneak_table", color: 0xf4c430, label: card ? String(card) : "PEEK" }, hasResult, prefix);
    }
    case "insomniac": {
      if (!action && !result) return null;
      const label = result?.newRole ? String(result.newRole) : result?.currentRole ? String(result.currentRole) : "AWAKE";
      return createCue(role, { kind: "self_peek", color: 0xe8c84a, label }, hasResult, prefix);
    }
    case "oracle": {
      if (!action && !result) return null;
      return createCue(role, { kind: "self_peek", color: 0xb784f7, label: "OMEN" }, hasResult, prefix);
    }
    case "clone": {
      const secondResult = asRecord(result?.secondActionResult);
      const isSecondPhase = Boolean(secondResult) || Boolean(action && action.type !== "clone");
      if (isSecondPhase) {
        const clonedRole = typeof cloneResult?.clonedRole === "string" ? cloneResult.clonedRole : "";
        const nestedResult = secondResult ?? result;
        return buildCue({ ...input, role: clonedRole, actionResult: nestedResult }, `${prefix}clone2:`);
      }
      if (action?.type === "clone" || cloneResult) {
        const targetId =
          resolveTargetId(players, action?.targetPlayer) ??
          resolveResultTargetId(players, cloneResult, "targetPlayerId", "targetPlayerName") ??
          resolveResultTargetId(players, result, "targetPlayerId", "targetPlayerName");
        return createCue(role, { kind: "clone_mirror", targetPlayerIds: targetId ? [targetId] : [], color: 0x4fd1c5, label: cloneResult?.clonedRole ? String(cloneResult.clonedRole) : "CLONE" }, hasResult, prefix);
      }
      return null;
    }
    default:
      return null;
  }
};

export function buildNightChoreographyCue(input: NightCueInput): NightChoreographyCue | null {
  return buildCue(input, "");
}
