import { useEffect, useState, useRef } from "react";
import OBR from "@owlbear-rodeo/sdk";
import Token from "@/metadataHelpers/TokenType";
import { parseItems } from "@/metadataHelpers/itemMetadataHelpers";
import { getName, NAME_METADATA_ID } from "@/metadataHelpers/nameHelpers";
import { getPluginId, PLUGIN_METADATA_ID } from "@/getPluginId";
import { HEALTH_METADATA_ID, MAX_HEALTH_METADATA_ID, ARMOR_CLASS_METADATA_ID, TEMP_HEALTH_METADATA_ID } from "@/metadataHelpers/itemMetadataIds";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { PersonIcon, EyeOpenIcon, EyeClosedIcon, Pencil1Icon, EnterIcon, PlusIcon, TrashIcon, MixerHorizontalIcon, CheckIcon, ListBulletIcon, GridIcon, MixerVerticalIcon, LayersIcon, TextIcon } from "@radix-ui/react-icons";
import { cn } from "@/lib/utils";

function playClickSound() {
  try { const audio = new Audio('/click.mp3'); audio.volume = 0.15; audio.play().catch(() => { }); } catch (e) { }
}

const isCharacterToken = (i: any) => {
    if (i.layer !== "CHARACTER" && i.layer !== "MOUNT") return false;
    if (Object.keys(i.metadata || {}).some(k => k.startsWith("eu.armindo.embers"))) return false;
    const url = i.image?.url || "";
    if (url.toLowerCase().includes(".webm") || url.toLowerCase().includes(".mp4")) return false;
    return true;
};

const generateItemsHash = (items: any[]) => {
  return items.map(i => {
    const m = (i.metadata[PLUGIN_METADATA_ID] as any) || {};
    return `${i.id}|${i.visible}|${i.text?.plainText || i.name}|${m.sheetCategory || ""}|${m.sheetPermission || ""}|${m[HEALTH_METADATA_ID] || 0}|${m[MAX_HEALTH_METADATA_ID] || 0}|${m[ARMOR_CLASS_METADATA_ID] || 0}`;
  }).join('||');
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
  { color: "text-pink-500", bg: "bg-pink-500" }
];

function DebouncedWheelInput({ value, onChange, className }: { value: number; onChange: (val: number) => void; className?: string; }) {
  const [localVal, setLocalVal] = useState(value.toString());
  useEffect(() => {
    setLocalVal(value.toString());
  }, [value]);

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
            onChange(parseInt(val, 10));
          }
        }
      }}
      onBlur={() => {
        if (localVal === "" || localVal === "-") {
          setLocalVal("0");
          onChange(0);
        }
      }}
      className={cn("min-w-0 outline-none focus:ring-0 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none [-moz-appearance:textfield]", className)}
    />
  );
}

