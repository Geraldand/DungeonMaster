// File: src/characterSheet/tabs/StatsTab.tsx
import React, { useState } from "react";
import { createPortal } from "react-dom";
import { getMergedArray, readChunkedMetadataValue } from "@/metadataHelpers/metadataHelpers";
import { getPluginId, PLUGIN_METADATA_ID } from "@/getPluginId";
import { useTokenState, useTokenDispatch } from "../TokenContext";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { UploadIcon, Cross2Icon, CheckIcon, QuestionMarkCircledIcon } from "@radix-ui/react-icons";
import { cn } from "@/lib/utils";
import { rollDice } from "../diceLink";
import {
  playClickSound,
  handleNumberWheel,
  computeEffectiveStats,
  resolveRollAdvantage,
  extractLinkedStatuses,
  analyzeConditionImpacts,
  FloatingHoverCard,
  SpeedBootIcon,
  EyeVisionIcon,
  ResistShieldIcon,
  VulnerableCrackIcon,
  ImmunityStarIcon,
  ConditionBanIcon,
  LanguageBubbleIcon,
  SettingsSliderIcon,
  getUnifiedSpells,
  ExhaustionFlameIcon,
  DiceD20Icon
} from "../SheetComponents";
import {
  ABILITY_NAMES,
  ABILITIES_INFO,
  SKILL_GROUPS,
  SKILLS_INFO,
  DAMAGE_TYPES,
  CONDITIONS_2024,
  CREATURE_SIZE_LABELS,
  SPECIES_PRESETS,
  WEAPON_PROF_OPTIONS,
  ARMOR_PROF_OPTIONS,
  TOOL_PROF_OPTIONS,
  evaluateEquippedArmorStatus
} from "@/constants/dndSettings";
import { CharacterTraitsConfig, CreatureSize } from "@/metadataHelpers/TokenType";
import {
  ABILITIES_METADATA_ID,
  SAVES_METADATA_ID,
  SKILLS_METADATA_ID,
  ACTIONS_METADATA_ID,
  SPELLS_METADATA_ID,
  HEALTH_METADATA_ID,
  MAX_HEALTH_METADATA_ID,
  TEMP_HEALTH_METADATA_ID,
  ARMOR_CLASS_METADATA_ID,
  LEVEL_METADATA_ID,
  SPELLCASTING_ABILITY_METADATA_ID,
  SPELL_SLOTS_METADATA_ID,
} from "@/metadataHelpers/itemMetadataIds";
import {
  getAbilityModifier,
  getProficiencyBonus,
  getSaveBonus,
  formatModifier,
} from "@/dndCalculations";

const SKILL_ABILITY_FILTERS = [
  { id: "all", label: "全部", activeClass: "bg-[#bb99ff] text-slate-950 border-[#bb99ff]" },
  { id: "str", label: "力", activeClass: "bg-red-500/25 text-red-300 border-red-400" },
  { id: "dex", label: "敏", activeClass: "bg-emerald-500/25 text-emerald-300 border-emerald-400" },
  { id: "int", label: "智", activeClass: "bg-blue-500/25 text-blue-300 border-blue-400" },
  { id: "wis", label: "感", activeClass: "bg-amber-500/25 text-amber-300 border-amber-400" },
  { id: "cha", label: "魅", activeClass: "bg-purple-500/25 text-purple-300 border-purple-400" }
];

const QUICK_LANGUAGES = ["通用語", "精靈語", "矮人語", "龍語", "巨人語", "地精語", "煉獄語", "深淵語", "天界語", "木族語", "地底通用語"];

const SIZE_ORDER: CreatureSize[] = ["tiny", "small", "medium", "large", "huge", "gargantuan"];
const SIZE_CARRY_MULT: Record<CreatureSize, number> = {
  tiny: 0.5,
  small: 1,
  medium: 1,
  large: 2,
  huge: 4,
  gargantuan: 8
};

