// File: src/characterSheet/ActionWorkshopModal.tsx
import { useState, useEffect, useRef, useDeferredValue } from "react";
import OBR from "@owlbear-rodeo/sdk";
import {
  Cross2Icon,
  QuestionMarkCircledIcon,
  PlusIcon,
  TrashIcon,
  UploadIcon,
  ImageIcon,
  CheckIcon,
  BackpackIcon,
  LayersIcon,
  Pencil1Icon
} from "@radix-ui/react-icons";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { parseItems, DEFAULT_ACTIONS } from "@/metadataHelpers/itemMetadataHelpers";
import Token, {
  CustomAction,
  ActionSubMode,
  InventoryItem,
  PassiveBonusRule,
  BonusTargetType,
  FormSwitchConfig,
  FormActionEntry,
  CharacterTraitsConfig
} from "@/metadataHelpers/TokenType";
import { getPluginId, PLUGIN_METADATA_ID } from "@/getPluginId";
import {
  CampaignSettings,
  DEFAULT_CAMPAIGN_SETTINGS,
  parseCampaignSettings
} from "@/metadataHelpers/settingMetadataHelpers";
import { getPluginMetadata } from "@/metadataHelpers/metadataHelpers";
import {
  ACTION_ORDER_METADATA_ID,
  DELETED_DEFAULTS_METADATA_ID
} from "@/metadataHelpers/itemMetadataIds";
import {
  ABILITY_NAMES,
  ACTION_TYPE_LABELS,
  DAMAGE_TYPES,
  SKILLS_INFO,
  WEAPON_CATEGORIES,
  COMBAT_MASTERIES,
  BONUS_TARGET_LABELS,
  CONDITIONS_2024,
  AOE_SHAPES,
  checkWeaponProficiency,
  parseItemToActionSuggestions
} from "@/constants/dndSettings";
import { getAbilityModifier, getProficiencyBonus, formatModifier } from "@/dndCalculations";
import {
  INVENTORY_CATEGORIES,
  playClickSound,
  getTypeBadge,
  getActionForms,
  ActionDetailContent,
  computeLevelBonus,
  computeSubModeStats,
  FORM_VISUAL_THEMES,
  getFormVisualTheme,
  getRuleRollMode,
  formatTargetDcInfo,
  HitBadgeIcon,
  DamageBadgeIcon,
  HealBadgeIcon,
  ShieldBadgeIcon,
  EyeVisionIcon,
  SpeedBootIcon,
  ResistShieldIcon,
  VulnerableCrackIcon,
  ImmunityStarIcon,
  ConditionBanIcon,
  CardPreviewIcon,
  ModalPreviewIcon,
  MorphIcon,
  upsertCompactMetadataItem,
  EmbersSelector,
  removeCompactMetadataItem,
  UnifiedRestMode,
  UNIFIED_REST_MODE_OPTIONS,
  getUnifiedRestMode,
  buildRestFieldsForMode
} from "./SheetComponents";
import {
  CroppedImage,
  ImageCropper,
  DEFAULT_IMAGE_CROP,
  compressImageFile
} from "./ImageCropper";
import { stripRichTextFormatting } from "./RichTextSystem";
import RichTextEditorModal, { RichTextEditTrigger } from "./RichTextEditorModal";

const DEFAULT_HELP_TEXT =
  "游標移至問號圖標可檢視規則指引；點擊右側「排版編輯」可開啟寬版排版與關鍵詞編輯器。";

const BONUS_CATEGORY_GROUPS: Record<
  "combat" | "defense" | "save" | "skill",
  { label: string; targets: BonusTargetType[] }
