// File: src/metadataHelpers/TokenType.ts
import { Item } from "@owlbear-rodeo/sdk";

export type ActionType = "action" | "bonus_action" | "reaction" | "feature" | "free_action" | "note";

export type ItemImageLayout = "auto" | "icon" | "banner";

export interface StatusRollEffect {
  target: string;
  flatBonus?: number;
  bonusDice?: string;
  rollMode?: "advantage" | "disadvantage" | "none";
}

export interface StatusMechanicalEffects {
  rollEffects?: StatusRollEffect[];
  acMod?: number;
  speedMod?: number;
  tempHp?: number;
}

export interface AbilityScores {
  str: number;
  dex: number;
  con: number;
  int: number;
  wis: number;
  cha: number;
}

export interface SaveProficiencies {
  str: boolean;
  dex: boolean;
  con: boolean;
  int: boolean;
  wis: boolean;
  cha: boolean;
}

export type SkillProficiencies = Record<string, number>;

export type BonusTargetType =
  | "melee_hit"
  | "ranged_hit"
  | "all_hit"
  | "melee_damage"
  | "ranged_damage"
  | "all_damage"
  | "ac"
  | "initiative"
  | "speed"
  | "darkvision"
  | "all_saves"
  | "str_save"
  | "dex_save"
  | "con_save"
  | "int_save"
  | "wis_save"
  | "cha_save"
  | "all_skills"
  | "skill";
export interface PassiveBonusRule {
  id: string;
  target: BonusTargetType;
  skillKey?: string;
  value: number;
  extraDice?: string;
  grantAdvantage?: boolean;
  rollMode?: "none" | "advantage" | "disadvantage";
}

export interface FormActionEntry {
  id: string;
  name: string;
  hitStat: "str" | "dex" | "finesse" | "int" | "wis" | "cha" | "flat" | "none";
  flatHit?: number;
  isProficient?: boolean;
  addModToDamage?: boolean;
  damageDice: string;
  damageBonus?: number;
  damageType: string;
  description?: string;
}

export type CreatureSize = "tiny" | "small" | "medium" | "large" | "huge" | "gargantuan";

export interface CharacterTraitsConfig {
  species?: string;
  className?: string;
  subclassName?: string;
  jackOfAllTrades?: boolean;
  size?: CreatureSize;
  powerfulBuild?: boolean;
  walkSpeed?: number;
  flySpeed?: number;
  swimSpeed?: number;
  climbSpeed?: number;
  burrowSpeed?: number;
  darkvision?: number;
  blindsight?: number;
  tremorsense?: number;
  truesight?: number;
  damageImmunities?: string[];
  damageResistances?: string[];
  damageVulnerabilities?: string[];
  conditionImmunities?: string[];
  languages?: string;
  proficiencies?: string;
  proficienciesConfigured?: boolean;
  weaponProficiencies?: string[];
  customWeaponProficiencies?: string;
  armorProficiencies?: string[];
  toolProficiencies?: string[];
}

export interface FormSwitchConfig {
  id?: string;
  formName?: string;
  formTheme?: string;
  tokenImageUrl?: string;
  tokenImageData?: any;
  tokenGridData?: any;
  tokenScale?: number;
  tempHpMode?: "fixed" | "level_mult" | "dice";
  tempHp?: number;
  tempHpMult?: number;
  tempHpDice?: string;
  clearTempHpOnExit?: boolean;
  acMode?: "none" | "override" | "bonus";
  acValue?: number;
  darkvision?: number;
  blindsight?: number;
  tremorsense?: number;
  truesight?: number;
  overrideStr?: number;
  overrideDex?: number;
  overrideCon?: number;
  overrideInt?: number;
  overrideWis?: number;
  overrideCha?: number;
  speedNote?: string;
  immunities?: string[];
  resistances?: string[];
  vulnerabilities?: string[];
  conditionImmunities?: string[];
  extraActions?: FormActionEntry[];
}
export interface ActionSubMode {
  id: string;
  label: string;
  modeKind: "alt" | "extra";
  effectKind?: "damage" | "heal" | "temp_hp";
  hasHit?: boolean;
  weaponStat?: "str" | "dex" | "con" | "int" | "wis" | "cha" | "finesse" | "none";
  isProficient?: boolean;
  addModToDamage?: boolean;
  levelBonusMode?: "none" | "level" | "half_level";
  dice: string;
  flatBonus?: number;
  damageType?: string;
  note?: string;
}
export interface CustomAction {
  id: string;
  name: string;
  type: ActionType;
  tag: string;
  imageUrl?: string;
  imageCrop?: { x: number; y: number; scale: number };
  imageLayout?: ItemImageLayout;
  isFavorite?: boolean;
  isHidden?: boolean;
  isWeapon?: boolean;
  hasHit?: boolean;
  hasDamage?: boolean;
  hasRestTracker: boolean;
  restType?: "short" | "long" | "none";
  shortRestRecovery?: "full" | "half" | "one" | "custom" | "none";
  shortRestRecoveryAmount?: number;
  longRestRecovery?: "full" | "custom" | "dice" | "none";
  longRestRecoveryAmount?: string;
  restMaxMode?: "fixed" | "pb";
  restMax?: number;
  restCurrent?: number;
  rechargeRange?: string;
  restState?: number;
  isRestUsed?: boolean;
  weaponStat: "str" | "dex" | "con" | "int" | "wis" | "cha" | "finesse" | "none";
  attackType?: "melee" | "ranged";
  weaponCategory?: "none" | "simple_melee" | "simple_ranged" | "martial_melee" | "martial_ranged";
  weaponMastery?: string;
  weaponRange?: string;
  isProficient: boolean;
  addModToDamage: boolean;
  damageDice: string;
  damageType: string;
  description: string;
  flatBonus?: number;
  bonusTarget?: "both" | "hit" | "damage";
  hasSaveDc?: boolean;
  saveKind?: "save" | "ability_check" | "skill_check";
  saveAbility?: "str" | "dex" | "con" | "int" | "wis" | "cha";
  saveSkill?: string;
  saveDcMode?: "formula" | "fixed";
  saveDcAbility?: "str" | "dex" | "con" | "int" | "wis" | "cha";
  saveDcFixed?: number;
  saveHalfOnSuccess?: boolean;
  appliedConditions?: string[];
  targetEffect?: "none" | "heal" | "temp_hp" | "damage";
  levelBonusMode?: "none" | "level" | "half_level";
  extraModes?: ActionSubMode[];
  range?: string;
  areaShape?: "none" | "sphere" | "cone" | "line" | "cube" | "cylinder" | "emanation";
  areaSize?: string;
  duration?: string;
  isConcentration?: boolean;
  linkedInventoryId?: string;
  consumeLinkedItem?: boolean;
  isPassiveActive?: boolean;
  passiveBonuses?: PassiveBonusRule[];
  hasFormSwitch?: boolean;
  isFormActive?: boolean;
  activeFormId?: string;
  formConfig?: FormSwitchConfig;
  formConfigs?: FormSwitchConfig[];
  embersId?: string;
  embersVariants?: Record<string, string>;
}

