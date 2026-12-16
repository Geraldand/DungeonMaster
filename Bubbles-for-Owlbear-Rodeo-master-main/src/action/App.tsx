// File: src/action/App.tsx
import { useEffect, useState, useRef, useMemo, lazy, Suspense } from "react";
import OBR from "@owlbear-rodeo/sdk";
import { TooltipProvider } from "@/components/ui/tooltip";
const BulkEditor = lazy(() => import("./BulkEditor"));
import Token, { Compendium } from "@/metadataHelpers/TokenType";
import { parseItems } from "@/metadataHelpers/itemMetadataHelpers";
import { getPluginId, PLUGIN_METADATA_ID } from "@/getPluginId";
import {
  HEALTH_METADATA_ID,
  MAX_HEALTH_METADATA_ID,
  TEMP_HEALTH_METADATA_ID,
  ARMOR_CLASS_METADATA_ID,
  LEVEL_METADATA_ID,
} from "@/metadataHelpers/itemMetadataIds";
import {
  CampaignSettings,
  DEFAULT_CAMPAIGN_SETTINGS,
  parseCampaignSettings,
} from "@/metadataHelpers/settingMetadataHelpers";
import {
  getPluginMetadata,
  hasRoomCompendium,
  readRoomCompendium,
} from "@/metadataHelpers/metadataHelpers";
import { XP_THRESHOLDS } from "@/constants/dndSettings";
import {
  PersonIcon,
  GridIcon,
  ListBulletIcon,
  EnterIcon,
  MixerVerticalIcon,
  DoubleArrowUpIcon,
  SunIcon,
  UpdateIcon,
} from "@radix-ui/react-icons";
import {
  computeEffectiveStats,
  extractLinkedStatuses,
  formatLinkedStatusDuration,
  getFormVisualTheme,
  INITIATIVE_METADATA_ID,
} from "@/characterSheet/SheetComponents";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
const CharacterSheetApp = lazy(() => import("@/characterSheet/CharacterSheetApp"));
import { cn } from "@/lib/utils";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Button } from "@/components/ui/button";
import { getName, NAME_METADATA_ID } from "@/metadataHelpers/nameHelpers";

function playClickSound() {
  try {
    const audio = new Audio("/click.mp3");
    audio.volume = 0.15;
    audio.play().catch(() => {});
  } catch (e) {}
}

declare global {
  interface Window {
    openCharacterSheet?: (id: string) => void;
  }
}

const isCharacterToken = (i: any) => {
  if (i.layer !== "CHARACTER" && i.layer !== "MOUNT") return false;
  if (Object.keys(i.metadata || {}).some((k) => k.startsWith("eu.armindo.embers"))) return false;
  const url = i.image?.url || "";
  if (url.toLowerCase().includes(".webm") || url.toLowerCase().includes(".mp4")) return false;
  return true;
};

const PLAYER_TITLES = [
  "你眼角餘光瞥見...",
  "隨時都可以行動...",
  "對骰子長按可以換...",
  "請仔細端倪...",
  "這是...龍與地下城...",
  "你可以長按擲骰",
  "你正在翻找同伴的行囊...",
  "請試著去善用紀錄",
  "角色資訊",
];

function getClaimStorageKey(roomId: string, playerId: string) {
  return `obr_sheet_claimed_${roomId}_${playerId}`;
}

