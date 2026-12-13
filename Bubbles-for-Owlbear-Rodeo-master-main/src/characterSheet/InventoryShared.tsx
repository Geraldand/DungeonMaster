// File: src/characterSheet/InventoryShared.tsx
import React, { useState, useRef } from "react";
import OBR from "@owlbear-rodeo/sdk";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Cross2Icon, QuestionMarkCircledIcon, ImageIcon, UploadIcon } from "@radix-ui/react-icons";
import { cn } from "@/lib/utils";
import Token, { InventoryItem, ItemMainType } from "@/metadataHelpers/TokenType";
import { createPortal } from "react-dom";
import { RichTextRenderer } from "./RichTextSystem";
import RichTextEditorModal, { RichTextEditTrigger } from "./RichTextEditorModal";
import {
  ABILITY_NAMES,
  DAMAGE_TYPES,
  ITEM_TYPE_LABELS,
  WEAPON_CATEGORY_LABELS,
  WEAPON_PROPERTIES_LIST,
  WEAPON_MASTERIES,
  ARMOR_TYPE_LABELS
} from "@/constants/dndSettings";
import { getAbilityModifier, getProficiencyBonus, formatModifier } from "@/dndCalculations";
import { INVENTORY_CATEGORIES, playClickSound } from "./SheetComponents";
import { rollDice } from "./diceLink";
import {
  CroppedImage,
  ImageCropper,
  DEFAULT_IMAGE_CROP,
  compressImageFile,
  ImageCrop
} from "./ImageCropper";

export const RARITY_COLORS: Record<string, string> = {
  none: "text-mirage-900 dark:text-mirage-50",
  common: "text-slate-600 dark:text-slate-300",
  uncommon: "text-emerald-600 dark:text-emerald-400",
  rare: "text-sky-600 dark:text-sky-400",
  very_rare: "text-purple-600 dark:text-purple-400",
  legendary: "text-amber-500 dark:text-amber-400",
  artifact: "text-rose-600 dark:text-rose-500"
};

export const RARITY_LABELS: Record<string, string> = {
  none: "一般",
  common: "普通",
  uncommon: "非凡",
  rare: "稀有",
  very_rare: "極稀有",
  legendary: "傳說",
  artifact: "神器"
};

export interface ContainerConfig {
  bannerUrl?: string;
  bannerCrop?: ImageCrop;
  maxWeightOverride?: number;
  isExtradimensional?: boolean;
}

export function playInspectSound() {
  try {
    const audio = new Audio("/quest_check.mp3");
    audio.volume = 0.28;
    audio.play().catch(() => {});
  } catch (e) {}
}

// Determine effective item type with fallback for legacy items
export function resolveItemType(item: InventoryItem): ItemMainType {
  if (item.itemType) return item.itemType;
  if (item.damageDice) return "weapon";
  if (item.baseAc) return item.armorType === "shield" ? "shield" : "armor";
  if (item.category === "magic" || item.isAttuned || item.requiresAttunement) return "magic";
  return "gear";
}

// Validate whether an item can be moved into "equipped" or attuned under official 2024 rules
export function validateEquipmentRules(
  targetItem: InventoryItem,
  nextCategory: string,
  nextAttuned: boolean,
  allInventory: InventoryItem[]
): { valid: boolean; error?: string } {
  const otherItems = allInventory.filter(i => i.id !== targetItem.id);

  if (nextAttuned) {
    const currentAttunedCount = otherItems.filter(i => i.isAttuned).length;
    if (currentAttunedCount >= 3) {
      return { valid: false, error: "同調槽位已達 3 件上限，請先解除其他物品的同調。" };
    }
  }

  if (nextCategory === "equipped") {
    const iType = resolveItemType(targetItem);
    if (iType === "gear") {
      return { valid: false, error: "一般物資無法直接穿戴於裝備欄，請變更物品類型為武器、護甲、魔法奇物或消耗品。" };
    }

    const equippedOthers = otherItems.filter(i => i.category === "equipped");

    if (iType === "armor") {
      const existingArmor = equippedOthers.find(i => resolveItemType(i) === "armor");
      if (existingArmor) {
        return { valid: false, error: `已穿戴護甲「${existingArmor.name}」，請先卸下現有護甲。` };
      }
    }

    if (iType === "shield") {
      const existingShield = equippedOthers.find(i => resolveItemType(i) === "shield");
      if (existingShield) {
        return { valid: false, error: `已裝備盾牌「${existingShield.name}」，無法同時裝備兩面盾牌。` };
      }
      const twoHandWeapon = equippedOthers.find(
        i =>
          resolveItemType(i) === "weapon" &&
          (i.handSlot === "two_hand" || (i.weaponProperties || []).includes("two_handed"))
      );
      if (twoHandWeapon) {
        return { valid: false, error: `已裝備雙手武器「${twoHandWeapon.name}」，無法同時持用盾牌。` };
      }
    }

    if (iType === "weapon") {
      const isTwoHand =
        targetItem.handSlot === "two_hand" || (targetItem.weaponProperties || []).includes("two_handed");
      const existingShield = equippedOthers.find(i => resolveItemType(i) === "shield");
      if (isTwoHand && existingShield) {
        return { valid: false, error: `已裝備盾牌「${existingShield.name}」，無法同時裝備雙手武器。` };
      }
    }
  }

  return { valid: true };
}