export default function StatsTab() {
  const { token, name, role, sheetPermission, isReadOnly, syncGroupId } = useTokenState();
  const { updateTokenData, updateMultipleTokenData, syncToGroup } = useTokenDispatch() as any;

  const [skillAbilityFilter, setSkillAbilityFilter] = useState<string>("all");
  const [traitsModalOpen, setTraitsModalOpen] = useState(false);
  const [traitsDraft, setTraitsDraft] = useState<CharacterTraitsConfig>({});
  const [traitsTab, setTraitsTab] = useState<"identity" | "speed_sense" | "defense" | "prof_lang">("identity");

  const rawMetadata = (token.item.metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};
  const traits: CharacterTraitsConfig = rawMetadata.characterTraits || {};
  const revealedInfo: string[] = Array.isArray(rawMetadata.revealedInfo)
    ? rawMetadata.revealedInfo
    : [];
  const isGmReadonlyMode = role === "GM" && sheetPermission === "readonly";

  // Read live battlefield statuses from the linked initiative/status tracker extension
  const linkedStatuses = extractLinkedStatuses(token.item);
  const conditionImpacts = analyzeConditionImpacts(linkedStatuses);
  const activeConditions = conditionImpacts.conditionIds;

  const isTraitRevealed = (
    key: "speed" | "senses" | "defense" | "conditionImmunities" | "languages"
  ) => {
    if (key === "defense") {
      return (
        revealedInfo.includes("defense") ||
        revealedInfo.includes("resistances") ||
        revealedInfo.includes("immunities") ||
        revealedInfo.includes("vulnerabilities")
      );
    }
    return revealedInfo.includes(key);
  };

  const handleToggleTraitReveal = async (
    key: "speed" | "senses" | "defense" | "conditionImmunities" | "languages"
  ) => {
    if (!isGmReadonlyMode) return;
    playClickSound();
    const currentlyRevealed = isTraitRevealed(key);
    let nextRevealed: string[];

    if (key === "defense") {
      const cleaned = revealedInfo.filter(
        (x) => !["defense", "resistances", "immunities", "vulnerabilities"].includes(x)
      );
      nextRevealed = currentlyRevealed ? cleaned : [...cleaned, "defense"];
    } else {
      nextRevealed = currentlyRevealed
        ? revealedInfo.filter((x) => x !== key)
        : [...revealedInfo, key];
    }

    await updateTokenData("revealedInfo", nextRevealed);
    if (syncGroupId && syncToGroup) {
      await syncToGroup((item: any) => {
        const m = { ...((item.metadata[PLUGIN_METADATA_ID] as any) || {}) };
        m.revealedInfo = nextRevealed;
        item.metadata[PLUGIN_METADATA_ID] = m;
      });
    }
  };

  const exhaustion = Math.max(0, Math.min(6, Number(rawMetadata.exhaustion) || 0));
  const effectiveStats = computeEffectiveStats(
    token.abilities,
    token.armorClass,
    token.actions || [],
    token.spells || [],
    exhaustion,
    activeConditions
  );
  const { effectiveAbilities, overriddenAbilities, passiveTotals, activeForm } = effectiveStats;

  const armorStatus = evaluateEquippedArmorStatus(
    token.inventory || [],
    traits,
    effectiveAbilities.str
  );
  const hasArmorUnproficient = armorStatus.unproficientItems.length > 0;
  const hasZeroSpeedCondition = conditionImpacts.zeroSpeedReasons.length > 0;
  const isAutoFailStrDex = conditionImpacts.autoFailStrDexReasons.length > 0;
  const hasAbilityCheckCondDisadv =
    activeConditions.includes("poisoned") || activeConditions.includes("frightened");

  const baseWalkSpeed = Number(traits.walkSpeed) || 0;
  const totalSpeedDelta = passiveTotals.speedBonus - armorStatus.speedPenalty;
  const rawWalkSpeed =
    baseWalkSpeed > 0
      ? Math.max(0, baseWalkSpeed + totalSpeedDelta)
      : totalSpeedDelta > 0
      ? Math.max(0, 30 + totalSpeedDelta)
      : 0;
  const effectiveWalkSpeed = hasZeroSpeedCondition ? 0 : rawWalkSpeed;

  // Jump distances and carrying/push-drag limits derived from Strength and size
  const effectiveStr = effectiveAbilities.str;
  const strMod = getAbilityModifier(effectiveStr);
  const baseSizeIdx = Math.max(0, SIZE_ORDER.indexOf(traits.size || "medium"));
  const effectiveSizeKey =
    SIZE_ORDER[Math.min(SIZE_ORDER.length - 1, baseSizeIdx + (traits.powerfulBuild ? 1 : 0))];
  const carryMult = SIZE_CARRY_MULT[effectiveSizeKey] || 1;
  const carryLimitLb = Math.round(effectiveStr * 15 * carryMult);
  const pushDragLimitLb = Math.round(effectiveStr * 30 * carryMult);
  const runningLongJump = Math.max(0, effectiveStr);
  const standingLongJump = Math.max(0, Math.floor(effectiveStr / 2));
  const runningHighJump = Math.max(0, 3 + strMod);

  const speedEntries: { label: string; detail: string; highlight?: boolean }[] = [];
  if (baseWalkSpeed > 0 || totalSpeedDelta !== 0 || hasZeroSpeedCondition) {
    speedEntries.push({
      label: "步行速度",
      detail: hasZeroSpeedCondition && rawWalkSpeed > 0 ? `0 呎（原 ${rawWalkSpeed} 呎）` : `${effectiveWalkSpeed} 呎`,
      highlight: totalSpeedDelta !== 0 || hasZeroSpeedCondition
    });
  }
  if (hasZeroSpeedCondition) {
    speedEntries.push({
      label: `無法移動：${conditionImpacts.zeroSpeedReasons.join("、")}`,
      detail: "速度歸零",
      highlight: true
    });
  }
  if (conditionImpacts.isProne) {
    speedEntries.push({
      label: "倒地狀態",
      detail: "起身耗半速",
      highlight: true
    });
  }
  passiveTotals.speedSources.forEach(s => {
    speedEntries.push({ label: s.label, detail: s.detail, highlight: true });
  });
  if (armorStatus.speedPenalty > 0) {
    speedEntries.push({
      label: `重甲力量不足：${armorStatus.underStrItems.join("、")}`,
      detail: `-${armorStatus.speedPenalty} 呎`,
      highlight: true
    });
  }
  if (traits.flySpeed) speedEntries.push({ label: "飛行速度", detail: `${traits.flySpeed} 呎` });
  if (traits.swimSpeed) speedEntries.push({ label: "游泳速度", detail: `${traits.swimSpeed} 呎` });
  if (traits.climbSpeed) speedEntries.push({ label: "攀爬速度", detail: `${traits.climbSpeed} 呎` });
  if (traits.burrowSpeed) speedEntries.push({ label: "掘穴速度", detail: `${traits.burrowSpeed} 呎` });
  if (activeForm?.speedNote) {
    speedEntries.push({ label: "型態移動", detail: activeForm.speedNote, highlight: true });
  }

  const mergedDarkvision = Math.max(traits.darkvision || 0, passiveTotals.darkvision || 0);
  const mergedBlindsight = Math.max(traits.blindsight || 0, passiveTotals.blindsight || 0);
  const mergedTremorsense = Math.max(traits.tremorsense || 0, passiveTotals.tremorsense || 0);
  const mergedTruesight = Math.max(traits.truesight || 0, passiveTotals.truesight || 0);

  const senseEntries: string[] = [];
  if (mergedBlindsight) senseEntries.push(`盲視 ${mergedBlindsight} 呎`);
  if (mergedDarkvision) senseEntries.push(`黑暗視覺 ${mergedDarkvision} 呎`);
  if (mergedTremorsense) senseEntries.push(`震顫感知 ${mergedTremorsense} 呎`);
  if (mergedTruesight) senseEntries.push(`真實視覺 ${mergedTruesight} 呎`);

  const mergedImmunities = Array.from(
    new Set([...(traits.damageImmunities || []), ...passiveTotals.activeImmunities])
  );
  const mergedResistances = Array.from(
    new Set([...(traits.damageResistances || []), ...passiveTotals.activeResistances])
  );
  const mergedVulnerabilities = Array.from(
    new Set([...(traits.damageVulnerabilities || []), ...passiveTotals.activeVulnerabilities])
  );
  const defenseCount =
    mergedImmunities.length + mergedResistances.length + mergedVulnerabilities.length;

  const condImmunities = Array.from(
    new Set([...(traits.conditionImmunities || []), ...passiveTotals.activeConditionImmunities])
  );
  const languageList = (traits.languages || "")
    .split(/[、,，\s]+/)
    .map(s => s.trim())
    .filter(Boolean);

  const weaponProfSummary = [
    ...(traits.weaponProficiencies || []).map(
      id => WEAPON_PROF_OPTIONS.find(o => o.id === id)?.label || id
    ),
    ...(traits.customWeaponProficiencies || "")
      .split(/[、,，\n]+/)
      .map(s => s.trim())
      .filter(Boolean)
  ];
  const armorProfSummary = (traits.armorProficiencies || []).map(
    id => ARMOR_PROF_OPTIONS.find(o => o.id === id)?.label || id
  );
  const toolProfList = (traits.toolProficiencies || [])
    .map(id => TOOL_PROF_OPTIONS.find(o => o.id === id))
    .filter((x): x is NonNullable<typeof x> => Boolean(x));
  const legacyProfText = (traits.proficiencies || "").trim();

  const classTag = (traits.className || "").trim();
  const subclassTag = (traits.subclassName || "").trim();
  const speciesTag = (traits.species || "").trim();
  const sizeTag = traits.size ? CREATURE_SIZE_LABELS[traits.size] : "";
  const hasIdentityInfo = Boolean(classTag || subclassTag || speciesTag || (traits.size && traits.size !== "medium"));

  const openTraitsEditor = () => {
    playClickSound();
    setTraitsDraft({
      species: traits.species || "",
      className: traits.className || "",
      subclassName: traits.subclassName || "",
      jackOfAllTrades: Boolean(traits.jackOfAllTrades),
      size: traits.size || "medium",
      powerfulBuild: Boolean(traits.powerfulBuild),
      walkSpeed: traits.walkSpeed ?? 30,
      flySpeed: traits.flySpeed ?? 0,
      swimSpeed: traits.swimSpeed ?? 0,
      climbSpeed: traits.climbSpeed ?? 0,
      burrowSpeed: traits.burrowSpeed ?? 0,
      darkvision: traits.darkvision ?? 0,
      blindsight: traits.blindsight ?? 0,
      tremorsense: traits.tremorsense ?? 0,
      truesight: traits.truesight ?? 0,
      damageImmunities: [...(traits.damageImmunities || [])],
      damageResistances: [...(traits.damageResistances || [])],
      damageVulnerabilities: [...(traits.damageVulnerabilities || [])],
      conditionImmunities: [...(traits.conditionImmunities || [])],
      languages: traits.languages || "通用語",
      proficiencies: traits.proficiencies || "",
      proficienciesConfigured: Boolean(traits.proficienciesConfigured),
      weaponProficiencies: [...(traits.weaponProficiencies || [])],
      customWeaponProficiencies: traits.customWeaponProficiencies || "",
      armorProficiencies: [...(traits.armorProficiencies || [])],
      toolProficiencies: [...(traits.toolProficiencies || [])]
    });
    setTraitsModalOpen(true);
  };

  const applySpeciesPreset = (presetId: string) => {
    const preset = SPECIES_PRESETS.find(p => p.id === presetId);
    if (!preset) return;
    playClickSound();
    const mergedRes = Array.from(
      new Set([...(traitsDraft.damageResistances || []), ...(preset.resistances || [])])
    );
    setTraitsDraft(prev => ({
      ...prev,
      species: preset.name,
      size: preset.size,
      walkSpeed: preset.walkSpeed,
      darkvision: preset.darkvision,
      powerfulBuild: Boolean(preset.powerfulBuild),
      languages: preset.languages,
      damageResistances: mergedRes
    }));
  };

  const toggleDraftArray = (
    field: "weaponProficiencies" | "armorProficiencies" | "toolProficiencies",
    id: string
  ) => {
    playClickSound();
    const cur = traitsDraft[field] || [];
    const next = cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id];
    setTraitsDraft({ ...traitsDraft, [field]: next, proficienciesConfigured: true });
  };

  const cycleTraitDamageAffinity = (dmgKey: string) => {
    playClickSound();
    const res = traitsDraft.damageResistances || [];
    const imm = traitsDraft.damageImmunities || [];
    const vul = traitsDraft.damageVulnerabilities || [];

    if (res.includes(dmgKey)) {
      setTraitsDraft({
        ...traitsDraft,
        damageResistances: res.filter(k => k !== dmgKey),
        damageImmunities: [...imm, dmgKey]
      });
    } else if (imm.includes(dmgKey)) {
      setTraitsDraft({
        ...traitsDraft,
        damageImmunities: imm.filter(k => k !== dmgKey),
        damageVulnerabilities: [...vul, dmgKey]
      });
    } else if (vul.includes(dmgKey)) {
      setTraitsDraft({
        ...traitsDraft,
        damageVulnerabilities: vul.filter(k => k !== dmgKey)
      });
    } else {
      setTraitsDraft({
        ...traitsDraft,
        damageResistances: [...res, dmgKey]
      });
    }
  };

  const toggleTraitConditionImmunity = (cid: string) => {
    playClickSound();
    const cur = traitsDraft.conditionImmunities || [];
    const next = cur.includes(cid) ? cur.filter(c => c !== cid) : [...cur, cid];
    setTraitsDraft({ ...traitsDraft, conditionImmunities: next });
  };

  const toggleQuickLanguage = (lang: string) => {
    playClickSound();
    const cur = (traitsDraft.languages || "")
      .split(/[、,，]+/)
      .map(s => s.trim())
      .filter(Boolean);
    const next = cur.includes(lang) ? cur.filter(l => l !== lang) : [...cur, lang];
    setTraitsDraft({ ...traitsDraft, languages: next.join("、") });
  };

  const handleSaveTraits = () => {
    playClickSound();
    const hasAnyProf =
      (traitsDraft.weaponProficiencies || []).length > 0 ||
      (traitsDraft.armorProficiencies || []).length > 0 ||
      (traitsDraft.toolProficiencies || []).length > 0 ||
      Boolean((traitsDraft.customWeaponProficiencies || "").trim());

    updateTokenData("characterTraits", {
      ...traitsDraft,
      proficienciesConfigured: traitsDraft.proficienciesConfigured || hasAnyProf
    });
    setTraitsModalOpen(false);
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async event => {
      try {
        const json = JSON.parse(event.target?.result as string);
        const updates: Record<string, any> = {};

        if (json.abilities) updates[ABILITIES_METADATA_ID] = json.abilities;
        if (json.saves) updates[SAVES_METADATA_ID] = json.saves;
        if (json.skills) updates[SKILLS_METADATA_ID] = json.skills;
        if (json.actions) updates[ACTIONS_METADATA_ID] = json.actions;
        if (json.spells) {
          updates[SPELLS_METADATA_ID] = json.spells;
          updates["spellbook"] = [];
        }
        if (json.health !== undefined) updates[HEALTH_METADATA_ID] = Number(json.health);
        if (json.maxHealth !== undefined) updates[MAX_HEALTH_METADATA_ID] = Number(json.maxHealth);
        if (json.tempHealth !== undefined) updates[TEMP_HEALTH_METADATA_ID] = Number(json.tempHealth);
        if (json.armorClass !== undefined) updates[ARMOR_CLASS_METADATA_ID] = Number(json.armorClass);
        if (json.level !== undefined) updates[LEVEL_METADATA_ID] = Number(json.level);
        if (json.spellcastingAbility) updates[SPELLCASTING_ABILITY_METADATA_ID] = json.spellcastingAbility;
        if (json.spellSlots) updates[SPELL_SLOTS_METADATA_ID] = json.spellSlots;
        if (json.characterTraits) updates["characterTraits"] = json.characterTraits;

        if (json.spellThemeOverride) updates["spellThemeOverride"] = json.spellThemeOverride;
        if (json.spellFrameStyle) updates["spellFrameStyle"] = json.spellFrameStyle;
        if (json.spellPrepLimit) updates["spellPrepLimit"] = json.spellPrepLimit;
        if (json.spellLoadouts) updates["spellLoadouts"] = json.spellLoadouts;
        if (json.pactMagic) updates["pactMagic"] = json.pactMagic;
        if (json.inventory) updates["inventory"] = json.inventory;
        if (json.currency) updates["currency"] = json.currency;
        if (Array.isArray(json.extradimensionalCategories)) {
          updates["extradimensionalCategories"] = json.extradimensionalCategories;
        }
        if (json.trackers) updates["trackers"] = json.trackers;
        if (json.journalCards) updates["journalCards"] = json.journalCards;

        if (json.xp !== undefined) updates["xp"] = Number(json.xp);
        if (json.exhaustion !== undefined) updates["exhaustion"] = Number(json.exhaustion);
        if (json.deathSaves !== undefined) updates["deathSaves"] = json.deathSaves;
        if (json.hitDiceType !== undefined) updates["hitDiceType"] = json.hitDiceType;
        if (json.currentHitDice !== undefined) updates["currentHitDice"] = Number(json.currentHitDice);
        if (json.heroicInspiration !== undefined) updates["heroicInspiration"] = Boolean(json.heroicInspiration);
        if (json.roleplayAnchors) updates["roleplayAnchors"] = json.roleplayAnchors;
        if (Array.isArray(json.portraitGallery)) updates["portraitGallery"] = json.portraitGallery;
        if (typeof json.portraitLore === "string") updates["portraitLore"] = json.portraitLore;
        if (Array.isArray(json.revealedInfo)) updates["revealedInfo"] = json.revealedInfo;
        if (Array.isArray(json.hiddenTags)) updates["hiddenTags"] = json.hiddenTags;
        if (json.sheetCategory) updates["sheetCategory"] = json.sheetCategory;
        if (json.sheetPermission) updates["sheetPermission"] = json.sheetPermission;
        if (json.inventoryTheme) updates["inventoryTheme"] = json.inventoryTheme;
        if (json.tempHpSource) updates["tempHpSource"] = json.tempHpSource;

        if (json.actionOrder) updates["actionOrder"] = json.actionOrder;
        if (json.tagOrder) updates["tagOrder"] = json.tagOrder;
        if (json.deletedDefaults) updates["deletedDefaults"] = json.deletedDefaults;

        await updateMultipleTokenData(updates);
        alert("角色所有資料已完整匯入成功！");
      } catch {
        alert("匯入失敗，請確認 JSON 檔案格式是否正確。");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleExport = () => {
    playClickSound();

    const trackers = getMergedArray<any>(token.item, getPluginId("trackers"), "trackers");
    const journalCards = getMergedArray<any>(token.item, getPluginId("journalCards"), "journalCards");
    const rawPortraitGallery =
      readChunkedMetadataValue<unknown>(token.item.metadata, getPluginId("portraitGallery")) ??
      rawMetadata.portraitGallery;
    const portraitGallery = Array.isArray(rawPortraitGallery) ? rawPortraitGallery : [];
    const rawPortraitLore =
      readChunkedMetadataValue<unknown>(token.item.metadata, getPluginId("portraitLore")) ??
      rawMetadata.portraitLore;
    const portraitLore = typeof rawPortraitLore === "string" ? rawPortraitLore : "";

    const dataToExport = {
      abilities: token.abilities,
      saves: token.saves,
      skills: token.skills,
      actions: (token.actions || []).map(act =>
        act.isFormActive ? { ...act, isFormActive: false, activeFormId: "" } : act
      ),
      spells: getUnifiedSpells(token.spells || [], rawMetadata.spellbook || []),
      health: token.health,
      maxHealth: token.maxHealth,
      tempHealth: token.tempHealth,
      armorClass: token.armorClass,
      level: token.level,
      spellcastingAbility: token.spellcastingAbility,
      spellSlots: token.spellSlots,
      characterTraits: traits,

      spellThemeOverride: token.spellThemeOverride,
      spellFrameStyle: rawMetadata.spellFrameStyle || "modern",
      spellPrepLimit: rawMetadata.spellPrepLimit,
      spellLoadouts: rawMetadata.spellLoadouts,
      pactMagic: rawMetadata.pactMagic,
      inventory: token.inventory,
      currency: token.currency,
      extradimensionalCategories: rawMetadata.extradimensionalCategories || [],
      trackers: trackers,
      journalCards: journalCards,

      xp: rawMetadata.xp || 0,
      exhaustion: rawMetadata.exhaustion || 0,
      deathSaves: rawMetadata.deathSaves || { successes: 0, failures: 0 },
      hitDiceType: rawMetadata.hitDiceType || "d8",
      currentHitDice: rawMetadata.currentHitDice !== undefined ? rawMetadata.currentHitDice : token.level,
      heroicInspiration: rawMetadata.heroicInspiration || false,
      roleplayAnchors: rawMetadata.roleplayAnchors,
      portraitGallery: portraitGallery,
      portraitLore: portraitLore,
      revealedInfo: rawMetadata.revealedInfo || [],
      hiddenTags: rawMetadata.hiddenTags || [],
      sheetCategory: rawMetadata.sheetCategory,
      sheetPermission: rawMetadata.sheetPermission,
      inventoryTheme: rawMetadata.inventoryTheme,
      tempHpSource: rawMetadata.tempHpSource,

      actionOrder: token.actionOrder,
      tagOrder: token.tagOrder,
      deletedDefaults: token.deletedDefaults
    };

    const blob = new Blob([JSON.stringify(dataToExport, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(token.item as any).text?.plainText || token.item.name || "Character"}_Sheet.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const displayedSkillGroups =
    skillAbilityFilter === "all"
      ? SKILL_GROUPS
      : SKILL_GROUPS.filter(g => g.ability === skillAbilityFilter);

  const pb = getProficiencyBonus(token.level);
  const halfPb = traits.jackOfAllTrades ? Math.floor(pb / 2) : 0;

  return (
    <div className="m-0 flex flex-col gap-3.5">
      {exhaustion > 0 && (
        <div className="flex items-center justify-between px-3 py-1.5 rounded-full bg-rose-500/15 border border-rose-400/45 text-rose-300 text-xs font-black">
          <span className="inline-flex items-center gap-1.5">
            <ExhaustionFlameIcon className="size-3.5" />
            <span>力竭 Lv {exhaustion}</span>
          </span>
          <span className="font-mono text-[11px]">
            {exhaustion >= 6 ? "死亡" : `d20 -${exhaustion * 2}・速度 -${exhaustion * 5}呎`}
          </span>
        </div>
      )}

      {(hasArmorUnproficient || armorStatus.underStrItems.length > 0) && (
        <div className="flex flex-col gap-1 px-3 py-2 rounded-2xl bg-amber-500/15 border border-amber-400/40 text-amber-600 dark:text-amber-300 text-[11px] font-bold">
          {hasArmorUnproficient && (
            <div>
              未熟練護甲提醒：{armorStatus.unproficientItems.join("、")}（力敏檢定劣勢且無法施法）
            </div>
          )}
          {armorStatus.underStrItems.length > 0 && (
            <div>
              力量不足：{armorStatus.underStrItems.join("、")}（速度已扣 10 呎）
            </div>
          )}
        </div>
      )}

      {/* Clean Identity Strip: Class, Subclass, Species, Size */}
      {hasIdentityInfo && (
        <div className="flex items-center flex-wrap gap-1.5 px-1">
          {classTag && (
            <span className="px-2.5 py-0.5 rounded-full bg-[#bb99ff]/15 text-[#7c3aed] dark:text-[#d8b4fe] border border-[#bb99ff]/35 text-[11px] font-black">
              {classTag}
              {subclassTag ? `・${subclassTag}` : ""}
            </span>
          )}
          {!classTag && subclassTag && (
            <span className="px-2.5 py-0.5 rounded-full bg-[#bb99ff]/15 text-[#7c3aed] dark:text-[#d8b4fe] border border-[#bb99ff]/35 text-[11px] font-black">
              {subclassTag}
            </span>
          )}
          {speciesTag && (
            <span className="px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-300 border border-sky-400/30 text-[11px] font-bold">
              {speciesTag}
            </span>
          )}
          {sizeTag && (
            <span className="px-2 py-0.5 rounded-full bg-mirage-200/70 dark:bg-mirage-800 text-mirage-600 dark:text-mirage-300 text-[10.5px] font-bold">
              {sizeTag}
            </span>
          )}
        </div>
      )}

      {/* Six Core Abilities */}
      <div className="grid grid-cols-6 gap-2">
        {(Object.keys(ABILITY_NAMES) as Array<keyof typeof ABILITY_NAMES>).map(ab => {
          const isOverridden = overriddenAbilities[ab];
          const abilityInfo = ABILITIES_INFO[ab];
          const rawAbilityMod = getAbilityModifier(effectiveAbilities[ab]);
          const activeMod = rawAbilityMod + halfPb - passiveTotals.exhaustionD20Penalty;
          const isStrOrDex = ab === "str" || ab === "dex";
          const armorDisadv = hasArmorUnproficient && isStrOrDex;
          const saveAutoFails = isStrOrDex && isAutoFailStrDex;

          const abilityCheckRollMode = resolveRollAdvantage(
            false,
            armorDisadv || hasAbilityCheckCondDisadv
          );

          const saveExtra = passiveTotals.all_saves + passiveTotals.saves[ab];
          const saveAdv =
            passiveTotals.advantageTargets.all_saves || passiveTotals.advantageTargets.saves[ab];
          const saveDisadv =
            passiveTotals.disadvantageTargets.all_saves ||
            passiveTotals.disadvantageTargets.saves[ab] ||
            armorDisadv;
          const saveRollMode = resolveRollAdvantage(saveAdv, saveDisadv);
          const totalSave =
            getSaveBonus(ab, effectiveAbilities, token.saves, token.level) + saveExtra;
          const saveExtraSources = [
            ...(passiveTotals.allSaveSources || []),
            ...(passiveTotals.saveSources?.[ab] || [])
          ];

          return (
            <div
              key={ab}
              className={cn(
                "flex flex-col items-center rounded-2xl p-2 shadow-sm border transition-colors",
                saveAutoFails
                  ? "bg-rose-500/10 border-rose-400/50"
                  : isOverridden
                  ? "bg-[#bb99ff]/10 border-[#bb99ff]/40"
                  : "bg-mirage-100/50 dark:bg-mirage-900/40 border-transparent"
              )}
            >
              <FloatingHoverCard
                cardWidth={245}
                content={
                  <div className="flex flex-col gap-1.5">
                    <div className="font-black text-[#bb99ff] flex items-center justify-between border-b border-white/10 pb-1">
                      <span>{ABILITY_NAMES[ab]}檢定</span>
                      <span className="font-mono">{formatModifier(activeMod)}</span>
                    </div>
                    <div className="text-[11px] font-bold text-amber-300">
                      衡量：{abilityInfo.measures}
                    </div>
                    <p className="text-gray-200 text-xs leading-relaxed">
                      {abilityInfo.checkDesc}
                    </p>
                    <div className="border-t border-white/10 pt-1.5 flex flex-col gap-0.5 text-[11px] font-bold">
                      <div className="flex items-center justify-between">
                        <span className="text-gray-300">
                          {isOverridden
                            ? `型態 ${effectiveAbilities[ab]}・原 ${token.abilities[ab]}`
                            : `屬性值 ${token.abilities[ab]}`}
                        </span>
                        <span className="font-mono text-white">{formatModifier(rawAbilityMod)}</span>
                      </div>
                      {halfPb > 0 && (
                        <div className="flex items-center justify-between">
                          <span className="text-sky-300">萬事通半熟練</span>
                          <span className="font-mono text-sky-300">{formatModifier(halfPb)}</span>
                        </div>
                      )}
                      {passiveTotals.exhaustionD20Penalty > 0 && (
                        <div className="flex items-center justify-between">
                          <span className="text-rose-300">力竭 Lv {exhaustion}</span>
                          <span className="font-mono text-rose-300">-{passiveTotals.exhaustionD20Penalty}</span>
                        </div>
                      )}
                      {abilityCheckRollMode === "DISADVANTAGE" && (
                        <div className="text-rose-300">
                          {armorDisadv ? "未熟練護甲導致檢定劣勢" : "受異常狀態影響檢定劣勢"}
                        </div>
                      )}
                    </div>
                    {ab === "str" && (
                      <div className="border-t border-white/10 pt-1.5 flex flex-col gap-0.5 text-[11px] font-bold">
                        <div className="text-[10px] font-black text-sky-300">跳躍與負重基準</div>
                        <div className="flex justify-between text-gray-200">
                          <span>跳遠</span>
                          <span className="font-mono">助跑 {runningLongJump} 呎 / 原地 {standingLongJump} 呎</span>
                        </div>
                        <div className="flex justify-between text-gray-200">
                          <span>助跑跳高</span>
                          <span className="font-mono">{runningHighJump} 呎</span>
                        </div>
                        <div className="flex justify-between text-gray-200">
                          <span>負重 / 推拉</span>
                          <span className="font-mono">{carryLimitLb} / {pushDragLimitLb} 磅</span>
                        </div>
                      </div>
                    )}
                  </div>
                }
              >
                <div className="flex flex-col items-center">
                  <span className="text-[10px] font-bold text-mirage-500 mb-0.5">
                    {ABILITY_NAMES[ab]}
                  </span>
                  <button
                    onClick={() => {
                      playClickSound();
                      rollDice(
                        "1d20",
                        activeMod,
                        `${ABILITY_NAMES[ab]}檢定`,
                        token.item.id,
                        abilityCheckRollMode,
                        name
                      );
                    }}
                    className={cn(
                      "text-[17px] font-black my-0.5 leading-none cursor-pointer hover:scale-125 hover:-translate-y-0.5 transition-transform outline-none hover:text-sky-500 flex items-center gap-0.5",
                      isOverridden || halfPb > 0 ? "text-[#bb99ff]" : "text-primary dark:text-primary-dark"
                    )}
                  >
                    <span>{formatModifier(activeMod)}</span>
                    {abilityCheckRollMode === "DISADVANTAGE" && (
                      <span className="text-[9px] text-rose-400 font-black">劣</span>
                    )}
                  </button>
                </div>
              </FloatingHoverCard>

              {isOverridden ? (
                <div className="flex items-center justify-center gap-1 mt-1">
                  <span className="text-xs font-black text-[#bb99ff]">
                    {effectiveAbilities[ab]}
                  </span>
                  <Input
                    readOnly={isReadOnly}
                    type="number"
                    onWheel={handleNumberWheel}
                    className="w-7 h-5 text-center text-[10px] font-bold bg-mirage-200/60 dark:bg-mirage-950/70 text-mirage-400 line-through rounded-full border-none p-0 opacity-75 focus:opacity-100 focus:no-underline focus:ring-1 focus:ring-primary"
                    value={token.abilities[ab]}
                    onChange={e =>
                      updateTokenData(ABILITIES_METADATA_ID, {
                        ...token.abilities,
                        [ab]: Number(e.target.value)
                      })
                    }
                  />
                </div>
              ) : (
                <Input
                  readOnly={isReadOnly}
                  type="number"
                  onWheel={handleNumberWheel}
                  className="w-10 h-6 text-center text-xs font-bold bg-white dark:bg-mirage-950 rounded-full border-none shadow-sm p-0 mt-1 focus:ring-1 focus:ring-primary"
                  value={token.abilities[ab]}
                  onChange={e =>
                    updateTokenData(ABILITIES_METADATA_ID, {
                      ...token.abilities,
                      [ab]: Number(e.target.value)
                    })
                  }
                />
              )}

              <div className="flex flex-col items-center gap-0.5 text-xs mt-2 border-t border-mirage-200/50 dark:border-mirage-800/50 w-full pt-1.5 justify-center">
                <Checkbox
                  disabled={isReadOnly}
                  checked={token.saves[ab]}
                  onCheckedChange={checked => {
                    playClickSound();
                    updateTokenData(SAVES_METADATA_ID, { ...token.saves, [ab]: !!checked });
                  }}
                  className="w-3.5 h-3.5 rounded-full border-mirage-300 dark:border-mirage-700 data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                />
                <FloatingHoverCard
                  cardWidth={235}
                  content={
                    <div className="flex flex-col gap-1.5">
                      <div className="font-black text-[#bb99ff] flex items-center justify-between border-b border-white/10 pb-1">
                        <span>{ABILITY_NAMES[ab]}豁免</span>
                        <span className="font-mono">{formatModifier(totalSave)}</span>
                      </div>
                      {saveAutoFails && (
                        <div className="px-2 py-1 rounded-xl bg-rose-500/20 border border-rose-400/40 text-[11px] font-black text-rose-300">
                          受 {conditionImpacts.autoFailStrDexReasons.join("、")} 影響，此豁免自動失敗
                        </div>
                      )}
                      <p className="text-gray-200 text-xs leading-relaxed">
                        {abilityInfo.saveDesc}
                      </p>
                      <div className="border-t border-white/10 pt-1.5 flex flex-col gap-0.5 text-[11px] font-bold">
                        <div className="flex items-center justify-between">
                          <span className="text-gray-300">
                            {ABILITY_NAMES[ab]}調整值{isOverridden ? "・型態" : ""}
                          </span>
                          <span className="font-mono text-white">{formatModifier(rawAbilityMod)}</span>
                        </div>
                        {token.saves[ab] && (
                          <div className="flex items-center justify-between">
                            <span className="text-sky-300">豁免熟練</span>
                            <span className="font-mono text-white">{formatModifier(pb)}</span>
                          </div>
                        )}
                        {saveExtraSources.map((src, i) => (
                          <div key={i} className="flex items-center justify-between gap-2">
                            <span className="text-[#bb99ff] truncate">{src.label}</span>
                            <span className="font-mono text-emerald-300 shrink-0">{src.detail}</span>
                          </div>
                        ))}
                        {conditionImpacts.hasBless && (
                          <div className="text-emerald-300">祝福生效中：豁免可額外加 1d4</div>
                        )}
                        {armorDisadv && (
                          <div className="text-amber-300">未熟練護甲導致豁免劣勢</div>
                        )}
                      </div>
                    </div>
                  }
                >
                  <button
                    onClick={() => {
                      playClickSound();
                      rollDice("1d20", totalSave, `${ABILITY_NAMES[ab]}豁免`, token.item.id, saveRollMode, name);
                    }}
                    className={cn(
                      "font-bold text-xs hover:text-sky-500 hover:scale-125 hover:-translate-y-0.5 transition-transform outline-none cursor-pointer flex items-center gap-0.5",
                      saveAutoFails
                        ? "text-rose-400 font-black"
                        : saveExtra !== 0 || isOverridden
                        ? "text-[#bb99ff] font-black"
                        : "text-primary dark:text-primary-dark"
                    )}
                  >
                    <span className={cn(saveAutoFails && "line-through opacity-85")}>
                      {formatModifier(totalSave)}
                    </span>
                    {saveAutoFails ? (
                      <span className="text-[9px] text-rose-400 font-black">敗</span>
                    ) : saveRollMode === "ADVANTAGE" ? (
                      <span className="text-[9px] text-emerald-400 font-black">優</span>
                    ) : saveRollMode === "DISADVANTAGE" ? (
                      <span className="text-[9px] text-rose-400 font-black">劣</span>
                    ) : null}
                  </button>
                </FloatingHoverCard>
              </div>
            </div>
          );
        })}
      </div>

      {/* Passive Perception, Insight & Investigation */}
      <div className="grid grid-cols-3 gap-2.5">
        {[
          { key: "perception", label: "被動察覺", ability: "wis" },
          { key: "insight", label: "被動洞悉", ability: "wis" },
          { key: "investigation", label: "被動調查", ability: "int" }
        ].map(passive => {
          const profState = token.skills[passive.key] || 0;
          const abKey = passive.ability as keyof typeof effectiveAbilities;
          const mod = getAbilityModifier(effectiveAbilities[abKey]);
          const profContrib = profState > 0 ? profState * pb : halfPb;
          const extra = passiveTotals.all_skills + (passiveTotals.skills[passive.key] || 0);
          const passiveScore = 10 + mod + profContrib + extra;

          return (
            <div
              key={passive.key}
              className="flex flex-col items-center justify-center bg-mirage-100/50 dark:bg-mirage-900/40 rounded-2xl py-2 shadow-sm"
            >
              <span className="text-xs font-black text-mirage-600 dark:text-mirage-300">
                {passive.label}
              </span>
              <span
                className={cn(
                  "text-base font-black",
                  extra !== 0 || overriddenAbilities[abKey] || (profState === 0 && halfPb > 0)
                    ? "text-[#bb99ff]"
                    : "text-mirage-500 dark:text-mirage-400"
                )}
              >
                {passiveScore}
              </span>
            </div>
          );
        })}
      </div>

      {/* Evenly distributed 5-column traits bar */}
      <div className="flex items-center gap-1.5 px-2 py-1.5 rounded-full bg-white dark:bg-mirage-900/50 border border-mirage-200/70 dark:border-mirage-800/60 shadow-sm">
        <div className="flex-1 min-w-0 grid grid-cols-5 gap-1">
          {/* Speed + Jump info + Zero-speed/Prone Visual Indicators */}
          <FloatingHoverCard
            className="w-full"
            cardWidth={240}
            content={
              <div className="flex flex-col gap-1">
                <div className="font-black text-sky-400 border-b border-white/10 pb-1 flex items-center justify-between">
                  <span>移動與跳躍</span>
                  {speciesTag && (
                    <span className="text-[10px] text-gray-300">
                      {speciesTag}・{CREATURE_SIZE_LABELS[traits.size || "medium"]}
                    </span>
                  )}
                </div>
                {speedEntries.length === 0 ? (
                  <span className="text-gray-400">尚未設定速度</span>
                ) : (
                  speedEntries.map((s, i) => (
                    <div key={i} className="flex items-center justify-between gap-2 text-[11px] font-bold">
                      <span className={s.highlight ? "text-[#bb99ff]" : "text-gray-300"}>{s.label}</span>
                      <span className="text-white font-mono">{s.detail}</span>
                    </div>
                  ))
                )}
                <div className="border-t border-white/10 pt-1 mt-0.5 flex flex-col gap-0.5 text-[11px] font-bold">
                  <div className="flex justify-between text-gray-300">
                    <span>跳遠 助跑/原地</span>
                    <span className="font-mono text-white">{runningLongJump} / {standingLongJump} 呎</span>
                  </div>
                  <div className="flex justify-between text-gray-300">
                    <span>助跑跳高</span>
                    <span className="font-mono text-white">{runningHighJump} 呎</span>
                  </div>
                </div>
                {isGmReadonlyMode && (
                  <div className="pt-1 mt-0.5 border-t border-white/10 text-[10px] font-bold text-amber-300">
                    {isTraitRevealed("speed") ? "已對玩家公開，點擊隱藏" : "未公開，點擊開放"}
                  </div>
                )}
              </div>
            }
          >
            <div
              onClick={() => isGmReadonlyMode && handleToggleTraitReveal("speed")}
              className={cn(
                "relative w-full inline-flex items-center justify-center gap-1 py-1 rounded-full text-[11px] font-black border truncate px-1 transition-all",
                isGmReadonlyMode ? "cursor-pointer hover:opacity-100" : "cursor-default",
                isGmReadonlyMode
                  ? isTraitRevealed("speed")
                    ? "bg-sky-500/15 text-sky-400 border-sky-400/40"
                    : "bg-mirage-100 dark:bg-mirage-950 text-mirage-400 border-transparent opacity-55"
                  : hasZeroSpeedCondition
                  ? "bg-rose-500/20 text-rose-400 border-rose-400/60"
                  : conditionImpacts.isProne
                  ? "bg-amber-500/15 text-amber-400 border-amber-400/50"
                  : speedEntries.length > 0
                  ? totalSpeedDelta !== 0
                    ? "bg-[#bb99ff]/15 text-[#bb99ff] border-[#bb99ff]/40"
                    : "bg-sky-500/15 text-sky-400 border-sky-400/30"
                  : "bg-mirage-100 dark:bg-mirage-950 text-mirage-400 border-transparent opacity-60"
              )}
            >
              <SpeedBootIcon className="size-3 shrink-0" />
              <span className="truncate">
                {hasZeroSpeedCondition
                  ? "定身 0呎"
                  : effectiveWalkSpeed > 0
                  ? `${effectiveWalkSpeed}呎`
                  : "速度"}
              </span>
            </div>
          </FloatingHoverCard>

          {/* Senses */}
          <FloatingHoverCard
            className="w-full"
            cardWidth={220}
            content={
              <div className="flex flex-col gap-1">
                <div className="font-black text-indigo-400 border-b border-white/10 pb-1">特殊感官</div>
                {senseEntries.length === 0 ? (
                  <span className="text-gray-400">一般視覺</span>
                ) : (
                  senseEntries.map((s, i) => (
                    <div key={i} className="font-bold text-gray-100">{s}</div>
                  ))
                )}
                {isGmReadonlyMode && (
                  <div className="pt-1 mt-0.5 border-t border-white/10 text-[10px] font-bold text-amber-300">
                    {isTraitRevealed("senses") ? "已對玩家公開，點擊隱藏" : "未公開，點擊開放"}
                  </div>
                )}
              </div>
            }
          >
            <div
              onClick={() => isGmReadonlyMode && handleToggleTraitReveal("senses")}
              className={cn(
                "w-full inline-flex items-center justify-center gap-1 py-1 rounded-full text-[11px] font-black border px-1 transition-all",
                isGmReadonlyMode ? "cursor-pointer hover:opacity-100" : "cursor-default",
                isGmReadonlyMode
                  ? isTraitRevealed("senses")
                    ? "bg-indigo-500/15 text-indigo-400 border-indigo-400/40"
                    : "bg-mirage-100 dark:bg-mirage-950 text-mirage-400 border-transparent opacity-55"
                  : senseEntries.length > 0
                  ? "bg-indigo-500/15 text-indigo-400 border-indigo-400/30"
                  : "bg-mirage-100 dark:bg-mirage-950 text-mirage-400 border-transparent opacity-60"
              )}
            >
              <EyeVisionIcon className="size-3 shrink-0" />
              <span>{senseEntries.length > 0 ? senseEntries.length : "感官"}</span>
            </div>
          </FloatingHoverCard>

          {/* Damage Defense */}
          <FloatingHoverCard
            className="w-full"
            cardWidth={240}
            content={
              <div className="flex flex-col gap-2">
                <div className="font-black text-amber-400 border-b border-white/10 pb-1">傷害防禦與弱點</div>
                {defenseCount === 0 ? (
                  <span className="text-gray-400">無特殊傷害抗性或免疫</span>
                ) : (
                  <>
                    {mergedImmunities.length > 0 && (
                      <div className="flex flex-col gap-0.5">
                        <span className="text-[10px] font-black text-cyan-300">傷害免疫</span>
                        <div className="flex flex-wrap gap-1">
                          {mergedImmunities.map(k => (
                            <span key={k} className="px-2 py-0.2 rounded-full bg-cyan-500/20 text-cyan-200 text-[11px] font-bold">
                              {DAMAGE_TYPES[k] || k}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    {mergedResistances.length > 0 && (
                      <div className="flex flex-col gap-0.5">
                        <span className="text-[10px] font-black text-amber-300">傷害抗性</span>
                        <div className="flex flex-wrap gap-1">
                          {mergedResistances.map(k => (
                            <span key={k} className="px-2 py-0.2 rounded-full bg-amber-500/20 text-amber-200 text-[11px] font-bold">
                              {DAMAGE_TYPES[k] || k}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    {mergedVulnerabilities.length > 0 && (
                      <div className="flex flex-col gap-0.5">
                        <span className="text-[10px] font-black text-rose-300">傷害易傷</span>
                        <div className="flex flex-wrap gap-1">
                          {mergedVulnerabilities.map(k => (
                            <span key={k} className="px-2 py-0.2 rounded-full bg-rose-500/20 text-rose-200 text-[11px] font-bold">
                              {DAMAGE_TYPES[k] || k}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
                {isGmReadonlyMode && (
                  <div className="pt-1 border-t border-white/10 text-[10px] font-bold text-amber-300">
                    {isTraitRevealed("defense") ? "已對玩家公開，點擊隱藏" : "未公開，點擊開放"}
                  </div>
                )}
              </div>
            }
          >
            <div
              onClick={() => isGmReadonlyMode && handleToggleTraitReveal("defense")}
              className={cn(
                "w-full inline-flex items-center justify-center gap-1 py-1 rounded-full text-[11px] font-black border px-1 transition-all",
                isGmReadonlyMode ? "cursor-pointer hover:opacity-100" : "cursor-default",
                isGmReadonlyMode
                  ? isTraitRevealed("defense")
                    ? "bg-amber-500/15 text-amber-400 border-amber-400/40"
                    : "bg-mirage-100 dark:bg-mirage-950 text-mirage-400 border-transparent opacity-55"
                  : defenseCount > 0
                  ? "bg-amber-500/15 text-amber-400 border-amber-400/30"
                  : "bg-mirage-100 dark:bg-mirage-950 text-mirage-400 border-transparent opacity-60"
              )}
            >
              <ResistShieldIcon className="size-3 shrink-0" />
              <span>{defenseCount > 0 ? defenseCount : "抗性"}</span>
            </div>
          </FloatingHoverCard>

          {/* Condition Immunities */}
          <FloatingHoverCard
            className="w-full"
            cardWidth={220}
            content={
              <div className="flex flex-col gap-1.5">
                <div className="font-black text-rose-400 border-b border-white/10 pb-1">狀態免疫</div>
                {condImmunities.length === 0 ? (
                  <span className="text-gray-400">無狀態免疫</span>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {condImmunities.map(cid => (
                      <span key={cid} className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-200 text-[11px] font-bold">
                        {CONDITIONS_2024[cid] || cid}
                      </span>
                    ))}
                  </div>
                )}
                {isGmReadonlyMode && (
                  <div className="pt-1 border-t border-white/10 text-[10px] font-bold text-amber-300">
                    {isTraitRevealed("conditionImmunities") ? "已對玩家公開，點擊隱藏" : "未公開，點擊開放"}
                  </div>
                )}
              </div>
            }
          >
            <div
              onClick={() => isGmReadonlyMode && handleToggleTraitReveal("conditionImmunities")}
              className={cn(
                "w-full inline-flex items-center justify-center gap-1 py-1 rounded-full text-[11px] font-black border px-1 transition-all",
                isGmReadonlyMode ? "cursor-pointer hover:opacity-100" : "cursor-default",
                isGmReadonlyMode
                  ? isTraitRevealed("conditionImmunities")
                    ? "bg-rose-500/15 text-rose-400 border-rose-400/40"
                    : "bg-mirage-100 dark:bg-mirage-950 text-mirage-400 border-transparent opacity-55"
                  : condImmunities.length > 0
                  ? "bg-rose-500/15 text-rose-400 border-rose-400/30"
                  : "bg-mirage-100 dark:bg-mirage-950 text-mirage-400 border-transparent opacity-60"
              )}
            >
              <ConditionBanIcon className="size-3 shrink-0" />
              <span>{condImmunities.length > 0 ? condImmunities.length : "免疫"}</span>
            </div>
          </FloatingHoverCard>

          {/* Languages & Proficiencies */}
          <FloatingHoverCard
            className="w-full"
            cardWidth={255}
            content={
              <div className="flex flex-col gap-2">
                <div className="flex flex-col gap-1">
                  <div className="font-black text-emerald-400 border-b border-white/10 pb-1">精通語言</div>
                  {languageList.length === 0 ? (
                    <span className="text-gray-400">尚未設定語言</span>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {languageList.map((lang, i) => (
                        <span key={i} className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 text-[11px] font-bold">
                          {lang}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                {weaponProfSummary.length > 0 && (
                  <div className="flex flex-col gap-0.5 border-t border-white/10 pt-1.5">
                    <span className="text-[10px] font-black text-sky-300">武器熟練</span>
                    <span className="text-[11px] text-gray-200">{weaponProfSummary.join("、")}</span>
                  </div>
                )}
                {armorProfSummary.length > 0 && (
                  <div className="flex flex-col gap-0.5 border-t border-white/10 pt-1.5">
                    <span className="text-[10px] font-black text-indigo-300">護甲熟練</span>
                    <span className="text-[11px] text-gray-200">{armorProfSummary.join("、")}</span>
                  </div>
                )}
                {toolProfList.length > 0 && (
                  <div className="flex flex-col gap-0.5 border-t border-white/10 pt-1.5">
                    <span className="text-[10px] font-black text-amber-300">工具熟練</span>
                    <span className="text-[11px] text-gray-200">
                      {toolProfList.map(t => t.label).join("、")}
                    </span>
                  </div>
                )}
                {legacyProfText && (
                  <div className="flex flex-col gap-0.5 border-t border-white/10 pt-1.5">
                    <span className="text-[10px] font-black text-gray-400">其他熟練</span>
                    <p className="text-[11px] text-gray-200 leading-relaxed whitespace-pre-wrap">
                      {legacyProfText}
                    </p>
                  </div>
                )}
                {isGmReadonlyMode && (
                  <div className="pt-1 border-t border-white/10 text-[10px] font-bold text-amber-300">
                    {isTraitRevealed("languages") ? "已對玩家公開，點擊隱藏" : "未公開，點擊開放"}
                  </div>
                )}
              </div>
            }
          >
            <div
              onClick={() => isGmReadonlyMode && handleToggleTraitReveal("languages")}
              className={cn(
                "w-full inline-flex items-center justify-center gap-1 py-1 rounded-full text-[11px] font-black border px-1 transition-all",
                isGmReadonlyMode ? "cursor-pointer hover:opacity-100" : "cursor-default",
                isGmReadonlyMode
                  ? isTraitRevealed("languages")
                    ? "bg-emerald-500/15 text-emerald-400 border-emerald-400/40"
                    : "bg-mirage-100 dark:bg-mirage-950 text-mirage-400 border-transparent opacity-55"
                  : languageList.length > 0 || weaponProfSummary.length > 0 || armorProfSummary.length > 0 || legacyProfText
                  ? "bg-emerald-500/15 text-emerald-400 border-emerald-400/30"
                  : "bg-mirage-100 dark:bg-mirage-950 text-mirage-400 border-transparent opacity-60"
              )}
            >
              <LanguageBubbleIcon className="size-3 shrink-0" />
              <span>{languageList.length > 0 ? languageList.length : "熟練"}</span>
            </div>
          </FloatingHoverCard>
        </div>

        {!isReadOnly && (
          <>
            <div className="w-px h-5 bg-mirage-200 dark:bg-mirage-800 shrink-0" />
            <button
              type="button"
              onClick={openTraitsEditor}
              aria-label="設定角色能力與熟練"
              className="w-7 h-7 rounded-full bg-mirage-100 dark:bg-mirage-800 hover:bg-[#bb99ff] hover:text-slate-950 text-mirage-500 dark:text-mirage-300 flex items-center justify-center transition-colors outline-none shrink-0"
            >
              <SettingsSliderIcon />
            </button>
          </>
        )}
      </div>

      {/* Quick Tool Proficiency Check Strip */}
      {toolProfList.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 px-1">
          <span className="text-[11px] font-black text-mirage-400 mr-0.5">工具檢定</span>
          {toolProfList.map(tool => {
            const toolMod =
              getAbilityModifier(effectiveAbilities[tool.ability]) +
              pb -
              passiveTotals.exhaustionD20Penalty;
            const hasSkillSynergy = tool.linkedSkills.some(sk => (token.skills[sk] || 0) > 0);
            const toolArmorDisadv = hasArmorUnproficient && (tool.ability === "str" || tool.ability === "dex");
            const rollMode = resolveRollAdvantage(
              hasSkillSynergy,
              toolArmorDisadv || hasAbilityCheckCondDisadv
            );
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => {
                  playClickSound();
                  rollDice("1d20", toolMod, `${tool.label}檢定`, token.item.id, rollMode, name);
                }}
                title={
                  hasSkillSynergy
                    ? `${tool.label}與相關技能同時熟練，具優勢`
                    : `使用${ABILITY_NAMES[tool.ability]}與熟練加值檢定`
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-white dark:bg-mirage-900/70 border border-mirage-200 dark:border-mirage-800 hover:border-[#bb99ff] transition-colors outline-none shadow-sm"
              >
                <DiceD20Icon className="size-3 text-amber-400" />
                <span>{tool.label}</span>
                <span className="font-mono text-[#bb99ff]">{formatModifier(toolMod)}</span>
                {rollMode === "ADVANTAGE" && (
                  <span className="text-[9.5px] text-emerald-400">優</span>
                )}
                {rollMode === "DISADVANTAGE" && (
                  <span className="text-[9.5px] text-rose-400">劣</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Compact Skills Section */}
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-1.5">
            <h3 className="text-sm font-black text-mirage-400">技能熟練度</h3>
            {halfPb > 0 && (
              <span className="px-2 py-0.2 rounded-full bg-sky-500/15 text-sky-400 text-[10px] font-black">
                萬事通 +{halfPb}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            {SKILL_ABILITY_FILTERS.map(f => {
              const active = skillAbilityFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setSkillAbilityFilter(prev => (prev === f.id && f.id !== "all" ? "all" : f.id));
                  }}
                  className={cn(
                    "px-2 py-0.5 rounded-full text-[11px] font-black border transition-all outline-none",
                    active
                      ? f.activeClass
                      : "bg-transparent border-mirage-200/70 dark:border-mirage-800/70 text-mirage-400 hover:text-mirage-200"
                  )}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>

        {displayedSkillGroups.map(group => (
          <div
            key={group.ability}
            className={cn("rounded-2xl p-3 bg-white dark:bg-mirage-900/40 shadow-sm border border-current/15", group.color)}
          >
            <div className="text-[11px] font-black mb-2 opacity-75 border-b border-current/15 pb-1 flex items-center justify-between">
              <span>{group.label}</span>
              <span className="font-mono">
                {formatModifier(getAbilityModifier(effectiveAbilities[group.ability as keyof typeof effectiveAbilities]))}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-x-4 gap-y-0.5">
              {group.skills.map(skillKey => {
                const profState = token.skills[skillKey] || 0;
                const abKey = group.ability as keyof typeof effectiveAbilities;
                const mod = getAbilityModifier(effectiveAbilities[abKey]);
                const profContrib = profState > 0 ? profState * pb : halfPb;
                const skillExtra = passiveTotals.all_skills + (passiveTotals.skills[skillKey] || 0);
                const skillAdv =
                  passiveTotals.advantageTargets.all_skills ||
                  Boolean(passiveTotals.advantageTargets.skills[skillKey]);
                const skillArmorDisadv =
                  (skillKey === "stealth" && armorStatus.stealthDisadvantage) ||
                  (hasArmorUnproficient && (abKey === "str" || abKey === "dex"));
                const skillDisadv =
                  passiveTotals.disadvantageTargets.all_skills ||
                  Boolean(passiveTotals.disadvantageTargets.skills[skillKey]) ||
                  skillArmorDisadv;
                const skillRollMode = resolveRollAdvantage(skillAdv, skillDisadv);
                const totalBonus = mod + profContrib + skillExtra;
                const skillInfo = SKILLS_INFO[skillKey];

                const extraSources = [
                  ...passiveTotals.allSkillSources,
                  ...(passiveTotals.skillSources[skillKey] || [])
                ];

                return (
                  <div
                    key={skillKey}
                    className="flex items-center justify-between py-1 px-2 rounded-xl hover:bg-mirage-200/50 dark:hover:bg-mirage-800/70 transition-colors cursor-pointer group/skillbox"
                    onClick={() => {
                      if (!isReadOnly) {
                        playClickSound();
                        updateTokenData(SKILLS_METADATA_ID, {
                          ...token.skills,
                          [skillKey]: (profState + 1) % 3
                        });
                      }
                    }}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span
                        className={cn(
                          "w-3.5 h-3.5 shrink-0 rounded-full flex items-center justify-center text-[9px] font-black border-2 transition-all",
                          profState === 1
                            ? "bg-sky-500 border-sky-500 text-white shadow-sm"
                            : profState === 2
                            ? "bg-amber-400 border-amber-400 text-amber-950 shadow-sm scale-110"
                            : halfPb > 0
                            ? "border-sky-400/70 bg-sky-500/20 text-sky-400"
                            : "border-mirage-300 dark:border-mirage-700 bg-transparent text-transparent"
                        )}
                      >
                        {profState === 1 ? "●" : profState === 2 ? "★" : halfPb > 0 ? "◐" : ""}
                      </span>

                      <FloatingHoverCard
                        cardWidth={240}
                        className="min-w-0"
                        content={
                          <div className="flex flex-col gap-1">
                            <div className="font-black text-[#bb99ff] flex items-center justify-between border-b border-white/10 pb-1">
                              <span>{skillInfo.name}</span>
                              <span className="text-[10px] text-gray-400">{group.label}檢定</span>
                            </div>
                            <p className="text-gray-200 text-xs leading-relaxed">{skillInfo.desc}</p>
                            {skillKey === "stealth" && armorStatus.stealthDisadvantage && (
                              <div className="text-[11px] font-bold text-rose-300 pt-0.5">
                                目前穿戴的護甲造成隱匿檢定劣勢
                              </div>
                            )}
                          </div>
                        }
                      >
                        <button
                          onClick={e => {
                            e.stopPropagation();
                            playClickSound();
                            rollDice("1d20", totalBonus, `${skillInfo.name}檢定`, token.item.id, skillRollMode, name);
                          }}
                          className="text-[13px] font-bold truncate outline-none transition-colors text-left hover:text-[#bb99ff]"
                        >
                          {skillInfo.name}
                        </button>
                      </FloatingHoverCard>
                    </div>

                    <FloatingHoverCard
                      cardWidth={210}
                      content={
                        <div className="flex flex-col gap-1">
                          <div className="font-black text-[#bb99ff] border-b border-white/10 pb-1 flex items-center justify-between">
                            <span>{skillInfo.name}加值</span>
                            <span className="font-mono">{formatModifier(totalBonus)}</span>
                          </div>
                          <div className="flex items-center justify-between text-[11px] font-bold">
                            <span className="text-gray-300">
                              {group.label}調整值{overriddenAbilities[abKey] ? "・型態" : ""}
                            </span>
                            <span className="font-mono text-white">{formatModifier(mod)}</span>
                          </div>
                          {profState > 0 ? (
                            <div className="flex items-center justify-between text-[11px] font-bold">
                              <span className="text-sky-300">
                                {profState === 2 ? "專精加倍" : "技能熟練"}
                              </span>
                              <span className="font-mono text-white">{formatModifier(profContrib)}</span>
                            </div>
                          ) : halfPb > 0 ? (
                            <div className="flex items-center justify-between text-[11px] font-bold">
                              <span className="text-sky-300">萬事通半熟練</span>
                              <span className="font-mono text-sky-300">{formatModifier(halfPb)}</span>
                            </div>
                          ) : null}
                          {extraSources.map((src, i) => (
                            <div key={i} className="flex items-center justify-between text-[11px] font-bold">
                              <span className="text-[#bb99ff] truncate pr-2">{src.label}</span>
                              <span className="font-mono text-emerald-300 shrink-0">{src.detail}</span>
                            </div>
                          ))}
                          {skillArmorDisadv && (
                            <div className="text-[11px] font-bold text-rose-300 pt-0.5">
                              裝備影響：檢定具有劣勢
                            </div>
                          )}
                        </div>
                      }
                    >
                      <button
                        onClick={e => {
                          e.stopPropagation();
                          playClickSound();
                          rollDice("1d20", totalBonus, `${skillInfo.name}檢定`, token.item.id, skillRollMode, name);
                        }}
                        className={cn(
                          "text-[13px] font-bold font-mono shrink-0 transition-all outline-none hover:scale-125 hover:-translate-y-0.5 hover:text-[#bb99ff] flex items-center gap-1",
                          skillExtra !== 0 || overriddenAbilities[abKey]
                            ? "text-[#bb99ff]"
                            : profState === 2
                            ? "text-amber-600 dark:text-amber-400"
                            : profState === 1 || halfPb > 0
                            ? "text-sky-500"
                            : "opacity-65"
                        )}
                      >
                        {skillRollMode === "ADVANTAGE" && (
                          <span className="text-[10px] text-emerald-400 font-black">優</span>
                        )}
                        {skillRollMode === "DISADVANTAGE" && (
                          <span className="text-[10px] text-rose-400 font-black">劣</span>
                        )}
                        <span>
                          {profState === 0 && halfPb === 0 && skillExtra === 0 && !overriddenAbilities[abKey]
                            ? `(${formatModifier(totalBonus)})`
                            : formatModifier(totalBonus)}
                        </span>
                      </button>
                    </FloatingHoverCard>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Import / Export JSON Controls */}
      {!isReadOnly && (
        <div className="mt-1 pt-1 flex gap-2">
          <label
            onClick={() => playClickSound()}
            className="flex-1 flex items-center justify-center gap-2 w-full bg-mirage-100/50 dark:bg-mirage-900/50 hover:bg-mirage-200 dark:hover:bg-mirage-800 text-mirage-600 dark:text-mirage-300 font-bold py-2.5 text-sm rounded-full cursor-pointer transition-colors shadow-sm hover:text-[#bb99ff]"
          >
            <UploadIcon className="size-4" /> <span>匯入 JSON</span>
            <input type="file" accept=".json" className="hidden" onChange={handleImport} />
          </label>
          <button
            onClick={handleExport}
            className="flex-1 flex items-center justify-center gap-2 bg-mirage-100/50 dark:bg-mirage-900/50 hover:bg-mirage-200 dark:hover:bg-mirage-800 text-mirage-600 dark:text-mirage-300 font-bold py-2.5 text-sm rounded-full cursor-pointer transition-colors shadow-sm hover:text-sky-400 outline-none"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            <span>匯出 JSON</span>
          </button>
        </div>
      )}

      {/* Full-Page Character Traits & Proficiencies Editor */}
      {traitsModalOpen &&
        createPortal(
          <div className="fixed inset-0 z-[200] flex flex-col bg-mirage-50 dark:bg-mirage-950 text-mirage-900 dark:text-mirage-50 overflow-hidden animate-in fade-in duration-150">
            <div className="shrink-0 px-4 py-3 bg-white dark:bg-mirage-900 border-b border-mirage-200 dark:border-mirage-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <SettingsSliderIcon className="size-4 text-[#bb99ff]" />
                <h3 className="text-sm font-black">角色能力與熟練設定</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setTraitsModalOpen(false);
                }}
                aria-label="關閉"
                className="w-8 h-8 rounded-full bg-mirage-100 dark:bg-mirage-800 hover:bg-rose-500 hover:text-white flex items-center justify-center transition-colors outline-none"
              >
                <Cross2Icon className="size-4" />
              </button>
            </div>

            <div className="px-4 pt-3 pb-2 bg-mirage-50 dark:bg-mirage-950 shrink-0">
              <div className="grid grid-cols-4 gap-1 bg-mirage-200/70 dark:bg-mirage-900 p-1 rounded-full">
                {[
                  { id: "identity", label: "身分體型" },
                  { id: "speed_sense", label: "速度感官" },
                  { id: "defense", label: "傷害防禦" },
                  { id: "prof_lang", label: "熟練語言" }
                ].map(t => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setTraitsTab(t.id as any);
                    }}
                    className={cn(
                      "py-1.5 text-[11px] font-black rounded-full transition-all outline-none",
                      traitsTab === t.id
                        ? "bg-white dark:bg-mirage-800 text-[#bb99ff] shadow-sm"
                        : "text-mirage-500"
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto editor-scrollbar [scrollbar-gutter:stable] p-4 flex flex-col gap-3">
              {traitsTab === "identity" && (
                <>
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-black text-[#bb99ff]">種族快速套用</span>
                    <div className="flex flex-wrap gap-1.5">
                      {SPECIES_PRESETS.map(sp => {
                        const active = traitsDraft.species === sp.name;
                        return (
                          <button
                            key={sp.id}
                            type="button"
                            onClick={() => applySpeciesPreset(sp.id)}
                            className={cn(
                              "px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all outline-none",
                              active
                                ? "bg-[#bb99ff]/20 border-[#bb99ff] text-[#7c3aed] dark:text-[#d8b4fe]"
                                : "bg-white dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-mirage-500 hover:text-mirage-900 dark:hover:text-white"
                            )}
                          >
                            {sp.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div className="flex items-center bg-white dark:bg-mirage-900 rounded-full border border-mirage-200 dark:border-mirage-800 px-3 h-9 gap-2">
                      <span className="text-[10px] font-black text-mirage-400 shrink-0">種族</span>
                      <input
                        type="text"
                        value={traitsDraft.species || ""}
                        onChange={e => setTraitsDraft({ ...traitsDraft, species: e.target.value })}
                        placeholder="種族名稱"
                        className="flex-1 min-w-0 bg-transparent text-xs font-black outline-none"
                      />
                    </div>

                    <Select
                      value={traitsDraft.size || "medium"}
                      onValueChange={(v: CreatureSize) => {
                        playClickSound();
                        setTraitsDraft({ ...traitsDraft, size: v });
                      }}
                    >
                      <SelectTrigger className="h-9 rounded-full bg-white dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-xs font-bold px-3.5">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent position="popper" className="z-[9999] rounded-2xl">
                        {Object.entries(CREATURE_SIZE_LABELS).map(([k, lbl]) => (
                          <SelectItem key={k} value={k} className="text-xs rounded-xl">
                            體型：{lbl}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex items-center bg-white dark:bg-mirage-900 rounded-full border border-mirage-200 dark:border-mirage-800 px-3 h-9 gap-2">
                      <span className="text-[10px] font-black text-mirage-400 shrink-0">職業</span>
                      <input
                        type="text"
                        value={traitsDraft.className || ""}
                        onChange={e => setTraitsDraft({ ...traitsDraft, className: e.target.value })}
                        placeholder="戰士、法師"
                        className="flex-1 min-w-0 bg-transparent text-xs font-black outline-none"
                      />
                    </div>

                    <div className="flex items-center bg-white dark:bg-mirage-900 rounded-full border border-mirage-200 dark:border-mirage-800 px-3 h-9 gap-2">
                      <span className="text-[10px] font-black text-mirage-400 shrink-0">副職</span>
                      <input
                        type="text"
                        value={traitsDraft.subclassName || ""}
                        onChange={e => setTraitsDraft({ ...traitsDraft, subclassName: e.target.value })}
                        placeholder="戰鬥大師、塑能"
                        className="flex-1 min-w-0 bg-transparent text-xs font-black outline-none"
                      />
                    </div>
                  </div>

                  {/* Special Trait Toggles with Question Mark Tooltips */}
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 cursor-pointer">
                      <span className="inline-flex items-center gap-1 text-xs font-black">
                        <span>強力體格</span>
                        <FloatingHoverCard
                          cardWidth={220}
                          content="部分種族如歌利亞或獸人的特性。勾選後計算背包負重、推拉與舉起上限時視為高一級體型，負重上限直接加倍。"
                        >
                          <QuestionMarkCircledIcon className="size-3.5 text-mirage-400 cursor-help" />
                        </FloatingHoverCard>
                      </span>
                      <Checkbox
                        checked={Boolean(traitsDraft.powerfulBuild)}
                        onCheckedChange={chk => {
                          playClickSound();
                          setTraitsDraft({ ...traitsDraft, powerfulBuild: Boolean(chk) });
                        }}
                        className="rounded-full shrink-0"
                      />
                    </label>

                    <label className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 cursor-pointer">
                      <span className="inline-flex items-center gap-1 text-xs font-black">
                        <span>萬事通半熟練</span>
                        <FloatingHoverCard
                          cardWidth={225}
                          content="吟遊詩人 2 級職業特性。勾選後所有尚未熟練的技能與純屬性檢定，會自動加上熟練加值的一半並向下取整。"
                        >
                          <QuestionMarkCircledIcon className="size-3.5 text-mirage-400 cursor-help" />
                        </FloatingHoverCard>
                      </span>
                      <Checkbox
                        checked={Boolean(traitsDraft.jackOfAllTrades)}
                        onCheckedChange={chk => {
                          playClickSound();
                          setTraitsDraft({ ...traitsDraft, jackOfAllTrades: Boolean(chk) });
                        }}
                        className="rounded-full shrink-0"
                      />
                    </label>
                  </div>

                  <div className="flex flex-col gap-1.5 pt-2 border-t border-mirage-200 dark:border-mirage-800 pb-4">
                    <span className="text-[11px] font-black text-rose-400">狀態免疫</span>
                    <div className="grid grid-cols-5 gap-1.5">
                      {Object.entries(CONDITIONS_2024).map(([cid, label]) => {
                        const active = (traitsDraft.conditionImmunities || []).includes(cid);
                        return (
                          <button
                            key={cid}
                            type="button"
                            onClick={() => toggleTraitConditionImmunity(cid)}
                            className={cn(
                              "py-1 px-1 rounded-full text-[11px] font-bold border transition-all outline-none text-center",
                              active
                                ? "bg-rose-500/25 border-rose-400 text-rose-500 dark:text-rose-200"
                                : "bg-white dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-mirage-500"
                            )}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              {traitsTab === "speed_sense" && (
                <>
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-black text-sky-400">移動速度</span>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { key: "walkSpeed", label: "步行" },
                        { key: "flySpeed", label: "飛行" },
                        { key: "swimSpeed", label: "游泳" },
                        { key: "climbSpeed", label: "攀爬" },
                        { key: "burrowSpeed", label: "掘穴" }
                      ].map(sp => (
                        <div
                          key={sp.key}
                          className="flex items-center bg-white dark:bg-mirage-900 rounded-full border border-mirage-200 dark:border-mirage-800 px-3 h-9 gap-1.5"
                        >
                          <span className="text-[11px] font-black text-mirage-400 shrink-0">{sp.label}</span>
                          <input
                            type="number"
                            min={0}
                            step={5}
                            value={(traitsDraft as any)[sp.key] ?? 0}
                            onChange={e =>
                              setTraitsDraft({
                                ...traitsDraft,
                                [sp.key]: Math.max(0, Number(e.target.value))
                              })
                            }
                            className="flex-1 min-w-0 bg-transparent text-center text-xs font-black outline-none"
                          />
                          <span className="text-[10px] font-bold text-mirage-400 shrink-0">呎</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5 pt-2 border-t border-mirage-200 dark:border-mirage-800">
                    <span className="text-[11px] font-black text-indigo-400">特殊感官</span>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { key: "darkvision", label: "黑暗視覺" },
                        { key: "blindsight", label: "盲視" },
                        { key: "tremorsense", label: "震顫感知" },
                        { key: "truesight", label: "真實視覺" }
                      ].map(sn => (
                        <div
                          key={sn.key}
                          className="flex items-center bg-white dark:bg-mirage-900 rounded-full border border-mirage-200 dark:border-mirage-800 px-3 h-9 gap-1.5"
                        >
                          <span className="text-[11px] font-black text-mirage-400 shrink-0">{sn.label}</span>
                          <input
                            type="number"
                            min={0}
                            step={5}
                            value={(traitsDraft as any)[sn.key] ?? 0}
                            onChange={e =>
                              setTraitsDraft({
                                ...traitsDraft,
                                [sn.key]: Math.max(0, Number(e.target.value))
                              })
                            }
                            className="flex-1 min-w-0 bg-transparent text-center text-xs font-black outline-none"
                          />
                          <span className="text-[10px] font-bold text-mirage-400 shrink-0">呎</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {traitsTab === "defense" && (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-mirage-400">
                    <span>點擊循環切換</span>
                    <div className="flex items-center gap-2 text-[10px]">
                      <span className="text-amber-400">抗性</span>
                      <span className="text-cyan-400">免疫</span>
                      <span className="text-rose-400">易傷</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {Object.entries(DAMAGE_TYPES)
                      .filter(([k]) => k !== "none")
                      .map(([k, lbl]) => {
                        const isRes = (traitsDraft.damageResistances || []).includes(k);
                        const isImm = (traitsDraft.damageImmunities || []).includes(k);
                        const isVul = (traitsDraft.damageVulnerabilities || []).includes(k);

                        return (
                          <button
                            key={k}
                            type="button"
                            onClick={() => cycleTraitDamageAffinity(k)}
                            className={cn(
                              "py-2 px-2 rounded-full text-xs font-bold border transition-all outline-none flex items-center justify-center gap-1",
                              isRes
                                ? "bg-amber-500/20 border-amber-400 text-amber-500 dark:text-amber-300"
                                : isImm
                                ? "bg-cyan-500/20 border-cyan-400 text-cyan-600 dark:text-cyan-300"
                                : isVul
                                ? "bg-rose-500/20 border-rose-400 text-rose-500 dark:text-rose-300"
                                : "bg-white dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-mirage-500"
                            )}
                          >
                            {isRes && <ResistShieldIcon />}
                            {isImm && <ImmunityStarIcon />}
                            {isVul && <VulnerableCrackIcon />}
                            <span>{lbl}</span>
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}

              {traitsTab === "prof_lang" && (
                <>
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-black text-sky-400">武器熟練</span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {WEAPON_PROF_OPTIONS.map(opt => {
                        const active = (traitsDraft.weaponProficiencies || []).includes(opt.id);
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => toggleDraftArray("weaponProficiencies", opt.id)}
                            className={cn(
                              "py-1.5 px-1.5 rounded-full text-[11px] font-bold border transition-all outline-none text-center",
                              active
                                ? "bg-sky-500/20 border-sky-400 text-sky-600 dark:text-sky-300"
                                : "bg-white dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-mirage-500"
                            )}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex items-center bg-white dark:bg-mirage-900 rounded-full border border-mirage-200 dark:border-mirage-800 px-3 h-8 gap-2">
                      <span className="text-[10px] font-black text-mirage-400 shrink-0">特定武器</span>
                      <input
                        type="text"
                        value={traitsDraft.customWeaponProficiencies || ""}
                        onChange={e =>
                          setTraitsDraft({
                            ...traitsDraft,
                            customWeaponProficiencies: e.target.value,
                            proficienciesConfigured: true
                          })
                        }
                        placeholder="長劍、手弩、火槍"
                        className="flex-1 min-w-0 bg-transparent text-xs font-bold outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5 pt-2 border-t border-mirage-200 dark:border-mirage-800">
                    <span className="text-[11px] font-black text-indigo-400">護甲與盾牌熟練</span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {ARMOR_PROF_OPTIONS.map(opt => {
                        const active = (traitsDraft.armorProficiencies || []).includes(opt.id);
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => toggleDraftArray("armorProficiencies", opt.id)}
                            className={cn(
                              "py-1.5 px-1.5 rounded-full text-[11px] font-bold border transition-all outline-none text-center",
                              active
                                ? "bg-indigo-500/20 border-indigo-400 text-indigo-600 dark:text-indigo-300"
                                : "bg-white dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-mirage-500"
                            )}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5 pt-2 border-t border-mirage-200 dark:border-mirage-800">
                    <span className="text-[11px] font-black text-amber-400">工具熟練</span>
                    <div className="flex flex-wrap gap-1.5">
                      {TOOL_PROF_OPTIONS.map(tool => {
                        const active = (traitsDraft.toolProficiencies || []).includes(tool.id);
                        return (
                          <button
                            key={tool.id}
                            type="button"
                            onClick={() => toggleDraftArray("toolProficiencies", tool.id)}
                            className={cn(
                              "px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all outline-none",
                              active
                                ? "bg-amber-500/20 border-amber-400 text-amber-600 dark:text-amber-300"
                                : "bg-white dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-mirage-400"
                            )}
                          >
                            {tool.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5 pt-2 border-t border-mirage-200 dark:border-mirage-800">
                    <span className="text-[11px] font-black text-emerald-400">語言</span>
                    <div className="flex items-center bg-white dark:bg-mirage-900 rounded-full border border-mirage-200 dark:border-mirage-800 px-3 h-8">
                      <input
                        type="text"
                        value={traitsDraft.languages || ""}
                        onChange={e =>
                          setTraitsDraft({ ...traitsDraft, languages: e.target.value })
                        }
                        placeholder="以頓號分隔"
                        className="flex-1 min-w-0 bg-transparent text-xs font-bold outline-none"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {QUICK_LANGUAGES.map(lang => {
                        const active = (traitsDraft.languages || "").includes(lang);
                        return (
                          <button
                            key={lang}
                            type="button"
                            onClick={() => toggleQuickLanguage(lang)}
                            className={cn(
                              "px-2 py-0.5 rounded-full text-[10.5px] font-bold border transition-all outline-none",
                              active
                                ? "bg-emerald-500/20 border-emerald-400 text-emerald-600 dark:text-emerald-300"
                                : "bg-white dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-mirage-400"
                            )}
                          >
                            {lang}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1 pt-2 border-t border-mirage-200 dark:border-mirage-800 pb-4">
                    <span className="text-[11px] font-black text-mirage-400">其他熟練備註</span>
                    <div className="flex items-center bg-white dark:bg-mirage-900 rounded-full border border-mirage-200 dark:border-mirage-800 px-3 h-8">
                      <input
                        type="text"
                        value={traitsDraft.proficiencies || ""}
                        onChange={e =>
                          setTraitsDraft({ ...traitsDraft, proficiencies: e.target.value })
                        }
                        placeholder="載具或其他特殊裝備"
                        className="flex-1 min-w-0 bg-transparent text-xs font-bold outline-none"
                      />
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="shrink-0 px-4 py-3 bg-white dark:bg-mirage-900 border-t border-mirage-200 dark:border-mirage-800 flex justify-end gap-2">
              <Button
                variant="ghost"
                className="rounded-full text-xs font-bold h-8 px-4 text-mirage-500"
                onClick={() => {
                  playClickSound();
                  setTraitsModalOpen(false);
                }}
              >
                取消
              </Button>
              <Button
                style={{ backgroundColor: "#bb99ff", color: "#0f172a" }}
                className="rounded-full text-xs font-black h-8 px-6 border-none"
                onClick={handleSaveTraits}
              >
                <CheckIcon className="size-3.5 mr-1" /> 儲存
              </Button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}