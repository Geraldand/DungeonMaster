// File: src/characterSheet/CharacterSheetApp.tsx
import { rollDice, setActiveRollContext } from "./diceLink";
import { useEffect, useState, useRef, useCallback, lazy, Suspense } from "react";
import OBR from "@owlbear-rodeo/sdk";
import { parseItems } from "@/metadataHelpers/itemMetadataHelpers";
import Token, {
  CharacterTraitsConfig,
  Compendium,
  CustomAction,
  CustomSpell,
} from "@/metadataHelpers/TokenType";
import { getPluginId, PLUGIN_METADATA_ID } from "@/getPluginId";
import {
  HEALTH_METADATA_ID,
  MAX_HEALTH_METADATA_ID,
  TEMP_HEALTH_METADATA_ID,
  ARMOR_CLASS_METADATA_ID,
  LEVEL_METADATA_ID,
} from "@/metadataHelpers/itemMetadataIds";
import { getName, NAME_METADATA_ID } from "@/metadataHelpers/nameHelpers";
import {
  CampaignSettings,
  DEFAULT_CAMPAIGN_SETTINGS,
  parseCampaignSettings,
} from "@/metadataHelpers/settingMetadataHelpers";
import {
  getPluginMetadata,
  readChunkedMetadataValue,
  writeChunkedMetadataValue,
  hasRoomCompendium,
  readRoomCompendium,
  buildRoomCompendiumPatch,
} from "@/metadataHelpers/metadataHelpers";
import {
  getAbilityModifier,
  getProficiencyBonus,
  formatModifier,
  getSaveBonus,
} from "@/dndCalculations";
import {
  ABILITY_NAMES,
  CONDITIONS_2024,
  DAMAGE_TYPES,
  SKILLS_INFO,
  XP_THRESHOLDS
} from "@/constants/dndSettings";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  LockClosedIcon,
  EyeOpenIcon,
  EyeClosedIcon,
  Pencil1Icon,
  ChevronLeftIcon,
  ChevronRightIcon,
  GridIcon,
  ListBulletIcon,
  TextIcon,
  Cross2Icon,
  DoubleArrowUpIcon,
  ImageIcon,
  Link2Icon,
  PlusIcon,
  TrashIcon,
  CheckIcon,
} from "@radix-ui/react-icons";
import { cn } from "@/lib/utils";
import {
  playClickSound,
  playChangingSound,
  playLevelUpSound,
  playHealingSound,
  playRemoveSound,
  HeaderNumericInput,
  computeEffectiveStats,
  EyeVisionIcon,
  SpeedBootIcon,
  ResistShieldIcon,
  ConditionBanIcon,
  LanguageBubbleIcon,
  FloatingHoverCard,
  ConcentrationIcon,
  DiceD20Icon,
  JournalBookIcon,
  MorphIcon,
  getUnifiedSpells,
  computePreparedSpellLimit,
  saveCompactMetadataArray,
  readShardedMetadataArray,
  upsertCompactMetadataItem,
  removeCompactMetadataItem,
  BookOpenIcon,
  openGlossaryModal,
  getFormVisualTheme,
  resolveRollAdvantage,
  INITIATIVE_METADATA_ID,
  extractLinkedStatuses,
  formatLinkedStatusDuration,
  formatStatusEffectsSummary,
  analyzeConditionImpacts
} from "./SheetComponents";
import { LightboxOverlay } from "./ImageCropper";
import { TokenProvider } from "./TokenContext";
import StatsTab from "./tabs/StatsTab";
import ActionsTab from "./tabs/ActionsTab";
const SpellsTab = lazy(() => import("./tabs/SpellsTab"));
const InfoTab = lazy(() => import("./tabs/InfoTab"));
const InventoryTab = lazy(() => import("./tabs/InventoryTab"));

const FIXED_HIT_DIE_AVG: Record<string, number> = {
  d6: 4,
  d8: 5,
  d10: 6,
  d12: 7
};

const getStorageKey = (key: string) => {
  if (
    [
      "actions",
      "spells",
      "spellSlots",
      "trackers",
      "notes",
      "journalCards",
      "inventory",
      "currency",
      "portraitLore",
      "portraitGallery",
    ].includes(key)
  ) {
    return getPluginId(key);
  }
  return PLUGIN_METADATA_ID;
};

const getMetadataHash = (item: any) => {
  if (!item || !item.metadata) return "";
  const relevantKeys = [
    PLUGIN_METADATA_ID,
    INITIATIVE_METADATA_ID,
    getPluginId("actions"),
    getPluginId("spells"),
    getPluginId("spellSlots"),
    getPluginId("trackers"),
    getPluginId("notes"),
    getPluginId("journalCards"),
    getPluginId("inventory"),
    getPluginId("currency"),
    getPluginId("portraitLore"),
    getPluginId("portraitGallery"),
  ];
  const extracted: Record<string, any> = {};

  for (const key of Object.keys(item.metadata)) {
    if (relevantKeys.some((rk) => key.startsWith(rk))) {
      extracted[key] = item.metadata[key];
    }
  }
  return JSON.stringify(extracted);
};

const getHealthStatus = (health: number, maxHealth: number) => {
  if (maxHealth <= 0) {
    return {
      text: "狀態未知",
      color: "text-mirage-500 dark:text-mirage-400",
      pillRing: "ring-mirage-300/40 dark:ring-mirage-700/60",
      isBloodied: false,
    };
  }
  const ratio = health / maxHealth;
  if (ratio >= 1) {
    return {
      text: "毫髮無傷",
      color: "text-emerald-600 dark:text-emerald-400",
      pillRing: "ring-emerald-500/35",
      isBloodied: false,
    };
  }
  if (ratio > 0.5) {
    return {
      text: "輕微擦傷",
      color: "text-lime-600 dark:text-lime-400",
      pillRing: "ring-lime-500/35",
      isBloodied: false,
    };
  }
  if (ratio > 0.25) {
    return {
      text: "受傷流血",
      color: "text-orange-600 dark:text-orange-400",
      pillRing: "ring-red-500/50",
      isBloodied: true,
    };
  }
  if (ratio > 0) {
    return {
      text: "垂死邊緣",
      color: "text-red-600 dark:text-red-400",
      pillRing: "ring-red-500/75",
      isBloodied: true,
    };
  }
  return {
    text: "失去意識",
    color: "text-mirage-500 dark:text-mirage-400",
    pillRing: "ring-mirage-400/35",
    isBloodied: false,
  };
};

function getLinkedStatusPillClass(tone?: string, name?: string): string {
  if (tone === "buff" || name === "祝福" || name === "隱形") {
    return "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-400/45";
  }
  if (tone === "debuff" || name === "中毒" || name === "恐慌" || name === "目盲" || name === "耳聾" || name === "倒地" || name === "詛咒") {
    return "bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-400/45";
  }
  if (tone === "custom") {
    return "bg-[#bb99ff]/15 text-[#7c3aed] dark:text-[#d8b4fe] border-[#bb99ff]/45";
  }
  return "bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-400/45";
}

function HpMathInput({
  value,
  isReadOnly,
  onCommit,
  className
}: {
  value: number;
  isReadOnly: boolean;
  onCommit: (rawExpr: string) => void;
  className?: string;
}) {
  const [draft, setDraft] = useState(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setDraft(String(value));
  }, [value, focused]);

  const commit = () => {
    setFocused(false);
    const trimmed = draft.trim();
    if (!trimmed || trimmed === String(value)) {
      setDraft(String(value));
      return;
    }
    if (/^[+-]?\d+$/.test(trimmed)) {
      onCommit(trimmed);
    } else {
      setDraft(String(value));
    }
  };

  return (
    <input
      type="text"
      readOnly={isReadOnly}
      value={draft}
      title="可直接輸入數字，或輸入 -12 扣血、+8 回血"
      onFocus={e => {
        setFocused(true);
        e.currentTarget.select();
      }}
      onChange={e => {
        const v = e.target.value;
        if (/^[+-]?\d*$/.test(v)) setDraft(v);
      }}
      onBlur={commit}
      onKeyDown={e => {
        if (e.key === "Enter") {
          e.currentTarget.blur();
        } else if (e.key === "Escape") {
          setDraft(String(value));
          setFocused(false);
          e.currentTarget.blur();
        }
      }}
      className={cn("outline-none text-center", className)}
    />
  );
}