export default function App() {
  const [role, setRole] = useState<"GM" | "PLAYER">("PLAYER");
  const [playerId, setPlayerId] = useState<string>("");
  const [tokens, setTokens] = useState<Token[]>([]);
  const [tokensLoaded, setTokensLoaded] = useState<boolean>(false);
  const [activeTokenId, setActiveTokenId] = useState<string | null>(null);
  const [campaignSettings, setCampaignSettings] = useState<CampaignSettings>(DEFAULT_CAMPAIGN_SETTINGS);

  // Player character claim state persisted locally per room and player
  const [claimedTokenId, setClaimedTokenId] = useState<string | null>(null);
  const [showClaimScreen, setShowClaimScreen] = useState<boolean>(false);
  const [skippedClaim, setSkippedClaim] = useState<boolean>(false);

  const [headerTitle, setHeaderTitle] = useState(
    () => PLAYER_TITLES[Math.floor(Math.random() * PLAYER_TITLES.length)]
  );

  useEffect(() => {
    if (activeTokenId === null) {
      setHeaderTitle(PLAYER_TITLES[Math.floor(Math.random() * PLAYER_TITLES.length)]);
    }
  }, [activeTokenId]);

  const [playerView, setPlayerView] = useState<"grid" | "list">("grid");
  const [selection, setSelection] = useState<string[]>([]);

  const [sheetTab, setSheetTab] = useState<string>("stats");
  const [sheetViewMode, setSheetViewMode] = useState<"list" | "grid">("grid");

  const [categoryFilter, setCategoryFilter] = useState("all");
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasLongPressed = useRef(false);

  const [compendium, setCompendium] = useState<Compendium>({ actions: {}, spells: {} });
  const compendiumRef = useRef<Compendium>({ actions: {}, spells: {} });
  useEffect(() => {
    compendiumRef.current = compendium;
  }, [compendium]);

  const [categories, setCategories] = useState<any[]>([
    { id: "player", label: "冒險小隊", color: "text-sky-400", bg: "bg-sky-400" },
    { id: "monster", label: "充滿敵意的存在...", color: "text-red-400", bg: "bg-red-500" },
    { id: "npc", label: "未知立場的他人...", color: "text-amber-400", bg: "bg-amber-400" },
  ]);

  const lastItemsHashRef = useRef<string>("");
  const parentRef = useRef<HTMLDivElement>(null);

  const generateItemsHash = (items: any[]) => {
    const spellsKey = getPluginId("spells");
    const actionsKey = getPluginId("actions");
    return items
      .map((i) => {
        const m = (i.metadata[PLUGIN_METADATA_ID] as any) || {};
        const n = (i.metadata[getPluginId(NAME_METADATA_ID)] as string) || "";
        const spellEntries = Object.keys(i.metadata || {})
          .filter((k) => k.startsWith(`${spellsKey}_`))
          .map((k) => i.metadata[k]);
        const concEntry = spellEntries.find((sp: any) => sp?.isConcentration && sp?.isConcentrating);
        const buffHash = spellEntries
          .filter((sp: any) => sp?.isBuffActive)
          .map((sp: any) => sp.id)
          .join(",");
        const formHash = Object.keys(i.metadata || {})
          .filter((k) => k.startsWith(`${actionsKey}_`))
          .map((k) => i.metadata[k])
          .filter((act: any) => act?.isFormActive || act?.isPassiveActive === false)
          .map((act: any) => `${act.id}:${act.activeFormId || ""}:${act.isPassiveActive === false ? 0 : 1}`)
          .join(",");
        const initStatuses = (i.metadata?.[INITIATIVE_METADATA_ID] as any)?.statuses;
        const statusHash = Array.isArray(initStatuses)
          ? initStatuses.map((s: any) => `${s.name}:${s.duration}`).join(",")
          : "";
        return `${i.id}|${i.visible}|${i.text?.plainText || i.name}|${n}|${m.sheetCategory || ""}|${m.sheetPermission || ""}|${m[HEALTH_METADATA_ID] || 0}|${m[MAX_HEALTH_METADATA_ID] || 0}|${m[TEMP_HEALTH_METADATA_ID] || 0}|${m[ARMOR_CLASS_METADATA_ID] || 0}|${m[LEVEL_METADATA_ID] || 1}|${m.xp || 0}|${m.exhaustion || 0}|${m.heroicInspiration ? 1 : 0}|${concEntry?.id || ""}|${buffHash}|${formHash}|${statusHash}`;
      })
      .join("||");
  };

  useEffect(() => {
    if (activeTokenId && selection.length === 1 && selection[0] !== activeTokenId) {
      const isCharacter = tokens.some((t) => t.item.id === selection[0]);
      if (isCharacter) {
        setActiveTokenId(selection[0]);
      }
    }
  }, [selection, activeTokenId, tokens]);

  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let isMounted = true;
    const CATEGORIES_META_ID = getPluginId("global_categories");

    const loadAllData = async () => {
      try {
        const [currentRole, currentPlayerId, roomMeta, sceneMeta, items, sel] = await Promise.all([
          OBR.player.getRole(),
          OBR.player.getId(),
          OBR.room.getMetadata(),
          OBR.scene.getMetadata(),
          OBR.scene.items.getItems(isCharacterToken),
          OBR.player.getSelection(),
        ]);

        if (!isMounted) return;
        setRole(currentRole);
        setPlayerId(currentPlayerId);

        const savedClaim = localStorage.getItem(getClaimStorageKey(OBR.room.id, currentPlayerId));
        if (savedClaim) setClaimedTokenId(savedClaim);

        const currentCompendium = readRoomCompendium(roomMeta) as Compendium;
        setCompendium(currentCompendium);
        compendiumRef.current = currentCompendium;
        setCampaignSettings(parseCampaignSettings(getPluginMetadata(roomMeta)));

        if (sceneMeta[CATEGORIES_META_ID]) {
          setCategories(sceneMeta[CATEGORIES_META_ID] as any);
        }

        lastItemsHashRef.current = generateItemsHash(items);
        setTokens(parseItems(items, currentCompendium));
        setTokensLoaded(true);

        if (sel) setSelection(sel);

        const unsubs = [
          OBR.scene.items.onChange((changedItems) => {
            if (timeoutId) clearTimeout(timeoutId);
            timeoutId = setTimeout(() => {
              const filtered = changedItems.filter(isCharacterToken);
              const newHash = generateItemsHash(filtered);
              if (newHash !== lastItemsHashRef.current) {
                lastItemsHashRef.current = newHash;
                if (isMounted) setTokens(parseItems(filtered as any, compendiumRef.current));
              }
            }, 50);
          }),
          OBR.room.onMetadataChange((meta) => {
            if (!isMounted) return;
            setCampaignSettings(parseCampaignSettings(getPluginMetadata(meta)));
            if (hasRoomCompendium(meta)) {
              const newCompendium = readRoomCompendium(meta) as Compendium;
              if (JSON.stringify(newCompendium) !== JSON.stringify(compendiumRef.current)) {
                setCompendium(newCompendium);
                compendiumRef.current = newCompendium;
                setTokens((prevTokens) => parseItems(prevTokens.map((t) => t.item), newCompendium));
              }
            }
          }),
          OBR.scene.onMetadataChange((meta) => {
            if (meta[CATEGORIES_META_ID] && isMounted) setCategories(meta[CATEGORIES_META_ID] as any);
          }),
          OBR.player.onChange((player) => {
            if (isMounted) setSelection(player.selection || []);
          }),
        ];

        window.openCharacterSheet = (id: string) => setActiveTokenId(id);

        return () => {
          unsubs.forEach((u) => u());
          delete window.openCharacterSheet;
        };
      } catch (error) {
        console.error("Error loading OBR data:", error);
      }
    };

    let cleanupFunction: (() => void) | undefined;
    let unsubReadyFn: (() => void) | undefined;

    OBR.onReady(async () => {
      const isSceneReady = await OBR.scene.isReady();
      if (isSceneReady) {
        cleanupFunction = await loadAllData();
      } else {
        unsubReadyFn = OBR.scene.onReadyChange(async (ready) => {
          if (ready) {
            cleanupFunction = await loadAllData();
            unsubReadyFn?.();
            unsubReadyFn = undefined;
          }
        });
      }
    });

    return () => {
      isMounted = false;
      if (timeoutId) clearTimeout(timeoutId);
      if (unsubReadyFn) unsubReadyFn();
      if (cleanupFunction) cleanupFunction();
    };
  }, []);

  const handleClaimCharacter = (tokenId: string | null) => {
    playClickSound();
    if (playerId) {
      const key = getClaimStorageKey(OBR.room.id, playerId);
      if (tokenId) localStorage.setItem(key, tokenId);
      else localStorage.removeItem(key);
    }
    setClaimedTokenId(tokenId);
    setShowClaimScreen(false);
    if (!tokenId) setSkippedClaim(true);
  };

  const getEffectiveCategory = (itemMeta: any) => {
    const catId = itemMeta?.sheetCategory || "uncategorized";
    if (catId === "uncategorized") return catId;
    if (categories.some((c) => c.id === catId)) return catId;
    return "uncategorized";
  };

  const visibleTokens = useMemo(() => {
    return tokens.filter((t) => {
      if (t.item.visible === false) return false;
      if (t.hideStats) return false;
      const meta = (t.item.metadata[PLUGIN_METADATA_ID] as any) || {};
      if (meta.sheetPermission === "hidden" || meta.sheetPermission === "name_only") return false;
      return true;
    });
  }, [tokens]);

  // Only Adventuring Party tokens are eligible for player claiming
  const partyTokens = useMemo(() => {
    return visibleTokens.filter((t) => {
      const meta = (t.item.metadata[PLUGIN_METADATA_ID] as any) || {};
      return getEffectiveCategory(meta) === "player";
    });
  }, [visibleTokens, categories]);

  const claimedToken = useMemo(() => {
    if (!claimedTokenId) return null;
    return partyTokens.find((t) => t.item.id === claimedTokenId) || null;
  }, [partyTokens, claimedTokenId]);

  const fullCategories = useMemo(
    () => [
      ...categories,
      {
        id: "uncategorized",
        label: "面目模糊的個體...",
        color: "text-mirage-500 dark:text-mirage-400",
        bg: "bg-mirage-500 dark:bg-mirage-400",
      },
    ],
    [categories]
  );

  // Exclude claimed token from the lower list so it is uniquely pinned at the top
  const remainingVisibleTokens = useMemo(() => {
    if (!claimedToken) return visibleTokens;
    return visibleTokens.filter((t) => t.item.id !== claimedToken.item.id);
  }, [visibleTokens, claimedToken]);

  const flatItems = useMemo(() => {
    const items: any[] = [];
    fullCategories.forEach((group) => {
      const groupTokens = remainingVisibleTokens.filter((t) => {
        const meta = (t.item.metadata[PLUGIN_METADATA_ID] as any) || {};
        const catId = getEffectiveCategory(meta);
        if (categoryFilter !== "all" && catId !== categoryFilter) return false;
        return catId === group.id;
      });

      if (groupTokens.length === 0) return;
      items.push({ type: "header", group, count: groupTokens.length });

      if (playerView === "grid") {
        items.push({ type: "grid-group", tokens: groupTokens });
      } else {
        groupTokens.forEach((t) => {
          items.push({ type: "list-row", token: t });
        });
      }
      items.push({ type: "spacer" });
    });
    return items;
  }, [remainingVisibleTokens, fullCategories, playerView, categoryFilter]);

  const virtualizer = useVirtualizer({
    count: flatItems.length,
    getScrollElement: () => parentRef.current,
    estimateSize: (index) => {
      const type = flatItems[index].type;
      if (type === "header") return 36;
      if (type === "grid-group") {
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
      if (claimedToken && firstSelectedId === claimedToken.item.id) {
        parentRef.current.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        const index = flatItems.findIndex(
          (item) =>
            (item.type === "list-row" && item.token.item.id === firstSelectedId) ||
            (item.type === "grid-group" &&
              item.tokens.some((t: any) => t.item.id === firstSelectedId))
        );
        if (index !== -1) {
          virtualizer.scrollToIndex(index, { align: "center", behavior: "smooth" });
        }
      }
    }
    prevSelectionRef.current = selection;
  }, [selection, flatItems, virtualizer, claimedToken]);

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

  const canTokenLevelUp = (t: Token) => {
    const meta = (t.item.metadata[PLUGIN_METADATA_ID] as any) || {};
    const lvl = t.level || 1;
    if (lvl >= 20) return false;
    if (campaignSettings.levelingMode === "milestone") {
      return lvl < campaignSettings.partyLevel;
    }
    const xp = Number(meta.xp) || 0;
    const nextXp = XP_THRESHOLDS[lvl + 1] || XP_THRESHOLDS[XP_THRESHOLDS.length - 1];
    return xp >= nextXp;
  };

  if (activeTokenId) {
    const handleNavigate = (direction: "prev" | "next") => {
      let list = role === "GM" ? tokens : visibleTokens;

      if (selection.length > 1 && selection.includes(activeTokenId)) {
        list = list.filter((t) => selection.includes(t.item.id));
      }

      const currentIndex = list.findIndex((t) => t.item.id === activeTokenId);
      if (currentIndex === -1) return;
      let newIndex = direction === "next" ? currentIndex + 1 : currentIndex - 1;
      if (newIndex >= list.length) newIndex = 0;
      if (newIndex < 0) newIndex = list.length - 1;
      setActiveTokenId(list[newIndex].item.id);
    };

    return (
      <Suspense fallback={<div className="h-screen w-full flex items-center justify-center bg-mirage-950 text-xs font-bold text-mirage-400">載入角色卡...</div>}>
        <CharacterSheetApp
          key={activeTokenId}
          tokenId={activeTokenId}
          role={role}
          sheetTab={sheetTab}
          setSheetTab={setSheetTab}
          viewMode={sheetViewMode}
          setViewMode={setSheetViewMode}
          onClose={() => {
            playClickSound();
            setActiveTokenId(null);
          }}
          onPrev={() => handleNavigate("prev")}
          onNext={() => handleNavigate("next")}
        />
      </Suspense>
    );
  }

  if (role === "GM") {
    return (
      <TooltipProvider disableHoverableContent skipDelayDuration={0} delayDuration={400}>
        <Suspense fallback={<div className="h-screen w-full flex items-center justify-center bg-mirage-950 text-xs font-bold text-mirage-400">載入控制台...</div>}>
          <BulkEditor />
        </Suspense>
      </TooltipProvider>
    );
  }

  // Player Entry Character Selection Screen (Adventuring Party only)
  const shouldForceEntryClaim =
    tokensLoaded &&
    campaignSettings.requirePlayerClaim &&
    !claimedToken &&
    !skippedClaim &&
    partyTokens.length > 0;

  if (showClaimScreen || shouldForceEntryClaim) {
    return (
      <div className="h-screen w-full flex flex-col bg-mirage-50 dark:bg-mirage-950 text-mirage-900 dark:text-mirage-50 font-sans overflow-hidden">
        <div className="p-5 pb-3 border-b border-mirage-200 dark:border-mirage-800 bg-white/80 dark:bg-mirage-900/80 backdrop-blur-md">
          <h2 className="text-lg font-black tracking-tight text-mirage-900 dark:text-white">
            選擇你的冒險角色
          </h2>
        </div>

        <div className="flex-1 overflow-y-auto p-4 [&::-webkit-scrollbar]:hidden">
          {partyTokens.length === 0 ? (
            <div className="text-center py-10 text-sm font-bold text-mirage-400">
              目前場景中尚無冒險小隊角色
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {partyTokens.map((t) => {
                const imageUrl = (t.item as any).image?.url;
                const meta = (t.item.metadata[PLUGIN_METADATA_ID] as any) || {};
                const isCurrent = claimedTokenId === t.item.id;
                const hp = meta[HEALTH_METADATA_ID] ?? t.health;
                const maxHp = meta[MAX_HEALTH_METADATA_ID] ?? t.maxHealth;
                const ac = meta[ARMOR_CLASS_METADATA_ID] ?? t.armorClass;

                return (
                  <button
                    key={t.item.id}
                    type="button"
                    onClick={() => handleClaimCharacter(t.item.id)}
                    className={cn(
                      "flex flex-col items-center p-4 rounded-3xl bg-white dark:bg-mirage-900 border-2 transition-all shadow-sm hover:shadow-lg hover:-translate-y-0.5 outline-none text-center",
                      isCurrent
                        ? "border-[#bb99ff] ring-2 ring-[#bb99ff]/30"
                        : "border-mirage-200/80 dark:border-mirage-800 hover:border-[#bb99ff]"
                    )}
                  >
                    {imageUrl ? (
                      <img
                        src={imageUrl}
                        draggable={false}
                        alt={getName(t.item, true)}
                        className="w-16 h-16 rounded-full object-cover border-2 border-[#bb99ff]/50 shadow-md"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-full bg-mirage-100 dark:bg-mirage-800 flex items-center justify-center">
                        <PersonIcon className="size-7 text-mirage-400" />
                      </div>
                    )}
                    <span className="mt-2.5 text-sm font-black truncate w-full">
                      {getName(t.item, true)}
                    </span>
                    <span className="text-[11px] font-bold text-[#bb99ff] mt-0.5">
                      Lv {t.level || 1}
                    </span>
                    <div className="flex items-center gap-1.5 mt-2">
                      <span className="px-2 py-0.5 rounded-full bg-red-500/15 text-red-500 dark:text-red-300 text-[10px] font-black">
                        HP {hp}/{maxHp}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-300 text-[10px] font-black">
                        AC {ac}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="p-4 border-t border-mirage-200 dark:border-mirage-800 bg-white/80 dark:bg-mirage-900/80 flex items-center justify-center gap-2">
          {showClaimScreen && claimedToken && (
            <Button
              variant="outline"
              onClick={() => {
                playClickSound();
                setShowClaimScreen(false);
              }}
              className="rounded-full text-xs font-bold h-9 px-5"
            >
              返回列表
            </Button>
          )}
          <Button
            variant="ghost"
            onClick={() => handleClaimCharacter(null)}
            className="rounded-full text-xs font-bold h-9 px-5 text-mirage-500"
          >
            暫時以旁觀模式瀏覽
          </Button>
        </div>
      </div>
    );
  }

  const renderPinnedCharacterCard = (t: Token) => {
    const imageUrl = (t.item as any).image?.url;
    const meta = (t.item.metadata[PLUGIN_METADATA_ID] as any) || {};
    const health = meta[HEALTH_METADATA_ID] ?? t.health;
    const maxHealth = meta[MAX_HEALTH_METADATA_ID] ?? t.maxHealth;
    const tempHealth = meta[TEMP_HEALTH_METADATA_ID] ?? t.tempHealth;
    const baseAc = meta[ARMOR_CLASS_METADATA_ID] ?? t.armorClass;
    const linkedStatuses = extractLinkedStatuses(t.item);
    const activeCondIds = linkedStatuses
      .map((s) => s.conditionId)
      .filter((c): c is string => Boolean(c));
    const effStats = computeEffectiveStats(
      t.abilities,
      baseAc,
      t.actions || [],
      t.spells || [],
      Number(meta.exhaustion) || 0,
      activeCondIds,
      linkedStatuses
    );
    const effectiveAc = effStats.effectiveAC;
    const hasAcBonus = effectiveAc !== baseAc;
    const activeForm = effStats.activeForm;
    const activeFormTheme = activeForm ? getFormVisualTheme(activeForm.formTheme) : null;

    const isDead = maxHealth > 0 && health <= 0;
    const isLowHp = maxHealth > 0 && health > 0 && health / maxHealth <= 0.25;
    const levelUpReady = canTokenLevelUp(t);
    const heroicInspiration = Boolean(meta.heroicInspiration);
    const concSpell = (t.spells || []).find((s) => s.isConcentration && s.isConcentrating);
    const healthPercent = Math.max(0, Math.min(100, (health / Math.max(1, maxHealth)) * 100));

    const hasAlertStrip = Boolean(
      levelUpReady ||
        isDead ||
        isLowHp ||
        activeForm ||
        concSpell ||
        heroicInspiration ||
        linkedStatuses.length > 0
    );

    return (
      <div
        onClick={() => {
          playClickSound();
          setActiveTokenId(t.item.id);
        }}
        className="mb-4 p-3.5 rounded-3xl bg-white dark:bg-mirage-900 border-2 border-[#bb99ff] shadow-[0_0_20px_rgba(187,153,255,0.22)] cursor-pointer transition-all hover:shadow-[0_0_26px_rgba(187,153,255,0.34)] select-none"
      >
        <div className="flex items-center gap-3">
          <div className="relative shrink-0">
            {imageUrl ? (
              <img
                src={imageUrl}
                draggable={false}
                alt={getName(t.item, true)}
                className={cn(
                  "w-14 h-14 rounded-full object-cover border-2 border-[#bb99ff] shadow-md",
                  isDead && "grayscale border-rose-500"
                )}
              />
            ) : (
              <div className="w-14 h-14 rounded-full bg-mirage-100 dark:bg-mirage-800 flex items-center justify-center border-2 border-[#bb99ff]">
                <PersonIcon className="size-7 text-[#bb99ff]" />
              </div>
            )}
            <span className="absolute -bottom-1 -right-1 px-1.5 py-0.2 rounded-full bg-[#bb99ff] text-slate-950 text-[10px] font-black shadow-sm">
              Lv {t.level || 1}
            </span>
          </div>

          <div className="flex-1 min-w-0 flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="px-2 py-0.2 rounded-full bg-[#bb99ff]/20 text-[#bb99ff] text-[10px] font-black shrink-0">
                我的角色
              </span>
              <span className="font-black text-base truncate text-mirage-900 dark:text-white">
                {getName(t.item, true)}
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="px-2 py-0.5 rounded-full bg-red-500/15 text-red-500 dark:text-red-300 border border-red-500/25 text-[11px] font-black">
                HP {health} / {maxHealth}
              </span>
              {tempHealth > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/25 text-[11px] font-black">
                  臨時 {tempHealth}
                </span>
              )}
              <span
                className={cn(
                  "px-2 py-0.5 rounded-full border text-[11px] font-black",
                  hasAcBonus
                    ? "bg-[#bb99ff]/20 text-[#7c3aed] dark:text-[#d8b4fe] border-[#bb99ff]/45"
                    : "bg-blue-500/15 text-blue-600 dark:text-blue-300 border-blue-500/25"
                )}
              >
                AC {effectiveAc}
              </span>
            </div>
          </div>

          <Button
            size="icon"
            variant="ghost"
            onClick={(e) => {
              e.stopPropagation();
              playClickSound();
              setActiveTokenId(t.item.id);
            }}
            className="h-9 w-9 rounded-full shrink-0"
            style={{ backgroundColor: "#bb99ff", color: "#0f172a" }}
            title="開啟我的角色卡"
          >
            <EnterIcon className="size-4" />
          </Button>
        </div>

        {/* Health progress bar */}
        <div className="w-full h-1.5 bg-red-100 dark:bg-red-950/50 rounded-full mt-2.5 overflow-hidden">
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
          />
        </div>

        {/* Live tactical status alerts synced with battlefield statuses */}
        {hasAlertStrip && (
          <div className="flex items-center gap-1.5 flex-wrap mt-2.5 pt-2 border-t border-mirage-100 dark:border-mirage-800">
            {levelUpReady && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[11px] font-black animate-pulse">
                <DoubleArrowUpIcon className="size-3" />
                <span>可以升級</span>
              </span>
            )}
            {isDead && (
              <span className="px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-400 border border-rose-500/40 text-[11px] font-black animate-pulse">
                瀕死・需進行死亡豁免
              </span>
            )}
            {isLowHp && (
              <span className="px-2.5 py-0.5 rounded-full bg-orange-500/20 text-orange-400 border border-orange-500/40 text-[11px] font-black">
                生命危急
              </span>
            )}
            {activeForm && activeFormTheme && (
              <span
                className={cn(
                  "px-2.5 py-0.5 rounded-full text-[11px] font-black truncate max-w-[160px]",
                  activeFormTheme.badge
                )}
              >
                {activeForm.formName || effStats.activeFormActionName}
              </span>
            )}
            {concSpell && (
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-400/40 text-[11px] font-black truncate max-w-[180px]">
                專注：{concSpell.name}
              </span>
            )}
            {heroicInspiration && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/35 text-[10px] font-black">
                <SunIcon className="size-3" />
                <span>英雄激勵</span>
              </span>
            )}
            {linkedStatuses.map((st) => {
              const dur = formatLinkedStatusDuration(st);
              const isBuff = st.tone === "buff" || st.name === "祝福" || st.name === "隱形";
              const isDebuff =
                st.tone === "debuff" ||
                ["中毒", "恐慌", "目盲", "耳聾", "倒地", "詛咒"].includes(st.name);
              return (
                <span
                  key={st.name}
                  className={cn(
                    "inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-black",
                    isBuff
                      ? "bg-emerald-500/15 text-emerald-500 dark:text-emerald-300 border-emerald-400/40"
                      : isDebuff
                      ? "bg-amber-500/15 text-amber-500 dark:text-amber-300 border-amber-400/40"
                      : "bg-rose-500/15 text-rose-500 dark:text-rose-300 border-rose-400/40"
                  )}
                >
                  <span>{st.name}</span>
                  {dur && <span className="font-mono text-[9.5px] opacity-80">{dur}</span>}
                </span>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const renderTokenCard = (t: any, view: "grid" | "list") => {
    const imageUrl = (t.item as any).image?.url;
    const meta = (t.item.metadata[PLUGIN_METADATA_ID] as any) || {};
    const isReadonly = meta.sheetPermission === "readonly";
    const canSeeDetails = meta.sheetPermission === "edit" || isReadonly;
    const isSelected = selection.includes(t.item.id);
    const isFaded = selection.length > 0 && !isSelected;

    const health = meta[HEALTH_METADATA_ID] ?? t.health;
    const maxHealth = meta[MAX_HEALTH_METADATA_ID] ?? t.maxHealth;
    const isDead = maxHealth > 0 && health <= 0;

    if (view === "list") {
      return (
        <div
          key={t.item.id}
          id={`token-${t.item.id}`}
          onClick={() => {
            playClickSound();
            if (isSelected) OBR.player.deselect([t.item.id]);
            else OBR.player.select([t.item.id]);
          }}
          className={cn(
            "flex items-center gap-3 bg-white dark:bg-mirage-900 p-3 rounded-[1.5rem] shadow-sm hover:shadow-md w-full select-none cursor-pointer group outline-none focus:outline-none focus-visible:outline-none border-2 border-solid transition-all",
            isSelected
              ? "border-[#bb99ff]"
              : isDead
              ? "border-red-900/50 hover:border-red-500/50 bg-red-950/10"
              : "border-mirage-100 dark:border-mirage-800 hover:border-[#bb99ff]/50",
            isFaded ? "opacity-30 grayscale-[50%]" : "opacity-100",
            isDead && !isSelected && "grayscale-[60%]"
          )}
        >
          <div className="shrink-0 relative">
            {imageUrl ? (
              <img
                src={imageUrl}
                draggable={false}
                className={cn(
                  "w-12 h-12 rounded-full object-cover border-2 shadow-sm group-hover:scale-105 transition-transform",
                  isDead ? "border-red-900/50 grayscale" : "border-mirage-100 dark:border-mirage-800"
                )}
                alt="avatar"
              />
            ) : (
              <div
                className={cn(
                  "w-12 h-12 rounded-full flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform",
                  isDead ? "bg-red-950/30 border-red-900/50 grayscale" : "bg-mirage-100 dark:bg-mirage-800"
                )}
              >
                <PersonIcon className={cn("size-6", isDead ? "text-red-900/50" : "text-mirage-400")} />
              </div>
            )}
          </div>
          <div className="flex flex-col min-w-0 flex-grow gap-1.5">
            <span
              className={cn(
                "font-bold text-sm truncate w-full group-hover:text-[#bb99ff] transition-colors",
                isDead ? "text-red-800 dark:text-red-200" : "text-mirage-800 dark:text-mirage-100"
              )}
            >
              {getName(t.item, true)}
            </span>

            {canSeeDetails ? (
              <div className="flex items-center gap-1.5 flex-nowrap overflow-hidden min-h-[24px]">
                {isReadonly ? (
                  <div className="flex items-center bg-mirage-100 dark:bg-mirage-950/50 rounded-full px-2 py-0.5 border border-mirage-200 dark:border-mirage-800 shrink-0">
                    <span className={cn("text-[11px] font-black", getHealthStatus(health, maxHealth).color)}>
                      {getHealthStatus(health, maxHealth).text}
                    </span>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center bg-red-50 dark:bg-red-950/30 rounded-full px-1.5 py-0.5 border border-red-100 dark:border-red-900/50 shrink-0">
                      <span className="text-[10px] font-black text-red-500 mr-1">HP</span>
                      <span className="text-[11px] font-black text-mirage-800 dark:text-mirage-200">
                        {health} / {maxHealth}
                      </span>
                    </div>
                    <div className="flex items-center bg-blue-50 dark:bg-blue-950/30 rounded-full px-1.5 py-0.5 border border-blue-100 dark:border-blue-900/50 shrink-0">
                      <span className="text-[10px] font-black text-blue-600 dark:text-blue-400 mr-1">AC</span>
                      <span className="text-[11px] font-black text-mirage-800 dark:text-mirage-200">
                        {meta[ARMOR_CLASS_METADATA_ID] ?? t.armorClass}
                      </span>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="min-h-[24px]"></div>
            )}
          </div>

          <div className="flex items-center shrink-0 ml-auto pl-2 gap-1.5">
            <Button
              size="icon"
              variant="secondary"
              onClick={(e) => {
                e.stopPropagation();
                playClickSound();
                setActiveTokenId(t.item.id);
              }}
              className="h-8 w-8 rounded-full bg-mirage-100 dark:bg-mirage-800 hover:bg-mirage-200 dark:hover:bg-mirage-700 text-mirage-700 dark:text-mirage-300 shadow-sm border border-mirage-200 dark:border-mirage-700 transition-colors"
              title="開啟詳細角色卡"
            >
              <EnterIcon className="size-4" />
            </Button>
          </div>
        </div>
      );
    }

    const healthPercent = Math.max(0, Math.min(100, (health / Math.max(1, maxHealth)) * 100));

    return (
      <div
        key={t.item.id}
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
          isSelected
            ? "border-[#bb99ff]"
            : isDead
            ? "border-red-900/50 hover:border-red-500/50 bg-red-950/10"
            : "border-mirage-100 dark:border-mirage-800 hover:border-[#bb99ff]/50",
          isFaded ? "opacity-30 grayscale-[50%]" : "opacity-100",
          isDead && !isSelected && "grayscale-[60%]"
        )}
        title="點擊選取，長按開啟角色卡"
      >
        <div className="shrink-0 relative">
          {imageUrl ? (
            <img
              src={imageUrl}
              draggable={false}
              className={cn(
                "w-12 h-12 sm:w-14 sm:h-14 rounded-full object-cover border-2 shadow-sm group-hover:scale-105 transition-transform",
                isDead ? "border-red-900/50 grayscale" : "border-mirage-100 dark:border-mirage-800"
              )}
              alt="avatar"
            />
          ) : (
            <div
              className={cn(
                "w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform",
                isDead ? "bg-red-950/30 border-red-900/50 grayscale" : "bg-mirage-100 dark:bg-mirage-800"
              )}
            >
              <PersonIcon className={cn("size-6", isDead ? "text-red-900/50" : "text-mirage-400")} />
            </div>
          )}
        </div>
        <span
          className={cn(
            "font-bold text-xs mt-2 truncate w-full text-center group-hover:text-[#bb99ff] transition-colors",
            isDead ? "text-red-800 dark:text-red-200" : "text-mirage-800 dark:text-mirage-100"
          )}
        >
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
  };

  return (
    <div className="relative h-screen w-full flex flex-col bg-mirage-50 dark:bg-mirage-950 text-mirage-900 dark:text-mirage-50 font-sans overflow-hidden">
      <div className="flex-none flex flex-col gap-3 p-4 pb-3 border-b border-mirage-200 dark:border-mirage-800 bg-mirage-50/95 dark:bg-mirage-950/95 backdrop-blur-md z-30 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-black tracking-tight truncate min-w-0">{headerTitle}</h2>

          <div className="flex items-center gap-1.5 shrink-0">
            {partyTokens.length > 0 && (
              <Button
                size="icon"
                variant="outline"
                onClick={() => {
                  playClickSound();
                  setShowClaimScreen(true);
                }}
                className="h-8 w-8 rounded-full bg-white dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 shadow-sm text-[#bb99ff]"
                title={claimedToken ? "切換認領角色" : "選擇我的角色"}
              >
                <UpdateIcon className="size-3.5" />
              </Button>
            )}

            <div className="flex items-center bg-mirage-200/50 dark:bg-mirage-800/50 rounded-full p-1 gap-0.5 shrink-0">
              <button
                tabIndex={-1}
                onClick={() => {
                  playClickSound();
                  setPlayerView("list");
                }}
                className={cn(
                  "p-1.5 rounded-full transition-colors outline-none",
                  playerView === "list"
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
                  setPlayerView("grid");
                }}
                className={cn(
                  "p-1.5 rounded-full transition-colors outline-none",
                  playerView === "grid"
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
          </div>
        </div>
      </div>

      <div
        ref={parentRef}
        className="flex-1 overflow-y-auto p-4 pb-32 [&::-webkit-scrollbar]:hidden scroll-smooth"
      >
        {/* Pinned personal character dashboard card */}
        {claimedToken && renderPinnedCharacterCard(claimedToken)}

        {visibleTokens.length === 0 ? (
          <p className="text-mirage-500 text-sm font-bold text-center mt-6">目前沒有公開的角色資訊</p>
        ) : (
          <div className="relative w-full shrink-0" style={{ height: `${virtualizer.getTotalSize()}px` }}>
            {virtualizer.getVirtualItems().map((virtualRow) => {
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
                      <h3 className={cn("text-xs font-black tracking-wide", item.group.color)}>
                        {item.group.label}
                      </h3>
                      <span className="text-[10px] font-bold text-mirage-400 bg-mirage-200/50 dark:bg-mirage-800/50 px-1.5 rounded-full">
                        {item.count}
                      </span>
                    </div>
                  )}

                  {item.type === "grid-group" && (
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3 px-0.5 pb-3">
                      {item.tokens.map((t: any) => renderTokenCard(t, "grid"))}
                    </div>
                  )}

                  {item.type === "list-row" && (
                    <div className="px-0.5 pb-3">{renderTokenCard(item.token, "list")}</div>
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