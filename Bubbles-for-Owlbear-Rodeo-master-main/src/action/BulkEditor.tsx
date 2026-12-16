// File: src/action/BulkEditor.tsx
import { useEffect, useState, useRef } from "react";
import OBR from "@owlbear-rodeo/sdk";
import Token from "@/metadataHelpers/TokenType";
import { parseItems } from "@/metadataHelpers/itemMetadataHelpers";
import { getName, NAME_METADATA_ID } from "@/metadataHelpers/nameHelpers";
import { getPluginId, PLUGIN_METADATA_ID } from "@/getPluginId";
import {
  HEALTH_METADATA_ID,
  MAX_HEALTH_METADATA_ID,
  ARMOR_CLASS_METADATA_ID,
  TEMP_HEALTH_METADATA_ID,
} from "@/metadataHelpers/itemMetadataIds";
import {
  CampaignSettings,
  DEFAULT_CAMPAIGN_SETTINGS,
  parseCampaignSettings,
  parseSettings,
  Settings,
  updateSettingMetadata,
} from "@/metadataHelpers/settingMetadataHelpers";
import {
  ALLOW_PLAYER_EMBERS_METADATA_ID,
  AUTO_CONC_PROMPT_METADATA_ID,
  AUTO_SPELLBOOK_REST_METADATA_ID,
  BAR_AT_TOP_METADATA_ID,
  IGNORE_ENCUMBRANCE_METADATA_ID,
  LEVELING_MODE_METADATA_ID,
  NAME_TAGS_METADATA_ID,
  OFFSET_METADATA_ID,
  PARTY_LEVEL_METADATA_ID,
  REQUIRE_PLAYER_CLAIM_METADATA_ID,
  SHOW_BARS_METADATA_ID,
} from "@/metadataHelpers/settingMetadataIds";
import { getPluginMetadata } from "@/metadataHelpers/metadataHelpers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  PersonIcon,
  EyeOpenIcon,
  EyeClosedIcon,
  Pencil1Icon,
  EnterIcon,
  PlusIcon,
  TrashIcon,
  MixerHorizontalIcon,
  CheckIcon,
  ListBulletIcon,
  GridIcon,
  MixerVerticalIcon,
  LayersIcon,
  TextIcon,
  GearIcon,
  Link2Icon,
  Cross2Icon,
  DownloadIcon,
  UploadIcon,
} from "@radix-ui/react-icons";
import { cn } from "@/lib/utils";
import {
  BookOpenIcon,
  openGlossaryModal,
  extractLinkedStatuses,
  analyzeConditionImpacts,
  computeEffectiveStats,
  resolveRollAdvantage,
} from "@/characterSheet/SheetComponents";
import { downloadCharacterSheetJson, sanitizeExportFileName } from "@/characterSheet/sheetExport";
import {
  collectCharacterSheetRoomBackup,
  restoreCharacterSheetRoomBackup,
} from "@/metadataHelpers/roomBackupHelper";
function playClickSound() {
  try {
    const audio = new Audio("/click.mp3");
    audio.volume = 0.15;
    audio.play().catch(() => {});
  } catch (e) {}
}

const isCharacterToken = (i: any) => {
  if (i.layer !== "CHARACTER" && i.layer !== "MOUNT") return false;
  if (Object.keys(i.metadata || {}).some((k) => k.startsWith("eu.armindo.embers"))) return false;
  const url = i.image?.url || "";
  if (url.toLowerCase().includes(".webm") || url.toLowerCase().includes(".mp4")) return false;
  return true;
};

const generateItemsHash = (items: any[]) => {
  return items
    .map((i) => {
      const m = (i.metadata[PLUGIN_METADATA_ID] as any) || {};
      const n = (i.metadata[getPluginId(NAME_METADATA_ID)] as string) || "";
      return `${i.id}|${i.visible}|${i.text?.plainText || i.name}|${n}|${m.sheetCategory || ""}|${m.sheetPermission || ""}|${m.syncGroupId || ""}|${m[HEALTH_METADATA_ID] || 0}|${m[MAX_HEALTH_METADATA_ID] || 0}|${m[TEMP_HEALTH_METADATA_ID] || 0}|${m[ARMOR_CLASS_METADATA_ID] || 0}`;
    })
    .join("||");
};

const CATEGORIES_META_ID = getPluginId("global_categories");
const DEFAULT_CATEGORIES = [
  { id: "player", label: "冒險小隊", color: "text-sky-400", bg: "bg-sky-400" },
  { id: "monster", label: "充滿敵意的存在...", color: "text-red-400", bg: "bg-red-500" },
  { id: "npc", label: "未知立場的他人...", color: "text-amber-400", bg: "bg-amber-400" },
];

const COLOR_OPTIONS = [
  { color: "text-slate-500", bg: "bg-slate-500" },
  { color: "text-red-500", bg: "bg-red-500" },
  { color: "text-orange-500", bg: "bg-orange-500" },
  { color: "text-amber-500", bg: "bg-amber-500" },
  { color: "text-emerald-500", bg: "bg-emerald-500" },
  { color: "text-cyan-500", bg: "bg-cyan-500" },
  { color: "text-blue-500", bg: "bg-blue-500" },
  { color: "text-indigo-500", bg: "bg-indigo-500" },
  { color: "text-purple-500", bg: "bg-purple-500" },
  { color: "text-pink-500", bg: "bg-pink-500" },
];

const SYNC_GROUP_BADGE_STYLES = [
  "bg-sky-500/15 text-sky-400 border-sky-400/40",
  "bg-amber-500/15 text-amber-400 border-amber-400/40",
  "bg-emerald-500/15 text-emerald-400 border-emerald-400/40",
  "bg-rose-500/15 text-rose-400 border-rose-400/40",
  "bg-violet-500/15 text-violet-400 border-violet-400/40",
  "bg-cyan-500/15 text-cyan-400 border-cyan-400/40",
];

function getSyncGroupBadgeStyle(groupId: string): string {
  let hash = 0;
  for (let i = 0; i < groupId.length; i++) {
    hash = (hash * 31 + groupId.charCodeAt(i)) >>> 0;
  }
  return SYNC_GROUP_BADGE_STYLES[hash % SYNC_GROUP_BADGE_STYLES.length];
}