export default function BulkEditor() {
  const [tokens, setTokens] = useState<Token[]>([]);
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  
  // Setup random titles for GM
  const gmTitles = [
    "這次要移動什麼呢...",
    "這次該派誰出馬呢？",
    "在陰影中指手畫腳...",
    "給他們來點小驚喜",
    "你翻開了下一頁...",
    "這群倒楣鬼快到了...",
    "你正冷眼看著一切",
    "這是...龍與地下城....",
    "要不要擲個暗骰?",
    "總覽資訊"
  ];
  const [headerTitle] = useState(() => gmTitles[Math.floor(Math.random() * gmTitles.length)]);

  const [mapSelection, setMapSelection] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<"list" | "grid">(() => {
    const savedMode = localStorage.getItem("bulkEditorViewMode");
    return (savedMode === "grid" || savedMode === "list") ? savedMode : "list";
  });
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [isManagingCategories, setIsManagingCategories] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [newCatColor, setNewCatColor] = useState(COLOR_OPTIONS[3]);
  const [isBulkEditMode, setIsBulkEditMode] = useState(false);
  
  const [selectedForBulk, setSelectedForBulk] = useState<Set<string>>(new Set());
  const [bulkHp, setBulkHp] = useState("");
  const [bulkMaxHp, setBulkMaxHp] = useState("");
  const [bulkTempHp, setBulkTempHp] = useState("");
  const [bulkAc, setBulkAc] = useState("");
  const [bulkPerm, setBulkPerm] = useState("unchanged");
  const [bulkCategory, setBulkCategory] = useState("unchanged");
  const lastItemsHashRef = useRef<string>("");
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hasLongPressed = useRef(false); // Add this flag to track actual long press execution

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

    const loadAllData = async () => {
      try {
        const items = await OBR.scene.items.getItems(isCharacterToken);
        lastItemsHashRef.current = generateItemsHash(items);
        setTokens(parseItems(items));

        const sceneMeta = await OBR.scene.getMetadata();
        if (sceneMeta[CATEGORIES_META_ID]) {
          setCategories(sceneMeta[CATEGORIES_META_ID] as any);
        } else {
          setCategories(DEFAULT_CATEGORIES);
        }

        const selected = await OBR.player.getSelection();
        if (selected) setMapSelection(selected);

        const unsubs = [
          OBR.scene.items.onChange(items => {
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
          OBR.scene.onMetadataChange(meta => {
            if (meta[CATEGORIES_META_ID]) {
              setCategories(meta[CATEGORIES_META_ID] as any);
            } else {
              setCategories(DEFAULT_CATEGORIES);
            }
          }),
          OBR.player.onChange(player => setMapSelection(player.selection || []))
        ];
        
        return () => unsubs.forEach(u => u());
      } catch (error) {
        console.error("BulkEditor error:", error);
      }
    };

    let cleanupFunction: (() => void) | undefined;
    OBR.onReady(async () => {
      const isSceneReady = await OBR.scene.isReady();
      if (isSceneReady) {
        cleanupFunction = await loadAllData();
      } else {
        const unsubReady = OBR.scene.onReadyChange(async (ready) => {
          if (ready) {
            cleanupFunction = await loadAllData();
            unsubReady();
          }
        });
      }
    });

    return () => {
      if (timeoutId) clearTimeout(timeoutId);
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

  const togglePermission = async (tokenId: string, currentPerm: string) => {
    playClickSound();
    const nextPerm = currentPerm === "edit" ? "readonly" : currentPerm === "readonly" ? "name_only" : currentPerm === "name_only" ? "hidden" : "edit";
    
    await OBR.scene.items.updateItems([tokenId], (items) => {
      for (const item of items) {
        const metadata = (item.metadata[getPluginId("metadata")] as any) || {};
        const actualCurrentPerm = metadata.sheetPermission || "edit";
        metadata.sheetPermission = nextPerm;
        item.metadata[getPluginId("metadata")] = metadata;

        const savedName = (item.metadata[getPluginId(NAME_METADATA_ID)] as string) || "";
        const currentText = (item as any).text?.plainText || "";
        const currentItemName = item.name || currentText;

        let realName = savedName;
        if (actualCurrentPerm !== "hidden") {
          realName = currentItemName;
        } else if (currentItemName.trim() !== "") {
          realName = currentItemName;
        }

        if (nextPerm === "hidden") {
          item.metadata[getPluginId(NAME_METADATA_ID)] = realName;
          item.name = "";
          if ((item as any).text) (item as any).text.plainText = "";
        } else {
          if (realName) {
            item.metadata[getPluginId(NAME_METADATA_ID)] = realName;
            item.name = realName;
            if ((item as any).text) (item as any).text.plainText = realName;
          }
        }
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

  const handleApplyBulkEdit = async () => {
    if (selectedForBulk.size === 0) return;
    playClickSound();

    await OBR.scene.items.updateItems(Array.from(selectedForBulk), (items) => {
      for (const item of items) {
        const meta = (item.metadata[getPluginId("metadata")] as any) || {};
        
        if (bulkHp.trim() !== "") {
          const str = bulkHp.trim();
          let currentHp = meta[HEALTH_METADATA_ID] !== undefined ? meta[HEALTH_METADATA_ID] : 0;
          if (str.startsWith("+")) meta[HEALTH_METADATA_ID] = currentHp + (parseInt(str.substring(1)) || 0);
          else if (str.startsWith("-")) meta[HEALTH_METADATA_ID] = currentHp - (parseInt(str.substring(1)) || 0);
          else meta[HEALTH_METADATA_ID] = parseInt(str) || 0;
        }
        if (bulkMaxHp.trim() !== "") meta[MAX_HEALTH_METADATA_ID] = parseInt(bulkMaxHp) || 0;
        if (bulkTempHp.trim() !== "") meta[TEMP_HEALTH_METADATA_ID] = parseInt(bulkTempHp) || 0;
        if (bulkAc.trim() !== "") meta[ARMOR_CLASS_METADATA_ID] = parseInt(bulkAc) || 0;
        if (bulkCategory !== "unchanged") meta.sheetCategory = bulkCategory;
        
        if (bulkPerm !== "unchanged") {
          const actualCurrentPerm = meta.sheetPermission || "edit";
          meta.sheetPermission = bulkPerm;
          
          const savedName = (item.metadata[getPluginId(NAME_METADATA_ID)] as string) || "";
          const currentText = (item as any).text?.plainText || "";
          const currentItemName = item.name || currentText;

          let realName = savedName;
          if (actualCurrentPerm !== "hidden") {
            realName = currentItemName;
          } else if (currentItemName.trim() !== "") {
            realName = currentItemName;
          }

          if (bulkPerm === "hidden") {
            item.metadata[getPluginId(NAME_METADATA_ID)] = realName;
            item.name = "";
            if ((item as any).text) (item as any).text.plainText = "";
          } else {
            if (realName) {
              item.metadata[getPluginId(NAME_METADATA_ID)] = realName;
              item.name = realName;
              if ((item as any).text) (item as any).text.plainText = realName;
            }
          }
        }
        item.metadata[getPluginId("metadata")] = meta;
      }
    });

    setBulkHp(""); setBulkMaxHp(""); setBulkTempHp(""); setBulkAc(""); setBulkPerm("unchanged"); setBulkCategory("unchanged");
    setIsBulkEditMode(false);
    setSelectedForBulk(new Set());
  };

  // Process bulk initiative roll locally and dispatch directly to the initiative tracker
  const handleBulkInitiative = async () => {
    if (selectedForBulk.size === 0) return;
    playClickSound();

    await OBR.scene.items.updateItems(Array.from(selectedForBulk), (items) => {
      for (const item of items) {
        const tokenData = tokens.find(t => t.item.id === item.id);
        const dexScore = tokenData?.abilities?.dex || 10;
        const dexMod = Math.floor((dexScore - 10) / 2);
        
        const roll = Math.floor(Math.random() * 20) + 1;
        const total = roll + dexMod;

        const INITIATIVE_META_ID = "com.pretty-initiative/metadata";
        const initMeta = (item.metadata[INITIATIVE_META_ID] as any) || {
          active: false,
          ready: true,
          group: 1, 
          groupIndex: -1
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
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [mapSelection]);

  const getEffectiveCategory = (itemMeta: any) => {
    const catId = itemMeta?.sheetCategory || "uncategorized";
    if (catId === "uncategorized") return catId;
    if (categories.some(c => c.id === catId)) return catId;
    return "uncategorized";
  };

  const displayTokens = tokens.filter(t => {
    const meta = (t.item.metadata[getPluginId("metadata")] as any) || {};
    const catId = getEffectiveCategory(meta);
    if (categoryFilter !== "all" && catId !== categoryFilter) return false;
    return true;
  });

  const fullCategories = [...categories, { id: "uncategorized", label: "面目模糊的個體...", color: "text-mirage-400", bg: "bg-mirage-400" }];

  return (
    <div className="relative h-screen w-full flex flex-col bg-mirage-50 dark:bg-mirage-950 text-mirage-900 dark:text-mirage-50 font-sans overflow-hidden">
      
      <div className="flex-none flex flex-col gap-3 p-4 pb-3 border-b border-mirage-200 dark:border-mirage-800 bg-mirage-50/95 dark:bg-mirage-950/95 backdrop-blur-md z-30 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-black tracking-tight shrink-0">{headerTitle}</h2>
          
          <div className="flex items-center gap-2">
            <div className="flex items-center bg-mirage-200/50 dark:bg-mirage-800/50 rounded-full p-1 gap-1 mr-1 shrink-0">
              <button tabIndex={-1} onClick={() => { playClickSound(); setViewMode("list"); }} className={cn("p-1.5 rounded-full transition-colors outline-none", viewMode === "list" ? "bg-white dark:bg-mirage-700 shadow-sm text-mirage-900 dark:text-white" : "text-mirage-500 hover:text-mirage-800 dark:text-mirage-400 dark:hover:text-white")} title="清單檢視">
                <ListBulletIcon className="size-4" />
              </button>
              <button tabIndex={-1} onClick={() => { playClickSound(); setViewMode("grid"); }} className={cn("p-1.5 rounded-full transition-colors outline-none", viewMode === "grid" ? "bg-white dark:bg-mirage-700 shadow-sm text-mirage-900 dark:text-white" : "text-mirage-500 hover:text-mirage-800 dark:text-mirage-400 dark:hover:text-white")} title="網格檢視">
                <GridIcon className="size-4" />
              </button>
            </div>

            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="w-14 h-8 rounded-full px-2.5 flex justify-between items-center bg-white dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 shadow-sm outline-none" title="篩選標籤">
                <MixerVerticalIcon className="size-4 shrink-0" />
              </SelectTrigger>
              <SelectContent className="rounded-2xl z-[9999]">
                <SelectItem value="all" className="text-xs font-bold rounded-xl">所有項目</SelectItem>
                {fullCategories.map(c => <SelectItem key={c.id} value={c.id} className={cn("text-xs font-bold rounded-xl", c.color)}>{c.label}</SelectItem>)}
              </SelectContent>
            </Select>
            <Button size="icon" variant={isManagingCategories ? "ghost" : "outline"} onClick={() => { playClickSound(); setIsManagingCategories(!isManagingCategories); }} className="h-8 w-8 rounded-full shadow-sm transition-opacity hover:opacity-80 border-mirage-200 dark:border-mirage-800" style={isManagingCategories ? { backgroundColor: "#bb99ff", color: "#0f172a", border: "none" } : {}} title="分類標籤管理">
              <MixerHorizontalIcon className="size-4" />
            </Button>
            <Button size="icon" variant={isBulkEditMode ? "ghost" : "outline"} onClick={() => { playClickSound(); setIsBulkEditMode(!isBulkEditMode); if (isBulkEditMode) setSelectedForBulk(new Set()); }} className="h-8 w-8 rounded-full shadow-sm transition-opacity hover:opacity-80 border-mirage-200 dark:border-mirage-800" style={isBulkEditMode ? { backgroundColor: "#bb99ff", color: "#0f172a", border: "none" } : {}} title="進入批次編輯">
              <LayersIcon className="size-4" />
            </Button>
          </div>
        </div>

        {isManagingCategories && (
          <div className="flex flex-col gap-3 bg-white dark:bg-mirage-900 p-4 rounded-3xl border border-mirage-200 dark:border-mirage-800 shadow-sm animate-in fade-in slide-in-from-top-2">
            <div className="text-sm font-bold mb-1">編輯分類標籤</div>
            <div className="flex flex-wrap gap-2">
              {categories.map(c => (
                <div key={c.id} className={cn("flex items-center gap-1.5 px-2 py-1.5 rounded-full border shadow-sm text-xs font-bold focus-within:ring-2 focus-within:ring-primary transition-all bg-mirage-50 dark:bg-mirage-950 border-mirage-200 hover:border-mirage-400", c.color)}>
                  <Select value={c.bg} onValueChange={(v) => {
                    const newColor = COLOR_OPTIONS.find(o => o.bg === v) || COLOR_OPTIONS[0];
                    handleSaveCategories(categories.map(cat => cat.id === c.id ? { ...cat, color: newColor.color, bg: newColor.bg } : cat));
                  }}>
                    <SelectTrigger className="w-5 h-5 p-0 border-none shadow-none bg-transparent hover:scale-110 transition-transform outline-none">
                      <div className={cn("w-2 h-2 rounded-full mx-auto", c.bg)} />
                    </SelectTrigger>
                    <SelectContent className="min-w-[64px] rounded-xl z-[9999]">
                      {COLOR_OPTIONS.map(o => <SelectItem key={o.bg} value={o.bg} className="flex justify-center"><div className={cn("w-3 h-3 rounded-full", o.bg)} /></SelectItem>)}
                    </SelectContent>
                  </Select>
                  <input
                    className="bg-transparent border-none outline-none max-w-[80px] text-ellipsis placeholder:text-mirage-300 ml-1"
                    defaultValue={c.label}
                    onBlur={(e) => {
                      const newLabel = e.target.value.trim();
                      if (newLabel && newLabel !== c.label) {
                        handleSaveCategories(categories.map(cat => cat.id === c.id ? { ...cat, label: newLabel } : cat));
                      } else {
                        e.target.value = c.label;
                      }
                    }}
                    onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                  />
                  <button onClick={() => { playClickSound(); handleSaveCategories(categories.filter(cat => cat.id !== c.id)); }} className="ml-1 text-mirage-400 hover:text-red-500 outline-none"><TrashIcon className="size-3.5" /></button>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-2 mt-2 pt-3 border-t border-mirage-100 dark:border-mirage-800">
              <Input placeholder="輸入新標籤名稱" value={newCatName} onChange={e => setNewCatName(e.target.value)} className="h-8 text-xs font-bold rounded-full bg-mirage-50 dark:bg-mirage-950 w-full" />
              <Select value={newCatColor.bg} onValueChange={v => setNewCatColor(COLOR_OPTIONS.find(o => o.bg === v) || COLOR_OPTIONS[0])}>
                <SelectTrigger className="w-16 h-8 rounded-full bg-mirage-50 dark:bg-mirage-950 border-mirage-200 shadow-none"><div className={cn("w-3 h-3 rounded-full mx-auto", newCatColor.bg)} /></SelectTrigger>
                <SelectContent className="min-w-[64px] rounded-xl z-[9999]">{COLOR_OPTIONS.map(o => <SelectItem key={o.bg} value={o.bg} className="flex justify-center"><div className={cn("w-3 h-3 rounded-full", o.bg)} /></SelectItem>)}</SelectContent>
              </Select>
              <Button onClick={() => { playClickSound(); if (newCatName) { handleSaveCategories([...categories, { id: "cat_" + Date.now(), label: newCatName, color: newCatColor.color, bg: newCatColor.bg }]); setNewCatName(""); } }} disabled={!newCatName} variant="ghost" className="h-8 rounded-full px-4 text-xs font-bold border-none transition-opacity hover:opacity-80" style={{ backgroundColor: "#bb99ff", color: "#0f172a" }}>
                <PlusIcon className="mr-1 size-3.5" /> 新增
              </Button>
            </div>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4 pb-32 [&::-webkit-scrollbar]:hidden scroll-smooth">
        {tokens.length === 0 ? (
          <p className="text-mirage-500 text-sm font-bold text-center mt-6">沒有偵測到有效角色</p>
        ) : displayTokens.length === 0 ? (
          <p className="text-mirage-500 text-sm font-bold text-center mt-6">此分類標籤下沒有角色</p>
        ) : (
          <div className="flex flex-col gap-5 z-0">
            {isBulkEditMode && (
              <div className="flex items-center gap-2 mb-[-10px] pl-2 cursor-pointer" onClick={() => selectAllTokens(displayTokens.map(t => t.item.id))}>
                <Checkbox checked={selectedForBulk.size === displayTokens.length && displayTokens.length > 0} className="w-4 h-4 rounded-full" />
                <span className="text-xs font-bold text-mirage-600">全選所有目標</span>
              </div>
            )}
            
            {fullCategories.map(group => {
              const groupTokens = displayTokens.filter(t => {
                const meta = (t.item.metadata[getPluginId("metadata")] as any) || {};
                return getEffectiveCategory(meta) === group.id;
              });

              if (groupTokens.length === 0) return null;

              return (
                <div key={group.id} className="flex flex-col gap-2.5">
                  <div className="flex items-center gap-2 mb-1 pl-1">
                    {isBulkEditMode && (
                      <Checkbox
                        checked={groupTokens.length > 0 && groupTokens.every(t => selectedForBulk.has(t.item.id))}
                        onCheckedChange={(checked) => {
                          playClickSound();
                          const newSet = new Set(selectedForBulk);
                          if (checked) groupTokens.forEach(t => newSet.add(t.item.id));
                          else groupTokens.forEach(t => newSet.delete(t.item.id));
                          setSelectedForBulk(newSet);
                        }}
                        className="w-4 h-4 rounded-full mr-1 transition-transform data-[state=checked]:scale-110"
                      />
                    )}
                    <div className={cn("w-1.5 h-4 rounded-full shadow-sm", group.bg)}></div>
                    <h3 className={cn("text-xs font-black tracking-wide", group.color)}>{group.label}</h3>
                    <span className="text-[10px] font-bold text-mirage-400 bg-mirage-200/50 dark:bg-mirage-800/50 px-1.5 rounded-full">{groupTokens.length}</span>
                  </div>

                  {viewMode === "list" ? (
                    <div className="flex flex-col gap-2.5">
                      {groupTokens.map(t => {
                        const imageUrl = (t.item as any).image?.url;
                        const meta = (t.item.metadata[getPluginId("metadata")] as any) || {};
                        const sheetPermission = meta.sheetPermission || "edit";
                        const sheetCategory = getEffectiveCategory(meta);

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
                              <Checkbox checked={isSelected} onCheckedChange={() => toggleBulkSelection(t.item.id)} className="w-5 h-5 rounded-full mr-1 shrink-0 transition-transform data-[state=checked]:scale-110" />
                            )}
                            <div 
                               className={cn("flex flex-col gap-2 bg-white dark:bg-mirage-900 p-3 rounded-[1.5rem] shadow-sm hover:shadow-md flex-grow group cursor-pointer outline-none focus:outline-none focus-visible:outline-none border-2 border-solid", isSelected || isSelectedOnMap ? "border-[#bb99ff]" : "border-mirage-100 dark:border-mirage-800 hover:border-[#bb99ff]/50")}
                              onClick={(e) => {
                                const target = e.target as HTMLElement;
                                if (target.tagName === 'INPUT' || target.closest('button') || target.closest('[role="combobox"]')) return;
                                playClickSound();
                                if (isSelectedOnMap) OBR.player.deselect([t.item.id]);
                                else OBR.player.select([t.item.id]);
                              }}
                            >
                              <div className="flex items-center gap-3">
                                <div className="shrink-0 relative">
                                  {imageUrl ? (
                                    <img src={imageUrl} draggable={false} className="w-12 h-12 rounded-full object-cover border-2 border-mirage-100 dark:border-mirage-800 shadow-sm group-hover:scale-105 transition-transform" />
                                  ) : (
                                    <div className="w-12 h-12 rounded-full bg-mirage-100 dark:bg-mirage-800 flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform"><PersonIcon className="size-6 text-mirage-400" /></div>
                                  )}
                                </div>
                                <div className="flex flex-col flex-grow overflow-hidden gap-1.5">
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-sm truncate text-mirage-800 dark:text-mirage-100 group-hover:text-[#bb99ff] transition-colors">{getName(t.item, true)}</span>
                                    <Select value={sheetCategory} onValueChange={v => { playClickSound(); updateTokenData(t.item.id, "sheetCategory", v); }}>
                                      <SelectTrigger className="w-[75px] h-6 bg-mirage-50 dark:bg-mirage-950 rounded-full text-[10px] font-bold border border-mirage-200 dark:border-mirage-800 px-2 shadow-sm outline-none">
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent position="popper" sideOffset={4} className="rounded-2xl z-[9999] min-w-[100px]">
                                        {fullCategories.map(c => <SelectItem key={c.id} value={c.id} className={cn("text-xs font-bold rounded-xl", c.color)}>{c.label}</SelectItem>)}
                                      </SelectContent>
                                    </Select>
                                  </div>

                                  <div className="flex gap-1.5 items-center flex-nowrap overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
                                    <div className="flex items-center bg-red-50 dark:bg-red-950/30 rounded-full px-1.5 py-0.5 border border-red-100 dark:border-red-900/50 shrink-0">
                                      <span className="text-[10px] font-black text-red-500 mr-1">HP</span>
                                      <DebouncedWheelInput value={t.health} onChange={(v) => updateTokenData(t.item.id, HEALTH_METADATA_ID, v)} className="w-8 h-5 text-center text-[11px] font-black bg-white dark:bg-mirage-950 rounded-full border-none shadow-sm p-0" />
                                      <span className="text-[10px] font-black text-red-300 mx-0.5">/</span>
                                      <DebouncedWheelInput value={t.maxHealth} onChange={(v) => updateTokenData(t.item.id, MAX_HEALTH_METADATA_ID, v)} className="w-8 h-5 text-center text-[11px] font-black bg-white dark:bg-mirage-950 rounded-full border-none shadow-sm p-0" />
                                    </div>
                                    <div className="flex items-center bg-emerald-50 dark:bg-emerald-950/30 rounded-full px-1.5 py-0.5 border border-emerald-100 dark:border-emerald-900/50 shrink-0">
                                      <span className="text-[10px] font-black text-emerald-600 dark:text-emerald-400 mr-1">臨時</span>
                                      <DebouncedWheelInput value={t.tempHealth} onChange={(v) => updateTokenData(t.item.id, TEMP_HEALTH_METADATA_ID, v)} className="w-8 h-5 text-center text-[11px] font-black bg-white dark:bg-mirage-950 rounded-full border-none shadow-sm p-0" />
                                    </div>
                                    <div className="flex items-center bg-blue-50 dark:bg-blue-950/30 rounded-full px-1.5 py-0.5 border border-blue-100 dark:border-blue-900/50 shrink-0">
                                      <span className="text-[10px] font-black text-blue-600 dark:text-blue-400 mr-1">AC</span>
                                      <DebouncedWheelInput value={t.armorClass} onChange={(v) => updateTokenData(t.item.id, ARMOR_CLASS_METADATA_ID, v)} className="w-8 h-5 text-center text-[11px] font-black bg-white dark:bg-mirage-950 rounded-full border-none shadow-sm p-0" />
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1 shrink-0 ml-auto pl-1">
                                  <Button size="icon" variant="ghost" onClick={() => togglePermission(t.item.id, sheetPermission)}
                                    className={cn("h-8 w-8 rounded-full shadow-sm transition-colors border", sheetPermission === "edit" ? "bg-white text-emerald-600 border-emerald-200 hover:bg-emerald-50 dark:bg-mirage-900 dark:border-emerald-900" : sheetPermission === "readonly" ? "bg-white text-amber-500 border-amber-200 hover:bg-amber-50 dark:bg-mirage-900 dark:border-amber-900" : sheetPermission === "name_only" ? "bg-white text-sky-500 border-sky-200 hover:bg-sky-50 dark:bg-mirage-900 dark:border-sky-900" : "bg-white text-red-500 border-red-200 hover:bg-red-50 dark:bg-mirage-900 dark:border-red-900")}
                                    title={sheetPermission === "edit" ? "公開編輯模式" : sheetPermission === "readonly" ? "公開唯讀模式" : sheetPermission === "name_only" ? "僅顯示名字與血條" : "已對玩家隱藏"}
                                  >
                                    {sheetPermission === "edit" && <Pencil1Icon className="size-4" />}
                                    {sheetPermission === "readonly" && <EyeOpenIcon className="size-4" />}
                                    {sheetPermission === "name_only" && <TextIcon className="size-4" />}
                                    {sheetPermission === "hidden" && <EyeClosedIcon className="size-4" />}
                                  </Button>
                                  <Button size="icon" variant="secondary" onClick={(e) => { e.stopPropagation(); playClickSound(); window.openCharacterSheet && window.openCharacterSheet(t.item.id); }} className="h-8 w-8 rounded-full bg-mirage-100 dark:bg-mirage-800 hover:bg-mirage-200 dark:hover:bg-mirage-700 text-mirage-700 dark:text-mirage-300 shadow-sm border border-mirage-200 dark:border-mirage-700 transition-colors" title="開啟詳細角色卡">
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
                      {groupTokens.map(t => {
                        const imageUrl = (t.item as any).image?.url;
                        const isSelected = selectedForBulk.has(t.item.id);
                        const isSelectedOnMap = mapSelection.includes(t.item.id);
                        const isFaded = mapSelection.length > 0 && !isSelectedOnMap;
                        const healthPercent = Math.max(0, Math.min(100, (t.health / Math.max(1, t.maxHealth)) * 100));

                        return (
                          <div
                            key={t.item.id}
                            id={`token-${t.item.id}`}
                            className={cn(
                              "relative flex flex-col items-center p-3 bg-white dark:bg-mirage-900 rounded-2xl shadow-sm cursor-pointer select-none outline-none focus:outline-none focus-visible:outline-none group hover:shadow-md border-2 border-solid",
                              isSelected || isSelectedOnMap ? "border-[#bb99ff]" : "border-mirage-100 dark:border-mirage-800 hover:border-[#bb99ff]/50",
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
                              <div className="absolute top-2 left-2 z-10">
                                <Checkbox checked={isSelected} onCheckedChange={() => toggleBulkSelection(t.item.id)} className="w-4 h-4 rounded-full transition-transform data-[state=checked]:scale-110" />
                              </div>
                            )}
                            
                            <div className="shrink-0 relative">
                              {imageUrl ? (
                                <img src={imageUrl} draggable={false} className="w-12 h-12 sm:w-14 sm:h-14 rounded-full object-cover border-2 border-mirage-100 dark:border-mirage-800 shadow-sm group-hover:scale-105 transition-transform" />
                              ) : (
                                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-mirage-100 dark:bg-mirage-800 flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform"><PersonIcon className="size-6 text-mirage-400" /></div>
                              )}
                            </div>
                            <span className="font-bold text-xs mt-2 truncate w-full text-center text-mirage-800 dark:text-mirage-100 group-hover:text-[#bb99ff] transition-colors">{getName(t.item, true)}</span>
                            <div className="w-full h-1.5 bg-red-100 dark:bg-red-950/40 rounded-full mt-1.5 overflow-hidden">
                              <div className="h-full transition-all duration-300" style={{ width: `${healthPercent}%`, backgroundColor: healthPercent >= 75 ? "#84cc16" : healthPercent >= 50 ? "#eab308" : healthPercent >= 25 ? "#f97316" : "#ef4444" }}></div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {isBulkEditMode && (
        <div className="absolute bottom-4 left-4 right-4 bg-white/85 dark:bg-mirage-900/85 backdrop-blur-xl border border-mirage-200 dark:border-mirage-700 shadow-[0_8px_30px_rgba(0,0,0,0.15)] p-4 flex flex-col gap-3 z-50 rounded-2xl animate-in slide-in-from-bottom-4 zoom-in-95">
          <div className="grid grid-cols-4 gap-2">
            <div className="flex flex-col gap-1">
              <span className="text-[10px] font-bold text-mirage-500 ml-1">HP 調整</span>
              <Input placeholder="可輸入 +5/-2" value={bulkHp} onChange={e => setBulkHp(e.target.value)} className="h-8 text-xs font-bold rounded-full bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900/50 text-center placeholder:text-red-300" />
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-[10px] font-bold text-mirage-500 ml-1">覆寫 HP</span>
              <Input type="text" inputMode="numeric" placeholder="不變" value={bulkMaxHp} onChange={e => { if (/^-?\d*$/.test(e.target.value)) setBulkMaxHp(e.target.value) }} className="h-8 text-xs font-bold rounded-full bg-mirage-50 dark:bg-mirage-900 border-mirage-200 text-center" />
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-[10px] font-bold text-mirage-500 ml-1">覆寫 Temp</span>
              <Input type="text" inputMode="numeric" placeholder="不變" value={bulkTempHp} onChange={e => { if (/^-?\d*$/.test(e.target.value)) setBulkTempHp(e.target.value) }} className="h-8 text-xs font-bold rounded-full bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 text-center" />
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-[10px] font-bold text-mirage-500 ml-1">覆寫 AC</span>
              <Input type="text" inputMode="numeric" placeholder="不變" value={bulkAc} onChange={e => { if (/^-?\d*$/.test(e.target.value)) setBulkAc(e.target.value) }} className="h-8 text-xs font-bold rounded-full bg-blue-50 dark:bg-blue-950/30 border-blue-200 text-center" />
            </div>
          </div>
          <div className="flex items-center gap-2 mt-1">
            <Select value={bulkCategory} onValueChange={setBulkCategory}>
              <SelectTrigger className="flex-1 h-9 rounded-full font-bold text-xs bg-mirage-50 dark:bg-mirage-900 border-mirage-200 outline-none"><SelectValue placeholder="變更標籤" /></SelectTrigger>
              <SelectContent className="rounded-2xl z-[9999]"><SelectItem value="unchanged" className="rounded-xl">不變</SelectItem>{fullCategories.map(c => <SelectItem key={c.id} value={c.id} className={cn("rounded-xl text-xs font-bold", c.color)}>{c.label}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={bulkPerm} onValueChange={setBulkPerm}>
              <SelectTrigger className="flex-1 h-9 rounded-full font-bold text-xs bg-mirage-50 dark:bg-mirage-900 border-mirage-200 outline-none"><SelectValue placeholder="變更權限" /></SelectTrigger>
              <SelectContent className="rounded-2xl z-[9999]">
                <SelectItem value="unchanged" className="rounded-xl font-bold">不變</SelectItem>
                <SelectItem value="edit" className="rounded-xl text-emerald-600 font-bold">開放編輯</SelectItem>
                <SelectItem value="readonly" className="rounded-xl text-amber-500 font-bold">唯讀</SelectItem>
                <SelectItem value="name_only" className="rounded-xl text-sky-500 font-bold">僅名字</SelectItem>
                <SelectItem value="hidden" className="rounded-xl text-red-500 font-bold">隱藏</SelectItem>
              </SelectContent>
            </Select>
            <Button onClick={handleBulkInitiative} disabled={selectedForBulk.size === 0} variant="outline" className="flex-1 h-9 rounded-full font-black text-xs shadow-sm flex items-center justify-center gap-1 border-mirage-200 dark:border-mirage-700 hover:bg-mirage-100 dark:hover:bg-mirage-800 transition-colors">
              擲先攻
            </Button>
            <Button onClick={handleApplyBulkEdit} disabled={selectedForBulk.size === 0} variant="ghost" className="flex-1 h-9 rounded-full font-black text-xs shadow-sm flex items-center justify-center gap-1 border-none transition-opacity hover:opacity-80" style={{ backgroundColor: "#bb99ff", color: "#0f172a" }}>
              <CheckIcon className="size-4" /> 執行
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}