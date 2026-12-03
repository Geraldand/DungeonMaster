// File: src/characterSheet/SpellWorkshopModal.tsx
import { useState, useEffect, useRef } from "react";
import OBR from "@owlbear-rodeo/sdk";
import {
  Cross2Icon,
  QuestionMarkCircledIcon,
  PlusIcon,
  TrashIcon,
  UploadIcon,
  DownloadIcon,
  ImageIcon,
  CheckIcon,
  BackpackIcon,
  BookmarkIcon
} from "@radix-ui/react-icons";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { parseItems } from "@/metadataHelpers/itemMetadataHelpers";
import Token, {
  CustomSpell,
  InventoryItem,
  PassiveBonusRule,
  BonusTargetType,
  SpellPrepLimitConfig
} from "@/metadataHelpers/TokenType";
import { getPluginId, PLUGIN_METADATA_ID } from "@/getPluginId";
import {
  CampaignSettings,
  DEFAULT_CAMPAIGN_SETTINGS,
  parseCampaignSettings
} from "@/metadataHelpers/settingMetadataHelpers";
import { getPluginMetadata } from "@/metadataHelpers/metadataHelpers";
import {
  ABILITY_NAMES,
  DAMAGE_TYPES,
  SKILLS_INFO,
  BONUS_TARGET_LABELS,
  CONDITIONS_2024,
  SPELL_SCHOOLS,
  AOE_SHAPES,
  SPELL_CASTING_TIME_LABELS,
  parseItemToSpellSuggestions
} from "@/constants/dndSettings";
import { getAbilityModifier, getProficiencyBonus, formatModifier } from "@/dndCalculations";
import {
  INVENTORY_CATEGORIES,
  playClickSound,
  playRememberSound,
  playRemoveSound,
  playFailToCastSound,
  getSpellCastingBadge,
  getScaledSpellDice,
  getUnifiedSpells,
  computePreparedSpellLimit,
  SpellDetailContent,
  EmbersSelector,
  HitBadgeIcon,
  DamageBadgeIcon,
  HealBadgeIcon,
  CardPreviewIcon,
  ModalPreviewIcon,
  ConcentrationIcon,
  readShardedMetadataArray,
  saveCompactMetadataArray,
  upsertCompactMetadataItem,
  removeCompactMetadataItem
} from "./SheetComponents";
import {
  CroppedImage,
  ImageCropper,
  DEFAULT_IMAGE_CROP,
  compressImageFile
} from "./ImageCropper";

const DEFAULT_HELP_TEXT =
  "滑鼠移至任意問號圖標即可閱讀設定指引；左側可一鍵切換準備狀態、管理準備上限，或直接從背包匯入卷軸與魔法物品。";

const BONUS_CATEGORY_GROUPS: Record<
  "combat" | "defense" | "save" | "skill",
  { label: string; targets: BonusTargetType[] }
> = {
  combat: {
    label: "戰鬥",
    targets: ["melee_hit", "ranged_hit", "all_hit", "melee_damage", "ranged_damage", "all_damage"]
  },
  defense: {
    label: "防禦感官",
    targets: ["ac", "initiative", "speed", "darkvision"]
  },
  save: {
    label: "豁免",
    targets: ["all_saves", "str_save", "dex_save", "con_save", "int_save", "wis_save", "cha_save"]
  },
  skill: {
    label: "技能",
    targets: ["all_skills", "skill"]
  }
};

function getBonusGroupForTarget(target: BonusTargetType): "combat" | "defense" | "save" | "skill" {
  for (const [gKey, cfg] of Object.entries(BONUS_CATEGORY_GROUPS)) {
    if (cfg.targets.includes(target)) return gKey as "combat" | "defense" | "save" | "skill";
  }
  return "combat";
}

function createBlankSpell(defaultLevel: number = 0): CustomSpell {
  return {
    id: "",
    name: "",
    level: defaultLevel,
    school: "none",
    description: "",
    preparedState: "prepared",
    isHidden: false,
    hasHit: false,
    hasDamage: false,
    isHealing: false,
    rollStat: "default",
    isProficient: true,
    addModToDamage: false,
    damageDice: "1d8",
    damageType: "none",
    flatBonus: 0,
    bonusTarget: "both",
    cantripScaling: defaultLevel === 0,
    upcastDice: "",
    upcastNote: "",
    hasSaveDc: false,
    saveAbility: "dex",
    saveHalfOnSuccess: true,
    appliedConditions: [],
    castingTime: "action",
    range: "60 呎",
    areaShape: "none",
    areaSize: "",
    duration: "瞬間",
    isConcentration: false,
    isConcentrating: false,
    isRitual: false,
    hasVerbal: true,
    hasSomatic: true,
    materials: "",
    freeCastMax: 0,
    freeCastCurrent: 0,
    freeCastRest: "long",
    isBuffActive: false,
    passiveBonuses: []
  };
}

