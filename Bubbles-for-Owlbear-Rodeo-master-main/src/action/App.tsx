// 檔案路徑: src/action/App.tsx

import { useEffect, useState, useRef, useMemo } from "react";
import OBR from "@owlbear-rodeo/sdk";
import { TooltipProvider } from "@/components/ui/tooltip";
import BulkEditor from "./BulkEditor";
import Token, { Compendium } from "@/metadataHelpers/TokenType";
import { parseItems } from "@/metadataHelpers/itemMetadataHelpers";
import { getPluginId, PLUGIN_METADATA_ID } from "@/getPluginId";
import { HEALTH_METADATA_ID, MAX_HEALTH_METADATA_ID, ARMOR_CLASS_METADATA_ID } from "@/metadataHelpers/itemMetadataIds";
import { PersonIcon, GridIcon, ListBulletIcon, EnterIcon, MixerVerticalIcon } from "@radix-ui/react-icons";
// 移除未使用的 SelectValue
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import CharacterSheetApp from "@/characterSheet/CharacterSheetApp";
import { cn } from "@/lib/utils";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Button } from "@/components/ui/button";
// 補上 getName 的引入
import { getName } from "@/metadataHelpers/nameHelpers";
function playClickSound() {
  try { const audio = new Audio('/click.mp3'); audio.volume = 0.15; audio.play().catch(() => { }); } catch (e) { }
}

declare global {
  interface Window {
    openCharacterSheet?: (id: string) => void;
  }
}

const isCharacterToken = (i: any) => {
  if (i.layer !== "CHARACTER" && i.layer !== "MOUNT") return false;
  if (Object.keys(i.metadata || {}).some(k => k.startsWith("eu.armindo.embers"))) return false;
  const url = i.image?.url || "";
  if (url.toLowerCase().includes(".webm") || url.toLowerCase().includes(".mp4")) return false;
  return true;
};

// Define titles outside the component to prevent recreation on every render
const PLAYER_TITLES = [
  "你眼角餘光瞥見...",
  "隨時都可以行動...",
  "對骰子長按可以換...",
  "請仔細端倪...",
  "這是...龍與地下城...",
  "你可以長按擲骰:)",
  "你正在翻找同伴的行囊...",
  "請試著去善用紀錄",
  "角色資訊"
];

