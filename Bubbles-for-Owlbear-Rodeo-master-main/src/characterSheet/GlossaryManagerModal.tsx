// File: src/characterSheet/GlossaryManagerModal.tsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import OBR from "@owlbear-rodeo/sdk";
import {
  CheckIcon,
  Cross2Icon,
  DownloadIcon,
  PlusIcon,
  QuestionMarkCircledIcon,
  TrashIcon,
  UploadIcon
} from "@radix-ui/react-icons";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  BUILTIN_GLOSSARY_ENTRIES,
  GLOSSARY_CATEGORY_LABELS,
  GlossaryCategory,
  GlossaryEntry,
  loadLocalGlossaryMirror,
  normalizeGlossaryEntry,
  saveRoomGlossary,
  useRoomGlossary
} from "./glossarySystem";
import { RichTextRenderer } from "./RichTextSystem";

export const GLOSSARY_MODAL_ID = "com.yourname.character-sheet-extension/glossary-manager";

function playUiClick() {
  try {
    const audio = new Audio("/click.mp3");
    audio.volume = 0.15;
    audio.play().catch(() => {});
  } catch {
    // Ignore audio playback restrictions
  }
}

function createBlankGlossaryEntry(): GlossaryEntry {
  return {
    id: `g_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    term: "",
    aliases: [],
    category: "custom",
    summary: "",
    content: "",
    isBuiltin: false
  };
}

export default function GlossaryManagerModal({
  standalone = false,
  onClose
}: {
  standalone?: boolean;
  onClose?: () => void;
}) {
  const { customEntries, allEntries, storageStats } = useRoomGlossary();
  const [role, setRole] = useState<"GM" | "PLAYER">("PLAYER");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [searchText, setSearchText] = useState<string>("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<GlossaryEntry | null>(null);
  const [aliasInput, setAliasInput] = useState<string>("");
  const [saving, setSaving] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (OBR.isReady) {
      OBR.player.getRole().then(setRole).catch(() => {});
    }
  }, []);

  const isGM = role === "GM";

  const showNotice = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(prev => (prev === msg ? null : prev)), 2400);
  };

  const handleClose = () => {
    playUiClick();
    if (onClose) onClose();
    else if (standalone) OBR.modal.close(GLOSSARY_MODAL_ID);
  };

  const filteredEntries = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return allEntries.filter(entry => {
      if (categoryFilter === "room_only" && entry.isBuiltin) return false;
      if (
        categoryFilter !== "all" &&
        categoryFilter !== "room_only" &&
        entry.category !== categoryFilter
      ) {
        return false;
      }
      if (!q) return true;
      const hay = `${entry.term} ${(entry.aliases || []).join(" ")} ${entry.summary || ""} ${entry.content}`.toLowerCase();
      return hay.includes(q);
    });
  }, [allEntries, categoryFilter, searchText]);

  const selectedEntry = useMemo(
    () => allEntries.find(e => e.id === selectedId) || null,
    [allEntries, selectedId]
  );

  const startEditEntry = (entry: GlossaryEntry) => {
    playUiClick();
    setSelectedId(entry.id);
    if (!isGM) {
      setDraft(null);
      return;
    }
    if (entry.isBuiltin) {
      setDraft({
        ...entry,
        id: `override_${entry.id}`,
        isBuiltin: false,
        isOverride: true
      });
    } else {
      setDraft({ ...entry });
    }
    setAliasInput((entry.aliases || []).join("、"));
  };

  const handleCreateNew = () => {
    playUiClick();
    const fresh = createBlankGlossaryEntry();
    setSelectedId(fresh.id);
    setDraft(fresh);
    setAliasInput("");
  };

  const handleSaveDraft = async () => {
    if (!isGM || !draft || !draft.term.trim()) return;
    playUiClick();
    setSaving(true);
    try {
      const aliases = aliasInput
        .split(/[,，、\n]/)
        .map(s => s.trim())
        .filter(Boolean);
      const nextEntry: GlossaryEntry = {
        ...draft,
        term: draft.term.trim(),
        aliases,
        summary: (draft.summary || "").trim(),
        content: (draft.content || "").trim(),
        isBuiltin: false
      };

      const existsIdx = customEntries.findIndex(
        c => c.id === nextEntry.id || c.term.toLowerCase() === nextEntry.term.toLowerCase()
      );
      const nextList = [...customEntries];
      if (existsIdx !== -1) nextList[existsIdx] = nextEntry;
      else nextList.push(nextEntry);

      await saveRoomGlossary(nextList);
      setSelectedId(nextEntry.id);
      setDraft(nextEntry);
      showNotice(`已同步詞條「${nextEntry.term}」`);
    } catch {
      showNotice("詞庫寫入失敗，請稍後重試");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCustom = async (target: GlossaryEntry) => {
    if (!isGM) return;
    playUiClick();
    const nextList = customEntries.filter(
      c => c.id !== target.id && c.term.toLowerCase() !== target.term.toLowerCase()
    );
    await saveRoomGlossary(nextList);
    setConfirmDeleteId(null);
    const builtinFallback = BUILTIN_GLOSSARY_ENTRIES.find(
      b => b.term.toLowerCase() === target.term.toLowerCase()
    );
    if (builtinFallback) {
      setSelectedId(builtinFallback.id);
      setDraft(null);
      showNotice(`已還原預設詞條「${target.term}」`);
    } else {
      setSelectedId(null);
      setDraft(null);
      showNotice(`已刪除詞條「${target.term}」`);
    }
  };

  const handleExportJson = () => {
    playUiClick();
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      entries: customEntries
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "campaign_glossary.json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showNotice(`已匯出 ${customEntries.length} 筆詞條`);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !isGM) return;
    const reader = new FileReader();
    reader.onload = async ev => {
      try {
        const parsed = JSON.parse(String(ev.target?.result || ""));
        const rawList = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.entries)
          ? parsed.entries
          : null;
        if (!rawList) {
          showNotice("JSON 格式無效");
          return;
        }
        const mergedMap = new Map<string, GlossaryEntry>();
        customEntries.forEach(c => mergedMap.set(c.term.toLowerCase(), c));
        let importedCount = 0;
        for (const row of rawList) {
          const clean = normalizeGlossaryEntry(row);
          if (clean) {
            mergedMap.set(clean.term.toLowerCase(), clean);
            importedCount++;
          }
        }
        await saveRoomGlossary(Array.from(mergedMap.values()));
        playUiClick();
        showNotice(`已合併匯入 ${importedCount} 筆詞條`);
      } catch {
        showNotice("匯入失敗，請確認檔案格式");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleRestoreLocalMirror = async () => {
    if (!isGM) return;
    playUiClick();
    const backup = loadLocalGlossaryMirror();
    if (backup.length === 0) {
      showNotice("目前尚無本機備份");
      return;
    }
    await saveRoomGlossary(backup);
    showNotice(`已還原 ${backup.length} 筆本機備份詞條`);
  };

  return (
    <div
      className={cn(
        "fixed inset-0 z-[580] flex flex-col bg-mirage-50 dark:bg-mirage-950 text-mirage-900 dark:text-mirage-50 font-sans select-none overflow-hidden",
        !standalone && "animate-in fade-in duration-150"
      )}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".json"
        className="hidden"
        onChange={handleImportJson}
      />

      {toast && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[620] px-4 py-1.5 rounded-full bg-slate-200 text-slate-900 text-xs font-black shadow-xl pointer-events-none">
          {toast}
        </div>
      )}

      {/* Top Header */}
      <div className="shrink-0 px-4 py-3 bg-white dark:bg-mirage-900 border-b border-mirage-200 dark:border-mirage-800 flex items-center justify-between gap-2 relative">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-sm sm:text-base font-black truncate">關鍵詞庫</h2>
          <span className="px-2 py-0.5 rounded-full bg-[#bb99ff]/15 text-[#7c3aed] dark:text-[#d8b4fe] text-[11px] font-mono font-black shrink-0">
            {allEntries.length}
          </span>
          {!isGM && (
            <span className="px-2 py-0.5 rounded-full bg-mirage-100 dark:bg-mirage-800 text-mirage-500 text-[10px] font-bold shrink-0">
              唯讀
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              playUiClick();
              setHelpOpen(p => !p);
            }}
            title="詞庫說明"
            className={cn(
              "w-8 h-8 rounded-full flex items-center justify-center transition-colors outline-none",
              helpOpen
                ? "bg-[#bb99ff] text-slate-950"
                : "bg-mirage-100 dark:bg-mirage-800 text-mirage-400 hover:text-[#bb99ff]"
            )}
          >
            <QuestionMarkCircledIcon className="size-4" />
          </button>
          <button
            type="button"
            onClick={handleClose}
            aria-label="關閉"
            className="w-8 h-8 rounded-full bg-mirage-100 dark:bg-mirage-800 hover:bg-rose-500 hover:text-white flex items-center justify-center transition-colors outline-none"
          >
            <Cross2Icon className="size-4" />
          </button>
        </div>

        {helpOpen && (
          <div className="absolute right-4 top-full mt-1.5 z-50 w-72 p-3 rounded-2xl bg-[#25293b] text-gray-200 border border-white/15 shadow-2xl text-[11px] leading-relaxed flex flex-col gap-1">
            <div className="font-black text-[#bb99ff]">房間共用詞庫</div>
            <div>自訂詞條採自動分片儲存並同步全房，不受單鍵容量上限影響。</div>
            <div>在任何說明輸入 [[詞彙]] 或自動偵測詞條名稱，即可懸停預覽並釘選跳轉。</div>
          </div>
        )}
      </div>

      {/* Split Workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-mirage-200 dark:divide-mirage-800 overflow-hidden">
        {/* Left List */}
        <div className="md:col-span-5 h-full min-h-0 flex flex-col p-3 bg-mirage-100/40 dark:bg-mirage-900/35 gap-2 overflow-hidden">
          <div className="flex items-center gap-1.5 shrink-0">
            <input
              type="text"
              value={searchText}
              onChange={e => setSearchText(e.target.value)}
              placeholder="搜尋詞彙或別名..."
              className="flex-1 min-w-0 h-8 rounded-full bg-white dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 px-3 text-xs font-bold outline-none focus:border-[#bb99ff]"
            />
            {isGM && (
              <button
                type="button"
                onClick={handleCreateNew}
                className="h-8 px-3 rounded-full bg-[#bb99ff] text-slate-950 text-xs font-black flex items-center gap-1 shrink-0 hover:opacity-90 outline-none"
              >
                <PlusIcon className="size-3.5" /> 新增
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1 shrink-0">
            {[
              { id: "all", label: "全部" },
              { id: "room_only", label: `自訂 ${customEntries.length}` },
              { id: "condition", label: "狀態" },
              { id: "combat", label: "戰鬥" },
              { id: "sense", label: "感官" },
              { id: "action", label: "動作" },
              { id: "spell_item", label: "法術物品" }
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  playUiClick();
                  setCategoryFilter(tab.id);
                }}
                className={cn(
                  "px-2 py-0.5 rounded-full text-[10.5px] font-bold border transition-colors outline-none",
                  categoryFilter === tab.id
                    ? "bg-[#bb99ff]/20 border-[#bb99ff] text-[#7c3aed] dark:text-[#d8b4fe]"
                    : "bg-white dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 text-mirage-500"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto editor-scrollbar [scrollbar-gutter:stable] flex flex-col gap-1.5 pr-0.5">
            {filteredEntries.length === 0 ? (
              <div className="py-10 text-center text-xs font-bold text-mirage-400">
                查無詞條
              </div>
            ) : (
              filteredEntries.map(entry => {
                const active = selectedId === entry.id;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => startEditEntry(entry)}
                    className={cn(
                      "w-full text-left p-2.5 rounded-2xl border transition-all outline-none flex flex-col gap-0.5",
                      active
                        ? "bg-[#bb99ff]/15 border-[#bb99ff]"
                        : "bg-white dark:bg-mirage-950 border-mirage-200/70 dark:border-mirage-800/70 hover:border-mirage-400"
                    )}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-black truncate">{entry.term}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded-full bg-mirage-100 dark:bg-mirage-800 text-mirage-500">
                          {GLOSSARY_CATEGORY_LABELS[entry.category]}
                        </span>
                        {!entry.isBuiltin && (
                          <span className="text-[9.5px] font-black px-1.5 py-0.2 rounded-full bg-sky-500/20 text-sky-500 dark:text-sky-300">
                            {entry.isOverride ? "覆寫" : "自訂"}
                          </span>
                        )}
                      </div>
                    </div>
                    {entry.summary && (
                      <span className="text-[11px] text-mirage-500 dark:text-mirage-400 truncate">
                        {entry.summary}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Compact Storage & Backup Footer */}
          <div className="shrink-0 pt-2 border-t border-mirage-200 dark:border-mirage-800 flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[10.5px] font-bold text-mirage-500 dark:text-mirage-400 px-1">
              <span>分片 {storageStats.chunkCount}</span>
              <span className="font-mono">{(storageStats.totalBytes / 1024).toFixed(1)} KB</span>
            </div>

            {isGM && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    playUiClick();
                    fileInputRef.current?.click();
                  }}
                  className="flex-1 h-7 rounded-full bg-white dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 hover:border-[#bb99ff] text-[11px] font-bold flex items-center justify-center gap-1 outline-none"
                >
                  <UploadIcon className="size-3 text-[#bb99ff]" /> 匯入
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  disabled={customEntries.length === 0}
                  className="flex-1 h-7 rounded-full bg-white dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 hover:border-sky-400 text-[11px] font-bold flex items-center justify-center gap-1 disabled:opacity-35 outline-none"
                >
                  <DownloadIcon className="size-3 text-sky-400" /> 匯出
                </button>
                <button
                  type="button"
                  onClick={handleRestoreLocalMirror}
                  title="從瀏覽器本機鏡像還原"
                  className="h-7 px-2.5 rounded-full bg-white dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 hover:border-amber-400 text-[10.5px] font-bold text-amber-500 dark:text-amber-300 outline-none shrink-0"
                >
                  還原
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Detail / Editor */}
        <div className="md:col-span-7 h-full min-h-0 flex flex-col p-4 overflow-y-auto editor-scrollbar [scrollbar-gutter:stable]">
          {isGM && draft ? (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-[#7c3aed] dark:text-[#d8b4fe]">
                  {draft.isOverride
                    ? "覆寫內建詞條"
                    : customEntries.some(c => c.id === draft.id)
                    ? "編輯詞條"
                    : "新增詞條"}
                </span>

                {selectedEntry && !selectedEntry.isBuiltin && (
                  <button
                    type="button"
                    onClick={() => {
                      playUiClick();
                      if (confirmDeleteId === selectedEntry.id) {
                        handleDeleteCustom(selectedEntry);
                      } else {
                        setConfirmDeleteId(selectedEntry.id);
                        window.setTimeout(() => setConfirmDeleteId(null), 2600);
                      }
                    }}
                    className={cn(
                      "px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 outline-none",
                      confirmDeleteId === selectedEntry.id
                        ? "bg-rose-600 text-white"
                        : "bg-rose-500/15 text-rose-500 dark:text-rose-300"
                    )}
                  >
                    <TrashIcon className="size-3" />
                    <span>
                      {confirmDeleteId === selectedEntry.id
                        ? "再按確認"
                        : selectedEntry.isOverride
                        ? "還原預設"
                        : "刪除"}
                    </span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-12 gap-2">
                <div className="col-span-7 flex items-center bg-white dark:bg-mirage-900 rounded-full border border-mirage-200 dark:border-mirage-800 h-9 px-3 gap-2">
                  <span className="text-[10px] font-black text-mirage-400 shrink-0">詞彙</span>
                  <input
                    type="text"
                    value={draft.term}
                    onChange={e => setDraft({ ...draft, term: e.target.value })}
                    placeholder="詞彙名稱"
                    className="flex-1 min-w-0 bg-transparent text-xs font-black outline-none"
                  />
                </div>

                <div className="col-span-5">
                  <Select
                    value={draft.category}
                    onValueChange={(v: GlossaryCategory) => {
                      playUiClick();
                      setDraft({ ...draft, category: v });
                    }}
                  >
                    <SelectTrigger className="h-9 rounded-full bg-white dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-xs font-bold px-3">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper" className="z-[9999] rounded-2xl">
                      {(Object.keys(GLOSSARY_CATEGORY_LABELS) as GlossaryCategory[]).map(cat => (
                        <SelectItem key={cat} value={cat} className="text-xs rounded-xl">
                          {GLOSSARY_CATEGORY_LABELS[cat]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex items-center bg-white dark:bg-mirage-900 rounded-full border border-mirage-200 dark:border-mirage-800 h-8 px-3 gap-2">
                <span className="text-[10px] font-black text-mirage-400 shrink-0">別名</span>
                <input
                  type="text"
                  value={aliasInput}
                  onChange={e => setAliasInput(e.target.value)}
                  placeholder="以頓號分隔同義詞"
                  className="flex-1 min-w-0 bg-transparent text-xs font-bold outline-none"
                />
              </div>

              <div className="flex items-center bg-white dark:bg-mirage-900 rounded-full border border-mirage-200 dark:border-mirage-800 h-8 px-3 gap-2">
                <span className="text-[10px] font-black text-amber-500 shrink-0">摘要</span>
                <input
                  type="text"
                  value={draft.summary || ""}
                  onChange={e => setDraft({ ...draft, summary: e.target.value })}
                  placeholder="一句重點摘要"
                  className="flex-1 min-w-0 bg-transparent text-xs font-bold outline-none"
                />
              </div>

              <textarea
                value={draft.content}
                onChange={e => setDraft({ ...draft, content: e.target.value })}
                placeholder="完整規則說明，可用 [[詞彙]] 串連其他關鍵詞..."
                className="min-h-[160px] w-full rounded-2xl bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 p-3 text-xs leading-relaxed outline-none resize-y editor-scrollbar [scrollbar-gutter:stable] select-text"
              />

              <div className="flex justify-end gap-2 pt-2 border-t border-mirage-200 dark:border-mirage-800">
                <Button
                  style={{ backgroundColor: "#bb99ff", color: "#0f172a" }}
                  disabled={saving || !draft.term.trim()}
                  onClick={handleSaveDraft}
                  className="rounded-full font-black text-xs h-8 px-6 border-none"
                >
                  <CheckIcon className="size-3.5 mr-1" />
                  {saving ? "同步中..." : "儲存同步"}
                </Button>
              </div>
            </div>
          ) : selectedEntry ? (
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2 flex-wrap border-b border-mirage-200 dark:border-mirage-800 pb-2.5">
                <h3 className="text-lg font-black">{selectedEntry.term}</h3>
                <span className="px-2 py-0.5 rounded-full bg-[#bb99ff]/20 text-[#7c3aed] dark:text-[#d8b4fe] text-[11px] font-black">
                  {GLOSSARY_CATEGORY_LABELS[selectedEntry.category]}
                </span>
                {selectedEntry.aliases && selectedEntry.aliases.length > 0 && (
                  <span className="text-xs font-bold text-mirage-400">
                    {selectedEntry.aliases.join("、")}
                  </span>
                )}
              </div>

              {selectedEntry.summary && (
                <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-400/30 text-xs font-bold text-amber-700 dark:text-amber-300">
                  {selectedEntry.summary}
                </div>
              )}

              <RichTextRenderer content={selectedEntry.content} glossaryOverride={allEntries} />
            </div>
          ) : (
            <div className="h-full flex items-center justify-center text-xs font-bold text-mirage-400">
              點選左側詞條以檢視{isGM ? "或編輯" : ""}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}