export default function SpellWorkshopModal({
  tokenId,
  spellId,
  defaultLevel,
  initialMode
}: {
  tokenId: string;
  spellId?: string | null;
  defaultLevel?: number;
  initialMode?: string | null;
}) {
  const [token, setToken] = useState<Token | null>(null);
  const [role, setRole] = useState<"GM" | "PLAYER">("PLAYER");
  const [campaignSettings, setCampaignSettings] = useState<CampaignSettings>(
    DEFAULT_CAMPAIGN_SETTINGS
  );
  const [leftPaneMode, setLeftPaneMode] = useState<"manage" | "backpack">(
    initialMode === "backpack" ? "backpack" : "manage"
  );
  const [levelFilter, setLevelFilter] = useState<string>("all");
  const [invCatFilter, setInvCatFilter] = useState<string>("all");
  const [openSection, setOpenSection] = useState<"basic" | "combat" | "bonuses" | "image">("basic");
  const [previewMode, setPreviewMode] = useState<"card" | "modal">("card");
  const [activeHelpText, setActiveHelpText] = useState<string>(DEFAULT_HELP_TEXT);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [conditionPickerOpen, setConditionPickerOpen] = useState(false);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [selectedInvItem, setSelectedInvItem] = useState<InventoryItem | null>(null);
  const [autoDetectNotes, setAutoDetectNotes] = useState<string[]>([]);
  const [initialized, setInitialized] = useState(false);

  const [form, setForm] = useState<CustomSpell>(() => createBlankSpell(defaultLevel ?? 0));
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() =>
    JSON.stringify(createBlankSpell(defaultLevel ?? 0))
  );
  const [pendingSwitchId, setPendingSwitchId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg(prev => (prev === msg ? null : prev));
    }, 2400);
  };

  const confirmOrRunDelete = (key: string, action: () => void) => {
    playClickSound();
    if (confirmDeleteKey === key) {
      setConfirmDeleteKey(null);
      action();
    } else {
      setConfirmDeleteKey(key);
      window.setTimeout(() => {
        setConfirmDeleteKey(prev => (prev === key ? null : prev));
      }, 2800);
    }
  };

  const loadSpellIntoEditor = (sp: CustomSpell) => {
    const blank = createBlankSpell(sp.level || 0);
    const loaded: CustomSpell = {
      ...blank,
      ...sp,
      hasHit: sp.hasHit ?? sp.hasRoll ?? false,
      hasDamage: sp.hasDamage ?? sp.hasRoll ?? false,
      rollStat: sp.rollStat || "default",
      preparedState: sp.preparedState || "prepared",
      appliedConditions: sp.appliedConditions || [],
      passiveBonuses: sp.passiveBonuses || []
    };
    setForm(loaded);
    setSavedSnapshot(JSON.stringify(loaded));
    setPendingSwitchId(null);
    setSelectedInvItem(null);
    setAutoDetectNotes([]);
  };

  useEffect(() => {
    let isMounted = true;
    OBR.player.getRole().then(r => {
      if (isMounted) setRole(r);
    });
    OBR.room.getMetadata().then(meta => {
      if (isMounted) setCampaignSettings(parseCampaignSettings(getPluginMetadata(meta)));
    });

    const load = async () => {
      const items = await OBR.scene.items.getItems([tokenId]);
      if (items.length > 0 && isMounted) {
        const parsed = parseItems(items)[0];
        setToken(parsed);

        if (!initialized) {
          const rawMeta = (parsed.item.metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};
          const unified = getUnifiedSpells(parsed.spells || [], rawMeta.spellbook || []);
          if (spellId) {
            const existing = unified.find(s => s.id === spellId);
            if (existing) loadSpellIntoEditor(existing);
          }
          setInitialized(true);
        }
      }
    };
    load();

    const unsubRoom = OBR.room.onMetadataChange(meta => {
      if (isMounted) setCampaignSettings(parseCampaignSettings(getPluginMetadata(meta)));
    });
    const unsub = OBR.scene.items.onChange(items => {
      const found = items.find(i => i.id === tokenId);
      if (found && isMounted) {
        setToken(parseItems([found])[0]);
      }
    });

    return () => {
      isMounted = false;
      unsubRoom();
      unsub();
    };
  }, [tokenId, spellId, initialized]);

  if (!token) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-mirage-950 text-white text-xs font-bold">
        載入法術工坊中...
      </div>
    );
  }

  const rawMeta = (token.item.metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};
  const legacySpellbook = (rawMeta.spellbook as CustomSpell[]) || [];
  const unifiedSpells = getUnifiedSpells(token.spells || [], legacySpellbook);
  const inventory = token.inventory || [];
  const activeInvCategories = INVENTORY_CATEGORIES.filter(cat =>
    inventory.some(i => (i.category || "other") === cat.id)
  );

  const profBonus = getProficiencyBonus(token.level || 1);
  const spellMod =
    token.spellcastingAbility !== "none"
      ? getAbilityModifier(token.abilities[token.spellcastingAbility] || 10)
      : 0;
  const prepLimitCfg: SpellPrepLimitConfig | undefined = rawMeta.spellPrepLimit;
  const canEditEmbers = role === "GM" || campaignSettings.allowPlayerEmbers;
  const maxPrepared = computePreparedSpellLimit(prepLimitCfg, token.level || 1, spellMod);
  const preparedCount = unifiedSpells.filter(
    s => s.level > 0 && (s.preparedState || "prepared") === "prepared"
  ).length;
  const maxCantrips = Number(prepLimitCfg?.cantripMax) || 0;
  const cantripCount = unifiedSpells.filter(
    s => s.level === 0 && (s.preparedState || "prepared") === "prepared"
  ).length;

  const isDirty = JSON.stringify(form) !== savedSnapshot;

  // Cycle prepared state for both cantrips and leveled spells directly from organizer list
  const handleCyclePreparedState = async (sp: CustomSpell) => {
    const cur = sp.preparedState || "prepared";
    const next: "unprepared" | "prepared" | "always" =
      cur === "unprepared" ? "prepared" : cur === "prepared" ? "always" : "unprepared";

    if (next === "prepared") {
      if (sp.level === 0) {
        if (maxCantrips > 0 && cantripCount >= maxCantrips) {
          playFailToCastSound();
          triggerToast(`戲法配備額度已滿 ${cantripCount}/${maxCantrips}`);
          return;
        }
      } else if (maxPrepared > 0 && preparedCount >= maxPrepared) {
        playFailToCastSound();
        triggerToast(`記憶額度已滿 ${preparedCount}/${maxPrepared}`);
        return;
      }
    }

    if (next === "unprepared") playRemoveSound();
    else playRememberSound();

    const updatedSpell: CustomSpell = { ...sp, preparedState: next };
    const spellsKey = getPluginId("spells");

    await OBR.scene.items.updateItems([tokenId], items => {
      if (items.length === 0) return;
      const item = items[0];
      const meta = (item.metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};
      if (Array.isArray(meta.spellbook)) {
        meta.spellbook = meta.spellbook.filter((x: any) => x.id !== sp.id && x.name !== sp.name);
        item.metadata[PLUGIN_METADATA_ID] = meta;
      }
      upsertCompactMetadataItem(item.metadata, spellsKey, updatedSpell);
    });

    if (form.id === sp.id) {
      setForm(prev => ({ ...prev, preparedState: next }));
      setSavedSnapshot(prev => {
        try {
          const parsed = JSON.parse(prev);
          return JSON.stringify({ ...parsed, preparedState: next });
        } catch {
          return prev;
        }
      });
    }
  };

  const handleDeleteSpellFromOrganizer = async (sp: CustomSpell) => {
    const spellsKey = getPluginId("spells");
    await OBR.scene.items.updateItems([tokenId], items => {
      if (items.length === 0) return;
      const item = items[0];
      const meta = (item.metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};
      if (Array.isArray(meta.spellbook)) {
        meta.spellbook = meta.spellbook.filter((x: any) => x.id !== sp.id && x.name !== sp.name);
        item.metadata[PLUGIN_METADATA_ID] = meta;
      }
      removeCompactMetadataItem(item.metadata, spellsKey, sp.id);
    });

    if (form.id === sp.id) {
      const blank = createBlankSpell(levelFilter === "all" ? 0 : Number(levelFilter));
      setForm(blank);
      setSavedSnapshot(JSON.stringify(blank));
    }
    triggerToast(`已移除法術「${sp.name}」`);
  };

  const handleSaveWorkshop = async (keepOpenForNext: boolean) => {
    if (!form.name.trim()) return;

    const existingRecord = form.id ? unifiedSpells.find(s => s.id === form.id) : null;
    const wasAlreadyPreparedSameTier =
      existingRecord &&
      (existingRecord.level === 0) === (form.level === 0) &&
      (existingRecord.preparedState || "prepared") === "prepared";
    let resolvedPrepState: "unprepared" | "prepared" | "always" =
      form.preparedState || "prepared";

    if (resolvedPrepState === "prepared" && !wasAlreadyPreparedSameTier) {
      if (form.level === 0 && maxCantrips > 0 && cantripCount >= maxCantrips) {
        if (!form.id) {
          resolvedPrepState = "unprepared";
          triggerToast("戲法額度已滿，已收錄至法術書");
        } else {
          playFailToCastSound();
          triggerToast(`戲法配備額度已滿 ${cantripCount}/${maxCantrips}，請先移出其他戲法`);
          return;
        }
      } else if (form.level > 0 && maxPrepared > 0 && preparedCount >= maxPrepared) {
        if (!form.id) {
          resolvedPrepState = "unprepared";
          triggerToast("記憶額度已滿，已收錄至法術書");
        } else {
          playFailToCastSound();
          triggerToast(`記憶額度已滿 ${preparedCount}/${maxPrepared}，請先移出其他法術`);
          return;
        }
      }
    }

    const isNew = !form.id;
    if (isNew && resolvedPrepState !== "unprepared") playRememberSound();
    else playClickSound();

    const finalId =
      form.id || Date.now().toString() + Math.random().toString(36).substring(2, 7);
    const finalSpell: CustomSpell = {
      ...form,
      id: finalId,
      name: form.name.trim(),
      preparedState: resolvedPrepState,
      freeCastCurrent:
        form.freeCastMax && form.freeCastMax > 0
          ? Math.min(form.freeCastMax, form.freeCastCurrent ?? form.freeCastMax)
          : 0
    };

    const spellsKey = getPluginId("spells");
    await OBR.scene.items.updateItems([tokenId], items => {
      if (items.length === 0) return;
      const item = items[0];
      const meta = (item.metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};
      if (Array.isArray(meta.spellbook)) {
        meta.spellbook = meta.spellbook.filter(
          (x: any) => x.id !== finalId && x.name !== finalSpell.name
        );
        item.metadata[PLUGIN_METADATA_ID] = meta;
      }
      upsertCompactMetadataItem(item.metadata, spellsKey, finalSpell);
    });

    if (keepOpenForNext) {
      const nextBlank = createBlankSpell(finalSpell.level);
      setSelectedInvItem(null);
      setAutoDetectNotes([]);
      setForm(nextBlank);
      setSavedSnapshot(JSON.stringify(nextBlank));
      triggerToast(`已儲存「${finalSpell.name}」，可繼續建立下一首`);
    } else {
      await OBR.modal.close("com.yourname.character-sheet-extension/spell-workshop");
    }
  };

  const handleImportFromInventory = (invItem: InventoryItem) => {
    playClickSound();
    setSelectedInvItem(invItem);
    const parsed = parseItemToSpellSuggestions(invItem.name, invItem.description || "");
    setAutoDetectNotes(parsed.notes);

    setForm({
      ...createBlankSpell(parsed.level),
      name: invItem.name,
      description: invItem.description || "",
      imageUrl: invItem.imageUrl || "",
      imageCrop: invItem.imageCrop || { ...DEFAULT_IMAGE_CROP },
      level: parsed.level,
      castingTime: parsed.castingTime,
      range: parsed.range || "60 呎",
      damageDice: parsed.damageDice || "1d8",
      damageType: parsed.damageType,
      hasHit: parsed.hasHit,
      hasDamage: parsed.hasDamage,
      isHealing: parsed.isHealing,
      hasSaveDc: parsed.hasSaveDc,
      saveAbility: parsed.saveAbility,
      isConcentration: parsed.isConcentration,
      isRitual: parsed.isRitual,
      cantripScaling: parsed.level === 0
    });
    setOpenSection("basic");
    triggerToast(`已從背包帶入「${invItem.name}」`);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async ev => {
      try {
        const json = JSON.parse(ev.target?.result as string);
        if (!Array.isArray(json)) return;
        const spellsKey = getPluginId("spells");
        await OBR.scene.items.updateItems([tokenId], items => {
          if (items.length === 0) return;
          const item = items[0];
          const fullList = readShardedMetadataArray<CustomSpell>(item.metadata, spellsKey);
          json.forEach((raw: any) => {
            const newId = Date.now().toString() + Math.random().toString(36).substring(2, 7);
            fullList.push({
              ...createBlankSpell(raw.level || 0),
              ...raw,
              id: newId,
              preparedState: raw.preparedState || "unprepared"
            });
          });
          saveCompactMetadataArray(item.metadata, spellsKey, fullList);
        });
        playRememberSound();
        triggerToast(`已匯入 ${json.length} 首法術至法術書`);
      } catch (err) {
        triggerToast("匯入失敗，請確認 JSON 格式");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleExportJson = () => {
    playClickSound();
    const blob = new Blob([JSON.stringify(unifiedSpells, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(token.item as any).text?.plainText || token.item.name || "Character"}_Spells.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleAddCategorizedBonus = (groupKey: "combat" | "defense" | "save" | "skill") => {
    playClickSound();
    const defaultTarget = BONUS_CATEGORY_GROUPS[groupKey].targets[0];
    const newRule: PassiveBonusRule = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      target: defaultTarget,
      skillKey: "perception",
      value: defaultTarget === "darkvision" ? 60 : defaultTarget === "speed" ? 10 : 1,
      grantAdvantage: false
    };
    setForm(prev => ({
      ...prev,
      passiveBonuses: [...(prev.passiveBonuses || []), newRule]
    }));
  };

  const toggleCondition = (cid: string) => {
    playClickSound();
    const cur = form.appliedConditions || [];
    const next = cur.includes(cid) ? cur.filter(c => c !== cid) : [...cur, cid];
    setForm({ ...form, appliedConditions: next });
  };

  const QuestionTrigger = ({ topic }: { topic: string }) => (
    <button
      type="button"
      onMouseEnter={() => setActiveHelpText(topic)}
      onClick={() => setActiveHelpText(topic)}
      className="inline-flex items-center justify-center ml-1 text-mirage-400 hover:text-[#bb99ff] transition-colors outline-none shrink-0"
    >
      <QuestionMarkCircledIcon className="size-3.5" />
    </button>
  );

  // Preview numbers
  const effectiveStatKey =
    form.rollStat && form.rollStat !== "default"
      ? form.rollStat
      : token.spellcastingAbility !== "none"
      ? token.spellcastingAbility
      : "none";
  const effectiveStatMod =
    effectiveStatKey !== "none" ? getAbilityModifier(token.abilities[effectiveStatKey] || 10) : 0;
  const isBothOrHit = !form.bonusTarget || form.bonusTarget === "both" || form.bonusTarget === "hit";
  const isBothOrDmg = !form.bonusTarget || form.bonusTarget === "both" || form.bonusTarget === "damage";
  const hitTotal =
    (effectiveStatKey === "none" ? 0 : effectiveStatMod) +
    (form.isProficient !== false ? profBonus : 0) +
    (isBothOrHit ? Number(form.flatBonus || 0) : 0);
  const dmgFlat =
    (effectiveStatKey === "none" || !form.addModToDamage ? 0 : effectiveStatMod) +
    (isBothOrDmg ? Number(form.flatBonus || 0) : 0);
  const scaledDice = getScaledSpellDice(
    form.damageDice || "",
    form.level || 0,
    form.level || 0,
    token.level || 1,
    form.cantripScaling,
    form.upcastDice
  );
  const dmgPreview = `${scaledDice}${dmgFlat !== 0 ? formatModifier(dmgFlat) : ""}`;
  const previewSaveDc = 8 + profBonus + effectiveStatMod;
  const effectMode =
    form.hasHit && form.hasDamage
      ? "both"
      : form.hasHit
      ? "attack"
      : form.hasDamage
      ? "damage"
      : "none";

  const filteredSpells = unifiedSpells
    .filter(s => (levelFilter === "all" ? true : s.level === Number(levelFilter)))
    .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));

  return (
    <div className="fixed inset-0 w-screen h-screen flex flex-col bg-mirage-50 dark:bg-mirage-950 text-mirage-900 dark:text-mirage-50 font-sans select-none overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async e => {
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
          } finally {
            e.target.value = "";
          }
        }}
      />

      {toastMsg && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[500] px-4 py-1.5 rounded-full bg-slate-200 text-slate-900 text-xs font-black shadow-xl animate-in fade-in slide-in-from-top-2">
          {toastMsg}
        </div>
      )}

      {/* Top Header */}
      <div className="shrink-0 px-5 py-3 bg-white dark:bg-mirage-900 border-b border-mirage-200 dark:border-mirage-800 flex items-center justify-between">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h2 className="text-base font-black">法術與法術書工坊</h2>
          <span className="text-xs font-bold text-[#bb99ff] bg-[#bb99ff]/15 px-3 py-0.5 rounded-full">
            {form.id ? `編輯中：${form.name || "未命名"}` : "建立新法術"}
          </span>
          {maxPrepared > 0 && (
            <span
              className={cn(
                "text-[11px] font-black px-2.5 py-0.5 rounded-full border",
                preparedCount > maxPrepared
                  ? "bg-rose-500/15 text-rose-400 border-rose-400/40"
                  : "bg-emerald-500/15 text-emerald-400 border-emerald-400/35"
              )}
            >
              已記憶 {preparedCount} / {maxPrepared}
            </span>
          )}
          {prepLimitCfg && prepLimitCfg.cantripMax > 0 && (
            <span
              className={cn(
                "text-[11px] font-black px-2.5 py-0.5 rounded-full border",
                cantripCount > prepLimitCfg.cantripMax
                  ? "bg-rose-500/15 text-rose-400 border-rose-400/40"
                  : "bg-sky-500/15 text-sky-400 border-sky-400/35"
              )}
            >
              戲法 {cantripCount} / {prepLimitCfg.cantripMax}
            </span>
          )}
          {isDirty && (
            <span className="text-[11px] font-black text-amber-400 bg-amber-500/15 border border-amber-400/35 px-2.5 py-0.5 rounded-full">
              未儲存變更
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => OBR.modal.close("com.yourname.character-sheet-extension/spell-workshop")}
          className="w-8 h-8 rounded-full bg-mirage-100 dark:bg-mirage-800 hover:bg-rose-500 hover:text-white flex items-center justify-center transition-colors outline-none"
        >
          <Cross2Icon className="size-4" />
        </button>
      </div>

      {/* 3-Column Workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-12 divide-x divide-mirage-200 dark:divide-mirage-800 overflow-hidden">
        {/* LEFT COLUMN (3 Cols): Spellbook Organizer & Backpack Scrolls */}
        <div className="col-span-3 h-full min-h-0 flex flex-col p-3 bg-mirage-100/50 dark:bg-mirage-900/40 gap-2.5 overflow-hidden">
          <div className="flex bg-mirage-200/70 dark:bg-mirage-950 p-1 rounded-full shrink-0">
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setLeftPaneMode("manage");
              }}
              className={cn(
                "flex-1 py-1.5 text-xs font-bold rounded-full transition-all outline-none flex items-center justify-center gap-1",
                leftPaneMode === "manage"
                  ? "bg-white dark:bg-mirage-800 text-[#bb99ff] shadow-sm"
                  : "text-mirage-500"
              )}
            >
              <BookmarkIcon className="size-3.5" /> 法術書
            </button>
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setLeftPaneMode("backpack");
              }}
              className={cn(
                "flex-1 py-1.5 text-xs font-bold rounded-full transition-all outline-none flex items-center justify-center gap-1",
                leftPaneMode === "backpack"
                  ? "bg-white dark:bg-mirage-800 text-[#bb99ff] shadow-sm"
                  : "text-mirage-500"
              )}
            >
              <BackpackIcon className="size-3.5" /> 背包卷軸
            </button>
          </div>

          {leftPaneMode === "manage" ? (
            <>
              <div className="flex items-center gap-1.5 shrink-0">
                <Select value={levelFilter} onValueChange={setLevelFilter}>
                  <SelectTrigger className="h-8 flex-1 rounded-full bg-white dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 text-xs font-bold px-3">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper" className="z-[9999] rounded-2xl max-h-60">
                    <SelectItem value="all" className="rounded-xl text-xs font-bold">
                      全部環階 ({unifiedSpells.length})
                    </SelectItem>
                    <SelectItem value="0" className="rounded-xl text-xs font-bold">戲法</SelectItem>
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(l => (
                      <SelectItem key={l} value={String(l)} className="rounded-xl text-xs font-bold">
                        {l} 環法術
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    const blank = createBlankSpell(levelFilter === "all" ? 0 : Number(levelFilter));
                    setForm(blank);
                    setSavedSnapshot(JSON.stringify(blank));
                    setSelectedInvItem(null);
                    setAutoDetectNotes([]);
                  }}
                  className="h-8 px-3 rounded-full bg-[#bb99ff] text-slate-950 text-xs font-black shrink-0 hover:opacity-90 outline-none flex items-center gap-1"
                >
                  <PlusIcon className="size-3.5" /> 新增
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto editor-scrollbar flex flex-col gap-1.5 pr-0.5">
                {filteredSpells.length === 0 ? (
                  <div className="text-center text-xs font-bold text-mirage-400 py-8">
                    此環階尚無記錄法術
                  </div>
                ) : (
                  filteredSpells.map(sp => {
                    const isCurrent = form.id === sp.id;
                    const delKey = `sp-${sp.id}`;
                    const isConfirming = confirmDeleteKey === delKey;
                    const prepState = sp.preparedState || "prepared";

                    return (
                      <div
                        key={sp.id}
                        onClick={() => {
                          if (isDirty && form.id !== sp.id && pendingSwitchId !== sp.id) {
                            playClickSound();
                            setPendingSwitchId(sp.id);
                            triggerToast("目前法術尚未儲存，再點一次將放棄變更並切換");
                            return;
                          }
                          playClickSound();
                          loadSpellIntoEditor(sp);
                        }}
                        className={cn(
                          "p-2.5 rounded-2xl border cursor-pointer transition-all flex flex-col gap-1.5",
                          isCurrent
                            ? "bg-[#bb99ff]/15 border-[#bb99ff]"
                            : "bg-white dark:bg-mirage-950 border-mirage-200/70 dark:border-mirage-800/70 hover:border-mirage-400"
                        )}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-black truncate">{sp.name}</span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-mirage-100 dark:bg-mirage-800 text-mirage-500 shrink-0">
                            {sp.level === 0 ? "戲法" : `${sp.level} 環`}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-1">
                          <button
                            type="button"
                            onClick={e => {
                              e.stopPropagation();
                              handleCyclePreparedState(sp);
                            }}
                            className={cn(
                              "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border transition-colors outline-none",
                              prepState === "always"
                                ? "bg-amber-500/20 text-amber-300 border-amber-400/40"
                                : prepState === "prepared"
                                ? "bg-[#bb99ff]/20 text-[#bb99ff] border-[#bb99ff]/40"
                                : "bg-mirage-100 dark:bg-mirage-900 text-mirage-400 border-transparent"
                            )}
                          >
                            <BookmarkIcon className="size-3" />
                            <span>
                              {prepState === "always"
                                ? "常駐記憶"
                                : prepState === "prepared"
                                ? "已記憶"
                                : "未記憶"}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={e => {
                              e.stopPropagation();
                              confirmOrRunDelete(delKey, () =>
                                handleDeleteSpellFromOrganizer(sp)
                              );
                            }}
                            aria-label="刪除法術"
                            className={cn(
                              "p-1 rounded-full outline-none transition-colors",
                              isConfirming
                                ? "bg-rose-600 text-white"
                                : "text-mirage-400 hover:text-rose-500"
                            )}
                          >
                            {isConfirming ? (
                              <Cross2Icon className="size-3" />
                            ) : (
                              <TrashIcon className="size-3" />
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Spellbook Import / Export Footer */}
              <div className="shrink-0 flex items-center gap-1.5 pt-2 border-t border-mirage-200 dark:border-mirage-800">
                <label className="flex-1 h-8 rounded-full bg-white dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 hover:border-[#bb99ff] flex items-center justify-center gap-1 text-[11px] font-bold cursor-pointer transition-colors">
                  <UploadIcon className="size-3.5 text-[#bb99ff]" />
                  <span>匯入</span>
                  <input type="file" accept=".json" className="hidden" onChange={handleImportJson} />
                </label>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="flex-1 h-8 rounded-full bg-white dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 hover:border-sky-400 flex items-center justify-center gap-1 text-[11px] font-bold transition-colors outline-none"
                >
                  <DownloadIcon className="size-3.5 text-sky-400" />
                  <span>匯出</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-wrap gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setInvCatFilter("all");
                  }}
                  className={cn(
                    "py-1 px-2.5 rounded-full text-[11px] font-bold border transition-all outline-none",
                    invCatFilter === "all"
                      ? "bg-[#bb99ff]/20 border-[#bb99ff] text-[#bb99ff]"
                      : "bg-white dark:bg-mirage-950 border-transparent text-mirage-500"
                  )}
                >
                  全部 ({inventory.length})
                </button>
                {activeInvCategories.map(cat => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setInvCatFilter(cat.id);
                    }}
                    className={cn(
                      "py-1 px-2.5 rounded-full text-[11px] font-bold border transition-all outline-none",
                      invCatFilter === cat.id
                        ? "bg-[#bb99ff]/20 border-[#bb99ff] text-[#bb99ff]"
                        : "bg-white dark:bg-mirage-950 border-transparent text-mirage-500"
                    )}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto editor-scrollbar flex flex-col gap-2.5 pr-0.5">
                {inventory.length === 0 ? (
                  <div className="text-center text-xs font-bold text-mirage-400 py-8">
                    背包內尚無物品
                  </div>
                ) : (
                  INVENTORY_CATEGORIES.filter(cat =>
                    invCatFilter === "all" ? true : cat.id === invCatFilter
                  ).map(cat => {
                    const catItems = inventory.filter(i => (i.category || "other") === cat.id);
                    if (catItems.length === 0) return null;
                    return (
                      <div key={cat.id} className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between px-1.5">
                          <span className="text-[11px] font-black text-[#bb99ff]">{cat.name}</span>
                          <span className="text-[10px] font-bold text-mirage-400">{catItems.length} 件</span>
                        </div>
                        {catItems.map(invItem => (
                          <button
                            key={invItem.id}
                            type="button"
                            onClick={() => handleImportFromInventory(invItem)}
                            className="p-2 rounded-2xl bg-white dark:bg-mirage-950 border border-mirage-200/70 dark:border-mirage-800/70 hover:border-[#bb99ff] text-left transition-all flex items-center gap-2 outline-none"
                          >
                            {invItem.imageUrl ? (
                              <CroppedImage
                                src={invItem.imageUrl}
                                alt={invItem.name}
                                crop={invItem.imageCrop}
                                containerClassName="w-8 h-8 rounded-xl shrink-0 bg-black/25"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-xl bg-mirage-100 dark:bg-mirage-800 flex items-center justify-center shrink-0">
                                <BackpackIcon className="size-4 text-mirage-400" />
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-black truncate">{invItem.name}</div>
                              <div className="text-[10px] font-bold text-mirage-400 truncate">
                                {invItem.description || "點擊帶入並解析法術規則"}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>

        {/* CENTER COLUMN (5 Cols): 4-Tab Rounded Spell Editor */}
        <div className="col-span-5 h-full min-h-0 flex flex-col p-3.5 gap-2.5 overflow-y-auto editor-scrollbar">
          {selectedInvItem && (
            <div className="p-2.5 rounded-2xl bg-[#bb99ff]/10 border border-[#bb99ff]/30 flex flex-col gap-1 shrink-0">
              <div className="flex items-center justify-between text-[11px] font-black text-[#bb99ff]">
                <span>背包來源對照：{selectedInvItem.name}</span>
                <button
                  type="button"
                  onClick={() => setSelectedInvItem(null)}
                  className="text-mirage-400 hover:text-white outline-none"
                >
                  <Cross2Icon className="size-3" />
                </button>
              </div>
              {autoDetectNotes.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {autoDetectNotes.map((n, i) => (
                    <span key={i} className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 text-[10px] font-bold">
                      {n}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Top Identity Capsule */}
          <div className="p-3 rounded-3xl bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 flex flex-col gap-2 shrink-0 shadow-sm">
            <div className="flex items-center gap-2">
              <div className="flex-1 flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 h-9 px-3 gap-2">
                <span className="text-[10px] font-black text-mirage-400 shrink-0">名稱</span>
                <input
                  type="text"
                  value={form.name}
                  onChange={e => setForm({ ...form, name: e.target.value })}
                  placeholder="輸入法術名稱..."
                  className="flex-1 min-w-0 bg-transparent text-xs font-black outline-none"
                />
              </div>

              <Select
                value={String(form.level || 0)}
                onValueChange={v => {
                  const nextLvl = Number(v);
                  setForm({
                    ...form,
                    level: nextLvl,
                    cantripScaling: nextLvl === 0 ? true : form.cantripScaling,
                    preparedState: form.preparedState || "prepared"
                  });
                }}
              >
                <SelectTrigger className="w-24 h-9 rounded-full bg-mirage-50 dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 text-xs font-bold px-3">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper" className="z-[9999] rounded-2xl max-h-60">
                  <SelectItem value="0" className="text-xs rounded-xl">戲法</SelectItem>
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(l => (
                    <SelectItem key={l} value={String(l)} className="text-xs rounded-xl">
                      {l} 環法術
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-3 h-8 gap-1.5">
                <span className="text-[10px] font-black text-mirage-400 shrink-0">學派</span>
                <Select
                  value={form.school || "none"}
                  onValueChange={v => setForm({ ...form, school: v })}
                >
                  <SelectTrigger className="h-7 border-none bg-transparent text-xs font-bold p-0 flex-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper" className="z-[9999] rounded-2xl">
                    {Object.entries(SPELL_SCHOOLS).map(([k, v]) => (
                      <SelectItem key={k} value={k} className="text-xs rounded-xl">{v}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-3 h-8 gap-1.5">
                <span className="text-[10px] font-black text-mirage-400 shrink-0">記憶</span>
                <Select
                  value={form.preparedState || "prepared"}
                  onValueChange={(v: any) => setForm({ ...form, preparedState: v })}
                >
                  <SelectTrigger className="h-7 border-none bg-transparent text-xs font-bold p-0 flex-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper" className="z-[9999] rounded-2xl">
                    <SelectItem value="prepared" className="text-xs rounded-xl">已記憶</SelectItem>
                    <SelectItem value="unprepared" className="text-xs rounded-xl">僅收錄法術書</SelectItem>
                    <SelectItem value="always" className="text-xs rounded-xl">常駐記憶，不佔上限</SelectItem>
                  </SelectContent>
                </Select>
                <QuestionTrigger topic="常駐記憶適用於牧師領域、聖武士誓言與結社法術，不計入每日記憶上限。" />
              </div>
            </div>
          </div>

          {/* 4-Tab Section Switcher */}
          <div className="grid grid-cols-4 gap-1 bg-mirage-200/70 dark:bg-mirage-900 p-1 rounded-full shrink-0">
            {[
              { id: "basic", label: "基本要素" },
              { id: "combat", label: "檢定升環" },
              { id: "bonuses", label: "增益狀態" },
              { id: "image", label: "圖示裁切" }
            ].map(sec => (
              <button
                key={sec.id}
                type="button"
                onClick={() => {
                  playClickSound();
                  setOpenSection(sec.id as any);
                  setConditionPickerOpen(false);
                }}
                className={cn(
                  "py-1.5 text-[11px] font-bold rounded-full transition-all outline-none",
                  openSection === sec.id
                    ? "bg-white dark:bg-mirage-800 text-[#bb99ff] shadow-sm"
                    : "text-mirage-500"
                )}
              >
                {sec.label}
              </button>
            ))}
          </div>

          {/* TAB 1: Basic Casting Components & Description */}
          {openSection === "basic" && (
            <>
              <div className="p-3 rounded-3xl bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 flex flex-col gap-2 shrink-0 shadow-sm">
                <div className="grid grid-cols-3 gap-1.5">
                  <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2.5 h-8 gap-1">
                    <span className="text-[10px] font-black text-mirage-400 shrink-0">時間</span>
                    <Select
                      value={form.castingTime || "action"}
                      onValueChange={v => setForm({ ...form, castingTime: v })}
                    >
                      <SelectTrigger className="h-7 border-none bg-transparent text-[11px] font-bold p-0 flex-1">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent position="popper" className="z-[9999] rounded-2xl">
                        {Object.entries(SPELL_CASTING_TIME_LABELS).map(([k, v]) => (
                          <SelectItem key={k} value={k} className="text-xs rounded-xl">{v}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2.5 h-8 gap-1">
                    <span className="text-[10px] font-black text-emerald-400 shrink-0">距離</span>
                    <input
                      type="text"
                      value={form.range || ""}
                      onChange={e => setForm({ ...form, range: e.target.value })}
                      placeholder="60 呎"
                      className="flex-1 min-w-0 bg-transparent text-center text-xs font-bold outline-none"
                    />
                  </div>

                  <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2.5 h-8 gap-1">
                    <span className="text-[10px] font-black text-sky-400 shrink-0">持續</span>
                    <input
                      type="text"
                      value={form.duration || ""}
                      onChange={e => setForm({ ...form, duration: e.target.value })}
                      placeholder="瞬間"
                      className="flex-1 min-w-0 bg-transparent text-center text-xs font-bold outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-3 h-8 gap-1.5">
                    <span className="text-[10px] font-black text-amber-400 shrink-0">範圍</span>
                    <Select
                      value={form.areaShape || "none"}
                      onValueChange={(v: any) => setForm({ ...form, areaShape: v })}
                    >
                      <SelectTrigger className="h-7 border-none bg-transparent text-[11px] font-bold p-0 flex-1">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent position="popper" className="z-[9999] rounded-2xl">
                        {Object.entries(AOE_SHAPES).map(([k, v]) => (
                          <SelectItem key={k} value={k} className="text-xs rounded-xl">{v}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-3 h-8 gap-1.5">
                    <span className="text-[10px] font-black text-mirage-400 shrink-0">尺寸</span>
                    <input
                      type="text"
                      disabled={(form.areaShape || "none") === "none"}
                      value={form.areaSize || ""}
                      onChange={e => setForm({ ...form, areaSize: e.target.value })}
                      placeholder="如半徑 20 呎"
                      className="flex-1 min-w-0 bg-transparent text-xs font-bold outline-none disabled:opacity-35"
                    />
                  </div>
                </div>

                {/* V / S / Concentration / Ritual Toggle Pills */}
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { key: "hasVerbal", label: "聲音" },
                    { key: "hasSomatic", label: "手勢" },
                    { key: "isConcentration", label: "專注" },
                    { key: "isRitual", label: "儀式" }
                  ].map(item => {
                    const active = Boolean((form as any)[item.key]);
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => {
                          playClickSound();
                          setForm({ ...form, [item.key]: !active });
                        }}
                        className={cn(
                          "h-8 rounded-full text-xs font-bold border transition-all outline-none",
                          active
                            ? "bg-[#bb99ff]/20 border-[#bb99ff] text-[#bb99ff]"
                            : "bg-mirage-50 dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 text-mirage-400"
                        )}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-3 h-8 gap-2">
                  <span className="text-[10px] font-black text-amber-400 shrink-0">耗材</span>
                  <input
                    type="text"
                    value={form.materials || ""}
                    onChange={e => setForm({ ...form, materials: e.target.value })}
                    placeholder="選填，如價值 300 GP 的鑽石"
                    className="flex-1 min-w-0 bg-transparent text-xs font-bold outline-none"
                  />
                </div>
              </div>

              <textarea
                value={form.description}
                onChange={e => setForm({ ...form, description: e.target.value })}
                placeholder="輸入法術規則與效果說明..."
                className="flex-1 min-h-[90px] w-full rounded-2xl bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 p-3 text-xs outline-none resize-none editor-scrollbar leading-relaxed shadow-sm"
              />
            </>
          )}

          {/* TAB 2: Combat, Save DC, Upcast Scaling, Free Casts & Embers */}
          {openSection === "combat" && (
            <div className="p-3 rounded-3xl bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 flex flex-col gap-2.5 shrink-0 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black text-mirage-400">
                  檢定與骰數模式
                  <QuestionTrigger topic="可選擇是否擲法術命中與傷害骰；若為治療法術請切換為治療色調以清楚區分。" />
                </span>
                <div className="flex bg-mirage-50 dark:bg-mirage-950 p-0.5 rounded-full border border-mirage-200 dark:border-mirage-800">
                  {[
                    { val: "none", label: "無" },
                    { val: "attack", label: "僅命中" },
                    { val: "damage", label: "僅骰數" },
                    { val: "both", label: "命中+骰數" }
                  ].map(opt => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => {
                        playClickSound();
                        setForm({
                          ...form,
                          hasHit: opt.val === "attack" || opt.val === "both",
                          hasDamage: opt.val === "damage" || opt.val === "both"
                        });
                      }}
                      className={cn(
                        "px-2.5 py-1 text-[11px] font-bold rounded-full transition-all outline-none",
                        effectMode === opt.val ? "bg-[#bb99ff] text-slate-950" : "text-mirage-500"
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {(form.hasHit || form.hasDamage) && (
                <>
                  <div className="grid grid-cols-3 gap-1.5">
                    <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2.5 h-8 gap-1">
                      <span className="text-[10px] font-black text-mirage-400 shrink-0">屬性</span>
                      <Select
                        value={form.rollStat || "default"}
                        onValueChange={(v: any) => setForm({ ...form, rollStat: v })}
                      >
                        <SelectTrigger className="h-7 border-none bg-transparent text-[11px] font-bold p-0 flex-1">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent position="popper" className="z-[9999] rounded-2xl">
                          <SelectItem value="default">預設施法</SelectItem>
                          <SelectItem value="int">智力</SelectItem>
                          <SelectItem value="wis">感知</SelectItem>
                          <SelectItem value="cha">魅力</SelectItem>
                          <SelectItem value="con">體質</SelectItem>
                          <SelectItem value="none">不加屬性</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2.5 h-8 gap-1">
                      <span className="text-[10px] font-black text-mirage-400 shrink-0">骰數</span>
                      <input
                        type="text"
                        value={form.damageDice || ""}
                        onChange={e => setForm({ ...form, damageDice: e.target.value })}
                        placeholder="如 8d6"
                        className="flex-1 min-w-0 bg-transparent text-center text-xs font-bold outline-none"
                      />
                    </div>

                    <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2.5 h-8 gap-1">
                      <span className="text-[10px] font-black text-mirage-400 shrink-0">類型</span>
                      <Select
                        disabled={Boolean(form.isHealing)}
                        value={form.damageType || "none"}
                        onValueChange={v => setForm({ ...form, damageType: v })}
                      >
                        <SelectTrigger className="h-7 border-none bg-transparent text-[11px] font-bold p-0 flex-1 disabled:opacity-35">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent position="popper" className="z-[9999] rounded-2xl max-h-52">
                          {Object.entries(DAMAGE_TYPES).map(([k, v]) => (
                            <SelectItem key={k} value={k} className="text-xs rounded-xl">{v}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, isHealing: !form.isHealing })}
                      className={cn(
                        "px-3 h-8 rounded-full text-xs font-bold border transition-all outline-none shrink-0",
                        form.isHealing
                          ? "bg-emerald-500/20 border-emerald-400 text-emerald-400"
                          : "bg-mirage-50 dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 text-mirage-400"
                      )}
                    >
                      治療法術
                    </button>

                    <button
                      type="button"
                      onClick={() => setForm({ ...form, addModToDamage: !form.addModToDamage })}
                      className={cn(
                        "flex-1 h-8 rounded-full text-xs font-bold border transition-all outline-none",
                        form.addModToDamage
                          ? "bg-[#bb99ff]/20 border-[#bb99ff] text-[#bb99ff]"
                          : "bg-mirage-50 dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 text-mirage-400"
                      )}
                    >
                      骰數+屬性 {formatModifier(effectiveStatMod)}
                    </button>

                    <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2 h-8 gap-1">
                      <Select
                        value={form.bonusTarget || "both"}
                        onValueChange={(v: any) => setForm({ ...form, bonusTarget: v })}
                      >
                        <SelectTrigger className="h-6 border-none bg-transparent text-[11px] font-bold p-0 w-10">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent position="popper" className="z-[9999] rounded-xl">
                          <SelectItem value="both">雙加</SelectItem>
                          <SelectItem value="hit">命中</SelectItem>
                          <SelectItem value="damage">傷害</SelectItem>
                        </SelectContent>
                      </Select>
                      <input
                        type="number"
                        value={form.flatBonus ?? 0}
                        onChange={e => setForm({ ...form, flatBonus: Number(e.target.value) })}
                        className="w-8 text-center text-xs font-black bg-white dark:bg-mirage-900 rounded-full h-6 outline-none"
                      />
                    </div>
                  </div>
                </>
              )}

              {/* Cantrip Auto-Scaling OR Upcast Scaling */}
              <div className="pt-2 border-t border-mirage-100 dark:border-mirage-800 flex flex-col gap-2">
                {form.level === 0 ? (
                  <label className="flex items-center justify-between cursor-pointer text-xs font-bold px-1">
                    <span className="text-mirage-500 dark:text-mirage-300">
                      戲法隨等級自動成長
                      <QuestionTrigger topic="勾選後將於角色達到 5、11、17 級時自動倍增基礎傷害骰數，免手動修改。" />
                    </span>
                    <Checkbox
                      checked={Boolean(form.cantripScaling)}
                      onCheckedChange={chk => setForm({ ...form, cantripScaling: Boolean(chk) })}
                      className="rounded-full"
                    />
                  </label>
                ) : (
                  <div className="grid grid-cols-12 gap-1.5">
                    <div className="col-span-5 flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2.5 h-8 gap-1">
                      <span className="text-[10px] font-black text-[#bb99ff] shrink-0">升環+</span>
                      <input
                        type="text"
                        value={form.upcastDice || ""}
                        onChange={e => setForm({ ...form, upcastDice: e.target.value })}
                        placeholder="如 1d6"
                        className="flex-1 min-w-0 bg-transparent text-center text-xs font-bold outline-none"
                      />
                    </div>
                    <div className="col-span-7 flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2.5 h-8 gap-1">
                      <span className="text-[10px] font-black text-mirage-400 shrink-0">備註</span>
                      <input
                        type="text"
                        value={form.upcastNote || ""}
                        onChange={e => setForm({ ...form, upcastNote: e.target.value })}
                        placeholder="每高一環多指定一個目標"
                        className="flex-1 min-w-0 bg-transparent text-xs font-bold outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Target Save DC */}
              <div className="pt-2 border-t border-mirage-100 dark:border-mirage-800 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-mirage-400">
                    目標豁免檢定
                    <QuestionTrigger topic="自動帶入角色法術豁免 DC，方便實戰直接報出豁免難度與成功半傷規則。" />
                  </span>
                  <div className="flex items-center gap-2">
                    {form.hasSaveDc && (
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, saveHalfOnSuccess: !form.saveHalfOnSuccess })}
                        className={cn(
                          "px-2 py-0.5 rounded-full text-[10px] font-black border outline-none",
                          form.saveHalfOnSuccess
                            ? "bg-[#bb99ff]/20 border-[#bb99ff] text-[#bb99ff]"
                            : "bg-mirage-100 dark:bg-mirage-800 border-transparent text-mirage-400"
                        )}
                      >
                        {form.saveHalfOnSuccess ? "成功半傷" : "成功無效"}
                      </button>
                    )}
                    <Checkbox
                      checked={Boolean(form.hasSaveDc)}
                      onCheckedChange={chk => setForm({ ...form, hasSaveDc: Boolean(chk) })}
                      className="rounded-full"
                    />
                  </div>
                </div>

                {form.hasSaveDc && (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-3 h-8 gap-1.5">
                      <span className="text-[10px] font-black text-mirage-400 shrink-0">目標豁免</span>
                      <Select
                        value={form.saveAbility || "dex"}
                        onValueChange={(v: any) => setForm({ ...form, saveAbility: v })}
                      >
                        <SelectTrigger className="h-7 border-none bg-transparent text-xs font-bold p-0 flex-1">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent position="popper" className="z-[9999] rounded-xl">
                          {Object.entries(ABILITY_NAMES).map(([k, v]) => (
                            <SelectItem key={k} value={k}>{v}豁免</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex items-center justify-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 h-8 px-3 text-xs font-black text-[#bb99ff]">
                      法術難度 DC {previewSaveDc}
                    </div>
                  </div>
                )}
              </div>

              {/* Free Cast Uses (Racial / Feat / Item) */}
              {form.level > 0 && (
                <div className="pt-2 border-t border-mirage-100 dark:border-mirage-800 grid grid-cols-2 gap-2 items-center">
                  <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-3 h-8 gap-1.5">
                    <span className="text-[10px] font-black text-amber-400 shrink-0">免費次數</span>
                    <input
                      type="number"
                      min={0}
                      max={20}
                      value={form.freeCastMax ?? 0}
                      onChange={e => {
                        const v = Math.max(0, Number(e.target.value));
                        setForm({ ...form, freeCastMax: v, freeCastCurrent: v });
                      }}
                      className="flex-1 min-w-0 bg-transparent text-center text-xs font-black outline-none"
                    />
                    <QuestionTrigger topic="適用於種族天賦或專長提供的免費施法次數，施放時可優先扣除而不消耗法術位。" />
                  </div>

                  <Select
                    disabled={!form.freeCastMax}
                    value={form.freeCastRest || "long"}
                    onValueChange={(v: any) => setForm({ ...form, freeCastRest: v })}
                  >
                    <SelectTrigger className="h-8 rounded-full bg-mirage-50 dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 text-xs font-bold px-3 disabled:opacity-35">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper" className="z-[9999] rounded-xl">
                      <SelectItem value="long">長休恢復免費次數</SelectItem>
                      <SelectItem value="short">短休恢復免費次數</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

              {canEditEmbers && (
                <div className="pt-1">
                  <EmbersSelector form={form} setForm={setForm} />
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Non-Destructive Spell Buff Bonuses & Applied Conditions */}
          {openSection === "bonuses" && (
            <div className="p-3 rounded-3xl bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 flex flex-col gap-3 shrink-0 shadow-sm">
              <div className="flex flex-col gap-2">
                <span className="text-[11px] font-black text-mirage-400">
                  法術增益加值連動
                  <QuestionTrigger topic="例如法師護甲、護盾術、加速術或祝福術。設定後於法術專注中或切換生效時，會自動以非破壞方式累加到護甲等級、速度、豁免、技能與命中上。" />
                </span>

                <div className="grid grid-cols-4 gap-1.5">
                  {(Object.keys(BONUS_CATEGORY_GROUPS) as Array<keyof typeof BONUS_CATEGORY_GROUPS>).map(
                    gKey => (
                      <button
                        key={gKey}
                        type="button"
                        onClick={() => handleAddCategorizedBonus(gKey)}
                        className="py-1.5 px-2 rounded-full bg-[#bb99ff]/15 hover:bg-[#bb99ff]/30 text-[#bb99ff] border border-[#bb99ff]/30 text-[11px] font-black outline-none transition-colors"
                      >
                        + {BONUS_CATEGORY_GROUPS[gKey].label}
                      </button>
                    )
                  )}
                </div>

                {(form.passiveBonuses || []).length === 0 ? (
                  <div className="py-4 rounded-2xl bg-mirage-50 dark:bg-mirage-950 border border-dashed border-mirage-200 dark:border-mirage-800 text-center text-xs font-bold text-mirage-400">
                    尚未設定法術增益規則
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-1.5">
                    {(form.passiveBonuses || []).map((rule, rIdx) => {
                      const gKey = getBonusGroupForTarget(rule.target);
                      const groupTargets = BONUS_CATEGORY_GROUPS[gKey].targets;
                      const delKey = `spb-${rule.id}`;
                      const isConfirming = confirmDeleteKey === delKey;
                      const supportsAdv = !["ac", "speed", "darkvision", "melee_damage", "ranged_damage", "all_damage"].includes(
                        rule.target
                      );

                      return (
                        <div
                          key={rule.id}
                          className="flex flex-col gap-1 bg-mirage-50 dark:bg-mirage-950 px-2.5 py-1.5 rounded-2xl border border-mirage-200 dark:border-mirage-800"
                        >
                          <div className="flex items-center gap-1">
                            <Select
                              value={rule.target}
                              onValueChange={(v: BonusTargetType) => {
                                const next = [...(form.passiveBonuses || [])];
                                next[rIdx] = {
                                  ...rule,
                                  target: v,
                                  value: v === "darkvision" && rule.value < 10 ? 60 : rule.value
                                };
                                setForm({ ...form, passiveBonuses: next });
                              }}
                            >
                              <SelectTrigger className="h-6 flex-1 border-none bg-transparent text-[11px] font-bold p-0">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent position="popper" className="z-[9999] rounded-2xl">
                                {groupTargets.map(tKey => (
                                  <SelectItem key={tKey} value={tKey} className="text-xs rounded-xl">
                                    {BONUS_TARGET_LABELS[tKey]}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>

                            <input
                              type="number"
                              value={rule.value}
                              onChange={e => {
                                const next = [...(form.passiveBonuses || [])];
                                next[rIdx] = { ...rule, value: Number(e.target.value) };
                                setForm({ ...form, passiveBonuses: next });
                              }}
                              className="w-10 h-6 rounded-full bg-white dark:bg-mirage-900 text-center text-[11px] font-black outline-none shrink-0"
                            />

                            {supportsAdv && (
                              <button
                                type="button"
                                onClick={() => {
                                  const next = [...(form.passiveBonuses || [])];
                                  next[rIdx] = { ...rule, grantAdvantage: !rule.grantAdvantage };
                                  setForm({ ...form, passiveBonuses: next });
                                }}
                                className={cn(
                                  "px-1.5 h-6 rounded-full text-[10px] font-black border outline-none shrink-0",
                                  rule.grantAdvantage
                                    ? "bg-emerald-500/20 border-emerald-400 text-emerald-400"
                                    : "border-transparent text-mirage-400"
                                )}
                              >
                                優
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                confirmOrRunDelete(delKey, () =>
                                  setForm({
                                    ...form,
                                    passiveBonuses: (form.passiveBonuses || []).filter(
                                      (_, i) => i !== rIdx
                                    )
                                  })
                                )
                              }
                              aria-label="刪除規則"
                              className={cn(
                                "p-0.5 rounded-full outline-none shrink-0 transition-colors",
                                isConfirming ? "bg-rose-600 text-white" : "text-mirage-400 hover:text-rose-500"
                              )}
                            >
                              {isConfirming ? <Cross2Icon className="size-3" /> : <TrashIcon className="size-3" />}
                            </button>
                          </div>

                          {rule.target === "skill" && (
                            <Select
                              value={rule.skillKey || "perception"}
                              onValueChange={sk => {
                                const next = [...(form.passiveBonuses || [])];
                                next[rIdx] = { ...rule, skillKey: sk };
                                setForm({ ...form, passiveBonuses: next });
                              }}
                            >
                              <SelectTrigger className="h-6 rounded-full bg-white dark:bg-mirage-900 border-none text-[10px] font-bold px-2">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent position="popper" className="z-[9999] rounded-xl max-h-48">
                                {Object.entries(SKILLS_INFO).map(([k, info]) => (
                                  <SelectItem key={k} value={k} className="text-xs">{info.name}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Applied Conditions */}
              <div className="pt-2.5 border-t border-mirage-100 dark:border-mirage-800 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-mirage-400">附加狀態</span>
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setConditionPickerOpen(prev => !prev);
                    }}
                    className="w-7 h-7 rounded-full bg-[#bb99ff]/20 hover:bg-[#bb99ff]/35 text-[#bb99ff] flex items-center justify-center outline-none"
                    aria-label="選擇附加狀態"
                  >
                    <PlusIcon className="size-3.5" />
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5 min-h-[26px]">
                  {(form.appliedConditions || []).length === 0 ? (
                    <span className="text-[11px] font-bold text-mirage-400">尚未設定附加狀態</span>
                  ) : (
                    (form.appliedConditions || []).map(cid => (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => toggleCondition(cid)}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-black bg-rose-500/20 text-rose-300 border border-rose-400/40 outline-none"
                      >
                        <span>{CONDITIONS_2024[cid] || cid}</span>
                        <Cross2Icon className="size-3 opacity-75" />
                      </button>
                    ))
                  )}
                </div>

                {conditionPickerOpen && (
                  <div className="p-2.5 rounded-2xl bg-mirage-50 dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 grid grid-cols-5 gap-1.5 animate-in fade-in">
                    {Object.entries(CONDITIONS_2024).map(([cid, label]) => {
                      const active = (form.appliedConditions || []).includes(cid);
                      return (
                        <button
                          key={cid}
                          type="button"
                          onClick={() => toggleCondition(cid)}
                          className={cn(
                            "py-1 px-1 rounded-full text-[11px] font-bold border transition-all outline-none text-center",
                            active
                              ? "bg-rose-500/25 border-rose-400 text-rose-200"
                              : "bg-white dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-mirage-500"
                          )}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: Image Cropper */}
          {openSection === "image" && (
            <div className="p-3 rounded-3xl bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 flex flex-col gap-2.5 shrink-0 shadow-sm">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const assets = await OBR.assets.downloadImages(false);
                      if (assets && assets.length > 0 && (assets[0] as any).image?.url) {
                        setForm(prev => ({
                          ...prev,
                          imageUrl: (assets[0] as any).image.url,
                          imageCrop: { ...DEFAULT_IMAGE_CROP }
                        }));
                      }
                    } catch (e) {}
                  }}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-full bg-mirage-50 dark:bg-mirage-950 hover:bg-mirage-100 dark:hover:bg-mirage-800 text-xs font-bold border border-mirage-200 dark:border-mirage-800 outline-none"
                >
                  <UploadIcon className="size-3.5 text-[#bb99ff]" /> 圖庫選圖
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-full bg-mirage-50 dark:bg-mirage-950 hover:bg-mirage-100 dark:hover:bg-mirage-800 text-xs font-bold border border-mirage-200 dark:border-mirage-800 outline-none"
                >
                  <ImageIcon className="size-3.5 text-amber-400" /> 本機上傳
                </button>
                {form.imageUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      setForm({ ...form, imageUrl: "", imageCrop: { ...DEFAULT_IMAGE_CROP } })
                    }
                    className="px-3 py-2 rounded-full bg-mirage-50 dark:bg-mirage-950 text-xs font-bold text-rose-500 border border-mirage-200 dark:border-mirage-800 outline-none"
                  >
                    移除
                  </button>
                )}
              </div>

              {form.imageUrl ? (
                <ImageCropper
                  src={form.imageUrl}
                  crop={form.imageCrop}
                  aspectClassName="h-44"
                  onChange={nextCrop => setForm({ ...form, imageCrop: nextCrop })}
                />
              ) : (
                <div className="h-40 rounded-2xl bg-mirage-50 dark:bg-mirage-950 border border-dashed border-mirage-300 dark:border-mirage-800 flex items-center justify-center text-xs font-bold text-mirage-400">
                  可為法術設定專屬圖示或從背包卷軸繼承圖片
                </div>
              )}
            </div>
          )}
        </div>

        {/* RIGHT COLUMN (4 Cols): Help Card + Switchable Card/Modal Preview + Fixed Footer */}
        <div className="col-span-4 h-full min-h-0 flex flex-col bg-mirage-100/50 dark:bg-black/25 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto editor-scrollbar p-4 flex flex-col gap-3">
            <div className="p-3.5 rounded-2xl bg-[#2d3143] text-gray-100 border border-white/15 shadow-md flex flex-col gap-1.5 shrink-0">
              <div className="flex items-center gap-1.5 text-xs font-black text-[#bb99ff]">
                <QuestionMarkCircledIcon className="size-4" />
                <span>規則與設定說明</span>
              </div>
              <p className="text-xs leading-relaxed text-gray-200">{activeHelpText}</p>
            </div>

            <div className="flex items-center justify-between px-1 shrink-0">
              <span className="text-[11px] font-black text-mirage-400 tracking-wider">即時預覽</span>
              <div className="flex items-center gap-1 bg-mirage-200/70 dark:bg-mirage-900 p-0.5 rounded-full">
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setPreviewMode("card");
                  }}
                  aria-label="預覽側邊欄卡片"
                  className={cn(
                    "p-1.5 rounded-full transition-all outline-none",
                    previewMode === "card"
                      ? "bg-[#bb99ff] text-slate-950 shadow-sm"
                      : "text-mirage-500 hover:text-white"
                  )}
                >
                  <CardPreviewIcon />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setPreviewMode("modal");
                  }}
                  aria-label="預覽詳情彈窗"
                  className={cn(
                    "p-1.5 rounded-full transition-all outline-none",
                    previewMode === "modal"
                      ? "bg-[#bb99ff] text-slate-950 shadow-sm"
                      : "text-mirage-500 hover:text-white"
                  )}
                >
                  <ModalPreviewIcon />
                </button>
              </div>
            </div>

            {previewMode === "card" ? (
              <div className="bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 rounded-2xl p-3.5 shadow-md flex flex-col gap-2 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[17px] truncate flex-1 min-w-0">
                    {form.name || "未命名法術"}
                  </span>
                  <span className={cn("text-[11px] px-2.5 py-0.5 rounded-full font-bold shrink-0", getSpellCastingBadge(form.castingTime))}>
                    {SPELL_CASTING_TIME_LABELS[form.castingTime || "action"] || form.castingTime}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {form.hasHit && (
                    <span className="inline-flex items-center gap-1 bg-sky-100 dark:bg-sky-500/20 text-sky-800 dark:text-sky-200 px-2.5 py-0.5 rounded-full text-xs font-black border border-sky-300 dark:border-sky-400/40">
                      <HitBadgeIcon />
                      <span>{formatModifier(hitTotal)}</span>
                    </span>
                  )}

                  {form.hasDamage && dmgPreview && (
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-black border",
                        form.isHealing
                          ? "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-400/40"
                          : "bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-200 border-rose-300 dark:border-rose-400/40"
                      )}
                    >
                      {form.isHealing ? <HealBadgeIcon /> : <DamageBadgeIcon />}
                      <span>{dmgPreview}</span>
                      {!form.isHealing && form.damageType && form.damageType !== "none" && (
                        <span className="opacity-85 font-bold">{DAMAGE_TYPES[form.damageType]}</span>
                      )}
                    </span>
                  )}

                  {form.hasSaveDc && (
                    <span className="bg-violet-100 dark:bg-violet-500/20 text-violet-800 dark:text-violet-200 px-2.5 py-0.5 rounded-full text-[11px] font-black border border-violet-300 dark:border-violet-400/40">
                      DC {previewSaveDc} {ABILITY_NAMES[(form.saveAbility || "dex") as keyof typeof ABILITY_NAMES]}
                    </span>
                  )}

                  {form.isConcentration && (
                    <span className="inline-flex items-center gap-1 bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-200 px-2 py-0.5 rounded-full text-[10px] font-black border border-amber-300 dark:border-amber-400/40">
                      <ConcentrationIcon />
                      <span>專注</span>
                    </span>
                  )}
                </div>

                {(form.imageUrl || form.description) && (
                  <div className="flex items-start gap-2.5">
                    {form.imageUrl && (
                      <CroppedImage
                        src={form.imageUrl}
                        alt={form.name}
                        crop={form.imageCrop}
                        containerClassName="w-11 h-11 rounded-xl shrink-0 border border-mirage-200 dark:border-white/15 bg-black/25"
                      />
                    )}
                    {form.description && (
                      <p className="flex-1 min-w-0 text-xs text-mirage-600 dark:text-mirage-300 leading-relaxed whitespace-pre-wrap break-words">
                        {form.description}
                      </p>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <SpellDetailContent
                spell={form}
                charLevel={token.level || 1}
                profBonus={profBonus}
                tokenAbilities={token.abilities}
                defaultSpellStat={token.spellcastingAbility}
                isPreview={true}
              />
            )}
          </div>

          <div className="shrink-0 p-4 pt-3 border-t border-mirage-200 dark:border-mirage-800 bg-mirage-100/80 dark:bg-mirage-950/90 flex flex-col gap-2">
            <Button
              style={{ backgroundColor: "#bb99ff", color: "#0f172a" }}
              className="w-full rounded-full font-black text-xs h-9 shadow-md hover:opacity-90 border-none"
              disabled={!form.name.trim()}
              onClick={() => handleSaveWorkshop(false)}
            >
              <CheckIcon className="mr-1.5 size-4" /> 儲存並完成
            </Button>

            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1 rounded-full font-bold text-xs h-8 border-mirage-300 dark:border-mirage-700"
                disabled={!form.name.trim()}
                onClick={() => handleSaveWorkshop(true)}
              >
                儲存並繼續新增
              </Button>
              <Button
                variant="ghost"
                className="rounded-full font-bold text-xs h-8 px-4 text-mirage-500"
                onClick={() =>
                  OBR.modal.close("com.yourname.character-sheet-extension/spell-workshop")
                }
              >
                取消
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}