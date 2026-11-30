// Export types that are still used by the codebase
// These are no longer Sequelize models, just TypeScript interfaces

export type {
  PlayerAttributes,
  PlayerCreationAttributes,
  PlayerResources,
  MonsterProgressEntry,
  PlayerMutationState,
} from "../game/types";

export type {
  UserAttributes,
  UserCreationAttributes,
} from "../game/types";

export type {
  SessionAttributes,
  SessionCreationAttributes,
} from "../game/types";

export type {
  ChatMessage,
} from "../game/db.service";
