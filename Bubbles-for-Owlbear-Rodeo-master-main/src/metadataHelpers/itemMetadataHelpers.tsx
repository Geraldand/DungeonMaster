// 檔案路徑: src/metadataHelpers/itemMetadataHelpers.tsx

import OBR, { isImage, Item } from "@owlbear-rodeo/sdk";

import {
  HEALTH_METADATA_ID, MAX_HEALTH_METADATA_ID, TEMP_HEALTH_METADATA_ID, ARMOR_CLASS_METADATA_ID, HIDE_METADATA_ID, GROUP_METADATA_ID, INDEX_METADATA_ID,
  LEVEL_METADATA_ID, ABILITIES_METADATA_ID, SAVES_METADATA_ID, SKILLS_METADATA_ID, SPELLCASTING_ABILITY_METADATA_ID, ACTIONS_METADATA_ID, SPELLS_METADATA_ID, SPELL_SLOTS_METADATA_ID,
  DELETED_DEFAULTS_METADATA_ID, ACTION_ORDER_METADATA_ID
} from "./itemMetadataIds";
import Token, { CustomAction, InventoryItem, Currency } from "./TokenType";
import { getPluginMetadata, readBooleanFromObject, readNumberFromObject, readStringFromObject, safeObjectRead, getMergedArray, getMergedObject } from "./metadataHelpers";
import { getPluginId } from "@/getPluginId";

export const DEFAULT_ACTIONS: CustomAction[] = [
  { 
    id: "basic-1", 
    name: "攻擊 (徒手打擊)", 
    type: "action", 
    tag: "基礎", 
    isWeapon: false,
    hasHit: true,
    hasDamage: true,
    weaponStat: "str",
    isProficient: false,
    addModToDamage: true,
    damageDice: "1",
    damageType: "bludgeoning",
    hasRestTracker: false,
    description: "使用武器或徒手打擊對目標進行攻擊。\n(此預設項目為徒手打擊，若你裝備了特定武器，請在你的動作清單點擊「+」來新增專屬的武器動作！)" 
  },
  { id: "basic-2", name: "疾走", type: "action", tag: "基礎", isWeapon: false, hasRestTracker: false, weaponStat: "none", isProficient: false, addModToDamage: false, damageDice: "", damageType: "none", description: "在你的回合內獲得等於你速度的額外移動力。" },
  { id: "basic-3", name: "撤離", type: "action", tag: "基礎", isWeapon: false, hasRestTracker: false, weaponStat: "none", isProficient: false, addModToDamage: false, damageDice: "", damageType: "none", description: "你本回合的移動不會引發機會攻擊。" },
  { id: "basic-4", name: "閃避", type: "action", tag: "基礎", isWeapon: false, hasRestTracker: false, weaponStat: "none", isProficient: false, addModToDamage: false, damageDice: "", damageType: "none", description: "專注於迴避攻擊。直到你下回合開始，針對你的攻擊檢定具有劣勢，且你的敏捷豁免具有優勢。" },
  { id: "basic-5", name: "協助", type: "action", tag: "基礎", isWeapon: false, hasRestTracker: false, weaponStat: "none", isProficient: false, addModToDamage: false, damageDice: "", damageType: "none", description: "協助另一個生物的屬性檢定或攻擊檢定，或進行急救。" },
  { id: "basic-6", name: "躲藏", type: "action", tag: "基礎", isWeapon: false, hasRestTracker: false, weaponStat: "none", isProficient: false, addModToDamage: false, damageDice: "", damageType: "none", description: "進行敏捷（隱匿）檢定來嘗試隱藏自己。" },
  { id: "basic-7", name: "影響", type: "action", tag: "基礎", isWeapon: false, hasRestTracker: false, weaponStat: "none", isProficient: false, addModToDamage: false, damageDice: "", damageType: "none", description: "進行魅力（欺瞞、威嚇、表演或說服）或感知（動物馴養）檢定來改變生物的態度。" },
  { id: "basic-8", name: "魔法", type: "action", tag: "基礎", isWeapon: false, hasRestTracker: false, weaponStat: "none", isProficient: false, addModToDamage: false, damageDice: "", damageType: "none", description: "施展法術、使用魔法物品或使用魔法特性。" },
  { id: "basic-9", name: "準備", type: "action", tag: "基礎", isWeapon: false, hasRestTracker: false, weaponStat: "none", isProficient: false, addModToDamage: false, damageDice: "", damageType: "none", description: "設定一個觸發條件，當條件滿足時使用反應來執行準備好的動作。" },
  { id: "basic-10", name: "搜索", type: "action", tag: "基礎", isWeapon: false, hasRestTracker: false, weaponStat: "none", isProficient: false, addModToDamage: false, damageDice: "", damageType: "none", description: "進行感知（洞悉、醫藥、察覺或求生）檢定來尋找事物。" },
  { id: "basic-11", name: "研究", type: "action", tag: "基礎", isWeapon: false, hasRestTracker: false, weaponStat: "none", isProficient: false, addModToDamage: false, damageDice: "", damageType: "none", description: "進行智力（奧秘、歷史、調查、自然或宗教）檢定來回憶或推斷資訊。" },
  { id: "basic-12", name: "利用", type: "action", tag: "基礎", isWeapon: false, hasRestTracker: false, weaponStat: "none", isProficient: false, addModToDamage: false, damageDice: "", damageType: "none", description: "使用非魔法物品。" },
  { 
    id: "basic-13", 
    name: "非致命擊倒", 
    type: "action", 
    tag: "基礎", 
    isWeapon: false,
    hasHit: false,
    hasDamage: false,
    hasRestTracker: false,
    weaponStat: "none",
    isProficient: false,
    addModToDamage: false,
    damageDice: "",
    damageType: "none",
    description: "當你的近戰武器、徒手或貼身法術攻擊成功把怪物的血量扣到零的瞬間，你不需要提前宣告，就可以直接在結算傷害時向主持人要求改成將他擊昏，此時怪物的生命值不會歸零，而是會強制鎖定保留在最後一滴血，並立刻陷入倒地昏迷狀態，這個昏迷會一直持續到他獲得任何治療或是完成一次休息為止。" 
  }
];