> = {
  combat: {
    label: "戰鬥",
    targets: ["melee_hit", "ranged_hit", "all_hit", "melee_damage", "ranged_damage", "all_damage"]
  },
  defense: {
    label: "防禦",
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

function createBlankForm(name: string = "新型態"): FormSwitchConfig {
  return {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    formName: name,
    formTheme: "default",
    tokenImageUrl: "",
    tokenScale: 0,
    tempHpMode: "fixed",
    tempHp: 0,
    tempHpMult: 1,
    tempHpDice: "2d8",
    clearTempHpOnExit: true,
    acMode: "none",
    acValue: 15,
    darkvision: 0,
    blindsight: 0,
    tremorsense: 0,
    truesight: 0,
    overrideStr: 0,
    overrideDex: 0,
    overrideCon: 0,
    overrideInt: 0,
    overrideWis: 0,
    overrideCha: 0,
    speedNote: "",
    immunities: [],
    resistances: [],
    vulnerabilities: [],
    conditionImmunities: [],
    extraActions: []
  };
}

function createBlankAction(defaultTag: string = "一般"): CustomAction {
  const safeTag = defaultTag && defaultTag !== "基礎" ? defaultTag : "一般";
  return {
    id: "",
    name: "",
    type: "action",
    tag: safeTag,
    isHidden: false,
    hasRestTracker: false,
    restType: "short",
    restMaxMode: "fixed",
    restMax: 1,
    restCurrent: 1,
    rechargeRange: "",
    weaponStat: "str",
    attackType: "melee",
    weaponCategory: "none",
    weaponMastery: "none",
    weaponRange: "",
    range: "",
    areaShape: "none",
    areaSize: "",
    duration: "",
    isConcentration: false,
    isProficient: true,
    addModToDamage: true,
    damageDice: "1d8",
    damageType: "none",
    targetEffect: "damage",
    levelBonusMode: "none",
    extraModes: [],
    description: "",
    flatBonus: 0,
    bonusTarget: "both",
    hasHit: false,
    hasDamage: false,
    hasSaveDc: false,
    saveKind: "save",
    saveAbility: "dex",
    saveSkill: "perception",
    saveDcMode: "formula",
    saveDcAbility: "str",
    saveDcFixed: 13,
    saveHalfOnSuccess: true,
    appliedConditions: [],
    linkedInventoryId: "",
    isPassiveActive: true,
    passiveBonuses: [],
    hasFormSwitch: false,
    isFormActive: false,
    activeFormId: "",
    formConfigs: []
  };
}

const SparkTabIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
  </svg>
);

export default function ActionWorkshopModal({
  tokenId,
  actionId,
  defaultTag,
  initialMode
}: {
  tokenId: string;
  actionId?: string | null;
  defaultTag?: string | null;
  initialMode?: string | null;
}) {
  const [token, setToken] = useState<Token | null>(null);
  const [role, setRole] = useState<"GM" | "PLAYER">("PLAYER");
  const [campaignSettings, setCampaignSettings] = useState<CampaignSettings>(
    DEFAULT_CAMPAIGN_SETTINGS
  );
  const [leftPaneMode, setLeftPaneMode] = useState<"manage" | "library">(
    initialMode === "library" ? "library" : "manage"
  );
  const [formCondPickerOpen, setFormCondPickerOpen] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() =>
    JSON.stringify(createBlankAction(defaultTag || "一般"))
  );
  const [pendingSwitchId, setPendingSwitchId] = useState<string | null>(null);
  const [invCatFilter, setInvCatFilter] = useState<string>("all");
  const [tagFilter, setTagFilter] = useState<string>("all");
  const [previewMode, setPreviewMode] = useState<"card" | "modal">("modal");
  const lastTokenHashRef = useRef<string>("");
  const [activeHelpText, setActiveHelpText] = useState<string>(DEFAULT_HELP_TEXT);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [openSection, setOpenSection] = useState<"combat" | "bonuses" | "forms" | "image">("combat");
  const [selectedInvItem, setSelectedInvItem] = useState<InventoryItem | null>(null);
  const [autoDetectNotes, setAutoDetectNotes] = useState<string[]>([]);
  const [initialized, setInitialized] = useState(false);

  const [conditionPickerOpen, setConditionPickerOpen] = useState(false);
  const [editingFormModal, setEditingFormModal] = useState<FormSwitchConfig | null>(null);
  const [resVulPickerOpen, setResVulPickerOpen] = useState(false);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [richEditorOpen, setRichEditorOpen] = useState(false);

  const [form, setForm] = useState<CustomAction>(() => createBlankAction(defaultTag || "一般"));
  const deferredForm = useDeferredValue(form);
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

  const loadActionIntoEditor = (act: CustomAction, invList: InventoryItem[]) => {
    const blank = createBlankAction(act.tag || "一般");
    const normalizedForms = getActionForms(act);
    const loadedState: CustomAction = {
      ...blank,
      ...act,
      weaponCategory: act.weaponCategory || "none",
      weaponMastery: act.weaponMastery || "none",
      saveKind: act.saveKind || "save",
      saveSkill: act.saveSkill || "perception",
      targetEffect: act.targetEffect || "damage",
      levelBonusMode: act.levelBonusMode || "none",
      extraModes: Array.isArray(act.extraModes) ? act.extraModes : [],
      range: act.range || act.weaponRange || "",
      areaShape: act.areaShape || "none",
      areaSize: act.areaSize || "",
      duration: act.duration || "",
      isConcentration: Boolean(act.isConcentration),
      appliedConditions: act.appliedConditions || [],
      passiveBonuses: act.passiveBonuses || [],
      formConfigs: normalizedForms,
      hasHit: act.hasHit ?? act.isWeapon ?? false,
      hasDamage: act.hasDamage ?? act.isWeapon ?? false
    };
    setForm(loadedState);
    setSavedSnapshot(JSON.stringify(loadedState));
    setPendingSwitchId(null);
    if (act.linkedInventoryId) {
      const found = invList.find(i => i.id === act.linkedInventoryId) || null;
      setSelectedInvItem(found);
    } else {
      setSelectedInvItem(null);
    }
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
        lastTokenHashRef.current = JSON.stringify(items[0].metadata || {});
        const parsed = parseItems(items)[0];
        setToken(parsed);

        if (!initialized) {
          if (actionId) {
            const allActions = [...DEFAULT_ACTIONS, ...parsed.actions];
            const existing = allActions.find(a => a.id === actionId);
            if (existing) {
              loadActionIntoEditor(existing, parsed.inventory || []);
            }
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
        const nextHash = JSON.stringify(found.metadata || {});
        if (nextHash !== lastTokenHashRef.current) {
          lastTokenHashRef.current = nextHash;
          setToken(parseItems([found])[0]);
        }
      }
    });

    return () => {
      isMounted = false;
      unsubRoom();
      unsub();
    };
  }, [tokenId, actionId, initialized]);

  if (!token) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-mirage-950 text-white text-xs font-bold">
        載入中...
      </div>
    );
  }

  const rawMeta = (token.item.metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};
  const characterTraits: CharacterTraitsConfig = rawMeta.characterTraits || {};
  const canEditEmbers = role === "GM" || campaignSettings.allowPlayerEmbers;
  const inventory = token.inventory || [];
  const manageableActions = token.actions.filter(
    a => !a.id.startsWith("basic-") && (a.tag || "") !== "基礎"
  );
  const existingTags = Array.from(
    new Set(["一般", ...manageableActions.map(a => a.tag || "一般")])
  ).filter(t => Boolean(t) && t !== "基礎");

  const linkedInvIds = new Set(
    manageableActions.map(a => a.linkedInventoryId).filter(Boolean)
  );

  const activeInvCategories = INVENTORY_CATEGORIES.filter(cat =>
    inventory.some(i => (i.category || "other") === cat.id)
  );

  const handleImportFromInventoryItem = (item: InventoryItem) => {
    playClickSound();
    setSelectedInvItem(item);
    const parsed = parseItemToActionSuggestions(item.name, item.description || "");
    const notes = [...parsed.notes];

    const autoProf = checkWeaponProficiency(
      characterTraits,
      parsed.weaponCategory,
      item.name
    );
    if (autoProf === true) notes.push("符合角色武器熟練");
    else if (autoProf === false) notes.push("未具此類武器熟練");

    setAutoDetectNotes(notes);

    setForm(prev => ({
      ...createBlankAction(prev.tag && prev.tag !== "基礎" ? prev.tag : "武器"),
      name: item.name,
      description: item.description || "",
      imageUrl: item.imageUrl || "",
      imageCrop: item.imageCrop || { ...DEFAULT_IMAGE_CROP },
      linkedInventoryId: item.id,
      weaponCategory: parsed.weaponCategory,
      attackType: parsed.attackType,
      weaponStat: parsed.weaponStat,
      isProficient: autoProf !== null ? autoProf : true,
      damageDice: parsed.damageDice || "1d6",
      damageType: parsed.damageType,
      weaponMastery: parsed.weaponMastery,
      weaponRange: parsed.weaponRange,
      range: parsed.weaponRange || "",
      flatBonus: parsed.flatBonus,
      hasHit: parsed.hasHit,
      hasDamage: parsed.hasDamage,
      targetEffect:
        parsed.targetEffect === "heal" || parsed.targetEffect === "temp_hp"
          ? parsed.targetEffect
          : "damage"
    }));

    setOpenSection("combat");
    triggerToast(`已帶入「${item.name}」`);
  };

  const handleQuickReclassify = async (targetAct: CustomAction, nextTag: string) => {
    playClickSound();
    const updatedAct: CustomAction = { ...targetAct, tag: nextTag };
    const actionsKey = getPluginId("actions");
    await OBR.scene.items.updateItems([tokenId], items => {
      if (items.length === 0) return;
      upsertCompactMetadataItem(items[0].metadata, actionsKey, updatedAct);
    });

    if (form.id === targetAct.id) {
      setForm(prev => ({ ...prev, tag: nextTag }));
    }
    triggerToast(`已移至「${nextTag}」`);
  };

  const handleDeleteActionFromOrganizer = async (targetAct: CustomAction) => {
    const actionsKey = getPluginId("actions");
    await OBR.scene.items.updateItems([tokenId], items => {
      if (items.length === 0) return;
      const item = items[0] as any;
      const meta = (item.metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};

      if (targetAct.isFormActive && meta.formImageBackup) {
        if (meta.formImageBackup.image) item.image = { ...meta.formImageBackup.image };
        if (meta.formImageBackup.grid) item.grid = { ...meta.formImageBackup.grid };
        delete meta.formImageBackup;
        item.metadata[PLUGIN_METADATA_ID] = meta;
      }

      removeCompactMetadataItem(item.metadata, actionsKey, targetAct.id);
    });

    if (form.id === targetAct.id) {
      const nextBlank = createBlankAction(tagFilter === "all" ? "一般" : tagFilter);
      setForm(nextBlank);
      setSavedSnapshot(JSON.stringify(nextBlank));
    }
    triggerToast(`已刪除「${targetAct.name}」`);
  };

  const handleSaveWorkshop = async (keepOpenForNext: boolean) => {
    if (!form.name.trim()) return;
    playClickSound();

    const isReplacingBasic = Boolean(form.id && form.id.startsWith("basic-"));
    const finalId =
      form.id && !isReplacingBasic
        ? form.id
        : Date.now().toString() + Math.random().toString(36).substring(2, 7);

    const safeTag = form.tag.trim() && form.tag.trim() !== "基礎" ? form.tag.trim() : "一般";
    const normalizedForms = form.formConfigs || [];
    const finalAction: CustomAction = {
      ...form,
      id: finalId,
      name: form.name.trim(),
      tag: safeTag,
      weaponRange: form.range || form.weaponRange || "",
      hasFormSwitch: normalizedForms.length > 0,
      formConfigs: normalizedForms,
      formConfig: normalizedForms[0]
    };

    const actionsKey = getPluginId("actions");

    await OBR.scene.items.updateItems([tokenId], items => {
      if (items.length === 0) return;
      const item = items[0];
      const meta = (item.metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};

      if (isReplacingBasic && form.id) {
        const delList = Array.isArray(meta[DELETED_DEFAULTS_METADATA_ID])
          ? [...meta[DELETED_DEFAULTS_METADATA_ID]]
          : [];
        if (!delList.includes(form.id)) delList.push(form.id);
        meta[DELETED_DEFAULTS_METADATA_ID] = delList;
      }

      const orderList = Array.isArray(meta[ACTION_ORDER_METADATA_ID])
        ? [...meta[ACTION_ORDER_METADATA_ID]]
        : [];
      if (!orderList.includes(finalId)) orderList.push(finalId);
      meta[ACTION_ORDER_METADATA_ID] = orderList;
      item.metadata[PLUGIN_METADATA_ID] = meta;

      upsertCompactMetadataItem(item.metadata, actionsKey, finalAction);
    });

    if (keepOpenForNext) {
      const nextBlank = createBlankAction(safeTag);
      setSelectedInvItem(null);
      setAutoDetectNotes([]);
      setForm(nextBlank);
      setSavedSnapshot(JSON.stringify(nextBlank));
      triggerToast(`已儲存「${finalAction.name}」`);
    } else {
      await OBR.modal.close("com.yourname.character-sheet-extension/action-workshop");
    }
  };

  const handleAddCategorizedBonus = (groupKey: "combat" | "defense" | "save" | "skill") => {
    playClickSound();
    const defaultTarget = BONUS_CATEGORY_GROUPS[groupKey].targets[0];
    const newRule: PassiveBonusRule = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      target: defaultTarget,
      skillKey: "perception",
      value: defaultTarget === "darkvision" ? 60 : 1,
      extraDice: "",
      grantAdvantage: false,
      rollMode: "none"
    };
    setForm(prev => ({
      ...prev,
      passiveBonuses: [...(prev.passiveBonuses || []), newRule]
    }));
  };

  const handleCycleBonusRollMode = (rIdx: number, rule: PassiveBonusRule) => {
    playClickSound();
    const curMode = getRuleRollMode(rule);
    const nextMode: "none" | "advantage" | "disadvantage" =
      curMode === "none" ? "advantage" : curMode === "advantage" ? "disadvantage" : "none";
    const next = [...(form.passiveBonuses || [])];
    next[rIdx] = {
      ...rule,
      rollMode: nextMode,
      grantAdvantage: nextMode === "advantage"
    };
    setForm({ ...form, passiveBonuses: next });
  };

  const handleAddExtraMode = (modeKind: "alt" | "extra") => {
    playClickSound();
    const newMode: ActionSubMode = {
      id: `sub_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      label: modeKind === "alt" ? "雙手" : "附加",
      modeKind,
      effectKind: "damage",
      hasHit: false,
      weaponStat: modeKind === "alt" ? (form.weaponStat || "str") : "none",
      isProficient: form.isProficient,
      addModToDamage: modeKind === "alt",
      levelBonusMode: "none",
      dice: modeKind === "alt" ? "1d10" : "1d6",
      flatBonus: 0,
      damageType: modeKind === "alt" ? (form.damageType || "slashing") : "fire",
      note: ""
    };
    setForm(prev => ({
      ...prev,
      extraModes: [...(prev.extraModes || []), newMode]
    }));
  };

  const handleSaveSubForm = () => {
    if (!editingFormModal) return;
    playClickSound();
    const savedForm: FormSwitchConfig = {
      ...editingFormModal,
      id: editingFormModal.id || Date.now().toString(36),
      formName: (editingFormModal.formName || "").trim() || "未命名型態",
      formTheme: editingFormModal.formTheme || "default"
    };
    setForm(prev => {
      const list = prev.formConfigs || [];
      const exists = list.some(f => f.id === savedForm.id);
      const nextList = exists
        ? list.map(f => (f.id === savedForm.id ? savedForm : f))
        : [...list, savedForm];
      return {
        ...prev,
        hasFormSwitch: true,
        formConfigs: nextList,
        formConfig: nextList[0]
      };
    });
    setEditingFormModal(null);
    setResVulPickerOpen(false);
    setFormCondPickerOpen(false);
  };

  const cycleFormDamageAffinity = (dmgKey: string) => {
    if (!editingFormModal) return;
    playClickSound();
    const res = editingFormModal.resistances || [];
    const imm = editingFormModal.immunities || [];
    const vul = editingFormModal.vulnerabilities || [];

    if (res.includes(dmgKey)) {
      setEditingFormModal({
        ...editingFormModal,
        resistances: res.filter(r => r !== dmgKey),
        immunities: [...imm, dmgKey]
      });
    } else if (imm.includes(dmgKey)) {
      setEditingFormModal({
        ...editingFormModal,
        immunities: imm.filter(i => i !== dmgKey),
        vulnerabilities: [...vul, dmgKey]
      });
    } else if (vul.includes(dmgKey)) {
      setEditingFormModal({
        ...editingFormModal,
        vulnerabilities: vul.filter(v => v !== dmgKey)
      });
    } else {
      setEditingFormModal({
        ...editingFormModal,
        resistances: [...res, dmgKey]
      });
    }
  };

  const toggleFormConditionImmunity = (cid: string) => {
    if (!editingFormModal) return;
    playClickSound();
    const cur = editingFormModal.conditionImmunities || [];
    const next = cur.includes(cid) ? cur.filter(c => c !== cid) : [...cur, cid];
    setEditingFormModal({ ...editingFormModal, conditionImmunities: next });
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
      onClick={() => {
        playClickSound();
        setActiveHelpText(topic);
      }}
      className="inline-flex items-center justify-center ml-1 text-mirage-400 hover:text-[#bb99ff] transition-colors outline-none shrink-0"
    >
      <QuestionMarkCircledIcon className="size-3.5" />
    </button>
  );

  // Live preview calculations
  const charLevel = token.level || 1;
  const profBonus = getProficiencyBonus(charLevel);
  const effectKind =
    form.targetEffect === "heal" || form.targetEffect === "temp_hp" ? form.targetEffect : "damage";
  let abilityMod = 0;
  if (form.weaponStat === "finesse") {
    abilityMod = Math.max(
      getAbilityModifier(token.abilities.str),
      getAbilityModifier(token.abilities.dex)
    );
  } else if (form.weaponStat && form.weaponStat !== "none") {
    abilityMod = getAbilityModifier(token.abilities[form.weaponStat] || 10);
  }

  const levelBonus = computeLevelBonus(form.levelBonusMode, charLevel);
  const isBothOrHit = !form.bonusTarget || form.bonusTarget === "both" || form.bonusTarget === "hit";
  const isBothOrDmg = !form.bonusTarget || form.bonusTarget === "both" || form.bonusTarget === "damage";
  const hitTotal =
    (form.weaponStat === "none" ? 0 : abilityMod) +
    (form.isProficient ? profBonus : 0) +
    (isBothOrHit ? Number(form.flatBonus || 0) : 0);
  const dmgFlat =
    (form.weaponStat === "none" || form.addModToDamage === false ? 0 : abilityMod) +
    (isBothOrDmg ? Number(form.flatBonus || 0) : 0) +
    levelBonus;
  const rawDice = (form.damageDice || "").trim();
  const dmgPreview = rawDice
    ? `${rawDice}${dmgFlat !== 0 ? formatModifier(dmgFlat) : ""}`
    : dmgFlat !== 0
    ? `${dmgFlat}`
    : "1d6";
  const masteryInfo = COMBAT_MASTERIES[form.weaponMastery || "none"];
  const toppleDc = 8 + abilityMod + profBonus;

  let previewSaveDc = 0;
  if (form.hasSaveDc) {
    previewSaveDc =
      form.saveDcMode === "fixed"
        ? Number(form.saveDcFixed) || 12
        : 8 + profBonus + getAbilityModifier(token.abilities[form.saveDcAbility || "str"] || 10);
  }

  const effectMode =
    form.hasHit && form.hasDamage
      ? "both"
      : form.hasHit
      ? "attack"
      : form.hasDamage
      ? "damage"
      : "none";

  const weaponProfMatch = checkWeaponProficiency(
    characterTraits,
    form.weaponCategory,
    form.name
  );

  const filteredManageActions = manageableActions.filter(a =>
    tagFilter === "all" ? true : (a.tag || "一般") === tagFilter
  );

  const formList = form.formConfigs || [];
  const extraModes = form.extraModes || [];
  const isDirty = JSON.stringify(form) !== savedSnapshot;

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
          } catch {
            // Ignore compression failure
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

      {/* Compact Top Header */}
      <div className="shrink-0 px-4 py-2.5 bg-white dark:bg-mirage-900 border-b border-mirage-200 dark:border-mirage-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-sm sm:text-base font-black shrink-0">動作設定工坊</h2>
          <span className="text-xs font-bold text-[#bb99ff] bg-[#bb99ff]/15 px-2.5 py-0.5 rounded-full truncate">
            {form.id ? form.name || "未命名" : "新增項目"}
          </span>
          {isDirty && (
            <span className="text-[10.5px] font-black text-amber-400 bg-amber-500/15 border border-amber-400/35 px-2 py-0.5 rounded-full shrink-0">
              未儲存
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            playClickSound();
            OBR.modal.close("com.yourname.character-sheet-extension/action-workshop");
          }}
          aria-label="關閉"
          className="w-8 h-8 rounded-full bg-mirage-100 dark:bg-mirage-800 hover:bg-rose-500 hover:text-white flex items-center justify-center transition-colors outline-none shrink-0"
        >
          <Cross2Icon className="size-4" />
        </button>
      </div>

      {/* Golden-Ratio 3-Column Workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-[215px_minmax(0,1fr)_285px] lg:grid-cols-[235px_minmax(0,1fr)_315px] divide-x divide-mirage-200 dark:divide-mirage-800 overflow-hidden">
        {/* LEFT COLUMN */}
        <div className="h-full min-h-0 flex flex-col p-2.5 bg-mirage-100/50 dark:bg-mirage-900/40 gap-2 overflow-hidden">
          <div className="flex bg-mirage-200/70 dark:bg-mirage-950 p-0.5 rounded-full shrink-0">
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setLeftPaneMode("manage");
              }}
              className={cn(
                "flex-1 py-1 text-[11px] font-bold rounded-full transition-all outline-none flex items-center justify-center gap-1",
                leftPaneMode === "manage"
                  ? "bg-white dark:bg-mirage-800 text-[#bb99ff] shadow-sm"
                  : "text-mirage-500"
              )}
            >
              <LayersIcon className="size-3" /> 分類
            </button>
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setLeftPaneMode("library");
              }}
              className={cn(
                "flex-1 py-1 text-[11px] font-bold rounded-full transition-all outline-none flex items-center justify-center gap-1",
                leftPaneMode === "library"
                  ? "bg-white dark:bg-mirage-800 text-[#bb99ff] shadow-sm"
                  : "text-mirage-500"
              )}
            >
              <BackpackIcon className="size-3" /> 背包
            </button>
          </div>

          {leftPaneMode === "manage" ? (
            <>
              <div className="flex items-center gap-1 shrink-0">
                <Select
                  value={tagFilter}
                  onValueChange={v => {
                    playClickSound();
                    setTagFilter(v);
                  }}
                >
                  <SelectTrigger className="h-7 flex-1 rounded-full bg-white dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 text-[11px] font-bold px-2.5">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper" className="z-[9999] rounded-2xl">
                    <SelectItem value="all" className="rounded-xl text-xs font-bold">
                      全部 ({manageableActions.length})
                    </SelectItem>
                    {existingTags.map(t => (
                      <SelectItem key={t} value={t} className="rounded-xl text-xs font-bold">
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setSelectedInvItem(null);
                    setAutoDetectNotes([]);
                    const blank = createBlankAction(tagFilter === "all" ? "一般" : tagFilter);
                    setForm(blank);
                    setSavedSnapshot(JSON.stringify(blank));
                  }}
                  title="新增項目"
                  className="w-7 h-7 rounded-full bg-[#bb99ff] text-slate-950 shrink-0 hover:opacity-90 outline-none flex items-center justify-center"
                >
                  <PlusIcon className="size-3.5" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto editor-scrollbar [scrollbar-gutter:stable] flex flex-col gap-1.5 pr-0.5">
                {filteredManageActions.length === 0 ? (
                  <div className="text-center text-xs font-bold text-mirage-400 py-8">
                    尚無項目
                  </div>
                ) : (
                  filteredManageActions.map(act => {
                    const isCurrent = form.id === act.id;
                    const delKey = `org-${act.id}`;
                    const isConfirming = confirmDeleteKey === delKey;
                    return (
                      <div
                        key={act.id}
                        onClick={() => {
                          if (isDirty && form.id !== act.id && pendingSwitchId !== act.id) {
                            playClickSound();
                            setPendingSwitchId(act.id);
                            triggerToast("尚未儲存，再點一次切換");
                            return;
                          }
                          playClickSound();
                          loadActionIntoEditor(act, inventory);
                        }}
                        className={cn(
                          "p-2 rounded-2xl border cursor-pointer transition-all flex flex-col gap-1",
                          isCurrent
                            ? "bg-[#bb99ff]/15 border-[#bb99ff]"
                            : "bg-white dark:bg-mirage-950 border-mirage-200/70 dark:border-mirage-800/70 hover:border-mirage-400"
                        )}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-black truncate">{act.name}</span>
                          <span className={cn("text-[9.5px] font-bold px-1.5 py-0.2 rounded-full shrink-0", getTypeBadge(act.type))}>
                            {(ACTION_TYPE_LABELS[act.type] || act.type).slice(0, 2)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-1">
                          <div onClick={e => e.stopPropagation()} className="min-w-0 flex-1">
                            <Select
                              value={act.tag || "一般"}
                              onValueChange={val => handleQuickReclassify(act, val)}
                            >
                              <SelectTrigger className="h-5 w-full rounded-full bg-mirage-100 dark:bg-mirage-900 border-none text-[10px] font-bold px-2">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent position="popper" className="z-[9999] rounded-xl">
                                {existingTags.map(t => (
                                  <SelectItem key={t} value={t} className="text-xs rounded-lg">
                                    {t}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          <button
                            type="button"
                            onClick={e => {
                              e.stopPropagation();
                              confirmOrRunDelete(delKey, () =>
                                handleDeleteActionFromOrganizer(act)
                              );
                            }}
                            aria-label="刪除"
                            className={cn(
                              "p-1 rounded-full outline-none transition-colors shrink-0",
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
                    "py-0.5 px-2 rounded-full text-[10.5px] font-bold border transition-all outline-none",
                    invCatFilter === "all"
                      ? "bg-[#bb99ff]/20 border-[#bb99ff] text-[#bb99ff]"
                      : "bg-white dark:bg-mirage-950 border-transparent text-mirage-500"
                  )}
                >
                  全部 {inventory.length}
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
                      "py-0.5 px-2 rounded-full text-[10.5px] font-bold border transition-all outline-none",
                      invCatFilter === cat.id
                        ? "bg-[#bb99ff]/20 border-[#bb99ff] text-[#bb99ff]"
                        : "bg-white dark:bg-mirage-950 border-transparent text-mirage-500"
                    )}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto editor-scrollbar [scrollbar-gutter:stable] flex flex-col gap-2 pr-0.5">
                {inventory.length === 0 ? (
                  <div className="text-center text-xs font-bold text-mirage-400 py-8">
                    背包空空如也
                  </div>
                ) : (
                  INVENTORY_CATEGORIES.filter(cat =>
                    invCatFilter === "all" ? true : cat.id === invCatFilter
                  ).map(cat => {
                    const catItems = inventory.filter(i => (i.category || "other") === cat.id);
                    if (catItems.length === 0) return null;
                    return (
                      <div key={cat.id} className="flex flex-col gap-1">
                        <span className="text-[10px] font-black text-[#bb99ff] px-1">
                          {cat.name}
                        </span>
                        {catItems.map(invItem => {
                          const isLinked = linkedInvIds.has(invItem.id);
                          return (
                            <button
                              key={invItem.id}
                              type="button"
                              onClick={() => handleImportFromInventoryItem(invItem)}
                              className="p-2 rounded-2xl bg-white dark:bg-mirage-950 border border-mirage-200/70 dark:border-mirage-800/70 hover:border-[#bb99ff] text-left transition-all flex items-center gap-2 outline-none"
                            >
                              {invItem.imageUrl ? (
                                <CroppedImage
                                  src={invItem.imageUrl}
                                  alt={invItem.name}
                                  crop={invItem.imageCrop}
                                  containerClassName="w-7 h-7 rounded-lg shrink-0 bg-black/25"
                                />
                              ) : (
                                <div className="w-7 h-7 rounded-lg bg-mirage-100 dark:bg-mirage-800 flex items-center justify-center shrink-0">
                                  <BackpackIcon className="size-3.5 text-mirage-400" />
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-1">
                                  <span className="text-[11.5px] font-black truncate">{invItem.name}</span>
                                  {isLinked && (
                                    <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" title="已連結" />
                                  )}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>

        {/* CENTER COLUMN: Fixed Top Controls + Clean 4 Tabs */}
        <div className="h-full min-h-0 flex flex-col p-3 gap-2.5 overflow-hidden">
          {selectedInvItem && (
            <div className="px-3 py-1.5 rounded-2xl bg-[#bb99ff]/10 border border-[#bb99ff]/30 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                <span className="text-[11px] font-black text-[#bb99ff] truncate">
                  連結：{selectedInvItem.name}
                </span>
                {autoDetectNotes.slice(0, 3).map((note, idx) => (
                  <span
                    key={idx}
                    className="px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-400 text-[10px] font-bold"
                  >
                    {note}
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setSelectedInvItem(null);
                }}
                className="text-mirage-400 hover:text-white outline-none shrink-0"
              >
                <Cross2Icon className="size-3" />
              </button>
            </div>
          )}

          {/* Fixed Identity Capsule */}
          <div className="p-2.5 rounded-3xl bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 flex flex-col gap-2 shrink-0 shadow-sm">
            <div className="flex items-center gap-1.5">
              <div className="flex-1 flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 h-8 px-3 gap-1.5">
                <span className="text-[10px] font-black text-mirage-400 shrink-0">名稱</span>
                <input
                  type="text"
                  value={form.name}
                  onChange={e => setForm({ ...form, name: e.target.value })}
                  placeholder="動作或能力名稱..."
                  className="flex-1 min-w-0 bg-transparent text-xs font-black outline-none"
                />
              </div>

              <Select
                value={form.type}
                onValueChange={(v: any) => {
                  playClickSound();
                  setForm({ ...form, type: v });
                }}
              >
                <SelectTrigger className="w-24 h-8 rounded-full bg-mirage-50 dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 text-xs font-bold px-2.5">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper" className="z-[9999] rounded-2xl">
                  {Object.entries(ACTION_TYPE_LABELS).map(([k, v]) => (
                    <SelectItem key={k} value={k} className="text-xs rounded-xl">
                      {v}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-1.5">
              <div className="flex-1 min-w-[120px] flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 h-7 px-3 gap-1.5">
                <span className="text-[10px] font-black text-mirage-400 shrink-0">分類</span>
                <input
                  type="text"
                  value={form.tag}
                  onChange={e => setForm({ ...form, tag: e.target.value })}
                  placeholder="標籤"
                  className="flex-1 min-w-0 bg-transparent text-xs font-bold outline-none"
                />
                <Select
                  value={existingTags.includes(form.tag) ? form.tag : "一般"}
                  onValueChange={v => {
                    playClickSound();
                    setForm({ ...form, tag: v });
                  }}
                >
                  <SelectTrigger className="w-4 h-4 p-0 border-none bg-transparent shadow-none" />
                  <SelectContent position="popper" className="z-[9999] rounded-2xl">
                    {existingTags.map(t => (
                      <SelectItem key={t} value={t} className="text-xs rounded-xl">
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <label className="flex items-center gap-1.5 h-7 bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2.5 shrink-0 cursor-pointer">
                <Checkbox
                  checked={form.hasRestTracker}
                  onCheckedChange={chk => {
                    playClickSound();
                    setForm({ ...form, hasRestTracker: Boolean(chk) });
                  }}
                  className="rounded-full w-3.5 h-3.5"
                />
                <span className="text-[11px] font-bold">次數充能</span>
              </label>
            </div>

            {form.hasRestTracker && (() => {
              const activeRestMode = getUnifiedRestMode(form);
              return (
                <div className="flex items-center gap-1.5 flex-wrap pt-1.5 border-t border-mirage-100 dark:border-mirage-800">
                  <Select
                    value={activeRestMode}
                    onValueChange={(v: UnifiedRestMode) => {
                      playClickSound();
                      setForm({
                        ...form,
                        ...buildRestFieldsForMode(v, form)
                      });
                    }}
                  >
                    <SelectTrigger className="h-7 flex-1 min-w-[140px] rounded-full bg-mirage-50 dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 text-[11px] font-bold px-2.5">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper" className="z-[9999] rounded-2xl">
                      {UNIFIED_REST_MODE_OPTIONS.map(opt => (
                        <SelectItem key={opt.value} value={opt.value} className="text-xs rounded-xl">
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  {activeRestMode === "short_partial_long_full" && (
                    <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2 h-7 gap-1 shrink-0">
                      <span className="text-[10px] font-black text-teal-400">短+</span>
                      <input
                        type="number"
                        min={1}
                        max={99}
                        value={form.shortRestRecoveryAmount ?? 1}
                        onChange={e =>
                          setForm({
                            ...form,
                            shortRestRecovery: "custom",
                            shortRestRecoveryAmount: Math.max(1, Number(e.target.value))
                          })
                        }
                        className="w-7 text-center text-[11px] font-black bg-white dark:bg-mirage-900 rounded-full h-5 outline-none"
                      />
                    </div>
                  )}

                  {activeRestMode === "long_partial" && (
                    <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2 h-7 gap-1 shrink-0">
                      <span className="text-[10px] font-black text-sky-400">長+</span>
                      <input
                        type="text"
                        value={form.longRestRecoveryAmount ?? "1"}
                        onChange={e =>
                          setForm({
                            ...form,
                            longRestRecovery: "custom",
                            longRestRecoveryAmount: e.target.value
                          })
                        }
                        placeholder="1d6"
                        className="w-12 text-center text-[11px] font-black bg-white dark:bg-mirage-900 rounded-full h-5 outline-none"
                      />
                    </div>
                  )}

                  <div className="flex items-center gap-1 h-7 bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        setForm({
                          ...form,
                          restMaxMode: form.restMaxMode === "pb" ? "fixed" : "pb"
                        });
                      }}
                      className={cn(
                        "px-1.5 py-0.5 rounded-full text-[10px] font-black outline-none",
                        form.restMaxMode === "pb"
                          ? "bg-[#bb99ff] text-slate-950"
                          : "bg-mirage-200 dark:bg-mirage-800 text-mirage-500"
                      )}
                    >
                      {form.restMaxMode === "pb" ? `熟練 ${profBonus}` : "上限"}
                    </button>
                    {form.restMaxMode !== "pb" && (
                      <input
                        type="number"
                        min={1}
                        max={99}
                        value={form.restMax ?? 1}
                        onChange={e => {
                          const v = Math.max(1, Number(e.target.value));
                          setForm({ ...form, restMax: v, restCurrent: v });
                        }}
                        className="w-8 h-5 text-center text-[11px] font-black bg-white dark:bg-mirage-900 rounded-full outline-none"
                      />
                    )}
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Clean 4-Tab Section Switcher */}
          <div className="grid grid-cols-4 gap-1 bg-mirage-200/70 dark:bg-mirage-900 p-1 rounded-full shrink-0">
            {[
              { id: "combat", label: "檢定", icon: <DamageBadgeIcon /> },
              { id: "bonuses", label: "加值", icon: <SparkTabIcon /> },
              { id: "forms", label: "型態", icon: <MorphIcon className="size-3" /> },
              { id: "image", label: "圖示", icon: <ImageIcon className="size-3" /> }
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
                  "py-1.5 text-xs font-black rounded-full transition-all outline-none flex items-center justify-center gap-1.5",
                  openSection === sec.id
                    ? "bg-white dark:bg-mirage-800 text-[#bb99ff] shadow-sm"
                    : "text-mirage-500 hover:text-mirage-900 dark:hover:text-white"
                )}
              >
                {sec.icon}
                <span>{sec.label}</span>
              </button>
            ))}
          </div>

          {/* Scrollable Tab Content */}
          <div className="flex-1 min-h-0 overflow-y-auto editor-scrollbar [scrollbar-gutter:stable] flex flex-col gap-2.5 pr-0.5">
            {/* TAB 1: Combat, Healing/TempHP, Level Formula, Compound Modes, Range & Quick Description */}
            {openSection === "combat" && (
              <div className="p-3 rounded-3xl bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 flex flex-col gap-2.5 shrink-0 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-black text-mirage-400 inline-flex items-center">
                    檢定模式
                    <QuestionTrigger topic="武器攻擊選全開；治療、臨時生命或豁免能力選骰數；純被動選無。" />
                  </span>
                  <div className="flex bg-mirage-50 dark:bg-mirage-950 p-0.5 rounded-full border border-mirage-200 dark:border-mirage-800">
                    {[
                      { val: "none", label: "無" },
                      { val: "attack", label: "命中" },
                      { val: "damage", label: "骰數" },
                      { val: "both", label: "全開" }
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
                          "px-2.5 py-0.5 text-[11px] font-black rounded-full transition-all outline-none",
                          effectMode === opt.val ? "bg-[#bb99ff] text-slate-950" : "text-mirage-500"
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {form.hasDamage && (
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: "damage", label: "傷害", icon: <DamageBadgeIcon />, cls: "bg-rose-500/20 border-rose-400 text-rose-400" },
                      { id: "heal", label: "治療", icon: <HealBadgeIcon />, cls: "bg-emerald-500/20 border-emerald-400 text-emerald-400" },
                      { id: "temp_hp", label: "臨時生命", icon: <ShieldBadgeIcon />, cls: "bg-cyan-500/20 border-cyan-400 text-cyan-400" }
                    ].map(eff => (
                      <button
                        key={eff.id}
                        type="button"
                        onClick={() => {
                          playClickSound();
                          setForm({ ...form, targetEffect: eff.id as any });
                        }}
                        className={cn(
                          "h-7 rounded-full text-[11px] font-black border transition-all outline-none flex items-center justify-center gap-1",
                          effectKind === eff.id
                            ? eff.cls
                            : "bg-mirage-50 dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 text-mirage-400"
                        )}
                      >
                        {eff.icon}
                        <span>{eff.label}</span>
                      </button>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-1.5">
                  <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2.5 h-8 gap-1">
                    <span className="text-[10px] font-black text-mirage-400 shrink-0">類別</span>
                    <Select
                      value={form.weaponCategory || "none"}
                      onValueChange={(v: any) => {
                        playClickSound();
                        const catInfo = WEAPON_CATEGORIES[v] || WEAPON_CATEGORIES.none;
                        const autoProf = checkWeaponProficiency(characterTraits, v, form.name);
                        setForm({
                          ...form,
                          weaponCategory: v,
                          attackType: catInfo.attackType,
                          ...(autoProf !== null ? { isProficient: autoProf } : {})
                        });
                      }}
                    >
                      <SelectTrigger className="h-7 border-none bg-transparent text-xs font-bold p-0 flex-1">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent position="popper" className="z-[9999] rounded-2xl">
                        {Object.entries(WEAPON_CATEGORIES).map(([k, v]) => (
                          <SelectItem key={k} value={k} className="text-xs rounded-xl">
                            {v.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <QuestionTrigger topic="選擇武器類別後，將依角色在屬性頁設定的武器熟練自動切換熟練加值，仍可手動調整。" />
                  </div>

                  <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2.5 h-8 gap-1">
                    <span className="text-[10px] font-black text-amber-500 shrink-0">專精</span>
                    <Select
                      value={form.weaponMastery || "none"}
                      onValueChange={v => {
                        playClickSound();
                        setForm({ ...form, weaponMastery: v });
                        const info = COMBAT_MASTERIES[v];
                        if (info && info.id !== "none") {
                          setActiveHelpText(`【${info.name}】${info.trigger}：${info.summary}`);
                        }
                      }}
                    >
                      <SelectTrigger className="h-7 border-none bg-transparent text-xs font-bold text-amber-500 p-0 flex-1">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent position="popper" className="z-[9999] rounded-2xl max-h-60">
                        {Object.values(COMBAT_MASTERIES).map(m => (
                          <SelectItem key={m.id} value={m.id} className="text-xs rounded-xl">
                            {m.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <QuestionTrigger topic="武器戰鬥專精效果，設定後將於懸停提示與詳情頁顯示。" />
                  </div>
                </div>

                {(form.hasHit || form.hasDamage) && (
                  <>
                    <div className="grid grid-cols-3 gap-1.5">
                      <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2.5 h-8 gap-1">
                        <span className="text-[10px] font-black text-mirage-400 shrink-0">屬性</span>
                        <Select
                          value={form.weaponStat || "str"}
                          onValueChange={(v: any) => {
                            playClickSound();
                            setForm({ ...form, weaponStat: v });
                          }}
                        >
                          <SelectTrigger className="h-7 border-none bg-transparent text-xs font-bold p-0 flex-1">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent position="popper" className="z-[9999] rounded-2xl">
                            <SelectItem value="str">力量</SelectItem>
                            <SelectItem value="dex">敏捷</SelectItem>
                            <SelectItem value="finesse">靈巧</SelectItem>
                            <SelectItem value="con">體質</SelectItem>
                            <SelectItem value="int">智力</SelectItem>
                            <SelectItem value="wis">感知</SelectItem>
                            <SelectItem value="cha">魅力</SelectItem>
                            <SelectItem value="none">無</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2.5 h-8 gap-1">
                        <span className="text-[10px] font-black text-mirage-400 shrink-0">骰數</span>
                        <input
                          type="text"
                          value={form.damageDice || ""}
                          onChange={e => setForm({ ...form, damageDice: e.target.value })}
                          placeholder="1d8"
                          className="flex-1 min-w-0 bg-transparent text-center text-xs font-bold outline-none"
                        />
                      </div>

                      <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2.5 h-8 gap-1">
                        <span className="text-[10px] font-black text-mirage-400 shrink-0">類型</span>
                        <Select
                          disabled={effectKind !== "damage"}
                          value={form.damageType || "none"}
                          onValueChange={v => {
                            playClickSound();
                            setForm({ ...form, damageType: v });
                          }}
                        >
                          <SelectTrigger className="h-7 border-none bg-transparent text-xs font-bold p-0 flex-1 disabled:opacity-35">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent position="popper" className="z-[9999] rounded-2xl max-h-52">
                            {Object.entries(DAMAGE_TYPES).map(([k, v]) => (
                              <SelectItem key={k} value={k} className="text-xs rounded-xl">
                                {v}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          setForm({ ...form, isProficient: !form.isProficient });
                        }}
                        title={
                          weaponProfMatch === true
                            ? "符合角色武器熟練設定"
                            : weaponProfMatch === false
                            ? "角色未勾選此類武器熟練"
                            : "切換熟練加值"
                        }
                        className={cn(
                          "flex-1 h-8 rounded-full text-xs font-bold border transition-all outline-none flex items-center justify-center gap-1",
                          form.isProficient
                            ? "bg-[#bb99ff]/20 border-[#bb99ff] text-[#bb99ff]"
                            : "bg-mirage-50 dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 text-mirage-400"
                        )}
                      >
                        {weaponProfMatch !== null && (
                          <span
                            className={cn(
                              "w-1.5 h-1.5 rounded-full shrink-0",
                              weaponProfMatch ? "bg-emerald-400" : "bg-amber-400"
                            )}
                          />
                        )}
                        <span>熟練 +{profBonus}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          setForm({ ...form, addModToDamage: !form.addModToDamage });
                        }}
                        className={cn(
                          "flex-1 h-8 rounded-full text-xs font-bold border transition-all outline-none",
                          form.addModToDamage
                            ? "bg-[#bb99ff]/20 border-[#bb99ff] text-[#bb99ff]"
                            : "bg-mirage-50 dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 text-mirage-400"
                        )}
                      >
                        +屬性 {formatModifier(abilityMod)}
                      </button>

                      <Select
                        value={form.levelBonusMode || "none"}
                        onValueChange={(v: any) => {
                          playClickSound();
                          setForm({ ...form, levelBonusMode: v });
                        }}
                      >
                        <SelectTrigger className="h-8 w-24 rounded-full bg-mirage-50 dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 text-[11px] font-bold px-2.5">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent position="popper" className="z-[9999] rounded-xl">
                          <SelectItem value="none" className="text-xs">無等級</SelectItem>
                          <SelectItem value="level" className="text-xs">+等級 {charLevel}</SelectItem>
                          <SelectItem value="half_level" className="text-xs">
                            +半等 {Math.max(1, Math.floor(charLevel / 2))}
                          </SelectItem>
                        </SelectContent>
                      </Select>

                      <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2 h-8 gap-1">
                        <Select
                          value={form.bonusTarget || "both"}
                          onValueChange={(v: any) => {
                            playClickSound();
                            setForm({ ...form, bonusTarget: v });
                          }}
                        >
                          <SelectTrigger className="h-6 border-none bg-transparent text-[11px] font-bold p-0 w-10">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent position="popper" className="z-[9999] rounded-xl">
                            <SelectItem value="both">雙加</SelectItem>
                            <SelectItem value="hit">命中</SelectItem>
                            <SelectItem value="damage">骰數</SelectItem>
                          </SelectContent>
                        </Select>
                        <input
                          type="number"
                          value={form.flatBonus ?? 0}
                          onChange={e => setForm({ ...form, flatBonus: Number(e.target.value) })}
                          className="w-7 text-center text-xs font-black bg-white dark:bg-mirage-900 rounded-full h-6 outline-none"
                        />
                        <QuestionTrigger topic="魔法武器選雙加；僅命中或僅骰數可分開指定。" />
                      </div>
                    </div>
                  </>
                )}

                {/* Compound / Extra Roll Modes */}
                <div className="pt-2 border-t border-mirage-100 dark:border-mirage-800 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-black text-mirage-400 inline-flex items-center">
                      多模式擲骰
                      <QuestionTrigger topic="可新增多用武器雙手模式、額外元素傷害，或附帶治療與臨時生命骰。" />
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleAddExtraMode("alt")}
                        className="px-2 py-0.5 rounded-full bg-sky-500/15 hover:bg-sky-500/25 text-sky-500 dark:text-sky-300 text-[10.5px] font-black outline-none"
                      >
                        + 替換
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddExtraMode("extra")}
                        className="px-2 py-0.5 rounded-full bg-orange-500/15 hover:bg-orange-500/25 text-orange-500 dark:text-orange-300 text-[10.5px] font-black outline-none"
                      >
                        + 附加
                      </button>
                    </div>
                  </div>

                  {extraModes.length > 0 && (
                    <div className="flex flex-col gap-1.5">
                      {extraModes.map((sub, sIdx) => (
                        <div
                          key={sub.id}
                          className="p-2 rounded-2xl bg-mirage-50 dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 flex flex-col gap-1.5"
                        >
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={sub.label}
                              onChange={e => {
                                const next = [...extraModes];
                                next[sIdx] = { ...sub, label: e.target.value };
                                setForm({ ...form, extraModes: next });
                              }}
                              placeholder="名稱"
                              className="flex-1 min-w-0 h-7 rounded-full bg-white dark:bg-mirage-900 px-2.5 text-xs font-black outline-none"
                            />
                            <Select
                              value={sub.effectKind || "damage"}
                              onValueChange={(v: any) => {
                                playClickSound();
                                const next = [...extraModes];
                                next[sIdx] = { ...sub, effectKind: v };
                                setForm({ ...form, extraModes: next });
                              }}
                            >
                              <SelectTrigger className="w-18 h-7 rounded-full bg-white dark:bg-mirage-900 border-none text-[10.5px] font-bold px-2">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent position="popper" className="z-[9999] rounded-xl">
                                <SelectItem value="damage">傷害</SelectItem>
                                <SelectItem value="heal">治療</SelectItem>
                                <SelectItem value="temp_hp">臨時</SelectItem>
                              </SelectContent>
                            </Select>
                            <button
                              type="button"
                              onClick={() => {
                                playClickSound();
                                setForm({
                                  ...form,
                                  extraModes: extraModes.filter((_, i) => i !== sIdx)
                                });
                              }}
                              className="p-1 rounded-full text-mirage-400 hover:text-rose-500 outline-none"
                            >
                              <TrashIcon className="size-3.5" />
                            </button>
                          </div>

                          <div className="grid grid-cols-4 gap-1">
                            <input
                              type="text"
                              value={sub.dice || ""}
                              onChange={e => {
                                const next = [...extraModes];
                                next[sIdx] = { ...sub, dice: e.target.value };
                                setForm({ ...form, extraModes: next });
                              }}
                              placeholder="2d6"
                              className="h-7 rounded-full bg-white dark:bg-mirage-900 text-center text-xs font-bold outline-none px-1.5"
                            />
                            <input
                              type="number"
                              value={sub.flatBonus ?? 0}
                              onChange={e => {
                                const next = [...extraModes];
                                next[sIdx] = { ...sub, flatBonus: Number(e.target.value) };
                                setForm({ ...form, extraModes: next });
                              }}
                              className="h-7 rounded-full bg-white dark:bg-mirage-900 text-center text-xs font-bold outline-none px-1.5"
                            />
                            <Select
                              disabled={(sub.effectKind || "damage") !== "damage"}
                              value={sub.damageType || "none"}
                              onValueChange={v => {
                                playClickSound();
                                const next = [...extraModes];
                                next[sIdx] = { ...sub, damageType: v };
                                setForm({ ...form, extraModes: next });
                              }}
                            >
                              <SelectTrigger className="h-7 rounded-full bg-white dark:bg-mirage-900 border-none text-[10.5px] font-bold px-2 disabled:opacity-35">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent position="popper" className="z-[9999] rounded-xl max-h-48">
                                {Object.entries(DAMAGE_TYPES).map(([k, v]) => (
                                  <SelectItem key={k} value={k}>{v}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <button
                              type="button"
                              onClick={() => {
                                playClickSound();
                                const next = [...extraModes];
                                next[sIdx] = {
                                  ...sub,
                                  addModToDamage: !sub.addModToDamage,
                                  weaponStat: !sub.addModToDamage ? (form.weaponStat || "str") : "none"
                                };
                                setForm({ ...form, extraModes: next });
                              }}
                              className={cn(
                                "h-7 rounded-full text-[10.5px] font-bold border outline-none",
                                sub.addModToDamage
                                  ? "bg-[#bb99ff]/20 border-[#bb99ff] text-[#bb99ff]"
                                  : "bg-white dark:bg-mirage-900 border-transparent text-mirage-400"
                              )}
                            >
                              +屬性
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Compact Range, Duration & Area */}
                <div className="pt-2 border-t border-mirage-100 dark:border-mirage-800 flex flex-col gap-1.5">
                  <span className="text-[11px] font-black text-mirage-400 inline-flex items-center">
                    距離與範圍
                    <QuestionTrigger topic="選填距離、持續時間、影響範圍與專注需求，將顯示於詳情頁與懸停微圖標。" />
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2.5 h-7 gap-1">
                      <span className="text-[10px] font-black text-emerald-400 shrink-0">距離</span>
                      <input
                        type="text"
                        value={form.range || ""}
                        onChange={e => setForm({ ...form, range: e.target.value })}
                        placeholder="30 呎"
                        className="flex-1 min-w-0 bg-transparent text-center text-[11px] font-bold outline-none"
                      />
                    </div>
                    <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2.5 h-7 gap-1">
                      <span className="text-[10px] font-black text-sky-400 shrink-0">持續</span>
                      <input
                        type="text"
                        value={form.duration || ""}
                        onChange={e => setForm({ ...form, duration: e.target.value })}
                        placeholder="1 分鐘"
                        className="flex-1 min-w-0 bg-transparent text-center text-[11px] font-bold outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        setForm({ ...form, isConcentration: !form.isConcentration });
                      }}
                      className={cn(
                        "h-7 rounded-full text-[11px] font-bold border outline-none",
                        form.isConcentration
                          ? "bg-amber-500/20 border-amber-400 text-amber-400"
                          : "bg-mirage-50 dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 text-mirage-400"
                      )}
                    >
                      專注
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <Select
                      value={form.areaShape || "none"}
                      onValueChange={(v: any) => {
                        playClickSound();
                        setForm({ ...form, areaShape: v });
                      }}
                    >
                      <SelectTrigger className="h-7 rounded-full bg-mirage-50 dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 text-[11px] font-bold px-2.5">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent position="popper" className="z-[9999] rounded-xl">
                        {Object.entries(AOE_SHAPES).map(([k, v]) => (
                          <SelectItem key={k} value={k} className="text-xs">{v}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <input
                      type="text"
                      disabled={(form.areaShape || "none") === "none"}
                      value={form.areaSize || ""}
                      onChange={e => setForm({ ...form, areaSize: e.target.value })}
                      placeholder="尺寸如 15 呎"
                      className="h-7 rounded-full bg-mirage-50 dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 px-3 text-[11px] font-bold outline-none disabled:opacity-35"
                    />
                  </div>
                </div>

                {/* Target Save or Check DC */}
                <div className="pt-2 border-t border-mirage-100 dark:border-mirage-800 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black text-mirage-400 inline-flex items-center">
                      豁免與檢定 DC
                      <QuestionTrigger topic="可切換對方進行豁免、屬性檢定或特定技能檢定，並選擇公式或固定 DC。" />
                    </span>
                    <div className="flex items-center gap-2">
                      {form.hasSaveDc && (form.saveKind || "save") === "save" && (
                        <button
                          type="button"
                          onClick={() => {
                            playClickSound();
                            setForm({ ...form, saveHalfOnSuccess: !form.saveHalfOnSuccess });
                          }}
                          className={cn(
                            "px-2 py-0.5 rounded-full text-[10px] font-black border outline-none transition-colors",
                            form.saveHalfOnSuccess
                              ? "bg-[#bb99ff]/20 border-[#bb99ff] text-[#bb99ff]"
                              : "bg-mirage-100 dark:bg-mirage-800 border-transparent text-mirage-400"
                          )}
                        >
                          {form.saveHalfOnSuccess ? "半傷" : "無效"}
                        </button>
                      )}
                      <Checkbox
                        checked={Boolean(form.hasSaveDc)}
                        onCheckedChange={chk => {
                          playClickSound();
                          setForm({ ...form, hasSaveDc: Boolean(chk) });
                        }}
                        className="rounded-full"
                      />
                    </div>
                  </div>

                  {form.hasSaveDc && (
                    <div className="flex flex-col gap-1.5">
                      <div className="grid grid-cols-3 gap-1 bg-mirage-50 dark:bg-mirage-950 p-0.5 rounded-full border border-mirage-200 dark:border-mirage-800">
                        {[
                          { id: "save", label: "豁免" },
                          { id: "ability_check", label: "屬性檢定" },
                          { id: "skill_check", label: "技能檢定" }
                        ].map(mode => (
                          <button
                            key={mode.id}
                            type="button"
                            onClick={() => {
                              playClickSound();
                              setForm({ ...form, saveKind: mode.id as any });
                            }}
                            className={cn(
                              "py-1 text-[11px] font-black rounded-full transition-all outline-none",
                              (form.saveKind || "save") === mode.id
                                ? "bg-[#bb99ff] text-slate-950 shadow-sm"
                                : "text-mirage-500"
                            )}
                          >
                            {mode.label}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-3 gap-1.5">
                        {(form.saveKind || "save") === "skill_check" ? (
                          <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2.5 h-8 gap-1">
                            <span className="text-[10px] font-black text-mirage-400 shrink-0">技能</span>
                            <Select
                              value={form.saveSkill || "perception"}
                              onValueChange={v => {
                                playClickSound();
                                setForm({ ...form, saveSkill: v });
                              }}
                            >
                              <SelectTrigger className="h-7 border-none bg-transparent text-xs font-bold p-0 flex-1">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent position="popper" className="z-[9999] rounded-xl max-h-56">
                                {Object.entries(SKILLS_INFO).map(([k, info]) => (
                                  <SelectItem key={k} value={k} className="text-xs">
                                    {info.name}檢定
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        ) : (
                          <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2.5 h-8 gap-1">
                            <span className="text-[10px] font-black text-mirage-400 shrink-0">對方</span>
                            <Select
                              value={form.saveAbility || "dex"}
                              onValueChange={(v: any) => {
                                playClickSound();
                                setForm({ ...form, saveAbility: v });
                              }}
                            >
                              <SelectTrigger className="h-7 border-none bg-transparent text-xs font-bold p-0 flex-1">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent position="popper" className="z-[9999] rounded-xl">
                                {Object.entries(ABILITY_NAMES).map(([k, v]) => (
                                  <SelectItem key={k} value={k}>
                                    {v}
                                    {(form.saveKind || "save") === "ability_check" ? "檢定" : "豁免"}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        )}

                        <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2.5 h-8">
                          <Select
                            value={form.saveDcMode || "formula"}
                            onValueChange={(v: any) => {
                              playClickSound();
                              setForm({ ...form, saveDcMode: v });
                            }}
                          >
                            <SelectTrigger className="h-7 border-none bg-transparent text-[11px] font-bold p-0 flex-1">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent position="popper" className="z-[9999] rounded-xl">
                              <SelectItem value="formula">公式</SelectItem>
                              <SelectItem value="fixed">固定</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        {form.saveDcMode === "fixed" ? (
                          <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2.5 h-8 gap-1">
                            <span className="text-[10px] font-black text-violet-400 shrink-0">DC</span>
                            <input
                              type="number"
                              value={form.saveDcFixed ?? 13}
                              onChange={e => setForm({ ...form, saveDcFixed: Number(e.target.value) })}
                              className="flex-1 min-w-0 bg-transparent text-center text-xs font-black outline-none"
                            />
                          </div>
                        ) : (
                          <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2.5 h-8 gap-1">
                            <span className="text-[10px] font-black text-violet-400 shrink-0">依</span>
                            <Select
                              value={form.saveDcAbility || "str"}
                              onValueChange={(v: any) => {
                                playClickSound();
                                setForm({ ...form, saveDcAbility: v });
                              }}
                            >
                              <SelectTrigger className="h-7 border-none bg-transparent text-xs font-bold p-0 flex-1">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent position="popper" className="z-[9999] rounded-xl">
                                {Object.entries(ABILITY_NAMES).map(([k, v]) => (
                                  <SelectItem key={k} value={k}>
                                    {v}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Quick Description Box */}
                <div className="pt-2 border-t border-mirage-100 dark:border-mirage-800 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black text-mirage-400">規則與效果說明</span>
                    <RichTextEditTrigger
                      label="排版"
                      onClick={() => setRichEditorOpen(true)}
                    />
                  </div>
                  <textarea
                    value={form.description}
                    onChange={e => setForm({ ...form, description: e.target.value })}
                    placeholder="輸入動作、特性或武器規則說明..."
                    className="h-24 w-full rounded-2xl bg-mirage-50 dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 px-3 py-2 text-xs leading-relaxed outline-none resize-none editor-scrollbar [scrollbar-gutter:stable] select-text"
                  />
                </div>

                {canEditEmbers && (
                  <div className="pt-2 border-t border-mirage-100 dark:border-mirage-800">
                    <EmbersSelector form={form} setForm={setForm} />
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: Passive Bonuses (3-State None/Adv/Disadv) & Conditions */}
            {openSection === "bonuses" && (
              <div className="p-3 rounded-3xl bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 flex flex-col gap-3 shrink-0 shadow-sm">
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-black text-mirage-400 inline-flex items-center">
                      常駐加值與優劣勢
                      <QuestionTrigger topic="點擊「無／優／劣」鈕可循環切換骰子優劣勢，並與角色卡上的數值與擲骰即時連動。" />
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-mirage-100 dark:bg-mirage-950 text-[10px] font-bold text-mirage-400">
                      {formList.length > 0 ? "啟動型態期間生效" : "卡片啟用時常駐生效"}
                    </span>
                  </div>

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
                    <div className="py-5 rounded-2xl bg-mirage-50 dark:bg-mirage-950 border border-dashed border-mirage-200 dark:border-mirage-800 text-center text-xs font-bold text-mirage-400">
                      無常駐加值
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-1.5">
                      {(form.passiveBonuses || []).map((rule, rIdx) => {
                        const gKey = getBonusGroupForTarget(rule.target);
                        const groupTargets = BONUS_CATEGORY_GROUPS[gKey].targets;
                        const delKey = `pb-${rule.id}`;
                        const isConfirming = confirmDeleteKey === delKey;
                        const supportsRollMode = ![
                          "ac",
                          "speed",
                          "darkvision",
                          "melee_damage",
                          "ranged_damage",
                          "all_damage"
                        ].includes(rule.target);
                        const curRollMode = getRuleRollMode(rule);

                        return (
                          <div
                            key={rule.id}
                            className="flex flex-col gap-1 bg-mirage-50 dark:bg-mirage-950 px-2.5 py-1.5 rounded-2xl border border-mirage-200 dark:border-mirage-800"
                          >
                            <div className="flex items-center gap-1">
                              <Select
                                value={rule.target}
                                onValueChange={(v: BonusTargetType) => {
                                  playClickSound();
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

                              {supportsRollMode && (
                                <button
                                  type="button"
                                  title="點擊循環切換：無、優勢、劣勢"
                                  onClick={() => handleCycleBonusRollMode(rIdx, rule)}
                                  className={cn(
                                    "px-1.5 h-6 rounded-full text-[10px] font-black border outline-none shrink-0 transition-colors",
                                    curRollMode === "advantage"
                                      ? "bg-emerald-500/20 border-emerald-400 text-emerald-400"
                                      : curRollMode === "disadvantage"
                                      ? "bg-rose-500/20 border-rose-400 text-rose-400"
                                      : "bg-white dark:bg-mirage-900 border-transparent text-mirage-400"
                                  )}
                                >
                                  {curRollMode === "advantage"
                                    ? "優"
                                    : curRollMode === "disadvantage"
                                    ? "劣"
                                    : "無"}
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
                                aria-label="刪除"
                                className={cn(
                                  "p-0.5 rounded-full outline-none shrink-0 transition-colors",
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

                            {rule.target === "skill" && (
                              <Select
                                value={rule.skillKey || "perception"}
                                onValueChange={sk => {
                                  playClickSound();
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
                                    <SelectItem key={k} value={k} className="text-xs">
                                      {info.name}
                                    </SelectItem>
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

                <div className="pt-2.5 border-t border-mirage-100 dark:border-mirage-800 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black text-mirage-400 inline-flex items-center">
                      附加狀態
                      <QuestionTrigger topic="點擊加號選擇此動作施加的狀態效果，將顯示於卡片懸停與詳情頁。" />
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        setConditionPickerOpen(prev => !prev);
                      }}
                      className="w-7 h-7 rounded-full bg-[#bb99ff]/20 hover:bg-[#bb99ff]/35 text-[#bb99ff] flex items-center justify-center outline-none transition-colors"
                      aria-label="選擇狀態"
                    >
                      <PlusIcon className="size-3.5" />
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5 min-h-[26px]">
                    {(form.appliedConditions || []).length === 0 ? (
                      <span className="text-[11px] font-bold text-mirage-400">無附加狀態</span>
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
                    <div className="p-2.5 rounded-2xl bg-mirage-50 dark:bg-[#1e2235] border border-mirage-200 dark:border-white/15 shadow-xl grid grid-cols-5 gap-1.5 animate-in fade-in zoom-in-95">
                      {Object.entries(CONDITIONS_2024).map(([cid, label]) => {
                        const active = (form.appliedConditions || []).includes(cid);
                        return (
                          <button
                            key={cid}
                            type="button"
                            onClick={() => toggleCondition(cid)}
                            className={cn(
                              "py-1 px-1.5 rounded-full text-[11px] font-bold border transition-all outline-none text-center",
                              active
                                ? "bg-rose-500/25 border-rose-400 text-rose-200"
                                : "bg-white dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 text-mirage-500 hover:text-white"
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

            {/* TAB 3: Multi-Form Switcher */}
            {openSection === "forms" && (
              <div className="p-3 rounded-3xl bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 flex flex-col gap-3 shrink-0 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-mirage-400 inline-flex items-center">
                    多型態管理
                    <QuestionTrigger topic="啟動型態時僅套用暫時數值與外觀，解除時自動還原原始狀態；可自訂每個型態的主題配色。" />
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setEditingFormModal(
                        createBlankForm(
                          formList.length === 0
                            ? `${form.name || "主要"}型態`
                            : `型態 ${formList.length + 1}`
                        )
                      );
                    }}
                    className="px-3 py-1 rounded-full bg-purple-500/20 hover:bg-purple-500/35 text-purple-300 text-[11px] font-black outline-none flex items-center gap-1 transition-colors"
                  >
                    <PlusIcon className="size-3.5" /> 新增
                  </button>
                </div>

                {formList.length === 0 ? (
                  <div className="py-10 rounded-2xl bg-mirage-50 dark:bg-mirage-950 border border-dashed border-mirage-200 dark:border-mirage-800 flex flex-col items-center justify-center gap-2 text-center">
                    <MorphIcon className="size-6 text-purple-400 opacity-50" />
                    <span className="text-xs font-bold text-mirage-400">尚未建立型態</span>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {formList.map((fCfg, fIdx) => {
                      const delKey = `form-${fCfg.id || fIdx}`;
                      const isConfirming = confirmDeleteKey === delKey;
                      const fTheme = getFormVisualTheme(fCfg.formTheme);
                      return (
                        <div
                          key={fCfg.id || fIdx}
                          onClick={() => {
                            playClickSound();
                            setEditingFormModal({ ...fCfg });
                          }}
                          className="flex items-center justify-between gap-2.5 p-2.5 rounded-2xl bg-mirage-50 dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 hover:border-[#bb99ff] cursor-pointer transition-all"
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            {fCfg.tokenImageUrl ? (
                              <img
                                src={fCfg.tokenImageUrl}
                                alt={fCfg.formName}
                                className="w-9 h-9 rounded-full object-cover border-2 border-[#bb99ff]/60 shrink-0"
                              />
                            ) : (
                              <div className={cn("w-9 h-9 rounded-full flex items-center justify-center shrink-0", fTheme.badge)}>
                                <MorphIcon className="size-4" />
                              </div>
                            )}

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="text-sm font-black truncate">
                                  {fCfg.formName || "未命名型態"}
                                </span>
                                <span className={cn("w-2.5 h-2.5 rounded-full shrink-0", fTheme.swatch)} title={fTheme.label} />
                              </div>
                              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-mirage-400 mt-0.5">
                                {fCfg.acMode && fCfg.acMode !== "none" && (
                                  <span className="text-sky-400">AC {fCfg.acValue}</span>
                                )}
                                {fCfg.tempHp ? (
                                  <span className="text-emerald-400">臨時 +{fCfg.tempHp}</span>
                                ) : null}
                                {fCfg.darkvision ? (
                                  <span className="text-indigo-400">黑暗 {fCfg.darkvision} 呎</span>
                                ) : null}
                                {(fCfg.extraActions || []).length > 0 && (
                                  <span className="text-[#bb99ff]">
                                    {(fCfg.extraActions || []).length} 動作
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div
                            onClick={e => e.stopPropagation()}
                            className="flex items-center gap-1 shrink-0"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                playClickSound();
                                setEditingFormModal({ ...fCfg });
                              }}
                              aria-label="編輯型態"
                              className="p-1.5 rounded-full text-mirage-400 hover:text-[#bb99ff] outline-none"
                            >
                              <Pencil1Icon className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                confirmOrRunDelete(delKey, () => {
                                  const nextList = formList.filter((_, i) => i !== fIdx);
                                  setForm(prev => ({
                                    ...prev,
                                    formConfigs: nextList,
                                    formConfig: nextList[0],
                                    hasFormSwitch: nextList.length > 0
                                  }));
                                })
                              }
                              aria-label="刪除型態"
                              className={cn(
                                "p-1.5 rounded-full outline-none transition-colors",
                                isConfirming
                                  ? "bg-rose-600 text-white"
                                  : "text-mirage-400 hover:text-rose-500"
                              )}
                            >
                              {isConfirming ? (
                                <Cross2Icon className="size-3.5" />
                              ) : (
                                <TrashIcon className="size-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: Image Cropper */}
            {openSection === "image" && (
              <div className="p-3 rounded-3xl bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 flex flex-col gap-2.5 shrink-0 shadow-sm">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      playClickSound();
                      try {
                        const assets = await OBR.assets.downloadImages(false);
                        if (assets && assets.length > 0 && (assets[0] as any).image?.url) {
                          setForm(prev => ({
                            ...prev,
                            imageUrl: (assets[0] as any).image.url,
                            imageCrop: { ...DEFAULT_IMAGE_CROP }
                          }));
                        }
                      } catch {
                        // Ignore cancelled asset picker
                      }
                    }}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-full bg-mirage-50 dark:bg-mirage-950 hover:bg-mirage-100 dark:hover:bg-mirage-800 text-xs font-bold border border-mirage-200 dark:border-mirage-800 outline-none"
                  >
                    <UploadIcon className="size-3.5 text-[#bb99ff]" /> 圖庫
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      fileInputRef.current?.click();
                    }}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-full bg-mirage-50 dark:bg-mirage-950 hover:bg-mirage-100 dark:hover:bg-mirage-800 text-xs font-bold border border-mirage-200 dark:border-mirage-800 outline-none"
                  >
                    <ImageIcon className="size-3.5 text-amber-400" /> 本機
                  </button>
                  {form.imageUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        setForm({ ...form, imageUrl: "", imageCrop: { ...DEFAULT_IMAGE_CROP } });
                      }}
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
                    aspectClassName="h-48"
                    onChange={nextCrop => setForm({ ...form, imageCrop: nextCrop })}
                  />
                ) : (
                  <div className="h-44 rounded-2xl bg-mirage-50 dark:bg-mirage-950 border border-dashed border-mirage-300 dark:border-mirage-800 flex items-center justify-center text-xs font-bold text-mirage-400">
                    尚未設定圖示
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Help Card + Preview Header with Wide Rich Text Editor Trigger + Fixed Footer */}
        <div className="h-full min-h-0 flex flex-col bg-mirage-100/50 dark:bg-black/25 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto editor-scrollbar [scrollbar-gutter:stable] p-3 flex flex-col gap-2.5">
            <div className="p-3 rounded-2xl bg-[#2d3143] text-gray-100 border border-white/15 shadow-md flex flex-col gap-1 shrink-0">
              <div className="flex items-center gap-1.5 text-[11px] font-black text-[#bb99ff]">
                <QuestionMarkCircledIcon className="size-3.5" />
                <span>提示</span>
              </div>
              <p className="text-[11.5px] leading-relaxed text-gray-200">{activeHelpText}</p>
            </div>

            <div className="flex items-center justify-between gap-1.5 px-1 shrink-0">
              <span className="text-[11px] font-black text-mirage-400">預覽</span>
              <div className="flex items-center gap-1.5">
                <RichTextEditTrigger
                  label="排版"
                  onClick={() => setRichEditorOpen(true)}
                />
                <div className="flex items-center gap-0.5 bg-mirage-200/70 dark:bg-mirage-900 p-0.5 rounded-full">
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setPreviewMode("card");
                    }}
                    title="卡片預覽"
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
                    title="詳情預覽"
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
            </div>

            {previewMode === "card" ? (
              <div className="bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 rounded-2xl p-3 shadow-md flex flex-col gap-2 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[16px] truncate flex-1 min-w-0">
                    {form.name || "未命名項目"}
                  </span>
                  <span className={cn("text-[10.5px] px-2 py-0.5 rounded-full font-bold shrink-0", getTypeBadge(form.type))}>
                    {ACTION_TYPE_LABELS[form.type] || form.type}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {form.hasHit && (
                    <span className="inline-flex items-center gap-1 bg-sky-100 dark:bg-sky-500/20 text-sky-800 dark:text-sky-200 px-2.5 py-0.5 rounded-full text-xs font-black border border-sky-300 dark:border-sky-400/40">
                      <HitBadgeIcon />
                      <span>{formatModifier(hitTotal)}</span>
                    </span>
                  )}

                  {form.hasDamage && (
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-black border",
                        effectKind === "heal"
                          ? "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-400/40"
                          : effectKind === "temp_hp"
                          ? "bg-cyan-100 dark:bg-cyan-500/20 text-cyan-800 dark:text-cyan-200 border-cyan-300 dark:border-cyan-400/40"
                          : "bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-200 border-rose-300 dark:border-rose-400/40"
                      )}
                    >
                      {effectKind === "heal" ? (
                        <HealBadgeIcon />
                      ) : effectKind === "temp_hp" ? (
                        <ShieldBadgeIcon />
                      ) : (
                        <DamageBadgeIcon />
                      )}
                      <span>{dmgPreview}</span>
                      {effectKind === "heal" ? (
                        <span className="opacity-85 font-bold">治療</span>
                      ) : effectKind === "temp_hp" ? (
                        <span className="opacity-85 font-bold">臨時</span>
                      ) : (
                        form.damageType &&
                        form.damageType !== "none" && (
                          <span className="opacity-85 font-bold">
                            {DAMAGE_TYPES[form.damageType]}
                          </span>
                        )
                      )}
                    </span>
                  )}

                  {extraModes.map(sub => {
                    const st = computeSubModeStats(sub, profBonus, token.abilities, charLevel);
                    if (!st.rollLabel) return null;
                    return (
                      <span
                        key={sub.id}
                        className="inline-flex items-center gap-1 bg-orange-500/15 text-orange-700 dark:text-orange-200 px-2 py-0.5 rounded-full text-[11px] font-black border border-orange-400/40"
                      >
                        <span>{sub.label}</span>
                        <span>{st.rollLabel}</span>
                      </span>
                    );
                  })}

                  {form.hasSaveDc && previewSaveDc > 0 && (
                    <span className="bg-violet-100 dark:bg-violet-500/20 text-violet-800 dark:text-violet-200 px-2 py-0.5 rounded-full text-[11px] font-black border border-violet-300 dark:border-violet-400/40">
                      {formatTargetDcInfo(previewSaveDc, form).pill}
                    </span>
                  )}

                  {masteryInfo && masteryInfo.id !== "none" && (
                    <span className="bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-200 px-2 py-0.5 rounded-full text-[11px] font-black border border-amber-300 dark:border-amber-400/40">
                      {masteryInfo.name}
                      {masteryInfo.hasToppleSave ? ` DC ${toppleDc}` : ""}
                    </span>
                  )}

                  {formList.length > 0 && (
                    <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-black", getFormVisualTheme(formList[0]?.formTheme).badge)}>
                      <MorphIcon />
                      <span>型態</span>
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
                        containerClassName="w-10 h-10 rounded-xl shrink-0 border border-mirage-200 dark:border-white/15 bg-black/25"
                      />
                    )}
                    {form.description && (
                      <p className="flex-1 min-w-0 text-xs text-mirage-600 dark:text-mirage-300 leading-relaxed whitespace-pre-wrap break-words line-clamp-3">
                        {stripRichTextFormatting(form.description)}
                      </p>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <ActionDetailContent
                act={deferredForm}
                profBonus={profBonus}
                charLevel={charLevel}
                tokenAbilities={token.abilities}
                isPreview={true}
              />
            )}
          </div>

          <div className="shrink-0 p-3 border-t border-mirage-200 dark:border-mirage-800 bg-mirage-100/80 dark:bg-mirage-950/90 flex flex-col gap-1.5">
            <Button
              style={{ backgroundColor: "#bb99ff", color: "#0f172a" }}
              className="w-full rounded-full font-black text-xs h-9 shadow-md hover:opacity-90 border-none"
              disabled={!form.name.trim()}
              onClick={() => handleSaveWorkshop(false)}
            >
              <CheckIcon className="mr-1.5 size-4" /> 儲存並完成
            </Button>

            <div className="flex gap-1.5">
              <Button
                variant="outline"
                className="flex-1 rounded-full font-bold text-xs h-8 border-mirage-300 dark:border-mirage-700"
                disabled={!form.name.trim()}
                onClick={() => handleSaveWorkshop(true)}
              >
                儲存並繼續
              </Button>
              <Button
                variant="ghost"
                className="rounded-full font-bold text-xs h-8 px-3 text-mirage-500"
                onClick={() => {
                  playClickSound();
                  OBR.modal.close("com.yourname.character-sheet-extension/action-workshop");
                }}
              >
                取消
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Multi-Form Editor Sub-Modal with 7-Color Theme Picker */}
      {editingFormModal && (
        <div
          onClick={() => {
            playClickSound();
            setEditingFormModal(null);
            setResVulPickerOpen(false);
          }}
          className="fixed inset-0 z-[400] flex items-center justify-center bg-mirage-950/75 p-4 animate-in fade-in duration-150"
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full max-w-[560px] max-h-[88vh] flex flex-col rounded-3xl bg-white dark:bg-mirage-950 text-mirage-900 dark:text-mirage-50 border border-mirage-200 dark:border-mirage-800 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
          >
            <div className="shrink-0 px-5 py-3 bg-mirage-50 dark:bg-mirage-900 border-b border-mirage-200 dark:border-mirage-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MorphIcon className="size-4 text-[#bb99ff]" />
                <h3 className="text-sm font-black">型態設定</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setEditingFormModal(null);
                  setResVulPickerOpen(false);
                }}
                className="w-7 h-7 rounded-full bg-mirage-100 dark:bg-mirage-800 hover:bg-rose-500 hover:text-white flex items-center justify-center transition-colors outline-none"
              >
                <Cross2Icon className="size-3.5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto editor-scrollbar [scrollbar-gutter:stable] p-4 flex flex-col gap-3">
              {/* Form Name & Map Token Image Picker */}
              <div className="flex items-center gap-3">
                <div className="shrink-0">
                  {editingFormModal.tokenImageUrl ? (
                    <img
                      src={editingFormModal.tokenImageUrl}
                      alt={editingFormModal.formName}
                      className="w-12 h-12 rounded-full object-cover border-2 border-[#bb99ff]"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-mirage-100 dark:bg-mirage-900 border border-dashed border-mirage-300 dark:border-mirage-700 flex items-center justify-center text-mirage-400">
                      <ImageIcon className="size-5" />
                    </div>
                  )}
                </div>

                <div className="flex-1 flex flex-col gap-1.5 min-w-0">
                  <div className="flex items-center bg-mirage-50 dark:bg-mirage-900 rounded-full border border-mirage-200 dark:border-mirage-800 h-9 px-3.5 gap-2">
                    <span className="text-[10px] font-black text-mirage-400 shrink-0">名稱</span>
                    <input
                      type="text"
                      value={editingFormModal.formName || ""}
                      onChange={e =>
                        setEditingFormModal({ ...editingFormModal, formName: e.target.value })
                      }
                      placeholder="棕熊、恐狼、狂暴"
                      className="flex-1 min-w-0 bg-transparent text-xs font-black outline-none"
                    />
                  </div>

                  <div className="flex items-center flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        playClickSound();
                        try {
                          const assets = await OBR.assets.downloadImages(false);
                          if (assets && assets.length > 0 && (assets[0] as any).image?.url) {
                            const picked = assets[0] as any;
                            setEditingFormModal(prev =>
                              prev
                                ? {
                                    ...prev,
                                    tokenImageUrl: picked.image.url,
                                    tokenImageData: picked.image,
                                    tokenGridData: picked.grid
                                  }
                                : null
                            );
                          }
                        } catch {
                          // Ignore cancelled asset picker
                        }
                      }}
                      className="px-3 py-1 rounded-full bg-[#bb99ff]/15 hover:bg-[#bb99ff]/25 text-[#bb99ff] text-[11px] font-bold outline-none flex items-center gap-1 border border-[#bb99ff]/30"
                    >
                      <UploadIcon className="size-3" /> 變身棋子圖
                    </button>

                    <Select
                      value={String(editingFormModal.tokenScale || 0)}
                      onValueChange={v => {
                        playClickSound();
                        setEditingFormModal({ ...editingFormModal, tokenScale: Number(v) });
                      }}
                    >
                      <SelectTrigger className="h-7 w-24 rounded-full bg-mirage-50 dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-[11px] font-bold px-2.5">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent position="popper" className="z-[9999] rounded-xl">
                        <SelectItem value="0" className="text-xs">原體型</SelectItem>
                        <SelectItem value="0.5" className="text-xs">0.5 倍</SelectItem>
                        <SelectItem value="2" className="text-xs">2 倍</SelectItem>
                        <SelectItem value="3" className="text-xs">3 倍</SelectItem>
                      </SelectContent>
                    </Select>

                    {editingFormModal.tokenImageUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          setEditingFormModal({
                            ...editingFormModal,
                            tokenImageUrl: "",
                            tokenImageData: undefined,
                            tokenGridData: undefined
                          });
                        }}
                        className="px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-400 text-[11px] font-bold outline-none"
                      >
                        恢復預設
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Form Visual Theme Color Picker */}
              <div className="flex flex-col gap-1.5 p-2.5 rounded-2xl bg-mirage-50 dark:bg-mirage-900/70 border border-mirage-200 dark:border-mirage-800">
                <span className="text-[11px] font-black text-mirage-400 px-1">型態主題配色</span>
                <div className="grid grid-cols-7 gap-1">
                  {FORM_VISUAL_THEMES.map(ft => {
                    const selected = (editingFormModal.formTheme || "default") === ft.id;
                    return (
                      <button
                        key={ft.id}
                        type="button"
                        onClick={() => {
                          playClickSound();
                          setEditingFormModal({ ...editingFormModal, formTheme: ft.id });
                        }}
                        className={cn(
                          "flex flex-col items-center gap-1 py-1.5 px-1 rounded-2xl border transition-all outline-none",
                          selected
                            ? "bg-white dark:bg-mirage-800 border-[#bb99ff] shadow-sm"
                            : "border-transparent hover:bg-white/60 dark:hover:bg-mirage-800/50"
                        )}
                      >
                        <span className={cn("w-4 h-4 rounded-full shadow-sm", ft.swatch)} />
                        <span className="text-[10px] font-bold truncate">{ft.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Temporary HP Rules */}
              <div className="p-3 rounded-2xl bg-mirage-50 dark:bg-mirage-900/70 border border-mirage-200 dark:border-mirage-800 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-[11px] font-black text-emerald-500">
                    <ShieldBadgeIcon />
                    <span>臨時生命</span>
                  </div>
                  <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-bold text-mirage-400">
                    <Checkbox
                      checked={editingFormModal.clearTempHpOnExit !== false}
                      onCheckedChange={chk => {
                        playClickSound();
                        setEditingFormModal({
                          ...editingFormModal,
                          clearTempHpOnExit: Boolean(chk)
                        });
                      }}
                      className="w-3.5 h-3.5 rounded-full"
                    />
                    <span>解除時清空</span>
                  </label>
                </div>

                <div className="grid grid-cols-12 gap-2 items-center">
                  <div className="col-span-6">
                    <Select
                      value={editingFormModal.tempHpMode || "fixed"}
                      onValueChange={(v: any) => {
                        playClickSound();
                        setEditingFormModal({ ...editingFormModal, tempHpMode: v });
                      }}
                    >
                      <SelectTrigger className="h-8 rounded-full bg-white dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 text-xs font-bold px-3">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent position="popper" className="z-[9999] rounded-2xl">
                        <SelectItem value="fixed" className="text-xs rounded-xl">固定點數</SelectItem>
                        <SelectItem value="level_mult" className="text-xs rounded-xl">等級倍率</SelectItem>
                        <SelectItem value="dice" className="text-xs rounded-xl">骰數公式</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="col-span-6 flex items-center bg-white dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-3 h-8 gap-1.5">
                    {(editingFormModal.tempHpMode || "fixed") === "fixed" && (
                      <>
                        <span className="text-[10px] font-black text-mirage-400 shrink-0">點數</span>
                        <input
                          type="number"
                          min={0}
                          value={editingFormModal.tempHp ?? 0}
                          onChange={e =>
                            setEditingFormModal({
                              ...editingFormModal,
                              tempHp: Math.max(0, Number(e.target.value))
                            })
                          }
                          className="flex-1 min-w-0 bg-transparent text-center text-xs font-black outline-none"
                        />
                      </>
                    )}
                    {editingFormModal.tempHpMode === "level_mult" && (
                      <>
                        <span className="text-[10px] font-black text-mirage-400 shrink-0">倍率</span>
                        <input
                          type="number"
                          min={1}
                          value={editingFormModal.tempHpMult ?? 3}
                          onChange={e =>
                            setEditingFormModal({
                              ...editingFormModal,
                              tempHpMult: Math.max(1, Number(e.target.value))
                            })
                          }
                          className="flex-1 min-w-0 bg-transparent text-center text-xs font-black outline-none"
                        />
                        <span className="text-[10px] font-black text-emerald-400 shrink-0">
                          = {charLevel * (editingFormModal.tempHpMult ?? 3)}
                        </span>
                      </>
                    )}
                    {editingFormModal.tempHpMode === "dice" && (
                      <>
                        <span className="text-[10px] font-black text-mirage-400 shrink-0">骰數</span>
                        <input
                          type="text"
                          value={editingFormModal.tempHpDice || ""}
                          onChange={e =>
                            setEditingFormModal({
                              ...editingFormModal,
                              tempHpDice: e.target.value
                            })
                          }
                          placeholder="2d8+4"
                          className="flex-1 min-w-0 bg-transparent text-center text-xs font-black outline-none"
                        />
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* AC Mode & Value */}
              <div className="grid grid-cols-2 gap-2">
                <Select
                  value={editingFormModal.acMode || "none"}
                  onValueChange={(v: any) => {
                    playClickSound();
                    setEditingFormModal({ ...editingFormModal, acMode: v });
                  }}
                >
                  <SelectTrigger className="h-9 rounded-full bg-mirage-50 dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-xs font-bold px-3.5">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper" className="z-[9999] rounded-2xl">
                    <SelectItem value="none" className="text-xs rounded-xl">護甲不變</SelectItem>
                    <SelectItem value="override" className="text-xs rounded-xl">覆寫護甲 AC</SelectItem>
                    <SelectItem value="bonus" className="text-xs rounded-xl">護甲加減</SelectItem>
                  </SelectContent>
                </Select>

                <div className="flex items-center bg-mirage-50 dark:bg-mirage-900 rounded-full border border-mirage-200 dark:border-mirage-800 px-3.5 h-9 gap-2">
                  <span className="text-[10px] font-black text-sky-400 shrink-0">AC</span>
                  <input
                    type="number"
                    disabled={(editingFormModal.acMode || "none") === "none"}
                    value={editingFormModal.acValue ?? 15}
                    onChange={e =>
                      setEditingFormModal({
                        ...editingFormModal,
                        acValue: Number(e.target.value)
                      })
                    }
                    className="flex-1 min-w-0 bg-transparent text-center text-xs font-black outline-none disabled:opacity-35"
                  />
                </div>
              </div>

              {/* Six Abilities Override */}
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { key: "overrideStr", label: "力量" },
                  { key: "overrideDex", label: "敏捷" },
                  { key: "overrideCon", label: "體質" },
                  { key: "overrideInt", label: "智力" },
                  { key: "overrideWis", label: "感知" },
                  { key: "overrideCha", label: "魅力" }
                ].map(ab => (
                  <div
                    key={ab.key}
                    className="flex items-center bg-mirage-50 dark:bg-mirage-900 rounded-full border border-mirage-200 dark:border-mirage-800 px-3 h-8 gap-1"
                  >
                    <span className="text-[10px] font-black text-mirage-400 shrink-0">
                      {ab.label}
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={30}
                      value={(editingFormModal as any)[ab.key] ?? 0}
                      onChange={e =>
                        setEditingFormModal({
                          ...editingFormModal,
                          [ab.key]: Math.max(0, Number(e.target.value))
                        })
                      }
                      className="flex-1 min-w-0 bg-transparent text-center text-xs font-black outline-none"
                    />
                  </div>
                ))}
              </div>

              {/* Speed & Senses */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center bg-mirage-50 dark:bg-mirage-900 rounded-full border border-mirage-200 dark:border-mirage-800 px-3 h-8 gap-1.5">
                  <SpeedBootIcon className="size-3.5 text-sky-400 shrink-0" />
                  <input
                    type="text"
                    value={editingFormModal.speedNote || ""}
                    onChange={e =>
                      setEditingFormModal({ ...editingFormModal, speedNote: e.target.value })
                    }
                    placeholder="移動速度，如 40 呎、飛行 60 呎"
                    className="flex-1 min-w-0 bg-transparent text-xs font-bold outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { key: "darkvision", label: "黑暗視覺" },
                    { key: "blindsight", label: "盲視" },
                    { key: "tremorsense", label: "震顫感知" },
                    { key: "truesight", label: "真實視覺" }
                  ].map(sn => (
                    <div
                      key={sn.key}
                      className="flex items-center bg-mirage-50 dark:bg-mirage-900 rounded-full border border-mirage-200 dark:border-mirage-800 px-3 h-8 gap-1.5"
                    >
                      <EyeVisionIcon className="size-3 text-indigo-400 shrink-0" />
                      <span className="text-[10px] font-black text-mirage-400 shrink-0">
                        {sn.label}
                      </span>
                      <input
                        type="number"
                        min={0}
                        step={5}
                        value={(editingFormModal as any)[sn.key] ?? 0}
                        onChange={e =>
                          setEditingFormModal({
                            ...editingFormModal,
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

              {/* Damage Defense */}
              <div className="flex flex-col gap-2 pt-2 border-t border-mirage-200 dark:border-mirage-800">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-black text-mirage-400">傷害防禦</span>
                    <div className="flex items-center gap-1.5 text-[10px] font-bold">
                      <span className="text-amber-400">抗性</span>
                      <span className="text-cyan-400">免疫</span>
                      <span className="text-rose-400">易傷</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setResVulPickerOpen(prev => !prev);
                    }}
                    className="w-7 h-7 rounded-full bg-[#bb99ff]/15 hover:bg-[#bb99ff]/30 text-[#bb99ff] flex items-center justify-center outline-none"
                    aria-label="傷害防禦"
                  >
                    <PlusIcon className="size-3.5" />
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5 min-h-[24px]">
                  {(editingFormModal.immunities || []).map(im => (
                    <button
                      key={`imm-${im}`}
                      type="button"
                      onClick={() => cycleFormDamageAffinity(im)}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-cyan-500/20 text-cyan-300 border border-cyan-400/40 outline-none"
                    >
                      <ImmunityStarIcon />
                      <span>{DAMAGE_TYPES[im] || im}</span>
                    </button>
                  ))}
                  {(editingFormModal.resistances || []).map(r => (
                    <button
                      key={`res-${r}`}
                      type="button"
                      onClick={() => cycleFormDamageAffinity(r)}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-amber-500/20 text-amber-300 border border-amber-400/40 outline-none"
                    >
                      <ResistShieldIcon />
                      <span>{DAMAGE_TYPES[r] || r}</span>
                    </button>
                  ))}
                  {(editingFormModal.vulnerabilities || []).map(v => (
                    <button
                      key={`vul-${v}`}
                      type="button"
                      onClick={() => cycleFormDamageAffinity(v)}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-rose-500/20 text-rose-300 border border-rose-400/40 outline-none"
                    >
                      <VulnerableCrackIcon />
                      <span>{DAMAGE_TYPES[v] || v}</span>
                    </button>
                  ))}
                </div>

                {resVulPickerOpen && (
                  <div className="p-2.5 rounded-2xl bg-mirage-50 dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 grid grid-cols-4 gap-1.5 animate-in fade-in">
                    {Object.entries(DAMAGE_TYPES)
                      .filter(([k]) => k !== "none")
                      .map(([k, lbl]) => {
                        const isRes = (editingFormModal.resistances || []).includes(k);
                        const isImm = (editingFormModal.immunities || []).includes(k);
                        const isVul = (editingFormModal.vulnerabilities || []).includes(k);
                        return (
                          <button
                            key={k}
                            type="button"
                            onClick={() => cycleFormDamageAffinity(k)}
                            className={cn(
                              "py-1 px-2 rounded-full text-[11px] font-bold border transition-all outline-none flex items-center justify-center gap-1",
                              isRes
                                ? "bg-amber-500/25 border-amber-400 text-amber-300"
                                : isImm
                                ? "bg-cyan-500/25 border-cyan-400 text-cyan-300"
                                : isVul
                                ? "bg-rose-500/25 border-rose-400 text-rose-300"
                                : "bg-white dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 text-mirage-400"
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
                )}
              </div>

              {/* Condition Immunities */}
              <div className="flex flex-col gap-2 pt-2 border-t border-mirage-200 dark:border-mirage-800">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-mirage-400">狀態免疫</span>
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setFormCondPickerOpen(prev => !prev);
                    }}
                    className="w-7 h-7 rounded-full bg-[#bb99ff]/15 hover:bg-[#bb99ff]/30 text-[#bb99ff] flex items-center justify-center outline-none"
                    aria-label="狀態免疫"
                  >
                    <PlusIcon className="size-3.5" />
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5 min-h-[24px]">
                  {(editingFormModal.conditionImmunities || []).map(cid => (
                    <button
                      key={cid}
                      type="button"
                      onClick={() => toggleFormConditionImmunity(cid)}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-rose-500/20 text-rose-200 border border-rose-400/40 outline-none"
                    >
                      <ConditionBanIcon />
                      <span>{CONDITIONS_2024[cid] || cid}</span>
                    </button>
                  ))}
                </div>

                {formCondPickerOpen && (
                  <div className="p-2.5 rounded-2xl bg-mirage-50 dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 grid grid-cols-5 gap-1.5 animate-in fade-in">
                    {Object.entries(CONDITIONS_2024).map(([cid, label]) => {
                      const active = (editingFormModal.conditionImmunities || []).includes(cid);
                      return (
                        <button
                          key={cid}
                          type="button"
                          onClick={() => toggleFormConditionImmunity(cid)}
                          className={cn(
                            "py-1 px-1 rounded-full text-[11px] font-bold border transition-all outline-none text-center",
                            active
                              ? "bg-rose-500/25 border-rose-400 text-rose-200"
                              : "bg-white dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 text-mirage-400"
                          )}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Form Exclusive Actions */}
              <div className="pt-2 border-t border-mirage-200 dark:border-mirage-800 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-[#bb99ff]">型態專屬動作</span>
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      const newEntry: FormActionEntry = {
                        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
                        name: "天生攻擊",
                        hitStat: "str",
                        flatHit: 0,
                        isProficient: true,
                        addModToDamage: true,
                        damageDice: "1d8",
                        damageBonus: 0,
                        damageType: "slashing",
                        description: ""
                      };
                      setEditingFormModal({
                        ...editingFormModal,
                        extraActions: [...(editingFormModal.extraActions || []), newEntry]
                      });
                    }}
                    className="px-2.5 py-0.5 rounded-full bg-[#bb99ff]/15 text-[#bb99ff] text-[11px] font-bold outline-none"
                  >
                    + 新增
                  </button>
                </div>

                {(editingFormModal.extraActions || []).map((ea, eIdx) => {
                  const delKey = `ea-${ea.id}`;
                  const isConfirming = confirmDeleteKey === delKey;
                  return (
                    <div
                      key={ea.id}
                      className="p-2.5 rounded-2xl bg-mirage-50 dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 flex flex-col gap-2"
                    >
                      <div className="flex items-center gap-2">
                        <div className="flex-1 flex items-center bg-white dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 h-8 px-3 gap-1.5">
                          <span className="text-[10px] font-black text-mirage-400 shrink-0">名稱</span>
                          <input
                            type="text"
                            value={ea.name}
                            onChange={e => {
                              const next = [...(editingFormModal.extraActions || [])];
                              next[eIdx] = { ...ea, name: e.target.value };
                              setEditingFormModal({ ...editingFormModal, extraActions: next });
                            }}
                            placeholder="爪擊、啃咬"
                            className="flex-1 min-w-0 bg-transparent text-xs font-bold outline-none"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            confirmOrRunDelete(delKey, () =>
                              setEditingFormModal({
                                ...editingFormModal,
                                extraActions: (editingFormModal.extraActions || []).filter(
                                  (_, i) => i !== eIdx
                                )
                              })
                            )
                          }
                          aria-label="刪除動作"
                          className={cn(
                            "p-1.5 rounded-full outline-none transition-colors shrink-0",
                            isConfirming
                              ? "bg-rose-600 text-white"
                              : "text-mirage-400 hover:text-rose-500"
                          )}
                        >
                          {isConfirming ? (
                            <Cross2Icon className="size-3.5" />
                          ) : (
                            <TrashIcon className="size-3.5" />
                          )}
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        <Select
                          value={ea.hitStat}
                          onValueChange={(v: any) => {
                            playClickSound();
                            const next = [...(editingFormModal.extraActions || [])];
                            next[eIdx] = { ...ea, hitStat: v };
                            setEditingFormModal({ ...editingFormModal, extraActions: next });
                          }}
                        >
                          <SelectTrigger className="h-8 rounded-full bg-white dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 text-[11px] font-bold px-3">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent position="popper" className="z-[9999] rounded-xl">
                            <SelectItem value="str">力量命中</SelectItem>
                            <SelectItem value="dex">敏捷命中</SelectItem>
                            <SelectItem value="finesse">靈巧命中</SelectItem>
                            <SelectItem value="flat">固定命中</SelectItem>
                            <SelectItem value="none">不擲命中</SelectItem>
                          </SelectContent>
                        </Select>

                        {ea.hitStat !== "none" && (
                          <div className="flex items-center bg-white dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-3 h-8 gap-1.5">
                            <span className="text-[10px] font-black text-sky-400 shrink-0">
                              {ea.hitStat === "flat" ? "命中" : "額外"}
                            </span>
                            <input
                              type="number"
                              value={ea.flatHit ?? 0}
                              onChange={e => {
                                const next = [...(editingFormModal.extraActions || [])];
                                next[eIdx] = { ...ea, flatHit: Number(e.target.value) };
                                setEditingFormModal({ ...editingFormModal, extraActions: next });
                              }}
                              className="flex-1 min-w-0 bg-transparent text-center text-xs font-black outline-none"
                            />
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-1.5">
                        <div className="flex items-center bg-white dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2.5 h-8 gap-1">
                          <span className="text-[10px] font-black text-mirage-400 shrink-0">骰數</span>
                          <input
                            type="text"
                            value={ea.damageDice}
                            onChange={e => {
                              const next = [...(editingFormModal.extraActions || [])];
                              next[eIdx] = { ...ea, damageDice: e.target.value };
                              setEditingFormModal({ ...editingFormModal, extraActions: next });
                            }}
                            placeholder="2d6"
                            className="flex-1 min-w-0 bg-transparent text-center text-xs font-bold outline-none"
                          />
                        </div>

                        <div className="flex items-center bg-white dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2.5 h-8 gap-1">
                          <span className="text-[10px] font-black text-rose-400 shrink-0">加值</span>
                          <input
                            type="number"
                            value={ea.damageBonus ?? 0}
                            onChange={e => {
                              const next = [...(editingFormModal.extraActions || [])];
                              next[eIdx] = { ...ea, damageBonus: Number(e.target.value) };
                              setEditingFormModal({ ...editingFormModal, extraActions: next });
                            }}
                            className="flex-1 min-w-0 bg-transparent text-center text-xs font-black outline-none"
                          />
                        </div>

                        <Select
                          value={ea.damageType}
                          onValueChange={v => {
                            playClickSound();
                            const next = [...(editingFormModal.extraActions || [])];
                            next[eIdx] = { ...ea, damageType: v };
                            setEditingFormModal({ ...editingFormModal, extraActions: next });
                          }}
                        >
                          <SelectTrigger className="h-8 rounded-full bg-white dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 text-[11px] font-bold px-2.5">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent position="popper" className="z-[9999] rounded-xl max-h-44">
                            {Object.entries(DAMAGE_TYPES).map(([k, v]) => (
                              <SelectItem key={k} value={k}>
                                {v}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <input
                        type="text"
                        value={ea.description || ""}
                        onChange={e => {
                          const next = [...(editingFormModal.extraActions || [])];
                          next[eIdx] = { ...ea, description: e.target.value };
                          setEditingFormModal({ ...editingFormModal, extraActions: next });
                        }}
                        placeholder="動作附註..."
                        className="w-full h-8 rounded-full bg-white dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 px-3 text-[11px] outline-none"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="shrink-0 px-5 py-3 bg-mirage-50 dark:bg-mirage-900 border-t border-mirage-200 dark:border-mirage-800 flex justify-end gap-2">
              <Button
                variant="ghost"
                className="rounded-full text-xs font-bold h-8 px-4 text-mirage-500"
                onClick={() => {
                  playClickSound();
                  setEditingFormModal(null);
                  setResVulPickerOpen(false);
                }}
              >
                取消
              </Button>
              <Button
                style={{ backgroundColor: "#bb99ff", color: "#0f172a" }}
                className="rounded-full text-xs font-black h-8 px-6 border-none"
                onClick={handleSaveSubForm}
              >
                儲存型態
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Full-Width Dual-Pane Rich Text Editor Overlay */}
      {richEditorOpen && (
        <RichTextEditorModal
          title={`動作說明排版：${form.name || "未命名項目"}`}
          initialValue={form.description}
          onSave={nextVal => setForm(prev => ({ ...prev, description: nextVal }))}
          onClose={() => setRichEditorOpen(false)}
        />
      )}
    </div>
  );
}