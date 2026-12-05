// File: src/characterSheet/SpellbookModal.tsx
import { useState, useEffect } from "react";
import OBR from "@owlbear-rodeo/sdk";
import {
  Cross2Icon,
  PlusIcon,
  MinusIcon,
  Pencil1Icon,
  BookmarkIcon,
  CheckIcon,
  UploadIcon,
  DownloadIcon,
  TrashIcon
} from "@radix-ui/react-icons";
import { cn } from "@/lib/utils";
import { parseItems } from "@/metadataHelpers/itemMetadataHelpers";
import Token, {
  CustomSpell,
  SpellPrepLimitConfig,
  SpellLoadout
} from "@/metadataHelpers/TokenType";
import { getPluginId, PLUGIN_METADATA_ID } from "@/getPluginId";
import {
  DAMAGE_TYPES,
  CONDITIONS_2024,
  SPELL_SCHOOLS
} from "@/constants/dndSettings";
import { getAbilityModifier, getProficiencyBonus } from "@/dndCalculations";
import {
  playClickSound,
  playRememberSound,
  playRemoveSound,
  playFailToCastSound,
  getUnifiedSpells,
  computePreparedSpellLimit,
  computeEffectiveStats,
  getSpellCastingBadge,
  getShortCastingLabel,
  getSpellVisualTheme,
  openSpellWorkshopModal,
  SpellDetailContent,
  BookOpenIcon,
  SearchMagnifyIcon,
  SparklesStarIcon,
  LoadoutPresetIcon,
  ConcentrationIcon,
  readShardedMetadataArray,
  saveCompactMetadataArray,
  upsertCompactMetadataItem
} from "./SheetComponents";

const DEFAULT_LOADOUTS: SpellLoadout[] = [
  { id: "slot-1", name: "配置 1", spellIds: [] },
  { id: "slot-2", name: "配置 2", spellIds: [] },
  { id: "slot-3", name: "配置 3", spellIds: [] }
];

