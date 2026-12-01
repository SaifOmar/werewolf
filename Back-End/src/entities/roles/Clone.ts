import { Role } from "./Role";
import { Team, CLONE_ACTIVE_ROLES as ACTIVE_ROLES } from "@werewolf/shared";
import { Game } from "../game";
import { Player } from "../Player";

export interface CloneAction {
  type: "clone";
  targetPlayer: Player;
}

export const createCloneAction = (targetPlayer: Player): CloneAction => ({
  type: "clone",
  targetPlayer,
});

export class Clone implements Role {
  public id: string;
  public name: string = "Clone";
  public team: Team = Team.Village;
  public description: string = "Copies another player's role and performs their action immediately";

  constructor() {
    this.id = Math.random().toString(36).substring(2, 10);
  }

  public performAction(): Function {
    return function (game: Game, player: Player, action: CloneAction) {
      if (action.type !== "clone") {
        throw new Error(`Invalid action for Clone. Expected 'clone', received '${action.type}'.`);
      }

      if (!action.targetPlayer) {
        throw new Error("Clone action requires a target player");
      }

      if (action.targetPlayer.id === player.id) {
        throw new Error("Clone cannot target themselves");
      }

      const targetPlayer = game.getPlayerById(action.targetPlayer.id);

      const clonedRole = targetPlayer.getOriginalRole();
      const clonedRoleName = clonedRole.name.toLowerCase();

      // Set the clone's role to the copied role
      player.setRole(clonedRole, true);
      (player as any).originalRole = clonedRole;
      (player as any)._wasClone = true;

      // Determine if the clone needs a second action
      const needsSecondAction = ACTIVE_ROLES.includes(clonedRoleName);

      // For passive roles, auto-perform the action and return the result
      let autoResult: any = null;
      if (!needsSecondAction) {
        try {
          switch (clonedRoleName) {
            case "werewolf": {
              autoResult = {
                message: `You cloned ${targetPlayer.name} and became a Werewolf. You are now on the Villain team.`,
              };
              break;
            }
            case "minion": {
              autoResult = {
                message: `You cloned ${targetPlayer.name} and became a Minion. You are now on the Villain team.`,
              };
              break;
            }
            case "mason": {
              const otherMasons = game.players.filter((p) => p.getOriginalRole().name.toLowerCase() === "mason" && p.id !== player.id);
              autoResult = {
                masons: otherMasons.map((m) => ({ id: m.id, name: m.name })),
                message: otherMasons.length > 0 ? `You cloned ${targetPlayer.name} and became a Mason. Fellow Mason(s): ${otherMasons.map((m) => m.name).join(", ")}` : `You cloned ${targetPlayer.name} and became a Mason. You are the only Mason.`,
              };
              break;
            }
            case "insomniac": {
              autoResult = {
                message: `You cloned ${targetPlayer.name} and became an Insomniac. You will check your role at the end of the night.`,
              };
              break;
            }
            default: {
              autoResult = {
                message: `You cloned ${targetPlayer.name} and became a ${clonedRole.name}.`,
              };
              break;
            }
          }
        } catch (error: any) {
          console.error(`Error auto-performing cloned action:`, error.message);
          autoResult = { message: `You became a ${clonedRole.name}` };
        }
      }

      // FIX: Build ground cards for all active roles that need them
      // (Seer, Drunk, AND Joker — Joker peeks at a ground card)
      let groundCards: any = null;
      if (needsSecondAction && (clonedRoleName === "seer" || clonedRoleName === "drunk" || clonedRoleName === "joker")) {
        groundCards = game.groundRoles.map((r, index) => ({
          id: `ground-${index}`,
          label: `Ground Card ${index + 1}`,
        }));
      }

      // FIX: Build player list for all active roles that need it
      // (Seer, Robber, Troublemaker — Joker doesn't need players)
      let otherPlayers: any = null;
      if (needsSecondAction && (clonedRoleName === "seer" || clonedRoleName === "robber" || clonedRoleName === "troublemaker")) {
        otherPlayers = game.players.filter((p) => p.id !== player.id).map((p) => ({ id: p.id, name: p.name }));
      }

      return {
        clonedRole: clonedRole.name,
        clonedRoleTeam: clonedRole.team,
        needsSecondAction,
        autoResult,
        groundCards,
        otherPlayers,
        message: needsSecondAction ? `You cloned ${targetPlayer.name} and became a ${clonedRole.name}. Now perform their action!` : autoResult?.message || `You became a ${clonedRole.name}`,
      };
    };
  }
}