export default function CharacterSheetApp({
  tokenId,
  role = "GM",
  onClose,
  onNext,
  onPrev,
  sheetTab,
  setSheetTab,
  viewMode,
  setViewMode,
}: {
  tokenId: string;
  role?: "GM" | "PLAYER";
  onClose?: () => void;
  onNext?: () => void;
  onPrev?: () => void;
  sheetTab: string;
  setSheetTab: (tab: string) => void;
  viewMode: "list" | "grid";
  setViewMode: React.Dispatch<React.SetStateAction<"list" | "grid">>;
}) {
  const [token, setToken] = useState<Token | null>(null);
  const [name, setName] = useState("");
  const [compendium, setCompendium] = useState<Compendium>({ actions: {}, spells: {} });
  const [campaignSettings, setCampaignSettings] = useState<CampaignSettings>(
    DEFAULT_CAMPAIGN_SETTINGS
  );

  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isEditingPortrait, setIsEditingPortrait] = useState(false);
  const [galleryDraft, setGalleryDraft] = useState<string[]>([]);
  const [loreDraft, setLoreDraft] = useState<string>("");
  const [syncPortraitToGroup, setSyncPortraitToGroup] = useState<boolean>(true);

  const [levelUpOpen, setLevelUpOpen] = useState(false);
  const [levelUpDie, setLevelUpDie] = useState<string>("d8");
  const [levelUpHpGainInput, setLevelUpHpGainInput] = useState<string>("");
  const [levelUpHealCurrent, setLevelUpHealCurrent] = useState<boolean>(true);

  const [concModalOpen, setConcModalOpen] = useState(false);
  const [concDamageInput, setConcDamageInput] = useState<string>("");
  const [sheetToast, setSheetToast] = useState<string | null>(null);
  const [hpPopoverOpen, setHpPopoverOpen] = useState(false);
  const [hpDeltaInput, setHpDeltaInput] = useState<string>("");
  const [hpHalfDamage, setHpHalfDamage] = useState<boolean>(false);
  const [quickStatusOpen, setQuickStatusOpen] = useState(false);
  const [qsName, setQsName] = useState("");
  const [qsDuration, setQsDuration] = useState(10);
  const [qsUnit, setQsUnit] = useState<"round" | "minute" | "hour" | "permanent">("round");
  const [qsTone, setQsTone] = useState<"buff" | "debuff" | "control">("buff");
  const [qsRules, setQsRules] = useState<
    Array<{
      id: string;
      kind: string;
      subKey?: string;
      flatBonus: number;
      bonusDice: string;
      rollMode: "none" | "advantage" | "disadvantage";
    }>
  >([]);
  const compendiumRef = useRef<Compendium>({ actions: {}, spells: {} });
  useEffect(() => {
    compendiumRef.current = compendium;
  }, [compendium]);

  const lastMetadataRef = useRef<string>("");
  const lastNameRef = useRef<string>("");
  const prevHealthRef = useRef<number | null>(null);
  const prevInventoryIdsRef = useRef(null as Map<string, string> | null);

  const showSheetToast = useCallback((msg: string) => {
    setSheetToast(msg);
    window.setTimeout(() => setSheetToast((prev) => (prev === msg ? null : prev)), 2400);
  }, []);

  const contextLinkedStatuses = token ? extractLinkedStatuses(token.item) : [];
  const contextStatusesSig = JSON.stringify(contextLinkedStatuses);

  useEffect(() => {
    setActiveRollContext(tokenId, name, contextLinkedStatuses);
    return () => {
      setActiveRollContext(undefined, undefined, []);
    };
  }, [tokenId, name, contextStatusesSig]);

  const handleQuickAddStatus = async () => {
    const cleanName = qsName.trim();
    if (!cleanName || role !== "GM") return;
    playClickSound();
    const rollEffects: Array<{
      target: string;
      flatBonus?: number;
      bonusDice?: string;
      rollMode?: "none" | "advantage" | "disadvantage";
    }> = [];
    let acMod = 0;
    let speedMod = 0;
    let tempHpGain = 0;

    for (const rule of qsRules) {
      if (rule.kind === "ac") {
        acMod += Number(rule.flatBonus) || 0;
        continue;
      }
      if (rule.kind === "speed") {
        speedMod += Number(rule.flatBonus) || 0;
        continue;
      }
      if (rule.kind === "temp_hp") {
        tempHpGain = Math.max(tempHpGain, Math.max(0, Math.round(Number(rule.flatBonus) || 0)));
        continue;
      }
      const target =
        rule.kind === "specific_skill"
          ? `skill_${rule.subKey || "perception"}`
          : rule.kind === "specific_save"
          ? `save_${rule.subKey || "dex"}`
          : rule.kind === "specific_check"
          ? `check_${rule.subKey || "str"}`
          : rule.kind;
      const flat = Number(rule.flatBonus) || 0;
      const dice = (rule.bonusDice || "").trim();
      const mode = rule.rollMode || "none";
      if (flat !== 0 || dice !== "" || mode !== "none") {
        rollEffects.push({
          target,
          ...(flat !== 0 ? { flatBonus: flat } : {}),
          ...(dice ? { bonusDice: dice } : {}),
          ...(mode !== "none" ? { rollMode: mode } : {}),
        });
      }
    }

    const effects: Record<string, any> = {};
    if (rollEffects.length > 0) effects.rollEffects = rollEffects;
    if (acMod !== 0) effects.acMod = acMod;
    if (speedMod !== 0) effects.speedMod = speedMod;
    if (tempHpGain > 0) effects.tempHp = tempHpGain;

    const finalDuration =
      qsUnit === "permanent"
        ? -1
        : qsUnit === "hour"
        ? Math.max(1, Math.round(Number(qsDuration) || 1)) * 60
        : Math.max(1, Math.round(Number(qsDuration) || 1));
    const finalUnit = qsUnit === "permanent" ? "round" : qsUnit === "hour" ? "minute" : qsUnit;

    await OBR.scene.items.updateItems([tokenId], (items) => {
      for (const item of items) {
        const prevInit = (item.metadata[INITIATIVE_METADATA_ID] as any) || {};
        const prevList = Array.isArray(prevInit.statuses) ? [...prevInit.statuses] : [];
        const nextEntry: Record<string, any> = {
          name: cleanName,
          duration: finalDuration,
          unit: finalUnit,
          tone: qsTone,
          source: "DM 設定",
          ...(Object.keys(effects).length > 0 ? { effects } : {}),
        };
        const idx = prevList.findIndex((s: any) => s && s.name === cleanName);
        if (idx >= 0) prevList[idx] = nextEntry;
        else prevList.push(nextEntry);
        item.metadata[INITIATIVE_METADATA_ID] = { ...prevInit, statuses: prevList };

        if (tempHpGain > 0) {
          const metaKey = getPluginId("metadata");
          const m = { ...((item.metadata[metaKey] as any) || {}) };
          const curTemp = Number(m[TEMP_HEALTH_METADATA_ID]) || 0;
          if (tempHpGain >= curTemp) {
            m[TEMP_HEALTH_METADATA_ID] = tempHpGain;
            m.tempHpSource = cleanName;
            item.metadata[metaKey] = m;
          }
        }
      }
    });

    setQsName("");
    setQsRules([]);
    setQuickStatusOpen(false);
    showSheetToast(`已套用狀態「${cleanName}」`);
  };

  const handleRemoveLinkedStatus = async (statusName: string) => {
    if (role !== "GM") return;
    playClickSound();
    await OBR.scene.items.updateItems([tokenId], (items) => {
      for (const item of items) {
        const prevInit = (item.metadata[INITIATIVE_METADATA_ID] as any) || {};
        const prevList = Array.isArray(prevInit.statuses) ? prevInit.statuses : [];
        item.metadata[INITIATIVE_METADATA_ID] = {
          ...prevInit,
          statuses: prevList.filter((s: any) => s && s.name !== statusName),
        };
      }
    });
  };

  useEffect(() => {
    let isMounted = true;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    prevHealthRef.current = null;
    prevInventoryIdsRef.current = null;

    const load = async () => {
      const [roomMeta, items] = await Promise.all([
        OBR.room.getMetadata(),
        OBR.scene.items.getItems([tokenId]),
      ]);
      if (!isMounted) return;

      const currentCompendium = readRoomCompendium(roomMeta) as Compendium;
      setCompendium(currentCompendium);
      compendiumRef.current = currentCompendium;
      setCampaignSettings(parseCampaignSettings(getPluginMetadata(roomMeta)));

      if (
        items.length > 0 &&
        !(items[0].metadata && items[0].metadata["eu.armindo.embers/is-effect-token"])
      ) {
        const parsed = parseItems(items, currentCompendium)[0];
        setToken(parsed);
        prevHealthRef.current = parsed.health;
        const initInvMap = new Map<string, string>();
        (parsed.inventory || []).forEach(inv => initInvMap.set(inv.id, inv.name));
        prevInventoryIdsRef.current = initInvMap;

        const currentName = getName(items[0], true);
        setName(currentName);

        lastMetadataRef.current = getMetadataHash(items[0]);
        lastNameRef.current = currentName;
      }
    };
    load();

    const unsubRoom = OBR.room.onMetadataChange((meta) => {
      if (!isMounted) return;
      setCampaignSettings(parseCampaignSettings(getPluginMetadata(meta)));
      if (hasRoomCompendium(meta)) {
        const newCompendium = readRoomCompendium(meta) as Compendium;
        if (JSON.stringify(newCompendium) !== JSON.stringify(compendiumRef.current)) {
          setCompendium(newCompendium);
          compendiumRef.current = newCompendium;
          setToken((prev) => (prev ? parseItems([prev.item], newCompendium)[0] : null));
        }
      }
    });

    const unsubScene = OBR.scene.items.onChange((items) => {
      if (timeoutId) clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        const updated = items.find((i) => i.id === tokenId);
        if (
          updated &&
          isMounted &&
          !(updated.metadata && updated.metadata["eu.armindo.embers/is-effect-token"])
        ) {
          const currentName = getName(updated, true);
          const newMetadataHash = getMetadataHash(updated);
          if (newMetadataHash !== lastMetadataRef.current || currentName !== lastNameRef.current) {
            lastMetadataRef.current = newMetadataHash;
            lastNameRef.current = currentName;
            setToken((prev) => (prev ? parseItems([updated], compendiumRef.current)[0] : null));
            setName(currentName);
          }
        }
      }, 150);
    });

    return () => {
      isMounted = false;
      if (timeoutId) clearTimeout(timeoutId);
      unsubRoom();
      unsubScene();
    };
  }, [tokenId]);

  // Automatically remove linked actions or spells when a backpack item is deleted or sold externally
  useEffect(() => {
    if (!token) return;
    const rawMeta = (token.item.metadata[PLUGIN_METADATA_ID] as any) || {};
    const readOnly = role === "PLAYER" && rawMeta.sheetPermission === "readonly";

    const currentMap = new Map<string, string>();
    (token.inventory || []).forEach(inv => currentMap.set(inv.id, inv.name));

    const prevMap = prevInventoryIdsRef.current;
    prevInventoryIdsRef.current = currentMap;
    if (!prevMap || readOnly) return;

    const removedIds = new Set<string>();
    for (const oldId of prevMap.keys()) {
      if (!currentMap.has(oldId)) removedIds.add(oldId);
    }
    if (removedIds.size === 0) return;

    const linkedActions = (token.actions || []).filter(
      a => a.linkedInventoryId && removedIds.has(a.linkedInventoryId)
    );
    const linkedSpells = (token.spells || []).filter(
      s => (s as any).linkedInventoryId && removedIds.has((s as any).linkedInventoryId)
    );

    if (linkedActions.length === 0 && linkedSpells.length === 0) return;

    const actionsKey = getPluginId("actions");
    const spellsKey = getPluginId("spells");
    const removedNames = [
      ...linkedActions.map(a => a.name),
      ...linkedSpells.map(s => s.name)
    ];

    OBR.scene.items
      .updateItems([tokenId], items => {
        if (items.length === 0) return;
        const item = items[0];
        if (linkedActions.length > 0) {
          const dropActIds = new Set(linkedActions.map(a => a.id));
          const list = readShardedMetadataArray<CustomAction>(item.metadata, actionsKey);
          saveCompactMetadataArray(
            item.metadata,
            actionsKey,
            list.filter(a => !dropActIds.has(a.id))
          );
        }
        if (linkedSpells.length > 0) {
          const dropSpIds = new Set(linkedSpells.map(s => s.id));
          const list = readShardedMetadataArray<CustomSpell>(item.metadata, spellsKey);
          saveCompactMetadataArray(
            item.metadata,
            spellsKey,
            list.filter(s => !dropSpIds.has(s.id))
          );
        }
      })
      .then(() => {
        showSheetToast(`已同步移除離身裝備關聯：${removedNames.join("、")}`);
      })
      .catch(() => {});
  }, [token?.inventory, token?.actions, token?.spells, tokenId, role, showSheetToast]);

  // Automatically trigger concentration Constitution save modal when HP drops
  useEffect(() => {
    if (!token) return;
    const prevHp = prevHealthRef.current;
    prevHealthRef.current = token.health;
    if (prevHp === null || token.health >= prevHp) return;

    const rawMeta = (token.item.metadata[PLUGIN_METADATA_ID] as any) || {};
    const readOnly = role === "PLAYER" && rawMeta.sheetPermission === "readonly";
    if (readOnly || !campaignSettings.autoConcPrompt) return;

    const activeConc = (token.spells || []).find((s) => s.isConcentration && s.isConcentrating);
    if (activeConc) {
      const dmgTaken = prevHp - token.health;
      setConcDamageInput(String(dmgTaken));
      setConcModalOpen(true);
    }
  }, [token?.health, campaignSettings.autoConcPrompt, role]);

  const COMPACT_ARRAY_KEYS = new Set(["actions", "spells", "trackers", "journalCards", "inventory"]);
  const CHUNKED_VALUE_KEYS = new Set(["portraitLore", "portraitGallery"]);

  const updateTokenData = async (key: string, value: any) => {
    const rawMeta = (token?.item.metadata[PLUGIN_METADATA_ID] as any) || {};
    if (role === "PLAYER" && rawMeta.sheetPermission === "readonly") return;

    const storageKey = getStorageKey(key);
    const shouldShardArray = COMPACT_ARRAY_KEYS.has(key) && Array.isArray(value);
    const shouldChunkValue = CHUNKED_VALUE_KEYS.has(key);

    setToken((prev) => {
      if (!prev) return prev;
      const newMetadata = { ...prev.item.metadata };
      if (storageKey === PLUGIN_METADATA_ID) {
        const pluginMeta = { ...((newMetadata[PLUGIN_METADATA_ID] as any) || {}) };
        pluginMeta[key] = value;
        newMetadata[PLUGIN_METADATA_ID] = pluginMeta;
      } else {
        if (shouldShardArray) {
          saveCompactMetadataArray(newMetadata, storageKey, value);
        } else if (shouldChunkValue) {
          writeChunkedMetadataValue(newMetadata, storageKey, value);
        } else {
          newMetadata[storageKey] = value;
        }
        if (
          newMetadata[PLUGIN_METADATA_ID] &&
          (newMetadata[PLUGIN_METADATA_ID] as any)[key] !== undefined
        ) {
          const pluginMeta = { ...(newMetadata[PLUGIN_METADATA_ID] as any) };
          delete pluginMeta[key];
          newMetadata[PLUGIN_METADATA_ID] = pluginMeta;
        }
      }
      const newItem = { ...prev.item, metadata: newMetadata };
      return parseItems([newItem], compendiumRef.current)[0];
    });

    await OBR.scene.items.updateItems([tokenId], (items) => {
      for (const item of items) {
        if (storageKey === PLUGIN_METADATA_ID) {
          const metadata = (item.metadata[PLUGIN_METADATA_ID] as any) || {};
          metadata[key] = value;
          item.metadata[PLUGIN_METADATA_ID] = metadata;
        } else {
          if (shouldShardArray) {
            saveCompactMetadataArray(item.metadata, storageKey, value);
          } else if (shouldChunkValue) {
            writeChunkedMetadataValue(item.metadata, storageKey, value);
          } else {
            item.metadata[storageKey] = value;
          }
          if (
            item.metadata[PLUGIN_METADATA_ID] &&
            (item.metadata[PLUGIN_METADATA_ID] as any)[key] !== undefined
          ) {
            delete (item.metadata[PLUGIN_METADATA_ID] as any)[key];
          }
        }
      }
    });
  };

  const updateMultipleTokenData = async (updates: Record<string, any>) => {
    const rawMeta = (token?.item.metadata[PLUGIN_METADATA_ID] as any) || {};
    if (role === "PLAYER" && rawMeta.sheetPermission === "readonly") return;

    setToken((prev) => {
      if (!prev) return prev;
      const newMetadata = { ...prev.item.metadata };
      const legacyMetadata = { ...((newMetadata[PLUGIN_METADATA_ID] as any) || {}) };

      for (const [k, v] of Object.entries(updates)) {
        const storageKey = getStorageKey(k);
        if (storageKey === PLUGIN_METADATA_ID) {
          legacyMetadata[k] = v;
        } else {
          if (COMPACT_ARRAY_KEYS.has(k) && Array.isArray(v)) {
            saveCompactMetadataArray(newMetadata, storageKey, v);
          } else if (CHUNKED_VALUE_KEYS.has(k)) {
            writeChunkedMetadataValue(newMetadata, storageKey, v);
          } else if (k === "spellSlots" && v && typeof v === "object") {
            const slotPrefix = `${storageKey}_`;
            for (const mk of Object.keys(newMetadata)) {
              if (mk.startsWith(slotPrefix)) delete newMetadata[mk];
            }
            newMetadata[storageKey] = v;
          } else {
            newMetadata[storageKey] = v;
          }
          if (legacyMetadata[k] !== undefined) delete legacyMetadata[k];
        }
      }
      newMetadata[PLUGIN_METADATA_ID] = legacyMetadata;
      const newItem = { ...prev.item, metadata: newMetadata };
      return parseItems([newItem], compendiumRef.current)[0];
    });

    await OBR.scene.items.updateItems([tokenId], (items) => {
      for (const item of items) {
        const legacyMetadata = (item.metadata[PLUGIN_METADATA_ID] as any) || {};
        for (const [k, v] of Object.entries(updates)) {
          const storageKey = getStorageKey(k);
          if (storageKey === PLUGIN_METADATA_ID) {
            legacyMetadata[k] = v;
          } else {
            if (COMPACT_ARRAY_KEYS.has(k) && Array.isArray(v)) {
              saveCompactMetadataArray(item.metadata, storageKey, v);
            } else if (CHUNKED_VALUE_KEYS.has(k)) {
              writeChunkedMetadataValue(item.metadata, storageKey, v);
            } else if (k === "spellSlots" && v && typeof v === "object") {
              const slotPrefix = `${storageKey}_`;
              for (const mk of Object.keys(item.metadata)) {
                if (mk.startsWith(slotPrefix)) delete item.metadata[mk];
              }
              item.metadata[storageKey] = v;
            } else {
              item.metadata[storageKey] = v;
            }
            if (legacyMetadata[k] !== undefined) delete legacyMetadata[k];
          }
        }
        item.metadata[PLUGIN_METADATA_ID] = legacyMetadata;
      }
    });
  };

  const updateCompendiumData = async (
    type: "actions" | "spells",
    data: CustomAction | CustomSpell
  ) => {
    setCompendium((prev) => ({
      ...prev,
      [type]: {
        ...prev[type],
        [data.id]: data,
      },
    }));

    const roomMeta = await OBR.room.getMetadata();
    const currentCompendium = readRoomCompendium(roomMeta) as Compendium;

    const newCompendium: Compendium = {
      ...currentCompendium,
      [type]: {
        ...currentCompendium[type],
        [data.id]: data,
      },
    };
    const patch = buildRoomCompendiumPatch(roomMeta, newCompendium);
    await OBR.room.setMetadata(patch);
  };

  const updateTokenArrayItem = async (
    key: string,
    itemId: string,
    updates: Record<string, unknown>
  ) => {
    const rawMeta = (token?.item.metadata[PLUGIN_METADATA_ID] as any) || {};
    if (role === "PLAYER" && rawMeta.sheetPermission === "readonly") return;

    const storageKey = getStorageKey(key);
    const flatKey = `${storageKey}_${itemId}`;

    setToken((prev) => {
      if (!prev) return prev;
      const newMetadata = { ...prev.item.metadata };
      const existingLocal =
        readChunkedMetadataValue<Record<string, any>>(newMetadata, flatKey) ||
        readShardedMetadataArray<any>(newMetadata, storageKey).find((x) => x.id === itemId) ||
        {};
      const updatedItem = { ...existingLocal, ...updates, id: itemId };
      upsertCompactMetadataItem(newMetadata, storageKey, updatedItem);

      const newItem = { ...prev.item, metadata: newMetadata };
      return parseItems([newItem], compendiumRef.current)[0];
    });

    await OBR.scene.items.updateItems([tokenId], (items) => {
      for (const item of items) {
        const existingData =
          readChunkedMetadataValue<Record<string, any>>(item.metadata, flatKey) ||
          readShardedMetadataArray<any>(item.metadata, storageKey).find((x) => x.id === itemId) ||
          {};
        const mergedItem = { ...existingData, ...updates, id: itemId };
        upsertCompactMetadataItem(item.metadata, storageKey, mergedItem);
      }
    });
  };

  const updateTokenObjectKey = async (
    key: string,
    objectKey: string | number,
    value: unknown
  ) => {
    const rawMeta = (token?.item.metadata[PLUGIN_METADATA_ID] as any) || {};
    if (role === "PLAYER" && rawMeta.sheetPermission === "readonly") return;

    const storageKey = getStorageKey(key);
    const flatKey = `${storageKey}_${objectKey}`;

    setToken((prev) => {
      if (!prev) return prev;
      const newMetadata = { ...prev.item.metadata };
      const currentObj = { ...((newMetadata[storageKey] as Record<string, any>) || {}) };
      currentObj[objectKey] = value;
      newMetadata[storageKey] = currentObj;
      newMetadata[flatKey] = value;
      const newItem = { ...prev.item, metadata: newMetadata };
      return parseItems([newItem], compendiumRef.current)[0];
    });

    await OBR.scene.items.updateItems([tokenId], (items) => {
      for (const item of items) {
        item.metadata[flatKey] = value;
      }
    });
  };

  const deleteTokenArrayItem = async (key: string, itemId: string) => {
    const rawMeta = (token?.item.metadata[PLUGIN_METADATA_ID] as any) || {};
    if (role === "PLAYER" && rawMeta.sheetPermission === "readonly") return;

    const storageKey = getStorageKey(key);

    setToken((prev) => {
      if (!prev) return prev;
      const newMetadata = { ...prev.item.metadata };
      removeCompactMetadataItem(newMetadata, storageKey, itemId);

      if (newMetadata[PLUGIN_METADATA_ID]) {
        const pluginMeta = { ...(newMetadata[PLUGIN_METADATA_ID] as any) };
        if (Array.isArray(pluginMeta[key])) {
          pluginMeta[key] = pluginMeta[key].filter((x: any) => x?.id !== itemId);
          newMetadata[PLUGIN_METADATA_ID] = pluginMeta;
        }
      }

      const newItem = { ...prev.item, metadata: newMetadata };
      return parseItems([newItem], compendiumRef.current)[0];
    });

    await OBR.scene.items.updateItems([tokenId], (items) => {
      for (const item of items) {
        removeCompactMetadataItem(item.metadata, storageKey, itemId);

        const legacyMetadata = (item.metadata[PLUGIN_METADATA_ID] as any) || {};
        if (Array.isArray(legacyMetadata[key])) {
          legacyMetadata[key] = legacyMetadata[key].filter((x: any) => x?.id !== itemId);
          item.metadata[PLUGIN_METADATA_ID] = legacyMetadata;
        }
      }
    });
  };

  const syncToGroup = async (mutator: (item: any) => void): Promise<number> => {
    const rawMeta = (token?.item.metadata[PLUGIN_METADATA_ID] as any) || {};
    const groupId = typeof rawMeta.syncGroupId === "string" ? rawMeta.syncGroupId : "";
    if (!groupId) return 0;

    const peerItems = await OBR.scene.items.getItems((item) => {
      if (item.id === tokenId) return false;
      const m = (item.metadata?.[PLUGIN_METADATA_ID] as any) || {};
      return m.syncGroupId === groupId;
    });

    if (peerItems.length === 0) return 0;
    await OBR.scene.items.updateItems(
      peerItems.map((i) => i.id),
      (items) => {
        for (const item of items) {
          mutator(item);
        }
      }
    );
    return peerItems.length;
  };

  if (!token) {
    return (
      <div className="p-4 flex items-center justify-center text-sm font-bold text-mirage-400">
        載入中...
      </div>
    );
  }

  const rawMetadata = (token.item.metadata[PLUGIN_METADATA_ID] as any) || {};
  const sheetPermission = rawMetadata.sheetPermission || "edit";
  const syncGroupId = typeof rawMetadata.syncGroupId === "string" ? rawMetadata.syncGroupId : "";
  const revealedInfo: string[] = Array.isArray(rawMetadata.revealedInfo)
    ? rawMetadata.revealedInfo
    : [];
  const rawPortraitGallery =
    readChunkedMetadataValue<unknown>(token.item.metadata, getPluginId("portraitGallery")) ??
    rawMetadata.portraitGallery;
  const portraitGallery: string[] = Array.isArray(rawPortraitGallery)
    ? rawPortraitGallery.filter((u: unknown): u is string => typeof u === "string" && u.trim() !== "")
    : [];
  const rawPortraitLore =
    readChunkedMetadataValue<unknown>(token.item.metadata, getPluginId("portraitLore")) ??
    rawMetadata.portraitLore;
  const portraitLore: string =
    typeof rawPortraitLore === "string" ? rawPortraitLore : "";
  const trimmedLore = portraitLore.trim();
  const hasRichProfile = Boolean(trimmedLore || portraitGallery.length > 0);

  // Scheme C1: read active statuses from the linked Initiative/Status tracker extension
  const linkedStatuses = extractLinkedStatuses(token.item);
  const conditionImpacts = analyzeConditionImpacts(linkedStatuses);
  const activeConditions = conditionImpacts.conditionIds;

  const isReadOnly = role === "PLAYER" && sheetPermission === "readonly";
  const isGmReadonlyMode = role === "GM" && sheetPermission === "readonly";
  const isAcRevealed = revealedInfo.includes("ac");
  const profBonus = getProficiencyBonus(token.level);
  const imageUrl = (token.item as any).image?.url;
  const displayGallery =
    portraitGallery.length > 0 ? portraitGallery : imageUrl ? [imageUrl] : [];

  const exhaustionLevel = Math.max(0, Math.min(6, Number(rawMetadata.exhaustion) || 0));
  const effectiveStats = computeEffectiveStats(
    token.abilities,
    token.armorClass,
    token.actions || [],
    token.spells || [],
    exhaustionLevel,
    activeConditions,
    linkedStatuses
  );
  const {
    passiveTotals,
    effectiveAbilities,
    effectiveAC,
    baseAC,
    acBreakdown,
    activeForm,
    activeFormActionName,
  } = effectiveStats;
  const dexMod = getAbilityModifier(effectiveAbilities.dex);
  const conMod = getAbilityModifier(effectiveAbilities.con);
  const initiativeTotal = dexMod + passiveTotals.initiative;
  const initiativeRollMode = resolveRollAdvantage(
    passiveTotals.advantageTargets.initiative,
    passiveTotals.disadvantageTargets.initiative
  );
  const unifiedSpells = getUnifiedSpells(token.spells || [], rawMetadata.spellbook || []);
  const spellcastingMod =
    token.spellcastingAbility !== "none"
      ? getAbilityModifier(effectiveAbilities[token.spellcastingAbility] || 10)
      : 0;
  const maxPreparedSpells = computePreparedSpellLimit(
    rawMetadata.spellPrepLimit,
    token.level || 1,
    spellcastingMod
  );
  const preparedLeveledCount = unifiedSpells.filter(
    (s) => s.level > 0 && (s.preparedState || "prepared") === "prepared"
  ).length;
  const maxCantripLimit = Number(rawMetadata.spellPrepLimit?.cantripMax) || 0;
  const preparedCantripCount = unifiedSpells.filter(
    (s) => s.level === 0 && (s.preparedState || "prepared") === "prepared"
  ).length;
  const isSpellOverLimit =
    !isReadOnly &&
    ((maxPreparedSpells > 0 && preparedLeveledCount > maxPreparedSpells) ||
      (maxCantripLimit > 0 && preparedCantripCount > maxCantripLimit));
  const hasAcModifier = effectiveAC !== baseAC;

  const traits: CharacterTraitsConfig = rawMetadata.characterTraits || {};
  const baseWalkSpeed = Number(traits.walkSpeed) || 0;
  const rawWalkSpeed =
    baseWalkSpeed > 0
      ? Math.max(0, baseWalkSpeed + passiveTotals.speedBonus)
      : passiveTotals.speedBonus > 0
      ? Math.max(0, 30 + passiveTotals.speedBonus)
      : 0;
  const effectiveWalkSpeed = conditionImpacts.zeroSpeedReasons.length > 0 ? 0 : rawWalkSpeed;

  const speedEntries: { label: string; detail: string; highlight?: boolean }[] = [];
  if (baseWalkSpeed > 0 || passiveTotals.speedBonus !== 0 || conditionImpacts.zeroSpeedReasons.length > 0) {
    speedEntries.push({
      label: "步行速度",
      detail: `${effectiveWalkSpeed} 呎`,
      highlight: passiveTotals.speedBonus !== 0 || conditionImpacts.zeroSpeedReasons.length > 0,
    });
  }
  if (conditionImpacts.zeroSpeedReasons.length > 0) {
    speedEntries.push({
      label: `無法移動：${conditionImpacts.zeroSpeedReasons.join("、")}`,
      detail: "速度歸零",
      highlight: true,
    });
  }
  passiveTotals.speedSources.forEach((s) => {
    speedEntries.push({ label: s.label, detail: s.detail, highlight: true });
  });
  if (traits.flySpeed) speedEntries.push({ label: "飛行速度", detail: `${traits.flySpeed} 呎` });
  if (traits.swimSpeed) speedEntries.push({ label: "游泳速度", detail: `${traits.swimSpeed} 呎` });
  if (traits.climbSpeed) speedEntries.push({ label: "攀爬速度", detail: `${traits.climbSpeed} 呎` });
  if (traits.burrowSpeed) speedEntries.push({ label: "掘穴速度", detail: `${traits.burrowSpeed} 呎` });
  if (activeForm?.speedNote) {
    speedEntries.push({ label: "型態移動", detail: activeForm.speedNote, highlight: true });
  }

  const headerDarkvision = Math.max(Number(traits.darkvision) || 0, passiveTotals.darkvision || 0);
  const mergedBlindsight = Math.max(Number(traits.blindsight) || 0, passiveTotals.blindsight || 0);
  const mergedTremorsense = Math.max(Number(traits.tremorsense) || 0, passiveTotals.tremorsense || 0);
  const mergedTruesight = Math.max(Number(traits.truesight) || 0, passiveTotals.truesight || 0);
  const senseEntries: string[] = [];
  if (mergedBlindsight) senseEntries.push(`盲視 ${mergedBlindsight} 呎`);
  if (headerDarkvision) senseEntries.push(`黑暗視覺 ${headerDarkvision} 呎`);
  if (mergedTremorsense) senseEntries.push(`震顫感知 ${mergedTremorsense} 呎`);
  if (mergedTruesight) senseEntries.push(`真實視覺 ${mergedTruesight} 呎`);

  const allImmunities = Array.from(
    new Set([...(traits.damageImmunities || []), ...passiveTotals.activeImmunities])
  );
  const allResistances = Array.from(
    new Set([...(traits.damageResistances || []), ...passiveTotals.activeResistances])
  );
  const allVulnerabilities = Array.from(
    new Set([...(traits.damageVulnerabilities || []), ...passiveTotals.activeVulnerabilities])
  );
  const defenseCount =
    allImmunities.length + allResistances.length + allVulnerabilities.length;

  const allCondImmunities = Array.from(
    new Set([...(traits.conditionImmunities || []), ...passiveTotals.activeConditionImmunities])
  );
  const languageList = (traits.languages || "")
    .split(/[、,，\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const proficienciesText = (traits.proficiencies || "").trim();

  // Quick HP damage/heal expression handler (absorbs temp HP first on damage)
  const handleHpMathCommit = async (rawExpr: string) => {
    if (isReadOnly) return;
    if (rawExpr.startsWith("-")) {
      const dmg = Math.abs(parseInt(rawExpr, 10)) || 0;
      if (dmg <= 0) return;
      playRemoveSound();
      const curTemp = Math.max(0, token.tempHealth || 0);
      const absorbed = Math.min(curTemp, dmg);
      const remaining = dmg - absorbed;
      const nextTemp = curTemp - absorbed;
      const nextHp = Math.max(0, token.health - remaining);
      await updateMultipleTokenData({
        [TEMP_HEALTH_METADATA_ID]: nextTemp,
        [HEALTH_METADATA_ID]: nextHp,
      });
      showSheetToast(
        absorbed > 0
          ? `受到 ${dmg} 傷害（臨時吸收 ${absorbed}，HP -${remaining}）`
          : `受到 ${dmg} 傷害`
      );
      return;
    }

    if (rawExpr.startsWith("+")) {
      const heal = parseInt(rawExpr.slice(1), 10) || 0;
      if (heal <= 0) return;
      playHealingSound();
      const nextHp =
        token.maxHealth > 0
          ? Math.min(token.maxHealth, token.health + heal)
          : token.health + heal;
      await updateTokenData(HEALTH_METADATA_ID, nextHp);
      showSheetToast(`恢復 ${nextHp - token.health} 生命值`);
      return;
    }

    const directVal = Math.max(0, parseInt(rawExpr, 10) || 0);
    if (directVal < token.health) {
      playRemoveSound();
    }
    await updateTokenData(HEALTH_METADATA_ID, directVal);
  };

  const parsedHpDelta = Math.max(0, parseInt(hpDeltaInput.trim(), 10) || 0);
  const previewDamageVal = hpHalfDamage ? Math.floor(parsedHpDelta / 2) : parsedHpDelta;

  const handleApplyHpCalc = async (mode: "damage" | "heal" | "temp") => {
    if (isReadOnly || parsedHpDelta <= 0) return;

    if (mode === "damage") {
      const dmg = previewDamageVal;
      if (dmg <= 0) {
        playClickSound();
        setHpPopoverOpen(false);
        setHpDeltaInput("");
        setHpHalfDamage(false);
        showSheetToast("半傷減免後未受到傷害");
        return;
      }
      playRemoveSound();
      const curTemp = Math.max(0, token.tempHealth || 0);
      const absorbed = Math.min(curTemp, dmg);
      const remaining = dmg - absorbed;
      const nextTemp = curTemp - absorbed;
      const nextHp = Math.max(0, token.health - remaining);
      await updateMultipleTokenData({
        [TEMP_HEALTH_METADATA_ID]: nextTemp,
        [HEALTH_METADATA_ID]: nextHp,
      });
      showSheetToast(
        absorbed > 0
          ? `受到 ${dmg} 傷害（臨時吸收 ${absorbed}，HP -${remaining}）`
          : `受到 ${dmg} 傷害`
      );
    } else if (mode === "heal") {
      playHealingSound();
      const nextHp =
        token.maxHealth > 0
          ? Math.min(token.maxHealth, token.health + parsedHpDelta)
          : token.health + parsedHpDelta;
      const actualGain = Math.max(0, nextHp - token.health);
      await updateTokenData(HEALTH_METADATA_ID, nextHp);
      showSheetToast(`恢復 ${actualGain} 生命值`);
    } else {
      playClickSound();
      await updateTokenData(TEMP_HEALTH_METADATA_ID, parsedHpDelta);
      showSheetToast(`已獲得 ${parsedHpDelta} 點臨時生命`);
    }

    setHpDeltaInput("");
    setHpHalfDamage(false);
    setHpPopoverOpen(false);
  };
  const handleExitActiveFormFromHeader = async () => {
    if (isReadOnly) return;
    playChangingSound();
    const actionsKey = getPluginId("actions");
    await OBR.scene.items.updateItems([tokenId], items => {
      if (items.length === 0) return;
      const item = items[0] as any;
      const meta = (item.metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};
      if (meta.formImageBackup) {
        if (meta.formImageBackup.image) item.image = { ...meta.formImageBackup.image };
        if (meta.formImageBackup.grid) item.grid = { ...meta.formImageBackup.grid };
        if (meta.formImageBackup.scale) item.scale = { ...meta.formImageBackup.scale };
        if (meta.formImageBackup.clearTempHpOnExit !== false) {
          meta[TEMP_HEALTH_METADATA_ID] = 0;
          delete meta.tempHpSource;
        }
        delete meta.formImageBackup;
      }
      const fullList = readShardedMetadataArray<CustomAction>(item.metadata, actionsKey);
      const nextArr = fullList.map(entry =>
        entry.isFormActive ? { ...entry, isFormActive: false, activeFormId: "" } : entry
      );
      saveCompactMetadataArray(item.metadata, actionsKey, nextArr);
      item.metadata[PLUGIN_METADATA_ID] = meta;
    });
    showSheetToast("已解除變身型態");
  };

  const currentLevel = token.level || 1;
  const currentXp = Number(rawMetadata.xp) || 0;
  const nextLevelXp = XP_THRESHOLDS[currentLevel + 1] || XP_THRESHOLDS[XP_THRESHOLDS.length - 1];
  const isPartyOrPlayer = rawMetadata.sheetCategory === "player" || role === "PLAYER";
  const canLevelUp =
    !isReadOnly &&
    currentLevel < 20 &&
    (campaignSettings.levelingMode === "milestone"
      ? isPartyOrPlayer && currentLevel < campaignSettings.partyLevel
      : currentXp >= nextLevelXp);

  const parsedLevelUpHpGain = parseInt(levelUpHpGainInput.trim(), 10);
  const isLevelUpHpValid =
    levelUpHpGainInput.trim() !== "" &&
    !Number.isNaN(parsedLevelUpHpGain) &&
    parsedLevelUpHpGain >= 1;

  const fixedLevelUpGain = Math.max(1, (FIXED_HIT_DIE_AVG[levelUpDie] || 5) + conMod);

  const openLevelUpDialog = () => {
    playClickSound();
    const die = (rawMetadata.hitDiceType as string) || "d8";
    setLevelUpDie(die);
    setLevelUpHpGainInput("");
    setLevelUpHealCurrent(true);
    setLevelUpOpen(true);
  };

  const confirmLevelUp = async () => {
    if (!isLevelUpHpValid) return;
    const nextLvl = Math.min(20, currentLevel + 1);
    const gain = parsedLevelUpHpGain;
    const prevHitDice =
      rawMetadata.currentHitDice !== undefined ? Number(rawMetadata.currentHitDice) : currentLevel;

    playLevelUpSound();
    const updates: Record<string, any> = {
      [LEVEL_METADATA_ID]: nextLvl,
      [MAX_HEALTH_METADATA_ID]: token.maxHealth + gain,
      hitDiceType: levelUpDie,
      currentHitDice: Math.min(nextLvl, prevHitDice + 1),
    };
    if (levelUpHealCurrent) {
      updates[HEALTH_METADATA_ID] = token.health + gain;
    }
    await updateMultipleTokenData(updates);
    setLevelUpOpen(false);
    showSheetToast(`已升至 Lv ${nextLvl}，生命上限 +${gain}`);
  };

  const openPortraitLightbox = () => {
    playClickSound();
    setGalleryDraft([...portraitGallery]);
    setLoreDraft(portraitLore);
    setIsEditingPortrait(false);
    setIsPreviewOpen(true);
  };

  const handlePickGalleryImages = async () => {
    try {
      const assets = await OBR.assets.downloadImages(true);
      if (assets && assets.length > 0) {
        const urls = assets
          .map((a: any) => a?.image?.url)
          .filter((u: unknown): u is string => typeof u === "string" && u.trim() !== "");
        if (urls.length > 0) {
          setGalleryDraft((prev) => Array.from(new Set([...prev, ...urls])));
        }
      }
    } catch {
      // Ignore cancelled asset picker
    }
  };

  const handleMoveGalleryImage = (idx: number, delta: -1 | 1) => {
    playClickSound();
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= galleryDraft.length) return;
    setGalleryDraft((prev) => {
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  };

  const handleSavePortraitConfig = async () => {
    playClickSound();
    const cleanedGallery = galleryDraft.map((u) => u.trim()).filter(Boolean);
    const cleanedLore = loreDraft.trim();

    await updateMultipleTokenData({
      portraitGallery: cleanedGallery,
      portraitLore: cleanedLore,
    });

    if (syncGroupId && syncPortraitToGroup) {
      const count = await syncToGroup((item) => {
        writeChunkedMetadataValue(item.metadata, getPluginId("portraitGallery"), cleanedGallery);
        writeChunkedMetadataValue(item.metadata, getPluginId("portraitLore"), cleanedLore);
        const m = { ...((item.metadata[PLUGIN_METADATA_ID] as any) || {}) };
        delete m.portraitGallery;
        delete m.portraitLore;
        item.metadata[PLUGIN_METADATA_ID] = m;
      });
      if (count > 0) {
        showSheetToast(`已儲存並同步至同群組 ${count} 個棋子`);
      } else {
        showSheetToast("已儲存圖片與背景設定");
      }
    } else {
      showSheetToast("已儲存圖片與背景設定");
    }
    setIsEditingPortrait(false);
  };

  const handleToggleAcReveal = async () => {
    if (!isGmReadonlyMode) return;
    playClickSound();
    const nextRevealed = isAcRevealed
      ? revealedInfo.filter((x) => x !== "ac")
      : [...revealedInfo, "ac"];
    await updateTokenData("revealedInfo", nextRevealed);

    if (syncGroupId) {
      await syncToGroup((item) => {
        const m = { ...((item.metadata[PLUGIN_METADATA_ID] as any) || {}) };
        m.revealedInfo = nextRevealed;
        item.metadata[PLUGIN_METADATA_ID] = m;
      });
    }
  };

  const tempHpBreakdown: Array<{ label: string; detail: string }> = [
    { label: "目前臨時生命", detail: `${token.tempHealth}` },
  ];
  if (rawMetadata.tempHpSource) {
    tempHpBreakdown.push({ label: "來源紀錄", detail: String(rawMetadata.tempHpSource) });
  }
  if (activeForm && activeForm.tempHpMode) {
    const formTempText =
      activeForm.tempHpMode === "level_mult"
        ? `等級 × ${activeForm.tempHpMult || 1}`
        : activeForm.tempHpMode === "dice"
        ? activeForm.tempHpDice || "擲骰"
        : `${activeForm.tempHp || 0}`;
    tempHpBreakdown.push({ label: `型態：${activeFormActionName}`, detail: formTempText });
  }

  const concentratingSpell = (token.spells || []).find(
    (s) => s.isConcentration && s.isConcentrating
  );
  const concConSave =
    getSaveBonus("con", effectiveAbilities, token.saves, token.level) +
    passiveTotals.all_saves +
    passiveTotals.saves.con;
  const parsedIncomingDmg = Math.max(0, parseInt(concDamageInput, 10) || 0);
  const computedConcDc = Math.max(10, Math.floor(parsedIncomingDmg / 2));

  const endConcentrationFromHeader = async () => {
    playClickSound();
    const spellsKey = getPluginId("spells");
    await OBR.scene.items.updateItems([tokenId], (items) => {
      if (items.length === 0) return;
      const item = items[0];
      const fullList = readShardedMetadataArray<CustomSpell>(item.metadata, spellsKey);
      const nextList = fullList.map((sp) => {
        if (!sp.isConcentrating) return sp;
        const next = { ...sp, isConcentrating: false };
        delete next.activeCastLevel;
        return next;
      });
      saveCompactMetadataArray(item.metadata, spellsKey, nextList);
    });
    setConcModalOpen(false);
    setConcDamageInput("");
  };

  if (role === "PLAYER" && (sheetPermission === "hidden" || sheetPermission === "name_only")) {
    return (
      <div className="flex flex-col items-center justify-center h-full w-full bg-mirage-50 dark:bg-mirage-950 p-6 text-center animate-in fade-in min-h-screen">
        <LockClosedIcon className="size-16 text-mirage-300 dark:text-mirage-700 mb-4" />
        <h2 className="text-xl font-black text-mirage-500">未公開角色卡</h2>
        <p className="text-sm font-medium text-mirage-400 mt-2">DM 隱藏了這張角色卡的詳細資訊</p>
        {onClose && (
          <Button
            variant="secondary"
            onClick={() => {
              playClickSound();
              onClose();
            }}
            className="mt-8 rounded-full h-10 px-8 shadow-sm font-bold text-sm"
          >
            返回列表
          </Button>
        )}
      </div>
    );
  }

  const showReadonlyAc = isReadOnly && isAcRevealed;
  const isRevealedSpeed = revealedInfo.includes("speed");
  const isRevealedSenses = revealedInfo.includes("senses");
  const isRevealedDefense =
    revealedInfo.includes("defense") ||
    revealedInfo.includes("resistances") ||
    revealedInfo.includes("immunities") ||
    revealedInfo.includes("vulnerabilities");
  const isRevealedCond = revealedInfo.includes("conditionImmunities");
  const isRevealedLang = revealedInfo.includes("languages");

  const revealedReadonlyPills: React.ReactNode[] = [];
  if (isReadOnly) {
    if (isRevealedSpeed) {
      revealedReadonlyPills.push(
        <FloatingHoverCard
          key="ro-speed"
          className="w-full"
          cardWidth={220}
          content={
            <div className="flex flex-col gap-1">
              <div className="font-black text-sky-400 border-b border-white/10 pb-1">移動速度</div>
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
            </div>
          }
        >
          <div className="w-full inline-flex items-center justify-center gap-1 py-1 rounded-full text-[11px] font-black border cursor-default truncate px-1.5 bg-sky-500/15 text-sky-400 border-sky-400/30">
            <SpeedBootIcon className="size-3 shrink-0" />
            <span className="truncate">{effectiveWalkSpeed > 0 ? `${effectiveWalkSpeed}呎` : "速度"}</span>
          </div>
        </FloatingHoverCard>
      );
    }

    if (isRevealedSenses) {
      revealedReadonlyPills.push(
        <FloatingHoverCard
          key="ro-senses"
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
            </div>
          }
        >
          <div className="w-full inline-flex items-center justify-center gap-1 py-1 rounded-full text-[11px] font-black border cursor-default px-1.5 bg-indigo-500/15 text-indigo-400 border-indigo-400/30">
            <EyeVisionIcon className="size-3 shrink-0" />
            <span>{senseEntries.length > 0 ? senseEntries.length : "感官"}</span>
          </div>
        </FloatingHoverCard>
      );
    }

    if (isRevealedDefense) {
      revealedReadonlyPills.push(
        <FloatingHoverCard
          key="ro-defense"
          className="w-full"
          cardWidth={240}
          content={
            <div className="flex flex-col gap-2">
              <div className="font-black text-amber-400 border-b border-white/10 pb-1">傷害防禦與弱點</div>
              {defenseCount === 0 ? (
                <span className="text-gray-400">無特殊傷害抗性或免疫</span>
              ) : (
                <>
                  {allImmunities.length > 0 && (
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[10px] font-black text-cyan-300">傷害免疫</span>
                      <div className="flex flex-wrap gap-1">
                        {allImmunities.map((k) => (
                          <span key={k} className="px-2 py-0.2 rounded-full bg-cyan-500/20 text-cyan-200 text-[11px] font-bold">
                            {DAMAGE_TYPES[k] || k}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {allResistances.length > 0 && (
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[10px] font-black text-amber-300">傷害抗性</span>
                      <div className="flex flex-wrap gap-1">
                        {allResistances.map((k) => (
                          <span key={k} className="px-2 py-0.2 rounded-full bg-amber-500/20 text-amber-200 text-[11px] font-bold">
                            {DAMAGE_TYPES[k] || k}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {allVulnerabilities.length > 0 && (
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[10px] font-black text-rose-300">傷害易傷</span>
                      <div className="flex flex-wrap gap-1">
                        {allVulnerabilities.map((k) => (
                          <span key={k} className="px-2 py-0.2 rounded-full bg-rose-500/20 text-rose-200 text-[11px] font-bold">
                            {DAMAGE_TYPES[k] || k}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          }
        >
          <div className="w-full inline-flex items-center justify-center gap-1 py-1 rounded-full text-[11px] font-black border cursor-default px-1.5 bg-amber-500/15 text-amber-400 border-amber-400/30">
            <ResistShieldIcon className="size-3 shrink-0" />
            <span>{defenseCount > 0 ? defenseCount : "抗性"}</span>
          </div>
        </FloatingHoverCard>
      );
    }

    if (isRevealedCond) {
      revealedReadonlyPills.push(
        <FloatingHoverCard
          key="ro-cond"
          className="w-full"
          cardWidth={220}
          content={
            <div className="flex flex-col gap-1.5">
              <div className="font-black text-rose-400 border-b border-white/10 pb-1">狀態免疫</div>
              {allCondImmunities.length === 0 ? (
                <span className="text-gray-400">無狀態免疫</span>
              ) : (
                <div className="flex flex-wrap gap-1">
                  {allCondImmunities.map((cid) => (
                    <span key={cid} className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-200 text-[11px] font-bold">
                      {CONDITIONS_2024[cid] || cid}
                    </span>
                  ))}
                </div>
              )}
            </div>
          }
        >
          <div className="w-full inline-flex items-center justify-center gap-1 py-1 rounded-full text-[11px] font-black border cursor-default px-1.5 bg-rose-500/15 text-rose-400 border-rose-400/30">
            <ConditionBanIcon className="size-3 shrink-0" />
            <span>{allCondImmunities.length > 0 ? allCondImmunities.length : "免疫"}</span>
          </div>
        </FloatingHoverCard>
      );
    }

    if (isRevealedLang) {
      revealedReadonlyPills.push(
        <FloatingHoverCard
          key="ro-lang"
          className="w-full"
          cardWidth={240}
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
              {proficienciesText && (
                <div className="flex flex-col gap-0.5 border-t border-white/10 pt-1.5">
                  <span className="text-[10px] font-black text-sky-300">裝備與工具熟練</span>
                  <p className="text-[11px] text-gray-200 leading-relaxed whitespace-pre-wrap">
                    {proficienciesText}
                  </p>
                </div>
              )}
            </div>
          }
        >
          <div className="w-full inline-flex items-center justify-center gap-1 py-1 rounded-full text-[11px] font-black border cursor-default px-1.5 bg-emerald-500/15 text-emerald-400 border-emerald-400/30">
            <LanguageBubbleIcon className="size-3 shrink-0" />
            <span>{languageList.length > 0 ? languageList.length : "語言"}</span>
          </div>
        </FloatingHoverCard>
      );
    }
  }

  const stateValue = {
    token,
    name,
    role,
    sheetPermission,
    isReadOnly,
    profBonus,
    viewMode,
    campaignSettings,
    syncGroupId,
  };

  const dispatchValue = {
    setViewMode,
    updateTokenData,
    updateMultipleTokenData,
    updateCompendiumData,
    updateTokenArrayItem,
    updateTokenObjectKey,
    deleteTokenArrayItem,
    syncToGroup,
  };

  const nextProfBonus = getProficiencyBonus(Math.min(20, currentLevel + 1));
  const healthStatus = getHealthStatus(token.health, token.maxHealth);
  const isAsiLevel = [4, 8, 12, 16, 19].includes(currentLevel + 1);
  const hasIncapacitatedCond = conditionImpacts.incapacitatedReasons.length > 0;
  const acDangerNote = conditionImpacts.incomingAttackNotes.some(n => n.severity === "danger");
  const acWarnNote = conditionImpacts.incomingAttackNotes.some(n => n.severity === "warn");
  const acSafeNote = conditionImpacts.incomingAttackNotes.some(n => n.severity === "safe");

  return (
    <TokenProvider stateValue={stateValue} dispatchValue={dispatchValue}>
      <div className="w-full flex flex-col bg-mirage-50 text-mirage-900 dark:bg-mirage-950 dark:text-mirage-50 font-sans pb-10">
        {sheetToast && (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[260] px-3.5 py-1.5 rounded-full bg-[#bb99ff] text-slate-950 text-xs font-black shadow-xl animate-in fade-in">
            {sheetToast}
          </div>
        )}

        <div className="p-3.5 border-b border-mirage-200 dark:border-mirage-800 bg-white dark:bg-mirage-900 shadow-sm rounded-b-3xl z-10 relative">
          <div className="flex justify-between items-center mb-3 gap-2">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="relative shrink-0">
                {imageUrl ? (
                  <img
                    src={imageUrl}
                    onClick={openPortraitLightbox}
                    className={cn(
                      "w-11 h-11 rounded-full object-cover shadow-sm cursor-pointer transition-all hover:scale-105",
                      hasRichProfile
                        ? "border-2 border-[#bb99ff] ring-2 ring-[#bb99ff]/30 shadow-[0_0_12px_rgba(187,153,255,0.35)]"
                        : "border-2 border-mirage-100 dark:border-mirage-800 hover:border-[#bb99ff]"
                    )}
                    title="點擊檢視立繪與角色背景"
                  />
                ) : (
                  <div
                    onClick={role === "GM" || hasRichProfile ? openPortraitLightbox : undefined}
                    className={cn(
                      "w-11 h-11 rounded-full bg-mirage-100 dark:bg-mirage-800 flex items-center justify-center shadow-sm",
                      (role === "GM" || hasRichProfile) && "cursor-pointer hover:border hover:border-[#bb99ff]"
                    )}
                  />
                )}
                {hasRichProfile && (
                  <span
                    onClick={openPortraitLightbox}
                    title="檢視角色立繪與背景檔案"
                    className="cursor-pointer absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#bb99ff] text-slate-950 border border-mirage-900 flex items-center justify-center shadow-sm"
                  >
                    <ImageIcon className="size-2.5" />
                  </span>
                )}
              </div>

              <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h1 className="text-base font-black tracking-tight text-mirage-900 dark:text-mirage-50 truncate">
                    {name}
                  </h1>
                  {canLevelUp && (
                    <button
                      type="button"
                      onClick={openLevelUpDialog}
                      className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 text-[10px] font-black shadow-sm animate-pulse shrink-0 outline-none"
                      title="點擊進行升級"
                    >
                      <DoubleArrowUpIcon className="size-3" />
                      <span>升級</span>
                    </button>
                  )}
                  {role === "GM" && syncGroupId && (
                    <span
                      title="已綁定同型群組"
                      className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-violet-500/15 text-violet-400 border border-violet-400/35 text-[9px] font-black shrink-0"
                    >
                      <Link2Icon className="size-2.5" />
                    </span>
                  )}
                </div>

                {/* Clean Level & Proficiency Row */}
                <div className="flex items-center gap-1.5 text-xs font-bold text-mirage-500 dark:text-mirage-400">
                  <span>Lv</span>
                  <HeaderNumericInput
                    isReadOnly={isReadOnly}
                    value={token.level}
                    onSave={(val: number) => updateTokenData(LEVEL_METADATA_ID, val)}
                    className="w-8 h-5 text-center text-xs font-bold bg-mirage-100 dark:bg-mirage-950 rounded-full border-none p-0 focus:ring-1 focus:ring-mirage-300"
                  />
                  <span className="text-primary dark:text-primary-dark whitespace-nowrap">
                    熟練 +{profBonus}
                  </span>
                </div>
              </div>
            </div>

            {/* Clean Top Action Bar */}
            <div className="flex items-center gap-1 shrink-0">
              <Button
                size="icon"
                variant="ghost"
                onClick={() => openGlossaryModal()}
                className="h-7 w-7 rounded-full shadow-sm bg-white dark:bg-mirage-900 text-[#bb99ff] border border-mirage-200 dark:border-mirage-800 hover:bg-mirage-100 dark:hover:bg-mirage-800 transition-colors"
                title={role === "GM" ? "關鍵詞庫管理" : "查閱規則關鍵詞庫"}
              >
                <BookOpenIcon className="size-3.5" />
              </Button>

              {!isReadOnly && (
                <FloatingHoverCard
                  cardWidth={195}
                  content={
                    <div className="flex flex-col gap-1">
                      <div className="font-black text-[#bb99ff] border-b border-white/10 pb-1 flex items-center justify-between">
                        <span>先攻組成</span>
                        <span>{formatModifier(initiativeTotal)}</span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span className="text-gray-300">敏捷調整值</span>
                        <span className="font-mono text-white">{formatModifier(dexMod)}</span>
                      </div>
                      {passiveTotals.initiative !== 0 && (
                        <div className="flex items-center justify-between text-[11px] font-bold">
                          <span className="text-gray-300">特性與狀態加值</span>
                          <span className="font-mono text-[#bb99ff]">
                            {formatModifier(passiveTotals.initiative)}
                          </span>
                        </div>
                      )}
                      {initiativeRollMode === "ADVANTAGE" && (
                        <div className="text-[11px] font-black text-emerald-400 pt-0.5">
                          先攻檢定具有優勢
                        </div>
                      )}
                      {initiativeRollMode === "DISADVANTAGE" && (
                        <div className="text-[11px] font-black text-rose-400 pt-0.5">
                          先攻檢定具有劣勢
                        </div>
                      )}
                    </div>
                  }
                >
                  <Button
                    variant="outline"
                    onClick={() => {
                      playClickSound();
                      rollDice(
                        "1d20",
                        initiativeTotal,
                        "先攻檢定",
                        tokenId,
                        initiativeRollMode,
                        name
                      );
                    }}
                    className="h-7 rounded-full px-2.5 font-bold text-xs shadow-sm bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 text-mirage-700 dark:text-mirage-300 hover:bg-mirage-100 dark:hover:bg-mirage-800 transition-colors flex items-center gap-1"
                  >
                    <span>先攻</span>
                    <span
                      className={cn(
                        "font-black",
                        passiveTotals.initiative !== 0 || effectiveStats.overriddenAbilities.dex
                          ? "text-[#bb99ff]"
                          : "text-primary dark:text-primary-dark"
                      )}
                    >
                      {formatModifier(initiativeTotal)}
                    </span>
                    {initiativeRollMode === "ADVANTAGE" && (
                      <span className="text-[10px] font-black text-emerald-400">優</span>
                    )}
                    {initiativeRollMode === "DISADVANTAGE" && (
                      <span className="text-[10px] font-black text-rose-400">劣</span>
                    )}
                  </Button>
                </FloatingHoverCard>
              )}

              {role === "GM" && (
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={async () => {
                    playClickSound();
                    const nextPerm =
                      sheetPermission === "edit"
                        ? "readonly"
                        : sheetPermission === "readonly"
                        ? "name_only"
                        : sheetPermission === "name_only"
                        ? "hidden"
                        : "edit";

                    await OBR.scene.items.updateItems([tokenId], (items) => {
                      for (const item of items) {
                        const pluginId = getPluginId("metadata");
                        const metadata = (item.metadata[pluginId] as any) || {};
                        const actualCurrentPerm = metadata.sheetPermission || "edit";
                        metadata.sheetPermission = nextPerm;
                        item.metadata[pluginId] = metadata;

                        const namePluginId = getPluginId(NAME_METADATA_ID);
                        const savedName = ((item.metadata[namePluginId] as string) || "").trim();
                        const currentText = ((item as any).text?.plainText || "").trim();
                        const currentItemName = (item.name || "").trim();
                        const activeVisibleName = currentText || currentItemName;

                        let realName = savedName;
                        if (actualCurrentPerm !== "hidden") {
                          realName = activeVisibleName || savedName;
                        } else if (activeVisibleName !== "") {
                          realName = activeVisibleName;
                        }

                        if (nextPerm === "hidden") {
                          item.metadata[namePluginId] = realName;
                          item.name = "";
                          if ((item as any).text) (item as any).text.plainText = "";
                        } else if (realName) {
                          item.metadata[namePluginId] = realName;
                          item.name = realName;
                          if ((item as any).text) (item as any).text.plainText = realName;
                        }
                      }
                    });
                  }}
                  className="h-7 w-7 rounded-full shadow-sm bg-white dark:bg-mirage-900 text-mirage-600 dark:text-mirage-400 border border-mirage-200 dark:border-mirage-800 hover:bg-mirage-100 dark:hover:bg-mirage-800 transition-colors"
                  title="切換玩家閱覽權限"
                >
                  {sheetPermission === "edit" && <Pencil1Icon className="size-3.5" />}
                  {sheetPermission === "readonly" && <EyeOpenIcon className="size-3.5" />}
                  {sheetPermission === "name_only" && <TextIcon className="size-3.5" />}
                  {sheetPermission === "hidden" && <EyeClosedIcon className="size-3.5" />}
                </Button>
              )}

              {onClose && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    playClickSound();
                    onClose();
                  }}
                  className="h-7 px-2.5 rounded-full font-bold text-xs shadow-sm bg-mirage-100 dark:bg-mirage-800 text-mirage-700 dark:text-mirage-300 border border-mirage-200 dark:border-mirage-700"
                >
                  返回
                </Button>
              )}
              {(onPrev || onNext) && (
                <div className="flex items-center gap-0.5 bg-mirage-50 dark:bg-mirage-950 rounded-full p-0.5 border border-mirage-200 dark:border-mirage-800">
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-6 w-6 rounded-full text-mirage-500 hover:bg-white dark:hover:bg-mirage-800 shadow-sm"
                    onClick={() => {
                      playClickSound();
                      onPrev && onPrev();
                    }}
                  >
                    <ChevronLeftIcon className="size-3.5" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-6 w-6 rounded-full text-mirage-500 hover:bg-white dark:hover:bg-mirage-800 shadow-sm"
                    onClick={() => {
                      playClickSound();
                      onNext && onNext();
                    }}
                  >
                    <ChevronRightIcon className="size-3.5" />
                  </Button>
                </div>
              )}
            </div>
          </div>

          {/* HP / Temp HP / AC Cards */}
          <div
            className={cn(
              "grid gap-2",
              isReadOnly && !showReadonlyAc ? "grid-cols-2" : "grid-cols-3"
            )}
          >
            <div
              className={cn(
                "flex flex-col items-center border rounded-2xl py-1 px-2 transition-all",
                healthStatus.isBloodied
                  ? "bg-red-100/80 dark:bg-red-950/60 border-red-500/75 dark:border-red-500/70 shadow-[0_0_12px_rgba(239,68,68,0.28)]"
                  : "bg-red-50/70 dark:bg-red-950/30 border-red-100 dark:border-red-900/50"
              )}
            >
              {isReadOnly ? (
                <span className="text-[10px] font-bold text-red-500 dark:text-red-400 mb-0.5 inline-flex items-center gap-1">
                  <span>生命值 HP</span>
                  {healthStatus.isBloodied && (
                    <span className="px-1.5 rounded-full bg-red-500/20 text-red-600 dark:text-red-300 text-[9px] font-black animate-pulse">
                      流血
                    </span>
                  )}
                </span>
              ) : (
                <Popover
                  open={hpPopoverOpen}
                  onOpenChange={(open) => {
                    setHpPopoverOpen(open);
                    if (open) {
                      playClickSound();
                      setHpDeltaInput("");
                      setHpHalfDamage(false);
                    }
                  }}
                >
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      title="點擊開啟快速傷害與治療計算"
                      className="text-[10px] font-bold text-red-500 dark:text-red-400 hover:text-red-600 dark:hover:text-red-300 mb-0.5 inline-flex items-center gap-1 px-1.5 rounded-full hover:bg-red-500/10 transition-colors outline-none cursor-pointer"
                    >
                      <span>生命值 HP</span>
                      {healthStatus.isBloodied && (
                        <span className="px-1.5 rounded-full bg-red-500/20 text-red-600 dark:text-red-300 text-[9px] font-black animate-pulse">
                          流血
                        </span>
                      )}
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="start"
                    sideOffset={8}
                    className="z-[9999] w-60 p-3 rounded-3xl bg-white dark:bg-[#232739] border border-mirage-200 dark:border-white/15 shadow-2xl flex flex-col gap-2.5"
                  >
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        inputMode="numeric"
                        autoFocus
                        value={hpDeltaInput}
                        onChange={(e) => {
                          if (/^\d*$/.test(e.target.value)) setHpDeltaInput(e.target.value);
                        }}
                        placeholder="輸入數值..."
                        className="flex-1 min-w-0 h-9 rounded-full bg-mirage-100 dark:bg-mirage-950 border border-mirage-200 dark:border-white/15 px-3 text-center text-sm font-black outline-none focus:border-[#bb99ff]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          setHpHalfDamage((prev) => !prev);
                        }}
                        title="抗性或豁免成功時，傷害自動減半並向下取整"
                        className={cn(
                          "h-9 px-2.5 rounded-full text-[11px] font-black border transition-colors outline-none shrink-0",
                          hpHalfDamage
                            ? "bg-amber-500/20 border-amber-400 text-amber-500 dark:text-amber-300"
                            : "bg-mirage-100 dark:bg-mirage-950 border-transparent text-mirage-400 hover:text-mirage-900 dark:hover:text-white"
                        )}
                      >
                        半傷
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        disabled={parsedHpDelta <= 0}
                        onClick={() => handleApplyHpCalc("damage")}
                        className="h-8 rounded-full bg-rose-500/20 hover:bg-rose-500/35 text-rose-600 dark:text-rose-300 border border-rose-400/45 text-xs font-black disabled:opacity-35 transition-colors outline-none"
                      >
                        {hpHalfDamage && parsedHpDelta > 0 ? `扣 ${previewDamageVal}` : "傷害"}
                      </button>
                      <button
                        type="button"
                        disabled={parsedHpDelta <= 0}
                        onClick={() => handleApplyHpCalc("heal")}
                        className="h-8 rounded-full bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-600 dark:text-emerald-300 border border-emerald-400/45 text-xs font-black disabled:opacity-35 transition-colors outline-none"
                      >
                        治療
                      </button>
                      <button
                        type="button"
                        disabled={parsedHpDelta <= 0}
                        onClick={() => handleApplyHpCalc("temp")}
                        className="h-8 rounded-full bg-cyan-500/20 hover:bg-cyan-500/35 text-cyan-600 dark:text-cyan-300 border border-cyan-400/45 text-xs font-black disabled:opacity-35 transition-colors outline-none"
                      >
                        臨時
                      </button>
                    </div>
                  </PopoverContent>
                </Popover>
              )}
              <div className="flex items-center gap-1 w-full justify-center">
                {isReadOnly ? (
                  <span
                    className={cn(
                      "h-6 px-2.5 rounded-full bg-white dark:bg-mirage-950 shadow-sm ring-1 inline-flex items-center justify-center gap-1 text-[12px] font-black tracking-wide whitespace-nowrap",
                      healthStatus.color,
                      healthStatus.pillRing
                    )}
                  >
                    {healthStatus.isBloodied && (
                      <svg
                        viewBox="0 0 12 16"
                        className="w-2.5 h-3 fill-red-500 shrink-0 animate-pulse"
                        aria-hidden="true"
                      >
                        <path d="M6 0.5C6 0.5 1 6.2 1 10.2C1 13.1 3.2 15.5 6 15.5C8.8 15.5 11 13.1 11 10.2C11 6.2 6 0.5 6 0.5Z" />
                      </svg>
                    )}
                    <span>{healthStatus.text}</span>
                  </span>
                ) : (
                  <>
                    <HpMathInput
                      isReadOnly={isReadOnly}
                      value={token.health}
                      onCommit={handleHpMathCommit}
                      className="w-10 h-6 text-xs font-bold bg-white dark:bg-mirage-950 rounded-full border-none shadow-sm p-0 focus:ring-1 focus:ring-red-300"
                    />
                    <span className="text-[10px] font-bold text-red-300">/</span>
                    <HeaderNumericInput
                      isReadOnly={isReadOnly}
                      value={token.maxHealth}
                      onSave={(val: number) => updateTokenData(MAX_HEALTH_METADATA_ID, val)}
                      className="w-9 h-6 text-center text-xs font-bold bg-white dark:bg-mirage-950 rounded-full border-none shadow-sm p-0 focus:ring-1 focus:ring-red-300"
                    />
                  </>
                )}
              </div>
            </div>

            <FloatingHoverCard
              className="w-full block"
              cardWidth={220}
              content={
                <div className="flex flex-col gap-1">
                  <div className="font-black text-emerald-400 border-b border-white/10 pb-1 mb-0.5 flex items-center justify-between">
                    <span>臨時生命</span>
                    <span>{token.tempHealth}</span>
                  </div>
                  {tempHpBreakdown.map((item, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-2 text-[11px] font-bold"
                    >
                      <span className="text-gray-300 truncate">{item.label}</span>
                      <span className="text-white shrink-0 font-mono">{item.detail}</span>
                    </div>
                  ))}
                  <div className="text-[10px] text-gray-400 pt-1 border-t border-white/10 leading-relaxed">
                    受到傷害時優先扣除，多來源不疊加，長休結束歸零。
                  </div>
                </div>
              }
            >
              <div className="w-full flex flex-col items-center bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/50 rounded-2xl py-1 px-2">
                <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 mb-0.5">
                  臨時 Temp
                </span>
                <HeaderNumericInput
                  isReadOnly={isReadOnly}
                  value={token.tempHealth}
                  onSave={(val: number) => updateTokenData(TEMP_HEALTH_METADATA_ID, val)}
                  className={cn(
                    "w-10 h-6 text-center text-xs font-bold bg-white dark:bg-mirage-950 rounded-full border-none shadow-sm p-0",
                    isReadOnly ? "focus:ring-0" : "focus:ring-1 focus:ring-emerald-300"
                  )}
                />
              </div>
            </FloatingHoverCard>

            {(!isReadOnly || showReadonlyAc) && (
              <FloatingHoverCard
                className="w-full block"
                cardWidth={230}
                content={
                  <div className="flex flex-col gap-1">
                    <div className="font-black text-[#bb99ff] border-b border-white/10 pb-1 mb-0.5 flex items-center justify-between">
                      <span>護甲組成</span>
                      <span>{effectiveAC}</span>
                    </div>
                    {isReadOnly ? (
                      <div className="text-[11px] font-bold text-gray-300">
                        已確認此目標護甲等級為 {effectiveAC}
                      </div>
                    ) : (
                      acBreakdown.map((item, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between gap-2 text-[11px] font-bold"
                        >
                          <span className="text-gray-300 truncate">{item.label}</span>
                          <span className="text-white shrink-0 font-mono">{item.detail}</span>
                        </div>
                      ))
                    )}

                    {conditionImpacts.incomingAttackNotes.length > 0 && (
                      <div className="pt-1.5 mt-0.5 border-t border-white/10 flex flex-col gap-1">
                        <span className="text-[10px] font-black text-amber-300">目前受擊狀態影響</span>
                        {conditionImpacts.incomingAttackNotes.map((note, nIdx) => (
                          <div
                            key={nIdx}
                            className={cn(
                              "text-[11px] font-bold leading-snug",
                              note.severity === "danger"
                                ? "text-rose-300"
                                : note.severity === "warn"
                                ? "text-amber-200"
                                : "text-cyan-300"
                            )}
                          >
                            {note.label}：{note.detail}
                          </div>
                        ))}
                      </div>
                    )}

                    {isGmReadonlyMode && (
                      <div className="pt-1 mt-0.5 border-t border-white/10 text-[10px] font-bold text-amber-300">
                        {isAcRevealed
                          ? "已對唯讀玩家公開，點擊卡片可隱藏"
                          : "對唯讀玩家隱藏中，點擊卡片即可公開"}
                      </div>
                    )}
                  </div>
                }
              >
                <div
                  onClick={(e) => {
                    if (!isGmReadonlyMode) return;
                    if ((e.target as HTMLElement).tagName === "INPUT") return;
                    handleToggleAcReveal();
                  }}
                  className={cn(
                    "relative w-full flex flex-col items-center border rounded-2xl py-1 px-2 transition-colors",
                    isGmReadonlyMode && "cursor-pointer",
                    isGmReadonlyMode && !isAcRevealed
                      ? "bg-mirage-100/70 dark:bg-mirage-950/70 border-mirage-200 dark:border-mirage-800 opacity-65 hover:opacity-95"
                      : acDangerNote
                      ? "bg-rose-50/70 dark:bg-rose-950/35 border-rose-400/70"
                      : acWarnNote
                      ? "bg-blue-50/70 dark:bg-blue-950/35 border-amber-400/65"
                      : acSafeNote
                      ? "bg-blue-50/70 dark:bg-blue-950/35 border-cyan-400/65"
                      : "bg-blue-50/70 dark:bg-blue-950/30 border-blue-100 dark:border-blue-900/50"
                  )}
                >
                  {(acDangerNote || acWarnNote || acSafeNote) && (
                    <span
                      className={cn(
                        "absolute top-1.5 right-1.5 w-2 h-2 rounded-full",
                        acDangerNote
                          ? "bg-rose-500 animate-pulse"
                          : acWarnNote
                          ? "bg-amber-400"
                          : "bg-cyan-400"
                      )}
                    />
                  )}
                  <span
                    className={cn(
                      "text-[10px] font-bold mb-0.5",
                      isGmReadonlyMode && !isAcRevealed
                        ? "text-mirage-400"
                        : acDangerNote
                        ? "text-rose-500 dark:text-rose-300"
                        : "text-blue-600 dark:text-blue-300"
                    )}
                  >
                    護甲 AC
                  </span>
                  {isReadOnly ? (
                    <span className="h-6 min-w-[2.5rem] px-2.5 rounded-full bg-white dark:bg-mirage-950 shadow-sm ring-1 ring-blue-500/25 flex items-center justify-center text-xs font-black text-blue-600 dark:text-blue-300">
                      {effectiveAC}
                    </span>
                  ) : (
                    <div className="flex items-center justify-center gap-1">
                      {hasAcModifier && (
                        <span className="text-sm font-black text-[#bb99ff] px-1">
                          {effectiveAC}
                        </span>
                      )}
                      <HeaderNumericInput
                        isReadOnly={isReadOnly}
                        value={token.armorClass}
                        onSave={(val: number) => updateTokenData(ARMOR_CLASS_METADATA_ID, val)}
                        className={cn(
                          "h-6 text-center text-xs font-bold rounded-full border-none shadow-sm p-0 focus:ring-1 focus:ring-blue-300",
                          hasAcModifier
                            ? "w-8 bg-mirage-200/70 dark:bg-mirage-950/70 text-mirage-400 line-through opacity-75"
                            : "w-10 bg-white dark:bg-mirage-950"
                        )}
                      />
                    </div>
                  )}
                </div>
              </FloatingHoverCard>
            )}
          </div>

          {/* Active Transformation Form Banner */}
          {activeForm && (() => {
            const fTheme = getFormVisualTheme(activeForm.formTheme);
            return (
              <div
                className={cn(
                  "mt-2 flex items-center justify-between gap-2 px-3 py-1.5 rounded-full border shadow-sm animate-in fade-in",
                  fTheme.banner
                )}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <MorphIcon className={cn("size-3.5 shrink-0", fTheme.iconText)} />
                  <span className={cn("text-xs font-black truncate", fTheme.bannerText)}>
                    型態：{activeForm.formName || activeFormActionName}
                  </span>
                  {activeForm.speedNote && (
                    <span className="text-[10.5px] font-bold text-mirage-500 dark:text-mirage-300 truncate hidden sm:inline">
                      ・{activeForm.speedNote}
                    </span>
                  )}
                </div>
                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={handleExitActiveFormFromHeader}
                    className="px-2.5 py-0.5 rounded-full bg-black/10 dark:bg-white/10 hover:bg-rose-500 hover:text-white text-[10.5px] font-black shrink-0 outline-none transition-colors"
                  >
                    解除
                  </button>
                )}
              </div>
            );
          })()}

          {/* Concentration Bar */}
          {concentratingSpell && (
            <div className="mt-2 flex items-center justify-between gap-2 px-3 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/45 animate-in fade-in">
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setConcDamageInput("");
                  setConcModalOpen(true);
                }}
                className="flex items-center gap-1.5 min-w-0 flex-1 text-left outline-none"
              >
                <ConcentrationIcon className="size-3.5 text-emerald-400 shrink-0 animate-pulse" />
                <span className="text-xs font-black text-emerald-600 dark:text-emerald-300 truncate">
                  專注：{concentratingSpell.name}
                  {concentratingSpell.activeCastLevel
                    ? `・${concentratingSpell.activeCastLevel}環`
                    : ""}
                </span>
                {hasIncapacitatedCond && (
                  <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[9.5px] font-black shrink-0 animate-pulse">
                    失能應中斷
                  </span>
                )}
              </button>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setConcDamageInput("");
                    setConcModalOpen(true);
                  }}
                  className="px-2.5 py-0.5 rounded-full bg-emerald-500/25 hover:bg-emerald-500/40 text-emerald-700 dark:text-emerald-200 text-[11px] font-black outline-none"
                >
                  檢定 {formatModifier(concConSave)}
                  {conditionImpacts.hasBless ? " +1d4" : ""}
                </button>

                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={endConcentrationFromHeader}
                    aria-label="結束專注"
                    className="w-5 h-5 rounded-full bg-black/20 hover:bg-rose-500 text-gray-200 flex items-center justify-center outline-none"
                  >
                    <Cross2Icon className="size-3" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Synced Status Strip from Initiative/Shop/DM (Shows active timed buffs & mechanical effects) */}
          {(linkedStatuses.length > 0 || role === "GM") && (
            <div className="mt-2 flex flex-col gap-1.5 animate-in fade-in">
              <div className="flex items-center gap-1.5 flex-wrap">
                {linkedStatuses.map(st => {
                  const durText = formatLinkedStatusDuration(st);
                  const effTags = formatStatusEffectsSummary(st.effects, st.name);
                  const shortTag = effTags[0] || "";
                  return (
                    <FloatingHoverCard
                      key={st.name}
                      cardWidth={240}
                      content={
                        <div className="flex flex-col gap-1.5">
                          <div className="font-black text-[#bb99ff] border-b border-white/10 pb-1 flex items-center justify-between gap-2">
                            <span>{st.name}</span>
                            {durText && <span className="font-mono text-[10.5px] text-[#c4b5fd]">{durText}</span>}
                          </div>
                          {effTags.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {effTags.map((tg, i) => (
                                <span
                                  key={i}
                                  className="px-1.5 py-0.5 rounded-md bg-[#bb99ff]/20 text-[#d8b4fe] text-[10px] font-black"
                                >
                                  {tg}
                                </span>
                              ))}
                            </div>
                          )}
                          {st.source && (
                            <div className="text-[10px] font-bold text-amber-300/90">
                              來源：{st.source}
                            </div>
                          )}
                          <div className="text-[11px] text-gray-200 leading-relaxed">
                            {st.description || "作用中的限時狀態，擲骰時自動帶入對應加值。"}
                          </div>
                        </div>
                      }
                    >
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-black cursor-default",
                          getLinkedStatusPillClass(st.tone, st.name)
                        )}
                      >
                        <span>{st.name}</span>
                        {shortTag && (
                          <span className="text-[9.5px] opacity-90 font-bold">· {shortTag}</span>
                        )}
                        {durText && (
                          <span className="font-mono text-[9.5px] opacity-80">{durText}</span>
                        )}
                        {role === "GM" && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveLinkedStatus(st.name);
                            }}
                            title="移除狀態"
                            className="ml-0.5 opacity-60 hover:opacity-100 hover:text-rose-400 outline-none"
                          >
                            ×
                          </button>
                        )}
                      </span>
                    </FloatingHoverCard>
                  );
                })}

                {role === "GM" && (
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setQuickStatusOpen(prev => !prev);
                    }}
                    className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full border border-dashed border-[#bb99ff]/45 text-[10px] font-black text-[#bb99ff] hover:bg-[#bb99ff]/15 transition-colors outline-none"
                  >
                    <span>{quickStatusOpen ? "收合" : "+ 限時狀態"}</span>
                  </button>
                )}
              </div>

              {role === "GM" && quickStatusOpen && (
                <div className="p-2.5 rounded-2xl bg-mirage-100/90 dark:bg-[#222639] border border-[#bb99ff]/35 flex flex-col gap-2 text-[11px]">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      placeholder="狀態名稱（如：神祐、鼓舞）"
                      value={qsName}
                      onChange={e => setQsName(e.target.value)}
                      className="flex-1 min-w-0 h-8 px-3 rounded-full bg-white dark:bg-[#191d2e] border border-mirage-200 dark:border-white/10 text-xs font-bold outline-none focus:border-[#bb99ff]"
                    />
                    {qsUnit !== "permanent" && (
                      <input
                        type="number"
                        min={1}
                        value={qsDuration}
                        onChange={e => setQsDuration(Math.max(1, Number(e.target.value) || 1))}
                        className="w-12 h-8 text-center rounded-full bg-white dark:bg-[#191d2e] border border-mirage-200 dark:border-white/10 text-xs font-mono font-bold outline-none focus:border-[#bb99ff]"
                      />
                    )}
                    <Select value={qsUnit} onValueChange={v => setQsUnit(v as any)}>
                      <SelectTrigger className="w-[62px] h-8 rounded-full bg-white dark:bg-[#191d2e] border-mirage-200 dark:border-white/10 text-[11px] font-bold px-2.5">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent position="popper" sideOffset={4} className="z-[9999] rounded-2xl">
                        <SelectItem value="round" className="rounded-xl text-xs font-bold">輪</SelectItem>
                        <SelectItem value="minute" className="rounded-xl text-xs font-bold">分</SelectItem>
                        <SelectItem value="hour" className="rounded-xl text-xs font-bold">時</SelectItem>
                        <SelectItem value="permanent" className="rounded-xl text-xs font-bold">常駐</SelectItem>
                      </SelectContent>
                    </Select>
                    <Select value={qsTone} onValueChange={v => setQsTone(v as any)}>
                      <SelectTrigger className="w-[66px] h-8 rounded-full bg-white dark:bg-[#191d2e] border-mirage-200 dark:border-white/10 text-[11px] font-bold px-2.5">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent position="popper" sideOffset={4} className="z-[9999] rounded-2xl">
                        <SelectItem value="buff" className="rounded-xl text-xs font-bold">增益</SelectItem>
                        <SelectItem value="debuff" className="rounded-xl text-xs font-bold">減益</SelectItem>
                        <SelectItem value="control" className="rounded-xl text-xs font-bold">控制</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Multi-effect rules matching Action passive modifier design */}
                  {qsRules.length > 0 && (
                    <div className="flex flex-col gap-1.5">
                      {qsRules.map((rule) => {
                        const isStatOnly = rule.kind === "ac" || rule.kind === "speed" || rule.kind === "temp_hp";
                        const isDamageOnly = rule.kind === "damage" || rule.kind === "melee_damage" || rule.kind === "ranged_damage";
                        const needsSkillSub = rule.kind === "specific_skill";
                        const needsAbilitySub = rule.kind === "specific_save" || rule.kind === "specific_check";
                        const nextMode: "none" | "advantage" | "disadvantage" =
                          rule.rollMode === "none" ? "advantage" : rule.rollMode === "advantage" ? "disadvantage" : "none";

                        return (
                          <div
                            key={rule.id}
                            className="p-2 rounded-2xl bg-white/70 dark:bg-[#191d2e] border border-mirage-200 dark:border-white/10 flex flex-col gap-1.5"
                          >
                            <div className="flex items-center gap-1.5">
                              <div className="flex-1 min-w-0">
                                <Select
                                  value={rule.kind}
                                  onValueChange={(val) => {
                                    setQsRules(prev =>
                                      prev.map(r =>
                                        r.id === rule.id
                                          ? {
                                              ...r,
                                              kind: val,
                                              subKey:
                                                val === "specific_skill"
                                                  ? "perception"
                                                  : val === "specific_save" || val === "specific_check"
                                                  ? "dex"
                                                  : undefined,
                                            }
                                          : r
                                      )
                                    );
                                  }}
                                >
                                  <SelectTrigger className="h-7 w-full rounded-full bg-mirage-100/80 dark:bg-[#222639] border-none text-[11px] font-bold px-2.5">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent position="popper" sideOffset={4} className="z-[9999] rounded-2xl max-h-60">
                                    <SelectItem value="all_d20" className="rounded-xl text-xs font-bold">全部檢定 (d20)</SelectItem>
                                    <SelectItem value="all_attacks" className="rounded-xl text-xs font-bold">全部攻擊命中</SelectItem>
                                    <SelectItem value="melee_attack" className="rounded-xl text-xs font-bold">近戰攻擊命中</SelectItem>
                                    <SelectItem value="ranged_attack" className="rounded-xl text-xs font-bold">遠程攻擊命中</SelectItem>
                                    <SelectItem value="spell_attack" className="rounded-xl text-xs font-bold">法術攻擊命中</SelectItem>
                                    <SelectItem value="damage" className="rounded-xl text-xs font-bold">全部傷害</SelectItem>
                                    <SelectItem value="melee_damage" className="rounded-xl text-xs font-bold">近戰傷害</SelectItem>
                                    <SelectItem value="ranged_damage" className="rounded-xl text-xs font-bold">遠程傷害</SelectItem>
                                    <SelectItem value="all_saves" className="rounded-xl text-xs font-bold">全部豁免</SelectItem>
                                    <SelectItem value="specific_save" className="rounded-xl text-xs font-bold">指定屬性豁免</SelectItem>
                                    <SelectItem value="specific_check" className="rounded-xl text-xs font-bold">指定屬性檢定</SelectItem>
                                    <SelectItem value="all_skills" className="rounded-xl text-xs font-bold">全部技能檢定</SelectItem>
                                    <SelectItem value="specific_skill" className="rounded-xl text-xs font-bold">指定技能檢定</SelectItem>
                                    <SelectItem value="initiative" className="rounded-xl text-xs font-bold">先攻檢定</SelectItem>
                                    <SelectItem value="ac" className="rounded-xl text-xs font-bold">AC 調整</SelectItem>
                                    <SelectItem value="speed" className="rounded-xl text-xs font-bold">速度調整 (呎)</SelectItem>
                                    <SelectItem value="temp_hp" className="rounded-xl text-xs font-bold">臨時生命 (HP)</SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>

                              <input
                                type="number"
                                placeholder={rule.kind === "speed" ? "呎" : "值"}
                                value={rule.flatBonus || ""}
                                onChange={(e) =>
                                  setQsRules(prev =>
                                    prev.map(r => (r.id === rule.id ? { ...r, flatBonus: Number(e.target.value) || 0 } : r))
                                  )
                                }
                                className="w-12 h-7 text-center rounded-full bg-mirage-100/80 dark:bg-[#222639] text-xs font-mono font-bold outline-none focus:ring-1 focus:ring-[#bb99ff]"
                              />

                              {!isStatOnly && (
                                <input
                                  type="text"
                                  placeholder="1d4"
                                  value={rule.bonusDice}
                                  onChange={(e) =>
                                    setQsRules(prev =>
                                      prev.map(r => (r.id === rule.id ? { ...r, bonusDice: e.target.value } : r))
                                    )
                                  }
                                  className="w-14 h-7 text-center rounded-full bg-mirage-100/80 dark:bg-[#222639] text-[11px] font-mono font-bold outline-none focus:ring-1 focus:ring-[#bb99ff]"
                                />
                              )}

                              {!isStatOnly && !isDamageOnly && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    playClickSound();
                                    setQsRules(prev =>
                                      prev.map(r => (r.id === rule.id ? { ...r, rollMode: nextMode } : r))
                                    );
                                  }}
                                  title="切換優劣勢"
                                  className={cn(
                                    "w-7 h-7 rounded-full text-[11px] font-black shrink-0 transition-colors outline-none",
                                    rule.rollMode === "advantage"
                                      ? "bg-emerald-500/25 text-emerald-300 border border-emerald-400/45"
                                      : rule.rollMode === "disadvantage"
                                      ? "bg-rose-500/25 text-rose-300 border border-rose-400/45"
                                      : "bg-mirage-100/80 dark:bg-[#222639] text-mirage-500 dark:text-gray-300"
                                  )}
                                >
                                  {rule.rollMode === "advantage" ? "優" : rule.rollMode === "disadvantage" ? "劣" : "無"}
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  playClickSound();
                                  setQsRules(prev => prev.filter(r => r.id !== rule.id));
                                }}
                                aria-label="移除效果"
                                className="p-1 text-mirage-400 hover:text-rose-400 outline-none shrink-0"
                              >
                                <TrashIcon className="size-3.5" />
                              </button>
                            </div>

                            {needsSkillSub && (
                              <Select
                                value={rule.subKey || "perception"}
                                onValueChange={(sk) =>
                                  setQsRules(prev => prev.map(r => (r.id === rule.id ? { ...r, subKey: sk } : r)))
                                }
                              >
                                <SelectTrigger className="h-7 w-full rounded-full bg-mirage-100/80 dark:bg-[#222639] border-none text-[11px] font-bold px-3">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent position="popper" sideOffset={4} className="z-[9999] rounded-2xl max-h-56">
                                  {Object.entries(SKILLS_INFO).map(([skKey, info]) => (
                                    <SelectItem key={skKey} value={skKey} className="rounded-xl text-xs font-bold">
                                      {info.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            )}

                            {needsAbilitySub && (
                              <Select
                                value={rule.subKey || "dex"}
                                onValueChange={(ab) =>
                                  setQsRules(prev => prev.map(r => (r.id === rule.id ? { ...r, subKey: ab } : r)))
                                }
                              >
                                <SelectTrigger className="h-7 w-full rounded-full bg-mirage-100/80 dark:bg-[#222639] border-none text-[11px] font-bold px-3">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent position="popper" sideOffset={4} className="z-[9999] rounded-2xl">
                                  {Object.entries(ABILITY_NAMES).map(([abKey, abName]) => (
                                    <SelectItem key={abKey} value={abKey} className="rounded-xl text-xs font-bold">
                                      {abName}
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

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        setQsRules(prev => [
                          ...prev,
                          {
                            id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
                            kind: "specific_skill",
                            subKey: "perception",
                            flatBonus: 1,
                            bonusDice: "",
                            rollMode: "none",
                          },
                        ]);
                      }}
                      className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full border border-dashed border-[#bb99ff]/45 text-[11px] font-bold text-[#bb99ff] hover:bg-[#bb99ff]/15 transition-colors outline-none"
                    >
                      <PlusIcon className="size-3" />
                      <span>新增加成效果</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleQuickAddStatus}
                      disabled={!qsName.trim()}
                      className="h-7 px-3.5 rounded-full bg-[#bb99ff] text-slate-950 font-black text-[11px] disabled:opacity-40 outline-none"
                    >
                      套用
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Main Content */}
        {isReadOnly ? (
          <div className="w-full flex flex-col mt-3 px-3 gap-2.5">
            {hasRichProfile && (
              <button
                type="button"
                onClick={openPortraitLightbox}
                className="group w-full text-left p-3 rounded-2xl bg-white dark:bg-mirage-900/70 border border-[#bb99ff]/35 hover:border-[#bb99ff] shadow-sm transition-all flex items-center gap-3 outline-none"
              >
                <div className="w-9 h-9 rounded-xl bg-[#bb99ff]/15 text-[#bb99ff] flex items-center justify-center shrink-0 group-hover:bg-[#bb99ff] group-hover:text-slate-950 transition-colors">
                  {trimmedLore ? (
                    <JournalBookIcon className="size-4" />
                  ) : (
                    <ImageIcon className="size-4" />
                  )}
                </div>
                <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-[#bb99ff]">
                      {trimmedLore ? "背景" : "美術圖"}
                    </span>
                    <span className="text-[10px] font-bold text-mirage-400 group-hover:text-[#bb99ff] transition-colors shrink-0">
                      點擊展開
                    </span>
                  </div>
                  {trimmedLore ? (
                    <p className="text-xs text-mirage-600 dark:text-mirage-300 line-clamp-2 leading-relaxed break-words">
                      {trimmedLore}
                    </p>
                  ) : (
                    <p className="text-xs text-mirage-500 dark:text-mirage-400">
                      共收錄 {portraitGallery.length} 張立繪，點擊頭像或此處細覽
                    </p>
                  )}
                </div>
              </button>
            )}

            {revealedReadonlyPills.length > 0 && (
              <div
                style={{
                  gridTemplateColumns: `repeat(${revealedReadonlyPills.length}, minmax(0, 1fr))`,
                }}
                className="grid gap-1.5 px-2 py-1.5 rounded-full bg-white dark:bg-mirage-900/60 border border-mirage-200/70 dark:border-mirage-800/60 shadow-sm"
              >
                {revealedReadonlyPills}
              </div>
            )}

            <div className="flex items-center justify-between w-full pt-0.5">
              <div className="text-xs font-black text-mirage-500 dark:text-mirage-400 pl-1.5">
                已知動作與特性
              </div>
              <div className="flex items-center gap-0.5 bg-white dark:bg-mirage-900 rounded-full p-0.5 h-8 shrink-0 border border-mirage-200 dark:border-mirage-800 shadow-sm">
                <button
                  onClick={() => {
                    playClickSound();
                    setViewMode("list");
                  }}
                  className={cn(
                    "p-1.5 rounded-full transition-all outline-none",
                    viewMode === "list"
                      ? "bg-[#bb99ff] text-mirage-900 shadow-sm"
                      : "text-mirage-400 hover:text-mirage-600"
                  )}
                  title="條列檢視"
                >
                  <ListBulletIcon className="size-3.5" />
                </button>
                <button
                  onClick={() => {
                    playClickSound();
                    setViewMode("grid");
                  }}
                  className={cn(
                    "p-1.5 rounded-full transition-all outline-none",
                    viewMode === "grid"
                      ? "bg-[#bb99ff] text-mirage-900 shadow-sm"
                      : "text-mirage-400 hover:text-mirage-600"
                  )}
                  title="網格檢視"
                >
                  <GridIcon className="size-3.5" />
                </button>
              </div>
            </div>
            <ActionsTab />
          </div>
        ) : (
          <Tabs value={sheetTab} onValueChange={setSheetTab} className="w-full flex flex-col mt-3 px-3">
            <div className="flex items-center justify-between w-full mb-3">
              <TabsList className="flex-grow grid grid-cols-5 rounded-full bg-white dark:bg-mirage-900 p-1 h-10 shadow-sm border border-mirage-200 dark:border-mirage-800">
                <TabsTrigger
                  value="stats"
                  className="text-[11px] sm:text-xs font-bold h-full rounded-full data-[state=active]:bg-[#bb99ff] data-[state=active]:text-mirage-900 shadow-none transition-colors px-1"
                  onClick={playClickSound}
                >
                  屬性
                </TabsTrigger>
                <TabsTrigger
                  value="actions"
                  className="text-[11px] sm:text-xs font-bold h-full rounded-full data-[state=active]:bg-[#bb99ff] data-[state=active]:text-mirage-900 shadow-none transition-colors px-1"
                  onClick={playClickSound}
                >
                  動作
                </TabsTrigger>
                <TabsTrigger
                  value="spells"
                  className="relative text-[11px] sm:text-xs font-bold h-full rounded-full data-[state=active]:bg-[#bb99ff] data-[state=active]:text-mirage-900 shadow-none transition-colors px-1"
                  onClick={playClickSound}
                >
                  法術
                  {isSpellOverLimit && (
                    <span
                      title="記憶法術超出上限"
                      className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-mirage-900 animate-pulse"
                    />
                  )}
                </TabsTrigger>
                <TabsTrigger
                  value="inventory"
                  className="text-[11px] sm:text-xs font-bold h-full rounded-full data-[state=active]:bg-[#bb99ff] data-[state=active]:text-mirage-900 shadow-none transition-colors px-1"
                  onClick={playClickSound}
                >
                  背包
                </TabsTrigger>
                <TabsTrigger
                  value="info"
                  className="text-[11px] sm:text-xs font-bold h-full rounded-full data-[state=active]:bg-[#bb99ff] data-[state=active]:text-mirage-900 shadow-none transition-colors px-1"
                  onClick={playClickSound}
                >
                  紀錄
                </TabsTrigger>
              </TabsList>
              <div className="ml-2 flex items-center gap-0.5 bg-white dark:bg-mirage-900 rounded-full p-1 h-10 shrink-0 border border-mirage-200 dark:border-mirage-800 shadow-sm">
                <button
                  onClick={() => {
                    playClickSound();
                    setViewMode("list");
                  }}
                  className={cn(
                    "p-1.5 rounded-full transition-colors outline-none",
                    viewMode === "list"
                      ? "bg-[#bb99ff] text-mirage-900 shadow-sm"
                      : "text-mirage-400 hover:text-mirage-600"
                  )}
                  title="條列檢視"
                >
                  <ListBulletIcon className="size-4" />
                </button>
                <button
                  onClick={() => {
                    playClickSound();
                    setViewMode("grid");
                  }}
                  className={cn(
                    "p-1.5 rounded-full transition-colors outline-none",
                    viewMode === "grid"
                      ? "bg-[#bb99ff] text-mirage-900 shadow-sm"
                      : "text-mirage-400 hover:text-mirage-600"
                  )}
                  title="網格檢視"
                >
                  <GridIcon className="size-4" />
                </button>
              </div>
            </div>

            <TabsContent value="stats" className="m-0">
              <StatsTab />
            </TabsContent>
            <TabsContent value="actions" className="m-0">
              <ActionsTab />
            </TabsContent>
            <TabsContent value="spells" className="m-0">
              <Suspense fallback={<div className="py-8 text-center text-xs font-bold text-mirage-400">載入法術...</div>}>
                <SpellsTab />
              </Suspense>
            </TabsContent>
            <TabsContent value="inventory" className="m-0">
              <Suspense fallback={<div className="py-8 text-center text-xs font-bold text-mirage-400">載入背包...</div>}>
                <InventoryTab />
              </Suspense>
            </TabsContent>
            <TabsContent value="info" className="m-0">
              <Suspense fallback={<div className="py-8 text-center text-xs font-bold text-mirage-400">載入紀錄...</div>}>
                <InfoTab />
              </Suspense>
            </TabsContent>
          </Tabs>
        )}

        {/* Full-artwork lightbox */}
        <LightboxOverlay
          open={isPreviewOpen}
          src={imageUrl || null}
          images={displayGallery}
          title={name}
          description={isEditingPortrait ? undefined : portraitLore}
          onClose={() => {
            playClickSound();
            setIsEditingPortrait(false);
            setIsPreviewOpen(false);
          }}
          headerActions={
            role === "GM" ? (
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setIsEditingPortrait((p) => !p);
                }}
                className={cn(
                  "px-2.5 py-1 rounded-full text-xs font-black transition-colors outline-none flex items-center gap-1 mr-1",
                  isEditingPortrait
                    ? "bg-[#bb99ff] text-slate-950"
                    : "bg-white/10 hover:bg-white/20 text-gray-200"
                )}
              >
                <ImageIcon className="size-3.5" />
                <span>{isEditingPortrait ? "返回預覽" : "編輯"}</span>
              </button>
            ) : undefined
          }
          customBody={
            role === "GM" && isEditingPortrait ? (
              <div className="flex-1 min-h-0 flex flex-col bg-[#1a1e2e] text-white p-4 gap-3.5 overflow-hidden">
                <div className="shrink-0 flex flex-col gap-2.5 p-3.5 rounded-2xl bg-[#23283d] border border-white/10">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex flex-col">
                      <span className="text-xs font-black text-[#bb99ff]">
                        角色展示圖片清單
                      </span>
                      <span className="text-[11px] text-gray-400">
                        留空時預設顯示原版棋子頭像，可多選切換
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={handlePickGalleryImages}
                        className="h-8 px-3.5 rounded-full bg-[#bb99ff] text-slate-950 text-xs font-black flex items-center gap-1 hover:opacity-90 outline-none"
                      >
                        <PlusIcon className="size-3.5" />
                        <span>從圖庫選圖</span>
                      </button>
                      {imageUrl && !galleryDraft.includes(imageUrl) && (
                        <button
                          type="button"
                          onClick={() => {
                            playClickSound();
                            setGalleryDraft((prev) => [...prev, imageUrl]);
                          }}
                          className="h-8 px-3 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold text-gray-200 outline-none"
                        >
                          加入原頭像
                        </button>
                      )}
                    </div>
                  </div>

                  {galleryDraft.length > 0 && (
                    <div className="flex items-center gap-2.5 overflow-x-auto pb-1 editor-scrollbar">
                      {galleryDraft.map((url, idx) => (
                        <div
                          key={`${url}-${idx}`}
                          className="relative w-20 h-20 rounded-xl overflow-hidden border border-white/20 shrink-0 bg-black/40 group"
                        >
                          <img
                            src={url}
                            alt=""
                            className="w-full h-full object-cover"
                            draggable={false}
                          />
                          <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/75 px-1 py-0.5">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoveGalleryImage(idx, -1)}
                              title="往前移"
                              className="p-0.5 text-gray-200 hover:text-[#bb99ff] disabled:opacity-25 outline-none"
                            >
                              <ChevronLeftIcon className="size-3.5" />
                            </button>
                            <span className="text-[10px] font-mono font-bold text-gray-300">
                              {idx + 1}
                            </span>
                            <button
                              type="button"
                              disabled={idx === galleryDraft.length - 1}
                              onClick={() => handleMoveGalleryImage(idx, 1)}
                              title="往後移"
                              className="p-0.5 text-gray-200 hover:text-[#bb99ff] disabled:opacity-25 outline-none"
                            >
                              <ChevronRightIcon className="size-3.5" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              setGalleryDraft((prev) => prev.filter((_, i) => i !== idx));
                            }}
                            title="移除圖片"
                            className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/80 hover:bg-rose-500 text-white flex items-center justify-center outline-none"
                          >
                            <TrashIcon className="size-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex-1 min-h-0 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-black text-gray-200">
                      角色外觀與背景故事
                    </span>
                    <span className="text-[11px] font-mono text-gray-400">
                      {loreDraft.length} 字
                    </span>
                  </div>
                  <textarea
                    value={loreDraft}
                    onChange={(e) => setLoreDraft(e.target.value)}
                    placeholder="輸入角色的外觀描寫、背景故事或傳聞..."
                    className="flex-1 min-h-0 w-full rounded-2xl bg-[#23283d] border border-white/15 p-3.5 text-sm text-gray-100 outline-none resize-none focus:border-[#bb99ff] leading-relaxed editor-scrollbar select-text"
                  />
                </div>

                <div className="shrink-0 flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                  {syncGroupId ? (
                    <label className="flex items-center gap-2 text-xs font-bold text-violet-300 cursor-pointer">
                      <Checkbox
                        checked={syncPortraitToGroup}
                        onCheckedChange={(chk) => setSyncPortraitToGroup(Boolean(chk))}
                      />
                      <span>同步至同型群組</span>
                    </label>
                  ) : (
                    <div />
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        setIsEditingPortrait(false);
                      }}
                      className="h-9 px-4 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold text-gray-300 outline-none"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      onClick={handleSavePortraitConfig}
                      className="h-9 px-6 rounded-full bg-[#bb99ff] hover:opacity-90 text-slate-950 text-xs font-black flex items-center gap-1 outline-none"
                    >
                      <CheckIcon className="size-3.5" />
                      <span>儲存設定</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : undefined
          }
        />

        {/* Guided Level-Up Modal */}
        {levelUpOpen && (
          <div
            onClick={() => {
              playClickSound();
              setLevelUpOpen(false);
            }}
            className="fixed inset-0 z-[190] flex items-center justify-center bg-mirage-950/75 p-4 animate-in fade-in duration-150"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[350px] rounded-3xl bg-white dark:bg-mirage-950 border border-amber-400/50 p-4 shadow-2xl flex flex-col gap-3 animate-in zoom-in-95 duration-150"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <DoubleArrowUpIcon className="size-4 text-amber-400" />
                  <h3 className="text-sm font-black">
                    角色升級：Lv {currentLevel} → Lv {currentLevel + 1}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setLevelUpOpen(false);
                  }}
                  className="text-mirage-400 hover:text-white outline-none"
                >
                  <Cross2Icon className="size-4" />
                </button>
              </div>

              <div className="flex flex-col gap-2.5 p-3 rounded-2xl bg-mirage-50 dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-mirage-500">職業生命骰</span>
                  <div className="flex items-center gap-1">
                    {["d6", "d8", "d10", "d12"].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          playClickSound();
                          setLevelUpDie(d);
                        }}
                        className={cn(
                          "px-2.5 py-0.5 rounded-full text-[11px] font-black border transition-colors outline-none",
                          levelUpDie === d
                            ? "bg-[#bb99ff] text-slate-950 border-[#bb99ff]"
                            : "bg-white dark:bg-mirage-950 text-mirage-500 border-mirage-200 dark:border-mirage-800"
                        )}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      rollDice(`1${levelUpDie}`, conMod, "升級生命值", tokenId, null, name);
                    }}
                    className="h-9 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-600 dark:text-emerald-300 border border-emerald-400/35 text-xs font-black flex items-center justify-center gap-1 transition-colors outline-none"
                  >
                    <DiceD20Icon className="size-3.5" />
                    <span>擲 1{levelUpDie}{formatModifier(conMod)}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setLevelUpHpGainInput(String(fixedLevelUpGain));
                    }}
                    className="h-9 rounded-full bg-sky-500/20 hover:bg-sky-500/30 text-sky-600 dark:text-sky-300 border border-sky-400/35 text-xs font-black flex items-center justify-center transition-colors outline-none"
                  >
                    套用均值 +{fixedLevelUpGain}
                  </button>
                </div>

                <div className="flex items-center justify-between bg-white dark:bg-mirage-950 rounded-full px-3.5 h-9 border border-mirage-200 dark:border-mirage-800 focus-within:border-[#bb99ff] transition-colors">
                  <span className="text-xs font-bold text-mirage-500 shrink-0">生命上限增加</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="輸入點數"
                    value={levelUpHpGainInput}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (/^\d*$/.test(raw)) {
                        setLevelUpHpGainInput(raw);
                      }
                    }}
                    className="w-20 text-right font-mono text-sm font-black text-emerald-500 placeholder:text-mirage-400 placeholder:font-sans placeholder:text-xs bg-transparent outline-none"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs font-bold text-mirage-600 dark:text-mirage-300 cursor-pointer pt-0.5">
                  <Checkbox
                    checked={levelUpHealCurrent}
                    onCheckedChange={(chk) => setLevelUpHealCurrent(Boolean(chk))}
                  />
                  <span>同步增加目前生命值</span>
                </label>
              </div>

              <div className="flex flex-wrap gap-1.5 text-[11px] font-black">
                <span className="px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-400">
                  生命骰上限 +1
                </span>
                {nextProfBonus > profBonus && (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-400">
                    熟練加值 +{profBonus} → +{nextProfBonus}
                  </span>
                )}
                {isAsiLevel && (
                  <span className="px-2.5 py-0.5 rounded-full bg-violet-500/20 text-violet-300">
                    本級可選屬性值提升或專長
                  </span>
                )}
                {token.spellcastingAbility !== "none" && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#bb99ff]/20 text-[#bb99ff]">
                    升級後記得調整法術位與準備數量
                  </span>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setLevelUpOpen(false);
                  }}
                  className="h-9 px-4 rounded-full text-xs font-bold text-mirage-400 hover:text-mirage-900 dark:hover:text-white hover:bg-mirage-100 dark:hover:bg-mirage-800 transition-colors outline-none"
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={!isLevelUpHpValid}
                  onClick={confirmLevelUp}
                  style={
                    isLevelUpHpValid
                      ? { backgroundColor: "#fbbf24", color: "#0f172a" }
                      : undefined
                  }
                  className="h-9 px-5 rounded-full font-black text-xs shadow-sm transition-opacity hover:opacity-90 disabled:opacity-35 disabled:bg-mirage-300 dark:disabled:bg-mirage-800 disabled:text-mirage-500 outline-none"
                >
                  確認升至 Lv {currentLevel + 1}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Concentration Constitution Save Modal */}
        {concModalOpen && concentratingSpell && (
          <div
            onClick={() => {
              playClickSound();
              setConcModalOpen(false);
            }}
            className="fixed inset-0 z-[180] flex items-center justify-center bg-mirage-950/75 p-4 animate-in fade-in duration-150"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[320px] rounded-3xl bg-white dark:bg-mirage-950 border border-emerald-400/40 p-4 shadow-2xl flex flex-col gap-3 animate-in zoom-in-95 duration-150"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 min-w-0">
                  <ConcentrationIcon className="size-4 text-emerald-400 shrink-0" />
                  <h3 className="text-sm font-black truncate">{concentratingSpell.name}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setConcModalOpen(false);
                  }}
                  className="text-mirage-400 hover:text-white outline-none"
                >
                  <Cross2Icon className="size-4" />
                </button>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex-1 flex items-center bg-mirage-50 dark:bg-mirage-900 rounded-full border border-mirage-200 dark:border-mirage-800 px-3 h-9 gap-1.5">
                  <span className="text-[11px] font-black text-rose-400 shrink-0">受傷</span>
                  <input
                    type="number"
                    min={0}
                    value={concDamageInput}
                    onChange={(e) => setConcDamageInput(e.target.value)}
                    placeholder="輸入傷害"
                    className="flex-1 min-w-0 bg-transparent text-center text-xs font-black outline-none"
                  />
                </div>
                <div className="h-9 px-3.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center text-xs font-black text-emerald-300 font-mono shrink-0">
                  DC {computedConcDc}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    rollDice("1d20", concConSave, `維持專注 DC ${computedConcDc}`, tokenId, null, name);
                  }}
                  className="w-full h-10 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs transition-all outline-none shadow-sm"
                >
                  擲體質豁免 {formatModifier(concConSave)}
                  {conditionImpacts.hasBless ? "（祝福 +1d4）" : ""}
                </button>
                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={endConcentrationFromHeader}
                    className="w-full h-8 rounded-full bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 border border-rose-400/35 font-black text-xs transition-all outline-none"
                  >
                    豁免失敗・結束專注
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </TokenProvider>
  );
}