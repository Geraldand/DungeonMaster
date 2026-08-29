export type StatMetadataID =
  | "health"
  | "max health"
  | "temporary health"
  | "armor class"
  | "hide"
  | "level"
  | "abilities"
  | "saves"
  | "skills"
  | "spellcastingAbility"
  | "actions"
  | "deletedDefaults"
  | "actionOrder"
  | "tagOrder"
  | "spells"
  | "spellSlots"
  | "inventory"
  | "currency";

export const HEALTH_METADATA_ID: StatMetadataID = "health";
export const MAX_HEALTH_METADATA_ID: StatMetadataID = "max health";
export const TEMP_HEALTH_METADATA_ID: StatMetadataID = "temporary health";
export const ARMOR_CLASS_METADATA_ID: StatMetadataID = "armor class";
export const HIDE_METADATA_ID: StatMetadataID = "hide";

export const LEVEL_METADATA_ID: StatMetadataID = "level";
export const ABILITIES_METADATA_ID: StatMetadataID = "abilities";
export const SAVES_METADATA_ID: StatMetadataID = "saves";
export const SKILLS_METADATA_ID: StatMetadataID = "skills";
export const SPELLCASTING_ABILITY_METADATA_ID: StatMetadataID = "spellcastingAbility";
export const ACTIONS_METADATA_ID: StatMetadataID = "actions";
export const DELETED_DEFAULTS_METADATA_ID: StatMetadataID = "deletedDefaults";
export const ACTION_ORDER_METADATA_ID: StatMetadataID = "actionOrder";
export const TAG_ORDER_METADATA_ID: StatMetadataID = "tagOrder";
export const SPELLS_METADATA_ID: StatMetadataID = "spells";
export const SPELL_SLOTS_METADATA_ID: StatMetadataID = "spellSlots";
export const INVENTORY_METADATA_ID: StatMetadataID = "inventory";
export const CURRENCY_METADATA_ID: StatMetadataID = "currency";

export type TokenSortingMetadataID = "group" | "index";
export const GROUP_METADATA_ID: TokenSortingMetadataID = "group";
export const INDEX_METADATA_ID: TokenSortingMetadataID = "index";