// Compute automatic AC from equipped armor, shield, and DEX modifier
export function calculateEquippedAC(token: Token): number {
  const inventory = token.inventory || [];
  const equipped = inventory.filter(i => i.category === "equipped");
  const dexMod = getAbilityModifier(token.abilities?.dex || 10);

  const armorItem = equipped.find(i => resolveItemType(i) === "armor");
  const shieldItem = equipped.find(i => resolveItemType(i) === "shield");

  let ac = 10 + dexMod;
  if (armorItem) {
    const base = armorItem.baseAc || 11;
    const magic = armorItem.magicAcBonus || 0;
    const aType = armorItem.armorType || "light";
    if (aType === "light") {
      ac = base + dexMod + magic;
    } else if (aType === "medium") {
      ac = base + Math.min(2, dexMod) + magic;
    } else if (aType === "heavy") {
      ac = base + magic;
    }
  }

  if (shieldItem) {
    const shieldBase = shieldItem.baseAc || 2;
    const shieldMagic = shieldItem.magicAcBonus || 0;
    ac += shieldBase + shieldMagic;
  }

  // Include flat AC bonuses from attuned/equipped magic items if any
  equipped.forEach(item => {
    if (resolveItemType(item) === "magic" && item.magicAcBonus) {
      if (!item.requiresAttunement || item.isAttuned) {
        ac += item.magicAcBonus;
      }
    }
  });

  return ac;
}