// Strip existing trailing letter or number suffixes before re-numbering
function stripNameSuffix(rawName: string): string {
  return rawName.trim().replace(/\s+(?:[A-Z]|#?\d+)$/, "").trim() || rawName.trim();
}

function getLetterSuffix(index: number): string {
  let n = index;
  let result = "";
  while (n >= 0) {
    result = String.fromCharCode(65 + (n % 26)) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

function DebouncedWheelInput({
  value,
  onChange,
  className,
}: {
  value: number;
  onChange: (val: number) => void;
  className?: string;
}) {
  const [localVal, setLocalVal] = useState(value.toString());
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingValRef = useRef<number | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    if (pendingValRef.current === null) {
      setLocalVal(value.toString());
    }
  }, [value]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const flush = (fallbackVal?: number) => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const target = fallbackVal !== undefined ? fallbackVal : pendingValRef.current;
    pendingValRef.current = null;
    if (target !== null && target !== undefined && target !== value) {
      onChangeRef.current(target);
    }
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      value={localVal}
      onChange={(e) => {
        const val = e.target.value;
        if (/^-?\d*$/.test(val)) {
          setLocalVal(val);
          if (val !== "" && val !== "-") {
            const parsed = parseInt(val, 10);
            pendingValRef.current = parsed;
            if (timerRef.current) clearTimeout(timerRef.current);
            timerRef.current = setTimeout(() => flush(), 250);
          }
        }
      }}
      onBlur={() => {
        if (localVal === "" || localVal === "-") {
          setLocalVal("0");
          flush(0);
        } else {
          flush(parseInt(localVal, 10));
        }
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          (e.target as HTMLInputElement).blur();
        }
      }}
      onWheel={(e) => (e.target as HTMLInputElement).blur()}
      className={cn(
        "min-w-0 outline-none focus:ring-0 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none [-moz-appearance:textfield]",
        className
      )}
    />
  );
}

function SettingsToggleRow({
  label,
  checked,
  onToggle,
}: {
  label: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={() => {
        playClickSound();
        onToggle();
      }}
      className="flex items-center justify-between gap-2 w-full px-3 py-1.5 rounded-xl bg-mirage-50 dark:bg-mirage-950/70 border border-mirage-200/70 dark:border-mirage-800 hover:border-[#bb99ff]/50 transition-colors outline-none"
    >
      <span className="text-xs font-bold text-mirage-700 dark:text-mirage-200 text-left truncate">
        {label}
      </span>
      <span
        className={cn(
          "px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 transition-colors",
          checked
            ? "bg-[#bb99ff] text-slate-950"
            : "bg-mirage-200 dark:bg-mirage-800 text-mirage-500"
        )}
      >
        {checked ? "開啟" : "關閉"}
      </span>
    </button>
  );
}

export default function BulkEditor() {
  const [tokens, setTokens] = useState<Token[]>([]);
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);

  const gmTitles = [
    "最愛跑團了",
    "龍與地下城！",
    "深呼吸...",
    "地下城主的櫃子",
  ];
  const [headerTitle] = useState(() => gmTitles[Math.floor(Math.random() * gmTitles.length)]);

  const [mapSelection, setMapSelection] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<"list" | "grid">(() => {
    const savedMode = localStorage.getItem("bulkEditorViewMode");
    return savedMode === "grid" || savedMode === "list" ? savedMode : "list";
  });
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [isManagingCategories, setIsManagingCategories] = useState(false);
  const [isGlobalSettingsOpen, setIsGlobalSettingsOpen] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [newCatColor, setNewCatColor] = useState(COLOR_OPTIONS[3]);
  const [isBulkEditMode, setIsBulkEditMode] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Room-level campaign and map bubble settings
  const [campaignSettings, setCampaignSettings] = useState<CampaignSettings>(DEFAULT_CAMPAIGN_SETTINGS);
  const [barSettings, setBarSettings] = useState<Settings>({
    verticalOffset: 0,
    barAtTop: false,
    nameTags: false,
    showBars: false,
    segments: 0,
  });

  const [selectedForBulk, setSelectedForBulk] = useState<Set<string>>(new Set());
  const [bulkHp, setBulkHp] = useState("");
  const [bulkMaxHp, setBulkMaxHp] = useState("");
  const [bulkTempHp, setBulkTempHp] = useState("");
  const [bulkAc, setBulkAc] = useState("");
  const [bulkPerm, setBulkPerm] = useState("unchanged");
  const [bulkCategory, setBulkCategory] = useState("unchanged");
  const lastItemsHashRef = useRef<string>("");
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasLongPressed = useRef(false);

  const [includeBackupSettings, setIncludeBackupSettings] = useState(true);
  const [includeBackupCategories, setIncludeBackupCategories] = useState(true);
  const [includeBackupGlossary, setIncludeBackupGlossary] = useState(true);
  const [includeBackupCompendium, setIncludeBackupCompendium] = useState(true);
  const [backupRestoreMode, setBackupRestoreMode] = useState<"merge" | "overwrite">("merge");
  const roomBackupInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 2200);
  };

  // Export room rules, categories, custom glossary, and compendium in one JSON file
  const handleExportRoomBackup = async () => {
    if (
      !includeBackupSettings &&
      !includeBackupCategories &&
      !includeBackupGlossary &&
      !includeBackupCompendium
    ) {
      showToast("請至少勾選一項備份項目");
      return;
    }
    playClickSound();
    try {
      const payload = await collectCharacterSheetRoomBackup({
        includeSettings: includeBackupSettings,
        includeCategories: includeBackupCategories,
        includeGlossary: includeBackupGlossary,
        includeCompendium: includeBackupCompendium,
      });
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const dateStr = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `character_sheet_room_backup_${dateStr}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast("房間全備份已匯出下載");
    } catch {
      showToast("匯出房間備份失敗");
    }
  };

  // Restore room backup or legacy glossary JSON using selected merge or overwrite mode
  const handleImportRoomBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const parsed = JSON.parse(ev.target?.result as string);
        const restored = await restoreCharacterSheetRoomBackup(
          parsed,
          {
            includeSettings: includeBackupSettings,
            includeCategories: includeBackupCategories,
            includeGlossary: includeBackupGlossary,
            includeCompendium: includeBackupCompendium,
          },
          backupRestoreMode
        );
        if (restored.length > 0) {
          showToast(`已還原：${restored.join("、")}`);
        } else {
          showToast("檔案內無符合已勾選項目的資料");
        }
      } catch {
        showToast("匯入失敗，請確認備份 JSON 格式");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };
  useEffect(() => {
    localStorage.setItem("bulkEditorViewMode", viewMode);
  }, [viewMode]);

  useEffect(() => {
    if (isBulkEditMode) {
      setSelectedForBulk(new Set(mapSelection));
    }
  }, [mapSelection, isBulkEditMode]);

  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const syncRoomSettings = (roomMeta: Record<string, any>) => {
      const extMeta = getPluginMetadata(roomMeta);
      setCampaignSettings(parseCampaignSettings(extMeta));
      setBarSettings(parseSettings(extMeta));
    };

    const loadAllData = async () => {
      try {
        const [items, sceneMeta, roomMeta, selected] = await Promise.all([
          OBR.scene.items.getItems(isCharacterToken),
          OBR.scene.getMetadata(),
          OBR.room.getMetadata(),
          OBR.player.getSelection(),
        ]);

        lastItemsHashRef.current = generateItemsHash(items);
        setTokens(parseItems(items));
        syncRoomSettings(roomMeta);

        if (sceneMeta[CATEGORIES_META_ID]) {
          setCategories(sceneMeta[CATEGORIES_META_ID] as any);
        } else {
          setCategories(DEFAULT_CATEGORIES);
        }

        if (selected) setMapSelection(selected);

        const unsubs = [
          OBR.scene.items.onChange((items) => {
            if (timeoutId) clearTimeout(timeoutId);
            timeoutId = setTimeout(() => {
              const filtered = (items as any[]).filter(isCharacterToken);
              const newHash = generateItemsHash(filtered);
              if (newHash !== lastItemsHashRef.current) {
                lastItemsHashRef.current = newHash;
                setTokens(parseItems(filtered));
              }
            }, 50);
          }),
          OBR.scene.onMetadataChange((meta) => {
            if (meta[CATEGORIES_META_ID]) {
              setCategories(meta[CATEGORIES_META_ID] as any);
            } else {
              setCategories(DEFAULT_CATEGORIES);
            }
          }),
          OBR.room.onMetadataChange((meta) => {
            syncRoomSettings(meta);
          }),
          OBR.player.onChange((player) => setMapSelection(player.selection || [])),
        ];

        return () => unsubs.forEach((u) => u());
      } catch (error) {
        console.error("BulkEditor error:", error);
      }
    };

    let cleanupFunction: (() => void) | undefined;
    let unsubReadyFn: (() => void) | undefined;
    let disposed = false;

    OBR.onReady(async () => {
      if (disposed) return;
      const isSceneReady = await OBR.scene.isReady();
      if (disposed) return;
      if (isSceneReady) {
        cleanupFunction = await loadAllData();
      } else {
        unsubReadyFn = OBR.scene.onReadyChange(async (ready) => {
          if (ready && !disposed) {
            cleanupFunction = await loadAllData();
            unsubReadyFn?.();
            unsubReadyFn = undefined;
          }
        });
      }
    });

    return () => {
      disposed = true;
      if (timeoutId) clearTimeout(timeoutId);
      if (unsubReadyFn) unsubReadyFn();
      if (cleanupFunction) cleanupFunction();
    };
  }, []);

  const updateTokenData = async (tokenId: string, key: string, value: any) => {
    await OBR.scene.items.updateItems([tokenId], (items) => {
      for (const item of items) {
        const metadata = (item.metadata[getPluginId("metadata")] as any) || {};
        metadata[key] = value;
        item.metadata[getPluginId("metadata")] = metadata;
      }
    });
  };

  // Preserve canvas-edited text name when switching token permissions
  const applyPermissionPreserveName = (item: any, nextPerm: string) => {
    const metaKey = getPluginId("metadata");
    const nameKey = getPluginId(NAME_METADATA_ID);
    const metadata = (item.metadata[metaKey] as any) || {};
    const actualCurrentPerm = metadata.sheetPermission || "edit";
    metadata.sheetPermission = nextPerm;
    item.metadata[metaKey] = metadata;

    const savedName = ((item.metadata[nameKey] as string) || "").trim();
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
      item.metadata[nameKey] = realName;
      item.name = "";
      if ((item as any).text) (item as any).text.plainText = "";
    } else if (realName) {
      item.metadata[nameKey] = realName;
      item.name = realName;
      if ((item as any).text) (item as any).text.plainText = realName;
    }
  };

  const togglePermission = async (tokenId: string, currentPerm: string) => {
    playClickSound();
    const nextPerm =
      currentPerm === "edit"
        ? "readonly"
        : currentPerm === "readonly"
        ? "name_only"
        : currentPerm === "name_only"
        ? "hidden"
        : "edit";

    await OBR.scene.items.updateItems([tokenId], (items) => {
      for (const item of items) {
        applyPermissionPreserveName(item, nextPerm);
      }
    });
  };

  const handleSaveCategories = async (newCategories: any[]) => {
    setCategories(newCategories);
    await OBR.scene.setMetadata({ [CATEGORIES_META_ID]: newCategories });
  };

  const toggleBulkSelection = (tokenId: string) => {
    playClickSound();
    const newSet = new Set(selectedForBulk);
    if (newSet.has(tokenId)) newSet.delete(tokenId);
    else newSet.add(tokenId);
    setSelectedForBulk(newSet);
  };

  const selectAllTokens = (filteredTokenIds: string[]) => {
    playClickSound();
    if (selectedForBulk.size === filteredTokenIds.length) setSelectedForBulk(new Set());
    else setSelectedForBulk(new Set(filteredTokenIds));
  };

  // Auto-number selected tokens by base name in left-to-right spatial order
  const handleBulkAutoNumber = async (mode: "alpha" | "number" | "clear") => {
    if (selectedForBulk.size === 0) return;
    playClickSound();
    const selectedIds = Array.from(selectedForBulk);
    const nameKey = getPluginId(NAME_METADATA_ID);
    const metaKey = getPluginId("metadata");

    await OBR.scene.items.updateItems(selectedIds, (items) => {
      const grouped = new Map<string, any[]>();

      for (const item of items) {
        const meta = (item.metadata[metaKey] as any) || {};
        const isHidden = meta.sheetPermission === "hidden";
        const currentName = isHidden
          ? ((item.metadata[nameKey] as string) || getName(item, true))
          : getName(item, true);
        const base = stripNameSuffix(currentName);
        const list = grouped.get(base) || [];
        list.push(item);
        grouped.set(base, list);
      }

      for (const [baseName, groupItems] of grouped.entries()) {
        groupItems.sort((a, b) => {
          const dx = (a.position?.x || 0) - (b.position?.x || 0);
          if (Math.abs(dx) > 40) return dx;
          return (a.position?.y || 0) - (b.position?.y || 0);
        });

        const shouldApplySuffix =
          mode !== "clear" && (groupItems.length > 1 || items.length === 1);

        groupItems.forEach((item, idx) => {
          const meta = (item.metadata[metaKey] as any) || {};
          const isHidden = meta.sheetPermission === "hidden";
          const nextName =
            mode === "clear" || !shouldApplySuffix
              ? baseName
              : `${baseName} ${mode === "alpha" ? getLetterSuffix(idx) : idx + 1}`;

          item.metadata[nameKey] = nextName;
          if (!isHidden) {
            item.name = nextName;
            if ((item as any).text) {
              (item as any).text.plainText = nextName;
            }
          }
        });
      }
    });

    showToast(
      mode === "clear"
        ? "已清除所選棋子的編號後綴"
        : mode === "alpha"
        ? "已為同名棋子加上 A/B/C 編號"
        : "已為同名棋子加上 1/2/3 編號"
    );
  };

  // Bind or unbind selected tokens into a shared sync group
  const handleBulkSyncGroup = async (unbind: boolean) => {
    if (selectedForBulk.size === 0) return;
    if (!unbind && selectedForBulk.size < 2) {
      showToast("請至少勾選 2 個棋子才能綁定群組");
      return;
    }
    playClickSound();
    const newGroupId = `grp_${Date.now().toString(36).slice(-5)}`;
    const metaKey = getPluginId("metadata");

    await OBR.scene.items.updateItems(Array.from(selectedForBulk), (items) => {
      for (const item of items) {
        const meta = { ...((item.metadata[metaKey] as any) || {}) };
        if (unbind) {
          delete meta.syncGroupId;
        } else {
          meta.syncGroupId = newGroupId;
        }
        item.metadata[metaKey] = meta;
      }
    });

    showToast(
      unbind
        ? `已解除 ${selectedForBulk.size} 個棋子的群組綁定`
        : `已將 ${selectedForBulk.size} 個棋子綁定為同型群組`
    );
  };

  const handleBulkExportIndividualSheets = async () => {
    if (selectedForBulk.size === 0) return;
    playClickSound();
    const selectedTokens = tokens.filter((t) => selectedForBulk.has(t.item.id));
    if (selectedTokens.length === 0) return;

    const nameCounts = new Map<string, number>();
    for (let idx = 0; idx < selectedTokens.length; idx++) {
      const tok = selectedTokens[idx];
      const baseKey = sanitizeExportFileName(
        getName(tok.item, true) || (tok.item as any).text?.plainText || tok.item.name || "Character"
      );
      const count = (nameCounts.get(baseKey) || 0) + 1;
      nameCounts.set(baseKey, count);
      downloadCharacterSheetJson(tok, count);
      if (idx < selectedTokens.length - 1) {
        await new Promise((r) => window.setTimeout(r, 180));
      }
    }

    showToast(`已各自匯出 ${selectedTokens.length} 份角色卡 JSON`);
  };

  const handleApplyBulkEdit = async () => {
    if (selectedForBulk.size === 0) return;
    playClickSound();

    await OBR.scene.items.updateItems(Array.from(selectedForBulk), (items) => {
      for (const item of items) {
        const meta = (item.metadata[getPluginId("metadata")] as any) || {};

        if (bulkMaxHp.trim() !== "") meta[MAX_HEALTH_METADATA_ID] = Math.max(0, parseInt(bulkMaxHp) || 0);
        if (bulkTempHp.trim() !== "") meta[TEMP_HEALTH_METADATA_ID] = Math.max(0, parseInt(bulkTempHp) || 0);

        if (bulkHp.trim() !== "") {
          const str = bulkHp.trim();
          const currentHp = Number(meta[HEALTH_METADATA_ID]) || 0;
          const maxHpVal = Number(meta[MAX_HEALTH_METADATA_ID]) || 0;
          const currentTemp = Number(meta[TEMP_HEALTH_METADATA_ID]) || 0;

          if (str.startsWith("+")) {
            const heal = Math.max(0, parseInt(str.substring(1)) || 0);
            const nextHp = currentHp + heal;
            meta[HEALTH_METADATA_ID] = maxHpVal > 0 ? Math.min(maxHpVal, nextHp) : nextHp;
          } else if (str.startsWith("-")) {
            const dmg = Math.max(0, parseInt(str.substring(1)) || 0);
            const absorbedByTemp = Math.min(currentTemp, dmg);
            const remainingDmg = dmg - absorbedByTemp;
            if (absorbedByTemp > 0) {
              meta[TEMP_HEALTH_METADATA_ID] = Math.max(0, currentTemp - absorbedByTemp);
            }
            meta[HEALTH_METADATA_ID] = Math.max(0, currentHp - remainingDmg);
          } else {
            meta[HEALTH_METADATA_ID] = Math.max(0, parseInt(str) || 0);
          }
        }
        if (bulkAc.trim() !== "") meta[ARMOR_CLASS_METADATA_ID] = parseInt(bulkAc) || 0;
        if (bulkCategory !== "unchanged") meta.sheetCategory = bulkCategory;
        item.metadata[getPluginId("metadata")] = meta;

        if (bulkPerm !== "unchanged") {
          applyPermissionPreserveName(item, bulkPerm);
        }
      }
    });

    setBulkHp("");
    setBulkMaxHp("");
    setBulkTempHp("");
    setBulkAc("");
    setBulkPerm("unchanged");
    setBulkCategory("unchanged");
    setIsBulkEditMode(false);
    setSelectedForBulk(new Set());
  };

  // Process bulk initiative roll locally (including passives, exhaustion & timed statuses) and dispatch to initiative tracker
  const handleBulkInitiative = async () => {
    if (selectedForBulk.size === 0) return;
    playClickSound();

    await OBR.scene.items.updateItems(Array.from(selectedForBulk), (items) => {
      for (const item of items) {
        const tokenData = tokens.find((t) => t.item.id === item.id);
        const rawMeta = (item.metadata[PLUGIN_METADATA_ID] as any) || {};
        const linkedStatuses = extractLinkedStatuses(item);
        const condIds = analyzeConditionImpacts(linkedStatuses).conditionIds;
        const eff = tokenData
          ? computeEffectiveStats(
              tokenData.abilities,
              tokenData.armorClass,
              tokenData.actions || [],
              tokenData.spells || [],
              Number(rawMeta.exhaustion) || 0,
              condIds,
              linkedStatuses
            )
          : null;

        const dexScore = eff ? eff.effectiveAbilities.dex : tokenData?.abilities?.dex || 10;
        const dexMod = Math.floor((dexScore - 10) / 2);
        const extraInit = eff ? eff.passiveTotals.initiative : 0;
        const rollMode = eff
          ? resolveRollAdvantage(
              eff.passiveTotals.advantageTargets.initiative,
              eff.passiveTotals.disadvantageTargets.initiative
            )
          : null;

        const r1 = Math.floor(Math.random() * 20) + 1;
        const r2 = Math.floor(Math.random() * 20) + 1;
        const dieRoll =
          rollMode === "ADVANTAGE"
            ? Math.max(r1, r2)
            : rollMode === "DISADVANTAGE"
            ? Math.min(r1, r2)
            : r1;
        const total = dieRoll + dexMod + extraInit;

        const INITIATIVE_META_ID = "com.pretty-initiative/metadata";
        const initMeta = (item.metadata[INITIATIVE_META_ID] as any) || {
          active: false,
          ready: true,
          group: 1,
          groupIndex: -1,
        };

        initMeta.count = total.toString();
        item.metadata[INITIATIVE_META_ID] = initMeta;
      }
    });

    setIsBulkEditMode(false);
    setSelectedForBulk(new Set());
  };

  useEffect(() => {
    if (mapSelection.length > 0) {
      const firstSelectedId = mapSelection[0];
      const el = document.getElementById(`token-${firstSelectedId}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
  }, [mapSelection]);

  const getEffectiveCategory = (itemMeta: any) => {
    const catId = itemMeta?.sheetCategory || "uncategorized";
    if (catId === "uncategorized") return catId;
    if (categories.some((c) => c.id === catId)) return catId;
    return "uncategorized";
  };

  const displayTokens = tokens.filter((t) => {
    const meta = (t.item.metadata[getPluginId("metadata")] as any) || {};
    const catId = getEffectiveCategory(meta);
    if (categoryFilter !== "all" && catId !== categoryFilter) return false;
    return true;
  });

  const fullCategories = [
    ...categories,
    { id: "uncategorized", label: "面目模糊的個體...", color: "text-mirage-400", bg: "bg-mirage-400" },
  ];

  const anySelectedHasSyncGroup = tokens.some((t) => {
    if (!selectedForBulk.has(t.item.id)) return false;
    const meta = (t.item.metadata[PLUGIN_METADATA_ID] as any) || {};
    return Boolean(meta.syncGroupId);
  });

  return (
    <div className="relative h-screen w-full flex flex-col bg-mirage-50 dark:bg-mirage-950 text-mirage-900 dark:text-mirage-50 font-sans overflow-hidden">
      {toastMsg && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-[120] px-3.5 py-1.5 rounded-full bg-[#bb99ff] text-slate-950 text-xs font-black shadow-lg animate-in fade-in">
          {toastMsg}
        </div>
      )}

      <div className="flex-none flex flex-col gap-3 p-4 pb-3 border-b border-mirage-200 dark:border-mirage-800 bg-mirage-50/95 dark:bg-mirage-950/95 backdrop-blur-md z-30 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-black tracking-tight truncate min-w-0">{headerTitle}</h2>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="flex items-center bg-mirage-200/50 dark:bg-mirage-800/50 rounded-full p-1 gap-0.5 shrink-0">
              <button
                tabIndex={-1}
                onClick={() => {
                  playClickSound();
                  setViewMode("list");
                }}
                className={cn(
                  "p-1.5 rounded-full transition-colors outline-none",
                  viewMode === "list"
                    ? "bg-white dark:bg-mirage-700 shadow-sm text-mirage-900 dark:text-white"
                    : "text-mirage-500 hover:text-mirage-800 dark:text-mirage-400 dark:hover:text-white"
                )}
                title="清單檢視"
              >
                <ListBulletIcon className="size-4" />
              </button>
              <button
                tabIndex={-1}
                onClick={() => {
                  playClickSound();
                  setViewMode("grid");
                }}
                className={cn(
                  "p-1.5 rounded-full transition-colors outline-none",
                  viewMode === "grid"
                    ? "bg-white dark:bg-mirage-700 shadow-sm text-mirage-900 dark:text-white"
                    : "text-mirage-500 hover:text-mirage-800 dark:text-mirage-400 dark:hover:text-white"
                )}
                title="網格檢視"
              >
                <GridIcon className="size-4" />
              </button>
            </div>

            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger
                className="w-11 h-8 rounded-full px-2 flex justify-between items-center bg-white dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 shadow-sm outline-none"
                title="篩選標籤"
              >
                <MixerVerticalIcon className="size-4 shrink-0" />
              </SelectTrigger>
              <SelectContent className="rounded-2xl z-[9999]">
                <SelectItem value="all" className="text-xs font-bold rounded-xl">
                  所有項目
                </SelectItem>
                {fullCategories.map((c) => (
                  <SelectItem key={c.id} value={c.id} className={cn("text-xs font-bold rounded-xl", c.color)}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Button
              size="icon"
              variant={isManagingCategories ? "ghost" : "outline"}
              onClick={() => {
                playClickSound();
                setIsGlobalSettingsOpen(false);
                setIsManagingCategories(!isManagingCategories);
              }}
              className="h-8 w-8 rounded-full shadow-sm transition-opacity hover:opacity-80 border-mirage-200 dark:border-mirage-800"
              style={isManagingCategories ? { backgroundColor: "#bb99ff", color: "#0f172a", border: "none" } : {}}
              title="分類標籤管理"
            >
              <MixerHorizontalIcon className="size-4" />
            </Button>

            <Button
              size="icon"
              variant={isBulkEditMode ? "ghost" : "outline"}
              onClick={() => {
                playClickSound();
                setIsBulkEditMode(!isBulkEditMode);
                if (isBulkEditMode) setSelectedForBulk(new Set());
              }}
              className="h-8 w-8 rounded-full shadow-sm transition-opacity hover:opacity-80 border-mirage-200 dark:border-mirage-800"
              style={isBulkEditMode ? { backgroundColor: "#bb99ff", color: "#0f172a", border: "none" } : {}}
              title="進入批次編輯"
            >
              <LayersIcon className="size-4" />
            </Button>
            <Button
              size="icon"
              variant="outline"
              onClick={() => openGlossaryModal()}
              className="h-8 w-8 rounded-full shadow-sm transition-opacity hover:opacity-80 border-mirage-200 dark:border-mirage-800 text-[#bb99ff]"
              title="房間關鍵詞庫"
            >
              <BookOpenIcon className="size-4" />
            </Button>
            <Button
              size="icon"
              variant={isGlobalSettingsOpen ? "ghost" : "outline"}
              onClick={() => {
                playClickSound();
                setIsManagingCategories(false);
                setIsGlobalSettingsOpen(!isGlobalSettingsOpen);
              }}
              className="h-8 w-8 rounded-full shadow-sm transition-opacity hover:opacity-80 border-mirage-200 dark:border-mirage-800"
              style={isGlobalSettingsOpen ? { backgroundColor: "#bb99ff", color: "#0f172a", border: "none" } : {}}
              title="全域設定"
            >
              <GearIcon className="size-4" />
            </Button>
          </div>
        </div>

        {/* Inline Global Settings Drawer for DM */}
        {isGlobalSettingsOpen && (
          <div className="flex flex-col gap-3 bg-white dark:bg-mirage-900 p-3.5 rounded-3xl border border-mirage-200 dark:border-mirage-800 shadow-md max-h-[65vh] overflow-y-auto editor-scrollbar animate-in fade-in slide-in-from-top-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-[#bb99ff]">房間全域設定</span>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setIsGlobalSettingsOpen(false);
                }}
                className="p-1 text-mirage-400 hover:text-mirage-900 dark:hover:text-white outline-none"
              >
                <Cross2Icon className="size-3.5" />
              </button>
            </div>

            {/* Section 1: Progression & Leveling */}
            <div className="flex flex-col gap-2">
              <span className="text-[10px] font-black text-mirage-400 ml-1">成長與升級</span>
              <div className="grid grid-cols-2 gap-1.5 bg-mirage-100 dark:bg-mirage-950 p-1 rounded-full">
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setCampaignSettings((p) => ({ ...p, levelingMode: "milestone" }));
                    updateSettingMetadata(LEVELING_MODE_METADATA_ID, "milestone", "ROOM");
                  }}
                  className={cn(
                    "h-7 rounded-full text-xs font-black transition-all outline-none",
                    campaignSettings.levelingMode === "milestone"
                      ? "bg-[#bb99ff] text-slate-950 shadow-sm"
                      : "text-mirage-500"
                  )}
                >
                  里程碑制
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setCampaignSettings((p) => ({ ...p, levelingMode: "xp" }));
                    updateSettingMetadata(LEVELING_MODE_METADATA_ID, "xp", "ROOM");
                  }}
                  className={cn(
                    "h-7 rounded-full text-xs font-black transition-all outline-none",
                    campaignSettings.levelingMode === "xp"
                      ? "bg-[#bb99ff] text-slate-950 shadow-sm"
                      : "text-mirage-500"
                  )}
                >
                  經驗值制
                </button>
              </div>

              {campaignSettings.levelingMode === "milestone" && (
                <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-400/30">
                  <div className="flex flex-col">
                    <span className="text-xs font-black text-amber-600 dark:text-amber-300">
                      隊伍目標等級
                    </span>
                    <span className="text-[10px] font-bold text-mirage-500 dark:text-mirage-400">
                      低於此等級的小隊角色可點名稱旁按鈕升級
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 bg-white dark:bg-mirage-950 rounded-full px-1.5 py-0.5 border border-amber-400/40 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        const next = Math.max(1, campaignSettings.partyLevel - 1);
                        setCampaignSettings((p) => ({ ...p, partyLevel: next }));
                        updateSettingMetadata(PARTY_LEVEL_METADATA_ID, next, "ROOM");
                      }}
                      className="w-6 h-6 rounded-full hover:bg-mirage-100 dark:hover:bg-mirage-800 font-black text-sm outline-none"
                    >
                      -
                    </button>
                    <span className="font-mono text-xs font-black text-amber-500 w-9 text-center">
                      Lv {campaignSettings.partyLevel}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        const next = Math.min(20, campaignSettings.partyLevel + 1);
                        setCampaignSettings((p) => ({ ...p, partyLevel: next }));
                        updateSettingMetadata(PARTY_LEVEL_METADATA_ID, next, "ROOM");
                      }}
                      className="w-6 h-6 rounded-full hover:bg-mirage-100 dark:hover:bg-mirage-800 font-black text-sm outline-none"
                    >
                      +
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Section 2: Player Experience & Performance */}
            <div className="flex flex-col gap-1.5">
              <span className="text-[10px] font-black text-mirage-400 ml-1">玩家互動與效能</span>
              <SettingsToggleRow
                label="允許玩家施放 Embers 特效"
                checked={campaignSettings.allowPlayerEmbers}
                onToggle={() => {
                  const next = !campaignSettings.allowPlayerEmbers;
                  setCampaignSettings((p) => ({ ...p, allowPlayerEmbers: next }));
                  updateSettingMetadata(ALLOW_PLAYER_EMBERS_METADATA_ID, next, "ROOM");
                }}
              />
              <SettingsToggleRow
                label="玩家入場顯示小隊選角畫面"
                checked={campaignSettings.requirePlayerClaim}
                onToggle={() => {
                  const next = !campaignSettings.requirePlayerClaim;
                  setCampaignSettings((p) => ({ ...p, requirePlayerClaim: next }));
                  updateSettingMetadata(REQUIRE_PLAYER_CLAIM_METADATA_ID, next, "ROOM");
                }}
              />
              <SettingsToggleRow
                label="專注中受傷自動提醒體質豁免"
                checked={campaignSettings.autoConcPrompt}
                onToggle={() => {
                  const next = !campaignSettings.autoConcPrompt;
                  setCampaignSettings((p) => ({ ...p, autoConcPrompt: next }));
                  updateSettingMetadata(AUTO_CONC_PROMPT_METADATA_ID, next, "ROOM");
                }}
              />
              <SettingsToggleRow
                label="長休完成自動開啟法術書"
                checked={campaignSettings.autoSpellbookRest}
                onToggle={() => {
                  const next = !campaignSettings.autoSpellbookRest;
                  setCampaignSettings((p) => ({ ...p, autoSpellbookRest: next }));
                  updateSettingMetadata(AUTO_SPELLBOOK_REST_METADATA_ID, next, "ROOM");
                }}
              />
              <SettingsToggleRow
                label="背包採用簡易免算負重模式"
                checked={campaignSettings.ignoreEncumbrance}
                onToggle={() => {
                  const next = !campaignSettings.ignoreEncumbrance;
                  setCampaignSettings((p) => ({ ...p, ignoreEncumbrance: next }));
                  updateSettingMetadata(IGNORE_ENCUMBRANCE_METADATA_ID, next, "ROOM");
                }}
              />
            </div>

            {/* Section 3: Canvas Health Bars & Name Tags */}
            <div className="flex flex-col gap-1.5 pt-1 border-t border-mirage-100 dark:border-mirage-800">
              <span className="text-[10px] font-black text-mirage-400 ml-1">地圖血條與名牌</span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    const next = !barSettings.barAtTop;
                    setBarSettings((p) => ({ ...p, barAtTop: next }));
                    updateSettingMetadata(BAR_AT_TOP_METADATA_ID, next, "ROOM");
                  }}
                  className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-mirage-50 dark:bg-mirage-950/70 border border-mirage-200/70 dark:border-mirage-800 text-xs font-bold outline-none"
                >
                  <span className="text-mirage-500">位置</span>
                  <span className="text-[#bb99ff] font-black">
                    {barSettings.barAtTop ? "棋子上方" : "棋子下方"}
                  </span>
                </button>
                <div className="flex items-center justify-between px-3 py-1 rounded-xl bg-mirage-50 dark:bg-mirage-950/70 border border-mirage-200/70 dark:border-mirage-800 text-xs font-bold">
                  <span className="text-mirage-500 shrink-0">偏移</span>
                  <DebouncedWheelInput
                    value={barSettings.verticalOffset || 0}
                    onChange={(v) => {
                      setBarSettings((p) => ({ ...p, verticalOffset: v }));
                      updateSettingMetadata(OFFSET_METADATA_ID, v, "ROOM");
                    }}
                    className="w-12 text-right font-mono font-black bg-transparent"
                  />
                </div>
              </div>
              <SettingsToggleRow
                label="地圖顯示專屬名牌"
                checked={barSettings.nameTags}
                onToggle={() => {
                  const next = !barSettings.nameTags;
                  setBarSettings((p) => ({ ...p, nameTags: next }));
                  updateSettingMetadata(NAME_TAGS_METADATA_ID, next, "ROOM");
                }}
              />
              <SettingsToggleRow
                label="未公開棋子對玩家顯示無字血條"
                checked={barSettings.showBars}
                onToggle={() => {
                  const next = !barSettings.showBars;
                  setBarSettings((p) => ({ ...p, showBars: next }));
                  updateSettingMetadata(SHOW_BARS_METADATA_ID, next, "ROOM");
                }}
              />
            </div>

            {/* Section 4: Room-wide Backup & Restore */}
            <div className="flex flex-col gap-2 pt-2 border-t border-mirage-100 dark:border-mirage-800">
              <input
                ref={roomBackupInputRef}
                type="file"
                accept=".json"
                className="hidden"
                onChange={handleImportRoomBackup}
              />
              <span className="text-[10px] font-black text-mirage-400 ml-1">
                房間設定與詞庫全備份
              </span>

              <div className="grid grid-cols-2 gap-1.5">
                {[
                  {
                    label: "規則與顯示設定",
                    checked: includeBackupSettings,
                    toggle: () => setIncludeBackupSettings((p) => !p),
                  },
                  {
                    label: "角色分類標籤",
                    checked: includeBackupCategories,
                    toggle: () => setIncludeBackupCategories((p) => !p),
                  },
                  {
                    label: "自訂規則詞庫",
                    checked: includeBackupGlossary,
                    toggle: () => setIncludeBackupGlossary((p) => !p),
                  },
                  {
                    label: "共用動作法術詞典",
                    checked: includeBackupCompendium,
                    toggle: () => setIncludeBackupCompendium((p) => !p),
                  },
                ].map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => {
                      playClickSound();
                      opt.toggle();
                    }}
                    className={cn(
                      "flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition-colors outline-none",
                      opt.checked
                        ? "bg-[#bb99ff]/15 border-[#bb99ff]/60 text-mirage-900 dark:text-white"
                        : "bg-mirage-50 dark:bg-mirage-950/70 border-mirage-200/70 dark:border-mirage-800 text-mirage-400"
                    )}
                  >
                    <span
                      className={cn(
                        "w-3.5 h-3.5 rounded-full flex items-center justify-center border shrink-0",
                        opt.checked
                          ? "bg-[#bb99ff] border-[#bb99ff] text-slate-950"
                          : "border-mirage-300 dark:border-mirage-700"
                      )}
                    >
                      {opt.checked && <CheckIcon className="size-2.5" />}
                    </span>
                    <span className="truncate">{opt.label}</span>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-1 bg-mirage-100 dark:bg-mirage-950 p-1 rounded-full">
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setBackupRestoreMode("merge");
                  }}
                  className={cn(
                    "h-6 rounded-full text-[11px] font-black transition-all outline-none",
                    backupRestoreMode === "merge"
                      ? "bg-emerald-500 text-slate-950 shadow-sm"
                      : "text-mirage-500"
                  )}
                >
                  還原：合併保留
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setBackupRestoreMode("overwrite");
                  }}
                  className={cn(
                    "h-6 rounded-full text-[11px] font-black transition-all outline-none",
                    backupRestoreMode === "overwrite"
                      ? "bg-rose-500 text-white shadow-sm"
                      : "text-mirage-500"
                  )}
                >
                  還原：完全覆蓋
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={handleExportRoomBackup}
                  style={{ backgroundColor: "#bb99ff", color: "#0f172a" }}
                  className="h-8 rounded-full text-xs font-black flex items-center justify-center gap-1.5 shadow-sm hover:opacity-90 transition-opacity outline-none"
                >
                  <DownloadIcon className="size-3.5" />
                  <span>匯出全備份</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    roomBackupInputRef.current?.click();
                  }}
                  className="h-8 rounded-full text-xs font-black flex items-center justify-center gap-1.5 bg-mirage-100 dark:bg-mirage-800 hover:bg-mirage-200 dark:hover:bg-mirage-700 text-mirage-800 dark:text-mirage-100 border border-mirage-200 dark:border-mirage-700 transition-colors outline-none"
                >
                  <UploadIcon className="size-3.5" />
                  <span>匯入還原</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {isManagingCategories && (
          <div className="flex flex-col gap-3 bg-white dark:bg-mirage-900 p-4 rounded-3xl border border-mirage-200 dark:border-mirage-800 shadow-sm animate-in fade-in slide-in-from-top-2">
            <div className="text-sm font-bold mb-1">編輯分類標籤</div>
            <div className="flex flex-wrap gap-2">
              {categories.map((c) => (
                <div
                  key={c.id}
                  className={cn(
                    "flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border shadow-sm text-xs font-bold focus-within:ring-2 focus-within:ring-primary transition-all bg-mirage-50 dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 hover:border-mirage-400",
                    c.color
                  )}
                >
                  <Popover>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        onClick={playClickSound}
                        title="更換顏色"
                        className="w-5 h-5 rounded-full flex items-center justify-center hover:scale-110 transition-transform outline-none"
                      >
                        <span className={cn("w-3 h-3 rounded-full", c.bg)} />
                      </button>
                    </PopoverTrigger>
                    <PopoverContent
                      align="start"
                      sideOffset={6}
                      className="z-[9999] w-auto p-2 rounded-2xl bg-white dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 shadow-xl"
                    >
                      <div className="grid grid-cols-5 gap-1.5">
                        {COLOR_OPTIONS.map((o) => (
                          <button
                            key={o.bg}
                            type="button"
                            onClick={() => {
                              playClickSound();
                              handleSaveCategories(
                                categories.map((cat) =>
                                  cat.id === c.id ? { ...cat, color: o.color, bg: o.bg } : cat
                                )
                              );
                            }}
                            className={cn(
                              "w-6 h-6 rounded-full flex items-center justify-center transition-transform hover:scale-110 outline-none",
                              c.bg === o.bg && "ring-2 ring-[#bb99ff] ring-offset-2 ring-offset-white dark:ring-offset-mirage-950"
                            )}
                          >
                            <span className={cn("w-4 h-4 rounded-full", o.bg)} />
                          </button>
                        ))}
                      </div>
                    </PopoverContent>
                  </Popover>

                  <input
                    className="bg-transparent border-none outline-none max-w-[80px] text-ellipsis placeholder:text-mirage-300 ml-0.5"
                    defaultValue={c.label}
                    onBlur={(e) => {
                      const newLabel = e.target.value.trim();
                      if (newLabel && newLabel !== c.label) {
                        handleSaveCategories(
                          categories.map((cat) => (cat.id === c.id ? { ...cat, label: newLabel } : cat))
                        );
                      } else {
                        e.target.value = c.label;
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                    }}
                  />
                  <button
                    onClick={() => {
                      playClickSound();
                      handleSaveCategories(categories.filter((cat) => cat.id !== c.id));
                    }}
                    className="ml-1 text-mirage-400 hover:text-red-500 outline-none"
                  >
                    <TrashIcon className="size-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-2 mt-2 pt-3 border-t border-mirage-100 dark:border-mirage-800">
              <Input
                placeholder="輸入新標籤名稱"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                className="h-8 text-xs font-bold rounded-full bg-mirage-50 dark:bg-mirage-950 w-full"
              />

              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    onClick={playClickSound}
                    title="選擇標籤顏色"
                    className="w-10 h-8 rounded-full bg-mirage-50 dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 flex items-center justify-center shrink-0 hover:border-[#bb99ff] transition-colors outline-none"
                  >
                    <span className={cn("w-3.5 h-3.5 rounded-full", newCatColor.bg)} />
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  align="end"
                  sideOffset={6}
                  className="z-[9999] w-auto p-2 rounded-2xl bg-white dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 shadow-xl"
                >
                  <div className="grid grid-cols-5 gap-1.5">
                    {COLOR_OPTIONS.map((o) => (
                      <button
                        key={o.bg}
                        type="button"
                        onClick={() => {
                          playClickSound();
                          setNewCatColor(o);
                        }}
                        className={cn(
                          "w-6 h-6 rounded-full flex items-center justify-center transition-transform hover:scale-110 outline-none",
                          newCatColor.bg === o.bg && "ring-2 ring-[#bb99ff] ring-offset-2 ring-offset-white dark:ring-offset-mirage-950"
                        )}
                      >
                        <span className={cn("w-4 h-4 rounded-full", o.bg)} />
                      </button>
                    ))}
                  </div>
                </PopoverContent>
              </Popover>

              <Button
                onClick={() => {
                  playClickSound();
                  if (newCatName) {
                    handleSaveCategories([
                      ...categories,
                      {
                        id: "cat_" + Date.now(),
                        label: newCatName,
                        color: newCatColor.color,
                        bg: newCatColor.bg,
                      },
                    ]);
                    setNewCatName("");
                  }
                }}
                disabled={!newCatName}
                variant="ghost"
                className="h-8 rounded-full px-4 text-xs font-bold border-none transition-opacity hover:opacity-80 shrink-0"
                style={{ backgroundColor: "#bb99ff", color: "#0f172a" }}
              >
                <PlusIcon className="mr-1 size-3.5" /> 新增
              </Button>
            </div>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4 pb-44 [&::-webkit-scrollbar]:hidden scroll-smooth">
        {tokens.length === 0 ? (
          <p className="text-mirage-500 text-sm font-bold text-center mt-6">沒有偵測到有效角色</p>
        ) : displayTokens.length === 0 ? (
          <p className="text-mirage-500 text-sm font-bold text-center mt-6">此分類標籤下沒有角色</p>
        ) : (
          <div className="flex flex-col gap-5 z-0">
            {isBulkEditMode && (
              <div
                className="flex items-center gap-2 mb-[-10px] pl-2 cursor-pointer"
                onClick={() => selectAllTokens(displayTokens.map((t) => t.item.id))}
              >
                <Checkbox
                  checked={selectedForBulk.size === displayTokens.length && displayTokens.length > 0}
                  className="w-4 h-4 rounded-full"
                />
                <span className="text-xs font-bold text-mirage-600 dark:text-mirage-300">
                  全選所有目標
                </span>
                {selectedForBulk.size > 0 && (
                  <span className="text-[11px] font-black text-[#bb99ff]">
                    已選 {selectedForBulk.size}
                  </span>
                )}
              </div>
            )}

            {fullCategories.map((group) => {
              const groupTokens = displayTokens.filter((t) => {
                const meta = (t.item.metadata[getPluginId("metadata")] as any) || {};
                return getEffectiveCategory(meta) === group.id;
              });

              if (groupTokens.length === 0) return null;

              return (
                <div key={group.id} className="flex flex-col gap-2.5">
                  <div className="flex items-center gap-2 mb-1 pl-1">
                    {isBulkEditMode && (
                      <Checkbox
                        checked={
                          groupTokens.length > 0 && groupTokens.every((t) => selectedForBulk.has(t.item.id))
                        }
                        onCheckedChange={(checked) => {
                          playClickSound();
                          const newSet = new Set(selectedForBulk);
                          if (checked) groupTokens.forEach((t) => newSet.add(t.item.id));
                          else groupTokens.forEach((t) => newSet.delete(t.item.id));
                          setSelectedForBulk(newSet);
                        }}
                        className="w-4 h-4 rounded-full mr-1 transition-transform data-[state=checked]:scale-110"
                      />
                    )}
                    <div className={cn("w-1.5 h-4 rounded-full shadow-sm", group.bg)}></div>
                    <h3 className={cn("text-xs font-black tracking-wide", group.color)}>{group.label}</h3>
                    <span className="text-[10px] font-bold text-mirage-400 bg-mirage-200/50 dark:bg-mirage-800/50 px-1.5 rounded-full">
                      {groupTokens.length}
                    </span>
                  </div>

                  {viewMode === "list" ? (
                    <div className="flex flex-col gap-2.5">
                      {groupTokens.map((t) => {
                        const imageUrl = (t.item as any).image?.url;
                        const meta = (t.item.metadata[getPluginId("metadata")] as any) || {};
                        const sheetPermission = meta.sheetPermission || "edit";
                        const sheetCategory = getEffectiveCategory(meta);
                        const syncGroupId = typeof meta.syncGroupId === "string" ? meta.syncGroupId : "";

                        const isSelected = selectedForBulk.has(t.item.id);
                        const isSelectedOnMap = mapSelection.includes(t.item.id);
                        const isFaded = mapSelection.length > 0 && !isSelectedOnMap;

                        return (
                          <div
                            key={t.item.id}
                            id={`token-${t.item.id}`}
                            className={cn(
                              "flex items-center gap-2 transition-opacity duration-300 ease-out",
                              isBulkEditMode ? "pl-1" : "",
                              isFaded ? "opacity-30 grayscale-[50%]" : "opacity-100"
                            )}
                          >
                            {isBulkEditMode && (
                              <Checkbox
                                checked={isSelected}
                                onCheckedChange={() => toggleBulkSelection(t.item.id)}
                                className="w-5 h-5 rounded-full mr-1 shrink-0 transition-transform data-[state=checked]:scale-110"
                              />
                            )}
                            <div
                              className={cn(
                                "flex flex-col gap-2 bg-white dark:bg-mirage-900 p-3 rounded-[1.5rem] shadow-sm hover:shadow-md flex-grow group cursor-pointer outline-none focus:outline-none focus-visible:outline-none border-2 border-solid",
                                isSelected || isSelectedOnMap
                                  ? "border-[#bb99ff]"
                                  : "border-mirage-100 dark:border-mirage-800 hover:border-[#bb99ff]/50"
                              )}
                              onClick={(e) => {
                                const target = e.target as HTMLElement;
                                if (
                                  target.tagName === "INPUT" ||
                                  target.closest("button") ||
                                  target.closest('[role="combobox"]')
                                )
                                  return;
                                playClickSound();
                                if (isSelectedOnMap) OBR.player.deselect([t.item.id]);
                                else OBR.player.select([t.item.id]);
                              }}
                            >
                              <div className="flex items-center gap-3">
                                <div className="shrink-0 relative">
                                  {imageUrl ? (
                                    <img
                                      src={imageUrl}
                                      draggable={false}
                                      className="w-12 h-12 rounded-full object-cover border-2 border-mirage-100 dark:border-mirage-800 shadow-sm group-hover:scale-105 transition-transform"
                                    />
                                  ) : (
                                    <div className="w-12 h-12 rounded-full bg-mirage-100 dark:bg-mirage-800 flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                                      <PersonIcon className="size-6 text-mirage-400" />
                                    </div>
                                  )}
                                  {syncGroupId && (
                                    <span
                                      title="已綁定同型群組"
                                      className={cn(
                                        "absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full border flex items-center justify-center shadow-sm backdrop-blur-sm",
                                        getSyncGroupBadgeStyle(syncGroupId)
                                      )}
                                    >
                                      <Link2Icon className="size-3" />
                                    </span>
                                  )}
                                </div>
                                <div className="flex flex-col flex-grow overflow-hidden gap-1.5">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-bold text-sm truncate text-mirage-800 dark:text-mirage-100 group-hover:text-[#bb99ff] transition-colors">
                                      {getName(t.item, true)}
                                    </span>
                                    <Select
                                      value={sheetCategory}
                                      onValueChange={(v) => {
                                        playClickSound();
                                        updateTokenData(t.item.id, "sheetCategory", v);
                                      }}
                                    >
                                      <SelectTrigger className="w-[75px] h-6 bg-mirage-50 dark:bg-mirage-950 rounded-full text-[10px] font-bold border border-mirage-200 dark:border-mirage-800 px-2 shadow-sm outline-none shrink-0">
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent
                                        position="popper"
                                        sideOffset={4}
                                        className="rounded-2xl z-[9999] min-w-[100px]"
                                      >
                                        {fullCategories.map((c) => (
                                          <SelectItem
                                            key={c.id}
                                            value={c.id}
                                            className={cn("text-xs font-bold rounded-xl", c.color)}
                                          >
                                            {c.label}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>

                                  <div className="flex gap-1.5 items-center flex-nowrap overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
                                    <div className="flex items-center bg-red-50 dark:bg-red-950/30 rounded-full px-1.5 py-0.5 border border-red-100 dark:border-red-900/50 shrink-0">
                                      <span className="text-[10px] font-black text-red-500 mr-1">HP</span>
                                      <DebouncedWheelInput
                                        value={t.health}
                                        onChange={(v) => updateTokenData(t.item.id, HEALTH_METADATA_ID, v)}
                                        className="w-8 h-5 text-center text-[11px] font-black bg-white dark:bg-mirage-950 rounded-full border-none shadow-sm p-0"
                                      />
                                      <span className="text-[10px] font-black text-red-300 mx-0.5">/</span>
                                      <DebouncedWheelInput
                                        value={t.maxHealth}
                                        onChange={(v) => updateTokenData(t.item.id, MAX_HEALTH_METADATA_ID, v)}
                                        className="w-8 h-5 text-center text-[11px] font-black bg-white dark:bg-mirage-950 rounded-full border-none shadow-sm p-0"
                                      />
                                    </div>
                                    <div className="flex items-center bg-emerald-50 dark:bg-emerald-950/30 rounded-full px-1.5 py-0.5 border border-emerald-100 dark:border-emerald-900/50 shrink-0">
                                      <span className="text-[10px] font-black text-emerald-600 dark:text-emerald-400 mr-1">
                                        臨時
                                      </span>
                                      <DebouncedWheelInput
                                        value={t.tempHealth}
                                        onChange={(v) => updateTokenData(t.item.id, TEMP_HEALTH_METADATA_ID, v)}
                                        className="w-8 h-5 text-center text-[11px] font-black bg-white dark:bg-mirage-950 rounded-full border-none shadow-sm p-0"
                                      />
                                    </div>
                                    <div className="flex items-center bg-blue-50 dark:bg-blue-950/30 rounded-full px-1.5 py-0.5 border border-blue-100 dark:border-blue-900/50 shrink-0">
                                      <span className="text-[10px] font-black text-blue-600 dark:text-blue-400 mr-1">
                                        AC
                                      </span>
                                      <DebouncedWheelInput
                                        value={t.armorClass}
                                        onChange={(v) => updateTokenData(t.item.id, ARMOR_CLASS_METADATA_ID, v)}
                                        className="w-8 h-5 text-center text-[11px] font-black bg-white dark:bg-mirage-950 rounded-full border-none shadow-sm p-0"
                                      />
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1 shrink-0 ml-auto pl-1">
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    onClick={() => togglePermission(t.item.id, sheetPermission)}
                                    className={cn(
                                      "h-8 w-8 rounded-full shadow-sm transition-colors border",
                                      sheetPermission === "edit"
                                        ? "bg-white text-emerald-600 border-emerald-200 hover:bg-emerald-50 dark:bg-mirage-900 dark:border-emerald-900"
                                        : sheetPermission === "readonly"
                                        ? "bg-white text-amber-500 border-amber-200 hover:bg-amber-50 dark:bg-mirage-900 dark:border-amber-900"
                                        : sheetPermission === "name_only"
                                        ? "bg-white text-sky-500 border-sky-200 hover:bg-sky-50 dark:bg-mirage-900 dark:border-sky-900"
                                        : "bg-white text-red-500 border-red-200 hover:bg-red-50 dark:bg-mirage-900 dark:border-red-900"
                                    )}
                                    title={
                                      sheetPermission === "edit"
                                        ? "公開編輯模式"
                                        : sheetPermission === "readonly"
                                        ? "公開唯讀模式"
                                        : sheetPermission === "name_only"
                                        ? "僅顯示名字與血條"
                                        : "已對玩家隱藏"
                                    }
                                  >
                                    {sheetPermission === "edit" && <Pencil1Icon className="size-4" />}
                                    {sheetPermission === "readonly" && <EyeOpenIcon className="size-4" />}
                                    {sheetPermission === "name_only" && <TextIcon className="size-4" />}
                                    {sheetPermission === "hidden" && <EyeClosedIcon className="size-4" />}
                                  </Button>
                                  <Button
                                    size="icon"
                                    variant="secondary"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      playClickSound();
                                      window.openCharacterSheet && window.openCharacterSheet(t.item.id);
                                    }}
                                    className="h-8 w-8 rounded-full bg-mirage-100 dark:bg-mirage-800 hover:bg-mirage-200 dark:hover:bg-mirage-700 text-mirage-700 dark:text-mirage-300 shadow-sm border border-mirage-200 dark:border-mirage-700 transition-colors"
                                    title="開啟詳細角色卡"
                                  >
                                    <EnterIcon className="size-4" />
                                  </Button>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3 pt-1">
                      {groupTokens.map((t) => {
                        const imageUrl = (t.item as any).image?.url;
                        const meta = (t.item.metadata[getPluginId("metadata")] as any) || {};
                        const syncGroupId = typeof meta.syncGroupId === "string" ? meta.syncGroupId : "";
                        const isSelected = selectedForBulk.has(t.item.id);
                        const isSelectedOnMap = mapSelection.includes(t.item.id);
                        const isFaded = mapSelection.length > 0 && !isSelectedOnMap;
                        const healthPercent = Math.max(
                          0,
                          Math.min(100, (t.health / Math.max(1, t.maxHealth)) * 100)
                        );

                        return (
                          <div
                            key={t.item.id}
                            id={`token-${t.item.id}`}
                            className={cn(
                              "relative flex flex-col items-center p-3 bg-white dark:bg-mirage-900 rounded-2xl shadow-sm cursor-pointer select-none outline-none focus:outline-none focus-visible:outline-none group hover:shadow-md border-2 border-solid",
                              isSelected || isSelectedOnMap
                                ? "border-[#bb99ff]"
                                : "border-mirage-100 dark:border-mirage-800 hover:border-[#bb99ff]/50",
                              isFaded ? "opacity-30 grayscale-[50%]" : "opacity-100"
                            )}
                            onPointerDown={(e) => {
                              if (e.button !== 0) return;
                              if (isBulkEditMode) return;

                              hasLongPressed.current = false;
                              longPressTimer.current = setTimeout(() => {
                                hasLongPressed.current = true;
                                playClickSound();
                                window.openCharacterSheet && window.openCharacterSheet(t.item.id);
                              }, 500);
                            }}
                            onPointerUp={() => {
                              if (longPressTimer.current) clearTimeout(longPressTimer.current);
                            }}
                            onPointerLeave={() => {
                              if (longPressTimer.current) clearTimeout(longPressTimer.current);
                            }}
                            onClick={() => {
                              if (hasLongPressed.current) {
                                hasLongPressed.current = false;
                                return;
                              }

                              playClickSound();
                              if (isBulkEditMode) {
                                toggleBulkSelection(t.item.id);
                              } else {
                                if (isSelectedOnMap) OBR.player.deselect([t.item.id]);
                                else OBR.player.select([t.item.id]);
                              }
                            }}
                            title="點擊選取，長按開啟角色卡"
                          >
                            {isBulkEditMode && (
                              <div
                                className="absolute top-2 left-2 z-10"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <Checkbox
                                  checked={isSelected}
                                  onCheckedChange={() => toggleBulkSelection(t.item.id)}
                                  className="w-4 h-4 rounded-full transition-transform data-[state=checked]:scale-110"
                                />
                              </div>
                            )}

                            {syncGroupId && (
                              <span
                                title="已綁定同型群組"
                                className={cn(
                                  "absolute top-2 right-2 w-5 h-5 rounded-full border flex items-center justify-center",
                                  getSyncGroupBadgeStyle(syncGroupId)
                                )}
                              >
                                <Link2Icon className="size-3" />
                              </span>
                            )}

                            <div className="shrink-0 relative">
                              {imageUrl ? (
                                <img
                                  src={imageUrl}
                                  draggable={false}
                                  className="w-12 h-12 sm:w-14 sm:h-14 rounded-full object-cover border-2 border-mirage-100 dark:border-mirage-800 shadow-sm group-hover:scale-105 transition-transform"
                                />
                              ) : (
                                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-mirage-100 dark:bg-mirage-800 flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                                  <PersonIcon className="size-6 text-mirage-400" />
                                </div>
                              )}
                            </div>
                            <span className="font-bold text-xs mt-2 truncate w-full text-center text-mirage-800 dark:text-mirage-100 group-hover:text-[#bb99ff] transition-colors">
                              {getName(t.item, true)}
                            </span>
                            <div className="w-full h-1.5 bg-red-100 dark:bg-red-950/40 rounded-full mt-1.5 overflow-hidden">
                              <div
                                className="h-full transition-all duration-300"
                                style={{
                                  width: `${healthPercent}%`,
                                  backgroundColor:
                                    healthPercent >= 75
                                      ? "#84cc16"
                                      : healthPercent >= 50
                                      ? "#eab308"
                                      : healthPercent >= 25
                                      ? "#f97316"
                                      : "#ef4444",
                                }}
                              ></div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {isBulkEditMode && (
        <div className="absolute bottom-3 left-3 right-3 bg-white/95 dark:bg-mirage-900/95 backdrop-blur-xl border border-mirage-200 dark:border-mirage-700 shadow-[0_8px_30px_rgba(0,0,0,0.35)] p-3.5 flex flex-col gap-2.5 z-50 rounded-2xl animate-in slide-in-from-bottom-4 zoom-in-95">
          <div className="grid grid-cols-4 gap-2">
            <div className="flex flex-col gap-1">
              <span className="text-[10px] font-bold text-mirage-500 dark:text-mirage-400 ml-1">HP 調整</span>
              <Input
                placeholder="+5 / -2"
                value={bulkHp}
                onChange={(e) => setBulkHp(e.target.value)}
                className="h-8 text-xs font-bold rounded-full bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-mirage-900 dark:text-mirage-50 text-center placeholder:text-red-400/70"
              />
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-[10px] font-bold text-mirage-500 dark:text-mirage-400 ml-1">覆寫上限</span>
              <Input
                type="text"
                inputMode="numeric"
                placeholder="不變"
                value={bulkMaxHp}
                onChange={(e) => {
                  if (/^-?\d*$/.test(e.target.value)) setBulkMaxHp(e.target.value);
                }}
                className="h-8 text-xs font-bold rounded-full bg-mirage-50 dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 text-mirage-900 dark:text-mirage-50 text-center"
              />
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-[10px] font-bold text-mirage-500 dark:text-mirage-400 ml-1">覆寫臨時</span>
              <Input
                type="text"
                inputMode="numeric"
                placeholder="不變"
                value={bulkTempHp}
                onChange={(e) => {
                  if (/^-?\d*$/.test(e.target.value)) setBulkTempHp(e.target.value);
                }}
                className="h-8 text-xs font-bold rounded-full bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60 text-mirage-900 dark:text-mirage-50 text-center"
              />
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-[10px] font-bold text-mirage-500 dark:text-mirage-400 ml-1">覆寫 AC</span>
              <Input
                type="text"
                inputMode="numeric"
                placeholder="不變"
                value={bulkAc}
                onChange={(e) => {
                  if (/^-?\d*$/.test(e.target.value)) setBulkAc(e.target.value);
                }}
                className="h-8 text-xs font-bold rounded-full bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-900/60 text-mirage-900 dark:text-mirage-50 text-center"
              />
            </div>
          </div>

          {/* Quick auto-numbering and sync group tools */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              disabled={selectedForBulk.size === 0}
              onClick={() => handleBulkAutoNumber("alpha")}
              className="h-7 px-2.5 rounded-full text-[11px] font-black bg-sky-500/15 hover:bg-sky-500/25 text-sky-600 dark:text-sky-300 border border-sky-400/35 disabled:opacity-35 outline-none transition-colors"
            >
              編號 A/B
            </button>
            <button
              type="button"
              disabled={selectedForBulk.size === 0}
              onClick={() => handleBulkAutoNumber("number")}
              className="h-7 px-2.5 rounded-full text-[11px] font-black bg-sky-500/15 hover:bg-sky-500/25 text-sky-600 dark:text-sky-300 border border-sky-400/35 disabled:opacity-35 outline-none transition-colors"
            >
              編號 1/2
            </button>
            <button
              type="button"
              disabled={selectedForBulk.size === 0}
              onClick={() => handleBulkAutoNumber("clear")}
              className="h-7 px-2.5 rounded-full text-[11px] font-bold bg-mirage-100 dark:bg-mirage-800 hover:bg-mirage-200 dark:hover:bg-mirage-700 text-mirage-600 dark:text-mirage-300 disabled:opacity-35 outline-none transition-colors"
            >
              清編號
            </button>
            <button
              type="button"
              disabled={selectedForBulk.size === 0}
              onClick={handleBulkExportIndividualSheets}
              title="將已勾選的角色分別匯出為獨立 JSON 角色卡"
              className="h-7 px-2.5 rounded-full text-[11px] font-black bg-[#9c81d8]/20 hover:bg-[#9c81d8]/35 text-[#7c3aed] dark:text-[#bb99ff] border border-[#bb99ff]/40 disabled:opacity-35 outline-none transition-colors inline-flex items-center gap-1"
            >
              <DownloadIcon className="size-3" />
              <span>匯出卡</span>
            </button>
            <button
              type="button"
              disabled={selectedForBulk.size < 2}
              onClick={() => handleBulkSyncGroup(false)}
              className="h-7 px-2.5 rounded-full text-[11px] font-black bg-violet-500/15 hover:bg-violet-500/25 text-violet-600 dark:text-violet-300 border border-violet-400/35 disabled:opacity-35 outline-none transition-colors inline-flex items-center gap-1 ml-auto"
            >
              <Link2Icon className="size-3" />
              <span>綁定群組</span>
            </button>
            {anySelectedHasSyncGroup && (
              <button
                type="button"
                onClick={() => handleBulkSyncGroup(true)}
                className="h-7 px-2.5 rounded-full text-[11px] font-bold bg-rose-500/15 hover:bg-rose-500/25 text-rose-500 dark:text-rose-300 border border-rose-400/35 outline-none transition-colors"
              >
                解綁
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <Select value={bulkCategory} onValueChange={setBulkCategory}>
              <SelectTrigger className="flex-1 h-8 rounded-full font-bold text-xs bg-mirage-50 dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 outline-none">
                <SelectValue placeholder="變更標籤" />
              </SelectTrigger>
              <SelectContent className="rounded-2xl z-[9999]">
                <SelectItem value="unchanged" className="rounded-xl">
                  不變
                </SelectItem>
                {fullCategories.map((c) => (
                  <SelectItem key={c.id} value={c.id} className={cn("rounded-xl text-xs font-bold", c.color)}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={bulkPerm} onValueChange={setBulkPerm}>
              <SelectTrigger className="flex-1 h-8 rounded-full font-bold text-xs bg-mirage-50 dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 outline-none">
                <SelectValue placeholder="變更權限" />
              </SelectTrigger>
              <SelectContent className="rounded-2xl z-[9999]">
                <SelectItem value="unchanged" className="rounded-xl font-bold">
                  不變
                </SelectItem>
                <SelectItem value="edit" className="rounded-xl text-emerald-600 font-bold">
                  開放編輯
                </SelectItem>
                <SelectItem value="readonly" className="rounded-xl text-amber-500 font-bold">
                  唯讀
                </SelectItem>
                <SelectItem value="name_only" className="rounded-xl text-sky-500 font-bold">
                  僅名字
                </SelectItem>
                <SelectItem value="hidden" className="rounded-xl text-red-500 font-bold">
                  隱藏
                </SelectItem>
              </SelectContent>
            </Select>
            <button
              type="button"
              onClick={handleBulkInitiative}
              disabled={selectedForBulk.size === 0}
              className="flex-1 h-8 rounded-full font-black text-xs shadow-sm flex items-center justify-center gap-1 bg-mirage-100 dark:bg-mirage-800 border border-mirage-200 dark:border-mirage-700 text-mirage-800 dark:text-mirage-100 hover:bg-mirage-200 dark:hover:bg-mirage-700 disabled:opacity-35 transition-colors outline-none"
            >
              擲先攻
            </button>
            <button
              type="button"
              onClick={handleApplyBulkEdit}
              disabled={selectedForBulk.size === 0}
              style={{ backgroundColor: "#bb99ff", color: "#0f172a" }}
              className="flex-1 h-8 rounded-full font-black text-xs shadow-sm flex items-center justify-center gap-1 transition-opacity hover:opacity-85 disabled:opacity-35 outline-none"
            >
              <CheckIcon className="size-4" /> 執行
            </button>
          </div>
        </div>
      )}
    </div>
  );
}