export default function SpellbookModal({ tokenId }: { tokenId: string }) {
  const [token, setToken] = useState<Token | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [levelFilter, setLevelFilter] = useState<string>("all");
  const [onlyRitual, setOnlyRitual] = useState(false);
  const [onlyConc, setOnlyConc] = useState(false);
  const [previewSpellId, setPreviewSpellId] = useState<string | null>(null);

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOrigin, setDragOrigin] = useState<"library" | "prepared" | null>(null);
  const [dropZoneTarget, setDropZoneTarget] = useState<"library" | "prepared" | null>(null);
  const [limitFlash, setLimitFlash] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const triggerToast = (msg: string, isAlert = false) => {
    setToastMsg(msg);
    if (isAlert) {
      setLimitFlash(true);
      window.setTimeout(() => setLimitFlash(false), 700);
    }
    window.setTimeout(() => {
      setToastMsg(prev => (prev === msg ? null : prev));
    }, 2200);
  };

  useEffect(() => {
    let isMounted = true;
    const load = async () => {
      const items = await OBR.scene.items.getItems([tokenId]);
      if (items.length > 0 && isMounted) {
        setToken(parseItems(items)[0]);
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
  }, [tokenId]);

  if (!token) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-mirage-950 text-white text-xs font-bold">
        載入法術書中...
      </div>
    );
  }

  const rawMeta = (token.item.metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};
  const unifiedSpells = getUnifiedSpells(token.spells || [], rawMeta.spellbook || []);
  const effectiveStats = computeEffectiveStats(
    token.abilities,
    token.armorClass,
    token.actions || [],
    unifiedSpells
  );
  const { effectiveAbilities } = effectiveStats;

  const profBonus = getProficiencyBonus(token.level || 1);
  const spellMod =
    token.spellcastingAbility !== "none"
      ? getAbilityModifier(effectiveAbilities[token.spellcastingAbility] || 10)
      : 0;
  const prepLimitCfg: SpellPrepLimitConfig = rawMeta.spellPrepLimit || {
    mode: "custom",
    customMax: 0,
    cantripMax: 0,
    bonusMax: 0
  };
  const maxPrepared = computePreparedSpellLimit(prepLimitCfg, token.level || 1, spellMod);
  const bonusMax = Number(prepLimitCfg.bonusMax) || 0;

  const currentThemeId =
    token.spellThemeOverride && token.spellThemeOverride !== "default"
      ? token.spellThemeOverride
      : token.spellcastingAbility;
  const visualTheme = getSpellVisualTheme(currentThemeId);

  const loadouts: SpellLoadout[] =
    Array.isArray(rawMeta.spellLoadouts) && rawMeta.spellLoadouts.length === 3
      ? rawMeta.spellLoadouts
      : DEFAULT_LOADOUTS;

  const preparedCantrips = unifiedSpells
    .filter(s => s.level === 0 && (s.preparedState || "prepared") === "prepared")
    .sort((a, b) => a.name.localeCompare(b.name));

  const preparedLeveledSpells = unifiedSpells
    .filter(s => s.level > 0 && (s.preparedState || "prepared") === "prepared")
    .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));

  const preparedAllSpells = [...preparedCantrips, ...preparedLeveledSpells];
  const preparedLevels = Array.from(new Set(preparedAllSpells.map(s => s.level))).sort(
    (a, b) => a - b
  );

  const alwaysSpells = unifiedSpells
    .filter(s => s.preparedState === "always")
    .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));

  const unpreparedSpells = unifiedSpells
    .filter(s => (s.preparedState || "prepared") === "unprepared")
    .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));

  const preparedCount = preparedLeveledSpells.length;
  const preparedCantripCount = preparedCantrips.length;
  const maxCantrips = Number(prepLimitCfg.cantripMax) || 0;
  const isAtLimit = maxPrepared > 0 && preparedCount >= maxPrepared;
  const isCantripAtLimit = maxCantrips > 0 && preparedCantripCount >= maxCantrips;
  const progressPct = maxPrepared > 0 ? Math.min(100, (preparedCount / maxPrepared) * 100) : 0;
  const leveledExcess = maxPrepared > 0 ? Math.max(0, preparedCount - maxPrepared) : 0;
  const cantripExcess = maxCantrips > 0 ? Math.max(0, preparedCantripCount - maxCantrips) : 0;
  const isOverPrepared = leveledExcess > 0;
  const isOverCantrip = cantripExcess > 0;
  const isAnyOverLimit = isOverPrepared || isOverCantrip;
  // Include all levels present across the spellbook so per-level export and clear work on any level
  const allPresentLevels = Array.from(new Set(unifiedSpells.map(s => s.level))).sort(
    (a, b) => a - b
  );

  const q = searchQuery.trim().toLowerCase();
  const filteredUnprepared = unpreparedSpells.filter(sp => {
    if (levelFilter !== "all" && sp.level !== Number(levelFilter)) return false;
    if (onlyRitual && !sp.isRitual) return false;
    if (onlyConc && !sp.isConcentration) return false;
    if (!q) return true;

    const schoolZh = sp.school ? SPELL_SCHOOLS[sp.school] || "" : "";
    const dmgZh = sp.damageType ? DAMAGE_TYPES[sp.damageType] || "" : "";
    const condZh = (sp.appliedConditions || []).map(c => CONDITIONS_2024[c] || c).join(" ");
    const haystack = `${sp.name} ${schoolZh} ${dmgZh} ${condZh} ${sp.description || ""}`.toLowerCase();
    return haystack.includes(q);
  });

  const activePreviewSpell =
    unifiedSpells.find(s => s.id === previewSpellId) ||
    filteredUnprepared[0] ||
    preparedAllSpells[0] ||
    alwaysSpells[0] ||
    null;

  const scopeLabel =
    levelFilter === "all" ? "全部" : levelFilter === "0" ? "戲法" : `${levelFilter}環`;

  // Adjust temporary extra prepared quota directly from header
  const handleAdjustBonusMax = async (delta: number) => {
    playClickSound();
    const nextBonus = bonusMax + delta;
    await OBR.scene.items.updateItems([tokenId], items => {
      if (items.length === 0) return;
      const item = items[0];
      const meta = (item.metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};
      const curCfg: SpellPrepLimitConfig = meta.spellPrepLimit || {
        mode: "custom",
        customMax: 0,
        cantripMax: 0,
        bonusMax: 0
      };
      meta.spellPrepLimit = { ...curCfg, bonusMax: nextBonus };
      item.metadata[PLUGIN_METADATA_ID] = meta;
    });
  };

  // Update prepared state for both cantrips and leveled spells with quota checks
  const handleSetSpellState = async (
    sp: CustomSpell,
    nextState: "unprepared" | "prepared" | "always"
  ) => {
    const curState = sp.preparedState || "prepared";
    if (curState === nextState) return;

    if (nextState === "prepared" && curState !== "prepared") {
      if (sp.level === 0) {
        if (maxCantrips > 0 && preparedCantripCount >= maxCantrips) {
          playFailToCastSound();
          triggerToast(`戲法配備額度已滿 ${preparedCantripCount}/${maxCantrips}`, true);
          return;
        }
      } else if (maxPrepared > 0 && preparedCount >= maxPrepared) {
        playFailToCastSound();
        triggerToast(`記憶額度已滿 ${preparedCount}/${maxPrepared}`, true);
        return;
      }
    }

    if (nextState === "unprepared") playRemoveSound();
    else playRememberSound();

    const updatedSpell: CustomSpell = { ...sp, preparedState: nextState };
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
  };

  // Scoped export for current level filter or all spells
  const handleExportScoped = () => {
    playClickSound();
    const targetList =
      levelFilter === "all"
        ? unifiedSpells
        : unifiedSpells.filter(s => s.level === Number(levelFilter));
    if (targetList.length === 0) {
      triggerToast(`${scopeLabel}無可匯出法術`, true);
      return;
    }
    const blob = new Blob([JSON.stringify(targetList, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const baseName = (token.item as any).text?.plainText || token.item.name || "Character";
    a.download = `${baseName}_Spells_${scopeLabel}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    triggerToast(`已匯出${scopeLabel} ${targetList.length} 首`);
  };

  // Scoped import into current level or keeping source levels when viewing all
  const handleImportScoped = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async ev => {
      try {
        const json = JSON.parse(ev.target?.result as string);
        if (!Array.isArray(json)) {
          playFailToCastSound();
          triggerToast("檔案格式錯誤", true);
          return;
        }
        const forcedLevel = levelFilter === "all" ? null : Number(levelFilter);
        const spellsKey = getPluginId("spells");

        await OBR.scene.items.updateItems([tokenId], items => {
          if (items.length === 0) return;
          const item = items[0];
          const fullList = readShardedMetadataArray<CustomSpell>(item.metadata, spellsKey);
          json.forEach((raw: any) => {
            const newId = Date.now().toString() + Math.random().toString(36).substring(2, 7);
            const resolvedLvl = forcedLevel !== null ? forcedLevel : Number(raw.level) || 0;
            const entry: CustomSpell = {
              id: newId,
              name: raw.name || "未命名法術",
              level: resolvedLvl,
              description: raw.description || "",
              ...raw,
              preparedState: "unprepared"
            };
            entry.id = newId;
            entry.level = resolvedLvl;
            fullList.push(entry);
          });
          saveCompactMetadataArray(item.metadata, spellsKey, fullList);
        });

        playRememberSound();
        triggerToast(`已匯入 ${json.length} 首至${scopeLabel}`);
      } catch (err) {
        playFailToCastSound();
        triggerToast("解析失敗", true);
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  // Double-confirm clear for current level filter or all spells
  const handleClearScoped = async () => {
    if (!confirmClear) {
      playClickSound();
      setConfirmClear(true);
      window.setTimeout(() => setConfirmClear(false), 3000);
      return;
    }

    playClickSound();
    setConfirmClear(false);
    const targetLevel = levelFilter === "all" ? null : Number(levelFilter);
    const spellsKey = getPluginId("spells");

    await OBR.scene.items.updateItems([tokenId], items => {
      if (items.length === 0) return;
      const item = items[0];
      const meta = (item.metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};
      if (Array.isArray(meta.spellbook)) {
        meta.spellbook =
          targetLevel === null
            ? []
            : meta.spellbook.filter((x: any) => Number(x.level) !== targetLevel);
        item.metadata[PLUGIN_METADATA_ID] = meta;
      }

      const fullList = readShardedMetadataArray<CustomSpell>(item.metadata, spellsKey);
      const kept =
        targetLevel === null
          ? []
          : fullList.filter(sp => Number(sp.level) !== targetLevel);
      saveCompactMetadataArray(item.metadata, spellsKey, kept);
    });

    triggerToast(`已清除${scopeLabel}法術`);
  };

  const handleSaveLoadout = async (slotIndex: number) => {
    playClickSound();
    const currentIds = preparedAllSpells.map(s => s.id);
    const nextLoadouts = loadouts.map((ld, idx) =>
      idx === slotIndex ? { ...ld, spellIds: currentIds } : ld
    );
    await OBR.scene.items.updateItems([tokenId], items => {
      if (items.length === 0) return;
      const item = items[0];
      const meta = (item.metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};
      meta.spellLoadouts = nextLoadouts;
      item.metadata[PLUGIN_METADATA_ID] = meta;
    });
    triggerToast(`已儲存至${loadouts[slotIndex].name}`);
  };

  const handleApplyLoadout = async (ld: SpellLoadout) => {
    const validSpells = ld.spellIds
      .map(id => unifiedSpells.find(s => s.id === id && s.preparedState !== "always"))
      .filter((s): s is CustomSpell => Boolean(s));

    if (validSpells.length === 0) {
      triggerToast(`${ld.name} 尚無內容`);
      return;
    }

    const leveledCount = validSpells.filter(s => s.level > 0).length;
    const cantripLoadoutCount = validSpells.filter(s => s.level === 0).length;

    if (maxPrepared > 0 && leveledCount > maxPrepared) {
      playFailToCastSound();
      triggerToast(`超出記憶上限 ${maxPrepared}`, true);
      return;
    }
    if (maxCantrips > 0 && cantripLoadoutCount > maxCantrips) {
      playFailToCastSound();
      triggerToast(`超出戲法上限 ${maxCantrips}`, true);
      return;
    }

    playRememberSound();
    const idSet = new Set(validSpells.map(s => s.id));
    const spellsKey = getPluginId("spells");

    await OBR.scene.items.updateItems([tokenId], items => {
      if (items.length === 0) return;
      const item = items[0];
      const meta = (item.metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};
      if (Array.isArray(meta.spellbook)) {
        meta.spellbook = [];
        item.metadata[PLUGIN_METADATA_ID] = meta;
      }

      const nextArr = unifiedSpells.map(sp => {
        if (sp.preparedState === "always") {
          return sp;
        }
        return {
          ...sp,
          preparedState: (idSet.has(sp.id) ? "prepared" : "unprepared") as "prepared" | "unprepared"
        };
      });
      saveCompactMetadataArray(item.metadata, spellsKey, nextArr);
    });
    triggerToast(`已切換至${ld.name}`);
  };

  const handleJumpToWorkshop = async (targetSpellId?: string) => {
    await OBR.modal.close("com.yourname.character-sheet-extension/spellbook-modal");
    await openSpellWorkshopModal(tokenId, {
      spellId: targetSpellId,
      mode: "manage"
    });
  };

  const handleDropOnPrepared = (e: React.DragEvent) => {
    e.preventDefault();
    setDropZoneTarget(null);
    if (dragOrigin === "library" && draggingId) {
      const target = unifiedSpells.find(s => s.id === draggingId);
      if (target) handleSetSpellState(target, "prepared");
    }
    setDraggingId(null);
    setDragOrigin(null);
  };

  const handleDropOnLibrary = (e: React.DragEvent) => {
    e.preventDefault();
    setDropZoneTarget(null);
    if (dragOrigin === "prepared" && draggingId) {
      const target = unifiedSpells.find(s => s.id === draggingId);
      if (target && target.preparedState === "prepared") {
        handleSetSpellState(target, "unprepared");
      }
    }
    setDraggingId(null);
    setDragOrigin(null);
  };

  return (
    <div className="fixed inset-0 w-screen h-screen flex flex-col bg-mirage-50 dark:bg-mirage-950 text-mirage-900 dark:text-mirage-50 font-sans select-none overflow-hidden">
      {toastMsg && (
        <div
          className={cn(
            "fixed top-3 left-1/2 -translate-x-1/2 z-[500] px-4 py-1.5 rounded-full text-xs font-black shadow-xl animate-in fade-in slide-in-from-top-2",
            limitFlash ? "bg-rose-500 text-white" : "bg-slate-200 text-slate-900"
          )}
        >
          {toastMsg}
        </div>
      )}

      {/* Top header: quota bar, inline bonus stepper, and 3 loadouts */}
      <div className="shrink-0 px-4 py-2.5 bg-white dark:bg-mirage-900 border-b border-mirage-200 dark:border-mirage-800 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <div className={cn("w-7 h-7 rounded-full flex items-center justify-center text-white shadow-sm", visualTheme.orb)}>
              <BookOpenIcon className="size-3.5" />
            </div>
            <h2 className="text-sm font-black">法術書</h2>
          </div>

          <div
            className={cn(
              "flex items-center gap-2 px-3 py-1 rounded-full border transition-all",
              limitFlash || isOverPrepared
                ? "bg-rose-500/20 border-rose-400 text-rose-300"
                : isAtLimit
                ? "bg-amber-500/15 border-amber-400/45"
                : "bg-mirage-50 dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800"
            )}
          >
            {/* Show red icon when over limit, amber when full, purple otherwise */}
            <BookmarkIcon
              className={cn(
                "size-3.5 fill-current shrink-0",
                isOverPrepared
                  ? "text-rose-400"
                  : isAtLimit
                  ? "text-amber-400"
                  : "text-[#bb99ff]"
              )}
            />
            <span className="text-xs font-black font-mono shrink-0">
              {preparedCount}
              {maxPrepared > 0 ? ` / ${maxPrepared}` : ""}
              {isOverPrepared ? `・超 ${leveledExcess}` : ""}
            </span>

            {maxPrepared > 0 && (
              <>
                <div className="w-16 h-1.5 rounded-full bg-mirage-200 dark:bg-mirage-800 overflow-hidden shrink-0">
                  <div
                    className={cn(
                      "h-full transition-all duration-300",
                      isOverPrepared
                        ? "bg-rose-500"
                        : isAtLimit
                        ? "bg-amber-400"
                        : visualTheme.orb
                    )}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>

                <div className="flex items-center gap-0.5 pl-1.5 border-l border-mirage-200 dark:border-mirage-800 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleAdjustBonusMax(-1)}
                    aria-label="減少額外記憶格"
                    className="w-5 h-5 rounded-full bg-mirage-200/70 dark:bg-mirage-800 hover:bg-rose-500/30 flex items-center justify-center outline-none"
                  >
                    <MinusIcon className="size-3" />
                  </button>
                  <span
                    className={cn(
                      "text-[10px] font-black font-mono px-1",
                      bonusMax !== 0 ? "text-emerald-400" : "text-mirage-400"
                    )}
                  >
                    {bonusMax >= 0 ? `+${bonusMax}` : bonusMax}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleAdjustBonusMax(1)}
                    aria-label="增加額外記憶格"
                    className="w-5 h-5 rounded-full bg-mirage-200/70 dark:bg-mirage-800 hover:bg-emerald-500/30 flex items-center justify-center outline-none"
                  >
                    <PlusIcon className="size-3" />
                  </button>
                </div>
              </>
            )}
          </div>

          {maxCantrips > 0 && (
            <span
              className={cn(
                "px-2.5 py-1 rounded-full text-[11px] font-black font-mono shrink-0 border",
                isOverCantrip
                  ? "bg-rose-500/20 text-rose-300 border-rose-400"
                  : isCantripAtLimit
                  ? "bg-amber-500/15 text-amber-400 border-amber-400/45"
                  : "bg-sky-500/15 text-sky-400 border-transparent"
              )}
            >
              戲法 {preparedCantripCount}/{maxCantrips}
              {isOverCantrip ? `・超 ${cantripExcess}` : ""}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 bg-mirage-100 dark:bg-mirage-950 p-1 rounded-full border border-mirage-200 dark:border-mirage-800">
            <LoadoutPresetIcon className="size-3.5 text-mirage-400 ml-1.5 mr-0.5" />
            {loadouts.map((ld, idx) => (
              <div
                key={ld.id}
                className="flex items-center bg-white dark:bg-mirage-900 rounded-full border border-mirage-200/70 dark:border-mirage-800 overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => handleApplyLoadout(ld)}
                  className="px-2.5 py-1 text-[11px] font-bold hover:text-[#bb99ff] transition-colors outline-none"
                >
                  {idx + 1}
                  {ld.spellIds.length > 0 && (
                    <span className="ml-1 text-[9px] text-mirage-400 font-mono">
                      {ld.spellIds.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveLoadout(idx)}
                  aria-label={`儲存配置 ${idx + 1}`}
                  className="px-1.5 py-1 border-l border-mirage-200/60 dark:border-mirage-800 text-mirage-400 hover:bg-[#bb99ff] hover:text-slate-950 transition-colors outline-none"
                >
                  <CheckIcon className="size-3" />
                </button>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() => OBR.modal.close("com.yourname.character-sheet-extension/spellbook-modal")}
            className="w-8 h-8 rounded-full bg-mirage-100 dark:bg-mirage-800 hover:bg-rose-500 hover:text-white flex items-center justify-center transition-colors outline-none"
          >
            <Cross2Icon className="size-4" />
          </button>
        </div>
      </div>
      {isAnyOverLimit && (
        <div className="shrink-0 px-4 py-1.5 bg-rose-500/20 border-b border-rose-400/40 text-rose-300 text-xs font-black text-center">
          目前超出記憶上限，請從中間「今日記憶」移出
          {leveledExcess > 0 ? ` ${leveledExcess} 首法術` : ""}
          {leveledExcess > 0 && cantripExcess > 0 ? "與" : ""}
          {cantripExcess > 0 ? ` ${cantripExcess} 首戲法` : ""}
          ，降回上限後方可施法
        </div>
      )}
      {/* 3-column workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-12 divide-x divide-mirage-200 dark:divide-mirage-800 overflow-hidden">
        {/* LEFT COLUMN (4 Cols): Unprepared library + scoped import/export/clear footer */}
        <div
          onDragOver={e => {
            e.preventDefault();
            if (dragOrigin === "prepared") setDropZoneTarget("library");
          }}
          onDragLeave={() => setDropZoneTarget(null)}
          onDrop={handleDropOnLibrary}
          className={cn(
            "col-span-4 h-full min-h-0 flex flex-col p-3 gap-2.5 overflow-hidden transition-colors",
            dropZoneTarget === "library"
              ? "bg-rose-500/10 ring-2 ring-inset ring-rose-400/50"
              : "bg-mirage-100/40 dark:bg-mirage-900/30"
          )}
        >
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="flex-1 flex items-center bg-white dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 h-8 px-3 gap-1.5">
              <SearchMagnifyIcon className="size-3.5 text-mirage-400 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="搜尋法術、屬性、效果..."
                className="flex-1 min-w-0 bg-transparent text-xs font-bold outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="text-mirage-400 hover:text-white outline-none"
                >
                  <Cross2Icon className="size-3" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                playClickSound();
                setOnlyRitual(p => !p);
              }}
              aria-label="僅看儀式"
              className={cn(
                "w-8 h-8 rounded-full border flex items-center justify-center transition-all outline-none shrink-0",
                onlyRitual
                  ? "bg-cyan-500/20 border-cyan-400 text-cyan-300"
                  : "bg-white dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 text-mirage-400"
              )}
            >
              <SparklesStarIcon className="size-3.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                playClickSound();
                setOnlyConc(p => !p);
              }}
              aria-label="僅看專注"
              className={cn(
                "w-8 h-8 rounded-full border flex items-center justify-center transition-all outline-none shrink-0",
                onlyConc
                  ? "bg-amber-500/20 border-amber-400 text-amber-300"
                  : "bg-white dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 text-mirage-400"
              )}
            >
              <ConcentrationIcon className="size-3.5" />
            </button>
          </div>

          {/* Level filter pills */}
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar shrink-0">
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setLevelFilter("all");
                setConfirmClear(false);
              }}
              className={cn(
                "px-2.5 py-0.5 rounded-full text-[11px] font-black border shrink-0 outline-none transition-all",
                levelFilter === "all"
                  ? "bg-[#bb99ff] text-slate-950 border-[#bb99ff]"
                  : "bg-white dark:bg-mirage-950 text-mirage-500 border-mirage-200 dark:border-mirage-800"
              )}
            >
              全
            </button>
            {allPresentLevels.map(lvl => (
              <button
                key={lvl}
                type="button"
                onClick={() => {
                  playClickSound();
                  setLevelFilter(prev => (prev === String(lvl) ? "all" : String(lvl)));
                  setConfirmClear(false);
                }}
                className={cn(
                  "px-2.5 py-0.5 rounded-full text-[11px] font-bold border shrink-0 outline-none transition-all",
                  levelFilter === String(lvl)
                    ? "bg-[#bb99ff] text-slate-950 border-[#bb99ff]"
                    : "bg-white dark:bg-mirage-950 text-mirage-500 border-mirage-200 dark:border-mirage-800"
                )}
              >
                {lvl === 0 ? "戲法" : `${lvl}環`}
              </button>
            ))}
          </div>

          {/* Unprepared spell list with prominent drag state */}
          <div className="flex-1 min-h-0 overflow-y-auto editor-scrollbar flex flex-col gap-1.5 pr-0.5">
            {filteredUnprepared.length === 0 ? (
              <div className="py-12 text-center text-xs font-bold text-mirage-400">
                無未記憶法術
              </div>
            ) : (
              filteredUnprepared.map(sp => {
                const isSelected = activePreviewSpell?.id === sp.id;
                const isDraggingThis = draggingId === sp.id;
                const spAtLimit = sp.level === 0 ? isCantripAtLimit : isAtLimit;
                return (
                  <div
                    key={sp.id}
                    draggable
                    onDragStart={() => {
                      setDraggingId(sp.id);
                      setDragOrigin("library");
                    }}
                    onDragEnd={() => {
                      setDraggingId(null);
                      setDragOrigin(null);
                      setDropZoneTarget(null);
                    }}
                    onMouseEnter={() => setPreviewSpellId(sp.id)}
                    onClick={() => setPreviewSpellId(sp.id)}
                    className={cn(
                      "flex items-center justify-between gap-2 px-3 py-2 rounded-2xl border cursor-grab active:cursor-grabbing transition-all",
                      isDraggingThis
                        ? "border-[#bb99ff] ring-2 ring-[#bb99ff] bg-[#bb99ff]/20 shadow-[0_0_16px_rgba(187,153,255,0.5)] scale-[0.98] opacity-85"
                        : isSelected
                        ? "bg-white dark:bg-mirage-900 border-[#bb99ff]"
                        : "bg-white/80 dark:bg-mirage-950 border-mirage-200/70 dark:border-mirage-800/70 hover:border-mirage-400"
                    )}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span
                        className={cn(
                          "text-[10px] font-black font-mono w-6 text-center py-0.5 rounded-full shrink-0",
                          sp.level === 0
                            ? "bg-sky-500/20 text-sky-400"
                            : "bg-mirage-100 dark:bg-mirage-800 text-mirage-500"
                        )}
                      >
                        {sp.level === 0 ? "戲" : sp.level}
                      </span>
                      <span className="text-xs font-black truncate">{sp.name}</span>
                      {sp.isRitual && <SparklesStarIcon className="size-3 text-cyan-400 shrink-0" />}
                      {sp.isConcentration && <ConcentrationIcon className="size-3 text-amber-400 shrink-0" />}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className={cn("text-[10px] px-2 py-0.2 rounded-full font-bold", getSpellCastingBadge(sp.castingTime))}>
                        {getShortCastingLabel(sp.castingTime)}
                      </span>
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          handleSetSpellState(sp, "prepared");
                        }}
                        aria-label="加入記憶"
                        className={cn(
                          "w-6 h-6 rounded-full flex items-center justify-center transition-colors outline-none",
                          spAtLimit
                            ? "bg-mirage-200 dark:bg-mirage-800 text-mirage-400"
                            : "bg-[#bb99ff]/20 hover:bg-[#bb99ff] text-[#bb99ff] hover:text-slate-950"
                        )}
                      >
                        <PlusIcon className="size-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Scoped per-level or all-levels import, export and double-confirm clear footer */}
          <div className="shrink-0 pt-2 border-t border-mirage-200 dark:border-mirage-800 flex items-center gap-1.5">
            <span className="px-2 py-1 rounded-full bg-mirage-200/60 dark:bg-mirage-800 text-[10px] font-black text-mirage-500 dark:text-mirage-300 shrink-0">
              {scopeLabel}
            </span>

            <label className="flex-1 h-7 rounded-full bg-white dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 hover:border-[#bb99ff] flex items-center justify-center gap-1 text-[11px] font-bold cursor-pointer transition-colors">
              <UploadIcon className="size-3 text-[#bb99ff]" />
              <span>匯入</span>
              <input type="file" accept=".json" className="hidden" onChange={handleImportScoped} />
            </label>

            <button
              type="button"
              onClick={handleExportScoped}
              className="flex-1 h-7 rounded-full bg-white dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 hover:border-sky-400 flex items-center justify-center gap-1 text-[11px] font-bold transition-colors outline-none"
            >
              <DownloadIcon className="size-3 text-sky-400" />
              <span>匯出</span>
            </button>

            <button
              type="button"
              onClick={handleClearScoped}
              className={cn(
                "h-7 px-2.5 rounded-full border flex items-center justify-center gap-1 text-[11px] font-bold transition-colors outline-none shrink-0",
                confirmClear
                  ? "bg-rose-600 text-white border-rose-500"
                  : "bg-white dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 text-mirage-400 hover:text-rose-400 hover:border-rose-400/50"
              )}
            >
              {confirmClear ? <Cross2Icon className="size-3" /> : <TrashIcon className="size-3" />}
              <span>{confirmClear ? "確認" : "清除"}</span>
            </button>
          </div>
        </div>

        {/* CENTER COLUMN (4 Cols): Prepared cantrips and leveled spells grouped by level */}
        <div
          onDragOver={e => {
            e.preventDefault();
            if (dragOrigin === "library") setDropZoneTarget("prepared");
          }}
          onDragLeave={() => setDropZoneTarget(null)}
          onDrop={handleDropOnPrepared}
          className={cn(
            "col-span-4 h-full min-h-0 flex flex-col p-3 gap-3 overflow-y-auto editor-scrollbar transition-colors",
            dropZoneTarget === "prepared"
              ? "bg-[#bb99ff]/10 ring-2 ring-inset ring-[#bb99ff]"
              : "bg-transparent"
          )}
        >
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-1.5 text-xs font-black text-[#bb99ff]">
                <BookmarkIcon className="size-3.5 fill-current" />
                <span>今日記憶</span>
              </div>
              <span className="text-[11px] font-mono font-black text-mirage-400">
                {preparedCount}
                {maxPrepared > 0 ? `/${maxPrepared}` : ""}
              </span>
            </div>

            {preparedAllSpells.length === 0 ? (
              <div className="py-8 rounded-2xl border border-dashed border-mirage-300 dark:border-mirage-800 flex items-center justify-center text-xs font-bold text-mirage-400">
                點擊左側加號或拖曳法術或戲法至此
              </div>
            ) : (
              preparedLevels.map(lvl => {
                const lvlGroup = preparedAllSpells.filter(s => s.level === lvl);
                return (
                  <div key={`prep-lvl-${lvl}`} className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between px-1.5">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={cn(
                            "w-1 h-3.5 rounded-full",
                            lvl === 0 ? "bg-sky-400" : visualTheme.bar
                          )}
                        />
                        <span className="text-[11px] font-black text-mirage-500 dark:text-mirage-300">
                          {lvl === 0 ? "戲法" : `${lvl} 環`}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono font-bold text-mirage-400">
                        {lvl === 0 && maxCantrips > 0
                          ? `${lvlGroup.length}/${maxCantrips}`
                          : lvlGroup.length}
                      </span>
                    </div>

                    {lvlGroup.map(sp => {
                      const isSelected = activePreviewSpell?.id === sp.id;
                      const isDraggingThis = draggingId === sp.id;
                      return (
                        <div
                          key={sp.id}
                          draggable
                          onDragStart={() => {
                            setDraggingId(sp.id);
                            setDragOrigin("prepared");
                          }}
                          onDragEnd={() => {
                            setDraggingId(null);
                            setDragOrigin(null);
                            setDropZoneTarget(null);
                          }}
                          onMouseEnter={() => setPreviewSpellId(sp.id)}
                          onClick={() => setPreviewSpellId(sp.id)}
                          className={cn(
                            "flex items-center justify-between gap-2 px-3 py-2 rounded-2xl border cursor-grab active:cursor-grabbing transition-all",
                            isDraggingThis
                              ? "border-rose-400 ring-2 ring-rose-400 bg-rose-500/15 shadow-[0_0_16px_rgba(244,63,94,0.45)] scale-[0.98] opacity-85"
                              : isSelected
                              ? cn("bg-white dark:bg-mirage-900", visualTheme.preparedBorder)
                              : "bg-white dark:bg-mirage-900/70 border-mirage-200 dark:border-mirage-800 hover:border-[#bb99ff]/60"
                          )}
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <span
                              className={cn(
                                "text-[10px] font-black font-mono w-6 text-center py-0.5 rounded-full shrink-0",
                                sp.level === 0
                                  ? "bg-sky-500 text-white"
                                  : cn("text-white", visualTheme.orb)
                              )}
                            >
                              {sp.level === 0 ? "戲" : sp.level}
                            </span>
                            <span className="text-xs font-black truncate">{sp.name}</span>
                            {sp.isConcentration && (
                              <ConcentrationIcon className="size-3 text-amber-400 shrink-0" />
                            )}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation();
                                handleSetSpellState(sp, "always");
                              }}
                              aria-label="設為常駐"
                              className="w-6 h-6 rounded-full text-mirage-400 hover:text-amber-400 hover:bg-amber-500/15 flex items-center justify-center transition-colors outline-none"
                            >
                              <SparklesStarIcon className="size-3" />
                            </button>
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation();
                                handleSetSpellState(sp, "unprepared");
                              }}
                              aria-label="移出記憶"
                              className="w-6 h-6 rounded-full bg-mirage-100 dark:bg-mirage-800 hover:bg-rose-500 hover:text-white text-mirage-400 flex items-center justify-center transition-colors outline-none"
                            >
                              <Cross2Icon className="size-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })
            )}
          </div>

          {alwaysSpells.length > 0 && (
            <div className="flex flex-col gap-1.5 pt-2 border-t border-mirage-200 dark:border-mirage-800">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-1.5 text-xs font-black text-amber-400">
                  <SparklesStarIcon className="size-3.5" />
                  <span>常駐記憶</span>
                </div>
                <span className="text-[11px] font-mono font-black text-mirage-400">
                  {alwaysSpells.length}
                </span>
              </div>

              {alwaysSpells.map(sp => {
                const isSelected = activePreviewSpell?.id === sp.id;
                return (
                  <div
                    key={sp.id}
                    onMouseEnter={() => setPreviewSpellId(sp.id)}
                    onClick={() => setPreviewSpellId(sp.id)}
                    className={cn(
                      "flex items-center justify-between gap-2 px-3 py-1.5 rounded-2xl border cursor-pointer transition-all",
                      isSelected
                        ? "bg-amber-500/10 border-amber-400/60"
                        : "bg-white/60 dark:bg-mirage-900/40 border-mirage-200/60 dark:border-mirage-800/60 hover:border-amber-400/40"
                    )}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span className="text-[10px] font-black font-mono w-6 text-center py-0.5 rounded-full bg-amber-500/20 text-amber-400 shrink-0">
                        {sp.level === 0 ? "戲" : sp.level}
                      </span>
                      <span className="text-xs font-bold truncate">{sp.name}</span>
                    </div>

                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        handleSetSpellState(sp, "unprepared");
                      }}
                      aria-label="取消常駐"
                      className="w-6 h-6 rounded-full text-amber-400 hover:bg-rose-500 hover:text-white flex items-center justify-center transition-colors outline-none"
                    >
                      <SparklesStarIcon className="size-3 fill-current" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT COLUMN (4 Cols): Live Spell Detail Preview */}
        <div className="col-span-4 h-full min-h-0 flex flex-col p-3.5 bg-mirage-100/50 dark:bg-black/25 gap-2.5 overflow-hidden">
          <div className="flex items-center justify-between px-1 shrink-0">
            <span className="text-[11px] font-black text-mirage-400">法術詳情</span>
            <div className="flex items-center gap-1.5">
              {activePreviewSpell && (
                <button
                  type="button"
                  onClick={() => handleJumpToWorkshop(activePreviewSpell.id)}
                  aria-label="編輯此法術"
                  className="h-7 px-2.5 rounded-full bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 hover:border-[#bb99ff] text-xs font-bold flex items-center gap-1 transition-colors outline-none"
                >
                  <Pencil1Icon className="size-3 text-[#bb99ff]" />
                  <span>編輯</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => handleJumpToWorkshop()}
                aria-label="建立新法術"
                className="h-7 w-7 rounded-full bg-[#bb99ff] text-slate-950 flex items-center justify-center hover:opacity-90 outline-none"
              >
                <PlusIcon className="size-3.5" />
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto editor-scrollbar">
            {activePreviewSpell ? (
              <SpellDetailContent
                spell={activePreviewSpell}
                charLevel={token.level || 1}
                profBonus={profBonus}
                tokenAbilities={effectiveAbilities}
                defaultSpellStat={token.spellcastingAbility}
                isPreview={true}
              />
            ) : (
              <div className="h-full rounded-2xl border border-dashed border-mirage-300 dark:border-mirage-800 flex items-center justify-center text-xs font-bold text-mirage-400">
                點選法術檢視詳細效果
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}