export async function getSelectedItems(selection?: string[]): Promise<Item[]> {
  if (selection === undefined) selection = await OBR.player.getSelection();
  if (selection === undefined) return [];
  const selectedItems = await OBR.scene.items.getItems(selection);
  return selectedItems;
}

export function parseItems(items: Item[], compendium?: import("./TokenType").Compendium): Token[] {
  const validItems = items.filter((item) => itemFilter(item));
  const Tokens: Token[] = [];
  const compActions = compendium?.actions || {};
  const compSpells = compendium?.spells || {};

  for (const item of validItems) {
    const metadata = getPluginMetadata(item.metadata);
    const level = readNumberFromObject(metadata, LEVEL_METADATA_ID, 1);
    const defaultAbilities = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
    const abilities = (safeObjectRead(metadata, ABILITIES_METADATA_ID) || defaultAbilities) as Token["abilities"];
    const defaultSaves = { str: false, dex: false, con: false, int: false, wis: false, cha: false };
    const saves = (safeObjectRead(metadata, SAVES_METADATA_ID) || defaultSaves) as Token["saves"];
    const skills = (safeObjectRead(metadata, SKILLS_METADATA_ID) || {}) as Token["skills"];
    const spellcastingAbility = (safeObjectRead(metadata, SPELLCASTING_ABILITY_METADATA_ID) || "none") as Token["spellcastingAbility"];
    
    const spellThemeOverride = readStringFromObject(metadata, "spellThemeOverride", "default");
    const deletedDefaults = (safeObjectRead(metadata, DELETED_DEFAULTS_METADATA_ID) || []) as string[];
    const actionOrder = (safeObjectRead(metadata, ACTION_ORDER_METADATA_ID) || []) as string[];
    
    // Apply merge logic for flat keys
    const spellSlots = getMergedObject(item, getPluginId("spellSlots"), SPELL_SLOTS_METADATA_ID) as Token["spellSlots"];
    
    const rawActions = getMergedArray<any>(item, getPluginId("actions"), ACTIONS_METADATA_ID);
    const actions = rawActions.map(a => ({ ...(compActions[a.id] || {}), ...a })) as Token["actions"];
    
    const rawSpells = getMergedArray<any>(item, getPluginId("spells"), SPELLS_METADATA_ID);
    const spells = rawSpells.map(s => ({ ...(compSpells[s.id] || {}), ...s })) as Token["spells"];
    
    const inventory = getMergedArray<InventoryItem>(item, getPluginId("inventory"), "inventory");
    const currency = (item.metadata[getPluginId("currency")] || safeObjectRead(metadata, "currency") || { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }) as Currency;

    Tokens.push(
      tokenFactory(
        item,
        readNumberFromObject(metadata, HEALTH_METADATA_ID), readNumberFromObject(metadata, MAX_HEALTH_METADATA_ID),
        readNumberFromObject(metadata, TEMP_HEALTH_METADATA_ID), readNumberFromObject(metadata, ARMOR_CLASS_METADATA_ID),
        readBooleanFromObject(metadata, HIDE_METADATA_ID), readNumberFromObject(metadata, GROUP_METADATA_ID), readNumberFromObject(metadata, INDEX_METADATA_ID, -1),
        level, abilities, saves, skills, spellcastingAbility, spellThemeOverride, actions, deletedDefaults, actionOrder, spells, spellSlots, inventory, currency
      ),
    );
  }
  return Tokens;
}

export function itemFilter(item: Item) {
  return isImage(item) && (item.layer === "CHARACTER" || item.layer === "MOUNT");
}

export function getTokenStats(item: Item): [number, number, number, number, boolean] {
  const metadata = getPluginMetadata(item.metadata);
  return [
    readNumberFromObject(metadata, HEALTH_METADATA_ID), readNumberFromObject(metadata, MAX_HEALTH_METADATA_ID),
    readNumberFromObject(metadata, TEMP_HEALTH_METADATA_ID), readNumberFromObject(metadata, ARMOR_CLASS_METADATA_ID),
    !readBooleanFromObject(metadata, HIDE_METADATA_ID),
  ];
}

// 補上缺少的 inventory 與 currency 參數傳遞
export function tokenFactory(
  item: Item, health: number, maxHealth: number, tempHealth: number, armorClass: number, hideStats: boolean, group: number, index: number,
  level: number, abilities: Token["abilities"], saves: Token["saves"], skills: Token["skills"], spellcastingAbility: Token["spellcastingAbility"],
  spellThemeOverride: string, actions: Token["actions"], deletedDefaults: string[], actionOrder: string[], spells: Token["spells"], spellSlots: Token["spellSlots"],
  inventory: InventoryItem[], currency: Currency
): Token {
  return { item, health, maxHealth, tempHealth, armorClass, hideStats, group, index, level, abilities, saves, skills, spellcastingAbility, spellThemeOverride, actions, deletedDefaults, actionOrder, spells, spellSlots, inventory, currency };
}