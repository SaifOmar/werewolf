import { getNightPlayerSpot } from "./nightInteractables";
import type { NightChoreographyKind, NightInteractable, ReplayStep } from "./types";

export const NO_WEREWOLF_SPOT = { x: 600, y: 175 } as const;

export function getRoleTeamColor(role: string): number {
  const normalized = role.toLowerCase();
  if (normalized === "werewolf" || normalized === "minion") return 0xd93838;
  if (normalized === "joker") return 0xe8b838;
  return 0x3ddc84;
}

export function buildVoteInteractables(params: {
  players: Array<{ id: string; name: string }>;
  localPlayerId: string;
  canVote: boolean;
}): NightInteractable[] {
  if (!params.canVote) return [];

  const targets: NightInteractable[] = params.players
    .map((player, index) => ({ player, index }))
    .filter((entry) => entry.player.id !== params.localPlayerId)
    .map((entry) => {
      const spot = getNightPlayerSpot(entry.index, params.players.length);
      return {
        id: "vote:" + entry.player.id,
        kind: "player",
        x: spot.x,
        y: spot.y,
        radius: 78,
        color: 0xd93838,
        label: entry.player.name,
        actionLabel: "VOTE " + entry.player.name.toUpperCase(),
        playerId: entry.player.id,
      };
    });

  targets.push({
    id: "vote:noWerewolf",
    kind: "hotspot",
    x: NO_WEREWOLF_SPOT.x,
    y: NO_WEREWOLF_SPOT.y,
    radius: 96,
    color: 0xe8c84a,
    label: "NO WEREWOLF",
    actionLabel: "VOTE NO WEREWOLF",
    playerId: "noWerewolf",
  });

  return targets;
}

function getRoleChoreography(role: string, hasTargets: boolean): { kind: NightChoreographyKind; color: number } {
  switch (role) {
    case "werewolf":
      return hasTargets
        ? { kind: "pack_reveal", color: 0xd93838 }
        : { kind: "sneak_table", color: 0xd93838 };
    case "minion":
      return hasTargets
        ? { kind: "pack_reveal", color: 0xd93838 }
        : { kind: "self_peek", color: 0xb03030 };
    case "mason":
      return hasTargets
        ? { kind: "mason_bond", color: 0x3ddc84 }
        : { kind: "self_peek", color: 0x3ddc84 };
    case "seer":
      return hasTargets
        ? { kind: "seer_beam", color: 0x58c4ff }
        : { kind: "sneak_table", color: 0x58c4ff };
    case "robber":
      return { kind: "sneak_swap", color: 0xe8c84a };
    case "troublemaker":
      return { kind: "troublemaker_swap", color: 0xff8c42 };
    case "drunk":
      return { kind: "sneak_table", color: 0xd49b38 };
    case "warlock":
      return { kind: "warlock_hex", color: 0xa855f7 };
    case "joker":
      return { kind: "sneak_table", color: 0xf4c430 };
    case "clone":
      return { kind: "clone_mirror", color: 0x4fd1c5 };
    default:
      return { kind: "self_peek", color: 0xe8c84a };
  }
}

export function buildReplaySteps(
  actionHistory: Array<{ role: string; playerName: string; description: string }>,
  players: Array<{ id: string; name: string }>,
): ReplayStep[] {
  if (players.length === 0) return [];

  return actionHistory.flatMap((item, index) => {
    const actor =
      players.find((player) => player.name.toLowerCase() === item.playerName.toLowerCase()) ?? players[0];
    if (!actor) return [];

    const description = item.description.toLowerCase();

    const matched = players
      .map((player) => {
        if (player.id === actor.id || player.name.length === 0) return null;
        const position = description.indexOf(player.name.toLowerCase());
        if (position < 0) return null;
        return { id: player.id, position };
      })
      .filter((entry): entry is { id: string; position: number } => entry !== null)
      .sort((left, right) => left.position - right.position);

    const targetPlayerIds = matched.map((entry) => entry.id);
    const { kind, color } = getRoleChoreography(item.role.toLowerCase(), targetPlayerIds.length > 0);

    return [
      {
        actorId: actor.id,
        cue: {
          id: "replay:" + index + ":" + item.role,
          kind,
          targetPlayerIds,
          color,
          label: item.role.toUpperCase(),
        },
        caption: item.role.toUpperCase() + " (" + item.playerName + "): " + item.description,
      },
    ];
  });
}
