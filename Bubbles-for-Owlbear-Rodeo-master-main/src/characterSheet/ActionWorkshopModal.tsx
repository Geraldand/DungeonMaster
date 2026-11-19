// File: src/characterSheet/ActionWorkshopModal.tsx
import { useState, useEffect, useRef } from "react";
import OBR from "@owlbear-rodeo/sdk";
import {
  Cross2Icon,
  QuestionMarkCircledIcon,
  PlusIcon,
  TrashIcon,
  UploadIcon,
  ImageIcon,
  CheckIcon,
  BookmarkIcon,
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
  InventoryItem,
  PassiveBonusRule,
  BonusTargetType,
  FormSwitchConfig,
  FormActionEntry
} from "@/metadataHelpers/TokenType";
import { getPluginId, PLUGIN_METADATA_ID } from "@/getPluginId";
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
  QUICK_BROWSE_TEMPLATES,
  parseItemToActionSuggestions
} from "@/constants/dndSettings";
import { getAbilityModifier, getProficiencyBonus, formatModifier } from "@/dndCalculations";
import {
  playClickSound,
  getTypeBadge,
  getActionForms,
  ActionDetailContent,
  HitBadgeIcon,
  DamageBadgeIcon,
  HealBadgeIcon,
  ShieldBadgeIcon,
  EyeVisionIcon,
  SpeedBootIcon,
  ResistShieldIcon,
  VulnerableCrackIcon,
  CardPreviewIcon,
  ModalPreviewIcon,
  MorphIcon
} from "./SheetComponents";
import {
  CroppedImage,
  ImageCropper,
  DEFAULT_IMAGE_CROP,
  compressImageFile
} from "./ImageCropper";

const DEFAULT_HELP_TEXT =
  "滑鼠移至任意問號圖標，即可於此處檢視規則指引；右側預覽可切換側邊欄卡片或詳情彈窗檢視效果。";

