// 檔案路徑: src/metadataHelpers/TokenType.ts

import { Item } from "@owlbear-rodeo/sdk";

export type ActionType = "action" | "bonus_action" | "reaction" | "feature" | "free_action" | "note";

export interface CustomAction {
  id: string;
  name: string;
  type: ActionType;
  tag: string;
  isFavorite?: boolean;
  isWeapon?: boolean;
  hasHit?: boolean;
  hasDamage?: boolean;
  hasRestTracker: boolean;
  restType?: "short" | "long";
  restState?: number;
  isRestUsed?: boolean;
  weaponStat: "str" | "dex" | "con" | "int" | "wis" | "cha" | "finesse" | "none";
  attackType?: "melee" | "ranged";
  isProficient: boolean;
  addModToDamage: boolean;
  damageDice: string;
  damageType: string;
  description: string;
  flatBonus?: number;
  bonusTarget?: "both" | "hit" | "damage";
  embersId?: string;
  embersVariants?: Record<string, string>;
}

export interface CustomSpell {
  id: string;
  name: string;
  level: number;
  description: string;
  
  embersId?: string;
  embersVariants?: Record<string, string>;

  hasRoll?: boolean;
  hasHit?: boolean;
  hasDamage?: boolean;
  rollStat?: "none" | "str" | "dex" | "con" | "int" | "wis" | "cha";
  isProficient?: boolean;
  addModToDamage?: boolean;
  damageDice?: string;
  damageType?: string;

  castingTime?: string;
  duration?: string;
  isConcentration?: boolean;
  isConcentrating?: boolean;
  isRitual?: boolean;
  hasVerbal?: boolean;
  hasSomatic?: boolean;
  materials?: string;
  flatBonus?: number;
  bonusTarget?: "both" | "hit" | "damage";
}

export interface InventoryItem {
  id: string;
  name: string;
  imageUrl?: string;
  imageCrop?: { x: number; y: number; scale: number };
  quantity: number;
  weight: number;
  cost?: number;
  category: string;
  rarity?: string;
  isAttuned?: boolean;
  description?: string;
}

export interface Currency {
  cp: number;
  sp: number;
  ep: number;
  gp: number;
  pp: number;
}

export default interface Token {
  item: Item;
  hideStats?: boolean;
  group?: number;
  index?: number;
  level: number;
  deletedDefaults: string[];
  actions: CustomAction[];
  actionOrder: string[];
  tagOrder?: string[];
  spellcastingAbility: "none" | "int" | "wis" | "cha";
  spellThemeOverride?: string;
  spells: CustomSpell[];
  spellSlots: Record<number, { max: number; current: number }>;
  abilities: { str: number; dex: number; con: number; int: number; wis: number; cha: number };
  saves: { str: boolean; dex: boolean; con: boolean; int: boolean; wis: boolean; cha: boolean };
  skills: Record<string, number>;
  health: number;
  maxHealth: number;
  tempHealth: number;
  armorClass: number;
  inventory?: InventoryItem[];
  currency?: Currency;
}

export interface Compendium {
  actions: Record<string, CustomAction>;
  spells: Record<string, CustomSpell>;
}