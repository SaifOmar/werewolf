import { Role } from "./roles";
import { Phase } from "@werewolf/shared";
import { Game } from "./game";
import { randomBytes, randomUUID } from "crypto";

export class Player {
  name: string;
  id: string;
  readonly sessionToken: string;
  lastActionResult: Record<string, unknown> | null = null;
  private role: Role;
  private originalRole: Role;
  private knownRole: Role | null = null;

  constructor(name: string) {
    this.name = name;
    this.id = randomUUID();
    this.sessionToken = randomBytes(24).toString("hex");
  }
  getOriginalRole(): Role {
    return this.originalRole;
  }
  AddRole(role: Role): void {
    this.originalRole = role;
    this.role = role;
    this.knownRole = role;
  }
  getRole(): Role {
    return this.role;
  }
  setRole(role: Role, knownToSelf = false): void {
    this.role = role;
    if (knownToSelf) this.knownRole = role;
  }
  getKnownRole(): Role {
    return this.knownRole ?? this.role;
  }
  toString(): string {
    return this.name;
  }
  reset() {
    this.role = null;
    this.originalRole = null;
    this.knownRole = null;
  }

  performOriginalAction(game: Game, action?: any) {
    if (game.phase !== Phase.Night) {
      throw new Error("Cannot perform action in this phase");
    }
    return this.originalRole.performAction()(game, this, action);
  }
}
