import { Role } from "./Role";
import { Team } from "@werewolf/shared";
import { Game } from "../game";
import { Player } from "../Player";

export interface JokerAction {
  type: "joker";
  targetRoleId: string;
}

export const createJokerAction = (targetRoleId: string): JokerAction => ({
  type: "joker",
  targetRoleId,
});

export class Joker implements Role {
  public id: string;
  public name: string = "Joker";
  public team: Team = Team.Neutral;
  public description: string = "Looks at one ground card. Wins alone if voted out";

  constructor() {
    this.id = Math.random().toString(36).substring(2, 10);
  }

  public performAction(): Function {
    return function (game: Game, player: Player, action: JokerAction) {
      if (action.type !== "joker") {
        throw new Error(`Invalid action for Joker. Expected 'joker', received '${action.type}'.`);
      }

      const position = /^ground-(\d+)$/.exec(action.targetRoleId);
      const groundRole = position ? game.groundRoles[Number(position[1])] : game.groundRoles.find((r) => r.id === action.targetRoleId);

      if (!groundRole) {
        throw new Error("Ground role not found");
      }

      return {
        groundRole: groundRole.name,
        message: `You saw a ${groundRole.name} on the ground`,
      };
    };
  }
}
