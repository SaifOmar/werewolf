import { VILLAGE_WORLD } from "@werewolf/shared";
import type { NightInteractable } from "./types";

const WOLF_DEN = { x: 600, y: 165 } as const;
const SHADOW_WOODS = { x: 985, y: 420 } as const;
const MASON_LODGE = { x: 215, y: 420 } as const;
const CARD_TABLE = { x: 600, y: 315 } as const;
const CAMPFIRE_ALTAR = { x: 600, y: 525 } as const;

const PLAYER_HOTSPOT_RADIUS = 76;
const LANDMARK_HOTSPOT_RADIUS = 95;
const TABLE_HOTSPOT_RADIUS = 105;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

const asText = (value: unknown): string => (typeof value === "string" ? value : "");

const collectNames = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];
  const names: string[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const name = entry.name;
    if (typeof name === "string" && name.length > 0) names.push(name);
  }
  return names;
};

const pickCard = (groundCards: Array<{ id: string; label: string }>): { id: string; label: string } | null => {
  if (groundCards.length === 0) return null;
  return groundCards[Math.floor(Math.random() * groundCards.length)];
};

export function getNightPlayerSpot(index: number, total: number): { x: number; y: number } {
  const angle = (index / Math.max(total, 1)) * Math.PI * 2 - Math.PI / 2;
  return {
    x: VILLAGE_WORLD.CENTER_X + Math.cos(angle) * VILLAGE_WORLD.SPAWN_RADIUS_X,
    y: VILLAGE_WORLD.CENTER_Y + Math.sin(angle) * VILLAGE_WORLD.SPAWN_RADIUS_Y,
  };
}

export function getEffectiveNightRole(
  myRole: string,
  cloneResult: Record<string, unknown> | null,
): { effectiveRole: string; isCloneSecondPhase: boolean } {
  if (
    myRole.toLowerCase() === "clone" &&
    cloneResult &&
    typeof cloneResult.clonedRole === "string" &&
    cloneResult.needsSecondAction === true
  ) {
    return { effectiveRole: cloneResult.clonedRole.toLowerCase(), isCloneSecondPhase: true };
  }
  return { effectiveRole: myRole.toLowerCase(), isCloneSecondPhase: false };
}

