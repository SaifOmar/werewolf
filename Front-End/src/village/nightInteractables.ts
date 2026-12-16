import { VILLAGE_WORLD } from "@werewolf/shared";
import type { CardTableMode, NightInteractable } from "./types";

const WOLF_DEN = { x: 600, y: 185 } as const;
const SHADOW_WOODS = { x: 945, y: 365 } as const;
const MASON_LODGE = { x: 295, y: 600 } as const;
const CARD_TABLE = { x: 600, y: 330 } as const;
const OMEN_MONOLITHS = { x: 600, y: 645 } as const;

const PLAYER_HOTSPOT_RADIUS = 82;
const LANDMARK_HOTSPOT_RADIUS = 102;
const TABLE_HOTSPOT_RADIUS = 108;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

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

export function getRoleAccentColor(role: string): number {
  switch (role.toLowerCase()) {
    case "werewolf":
      return 0xd93838;
    case "minion":
      return 0xc43a3a;
    case "mason":
      return 0x3ddc84;
    case "seer":
      return 0x58c4ff;
    case "robber":
      return 0xe8c84a;
    case "troublemaker":
      return 0xff8c42;
    case "drunk":
      return 0xd49b38;
    case "warlock":
      return 0xa855f7;
    case "joker":
      return 0xf4c430;
    case "clone":
      return 0x4fd1c5;
    case "insomniac":
      return 0xe8c84a;
    case "oracle":
      return 0xb784f7;
    default:
      return 0xffc864;
  }
}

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
    cloneResult &&
    typeof cloneResult.clonedRole === "string" &&
    cloneResult.needsSecondAction === true &&
    !("secondActionResult" in cloneResult)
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
          label: "CHAPEL SHADOWS",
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
          label: "MASON HOVEL",
          actionLabel: "SIGNAL",
        },
      ];

    case "seer": {
      const targets = otherPlayers.map((entry) =>
        toPlayerTarget(entry, 0x58c4ff, entry.player.name, "PEEK " + entry.player.name.toUpperCase()),
      );
      targets.push(tableTarget("table:seer", 0x58c4ff, "CHOOSE 2 CARDS"));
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
            : "TETHER " + entry.player.name.toUpperCase();
        return toPlayerTarget(entry, 0xff8c42, label, actionLabel, { selected: isSelected });
      });

    case "drunk":
      return [tableTarget("table:drunk", 0xd49b38, "CHOOSE CARD")];

    case "warlock":
      return otherPlayers.map((entry) =>
        toPlayerTarget(entry, 0xa855f7, entry.player.name, "HEX " + entry.player.name.toUpperCase()),
      );

    case "joker":
      return [tableTarget("table:joker", 0xf4c430, "PEEK A CARD")];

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
          actionLabel: "CHECK CARD",
        },
      ];
    }

    case "oracle":
      return [
        {
          id: "hotspot:oracle",
          kind: "hotspot",
          x: OMEN_MONOLITHS.x,
          y: OMEN_MONOLITHS.y,
          radius: LANDMARK_HOTSPOT_RADIUS,
          color: 0xb784f7,
          label: "OMEN MONOLITHS",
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
}): {
  action?: Record<string, unknown>;
  isCloneFirst?: boolean;
  nextSelectedPlayerIds?: string[];
  openCardTable?: CardTableMode;
} {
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
        return { openCardTable: "seer" };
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
      if (params.groundCards.length === 0) return {};
      return { openCardTable: "drunk" };
    }

    case "joker": {
      if (params.groundCards.length === 0) return {};
      return { openCardTable: "joker" };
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

export function buildCardTableAction(
  mode: CardTableMode,
  selectedCardIds: string[],
): Record<string, unknown> | null {
  if (mode === "seer") {
    if (selectedCardIds.length < 2) return null;
    return {
      type: "seer_ground_roles",
      groundRole1: { id: selectedCardIds[0] },
      groundRole2: { id: selectedCardIds[1] },
    };
  }
  if (mode === "drunk") {
    if (selectedCardIds.length < 1) return null;
    return { type: "drunk", targetRoleId: selectedCardIds[0] };
  }
  if (mode === "joker") {
    if (selectedCardIds.length < 1) return null;
    return { type: "joker", targetRoleId: selectedCardIds[0] };
  }
  return null;
}

export function getNightObjectiveText(params: {
  role: string;
  isMyTurn: boolean;
  hasActed: boolean;
  activeRole: string;
  selectedCount: number;
  wakingSoon?: boolean;
}): string {
  if (params.hasActed) return "Ritual complete — rest quietly until dawn.";
  if (!params.isMyTurn) {
    if (params.wakingSoon) return "Your turn is next... prepare to wake.";
    return params.activeRole ? `${params.activeRole.toUpperCase()} moves in the dark...` : "The village sleeps...";
  }

  switch (params.role.toLowerCase()) {
    case "werewolf":
      return "Tap or walk to the WOLF DEN north to unleash your howl.";
    case "minion":
      return "Tap or sneak east to CHAPEL SHADOWS to spot the Werewolves.";
    case "mason":
      return "Tap or walk southwest to MASON HOVEL to signal fellow Masons.";
    case "seer":
      return "Tap a villager to reveal their soul, or the CARD TABLE to pick 2 center cards.";
    case "robber":
      return "Tap or sneak up to a sleeping villager to steal their identity.";
    case "troublemaker":
      return params.selectedCount === 1
        ? "Tether active! Tap or walk to a 2nd villager to snap their roles swapped."
        : "Tap or walk to a sleeping villager to anchor your swap tether.";
    case "drunk":
      return "Tap or stagger to the CARD TABLE to pick a center card blind.";
    case "warlock":
      return "Tap or approach a villager to hex-swap them with a center card.";
    case "joker":
      return "Tap or walk to the CARD TABLE to peek at any center card.";
    case "clone":
      return "Tap or walk to a villager to mirror their role and act as them.";
    case "insomniac":
      return "Tap your WAKE CHECK ring to inspect whether your card changed.";
    case "oracle":
      return "Tap or walk south to the OMEN MONOLITHS to summon a night vision.";
    default:
      return "Wait for dawn.";
  }
}

export interface NightResultBanner {
  title: string;
  detail: string;
  revealedCards?: string[];
  accentColor: number;
}

export function formatNightResultBanner(params: {
  role: string;
  actionResult: Record<string, unknown> | null;
  cloneResult: Record<string, unknown> | null;
}): NightResultBanner | null {
  const raw = params.actionResult;
  if (!raw && !params.cloneResult) return null;

  let role = params.role.toLowerCase();
  let result: Record<string, unknown> | null = raw;

  if (raw && isRecord(raw.secondActionResult) && typeof raw.clonedRole === "string") {
    role = raw.clonedRole.toLowerCase();
    result = raw.secondActionResult;
  } else if (raw && "clonedRole" in raw && typeof raw.clonedRole === "string" && raw.needsSecondAction !== true) {
    const auto = isRecord(raw.autoResult) ? raw.autoResult : null;
    return {
      title: `CLONED ${raw.clonedRole.toUpperCase()}`,
      detail: asText(auto?.message) || asText(raw.message) || `You became ${raw.clonedRole}`,
      revealedCards: [raw.clonedRole],
      accentColor: getRoleAccentColor(raw.clonedRole),
    };
  } else if (raw && "clonedRole" in raw && typeof raw.clonedRole === "string" && raw.needsSecondAction === true) {
    return {
      title: `CLONED ${raw.clonedRole.toUpperCase()}`,
      detail: `Now perform the ${raw.clonedRole} ritual!`,
      revealedCards: [raw.clonedRole],
      accentColor: getRoleAccentColor(raw.clonedRole),
    };
  }

  if (!result) return null;
  const accentColor = getRoleAccentColor(role);

  switch (role) {
    case "werewolf": {
      if (result.isAlone === true) {
        const card = asText(result.groundCard);
        return {
          title: "LONE WOLF PEEK",
          detail: card ? `Center card spotted: ${card}` : "You are the lone wolf.",
          revealedCards: card ? [card] : undefined,
          accentColor,
        };
      }
      const names = collectNames(result.werewolves);
      if (names.length > 0) {
        return { title: "PACK REVEALED", detail: "Fellow Werewolves: " + names.join(", "), accentColor };
      }
      break;
    }

    case "minion": {
      const names = collectNames(result.werewolves).join(", ");
      return {
        title: "WEREWOLVES SPOTTED",
        detail: names ? `Protect: ${names}` : "No Werewolves among the villagers",
        accentColor,
      };
    }

    case "mason": {
      const names = collectNames(result.masons).join(", ");
      return {
        title: "MASON SIGNAL",
        detail: names ? "Sworn brother: " + names : "You are the only Mason awake",
        accentColor,
      };
    }

    case "seer": {
      if (result.actionType === "player" || typeof result.role === "string") {
        const revealed = asText(result.role);
        return {
          title: "SOUL REVEALED",
          detail: `${asText(result.playerName)} is ${revealed}`,
          revealedCards: revealed ? [revealed] : undefined,
          accentColor,
        };
      }
      if (result.actionType === "ground" || typeof result.groundRole1 === "string") {
        const c1 = asText(result.groundRole1);
        const c2 = asText(result.groundRole2);
        return {
          title: "CENTER CARDS PEEKED",
          detail: `${c1} & ${c2}`,
          revealedCards: [c1, c2].filter(Boolean),
          accentColor,
        };
      }
      break;
    }

    case "robber": {
      if (typeof result.newRole === "string") {
        return {
          title: "IDENTITY STOLEN",
          detail: `You stole ${result.newRole} from ${asText(result.targetPlayerName) || "a villager"}`,
          revealedCards: [result.newRole],
          accentColor,
        };
      }
      break;
    }

    case "troublemaker": {
      if (typeof result.player1Name === "string" && typeof result.player2Name === "string") {
        return {
          title: "FATES SWAPPED",
          detail: `Swapped ${result.player1Name} and ${result.player2Name}`,
          accentColor,
        };
      }
      break;
    }

    case "drunk": {
      return {
        title: "BLIND SWAP",
        detail: "You traded your card with the center table without peeking.",
        accentColor,
      };
    }

    case "warlock": {
      return {
        title: "CURSE CAST",
        detail: asText(result.message) || `Hexed ${asText(result.targetName) || "a villager"} with a center card`,
        accentColor,
      };
    }

    case "joker": {
      const card = asText(result.groundRole || result.card);
      return {
        title: "WILD PEEK",
        detail: card ? `Center card: ${card} — get voted out to win!` : asText(result.message),
        revealedCards: card ? [card] : undefined,
        accentColor,
      };
    }

    case "insomniac": {
      const current = asText(result.currentRole || result.newRole);
      const changed = result.hasChanged === true;
      return {
        title: changed ? "ROLE CHANGED!" : "ROLE INTACT",
        detail: asText(result.message) || (current ? `You wake as ${current}` : "Checked your card"),
        revealedCards: current ? [current] : undefined,
        accentColor: changed ? 0xd93838 : 0x3ddc84,
      };
    }

    case "oracle": {
      return {
        title: "OMEN RECEIVED",
        detail: asText(result.vision || result.message) || "The spirits whisper in the dark.",
        accentColor,
      };
    }

    default:
      break;
  }

  if (typeof result.message === "string") {
    return { title: role.toUpperCase(), detail: result.message, accentColor };
  }

  return null;
}