function createBlankForm(name: string = "新型態"): FormSwitchConfig {
  return {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    formName: name,
    tokenImageUrl: "",
    tempHp: 0,
    acMode: "none",
    acValue: 15,
    darkvision: 0,
    overrideStr: 0,
    overrideDex: 0,
    overrideCon: 0,
    overrideInt: 0,
    overrideWis: 0,
    overrideCha: 0,
    speedNote: "",
    resistances: [],
    vulnerabilities: [],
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
    isProficient: true,
    addModToDamage: true,
    damageDice: "1d8",
    damageType: "none",
    description: "",
    flatBonus: 0,
    bonusTarget: "both",
    hasHit: false,
    hasDamage: false,
    hasSaveDc: false,
    saveAbility: "dex",
    saveDcMode: "formula",
    saveDcAbility: "str",
    saveDcFixed: 13,
    saveHalfOnSuccess: true,
    appliedConditions: [],
    targetEffect: "none",
    linkedInventoryId: "",
    consumeLinkedItem: false,
    isPassiveActive: true,
    passiveBonuses: [],
    hasFormSwitch: false,
    isFormActive: false,
    activeFormId: "",
    formConfigs: []
  };
}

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
  const [leftPaneMode, setLeftPaneMode] = useState<"manage" | "library">(
    initialMode === "library" ? "library" : "manage"
  );
  const [libraryFilter, setLibraryFilter] = useState<"inventory" | "weapons" | "feats" | "classes">("inventory");
  const [tagFilter, setTagFilter] = useState<string>("all");
  const [previewMode, setPreviewMode] = useState<"card" | "modal">("card");
  const [activeHelpText, setActiveHelpText] = useState<string>(DEFAULT_HELP_TEXT);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [openSection, setOpenSection] = useState<"combat" | "target" | "passive" | "image">("combat");
  const [selectedInvItem, setSelectedInvItem] = useState<InventoryItem | null>(null);
  const [autoDetectNotes, setAutoDetectNotes] = useState<string[]>([]);
  const [initialized, setInitialized] = useState(false);

  // Scheme Alpha popovers & Scheme A multi-form sub-modal
  const [conditionPickerOpen, setConditionPickerOpen] = useState(false);
  const [editingFormModal, setEditingFormModal] = useState<FormSwitchConfig | null>(null);
  const [resVulPickerOpen, setResVulPickerOpen] = useState(false);

  // Double-click confirmation state for destructive deletes
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  const [form, setForm] = useState<CustomAction>(() => createBlankAction(defaultTag || "一般"));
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
    setForm({
      ...blank,
      ...act,
      weaponCategory: act.weaponCategory || "none",
      weaponMastery: act.weaponMastery || "none",
      targetEffect: act.targetEffect || "none",
      appliedConditions: act.appliedConditions || [],
      passiveBonuses: act.passiveBonuses || [],
      formConfigs: normalizedForms,
      hasHit: act.hasHit ?? act.isWeapon ?? false,
      hasDamage: act.hasDamage ?? act.isWeapon ?? false
    });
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
    const load = async () => {
      const items = await OBR.scene.items.getItems([tokenId]);
      if (items.length > 0 && isMounted) {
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

    const unsub = OBR.scene.items.onChange(items => {
      const found = items.find(i => i.id === tokenId);
      if (found && isMounted) {
        setToken(parseItems([found])[0]);
      }
    });

    return () => {
      isMounted = false;
      unsub();
    };
  }, [tokenId, actionId, initialized]);

  if (!token) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-mirage-950 text-white text-xs font-bold">
        載入設定工坊中...
      </div>
    );
  }

  const inventory = token.inventory || [];
  const manageableActions = token.actions.filter(
    a => !a.id.startsWith("basic-") && (a.tag || "") !== "基礎"
  );
  const existingTags = Array.from(
    new Set(["一般", ...manageableActions.map(a => a.tag || "一般")])
  ).filter(t => Boolean(t) && t !== "基礎");

  const handleImportFromInventoryItem = (item: InventoryItem) => {
    playClickSound();
    setSelectedInvItem(item);
    const parsed = parseItemToActionSuggestions(item.name, item.description || "");
    setAutoDetectNotes(parsed.notes);

    setForm(prev => ({
      ...createBlankAction(prev.tag && prev.tag !== "基礎" ? prev.tag : "武器攻擊"),
      name: item.name,
      description: item.description || "",
      imageUrl: item.imageUrl || "",
      imageCrop: item.imageCrop || { ...DEFAULT_IMAGE_CROP },
      linkedInventoryId: item.id,
      weaponCategory: parsed.weaponCategory,
      attackType: parsed.attackType,
      weaponStat: parsed.weaponStat,
      damageDice: parsed.damageDice || "1d6",
      damageType: parsed.damageType,
      weaponMastery: parsed.weaponMastery,
      weaponRange: parsed.weaponRange,
      flatBonus: parsed.flatBonus,
      hasHit: parsed.hasHit,
      hasDamage: parsed.hasDamage,
      targetEffect: parsed.targetEffect,
      consumeLinkedItem: parsed.targetEffect !== "none"
    }));

    if (parsed.targetEffect !== "none") setOpenSection("target");
    else setOpenSection("combat");
    triggerToast(`已帶入「${item.name}」並自動解析規則`);
  };

  const handleApplyQuickTemplate = (tplPreset: Record<string, any>) => {
    playClickSound();
    setSelectedInvItem(null);
    setAutoDetectNotes([]);
    const blank = createBlankAction(tplPreset.tag || form.tag || "一般");
    const formsList = tplPreset.formConfig
      ? [
          {
            ...createBlankForm(tplPreset.formConfig.formName || tplPreset.name),
            ...tplPreset.formConfig
          }
        ]
      : [];
    setForm({
      ...blank,
      ...tplPreset,
      formConfigs: formsList,
      id: ""
    });
    if (tplPreset.hasFormSwitch || (tplPreset.passiveBonuses && tplPreset.passiveBonuses.length > 0)) {
      setOpenSection("passive");
    } else if (tplPreset.targetEffect && tplPreset.targetEffect !== "none") {
      setOpenSection("target");
    } else {
      setOpenSection("combat");
    }
    triggerToast(`已套用範本「${tplPreset.name}」`);
  };

  const handleQuickReclassify = async (targetAct: CustomAction, nextTag: string) => {
    playClickSound();
    const updatedAct: CustomAction = { ...targetAct, tag: nextTag };
    const actionsKey = getPluginId("actions");
    await OBR.scene.items.updateItems([tokenId], items => {
      if (items.length === 0) return;
      const item = items[0];
      const baseArr = Array.isArray(item.metadata[actionsKey])
        ? [...(item.metadata[actionsKey] as any[])]
        : [];
      const idx = baseArr.findIndex(a => a.id === targetAct.id);
      if (idx !== -1) baseArr[idx] = updatedAct;
      else baseArr.push(updatedAct);
      item.metadata[actionsKey] = baseArr;
      item.metadata[`${actionsKey}_${targetAct.id}`] = updatedAct;
    });

    if (form.id === targetAct.id) {
      setForm(prev => ({ ...prev, tag: nextTag }));
    }
    triggerToast(`已將「${targetAct.name}」移至「${nextTag}」`);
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
      hasFormSwitch: Boolean(form.hasFormSwitch || normalizedForms.length > 0),
      formConfigs: normalizedForms,
      formConfig: normalizedForms[0]
    };

    const actionsKey = getPluginId("actions");
    const flatKey = `${actionsKey}_${finalId}`;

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

      const baseArr = Array.isArray(item.metadata[actionsKey])
        ? [...(item.metadata[actionsKey] as any[])]
        : [];
      const idx = baseArr.findIndex(a => a.id === finalId);
      if (idx !== -1) baseArr[idx] = finalAction;
      else baseArr.push(finalAction);

      item.metadata[actionsKey] = baseArr;
      item.metadata[flatKey] = finalAction;
    });

    if (keepOpenForNext) {
      setSelectedInvItem(null);
      setAutoDetectNotes([]);
      setForm(createBlankAction(safeTag));
      triggerToast(`已儲存「${finalAction.name}」，可繼續建立下一個`);
    } else {
      await OBR.modal.close("com.yourname.character-sheet-extension/action-workshop");
    }
  };

  const handleAddPassiveRule = () => {
    playClickSound();
    const newRule: PassiveBonusRule = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      target: "all_hit",
      skillKey: "perception",
      value: 1,
      extraDice: "",
      grantAdvantage: false
    };
    setForm(prev => ({
      ...prev,
      passiveBonuses: [...(prev.passiveBonuses || []), newRule]
    }));
  };

  const handleSaveSubForm = () => {
    if (!editingFormModal) return;
    playClickSound();
    const savedForm: FormSwitchConfig = {
      ...editingFormModal,
      id: editingFormModal.id || Date.now().toString(36),
      formName: (editingFormModal.formName || "").trim() || "未命名型態"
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
  };

  // Cycle damage type: none -> resistance -> vulnerability -> none
  const cycleFormDamageAffinity = (dmgKey: string) => {
    if (!editingFormModal) return;
    playClickSound();
    const res = editingFormModal.resistances || [];
    const vul = editingFormModal.vulnerabilities || [];
    if (res.includes(dmgKey)) {
      setEditingFormModal({
        ...editingFormModal,
        resistances: res.filter(r => r !== dmgKey),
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

  // Live Preview Computations
  const profBonus = getProficiencyBonus(token.level || 1);
  let abilityMod = 0;
  if (form.weaponStat === "finesse") {
    abilityMod = Math.max(
      getAbilityModifier(token.abilities.str),
      getAbilityModifier(token.abilities.dex)
    );
  } else if (form.weaponStat && form.weaponStat !== "none") {
    abilityMod = getAbilityModifier(token.abilities[form.weaponStat] || 10);
  }

  const isBothOrHit = !form.bonusTarget || form.bonusTarget === "both" || form.bonusTarget === "hit";
  const isBothOrDmg = !form.bonusTarget || form.bonusTarget === "both" || form.bonusTarget === "damage";
  const hitTotal =
    (form.weaponStat === "none" ? 0 : abilityMod) +
    (form.isProficient ? profBonus : 0) +
    (isBothOrHit ? Number(form.flatBonus || 0) : 0);
  const dmgFlat =
    (form.weaponStat === "none" || form.addModToDamage === false ? 0 : abilityMod) +
    (isBothOrDmg ? Number(form.flatBonus || 0) : 0);
  const dmgPreview = `${form.damageDice || "1d6"}${dmgFlat !== 0 ? formatModifier(dmgFlat) : ""}`;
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

  const filteredManageActions = manageableActions.filter(a =>
    tagFilter === "all" ? true : (a.tag || "一般") === tagFilter
  );

  const formList = form.formConfigs || [];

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
        <div className="flex items-center gap-2.5">
          <h2 className="text-base font-black">動作與能力設定工坊</h2>
          <span className="text-xs font-bold text-[#bb99ff] bg-[#bb99ff]/15 px-3 py-0.5 rounded-full">
            {form.id ? `編輯中：${form.name || "未命名"}` : "建立新項目"}
          </span>
        </div>

        <button
          type="button"
          onClick={() => OBR.modal.close("com.yourname.character-sheet-extension/action-workshop")}
          className="w-8 h-8 rounded-full bg-mirage-100 dark:bg-mirage-800 hover:bg-rose-500 hover:text-white flex items-center justify-center transition-colors outline-none"
        >
          <Cross2Icon className="size-4" />
        </button>
      </div>

      {/* 3-Column Workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-12 divide-x divide-mirage-200 dark:divide-mirage-800 overflow-hidden">
        {/* LEFT COLUMN (3 Cols): Organizer & Quick Browse Library */}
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
              <LayersIcon className="size-3.5" /> 現有分類
            </button>
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setLeftPaneMode("library");
              }}
              className={cn(
                "flex-1 py-1.5 text-xs font-bold rounded-full transition-all outline-none flex items-center justify-center gap-1",
                leftPaneMode === "library"
                  ? "bg-white dark:bg-mirage-800 text-[#bb99ff] shadow-sm"
                  : "text-mirage-500"
              )}
            >
              <BookmarkIcon className="size-3.5" /> 快速閱覽庫
            </button>
          </div>

          {leftPaneMode === "manage" ? (
            <>
              <div className="flex items-center gap-1.5 shrink-0">
                <Select value={tagFilter} onValueChange={setTagFilter}>
                  <SelectTrigger className="h-8 flex-1 rounded-full bg-white dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 text-xs font-bold px-3">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper" className="z-[9999] rounded-2xl">
                    <SelectItem value="all" className="rounded-xl text-xs font-bold">
                      全部分類 ({manageableActions.length})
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
                    setForm(createBlankAction(tagFilter === "all" ? "一般" : tagFilter));
                  }}
                  className="h-8 px-3 rounded-full bg-[#bb99ff] text-slate-950 text-xs font-black shrink-0 hover:opacity-90 outline-none flex items-center gap-1"
                >
                  <PlusIcon className="size-3.5" /> 新增
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto editor-scrollbar flex flex-col gap-1.5 pr-0.5">
                {filteredManageActions.length === 0 ? (
                  <div className="text-center text-xs font-bold text-mirage-400 py-8">
                    此分類尚無自訂項目
                  </div>
                ) : (
                  filteredManageActions.map(act => {
                    const isCurrent = form.id === act.id;
                    return (
                      <div
                        key={act.id}
                        onClick={() => {
                          playClickSound();
                          loadActionIntoEditor(act, inventory);
                        }}
                        className={cn(
                          "p-2.5 rounded-2xl border cursor-pointer transition-all flex flex-col gap-1.5",
                          isCurrent
                            ? "bg-[#bb99ff]/15 border-[#bb99ff]"
                            : "bg-white dark:bg-mirage-950 border-mirage-200/70 dark:border-mirage-800/70 hover:border-mirage-400"
                        )}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-black truncate">{act.name}</span>
                          <span className={cn("text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0", getTypeBadge(act.type))}>
                            {ACTION_TYPE_LABELS[act.type] || act.type}
                          </span>
                        </div>

                        <div
                          onClick={e => e.stopPropagation()}
                          className="flex items-center justify-between gap-1"
                        >
                          <span className="text-[10px] font-bold text-mirage-400">歸屬分類</span>
                          <Select
                            value={act.tag || "一般"}
                            onValueChange={val => handleQuickReclassify(act, val)}
                          >
                            <SelectTrigger className="h-6 w-24 rounded-full bg-mirage-100 dark:bg-mirage-900 border-none text-[10px] font-bold px-2">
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
                      </div>
                    );
                  })
                )}
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-1 shrink-0">
                {[
                  { id: "inventory", label: "背包物品" },
                  { id: "weapons", label: "2024 標準武器" },
                  { id: "feats", label: "戰鬥風格專長" },
                  { id: "classes", label: "職業與變身" }
                ].map(sub => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setLibraryFilter(sub.id as any);
                    }}
                    className={cn(
                      "py-1.5 px-2 rounded-full text-[11px] font-bold border transition-all outline-none",
                      libraryFilter === sub.id
                        ? "bg-[#bb99ff]/20 border-[#bb99ff] text-[#bb99ff]"
                        : "bg-white dark:bg-mirage-950 border-transparent text-mirage-500"
                    )}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto editor-scrollbar flex flex-col gap-1.5 pr-0.5">
                {libraryFilter === "inventory" ? (
                  inventory.length === 0 ? (
                    <div className="text-center text-xs font-bold text-mirage-400 py-8">
                      角色背包內尚無物品
                    </div>
                  ) : (
                    inventory.map(invItem => (
                      <button
                        key={invItem.id}
                        type="button"
                        onClick={() => handleImportFromInventoryItem(invItem)}
                        className="p-2.5 rounded-2xl bg-white dark:bg-mirage-950 border border-mirage-200/70 dark:border-mirage-800/70 hover:border-[#bb99ff] text-left transition-all flex items-center gap-2 outline-none"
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
                            {invItem.description || "點擊帶入並自動解析規則"}
                          </div>
                        </div>
                      </button>
                    ))
                  )
                ) : (
                  QUICK_BROWSE_TEMPLATES.filter(t => t.group === libraryFilter).map(tpl => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => handleApplyQuickTemplate(tpl.preset)}
                      className="p-2.5 rounded-2xl bg-white dark:bg-mirage-950 border border-mirage-200/70 dark:border-mirage-800/70 hover:border-[#bb99ff] text-left transition-all flex flex-col gap-0.5 outline-none"
                    >
                      <span className="text-xs font-black text-mirage-900 dark:text-mirage-50">
                        {tpl.name}
                      </span>
                      <span className="text-[10px] font-bold text-mirage-400">
                        {tpl.subtitle}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </>
          )}
        </div>

        {/* CENTER COLUMN (5 Cols): Compact Capsule Editor */}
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
              <p className="text-[11px] text-mirage-600 dark:text-gray-300 line-clamp-2">
                {selectedInvItem.description}
              </p>
              {autoDetectNotes.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-0.5">
                  {autoDetectNotes.map((note, idx) => (
                    <span
                      key={idx}
                      className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 text-[10px] font-bold"
                    >
                      {note}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Capsule 1: Name, Action Type, Tag & Multi-Charge */}
          <div className="p-3 rounded-3xl bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 flex flex-col gap-2 shrink-0 shadow-sm">
            <div className="flex items-center gap-2">
              <div className="flex-1 flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 h-9 px-3 gap-2">
                <span className="text-[10px] font-black text-mirage-400 shrink-0">名稱</span>
                <input
                  type="text"
                  value={form.name}
                  onChange={e => setForm({ ...form, name: e.target.value })}
                  placeholder="輸入動作或能力名稱..."
                  className="flex-1 min-w-0 bg-transparent text-xs font-black outline-none"
                />
              </div>

              <Select value={form.type} onValueChange={(v: any) => setForm({ ...form, type: v })}>
                <SelectTrigger className="w-28 h-9 rounded-full bg-mirage-50 dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 text-xs font-bold px-3">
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

            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex-1 min-w-[140px] flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 h-8 px-3 gap-1.5">
                <span className="text-[10px] font-black text-mirage-400 shrink-0">分類</span>
                <input
                  type="text"
                  value={form.tag}
                  onChange={e => setForm({ ...form, tag: e.target.value })}
                  placeholder="輸入或選取標籤"
                  className="flex-1 min-w-0 bg-transparent text-xs font-bold outline-none"
                />
                <Select value={existingTags.includes(form.tag) ? form.tag : "一般"} onValueChange={v => setForm({ ...form, tag: v })}>
                  <SelectTrigger className="w-5 h-5 p-0 border-none bg-transparent shadow-none" />
                  <SelectContent position="popper" className="z-[9999] rounded-2xl">
                    {existingTags.map(t => (
                      <SelectItem key={t} value={t} className="text-xs rounded-xl">
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-1.5 h-8 bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2.5 shrink-0">
                <Checkbox
                  checked={form.hasRestTracker}
                  onCheckedChange={chk => setForm({ ...form, hasRestTracker: Boolean(chk) })}
                  className="rounded-full"
                />
                <span className="text-[11px] font-bold">充能</span>
                {form.hasRestTracker && (
                  <>
                    <Select
                      value={form.restType || "short"}
                      onValueChange={(v: any) => setForm({ ...form, restType: v })}
                    >
                      <SelectTrigger className="h-6 border-none bg-transparent text-[11px] font-bold p-0 w-10">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent position="popper" className="z-[9999] rounded-xl">
                        <SelectItem value="short">短休</SelectItem>
                        <SelectItem value="long">長休</SelectItem>
                      </SelectContent>
                    </Select>
                    <button
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          restMaxMode: form.restMaxMode === "pb" ? "fixed" : "pb"
                        })
                      }
                      className={cn(
                        "px-1.5 py-0.5 rounded-full text-[10px] font-black outline-none",
                        form.restMaxMode === "pb"
                          ? "bg-[#bb99ff] text-slate-950"
                          : "bg-mirage-200 dark:bg-mirage-800 text-mirage-500"
                      )}
                      title="切換次數上限為固定數字或熟練加值"
                    >
                      {form.restMaxMode === "pb" ? `熟練(${profBonus})` : "次數"}
                    </button>
                    {form.restMaxMode !== "pb" && (
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={form.restMax ?? 1}
                        onChange={e => {
                          const v = Math.max(1, Number(e.target.value));
                          setForm({ ...form, restMax: v, restCurrent: v });
                        }}
                        className="w-7 h-5 text-center text-[11px] font-black bg-white dark:bg-mirage-900 rounded-full outline-none"
                      />
                    )}
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Section Switcher Pills */}
          <div className="grid grid-cols-4 gap-1 bg-mirage-200/70 dark:bg-mirage-900 p-1 rounded-full shrink-0">
            {[
              { id: "combat", label: "攻擊專精" },
              { id: "target", label: "治療目標" },
              { id: "passive", label: "加值型態" },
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

          {/* SECTION 1: Combat, Mastery & Save DC */}
          {openSection === "combat" && (
            <div className="p-3 rounded-3xl bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 flex flex-col gap-2.5 shrink-0 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black text-mirage-400">
                  檢定模式
                  <QuestionTrigger topic="武器攻擊請選命中與傷害；迫使敵方豁免的能力可選僅傷害並啟用豁免 DC；純被動特性請選無。" />
                </span>
                <div className="flex bg-mirage-50 dark:bg-mirage-950 p-0.5 rounded-full border border-mirage-200 dark:border-mirage-800">
                  {[
                    { val: "none", label: "無" },
                    { val: "attack", label: "僅命中" },
                    { val: "damage", label: "僅傷害" },
                    { val: "both", label: "命中+傷害" }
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

              <div className="grid grid-cols-2 gap-2">
                <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-3 h-8 gap-1.5">
                  <span className="text-[10px] font-black text-mirage-400 shrink-0">類別</span>
                  <Select
                    value={form.weaponCategory || "none"}
                    onValueChange={(v: any) => {
                      const catInfo = WEAPON_CATEGORIES[v] || WEAPON_CATEGORIES.none;
                      setForm({ ...form, weaponCategory: v, attackType: catInfo.attackType });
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
                  <QuestionTrigger topic="區分近戰或遠程武器，以自動套用對應的戰鬥風格與被動加值。" />
                </div>

                <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-3 h-8 gap-1.5">
                  <span className="text-[10px] font-black text-amber-500 shrink-0">專精</span>
                  <Select
                    value={form.weaponMastery || "none"}
                    onValueChange={v => {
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
                  <QuestionTrigger topic="2024 規則八大戰鬥專精，設定後將於卡片與詳情彈窗呈現專屬效果。" />
                </div>
              </div>

              {(form.hasHit || form.hasDamage) && (
                <>
                  <div className="grid grid-cols-3 gap-1.5">
                    <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2.5 h-8 gap-1">
                      <span className="text-[10px] font-black text-mirage-400 shrink-0">屬性</span>
                      <Select
                        value={form.weaponStat || "str"}
                        onValueChange={(v: any) => setForm({ ...form, weaponStat: v })}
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
                        value={form.damageType || "none"}
                        onValueChange={v => setForm({ ...form, damageType: v })}
                      >
                        <SelectTrigger className="h-7 border-none bg-transparent text-xs font-bold p-0 flex-1">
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

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, isProficient: !form.isProficient })}
                      className={cn(
                        "flex-1 h-8 rounded-full text-xs font-bold border transition-all outline-none",
                        form.isProficient
                          ? "bg-[#bb99ff]/20 border-[#bb99ff] text-[#bb99ff]"
                          : "bg-mirage-50 dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 text-mirage-400"
                      )}
                    >
                      熟練 +{profBonus}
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
                      +屬性 {formatModifier(abilityMod)}
                    </button>

                    <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2 h-8 gap-1">
                      <Select
                        value={form.bonusTarget || "both"}
                        onValueChange={(v: any) => setForm({ ...form, bonusTarget: v })}
                      >
                        <SelectTrigger className="h-6 border-none bg-transparent text-[11px] font-bold p-0 w-11">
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
                      <QuestionTrigger topic="魔法武器請選雙加 1；僅增加命中選命中；僅增加傷害選傷害。" />
                    </div>
                  </div>
                </>
              )}

              {/* Saving Throw DC */}
              <div className="pt-2 border-t border-mirage-100 dark:border-mirage-800 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-mirage-400">
                    目標豁免檢定與 DC
                    <QuestionTrigger topic="適用於戰技、龍裔吐息、炸彈或毒素等迫使目標進行豁免的能力。" />
                  </span>
                  <Checkbox
                    checked={Boolean(form.hasSaveDc)}
                    onCheckedChange={chk => setForm({ ...form, hasSaveDc: Boolean(chk) })}
                    className="rounded-full"
                  />
                </div>

                {form.hasSaveDc && (
                  <div className="grid grid-cols-3 gap-1.5">
                    <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2.5 h-8 gap-1">
                      <span className="text-[10px] font-black text-mirage-400 shrink-0">對方</span>
                      <Select
                        value={form.saveAbility || "dex"}
                        onValueChange={(v: any) => setForm({ ...form, saveAbility: v })}
                      >
                        <SelectTrigger className="h-7 border-none bg-transparent text-xs font-bold p-0 flex-1">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent position="popper" className="z-[9999] rounded-xl">
                          {Object.entries(ABILITY_NAMES).map(([k, v]) => (
                            <SelectItem key={k} value={k}>
                              {v}豁免
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2.5 h-8">
                      <Select
                        value={form.saveDcMode || "formula"}
                        onValueChange={(v: any) => setForm({ ...form, saveDcMode: v })}
                      >
                        <SelectTrigger className="h-7 border-none bg-transparent text-[11px] font-bold p-0 flex-1">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent position="popper" className="z-[9999] rounded-xl">
                          <SelectItem value="formula">公式計算</SelectItem>
                          <SelectItem value="fixed">固定數值</SelectItem>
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
                        <span className="text-[10px] font-black text-violet-400 shrink-0">吃</span>
                        <Select
                          value={form.saveDcAbility || "str"}
                          onValueChange={(v: any) => setForm({ ...form, saveDcAbility: v })}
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
                )}
              </div>
            </div>
          )}

          {/* SECTION 2: Target Interaction + Scheme Alpha Compact Condition Picker (No Description Box) */}
          {openSection === "target" && (
            <div className="p-3 rounded-3xl bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 flex flex-col gap-3 shrink-0 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black text-mirage-400">
                  擲骰後目標互動
                  <QuestionTrigger topic="啟用後，點擊數值膠囊會自動算出點數並彈出多選目標視窗，支援全額與半額套用給多名角色。" />
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: "none", label: "一般擲骰" },
                  { id: "heal", label: "恢復生命值" },
                  { id: "temp_hp", label: "賦予臨時生命" },
                  { id: "damage", label: "扣除目標生命" }
                ].map(mode => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setForm({
                        ...form,
                        targetEffect: mode.id as any,
                        hasDamage: mode.id !== "none" ? true : form.hasDamage
                      });
                    }}
                    className={cn(
                      "py-1.5 px-3 rounded-full text-xs font-bold border transition-all outline-none",
                      (form.targetEffect || "none") === mode.id
                        ? "bg-emerald-500/20 border-emerald-500 text-emerald-400"
                        : "bg-mirage-50 dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 text-mirage-500"
                    )}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              {form.targetEffect && form.targetEffect !== "none" && (
                <div className="flex flex-col gap-2 pt-1">
                  <div className="grid grid-cols-3 gap-1.5">
                    <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2.5 h-8 gap-1">
                      <span className="text-[10px] font-black text-mirage-400 shrink-0">骰數</span>
                      <input
                        type="text"
                        value={form.damageDice || ""}
                        onChange={e => setForm({ ...form, damageDice: e.target.value })}
                        placeholder="2d4"
                        className="flex-1 min-w-0 bg-transparent text-center text-xs font-bold outline-none"
                      />
                    </div>

                    <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2.5 h-8 gap-1">
                      <span className="text-[10px] font-black text-mirage-400 shrink-0">屬性</span>
                      <Select
                        value={
                          ["none", "str", "dex", "con", "int", "wis", "cha"].includes(form.weaponStat)
                            ? form.weaponStat
                            : "none"
                        }
                        onValueChange={(v: any) =>
                          setForm({ ...form, weaponStat: v, addModToDamage: v !== "none" })
                        }
                      >
                        <SelectTrigger className="h-7 border-none bg-transparent text-xs font-bold p-0 flex-1">
                          <SelectValue placeholder="無" />
                        </SelectTrigger>
                        <SelectContent position="popper" className="z-[9999] rounded-2xl">
                          <SelectItem value="none">不加屬性</SelectItem>
                          {Object.entries(ABILITY_NAMES).map(([k, v]) => (
                            <SelectItem key={k} value={k}>
                              {v}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-2.5 h-8 gap-1">
                      <span className="text-[10px] font-black text-mirage-400 shrink-0">加值</span>
                      <input
                        type="number"
                        value={form.flatBonus ?? 0}
                        onChange={e =>
                          setForm({ ...form, flatBonus: Number(e.target.value), bonusTarget: "both" })
                        }
                        className="flex-1 min-w-0 bg-transparent text-center text-xs font-black outline-none"
                      />
                    </div>
                  </div>

                  {form.linkedInventoryId && (
                    <label className="flex items-center gap-2 cursor-pointer bg-mirage-50 dark:bg-mirage-950 px-3.5 py-1.5 rounded-full border border-mirage-200 dark:border-mirage-800 text-xs font-bold">
                      <Checkbox
                        checked={Boolean(form.consumeLinkedItem)}
                        onCheckedChange={chk =>
                          setForm({ ...form, consumeLinkedItem: Boolean(chk) })
                        }
                        className="rounded-full"
                      />
                      <span>套用後自動扣除 1 個背包綁定物品數量</span>
                    </label>
                  )}
                </div>
              )}

              {/* Scheme Alpha: Single-Row Chosen Conditions + Compact Popup Grid */}
              <div className="pt-2 border-t border-mirage-100 dark:border-mirage-800 flex flex-col gap-2 relative">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-mirage-400">
                    附加狀態
                    <QuestionTrigger topic="點擊加號展開官方十五種狀態快選面板，已選擇的狀態將於詳情彈窗顯示為精簡狀態膠囊。" />
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setConditionPickerOpen(prev => !prev);
                    }}
                    className="w-7 h-7 rounded-full bg-[#bb99ff]/20 hover:bg-[#bb99ff]/35 text-[#bb99ff] flex items-center justify-center outline-none transition-colors"
                    title="選擇附加狀態"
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

          {/* SECTION 3: 2-Column Passive Bonuses + Scheme A Multi-Form List */}
          {openSection === "passive" && (
            <div className="p-3 rounded-3xl bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 flex flex-col gap-3 shrink-0 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black text-mirage-400">
                  常駐或狀態加值
                  <QuestionTrigger topic="支援攻擊、傷害、護甲等級、先攻、黑暗視覺距離、豁免與指定技能加值；啟用時自動同步生效於角色卡。" />
                </span>
                <button
                  type="button"
                  onClick={handleAddPassiveRule}
                  className="px-2.5 py-1 rounded-full bg-[#bb99ff]/20 text-[#bb99ff] text-[11px] font-bold outline-none"
                >
                  + 新增規則
                </button>
              </div>

              {(form.passiveBonuses || []).length > 0 && (
                <div className="grid grid-cols-2 gap-1.5">
                  {(form.passiveBonuses || []).map((rule, rIdx) => {
                    const delKey = `pb-${rule.id}`;
                    const isConfirming = confirmDeleteKey === delKey;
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
                            <SelectContent position="popper" className="z-[9999] rounded-2xl max-h-56">
                              {Object.entries(BONUS_TARGET_LABELS).map(([k, v]) => (
                                <SelectItem key={k} value={k} className="text-xs rounded-xl">
                                  {v}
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
                            title={isConfirming ? "再點一次確認刪除" : "刪除規則"}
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

              {/* Scheme A: Multi-Form Switcher Capsule List + Independent Sub-Modal */}
              <div className="pt-2 border-t border-mirage-100 dark:border-mirage-800 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-mirage-400">
                    通用型態與多型態變身
                    <QuestionTrigger topic="可建立多個型態，例如德魯伊荒野形態下的不同野獸或多種戰鬥架勢；每個型態皆可設定獨立的 Token 變身圖、六大屬性、黑暗視覺、抗性易傷與專屬動作。" />
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setEditingFormModal(
                        createBlankForm(formList.length === 0 ? `${form.name || "主要"}型態` : `型態 ${formList.length + 1}`)
                      );
                    }}
                    className="px-2.5 py-1 rounded-full bg-purple-500/20 text-purple-300 text-[11px] font-bold outline-none flex items-center gap-1"
                  >
                    <PlusIcon className="size-3" /> 新增型態
                  </button>
                </div>

                {formList.length === 0 ? (
                  <div className="py-5 rounded-2xl bg-mirage-50 dark:bg-mirage-950 border border-dashed border-mirage-200 dark:border-mirage-800 text-center text-xs font-bold text-mirage-400">
                    尚未建立變身或切換型態
                  </div>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    {formList.map((fCfg, fIdx) => {
                      const delKey = `form-${fCfg.id || fIdx}`;
                      const isConfirming = confirmDeleteKey === delKey;
                      return (
                        <div
                          key={fCfg.id || fIdx}
                          onClick={() => {
                            playClickSound();
                            setEditingFormModal({ ...fCfg });
                          }}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-mirage-50 dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 hover:border-[#bb99ff] cursor-pointer transition-all"
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            {fCfg.tokenImageUrl ? (
                              <img
                                src={fCfg.tokenImageUrl}
                                alt={fCfg.formName}
                                className="w-8 h-8 rounded-full object-cover border border-[#bb99ff]/50 shrink-0"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-purple-500/20 text-purple-300 flex items-center justify-center shrink-0">
                                <MorphIcon className="size-4" />
                              </div>
                            )}

                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-black truncate">
                                {fCfg.formName || "未命名型態"}
                              </div>
                              <div className="flex items-center gap-2 text-[10px] font-bold text-mirage-400">
                                {fCfg.acMode && fCfg.acMode !== "none" && (
                                  <span>AC {fCfg.acValue}</span>
                                )}
                                {fCfg.tempHp ? <span>臨時 +{fCfg.tempHp}</span> : null}
                                {(fCfg.extraActions || []).length > 0 && (
                                  <span className="text-[#bb99ff]">
                                    {(fCfg.extraActions || []).length} 項專屬動作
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
                              className="p-1.5 rounded-full text-mirage-400 hover:text-[#bb99ff] outline-none"
                              title="編輯型態"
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
                              title={isConfirming ? "再點一次確認刪除型態" : "刪除型態"}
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
            </div>
          )}

          {/* SECTION 4: Image Cropper */}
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
                  從背包匯入會自動繼承物品圖片
                </div>
              )}
            </div>
          )}

          {/* Description Box Only Shown on Combat Tab */}
          {openSection === "combat" && (
            <textarea
              value={form.description}
              onChange={e => setForm({ ...form, description: e.target.value })}
              placeholder="輸入動作、特性或武器的詳細說明..."
              className="flex-1 min-h-[84px] w-full rounded-2xl bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 p-3 text-xs outline-none resize-none editor-scrollbar leading-relaxed shadow-sm"
            />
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
              <span className="text-[11px] font-black text-mirage-400 tracking-wider">
                即時預覽
              </span>
              <div className="flex items-center gap-1 bg-mirage-200/70 dark:bg-mirage-900 p-0.5 rounded-full">
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setPreviewMode("card");
                  }}
                  title="預覽側邊欄卡片"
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
                  title="預覽詳情彈窗"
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
                    {form.name || "未命名項目"}
                  </span>
                  <span className={cn("text-[11px] px-2.5 py-0.5 rounded-full font-bold shrink-0", getTypeBadge(form.type))}>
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
                        form.targetEffect === "heal"
                          ? "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-400/40"
                          : form.targetEffect === "temp_hp"
                          ? "bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-400/40"
                          : "bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-200 border-rose-300 dark:border-rose-400/40"
                      )}
                    >
                      {form.targetEffect === "heal" ? (
                        <HealBadgeIcon />
                      ) : form.targetEffect === "temp_hp" ? (
                        <ShieldBadgeIcon />
                      ) : (
                        <DamageBadgeIcon />
                      )}
                      <span>{dmgPreview}</span>
                      {form.damageType &&
                        form.damageType !== "none" &&
                        form.targetEffect !== "heal" &&
                        form.targetEffect !== "temp_hp" && (
                          <span className="opacity-85 font-bold">
                            {DAMAGE_TYPES[form.damageType]}
                          </span>
                        )}
                    </span>
                  )}

                  {form.hasSaveDc && previewSaveDc > 0 && (
                    <span className="bg-violet-100 dark:bg-violet-500/20 text-violet-800 dark:text-violet-200 px-2.5 py-0.5 rounded-full text-[11px] font-black border border-violet-300 dark:border-violet-400/40">
                      DC {previewSaveDc} {ABILITY_NAMES[form.saveAbility || "dex"]}
                    </span>
                  )}

                  {masteryInfo && masteryInfo.id !== "none" && (
                    <span className="bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-200 px-2.5 py-0.5 rounded-full text-[11px] font-black border border-amber-300 dark:border-amber-400/40">
                      {masteryInfo.name}
                      {masteryInfo.hasToppleSave ? ` DC ${toppleDc}` : ""}
                    </span>
                  )}

                  {formList.length > 0 && (
                    <span className="inline-flex items-center gap-1 bg-purple-100 dark:bg-purple-500/25 text-purple-800 dark:text-purple-200 px-2.5 py-0.5 rounded-full text-[11px] font-black border border-purple-300 dark:border-purple-400/40">
                      <MorphIcon />
                      <span>啟動型態</span>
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
              <ActionDetailContent
                act={form}
                profBonus={profBonus}
                tokenAbilities={token.abilities}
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
                  OBR.modal.close("com.yourname.character-sheet-extension/action-workshop")
                }
              >
                取消
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* SCHEME A: Independent Multi-Form Editor Sub-Modal */}
      {editingFormModal && (
        <div
          onClick={() => {
            setEditingFormModal(null);
            setResVulPickerOpen(false);
          }}
          className="fixed inset-0 z-[400] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-in fade-in duration-150"
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full max-w-[540px] max-h-[88vh] flex flex-col rounded-3xl bg-white dark:bg-[#1e2235] text-mirage-900 dark:text-white border border-mirage-200 dark:border-white/15 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
          >
            <div className="shrink-0 px-5 py-3.5 border-b border-mirage-200 dark:border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MorphIcon className="size-4 text-[#bb99ff]" />
                <h3 className="text-sm font-black">編輯型態設定</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingFormModal(null);
                  setResVulPickerOpen(false);
                }}
                className="p-1 text-gray-400 hover:text-white outline-none"
              >
                <Cross2Icon className="size-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto editor-scrollbar p-4 flex flex-col gap-3">
              {/* Form Name & Map Token Image Replacement Picker */}
              <div className="flex items-center gap-3">
                <div className="relative shrink-0">
                  {editingFormModal.tokenImageUrl ? (
                    <img
                      src={editingFormModal.tokenImageUrl}
                      alt={editingFormModal.formName}
                      className="w-12 h-12 rounded-full object-cover border-2 border-[#bb99ff]"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-mirage-100 dark:bg-black/30 border border-dashed border-mirage-300 dark:border-white/20 flex items-center justify-center text-mirage-400">
                      <ImageIcon className="size-5" />
                    </div>
                  )}
                </div>

                <div className="flex-1 flex flex-col gap-1.5 min-w-0">
                  <div className="flex items-center bg-mirage-50 dark:bg-black/30 rounded-full border border-mirage-200 dark:border-white/10 h-9 px-3 gap-2">
                    <span className="text-[10px] font-black text-mirage-400 shrink-0">型態名稱</span>
                    <input
                      type="text"
                      value={editingFormModal.formName || ""}
                      onChange={e =>
                        setEditingFormModal({ ...editingFormModal, formName: e.target.value })
                      }
                      placeholder="例如：棕熊、恐狼、狂暴"
                      className="flex-1 min-w-0 bg-transparent text-xs font-black outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-1.5">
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
                        } catch (err) {}
                      }}
                      className="px-3 py-1 rounded-full bg-[#bb99ff]/20 hover:bg-[#bb99ff]/35 text-[#bb99ff] text-[11px] font-bold outline-none flex items-center gap-1"
                    >
                      <UploadIcon className="size-3" /> 選擇變身 Token 圖片
                    </button>

                    {editingFormModal.tokenImageUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setEditingFormModal({
                            ...editingFormModal,
                            tokenImageUrl: "",
                            tokenImageData: undefined,
                            tokenGridData: undefined
                          })
                        }
                        className="px-2.5 py-1 rounded-full bg-rose-500/20 text-rose-300 text-[11px] font-bold outline-none"
                      >
                        維持預設圖
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Temp HP, AC Mode, AC Value */}
              <div className="grid grid-cols-3 gap-2">
                <div className="flex items-center bg-mirage-50 dark:bg-black/30 rounded-full border border-mirage-200 dark:border-white/10 px-3 h-8 gap-1.5">
                  <ShieldBadgeIcon />
                  <span className="text-[10px] font-black text-emerald-400 shrink-0">臨時</span>
                  <input
                    type="number"
                    value={editingFormModal.tempHp ?? 0}
                    onChange={e =>
                      setEditingFormModal({
                        ...editingFormModal,
                        tempHp: Math.max(0, Number(e.target.value))
                      })
                    }
                    className="flex-1 min-w-0 bg-transparent text-center text-xs font-black outline-none"
                  />
                </div>

                <div className="flex items-center bg-mirage-50 dark:bg-black/30 rounded-full border border-mirage-200 dark:border-white/10 px-3 h-8">
                  <Select
                    value={editingFormModal.acMode || "none"}
                    onValueChange={(v: any) =>
                      setEditingFormModal({ ...editingFormModal, acMode: v })
                    }
                  >
                    <SelectTrigger className="h-7 border-none bg-transparent text-xs font-bold p-0 flex-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper" className="z-[9999] rounded-xl">
                      <SelectItem value="none">AC 不變</SelectItem>
                      <SelectItem value="override">覆蓋 AC</SelectItem>
                      <SelectItem value="bonus">加減 AC</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center bg-mirage-50 dark:bg-black/30 rounded-full border border-mirage-200 dark:border-white/10 px-3 h-8 gap-1">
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
                    className="flex-1 min-w-0 bg-transparent text-center text-xs font-black outline-none disabled:opacity-40"
                  />
                </div>
              </div>

              {/* All 6 Abilities Override */}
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
                    className="flex items-center bg-mirage-50 dark:bg-black/30 rounded-full border border-mirage-200 dark:border-white/10 px-3 h-8 gap-1"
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

              {/* Speed & Darkvision */}
              <div className="grid grid-cols-12 gap-2">
                <div className="col-span-7 flex items-center bg-mirage-50 dark:bg-black/30 rounded-full border border-mirage-200 dark:border-white/10 px-3 h-8 gap-1.5">
                  <SpeedBootIcon className="size-3.5 text-sky-400 shrink-0" />
                  <input
                    type="text"
                    value={editingFormModal.speedNote || ""}
                    onChange={e =>
                      setEditingFormModal({ ...editingFormModal, speedNote: e.target.value })
                    }
                    placeholder="速度如 40 呎、攀爬 30 呎"
                    className="flex-1 min-w-0 bg-transparent text-xs font-bold outline-none"
                  />
                </div>

                <div className="col-span-5 flex items-center bg-mirage-50 dark:bg-black/30 rounded-full border border-mirage-200 dark:border-white/10 px-3 h-8 gap-1.5">
                  <EyeVisionIcon className="size-3.5 text-indigo-400 shrink-0" />
                  <span className="text-[10px] font-black text-mirage-400 shrink-0">黑暗</span>
                  <input
                    type="number"
                    min={0}
                    step={10}
                    value={editingFormModal.darkvision ?? 0}
                    onChange={e =>
                      setEditingFormModal({
                        ...editingFormModal,
                        darkvision: Math.max(0, Number(e.target.value))
                      })
                    }
                    className="flex-1 min-w-0 bg-transparent text-center text-xs font-black outline-none"
                  />
                  <span className="text-[10px] font-bold text-mirage-400 shrink-0">呎</span>
                </div>
              </div>

              {/* Scheme Alpha: Compact Resistance & Vulnerability Row + Cycle Picker */}
              <div className="flex flex-col gap-2 pt-1.5 border-t border-mirage-200 dark:border-white/10">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-mirage-400">抗性與易傷</span>
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setResVulPickerOpen(prev => !prev);
                    }}
                    className="w-7 h-7 rounded-full bg-[#bb99ff]/20 hover:bg-[#bb99ff]/35 text-[#bb99ff] flex items-center justify-center outline-none"
                    title="設定抗性與易傷"
                  >
                    <PlusIcon className="size-3.5" />
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5 min-h-[24px]">
                  {(editingFormModal.resistances || []).length === 0 &&
                  (editingFormModal.vulnerabilities || []).length === 0 ? (
                    <span className="text-[11px] font-bold text-mirage-400">
                      點擊加號循環切換抗性與易傷
                    </span>
                  ) : (
                    <>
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
                    </>
                  )}
                </div>

                {resVulPickerOpen && (
                  <div className="p-2.5 rounded-2xl bg-mirage-50 dark:bg-black/35 border border-mirage-200 dark:border-white/10 grid grid-cols-4 gap-1.5 animate-in fade-in">
                    {Object.entries(DAMAGE_TYPES)
                      .filter(([k]) => k !== "none")
                      .map(([k, lbl]) => {
                        const isRes = (editingFormModal.resistances || []).includes(k);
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
                                : isVul
                                ? "bg-rose-500/25 border-rose-400 text-rose-300"
                                : "bg-white dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 text-mirage-400"
                            )}
                          >
                            {isRes && <ResistShieldIcon />}
                            {isVul && <VulnerableCrackIcon />}
                            <span>{lbl}</span>
                          </button>
                        );
                      })}
                  </div>
                )}
              </div>

              {/* Form Exclusive Actions with Short Descriptions & Double-Click Delete */}
              <div className="pt-2 border-t border-mirage-200 dark:border-white/10 flex flex-col gap-2">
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
                    className="px-2.5 py-0.5 rounded-full bg-[#bb99ff]/20 text-[#bb99ff] text-[11px] font-bold outline-none"
                  >
                    + 新增動作
                  </button>
                </div>

                {(editingFormModal.extraActions || []).map((ea, eIdx) => {
                  const delKey = `ea-${ea.id}`;
                  const isConfirming = confirmDeleteKey === delKey;
                  return (
                    <div
                      key={ea.id}
                      className="p-2.5 rounded-2xl bg-mirage-50 dark:bg-black/30 border border-mirage-200 dark:border-white/10 flex flex-col gap-1.5"
                    >
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={ea.name}
                          onChange={e => {
                            const next = [...(editingFormModal.extraActions || [])];
                            next[eIdx] = { ...ea, name: e.target.value };
                            setEditingFormModal({ ...editingFormModal, extraActions: next });
                          }}
                          placeholder="動作名稱如爪擊、啃咬"
                          className="flex-1 h-7 rounded-full bg-white dark:bg-mirage-950 px-3 text-xs font-bold outline-none"
                        />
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
                          title={isConfirming ? "再點一次確認刪除" : "刪除動作"}
                          className={cn(
                            "p-1 rounded-full outline-none transition-colors",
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

                      <div className="grid grid-cols-3 gap-1.5">
                        <Select
                          value={ea.hitStat}
                          onValueChange={(v: any) => {
                            const next = [...(editingFormModal.extraActions || [])];
                            next[eIdx] = { ...ea, hitStat: v };
                            setEditingFormModal({ ...editingFormModal, extraActions: next });
                          }}
                        >
                          <SelectTrigger className="h-7 rounded-full bg-white dark:bg-mirage-950 border-none text-[11px] font-bold px-2.5">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent position="popper" className="z-[9999] rounded-xl">
                            <SelectItem value="str">力量命中</SelectItem>
                            <SelectItem value="dex">敏捷命中</SelectItem>
                            <SelectItem value="finesse">靈巧命中</SelectItem>
                            <SelectItem value="flat">固定命中</SelectItem>
                            <SelectItem value="none">無命中</SelectItem>
                          </SelectContent>
                        </Select>

                        <input
                          type="text"
                          value={ea.damageDice}
                          onChange={e => {
                            const next = [...(editingFormModal.extraActions || [])];
                            next[eIdx] = { ...ea, damageDice: e.target.value };
                            setEditingFormModal({ ...editingFormModal, extraActions: next });
                          }}
                          placeholder="骰數 2d6"
                          className="h-7 rounded-full bg-white dark:bg-mirage-950 text-center text-[11px] font-bold outline-none"
                        />

                        <Select
                          value={ea.damageType}
                          onValueChange={v => {
                            const next = [...(editingFormModal.extraActions || [])];
                            next[eIdx] = { ...ea, damageType: v };
                            setEditingFormModal({ ...editingFormModal, extraActions: next });
                          }}
                        >
                          <SelectTrigger className="h-7 rounded-full bg-white dark:bg-mirage-950 border-none text-[11px] font-bold px-2.5">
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
                        placeholder="動作小描述，如命中時目標需通過 DC 13 力量豁免否則倒地..."
                        className="w-full h-7 rounded-full bg-white dark:bg-mirage-950 px-3 text-[11px] outline-none"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="shrink-0 px-5 py-3 border-t border-mirage-200 dark:border-white/10 flex justify-end gap-2">
              <Button
                variant="ghost"
                className="rounded-full text-xs font-bold h-8 px-4"
                onClick={() => {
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
                儲存此型態
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}