export function buildNightInteractables(params: {
  role: string;
  localPlayerId: string;
  players: Array<{ id: string; name: string }>;
  selectedPlayerIds: string[];
  canAct: boolean;
}): NightInteractable[] {
  if (!params.canAct) return [];

  const role = params.role.toLowerCase();

  const otherPlayers = params.players
    .map((player, index) => ({ player, index }))
    .filter((entry) => entry.player.id !== params.localPlayerId);

  const toPlayerTarget = (
    entry: { player: { id: string; name: string }; index: number },
    color: number,
    label: string,
    actionLabel: string,
    extra?: Partial<NightInteractable>,
  ): NightInteractable => {
    const spot = getNightPlayerSpot(entry.index, params.players.length);
    return {
      id: `player:${entry.player.id}`,
      kind: "player",
      x: spot.x,
      y: spot.y,
      radius: PLAYER_HOTSPOT_RADIUS,
      color,
      label,
      actionLabel,
      playerId: entry.player.id,
      ...extra,
    };
  };

  const tableTarget = (id: string, color: number, actionLabel: string): NightInteractable => ({
    id,
    kind: "table",
    x: CARD_TABLE.x,
    y: CARD_TABLE.y,
    radius: TABLE_HOTSPOT_RADIUS,
    color,
    label: "CARD TABLE",
    actionLabel,
  });

  switch (role) {
    case "werewolf":
      return [
        {
          id: "hotspot:wolf-den",
          kind: "hotspot",
          x: WOLF_DEN.x,
          y: WOLF_DEN.y,
          radius: LANDMARK_HOTSPOT_RADIUS,
          color: 0xd93838,
          label: "WOLF DEN",
          actionLabel: "HOWL",
        },
      ];

    case "minion":
      return [
        {
          id: "hotspot:shadow-woods",
          kind: "hotspot",
          x: SHADOW_WOODS.x,
          y: SHADOW_WOODS.y,
          radius: LANDMARK_HOTSPOT_RADIUS,
          color: 0xc43a3a,
          label: "SHADOW WOODS",
          actionLabel: "SPY WOLVES",
        },
      ];

    case "mason":
      return [
        {
          id: "hotspot:mason-lodge",
          kind: "hotspot",
          x: MASON_LODGE.x,
          y: MASON_LODGE.y,
          radius: LANDMARK_HOTSPOT_RADIUS,
          color: 0x3ddc84,
          label: "MASON LODGE",
          actionLabel: "SIGNAL",
        },
      ];

    case "seer": {
      const targets = otherPlayers.map((entry) =>
        toPlayerTarget(entry, 0x58c4ff, entry.player.name, "PEEK " + entry.player.name.toUpperCase()),
      );
      targets.push(tableTarget("table:seer", 0x58c4ff, "PEEK 2 CARDS"));
      return targets;
    }

    case "robber":
      return otherPlayers.map((entry) =>
        toPlayerTarget(entry, 0xe8c84a, entry.player.name, "ROB " + entry.player.name.toUpperCase()),
      );

    case "troublemaker":
      return otherPlayers.map((entry) => {
        const isSelected = params.selectedPlayerIds.includes(entry.player.id);
        const label = isSelected ? entry.player.name + " (1)" : entry.player.name;
        const actionLabel = isSelected
          ? "UNPICK " + entry.player.name.toUpperCase()
          : params.selectedPlayerIds.length === 1
            ? "SWAP WITH " + entry.player.name.toUpperCase()
            : "PICK " + entry.player.name.toUpperCase();
        return toPlayerTarget(entry, 0xff8c42, label, actionLabel, { selected: isSelected });
      });

    case "drunk":
      return [tableTarget("table:drunk", 0xd49b38, "SWAP CARD")];

    case "warlock":
      return otherPlayers.map((entry) =>
        toPlayerTarget(entry, 0xa855f7, entry.player.name, "HEX " + entry.player.name.toUpperCase()),
      );

    case "joker":
      return [tableTarget("table:joker", 0xf4c430, "PEEK CARD")];

    case "clone":
      return otherPlayers.map((entry) =>
        toPlayerTarget(entry, 0x4fd1c5, entry.player.name, "CLONE " + entry.player.name.toUpperCase()),
      );

    case "insomniac": {
      const selfIndex = params.players.findIndex((player) => player.id === params.localPlayerId);
      const spot = getNightPlayerSpot(Math.max(selfIndex, 0), params.players.length);
      return [
        {
          id: "hotspot:self",
          kind: "hotspot",
          x: spot.x,
          y: spot.y,
          radius: LANDMARK_HOTSPOT_RADIUS,
          color: 0xe8c84a,
          label: "WAKE CHECK",
          actionLabel: "CHECK ROLE",
        },
      ];
    }

    case "oracle":
      return [
        {
          id: "hotspot:oracle",
          kind: "hotspot",
          x: CAMPFIRE_ALTAR.x,
          y: CAMPFIRE_ALTAR.y,
          radius: LANDMARK_HOTSPOT_RADIUS,
          color: 0xb784f7,
          label: "OMEN FIRE",
          actionLabel: "SEEK OMEN",
        },
      ];

    default:
      return [];
  }
}

export function resolveInteractableAction(params: {
  role: string;
  isCloneSecondPhase: boolean;
  target: NightInteractable;
  selectedPlayerIds: string[];
  groundCards: Array<{ id: string; label: string }>;
}): { action?: Record<string, unknown>; isCloneFirst?: boolean; nextSelectedPlayerIds?: string[] } {
  const role = params.role.toLowerCase();
  const target = params.target;

  switch (role) {
    case "werewolf":
      return { action: { type: "werewolf" } };

    case "minion":
      return { action: { type: "minion" } };

    case "mason":
      return { action: { type: "mason" } };

    case "insomniac":
      return { action: { type: "insomniac" } };

    case "oracle":
      return { action: { type: "oracle" } };

    case "seer": {
      if (target.kind === "player" && target.playerId) {
        return { action: { type: "seer_player_role", targetPlayer: { id: target.playerId } } };
      }
      if (target.kind === "table" && params.groundCards.length >= 2) {
        return {
          action: {
            type: "seer_ground_roles",
            groundRole1: { id: params.groundCards[0].id },
            groundRole2: { id: params.groundCards[1].id },
          },
        };
      }
      return {};
    }

    case "robber": {
      if (!target.playerId) return {};
      return { action: { type: "robber", targetPlayer: { id: target.playerId } } };
    }

    case "warlock": {
      if (!target.playerId) return {};
      return { action: { type: "warlock", targetPlayer: { id: target.playerId } } };
    }

    case "drunk": {
      const card = pickCard(params.groundCards);
      if (!card) return {};
      return { action: { type: "drunk", targetRoleId: card.id } };
    }

    case "joker": {
      const card = pickCard(params.groundCards);
      if (!card) return {};
      return { action: { type: "joker", targetRoleId: card.id } };
    }

    case "troublemaker": {
      const playerId = target.playerId;
      if (!playerId) return {};
      if (params.selectedPlayerIds.includes(playerId)) {
        return { nextSelectedPlayerIds: params.selectedPlayerIds.filter((id) => id !== playerId) };
      }
      if (params.selectedPlayerIds.length === 0) {
        return { nextSelectedPlayerIds: [playerId] };
      }
      return {
        action: {
          type: "troublemaker",
          player1: { id: params.selectedPlayerIds[0] },
          player2: { id: playerId },
        },
        nextSelectedPlayerIds: [],
      };
    }

    case "clone": {
      if (params.isCloneSecondPhase) return {};
      if (!target.playerId) return {};
      return { isCloneFirst: true, action: { type: "clone", targetPlayer: { id: target.playerId } } };
    }

    default:
      return {};
  }
}

