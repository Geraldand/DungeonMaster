// File: src/characterSheet/EmbersEffectPicker.tsx
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import OBR from "@owlbear-rodeo/sdk";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Cross2Icon, ReloadIcon } from "@radix-ui/react-icons";
import { cn } from "@/lib/utils";

const EMBERS_THEATER_BRIDGE_CHANNEL = "eu.armindo.embers/theater-bridge";

export interface EmbersCatalogSpellEntry {
  instanceId: string;
  baseSpellId: string;
  name: string;
  thumbnailUrl: string;
  parameters: Record<string, unknown>;
  minTargets: number;
  maxTargets?: number;
  replicate: string;
  isCustom: boolean;
}

export interface EmbersCatalogGroup {
  name: string;
  spells: EmbersCatalogSpellEntry[];
}

export interface EmbersCatalogPayload {
  groups: EmbersCatalogGroup[];
  allSpells: EmbersCatalogSpellEntry[];
  assetLocation: string;
}

// Keep module-level + sessionStorage cache so opening workshops does not wait on bridge every time
const EMBERS_CATALOG_CACHE_KEY = "obr_sheet_embers_catalog_cache_v1";
const EMBERS_CATALOG_TTL_MS = 90_000;
let cachedEmbersCatalog: EmbersCatalogPayload | null = (() => {
  try {
    const raw = sessionStorage.getItem(EMBERS_CATALOG_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.ts && Date.now() - parsed.ts < EMBERS_CATALOG_TTL_MS && parsed.data) {
      return parsed.data as EmbersCatalogPayload;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
})();

function persistEmbersCatalogCache(data: EmbersCatalogPayload) {
  cachedEmbersCatalog = data;
  try {
    sessionStorage.setItem(
      EMBERS_CATALOG_CACHE_KEY,
      JSON.stringify({ ts: Date.now(), data })
    );
  } catch {
    // Ignore quota errors
  }
}

function playLightClick() {
  try {
    const audio = new Audio("/click.mp3");
    audio.volume = 0.15;
    audio.play().catch(() => {});
  } catch (e) {}
}

export function fetchEmbersCatalogFromBridge(
  timeoutMs = 2400
): Promise<EmbersCatalogPayload | null> {
  return new Promise((resolve) => {
    const requestId = `sheet-cat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    let settled = false;
    const chunkBuffers: Record<string, { chunks: string[]; received: number; total: number }> = {};

    const finish = (result: EmbersCatalogPayload | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      unsub();
      if (result) persistEmbersCatalogCache(result);
      resolve(result);
    };

    const unsub = OBR.broadcast.onMessage(EMBERS_THEATER_BRIDGE_CHANNEL, (msg) => {
      const data = msg.data as Record<string, any> | undefined;
      if (!data || data.type !== "CATALOG_RESPONSE" || data.requestId !== requestId) return;

      if (data.__single && typeof data.data === "string") {
        try {
          const parsed = JSON.parse(data.data) as EmbersCatalogPayload;
          finish({
            groups: Array.isArray(parsed.groups) ? parsed.groups : [],
            allSpells: Array.isArray(parsed.allSpells) ? parsed.allSpells : [],
            assetLocation: typeof parsed.assetLocation === "string" ? parsed.assetLocation : "",
          });
        } catch {
          finish(null);
        }
        return;
      }

      if (data.__isChunk && typeof data.messageId === "string") {
        const { messageId, index, total, chunk } = data;
        if (!chunkBuffers[messageId]) {
          chunkBuffers[messageId] = { chunks: new Array(total), received: 0, total };
        }
        const entry = chunkBuffers[messageId];
        if (entry.chunks[index] === undefined) {
          entry.chunks[index] = chunk;
          entry.received += 1;
        }
        if (entry.received < entry.total) return;

        const joined = entry.chunks.join("");
        delete chunkBuffers[messageId];
        try {
          const parsed = JSON.parse(joined) as EmbersCatalogPayload;
          finish({
            groups: Array.isArray(parsed.groups) ? parsed.groups : [],
            allSpells: Array.isArray(parsed.allSpells) ? parsed.allSpells : [],
            assetLocation: typeof parsed.assetLocation === "string" ? parsed.assetLocation : "",
          });
        } catch {
          finish(null);
        }
      }
    });

    const timer = window.setTimeout(() => finish(null), timeoutMs);

    OBR.broadcast
      .sendMessage(
        EMBERS_THEATER_BRIDGE_CHANNEL,
        { type: "GET_CATALOG", requestId },
        { destination: "LOCAL" }
      )
      .catch(() => finish(null));
  });
}

function EmbersThumb({ url, size = 24 }: { url?: string; size?: number }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [url]);

  if (!url || failed) {
    return (
      <div
        style={{ width: size, height: size }}
        className="rounded-lg bg-[#bb99ff]/20 border border-[#bb99ff]/35 flex items-center justify-center shrink-0 text-[#bb99ff]"
      >
        <svg
          width={Math.round(size * 0.56)}
          height={Math.round(size * 0.56)}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M15 4V2" />
          <path d="M15 16v-2" />
          <path d="M8 9h2" />
          <path d="M20 9h2" />
          <path d="m3 21 9-9" />
          <path d="M17.8 6.2 19 5" />
        </svg>
      </div>
    );
  }

  return (
    <img
      src={url}
      alt=""
      loading="lazy"
      draggable={false}
      onError={() => setFailed(true)}
      style={{ width: size, height: size }}
      className="rounded-lg object-cover bg-black/35 shrink-0"
    />
  );
}

const PARAM_TRANSLATIONS: Record<string, string> = {
  Color: "顏色",
  "Radius (in cells)": "半徑格數",
  Transparency: "透明度",
  "Weapon variant": "武器樣式",
  Type: "類型",
  Size: "大小",
  Speed: "速度",
  Direction: "方向",
  Distance: "距離",
  Length: "長度",
  Width: "寬度",
};
const SPELL_INDEX_LEGACY_KEY = "com.battle-system.smoke/spell-index";
const SPELL_INDEX_META_KEY = "com.battle-system.smoke/spell-index_meta";
const SPELL_INDEX_CHUNK_PREFIX = "com.battle-system.smoke/spell-index_c";

// Read sharded spell index chunks with backward compatibility for the legacy single key
function readEmbersSpellIndex(meta: Record<string, any> | undefined): any[] {
  if (!meta || typeof meta !== "object") return [];
  const header = meta[SPELL_INDEX_META_KEY] as { chunkCount?: number } | undefined;
  const chunkCount = Math.max(0, Number(header?.chunkCount) || 0);
  const chunkKeys: string[] = [];

  if (chunkCount > 0) {
    for (let i = 0; i < chunkCount; i++) {
      chunkKeys.push(`${SPELL_INDEX_CHUNK_PREFIX}${i}`);
    }
  } else {
    for (const k of Object.keys(meta)) {
      if (k.startsWith(SPELL_INDEX_CHUNK_PREFIX)) chunkKeys.push(k);
    }
    chunkKeys.sort();
  }

  if (chunkKeys.length > 0) {
    const merged: any[] = [];
    for (const key of chunkKeys) {
      const part = meta[key];
      if (Array.isArray(part)) merged.push(...part);
    }
    return merged;
  }

  return Array.isArray(meta[SPELL_INDEX_LEGACY_KEY]) ? (meta[SPELL_INDEX_LEGACY_KEY] as any[]) : [];
}
export function EmbersEffectPicker({
  form,
  setForm,
}: {
  form: any;
  setForm: (f: any) => void;
}) {
  const [catalog, setCatalog] = useState<EmbersCatalogPayload | null>(() => cachedEmbersCatalog);
  const [legacySpells, setLegacySpells] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"book" | "all">("book");
  const [search, setSearch] = useState("");
  const [selectedGroup, setSelectedGroup] = useState<string>("all");

  const refreshCatalog = async () => {
    setLoading(true);
    const [bridgeRes, sceneMeta] = await Promise.all([
      fetchEmbersCatalogFromBridge(),
      OBR.scene.getMetadata().catch(() => ({} as Record<string, any>)),
    ]);
    if (bridgeRes) {
      setCatalog(bridgeRes);
      if (bridgeRes.groups.length === 0) setActiveTab("all");
    }
    const legacy = readEmbersSpellIndex(sceneMeta);
    setLegacySpells(legacy);
    setLoading(false);
  };

  useEffect(() => {
    let mounted = true;
    const init = async () => {
      const sceneMeta = await OBR.scene.getMetadata().catch(() => ({} as Record<string, any>));
      if (mounted) {
        setLegacySpells(readEmbersSpellIndex(sceneMeta));
      }
      if (!cachedEmbersCatalog) {
        const res = await fetchEmbersCatalogFromBridge();
        if (mounted && res) {
          setCatalog(res);
          if (res.groups.length === 0) setActiveTab("all");
        }
      }
    };
    init();
    return () => {
      mounted = false;
    };
  }, []);

  // Merge live Embers catalog with legacy scene index fallback
  const mergedAllSpells = useMemo<EmbersCatalogSpellEntry[]>(() => {
    if (catalog && catalog.allSpells.length > 0) return catalog.allSpells;
    return legacySpells.map((s: any) => ({
      instanceId: s.id,
      baseSpellId: s.id,
      name: s.name || s.id,
      thumbnailUrl: s.thumbnailUrl || "",
      parameters: {},
      minTargets: 1,
      replicate: "no",
      isCustom: String(s.id || "").startsWith("$."),
    }));
  }, [catalog, legacySpells]);

  const currentSpellEntry = useMemo(() => {
    if (!form.embersId) return null;
    const fromGroups = catalog?.groups
      .flatMap((g) => g.spells)
      .find((s) => s.baseSpellId === form.embersId);
    if (fromGroups) return fromGroups;
    return mergedAllSpells.find((s) => s.baseSpellId === form.embersId) || null;
  }, [catalog, mergedAllSpells, form.embersId]);

  const legacyMetaEntry = useMemo(
    () => legacySpells.find((s: any) => s.id === form.embersId) || null,
    [legacySpells, form.embersId]
  );

  const filteredAllSpells = useMemo(() => {
    const kw = search.trim().toLowerCase();
    if (!kw) return mergedAllSpells;
    return mergedAllSpells.filter(
      (sp) =>
        sp.name.toLowerCase().includes(kw) || sp.baseSpellId.toLowerCase().includes(kw)
    );
  }, [mergedAllSpells, search]);

  const filteredGroups = useMemo(() => {
    const groups = catalog?.groups || [];
    const kw = search.trim().toLowerCase();
    return groups
      .filter((g) => selectedGroup === "all" || g.name === selectedGroup)
      .map((g) => ({
        ...g,
        spells: kw
          ? g.spells.filter(
              (sp) =>
                sp.name.toLowerCase().includes(kw) ||
                sp.baseSpellId.toLowerCase().includes(kw)
            )
          : g.spells,
      }))
      .filter((g) => g.spells.length > 0);
  }, [catalog, search, selectedGroup]);

  const handleSelectEntry = (entry: EmbersCatalogSpellEntry) => {
    playLightClick();
    const legacyDef = legacySpells.find((s: any) => s.id === entry.baseSpellId);
    const defaults: Record<string, any> = {};
    if (legacyDef?.parameters) {
      legacyDef.parameters.forEach((p: any) => {
        if (p.defaultValue !== undefined) defaults[p.id] = p.defaultValue;
      });
    }
    const mergedParams = {
      ...defaults,
      ...(entry.parameters && typeof entry.parameters === "object" ? entry.parameters : {}),
    };
    setForm({
      ...form,
      embersId: entry.baseSpellId,
      embersVariants: mergedParams,
    });
    setPickerOpen(false);
  };

  const handleClear = () => {
    playLightClick();
    setForm({
      ...form,
      embersId: undefined,
      embersVariants: {},
    });
  };

  return (
    <div className="flex flex-col bg-mirage-50 dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 rounded-2xl overflow-hidden shadow-sm">
      {/* Compact Trigger Row */}
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 min-h-[40px]">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span className="text-[10px] font-black text-orange-400 shrink-0">特效</span>
          {form.embersId ? (
            <>
              <EmbersThumb url={currentSpellEntry?.thumbnailUrl} size={24} />
              <span className="text-xs font-black text-mirage-900 dark:text-mirage-50 truncate">
                {currentSpellEntry?.name || form.embersId}
              </span>
            </>
          ) : (
            <span className="text-xs font-bold text-mirage-400 truncate">尚未綁定 Embers 特效</span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {form.embersId && (
            <button
              type="button"
              onClick={handleClear}
              title="移除特效"
              className="w-6 h-6 rounded-full bg-mirage-200/70 dark:bg-mirage-800 hover:bg-rose-500 hover:text-white text-mirage-400 flex items-center justify-center transition-colors outline-none"
            >
              <Cross2Icon className="size-3" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              playLightClick();
              setPickerOpen(true);
              if (!catalog) refreshCatalog();
            }}
            className="h-7 px-3 rounded-full bg-orange-500/20 hover:bg-orange-500/35 text-orange-500 dark:text-orange-300 border border-orange-400/40 text-[11px] font-black transition-colors outline-none"
          >
            {form.embersId ? "更換" : "選擇特效"}
          </button>
        </div>
      </div>

      {/* Legacy Parameter Overrides if available */}
      {legacyMetaEntry?.parameters && legacyMetaEntry.parameters.length > 0 && (
        <div className="flex flex-col divide-y divide-mirage-200/40 dark:divide-mirage-800/40 bg-black/5 dark:bg-black/20 border-t border-mirage-200/50 dark:border-mirage-800/50">
          {legacyMetaEntry.parameters.map((p: any) => {
            const currentValue = form.embersVariants?.[p.id] ?? p.defaultValue;
            return (
              <div key={p.id} className="flex h-8 items-center px-3">
                <span className="text-[10px] font-bold text-mirage-500 shrink-0 w-[90px] truncate pr-2">
                  {PARAM_TRANSLATIONS[p.name] || p.name}
                </span>
                <div className="flex-1 min-w-0 h-full flex items-center justify-end">
                  {p.type === "options" && (
                    <Select
                      value={currentValue || ""}
                      onValueChange={(v) =>
                        setForm({ ...form, embersVariants: { ...form.embersVariants, [p.id]: v } })
                      }
                    >
                      <SelectTrigger className="w-full h-full border-none bg-transparent shadow-none focus:ring-0 text-[10px] font-bold outline-none px-0 text-right justify-end [&>span]:truncate">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent position="popper" sideOffset={4} className="max-h-[160px] overflow-y-auto rounded-xl z-[9999]">
                        {p.content?.map((opt: any) => (
                          <SelectItem key={opt.value} value={opt.value} className="rounded-lg text-[10px]">
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}

                  {p.type === "number" && (
                    <input
                      type="number"
                      value={currentValue || 0}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          embersVariants: { ...form.embersVariants, [p.id]: Number(e.target.value) },
                        })
                      }
                      className="w-full h-full bg-transparent px-0 text-right text-[11px] font-bold outline-none text-mirage-900 dark:text-mirage-50"
                    />
                  )}

                  {p.type === "boolean" && (
                    <div className="flex items-center justify-end h-full w-full">
                      <Checkbox
                        checked={!!currentValue}
                        onCheckedChange={(chk) =>
                          setForm({
                            ...form,
                            embersVariants: { ...form.embersVariants, [p.id]: !!chk },
                          })
                        }
                        className="w-3.5 h-3.5 rounded-full"
                      />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Visual Thumbnail + Name Picker Portal Modal */}
      {pickerOpen &&
        createPortal(
          <div
            onClick={() => setPickerOpen(false)}
            className="fixed inset-0 z-[600] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-in fade-in duration-150"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[540px] max-h-[82vh] flex flex-col rounded-3xl bg-white dark:bg-[#1e2235] text-mirage-900 dark:text-mirage-50 border border-mirage-200 dark:border-white/15 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
            >
              {/* Modal Header */}
              <div className="shrink-0 px-4 py-3 bg-mirage-50 dark:bg-[#262b42] border-b border-mirage-200 dark:border-white/10 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-sm font-black truncate">選擇 Embers 法術特效</span>
                  <span
                    className={cn(
                      "px-2 py-0.5 rounded-full text-[10px] font-black shrink-0",
                      catalog
                        ? "bg-emerald-500/20 text-emerald-400"
                        : "bg-amber-500/20 text-amber-400"
                    )}
                  >
                    {loading
                      ? "同步中..."
                      : catalog
                      ? `已連線・${mergedAllSpells.length} 項`
                      : mergedAllSpells.length > 0
                      ? `索引模式・${mergedAllSpells.length} 項`
                      : "未連線"}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      playLightClick();
                      refreshCatalog();
                    }}
                    title="重新同步 Embers 目錄"
                    className="w-7 h-7 rounded-full bg-mirage-200/70 dark:bg-white/10 hover:bg-[#bb99ff] hover:text-slate-950 flex items-center justify-center transition-colors outline-none"
                  >
                    <ReloadIcon className={cn("size-3.5", loading && "animate-spin")} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPickerOpen(false)}
                    className="w-7 h-7 rounded-full bg-mirage-200/70 dark:bg-white/10 hover:bg-rose-500 hover:text-white flex items-center justify-center transition-colors outline-none"
                  >
                    <Cross2Icon className="size-3.5" />
                  </button>
                </div>
              </div>

              {/* Search & Tabs */}
              <div className="shrink-0 p-3 flex flex-col gap-2 border-b border-mirage-200/70 dark:border-white/10">
                <div className="flex items-center gap-2">
                  <div className="flex bg-mirage-100 dark:bg-black/30 p-0.5 rounded-full shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        playLightClick();
                        setActiveTab("book");
                      }}
                      className={cn(
                        "px-3 py-1 rounded-full text-xs font-black transition-all outline-none",
                        activeTab === "book"
                          ? "bg-[#bb99ff] text-slate-950 shadow-sm"
                          : "text-mirage-500 dark:text-gray-400"
                      )}
                    >
                      法術書
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        playLightClick();
                        setActiveTab("all");
                      }}
                      className={cn(
                        "px-3 py-1 rounded-full text-xs font-black transition-all outline-none",
                        activeTab === "all"
                          ? "bg-[#bb99ff] text-slate-950 shadow-sm"
                          : "text-mirage-500 dark:text-gray-400"
                      )}
                    >
                      全部特效
                    </button>
                  </div>

                  <div className="flex-1 flex items-center bg-mirage-100 dark:bg-black/35 rounded-full border border-mirage-200 dark:border-white/10 h-8 px-3 gap-1.5">
                    <input
                      type="text"
                      autoFocus
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="搜尋特效名稱或關鍵字..."
                      className="flex-1 min-w-0 bg-transparent text-xs font-bold outline-none"
                    />
                    {search && (
                      <button
                        type="button"
                        onClick={() => setSearch("")}
                        className="text-mirage-400 hover:text-white outline-none"
                      >
                        <Cross2Icon className="size-3" />
                      </button>
                    )}
                  </div>
                </div>

                {activeTab === "book" && (catalog?.groups?.length || 0) > 1 && (
                  <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                    <button
                      type="button"
                      onClick={() => {
                        playLightClick();
                        setSelectedGroup("all");
                      }}
                      className={cn(
                        "px-2.5 py-0.5 rounded-full text-[11px] font-black border shrink-0 outline-none",
                        selectedGroup === "all"
                          ? "bg-[#bb99ff]/20 border-[#bb99ff] text-[#bb99ff]"
                          : "bg-transparent border-mirage-200 dark:border-white/10 text-mirage-400"
                      )}
                    >
                      全部分組
                    </button>
                    {(catalog?.groups || []).map((g) => (
                      <button
                        key={g.name}
                        type="button"
                        onClick={() => {
                          playLightClick();
                          setSelectedGroup(g.name);
                        }}
                        className={cn(
                          "px-2.5 py-0.5 rounded-full text-[11px] font-bold border shrink-0 outline-none",
                          selectedGroup === g.name
                            ? "bg-[#bb99ff]/20 border-[#bb99ff] text-[#bb99ff]"
                            : "bg-transparent border-mirage-200 dark:border-white/10 text-mirage-400"
                        )}
                      >
                        {g.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Multi-column Visual Icon + Name Grid */}
              <div className="flex-1 min-h-0 overflow-y-auto editor-scrollbar p-3">
                {mergedAllSpells.length === 0 ? (
                  <div className="py-12 flex flex-col items-center justify-center gap-2 text-center">
                    <span className="text-xs font-black text-mirage-400">
                      未偵測到 Embers 法術目錄
                    </span>
                    <span className="text-[11px] font-bold text-mirage-500">
                      請確認房間已啟用最新版 Embers 擴充，或點擊右上角按鈕重新同步
                    </span>
                  </div>
                ) : activeTab === "book" && filteredGroups.length > 0 ? (
                  <div className="flex flex-col gap-3">
                    {filteredGroups.map((grp) => (
                      <div key={grp.name} className="flex flex-col gap-1.5">
                        <span className="text-[11px] font-black text-[#bb99ff] px-1">
                          {grp.name}
                        </span>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                          {grp.spells.map((sp) => {
                            const selected = form.embersId === sp.baseSpellId;
                            return (
                              <button
                                key={sp.instanceId}
                                type="button"
                                onClick={() => handleSelectEntry(sp)}
                                className={cn(
                                  "flex items-center gap-2 px-2.5 py-2 rounded-2xl border text-left transition-all outline-none",
                                  selected
                                    ? "bg-[#bb99ff]/20 border-[#bb99ff] shadow-sm"
                                    : "bg-mirage-50 dark:bg-[#2a3049] border-transparent hover:border-[#bb99ff]/60"
                                )}
                              >
                                <EmbersThumb url={sp.thumbnailUrl} size={28} />
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs font-black truncate">{sp.name}</div>
                                  {sp.isCustom && (
                                    <div className="text-[9px] font-bold text-amber-400">自訂</div>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {filteredAllSpells.map((sp) => {
                      const selected = form.embersId === sp.baseSpellId;
                      return (
                        <button
                          key={sp.instanceId}
                          type="button"
                          onClick={() => handleSelectEntry(sp)}
                          className={cn(
                            "flex items-center gap-2 px-2.5 py-2 rounded-2xl border text-left transition-all outline-none",
                            selected
                              ? "bg-[#bb99ff]/20 border-[#bb99ff] shadow-sm"
                              : "bg-mirage-50 dark:bg-[#2a3049] border-transparent hover:border-[#bb99ff]/60"
                          )}
                        >
                          <EmbersThumb url={sp.thumbnailUrl} size={28} />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-black truncate">{sp.name}</div>
                            {sp.isCustom && (
                              <div className="text-[9px] font-bold text-amber-400">自訂</div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}