export interface PactMagicConfig {
  enabled: boolean;
  max: number;
  current: number;
  level: number;
}

export interface SpellPrepLimitConfig {
  mode: "custom" | "level_plus_mod" | "half_level_plus_mod";
  customMax: number;
  cantripMax: number;
  bonusMax?: number;
}

export interface SpellLoadout {
  id: string;
  name: string;
  spellIds: string[];
}
export interface RoleplayAnchors {
  traits?: string;
  quirk?: string;
  goal?: string;
}
export interface CustomSpell {
  id: string;
  name: string;
  level: number;
  school?: string;
  description: string;
  imageUrl?: string;
  imageCrop?: { x: number; y: number; scale: number };
  imageLayout?: ItemImageLayout;

  preparedState?: "unprepared" | "prepared" | "always";
  isHidden?: boolean;

  embersId?: string;
  embersVariants?: Record<string, string>;

  hasRoll?: boolean;
  hasHit?: boolean;
  hasDamage?: boolean;
  isHealing?: boolean;
  rollStat?: "default" | "none" | "str" | "dex" | "con" | "int" | "wis" | "cha";
  isProficient?: boolean;
  addModToDamage?: boolean;
  damageDice?: string;
  damageType?: string;
  flatBonus?: number;
  bonusTarget?: "both" | "hit" | "damage";

  cantripScaling?: boolean;
  upcastDice?: string;
  upcastNote?: string;

  hasSaveDc?: boolean;
  saveKind?: "save" | "ability_check" | "skill_check";
  saveAbility?: "str" | "dex" | "con" | "int" | "wis" | "cha";
  saveSkill?: string;
  saveHalfOnSuccess?: boolean;
  appliedConditions?: string[];

  castingTime?: string;
  range?: string;
  areaShape?: "none" | "sphere" | "cone" | "line" | "cube" | "cylinder" | "emanation";
  areaSize?: string;
  duration?: string;
  isConcentration?: boolean;
  isConcentrating?: boolean;
  activeCastLevel?: number;
  isRitual?: boolean;
  hasVerbal?: boolean;
  hasSomatic?: boolean;
  materials?: string;

  freeCastMax?: number;
  freeCastCurrent?: number;
  freeCastRest?: "short" | "long";

  isBuffActive?: boolean;
  passiveBonuses?: PassiveBonusRule[];
  linkedInventoryId?: string;
}
export type ItemMainType = "gear" | "weapon" | "armor" | "shield" | "consumable" | "magic";

export interface InventoryItem {
  id: string;
  name: string;
  imageUrl?: string;
  imageCrop?: { x: number; y: number; scale: number };
  imageLayout?: ItemImageLayout;
  quantity: number;
  weight: number;
  cost?: number;
  category: string;
  rarity?: string;
  itemType?: ItemMainType;
  requiresAttunement?: boolean;
  isAttuned?: boolean;
  isExtradimensional?: boolean;
  weaponCategory?: "simple_melee" | "simple_ranged" | "martial_melee" | "martial_ranged";
  weaponStat?: "str" | "dex" | "finesse" | "int" | "wis" | "cha" | "none";
  isProficient?: boolean;
  addModToDamage?: boolean;
  damageDice?: string;
  damageType?: string;
  weaponRange?: string;
  weaponProperties?: string[];
  weaponMastery?: string;
  flatBonus?: number;
  handSlot?: "main" | "off" | "two_hand";
  armorType?: "light" | "medium" | "heavy" | "shield";
  baseAc?: number;
  magicAcBonus?: number;
  strRequirement?: number;
  stealthDisadvantage?: boolean;
  hasRoll?: boolean;
  rollDiceStr?: string;
  rollBonus?: number;
  rollLabel?: string;
  hasSaveDc?: boolean;
  saveDc?: number;
  saveAbility?: "str" | "dex" | "con" | "int" | "wis" | "cha";
  consumeOnUse?: boolean;
  effectDescription?: string;
  description?: string;
  addedAt?: number;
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