export function getNightObjectiveText(params: {
  role: string;
  isMyTurn: boolean;
  hasActed: boolean;
  activeRole: string;
  selectedCount: number;
}): string {
  if (params.hasActed) return "Action complete — rest until dawn.";
  if (!params.isMyTurn) {
    return params.activeRole ? `${params.activeRole.toUpperCase()} is awake... stay asleep.` : "The village sleeps...";
  }

  switch (params.role.toLowerCase()) {
    case "werewolf":
      return "Walk to the WOLF DEN north of the clearing and HOWL.";
    case "minion":
      return "Sneak east to SHADOW WOODS to spy on the Werewolves.";
    case "mason":
      return "Walk west to MASON LODGE to signal fellow Masons.";
    case "seer":
      return "Walk to a sleeping villager to peek, or to the CARD TABLE for 2 cards.";
    case "robber":
      return "Sneak up to a sleeping villager to steal their role.";
    case "troublemaker":
      return params.selectedCount === 1
        ? "Now walk to a 2nd villager to swap their roles."
        : "Walk to 2 sleeping villagers to swap their roles.";
    case "drunk":
      return "Walk to the CARD TABLE to blindly swap your role.";
    case "warlock":
      return "Walk to a villager to hex-swap them with a center card.";
    case "joker":
      return "Walk to the CARD TABLE to peek a center card.";
    case "clone":
      return "Walk to a sleeping villager to clone their role.";
    case "insomniac":
      return "Check your own role before dawn.";
    case "oracle":
      return "Walk to the OMEN FIRE south of the campfire.";
    default:
      return "Wait for dawn.";
  }
}

export function formatNightResultBanner(params: {
  role: string;
  actionResult: Record<string, unknown> | null;
  cloneResult: Record<string, unknown> | null;
}): { title: string; detail: string } | null {
  const result = params.actionResult ?? (params.cloneResult ? (isRecord(params.cloneResult.autoResult) ? params.cloneResult.autoResult : params.cloneResult) : null);
  if (!result) return null;

  const role = params.role.toLowerCase();

  switch (role) {
    case "werewolf": {
      if (result.isAlone === true) {
        return { title: "LONE WOLF", detail: "Center card peeked: " + asText(result.groundCard) };
      }
      const names = collectNames(result.werewolves);
      if (names.length > 0) {
        return { title: "PACK REVEALED", detail: "Fellow Werewolves: " + names.join(", ") };
      }
      break;
    }

    case "minion": {
      const names = collectNames(result.werewolves).join(", ");
      return { title: "WEREWOLVES SPOTTED", detail: names || "No werewolves among the players" };
    }

    case "mason": {
      const names = collectNames(result.masons).join(", ");
      return { title: "MASON SIGNAL", detail: names ? "Fellow Mason: " + names : "You are the only Mason" };
    }

    case "seer": {
      if (result.actionType === "player" || typeof result.role === "string") {
        return { title: "VISION", detail: `${asText(result.playerName)} is ${asText(result.role)}` };
      }
      if (result.actionType === "ground" || typeof result.groundRole1 === "string") {
        return { title: "CENTER CARDS", detail: `${asText(result.groundRole1)} & ${asText(result.groundRole2)}` };
      }
      break;
    }

    case "robber": {
      if (typeof result.newRole === "string") {
        return { title: "ROLE STOLEN", detail: `You are now ${result.newRole}` };
      }
      break;
    }

    case "troublemaker": {
      if (typeof result.player1Name === "string" && typeof result.player2Name === "string") {
        return { title: "ROLES SWAPPED", detail: `Swapped ${result.player1Name} and ${result.player2Name}` };
      }
      break;
    }

    default:
      break;
  }

  if (typeof result.message === "string") {
    return { title: params.role.toUpperCase(), detail: result.message };
  }

  return null;
}