export default function App() {
  const [role, setRole] = useState<"GM" | "PLAYER">("PLAYER");
  const [tokens, setTokens] = useState<Token[]>([]);
  const [activeTokenId, setActiveTokenId] = useState<string | null>(null);

  const [headerTitle, setHeaderTitle] = useState(() => PLAYER_TITLES[Math.floor(Math.random() * PLAYER_TITLES.length)]);

  // Generate a new title when returning to the main view
  useEffect(() => {
    if (activeTokenId === null) {
      setHeaderTitle(PLAYER_TITLES[Math.floor(Math.random() * PLAYER_TITLES.length)]);
    }
  }, [activeTokenId]);
  const [playerView, setPlayerView] = useState<"grid" | "list">("grid");
  const [selection, setSelection] = useState<string[]>([]);

  const [sheetTab, setSheetTab] = useState<string>("stats");
  const [sheetViewMode, setSheetViewMode] = useState<"list" | "grid">("grid");

  // Add category filter state and long press refs
  const [categoryFilter, setCategoryFilter] = useState("all");
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasLongPressed = useRef(false);

  const [compendium, setCompendium] = useState<Compendium>({ actions: {}, spells: {} });
  const [categories, setCategories] = useState<any[]>([
    { id: "player", label: " ''冒險小隊?''  ", color: "text-sky-400", bg: "bg-sky-400" },
    { id: "monster", label: "充滿敵意的存在...", color: "text-red-400", bg: "bg-red-500" },
    { id: "npc", label: "未知立場的他人...", color: "text-amber-400", bg: "bg-amber-400" },
  ]);

  const lastItemsHashRef = useRef<string>("");
  const parentRef = useRef<HTMLDivElement>(null);

  const generateItemsHash = (items: any[]) => {
    return items.map(i => {
      const m = (i.metadata[PLUGIN_METADATA_ID] as any) || {};
      return `${i.id}|${i.visible}|${i.text?.plainText || i.name}|${m.sheetCategory || ""}|${m.sheetPermission || ""}|${m[HEALTH_METADATA_ID] || 0}|${m[MAX_HEALTH_METADATA_ID] || 0}|${m[ARMOR_CLASS_METADATA_ID] || 0}`;
    }).join('||');
  };

  useEffect(() => {
    if (activeTokenId && selection.length === 1 && selection[0] !== activeTokenId) {
      const isCharacter = tokens.some(t => t.item.id === selection[0]);
      if (isCharacter) {
        setActiveTokenId(selection[0]);
      }
    }
  }, [selection, activeTokenId, tokens]);

  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let isMounted = true;
    const COMPENDIUM_META_ID = getPluginId("global_compendium");
    const CATEGORIES_META_ID = getPluginId("global_categories");

    const loadAllData = async () => {
      try {
        const role = await OBR.player.getRole();
        if (isMounted) setRole(role);

        const roomMeta = await OBR.room.getMetadata();
        const currentCompendium = (roomMeta[COMPENDIUM_META_ID] as Compendium) || { actions: {}, spells: {} };
        if (isMounted) setCompendium(currentCompendium);

        const sceneMeta = await OBR.scene.getMetadata();
        if (sceneMeta[CATEGORIES_META_ID] && isMounted) {
          setCategories(sceneMeta[CATEGORIES_META_ID] as any);
        }

        const items = await OBR.scene.items.getItems(isCharacterToken);
        lastItemsHashRef.current = generateItemsHash(items);
        if (isMounted) setTokens(parseItems(items, currentCompendium));

        const sel = await OBR.player.getSelection();
        if (sel && isMounted) setSelection(sel);

        const unsubs = [
          OBR.scene.items.onChange(items => {
            if (timeoutId) clearTimeout(timeoutId);
            timeoutId = setTimeout(() => {
              const filtered = items.filter(isCharacterToken);
              const newHash = generateItemsHash(filtered);
              if (newHash !== lastItemsHashRef.current) {
                lastItemsHashRef.current = newHash;
                if (isMounted) setTokens(parseItems(filtered as any, compendium));
              }
            }, 50);
          }),
          OBR.room.onMetadataChange((meta) => {
            if (meta[COMPENDIUM_META_ID] && isMounted) {
              const newCompendium = meta[COMPENDIUM_META_ID] as Compendium;
              setCompendium(newCompendium);
              setTokens(prevTokens => parseItems(prevTokens.map(t => t.item), newCompendium));
            }
          }),
          OBR.scene.onMetadataChange(meta => {
            if (meta[CATEGORIES_META_ID] && isMounted) setCategories(meta[CATEGORIES_META_ID] as any);
          }),
          OBR.player.onChange((player) => {
            if (isMounted) setSelection(player.selection || []);
          })
        ];

        window.openCharacterSheet = (id: string) => setActiveTokenId(id);

        return () => {
          unsubs.forEach(u => u());
          delete window.openCharacterSheet;
        };
      } catch (error) {
        console.error("載入 OBR 資料時發生錯誤:", error);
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
      isMounted = false;
      if (timeoutId) clearTimeout(timeoutId);
      if (cleanupFunction) cleanupFunction();
    };
  }, []);

  const getEffectiveCategory = (itemMeta: any) => {
    const catId = itemMeta?.sheetCategory || "uncategorized";
    if (catId === "uncategorized") return catId;
    if (categories.some(c => c.id === catId)) return catId;
    return "uncategorized";
  };

  const visibleTokens = tokens.filter(t => {
    if (t.item.visible === false) return false;
    if (t.hideStats) return false;
    const meta = (t.item.metadata[PLUGIN_METADATA_ID] as any) || {};
    if (meta.sheetPermission === "hidden" || meta.sheetPermission === "name_only") return false;
    return true;
  });

  const fullCategories = [...categories, { id: "uncategorized", label: "面目模糊的個體...", color: "text-mirage-500 dark:text-mirage-400", bg: "bg-mirage-500 dark:bg-mirage-400" }];

  const flatItems = useMemo(() => {
    const items: any[] = [];
    fullCategories.forEach(group => {
      const groupTokens = visibleTokens.filter(t => {
        const meta = (t.item.metadata[PLUGIN_METADATA_ID] as any) || {};
        const catId = getEffectiveCategory(meta);
        // Add filtering logic
        if (categoryFilter !== "all" && catId !== categoryFilter) return false;
        return catId === group.id;
      });

      if (groupTokens.length === 0) return;
      items.push({ type: "header", group, count: groupTokens.length });

      if (playerView === "grid") {
        // 將該分類下的所有 Token 包成一個完整的群組，不再每 2 個切斷
        items.push({ type: "grid-group", tokens: groupTokens });
      } else {
        groupTokens.forEach(t => {
          items.push({ type: "list-row", token: t });
        });
      }
      items.push({ type: "spacer" });
    });
    return items;
  }, [visibleTokens, fullCategories, playerView, categoryFilter]); // 補上 categoryFilter 依賴

  const virtualizer = useVirtualizer({
    count: flatItems.length,
    getScrollElement: () => parentRef.current,
    estimateSize: (index) => {
      const type = flatItems[index].type;
      if (type === "header") return 36;
      if (type === "grid-group") {
        // Adjust fallback estimation for 3 columns on narrow screens
        const rows = Math.ceil(flatItems[index].tokens.length / 3);
        return rows * 120; 
      }
      if (type === "list-row") return 84;
      if (type === "spacer") return 24;
      return 0;
    },
    overscan: 5,
  });

  const prevSelectionRef = useRef<string[]>([]);
  useEffect(() => {
    if (selection.length > 0 && selection[0] !== prevSelectionRef.current[0] && parentRef.current) {
      const firstSelectedId = selection[0];
      const index = flatItems.findIndex(item =>
        (item.type === "list-row" && item.token.item.id === firstSelectedId) ||
        // 修改為 grid-group
        (item.type === "grid-group" && item.tokens.some((t: any) => t.item.id === firstSelectedId))
      );
      if (index !== -1) {
        virtualizer.scrollToIndex(index, { align: 'center', behavior: 'smooth' });
      }
    }
    prevSelectionRef.current = selection;
  }, [selection, flatItems, virtualizer]);

  const getHealthStatus = (health: number, maxHealth: number) => {
    if (maxHealth <= 0) return { text: "狀態未知", color: "text-mirage-500 dark:text-mirage-400" };
    const ratio = health / maxHealth;
    if (ratio >= 1) return { text: "毫髮無傷", color: "text-emerald-500" };
    if (ratio >= 0.75) return { text: "輕微擦傷", color: "text-lime-500" };
    if (ratio >= 0.5) return { text: "受傷流血", color: "text-yellow-500" };
    if (ratio >= 0.25) return { text: "傷痕累累", color: "text-orange-500" };
    if (ratio > 0) return { text: "垂死邊緣", color: "text-red-500" };
    return { text: "失去意識", color: "text-mirage-400 dark:text-mirage-600" };
  };

  if (activeTokenId) {
    const handleNavigate = (direction: "prev" | "next") => {
      let list = role === "GM" ? tokens : visibleTokens;

      if (selection.length > 1 && selection.includes(activeTokenId)) {
        list = list.filter(t => selection.includes(t.item.id));
      }

      const currentIndex = list.findIndex(t => t.item.id === activeTokenId);
      if (currentIndex === -1) return;
      let newIndex = direction === "next" ? currentIndex + 1 : currentIndex - 1;
      if (newIndex >= list.length) newIndex = 0;
      if (newIndex < 0) newIndex = list.length - 1;
      setActiveTokenId(list[newIndex].item.id);
    };

    return (
      <CharacterSheetApp
        key={activeTokenId}
        tokenId={activeTokenId}
        role={role}
        sheetTab={sheetTab}
        setSheetTab={setSheetTab}
        viewMode={sheetViewMode}
        setViewMode={setSheetViewMode}
        onClose={() => { playClickSound(); setActiveTokenId(null); }}
        onPrev={() => handleNavigate("prev")}
        onNext={() => handleNavigate("next")}
      />
    );
  }

  if (role === "GM") {
    return (
      <TooltipProvider disableHoverableContent skipDelayDuration={0} delayDuration={400}>
        <BulkEditor />
      </TooltipProvider>
    );
  }

  const renderTokenCard = (t: any, view: "grid" | "list") => {
    const imageUrl = (t.item as any).image?.url;
    const meta = (t.item.metadata[PLUGIN_METADATA_ID] as any) || {};
    const isReadonly = meta.sheetPermission === "readonly";
    const canSeeDetails = meta.sheetPermission === "edit" || isReadonly;
    const isSelected = selection.includes(t.item.id);
    const isFaded = selection.length > 0 && !isSelected;

    // 取出血量並判斷是否死亡或昏迷
    const health = meta[HEALTH_METADATA_ID] ?? t.health;
    const maxHealth = meta[MAX_HEALTH_METADATA_ID] ?? t.maxHealth;
    const isDead = maxHealth > 0 && health <= 0;

    if (view === "list") {
      return (
        <div key={t.item.id}
          id={`token-${t.item.id}`}
          onClick={() => {
            playClickSound();
            if (isSelected) OBR.player.deselect([t.item.id]);
            else OBR.player.select([t.item.id]);
          }}
          className={cn(
            "flex items-center gap-3 bg-white dark:bg-mirage-900 p-3 rounded-[1.5rem] shadow-sm hover:shadow-md w-full select-none cursor-pointer group outline-none focus:outline-none focus-visible:outline-none border-2 border-solid transition-all",
            isSelected ? "border-[#bb99ff]" : isDead ? "border-red-900/50 hover:border-red-500/50 bg-red-950/10" : "border-mirage-100 dark:border-mirage-800 hover:border-[#bb99ff]/50",
            isFaded ? "opacity-30 grayscale-[50%]" : "opacity-100",
            (isDead && !isSelected) && "grayscale-[60%]"
          )}
        >
          <div className="shrink-0 relative">
            {imageUrl ? (
              <img src={imageUrl} draggable={false} className={cn("w-12 h-12 rounded-full object-cover border-2 shadow-sm group-hover:scale-105 transition-transform", isDead ? "border-red-900/50 grayscale" : "border-mirage-100 dark:border-mirage-800")} alt="avatar" />
            ) : (
              <div className={cn("w-12 h-12 rounded-full flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform", isDead ? "bg-red-950/30 border-red-900/50 grayscale" : "bg-mirage-100 dark:bg-mirage-800")}><PersonIcon className={cn("size-6", isDead ? "text-red-900/50" : "text-mirage-400")} /></div>
            )}
          </div>
          <div className="flex flex-col min-w-0 flex-grow gap-1.5">
            <span className={cn("font-bold text-sm truncate w-full group-hover:text-[#bb99ff] transition-colors", isDead ? "text-red-800 dark:text-red-200" : "text-mirage-800 dark:text-mirage-100")}>{(t.item as any).text?.plainText || t.item.name || "未命名"}</span>

            {canSeeDetails ? (
              <div className="flex items-center gap-1.5 flex-nowrap overflow-hidden min-h-[24px]">
                {isReadonly ? (
                  <div className="flex items-center bg-mirage-100 dark:bg-mirage-950/50 rounded-full px-2 py-0.5 border border-mirage-200 dark:border-mirage-800 shrink-0">
                    <span className={cn("text-[11px] font-black", getHealthStatus(meta[HEALTH_METADATA_ID] ?? t.health, meta[MAX_HEALTH_METADATA_ID] ?? t.maxHealth).color)}>
                      {getHealthStatus(meta[HEALTH_METADATA_ID] ?? t.health, meta[MAX_HEALTH_METADATA_ID] ?? t.maxHealth).text}
                    </span>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center bg-red-50 dark:bg-red-950/30 rounded-full px-1.5 py-0.5 border border-red-100 dark:border-red-900/50 shrink-0">
                      <span className="text-[10px] font-black text-red-500 mr-1">HP</span>
                      <span className="text-[11px] font-black text-mirage-800 dark:text-mirage-200">{meta[HEALTH_METADATA_ID] ?? t.health} / {meta[MAX_HEALTH_METADATA_ID] ?? t.maxHealth}</span>
                    </div>
                    <div className="flex items-center bg-blue-50 dark:bg-blue-950/30 rounded-full px-1.5 py-0.5 border border-blue-100 dark:border-blue-900/50 shrink-0">
                      <span className="text-[10px] font-black text-blue-600 dark:text-blue-400 mr-1">AC</span>
                      <span className="text-[11px] font-black text-mirage-800 dark:text-mirage-200">{meta[ARMOR_CLASS_METADATA_ID] ?? t.armorClass}</span>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="min-h-[24px]"></div>
            )}
          </div>

          <div className="flex items-center shrink-0 ml-auto pl-2 gap-1.5">
            <Button size="icon" variant="secondary" onClick={(e) => { e.stopPropagation(); playClickSound(); setActiveTokenId(t.item.id); }} className="h-8 w-8 rounded-full bg-mirage-100 dark:bg-mirage-800 hover:bg-mirage-200 dark:hover:bg-mirage-700 text-mirage-700 dark:text-mirage-300 shadow-sm border border-mirage-200 dark:border-mirage-700 transition-colors" title="開啟詳細角色卡">
              <EnterIcon className="size-4" />
            </Button>
          </div>
        </div>
      );
    }

    const healthPercent = Math.max(0, Math.min(100, (health / Math.max(1, maxHealth)) * 100));

    return (
      <div key={t.item.id}
         id={`token-${t.item.id}`}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          hasLongPressed.current = false;
          longPressTimer.current = setTimeout(() => {
            hasLongPressed.current = true;
            playClickSound();
            setActiveTokenId(t.item.id);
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
          if (isSelected) OBR.player.deselect([t.item.id]);
          else OBR.player.select([t.item.id]);
        }}
        className={cn(
          "relative flex flex-col items-center p-3 bg-white dark:bg-mirage-900 rounded-2xl shadow-sm cursor-pointer select-none outline-none focus:outline-none focus-visible:outline-none group hover:shadow-md border-2 border-solid transition-all",
          isSelected ? "border-[#bb99ff]" : isDead ? "border-red-900/50 hover:border-red-500/50 bg-red-950/10" : "border-mirage-100 dark:border-mirage-800 hover:border-[#bb99ff]/50",
          isFaded ? "opacity-30 grayscale-[50%]" : "opacity-100",
          (isDead && !isSelected) && "grayscale-[60%]"
        )}
        title="點擊選取，長按開啟角色卡"
      >
        <div className="shrink-0 relative">
          {imageUrl ? (
            <img src={imageUrl} draggable={false} className={cn("w-12 h-12 sm:w-14 sm:h-14 rounded-full object-cover border-2 shadow-sm group-hover:scale-105 transition-transform", isDead ? "border-red-900/50 grayscale" : "border-mirage-100 dark:border-mirage-800")} alt="avatar" />
          ) : (
            <div className={cn("w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform", isDead ? "bg-red-950/30 border-red-900/50 grayscale" : "bg-mirage-100 dark:bg-mirage-800")}><PersonIcon className={cn("size-6", isDead ? "text-red-900/50" : "text-mirage-400")} /></div>
          )}
        </div>
        <span className={cn("font-bold text-xs mt-2 truncate w-full text-center group-hover:text-[#bb99ff] transition-colors", isDead ? "text-red-800 dark:text-red-200" : "text-mirage-800 dark:text-mirage-100")}>{getName(t.item, true)}</span>

        <div className="w-full h-1.5 bg-red-100 dark:bg-red-950/40 rounded-full mt-1.5 overflow-hidden">
          <div className="h-full transition-all duration-300" style={{ width: `${healthPercent}%`, backgroundColor: healthPercent >= 75 ? "#84cc16" : healthPercent >= 50 ? "#eab308" : healthPercent >= 25 ? "#f97316" : "#ef4444" }}></div>
        </div>
      </div>
    );
  };

  return (
    <div className="relative h-screen w-full flex flex-col bg-mirage-50 dark:bg-mirage-950 text-mirage-900 dark:text-mirage-50 font-sans overflow-hidden">
      <div className="flex-none flex flex-col gap-3 p-4 pb-3 border-b border-mirage-200 dark:border-mirage-800 bg-mirage-50/95 dark:bg-mirage-950/95 backdrop-blur-md z-30 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-black tracking-tight shrink-0">{headerTitle}</h2>
          
          <div className="flex items-center gap-2">
            <div className="flex items-center bg-mirage-200/50 dark:bg-mirage-800/50 rounded-full p-1 gap-1 shrink-0">
              <button tabIndex={-1} onClick={() => { playClickSound(); setPlayerView("list"); }} className={cn("p-1.5 rounded-full transition-colors outline-none", playerView === "list" ? "bg-white dark:bg-mirage-700 shadow-sm text-mirage-900 dark:text-white" : "text-mirage-500 hover:text-mirage-800 dark:text-mirage-400 dark:hover:text-white")} title="清單檢視">
                <ListBulletIcon className="size-4" />
              </button>
              <button tabIndex={-1} onClick={() => { playClickSound(); setPlayerView("grid"); }} className={cn("p-1.5 rounded-full transition-colors outline-none", playerView === "grid" ? "bg-white dark:bg-mirage-700 shadow-sm text-mirage-900 dark:text-white" : "text-mirage-500 hover:text-mirage-800 dark:text-mirage-400 dark:hover:text-white")} title="網格檢視">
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
          </div>
        </div>
      </div>

      <div ref={parentRef} className="flex-1 overflow-y-auto p-4 pb-32 [&::-webkit-scrollbar]:hidden scroll-smooth">
        {visibleTokens.length === 0 ? (
          <p className="text-mirage-500 text-sm font-bold text-center mt-6">目前沒有公開的角色資訊</p>
        ) : (
          <div className="relative w-full shrink-0" style={{ height: `${virtualizer.getTotalSize()}px` }}>
            {virtualizer.getVirtualItems().map(virtualRow => {
              const item = flatItems[virtualRow.index];

              return (
                <div
                  key={virtualRow.key}
                  data-index={virtualRow.index}
                  ref={virtualizer.measureElement}
                  className="absolute top-0 left-0 w-full"
                  style={{
                    transform: `translateY(${virtualRow.start}px)`,
                  }}
                >
                  {item.type === "header" && (
                    <div className="flex items-center gap-2 mb-1 pl-1">
                      <div className={cn("w-1.5 h-4 rounded-full shadow-sm", item.group.bg)}></div>
                      <h3 className={cn("text-xs font-black tracking-wide", item.group.color)}>{item.group.label}</h3>
                      <span className="text-[10px] font-bold text-mirage-400 bg-mirage-200/50 dark:bg-mirage-800/50 px-1.5 rounded-full">{item.count}</span>
                    </div>
                  )}

                  {item.type === "grid-group" && (
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3 px-0.5 pb-3">
                      {item.tokens.map((t: any) => renderTokenCard(t, "grid"))}
                    </div>
                  )}

                  {item.type === "list-row" && (
                    <div className="px-0.5 pb-3">
                      {renderTokenCard(item.token, "list")}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}