// Compute weapon attack modifier and damage string for badges and dice rolls
export function computeWeaponStats(item: InventoryItem, token: Token) {
  const abilities = token.abilities || { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
  const profBonus = getProficiencyBonus(token.level || 1);
  const statKey = item.weaponStat || "str";

  let abilityMod = 0;
  if (statKey === "finesse") {
    abilityMod = Math.max(getAbilityModifier(abilities.str), getAbilityModifier(abilities.dex));
  } else if (statKey !== "none") {
    abilityMod = getAbilityModifier(abilities[statKey as keyof typeof abilities] || 10);
  }

  const magicBonus = Number(item.flatBonus) || 0;
  const isProf = item.isProficient !== false;
  const hitMod = (statKey === "none" ? 0 : abilityMod) + (isProf ? profBonus : 0) + magicBonus;

  const addMod = item.addModToDamage !== false;
  const dmgMod = (statKey === "none" || !addMod ? 0 : abilityMod) + magicBonus;
  const dice = item.damageDice || "1d6";
  const dmgLabel = `${dice}${dmgMod !== 0 ? formatModifier(dmgMod) : ""}`;
  const dmgTypeLabel = item.damageType && item.damageType !== "none" ? DAMAGE_TYPES[item.damageType] || "" : "";

  return {
    hitMod,
    hitLabel: formatModifier(hitMod),
    dmgMod,
    dice,
    dmgLabel,
    dmgTypeLabel
  };
}

// Render prominent right-aligned interactive badges next to item name
export function ItemRightBadges({
  item,
  token,
  onConsumeUse
}: {
  item: InventoryItem;
  token: Token;
  onConsumeUse?: (item: InventoryItem) => void;
}) {
  const iType = resolveItemType(item);

  if (iType === "weapon") {
    const { hitMod, hitLabel, dmgMod, dice, dmgLabel, dmgTypeLabel } = computeWeaponStats(item, token);
    const masteryObj = item.weaponMastery ? WEAPON_MASTERIES[item.weaponMastery] : null;

    return (
      <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end" onClick={e => e.stopPropagation()}>
        {masteryObj && item.weaponMastery !== "none" && (
          <span
            title={masteryObj.desc}
            className="px-2 py-0.5 rounded-lg text-[11px] font-black bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30"
          >
            {masteryObj.name}
          </span>
        )}
        <button
          type="button"
          onClick={() => {
            playClickSound();
            rollDice("1d20", hitMod, `${item.name} 命中`, token.item.id);
          }}
          title="點擊擲命中檢定"
          className="px-2.5 py-1 rounded-xl text-xs font-black bg-sky-500/15 hover:bg-sky-500/30 text-sky-600 dark:text-sky-300 border border-sky-500/30 shadow-sm transition-transform hover:-translate-y-0.5 outline-none"
        >
          命中 {hitLabel}
        </button>
        <button
          type="button"
          onClick={() => {
            playClickSound();
            rollDice(dice, dmgMod, `${item.name} 傷害`, token.item.id);
          }}
          title="點擊擲傷害骰"
          className="px-2.5 py-1 rounded-xl text-xs font-black bg-rose-500/15 hover:bg-rose-500/30 text-rose-600 dark:text-rose-300 border border-rose-500/30 shadow-sm transition-transform hover:-translate-y-0.5 outline-none"
        >
          {dmgLabel} {dmgTypeLabel}
        </button>
      </div>
    );
  }

  if (iType === "armor" || iType === "shield") {
    const base = item.baseAc || (iType === "shield" ? 2 : 11);
    const magic = item.magicAcBonus || 0;
    const label =
      iType === "shield"
        ? `AC +${base + magic}`
        : `AC ${base + magic}${
            item.armorType === "light"
              ? "+敏捷"
              : item.armorType === "medium"
              ? "+敏捷(至多2)"
              : ""
          }`;
    return (
      <div className="flex items-center gap-1.5 shrink-0" onClick={e => e.stopPropagation()}>
        <span className="px-2.5 py-1 rounded-xl text-xs font-black bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border border-indigo-500/30 shadow-sm">
          {label}
        </span>
      </div>
    );
  }

  // Consumables, Magic items, or Gear with custom Save DC or Roll
  if (item.hasSaveDc || item.hasRoll) {
    const saveAbilLabel = item.saveAbility ? ABILITY_NAMES[item.saveAbility] : "";
    const bonus = Number(item.rollBonus) || 0;
    const rollText = `${item.rollDiceStr || "1d6"}${bonus !== 0 ? formatModifier(bonus) : ""}`;

    return (
      <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end" onClick={e => e.stopPropagation()}>
        {item.hasSaveDc && item.saveDc ? (
          <span className="px-2.5 py-1 rounded-xl text-xs font-black bg-purple-500/15 text-purple-600 dark:text-purple-300 border border-purple-500/30 shadow-sm">
            DC {item.saveDc} {saveAbilLabel}
          </span>
        ) : null}

        {item.hasRoll && item.rollDiceStr ? (
          <button
            type="button"
            onClick={() => {
              playClickSound();
              rollDice(
                item.rollDiceStr || "1d6",
                bonus,
                `${item.name}${item.rollLabel ? ` ${item.rollLabel}` : ""}`,
                token.item.id
              );
              if (item.consumeOnUse && onConsumeUse) {
                onConsumeUse(item);
              }
            }}
            title={item.consumeOnUse ? "點擊擲骰並消耗 1 個數量" : "點擊擲骰"}
            className="px-2.5 py-1 rounded-xl text-xs font-black bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30 shadow-sm transition-transform hover:-translate-y-0.5 outline-none"
          >
            {rollText} {item.rollLabel || ""}
          </button>
        ) : null}
      </div>
    );
  }

  return null;
}

// Compendium-Style Item Inspection Modal (Matches Shop Item Detail Card)
export function ItemInspectModal({
  item,
  token,
  categoryLabel,
  onClose,
  onOpenLightbox,
  onConsumeUse
}: {
  item: InventoryItem | null;
  token: Token;
  categoryLabel: string;
  onClose: () => void;
  onOpenLightbox: (src: string, title?: string) => void;
  onConsumeUse?: (item: InventoryItem) => void;
}) {
  if (!item) return null;

  const iType = resolveItemType(item);
  const rarityColor = RARITY_COLORS[item.rarity || "none"] || RARITY_COLORS.none;
  const masteryObj = item.weaponMastery ? WEAPON_MASTERIES[item.weaponMastery] : null;
  const propLabels = (item.weaponProperties || [])
    .map(pid => WEAPON_PROPERTIES_LIST.find(p => p.id === pid)?.label)
    .filter(Boolean);

  return createPortal(
    <div className="fixed inset-0 z-[320] flex flex-col bg-mirage-50 dark:bg-mirage-950 text-mirage-900 dark:text-mirage-50 animate-in fade-in duration-150">
      <div className="shrink-0 px-4 py-3 bg-white dark:bg-mirage-900 border-b border-mirage-200 dark:border-mirage-800 flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 mb-0.5">
            <span className="text-[11px] font-bold text-mirage-500 dark:text-mirage-400">
              {categoryLabel} • {ITEM_TYPE_LABELS[iType]}
            </span>
            {item.isAttuned && (
              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-500 dark:text-indigo-300 border border-indigo-500/30">
                已同調
              </span>
            )}
          </div>
          <h3 className={cn("text-lg font-black break-words", rarityColor)}>{item.name}</h3>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="關閉"
          className="w-8 h-8 rounded-full bg-mirage-100 dark:bg-mirage-800 hover:bg-rose-500 hover:text-white flex items-center justify-center transition-colors outline-none shrink-0"
        >
          <Cross2Icon className="size-4" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto editor-scrollbar p-4 flex flex-col gap-3.5">
        {item.imageUrl && (
          <CroppedImage
            src={item.imageUrl}
            alt={item.name}
            crop={item.imageCrop}
            title="點擊檢視完整圖片"
            onClick={() => {
              playInspectSound();
              onOpenLightbox(item.imageUrl!, item.name);
            }}
            containerClassName="w-full h-52 rounded-2xl border border-mirage-200 dark:border-white/10 bg-black/25 shrink-0"
          />
        )}

        <div className="flex justify-center">
          <ItemRightBadges item={item} token={token} onConsumeUse={onConsumeUse} />
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 py-2.5 px-3 rounded-2xl bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 text-xs font-bold text-center shadow-sm">
          <span className={rarityColor}>稀有度：{RARITY_LABELS[item.rarity || "none"]}</span>
          <span className="opacity-40">|</span>
          <span className="text-amber-600 dark:text-amber-400">
            價值：{Number(item.cost || 0).toFixed(2)} GP
          </span>
          <span className="opacity-40">|</span>
          <span>重量：{item.weight || 0} lb</span>
          {iType === "weapon" && item.weaponCategory && (
            <>
              <span className="opacity-40">|</span>
              <span className="text-sky-600 dark:text-sky-300">
                {WEAPON_CATEGORY_LABELS[item.weaponCategory]}
              </span>
            </>
          )}
          {iType === "weapon" && item.weaponRange && (
            <>
              <span className="opacity-40">|</span>
              <span>射程：{item.weaponRange}</span>
            </>
          )}
          {(iType === "armor" || iType === "shield") && item.armorType && (
            <>
              <span className="opacity-40">|</span>
              <span>{ARMOR_TYPE_LABELS[item.armorType]}</span>
            </>
          )}
        </div>

        {iType === "weapon" && propLabels.length > 0 && (
          <div className="flex flex-wrap gap-1.5 justify-center">
            {propLabels.map((lbl, idx) => (
              <span
                key={idx}
                className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-mirage-200/70 dark:bg-white/10 text-mirage-700 dark:text-gray-200"
              >
                {lbl}
              </span>
            ))}
          </div>
        )}

        {iType === "weapon" && masteryObj && item.weaponMastery !== "none" && (
          <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs leading-relaxed">
            <div className="font-black text-amber-600 dark:text-amber-400 mb-1">
              武器專精：{masteryObj.name}
            </div>
            <div className="text-mirage-800 dark:text-gray-200">{masteryObj.desc}</div>
          </div>
        )}

        {(iType === "armor" || iType === "shield") &&
          (Boolean(item.strRequirement) || item.stealthDisadvantage) && (
            <div className="p-2.5 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 text-xs font-bold flex items-center justify-center gap-3">
              {Boolean(item.strRequirement) && <span>力量需求：{item.strRequirement}</span>}
              {item.stealthDisadvantage && <span className="text-rose-400">隱匿檢定劣勢</span>}
            </div>
          )}

        {item.effectDescription && (
          <div className="p-4 rounded-2xl bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 shadow-sm flex flex-col gap-2">
            <div className="text-xs font-black text-[#7c3aed] dark:text-[#bb99ff]">
              能力與效果說明
            </div>
            <RichTextRenderer content={item.effectDescription} />
          </div>
        )}

        <div className="p-4 rounded-2xl bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 shadow-sm">
          <RichTextRenderer
            content={item.description}
            emptyText={!item.effectDescription ? "此物品尚無詳細描述。" : ""}
          />
        </div>
      </div>
    </div>,
    document.body
  );
}

// 3-Tab Comprehensive Item Editor (Basic, Rules & Checks, Lore & Image)
export function ItemForm({
  initialData,
  defaultCategory,
  onSave,
  onCancel
}: {
  initialData?: Partial<InventoryItem>;
  defaultCategory?: string;
  onSave: (item: InventoryItem) => void;
  onCancel: () => void;
}) {
  const [richField, setRichField] = useState<"effectDescription" | "description" | null>(null);
  const [tab, setTab] = useState<"basic" | "rules" | "media">("basic");
  const [form, setForm] = useState<Partial<InventoryItem>>({
    name: "",
    quantity: 1,
    weight: 1,
    cost: 0,
    category: defaultCategory || "backpack",
    rarity: "none",
    itemType: initialData?.itemType || (initialData?.damageDice ? "weapon" : "gear"),
    requiresAttunement: Boolean(initialData?.requiresAttunement || initialData?.isAttuned),
    isAttuned: Boolean(initialData?.isAttuned),
    weaponCategory: "simple_melee",
    weaponStat: "str",
    isProficient: true,
    addModToDamage: true,
    damageDice: "1d6",
    damageType: "slashing",
    weaponRange: "5 呎",
    weaponProperties: [],
    weaponMastery: "none",
    flatBonus: 0,
    handSlot: "main",
    armorType: "light",
    baseAc: 11,
    magicAcBonus: 0,
    strRequirement: 0,
    stealthDisadvantage: false,
    hasRoll: false,
    rollDiceStr: "2d4+2",
    rollBonus: 0,
    rollLabel: "治療",
    hasSaveDc: false,
    saveDc: 13,
    saveAbility: "dex",
    consumeOnUse: false,
    effectDescription: "",
    description: "",
    imageUrl: "",
    imageCrop: { ...DEFAULT_IMAGE_CROP },
    ...initialData
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const currentType: ItemMainType = (form.itemType as ItemMainType) || "gear";

  const toggleWeaponProperty = (propId: string) => {
    playClickSound();
    const list = form.weaponProperties || [];
    const next = list.includes(propId) ? list.filter(p => p !== propId) : [...list, propId];
    setForm({ ...form, weaponProperties: next });
  };

  const handlePickOBRAsset = async () => {
    try {
      const assets = await OBR.assets.downloadImages(false);
      if (assets && assets.length > 0 && (assets[0] as any).image?.url) {
        setForm(prev => ({
          ...prev,
          imageUrl: (assets[0] as any).image.url,
          imageCrop: { ...DEFAULT_IMAGE_CROP }
        }));
      }
    } catch (e) {
      console.warn("Failed to pick OBR image", e);
    }
  };

  const handleLocalFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 560, 0.8);
      setForm(prev => ({
        ...prev,
        imageUrl: compressed,
        imageCrop: { ...DEFAULT_IMAGE_CROP }
      }));
    } catch (err) {
      console.error("Failed to compress item image", err);
    } finally {
      e.target.value = "";
    }
  };

  return (
    <div className="border border-primary/20 bg-white dark:bg-mirage-950 p-4 rounded-[1.5rem] shadow-2xl text-mirage-900 dark:text-mirage-50 animate-in fade-in">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleLocalFileUpload}
      />

      {/* Top Header & Help Tooltip */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2 relative">
          <h3 className="text-sm font-black">
            {initialData?.id ? "編輯物品設定" : "新增物品"}
          </h3>
          <div className="relative group/help flex items-center">
            <QuestionMarkCircledIcon className="size-4 text-mirage-400 hover:text-mirage-900 dark:hover:text-white cursor-help" />
            <div className="absolute left-0 top-6 w-64 p-2.5 rounded-xl bg-mirage-900 text-white border border-white/15 text-[11px] font-bold shadow-xl opacity-0 pointer-events-none group-hover/help:opacity-100 transition-opacity z-50 leading-relaxed">
              武器與主動檢定道具移入「裝備中」後，將自動同步至動作分頁並顯示右側快速擲骰徽章。
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="p-1 text-mirage-400 hover:text-mirage-900 dark:hover:text-white outline-none"
        >
          <Cross2Icon className="size-4" />
        </button>
      </div>

      {/* 3-Tab Switcher */}
      <div className="flex bg-mirage-100 dark:bg-mirage-900 rounded-2xl p-1 mb-3.5 shadow-inner">
        <button
          type="button"
          onClick={() => {
            playClickSound();
            setTab("basic");
          }}
          className={cn(
            "flex-1 py-1.5 text-xs font-bold rounded-xl transition-all outline-none",
            tab === "basic"
              ? "bg-white dark:bg-mirage-800 text-[#bb99ff] shadow-sm"
              : "text-mirage-500 hover:text-mirage-800 dark:hover:text-mirage-200"
          )}
        >
          基本設定
        </button>
        <button
          type="button"
          onClick={() => {
            playClickSound();
            setTab("rules");
          }}
          className={cn(
            "flex-1 py-1.5 text-xs font-bold rounded-xl transition-all outline-none",
            tab === "rules"
              ? "bg-white dark:bg-mirage-800 text-[#bb99ff] shadow-sm"
              : "text-mirage-500 hover:text-mirage-800 dark:hover:text-mirage-200"
          )}
        >
          規則與檢定
        </button>
        <button
          type="button"
          onClick={() => {
            playClickSound();
            setTab("media");
          }}
          className={cn(
            "flex-1 py-1.5 text-xs font-bold rounded-xl transition-all outline-none",
            tab === "media"
              ? "bg-white dark:bg-mirage-800 text-[#bb99ff] shadow-sm"
              : "text-mirage-500 hover:text-mirage-800 dark:hover:text-mirage-200"
          )}
        >
          說明與圖片
        </button>
      </div>

      {/* Tab 1: Basic Info */}
      {tab === "basic" && (
        <div className="flex flex-col gap-3">
          <div className="flex w-full items-center bg-mirage-50 dark:bg-mirage-900 rounded-2xl border border-mirage-200 dark:border-mirage-800 h-11 divide-x divide-mirage-200 dark:divide-mirage-800 overflow-hidden">
            <input
              autoFocus
              type="text"
              placeholder="物品名稱"
              value={form.name || ""}
              onChange={e => setForm({ ...form, name: e.target.value })}
              className={cn(
                "flex-1 h-full bg-transparent px-3.5 text-sm font-bold outline-none placeholder:text-mirage-400",
                RARITY_COLORS[form.rarity || "none"]
              )}
            />
            <div className="w-[88px] h-full shrink-0">
              <Select value={form.rarity || "none"} onValueChange={v => setForm({ ...form, rarity: v })}>
                <SelectTrigger className="w-full h-full border-none bg-transparent shadow-none focus:ring-0 text-xs font-bold px-2">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper" sideOffset={4} className="z-[9999] rounded-2xl">
                  {Object.keys(RARITY_LABELS).map(k => (
                    <SelectItem key={k} value={k} className={cn("rounded-xl text-xs font-bold", RARITY_COLORS[k])}>
                      {RARITY_LABELS[k]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1">
              <span className="text-[10px] font-bold text-mirage-400 ml-1">物品類型</span>
              <Select
                value={currentType}
                onValueChange={(v: ItemMainType) => {
                  const updates: Partial<InventoryItem> = { itemType: v };
                  if (v === "shield") updates.armorType = "shield";
                  setForm({ ...form, ...updates });
                }}
              >
                <SelectTrigger className="h-9 rounded-xl bg-mirage-50 dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-xs font-bold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper" sideOffset={4} className="z-[9999] rounded-2xl">
                  {Object.entries(ITEM_TYPE_LABELS).map(([k, v]) => (
                    <SelectItem key={k} value={k} className="rounded-xl text-xs font-bold">
                      {v}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-[10px] font-bold text-mirage-400 ml-1">存放位置</span>
              <Select
                value={form.category || "backpack"}
                onValueChange={v => setForm({ ...form, category: v })}
              >
                <SelectTrigger className="h-9 rounded-xl bg-mirage-50 dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-xs font-bold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper" sideOffset={4} className="z-[9999] rounded-2xl">
                  {INVENTORY_CATEGORIES.map(cat => (
                    <SelectItem key={cat.id} value={cat.id} className="rounded-xl text-xs font-bold">
                      {cat.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Quantity, Weight, Cost */}
          <div className="flex w-full items-center bg-mirage-50 dark:bg-mirage-900 rounded-2xl border border-mirage-200 dark:border-mirage-800 h-11 divide-x divide-mirage-200 dark:divide-mirage-800 overflow-hidden">
            <div className="flex-[1.2] flex items-center justify-between px-2.5 h-full">
              <span className="text-[10px] font-bold text-mirage-500">數量</span>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  className="w-6 h-6 rounded-full flex items-center justify-center text-mirage-500 hover:bg-white dark:hover:bg-mirage-950 font-bold"
                  onClick={() => setForm({ ...form, quantity: Math.max(1, (form.quantity || 1) - 1) })}
                >
                  -
                </button>
                <input
                  type="number"
                  value={form.quantity ?? 1}
                  onChange={e => setForm({ ...form, quantity: Math.max(0, Number(e.target.value)) })}
                  className="w-8 text-center text-xs font-bold bg-transparent outline-none"
                />
                <button
                  type="button"
                  className="w-6 h-6 rounded-full flex items-center justify-center text-mirage-500 hover:bg-white dark:hover:bg-mirage-950 font-bold"
                  onClick={() => setForm({ ...form, quantity: (form.quantity || 1) + 1 })}
                >
                  +
                </button>
              </div>
            </div>

            <div className="flex-1 flex items-center justify-between px-2.5 h-full">
              <span className="text-[10px] font-bold text-mirage-500">單重 lb</span>
              <input
                type="number"
                step="0.1"
                value={form.weight ?? 0}
                onChange={e => setForm({ ...form, weight: Math.max(0, Number(e.target.value)) })}
                className="w-11 text-right text-xs font-bold bg-transparent outline-none"
              />
            </div>

            <div className="flex-1 flex items-center justify-between px-2.5 h-full">
              <span className="text-[10px] font-bold text-amber-500">價值 GP</span>
              <input
                type="number"
                step="0.1"
                value={form.cost ?? 0}
                onChange={e => setForm({ ...form, cost: Math.max(0, Number(e.target.value)) })}
                className="w-12 text-right text-xs font-bold bg-transparent outline-none text-amber-600 dark:text-amber-400"
              />
            </div>
          </div>

          {/* Attunement Toggles */}
          <div className="grid grid-cols-2 gap-2">
            <label className="flex items-center justify-center gap-2 cursor-pointer bg-mirage-50 dark:bg-mirage-900 px-3 py-2 rounded-xl border border-mirage-200 dark:border-mirage-800 text-xs font-bold">
              <Checkbox
                checked={Boolean(form.requiresAttunement)}
                onCheckedChange={chk => {
                  playClickSound();
                  setForm({
                    ...form,
                    requiresAttunement: Boolean(chk),
                    isAttuned: chk ? form.isAttuned : false
                  });
                }}
              />
              <span>需要同調</span>
            </label>

            <label
              className={cn(
                "flex items-center justify-center gap-2 cursor-pointer bg-mirage-50 dark:bg-mirage-900 px-3 py-2 rounded-xl border border-mirage-200 dark:border-mirage-800 text-xs font-bold",
                !form.requiresAttunement && "opacity-40 pointer-events-none"
              )}
            >
              <Checkbox
                checked={Boolean(form.isAttuned)}
                onCheckedChange={chk => {
                  playClickSound();
                  setForm({ ...form, isAttuned: Boolean(chk) });
                }}
              />
              <span>目前已同調</span>
            </label>
          </div>
        </div>
      )}

      {/* Tab 2: 2024 Rules, Weapon Masteries, Armor AC, and Roll/Save DC Badges */}
      {tab === "rules" && (
        <div className="flex flex-col gap-3 max-h-[340px] overflow-y-auto editor-scrollbar pr-0.5">
          {currentType === "weapon" && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold text-mirage-400 ml-1">武器分類</span>
                  <Select
                    value={form.weaponCategory || "simple_melee"}
                    onValueChange={(v: any) => setForm({ ...form, weaponCategory: v })}
                  >
                    <SelectTrigger className="h-9 rounded-xl bg-mirage-50 dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-xs font-bold">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper" sideOffset={4} className="z-[9999] rounded-2xl">
                      {Object.entries(WEAPON_CATEGORY_LABELS).map(([k, v]) => (
                        <SelectItem key={k} value={k} className="rounded-xl text-xs font-bold">
                          {v}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold text-amber-500 ml-1">2024 武器專精</span>
                  <Select
                    value={form.weaponMastery || "none"}
                    onValueChange={v => setForm({ ...form, weaponMastery: v })}
                  >
                    <SelectTrigger className="h-9 rounded-xl bg-mirage-50 dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-xs font-bold text-amber-600 dark:text-amber-400">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper" sideOffset={4} className="z-[9999] rounded-2xl">
                      {Object.entries(WEAPON_MASTERIES).map(([k, v]) => (
                        <SelectItem key={k} value={k} className="rounded-xl text-xs font-bold">
                          {v.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {form.weaponMastery && form.weaponMastery !== "none" && WEAPON_MASTERIES[form.weaponMastery] && (
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px] leading-relaxed text-mirage-700 dark:text-gray-200">
                  {WEAPON_MASTERIES[form.weaponMastery].desc}
                </div>
              )}

              {/* Attack Stat, Damage Dice, Damage Type, Magic Bonus */}
              <div className="grid grid-cols-4 gap-1.5">
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold text-mirage-400 text-center">攻擊屬性</span>
                  <Select
                    value={form.weaponStat || "str"}
                    onValueChange={(v: any) => setForm({ ...form, weaponStat: v })}
                  >
                    <SelectTrigger className="h-9 rounded-xl bg-mirage-50 dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-xs font-bold px-2">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper" sideOffset={4} className="z-[9999] rounded-2xl">
                      <SelectItem value="str">力量</SelectItem>
                      <SelectItem value="dex">敏捷</SelectItem>
                      <SelectItem value="finesse">靈巧</SelectItem>
                      <SelectItem value="int">智力</SelectItem>
                      <SelectItem value="wis">感知</SelectItem>
                      <SelectItem value="cha">魅力</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold text-mirage-400 text-center">傷害骰</span>
                  <input
                    type="text"
                    value={form.damageDice || ""}
                    onChange={e => setForm({ ...form, damageDice: e.target.value })}
                    placeholder="1d8"
                    className="h-9 rounded-xl bg-mirage-50 dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 text-center text-xs font-bold outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold text-mirage-400 text-center">傷害類型</span>
                  <Select
                    value={form.damageType || "slashing"}
                    onValueChange={v => setForm({ ...form, damageType: v })}
                  >
                    <SelectTrigger className="h-9 rounded-xl bg-mirage-50 dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-xs font-bold px-2">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper" sideOffset={4} className="z-[9999] rounded-2xl max-h-48">
                      {Object.entries(DAMAGE_TYPES).map(([k, v]) => (
                        <SelectItem key={k} value={k}>
                          {v}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold text-mirage-400 text-center">魔法加值</span>
                  <input
                    type="number"
                    value={form.flatBonus ?? 0}
                    onChange={e => setForm({ ...form, flatBonus: Number(e.target.value) })}
                    className="h-9 rounded-xl bg-mirage-50 dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 text-center text-xs font-bold outline-none"
                  />
                </div>
              </div>

              {/* Range, Hand Slot, Proficiency */}
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={form.weaponRange || ""}
                  onChange={e => setForm({ ...form, weaponRange: e.target.value })}
                  placeholder="距離 (如 80/320 呎)"
                  className="h-9 rounded-xl bg-mirage-50 dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 px-2.5 text-xs font-bold outline-none"
                />
                <Select
                  value={form.handSlot || "main"}
                  onValueChange={(v: any) => setForm({ ...form, handSlot: v })}
                >
                  <SelectTrigger className="h-9 rounded-xl bg-mirage-50 dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-xs font-bold">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper" sideOffset={4} className="z-[9999] rounded-2xl">
                    <SelectItem value="main">主手</SelectItem>
                    <SelectItem value="off">副手</SelectItem>
                    <SelectItem value="two_hand">雙手</SelectItem>
                  </SelectContent>
                </Select>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, isProficient: !form.isProficient })}
                  className={cn(
                    "h-9 rounded-xl text-xs font-bold border transition-colors outline-none",
                    form.isProficient !== false
                      ? "bg-[#bb99ff]/15 border-[#bb99ff] text-[#bb99ff]"
                      : "bg-mirage-50 dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-mirage-400"
                  )}
                >
                  {form.isProficient !== false ? "具備熟練" : "未熟練"}
                </button>
              </div>

              {/* Weapon Properties Multi-Select Pills */}
              <div className="flex flex-col gap-1">
                <span className="text-[10px] font-bold text-mirage-400 ml-1">武器詞條</span>
                <div className="flex flex-wrap gap-1.5">
                  {WEAPON_PROPERTIES_LIST.map(prop => {
                    const active = (form.weaponProperties || []).includes(prop.id);
                    return (
                      <button
                        key={prop.id}
                        type="button"
                        onClick={() => toggleWeaponProperty(prop.id)}
                        className={cn(
                          "px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all outline-none",
                          active
                            ? "bg-[#bb99ff]/20 border-[#bb99ff] text-[#bb99ff]"
                            : "bg-mirage-50 dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-mirage-500"
                        )}
                      >
                        {prop.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {(currentType === "armor" || currentType === "shield") && (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-3 gap-2">
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold text-mirage-400">護甲類型</span>
                  <Select
                    value={currentType === "shield" ? "shield" : form.armorType || "light"}
                    onValueChange={(v: any) =>
                      setForm({
                        ...form,
                        armorType: v,
                        itemType: v === "shield" ? "shield" : "armor"
                      })
                    }
                  >
                    <SelectTrigger className="h-9 rounded-xl bg-mirage-50 dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-xs font-bold">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper" sideOffset={4} className="z-[9999] rounded-2xl">
                      {Object.entries(ARMOR_TYPE_LABELS).map(([k, v]) => (
                        <SelectItem key={k} value={k}>
                          {v}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold text-mirage-400">基礎 AC</span>
                  <input
                    type="number"
                    value={form.baseAc ?? (currentType === "shield" ? 2 : 12)}
                    onChange={e => setForm({ ...form, baseAc: Number(e.target.value) })}
                    className="h-9 rounded-xl bg-mirage-50 dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 text-center text-xs font-bold outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold text-mirage-400">魔法加值</span>
                  <input
                    type="number"
                    value={form.magicAcBonus ?? 0}
                    onChange={e => setForm({ ...form, magicAcBonus: Number(e.target.value) })}
                    className="h-9 rounded-xl bg-mirage-50 dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 text-center text-xs font-bold outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="flex items-center justify-between bg-mirage-50 dark:bg-mirage-900 px-3 py-2 rounded-xl border border-mirage-200 dark:border-mirage-800">
                  <span className="text-xs font-bold text-mirage-500">力量需求</span>
                  <input
                    type="number"
                    value={form.strRequirement ?? 0}
                    onChange={e => setForm({ ...form, strRequirement: Number(e.target.value) })}
                    className="w-12 text-right text-xs font-bold bg-transparent outline-none"
                  />
                </div>
                <label className="flex items-center justify-center gap-2 cursor-pointer bg-mirage-50 dark:bg-mirage-900 px-3 py-2 rounded-xl border border-mirage-200 dark:border-mirage-800 text-xs font-bold">
                  <Checkbox
                    checked={Boolean(form.stealthDisadvantage)}
                    onCheckedChange={chk => setForm({ ...form, stealthDisadvantage: Boolean(chk) })}
                  />
                  <span>隱匿劣勢</span>
                </label>
              </div>
            </div>
          )}

          {/* Custom Save DC & Dice Roll Badges for Consumables / Magic / Gear / Weapons */}
          <div className="pt-2 border-t border-mirage-200 dark:border-mirage-800 flex flex-col gap-2.5">
            <span className="text-[11px] font-black text-mirage-500">
              右側大徽章檢定與擲骰設定
            </span>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setForm({ ...form, hasSaveDc: !form.hasSaveDc })}
                className={cn(
                  "h-9 rounded-xl text-xs font-bold border transition-all outline-none",
                  form.hasSaveDc
                    ? "bg-purple-500/15 border-purple-500 text-purple-400"
                    : "bg-mirage-50 dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-mirage-400"
                )}
              >
                顯示豁免 DC 徽章
              </button>

              <button
                type="button"
                onClick={() => setForm({ ...form, hasRoll: !form.hasRoll })}
                className={cn(
                  "h-9 rounded-xl text-xs font-bold border transition-all outline-none",
                  form.hasRoll
                    ? "bg-emerald-500/15 border-emerald-500 text-emerald-400"
                    : "bg-mirage-50 dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-mirage-400"
                )}
              >
                顯示點擊擲骰徽章
              </button>
            </div>

            {form.hasSaveDc && (
              <div className="grid grid-cols-2 gap-2 animate-in fade-in">
                <div className="flex items-center justify-between bg-mirage-50 dark:bg-mirage-900 px-3 h-9 rounded-xl border border-mirage-200 dark:border-mirage-800">
                  <span className="text-xs font-bold text-purple-400">豁免 DC</span>
                  <input
                    type="number"
                    value={form.saveDc ?? 13}
                    onChange={e => setForm({ ...form, saveDc: Number(e.target.value) })}
                    className="w-12 text-right text-xs font-black bg-transparent outline-none"
                  />
                </div>
                <Select
                  value={form.saveAbility || "dex"}
                  onValueChange={(v: any) => setForm({ ...form, saveAbility: v })}
                >
                  <SelectTrigger className="h-9 rounded-xl bg-mirage-50 dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-xs font-bold">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper" sideOffset={4} className="z-[9999] rounded-2xl">
                    {Object.entries(ABILITY_NAMES).map(([k, v]) => (
                      <SelectItem key={k} value={k}>
                        {v}豁免
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {form.hasRoll && (
              <div className="grid grid-cols-3 gap-2 animate-in fade-in">
                <input
                  type="text"
                  value={form.rollDiceStr || ""}
                  onChange={e => setForm({ ...form, rollDiceStr: e.target.value })}
                  placeholder="骰數 (如 2d4)"
                  className="h-9 rounded-xl bg-mirage-50 dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 px-2.5 text-center text-xs font-bold outline-none"
                />
                <input
                  type="number"
                  value={form.rollBonus ?? 0}
                  onChange={e => setForm({ ...form, rollBonus: Number(e.target.value) })}
                  placeholder="加值"
                  className="h-9 rounded-xl bg-mirage-50 dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 px-2.5 text-center text-xs font-bold outline-none"
                />
                <input
                  type="text"
                  value={form.rollLabel || ""}
                  onChange={e => setForm({ ...form, rollLabel: e.target.value })}
                  placeholder="標籤 (如 治療)"
                  className="h-9 rounded-xl bg-mirage-50 dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 px-2.5 text-center text-xs font-bold outline-none"
                />
              </div>
            )}

            {currentType === "consumable" && (
              <label className="flex items-center justify-center gap-2 cursor-pointer bg-mirage-50 dark:bg-mirage-900 px-3 py-2 rounded-xl border border-mirage-200 dark:border-mirage-800 text-xs font-bold">
                <Checkbox
                  checked={Boolean(form.consumeOnUse)}
                  onCheckedChange={chk => setForm({ ...form, consumeOnUse: Boolean(chk) })}
                />
                <span>點擊擲骰徽章時自動扣除 1 個數量</span>
              </label>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Descriptions & Image Upload/Cropper */}
      {tab === "media" && (
        <div className="flex flex-col gap-2.5 max-h-[360px] overflow-y-auto editor-scrollbar pr-0.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePickOBRAsset}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-mirage-50 dark:bg-mirage-900 hover:bg-mirage-100 dark:hover:bg-mirage-800 text-xs font-bold border border-mirage-200 dark:border-mirage-800 outline-none"
            >
              <UploadIcon className="size-3.5 text-[#bb99ff]" /> 圖庫選圖
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-mirage-50 dark:bg-mirage-900 hover:bg-mirage-100 dark:hover:bg-mirage-800 text-xs font-bold border border-mirage-200 dark:border-mirage-800 outline-none"
            >
              <ImageIcon className="size-3.5 text-amber-400" /> 本機上傳
            </button>
            {form.imageUrl && (
              <button
                type="button"
                onClick={() => setForm({ ...form, imageUrl: "", imageCrop: { ...DEFAULT_IMAGE_CROP } })}
                className="px-3 py-2 rounded-xl bg-mirage-50 dark:bg-mirage-900 text-xs font-bold text-rose-500 border border-mirage-200 dark:border-mirage-800 outline-none"
              >
                移除
              </button>
            )}
          </div>

          {form.imageUrl && (
            <ImageCropper
              src={form.imageUrl}
              crop={form.imageCrop}
              aspectClassName="h-32"
              onChange={nextCrop => setForm({ ...form, imageCrop: nextCrop })}
            />
          )}

          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-bold text-mirage-400">能力與規則說明</span>
              <RichTextEditTrigger label="排版編輯" onClick={() => setRichField("effectDescription")} />
            </div>
            <textarea
              value={form.effectDescription || ""}
              onChange={e => setForm({ ...form, effectDescription: e.target.value })}
              placeholder="輸入物品的主動效果、被動加值或特殊規則..."
              className="w-full h-20 rounded-xl bg-mirage-50 dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 p-2.5 text-xs outline-none resize-none editor-scrollbar leading-relaxed"
            />
          </div>

          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-bold text-mirage-400">物品背景描述</span>
              <RichTextEditTrigger label="排版編輯" onClick={() => setRichField("description")} />
            </div>
            <textarea
              value={form.description || ""}
              onChange={e => setForm({ ...form, description: e.target.value })}
              placeholder="輸入物品的外觀細節與故事背景..."
              className="w-full h-20 rounded-xl bg-mirage-50 dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 p-2.5 text-xs outline-none resize-none editor-scrollbar leading-relaxed"
            />
          </div>
        </div>
      )}

      <div className="flex justify-end gap-2 mt-4 pt-3 border-t border-mirage-100 dark:border-mirage-800">
        <Button
          variant="ghost"
          className="rounded-full font-bold text-xs h-8 px-4 text-mirage-500"
          onClick={() => {
            playClickSound();
            onCancel();
          }}
        >
          取消
        </Button>
        <Button
          style={{ backgroundColor: "#bb99ff", color: "#0f172a" }}
          className="rounded-full font-bold text-xs h-8 px-6 hover:opacity-85 border-none"
          disabled={!form.name?.trim()}
          onClick={() => {
            playClickSound();
            onSave({
              ...(form as InventoryItem),
              id: form.id || Date.now().toString(36) + Math.random().toString(36).substring(2, 6),
              name: form.name!.trim()
            });
          }}
        >
          儲存
        </Button>
      </div>
      {richField &&
        createPortal(
          <RichTextEditorModal
            title={richField === "effectDescription" ? "能力與規則說明排版" : "物品背景描述排版"}
            initialValue={(form[richField] as string) || ""}
            onSave={val => setForm({ ...form, [richField]: val })}
            onClose={() => setRichField(null)}
          />,
          document.body
        )}
    </div>
  );
}