// File: src/characterSheet/JournalModal.tsx
import { useState, useEffect, useRef } from "react";
import OBR from "@owlbear-rodeo/sdk";
import {
  Cross2Icon,
  PlusIcon,
  TrashIcon,
  CheckIcon,
  UploadIcon,
  DownloadIcon,
  EyeOpenIcon,
  Pencil1Icon
} from "@radix-ui/react-icons";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { parseItems } from "@/metadataHelpers/itemMetadataHelpers";
import { getMergedArray } from "@/metadataHelpers/metadataHelpers";
import Token from "@/metadataHelpers/TokenType";
import { getPluginId } from "@/getPluginId";
import {
  playClickSound,
  saveCompactMetadataArray,
  JOURNAL_TAGS,
  JOURNAL_PAPER_THEMES,
  getJournalPaperTheme,
  stripNoteFormatting,
  NoteContentRenderer,
  JournalBookIcon,
  PinTackIcon,
  SearchMagnifyIcon,
  ChecklistIcon
} from "./SheetComponents";

export interface JournalEntry {
  id: string;
  title: string;
  content: string;
  color: string;
  tag?: string;
  pinned?: boolean;
  createdAt?: number;
}

function createBlankNote(): JournalEntry {
  return {
    id: "",
    title: "",
    content: "",
    color: "panel",
    tag: "none",
    pinned: false,
    createdAt: Date.now()
  };
}

export default function JournalModal({
  tokenId,
  initialCardId
}: {
  tokenId: string;
  initialCardId?: string | null;
}) {
  const [token, setToken] = useState<Token | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [tagFilter, setTagFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [initialized, setInitialized] = useState(false);

  const [draft, setDraft] = useState<JournalEntry>(() => createBlankNote());
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() =>
    JSON.stringify(createBlankNote())
  );
  const [pendingSwitchId, setPendingSwitchId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg(prev => (prev === msg ? null : prev));
    }, 2200);
  };

  const loadNoteIntoEditor = (card: JournalEntry) => {
    const normalized: JournalEntry = {
      ...createBlankNote(),
      ...card
    };
    setDraft(normalized);
    setSavedSnapshot(JSON.stringify(normalized));
    setPendingSwitchId(null);
  };

  useEffect(() => {
    let isMounted = true;
    const load = async () => {
      const items = await OBR.scene.items.getItems([tokenId]);
      if (items.length > 0 && isMounted) {
        const parsed = parseItems(items)[0];
        setToken(parsed);

        if (!initialized) {
          const cards = getMergedArray<JournalEntry>(
            parsed.item,
            getPluginId("journalCards"),
            "journalCards"
          );
          const target = initialCardId
            ? cards.find(c => c.id === initialCardId)
            : cards.find(c => c.pinned) || cards[0];
          if (target) {
            loadNoteIntoEditor(target);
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
  }, [tokenId, initialCardId, initialized]);

  if (!token) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-mirage-950 text-white text-xs font-bold">
        載入冒險日誌中...
      </div>
    );
  }

  const allCards = getMergedArray<JournalEntry>(
    token.item,
    getPluginId("journalCards"),
    "journalCards"
  );

  const q = searchQuery.trim().toLowerCase();
  const filteredCards = [...allCards]
    .filter(c => {
      if (tagFilter !== "all" && (c.tag || "none") !== tagFilter) return false;
      if (!q) return true;
      const tagLabel = JOURNAL_TAGS.find(t => t.id === c.tag)?.label || "";
      return `${c.title} ${c.content} ${tagLabel}`.toLowerCase().includes(q);
    })
    .sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      const tA = a.createdAt || 0;
      const tB = b.createdAt || 0;
      return sortOrder === "newest" ? tB - tA : tA - tB;
    });

  const isDirty = JSON.stringify(draft) !== savedSnapshot;
  const activePaper = getJournalPaperTheme(draft.color);

  // Wrap selected text or insert line syntax at cursor
  const applyTextFormat = (mode: "heading" | "bold" | "italic" | "highlight" | "quote" | "divider" | "checklist") => {
    playClickSound();
    setIsPreviewing(false);
    const el = textareaRef.current;
    const text = draft.content || "";
    const start = el ? el.selectionStart : text.length;
    const end = el ? el.selectionEnd : text.length;
    const selected = text.slice(start, end);

    let insertion = "";
    let cursorOffset = 0;

    if (mode === "bold") {
      const inner = selected || "粗體文字";
      insertion = `**${inner}**`;
      cursorOffset = start + insertion.length;
    } else if (mode === "italic") {
      const inner = selected || "斜體文字";
      insertion = `*${inner}*`;
      cursorOffset = start + insertion.length;
    } else if (mode === "highlight") {
      const inner = selected || "重點標記";
      insertion = `==${inner}==`;
      cursorOffset = start + insertion.length;
    } else if (mode === "heading") {
      const prefix = start > 0 && text[start - 1] !== "\n" ? "\n" : "";
      insertion = `${prefix}# ${selected || "段落標題"}`;
      cursorOffset = start + insertion.length;
    } else if (mode === "quote") {
      const prefix = start > 0 && text[start - 1] !== "\n" ? "\n" : "";
      insertion = `${prefix}> ${selected || "引言內容"}`;
      cursorOffset = start + insertion.length;
    } else if (mode === "divider") {
      const prefix = start > 0 && text[start - 1] !== "\n" ? "\n" : "";
      insertion = `${prefix}---\n`;
      cursorOffset = start + insertion.length;
    } else if (mode === "checklist") {
      const prefix = start > 0 && text[start - 1] !== "\n" ? "\n" : "";
      insertion = `${prefix}- [ ] ${selected}`;
      cursorOffset = start + insertion.length;
    }

    const nextText = text.slice(0, start) + insertion + text.slice(end);
    setDraft(prev => ({ ...prev, content: nextText }));
    window.setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(cursorOffset, cursorOffset);
      }
    }, 10);
  };

  const handleTogglePreviewChecklist = (lineIdx: number) => {
    playClickSound();
    const lines = (draft.content || "").replace(/\r\n?/g, "\n").split("\n");
    const target = lines[lineIdx];
    if (target === undefined) return;
    if (/^\s*(?:-\s*)?\[\s*\]/.test(target)) {
      lines[lineIdx] = target.replace(/\[\s*\]/, "[x]");
    } else if (/^\s*(?:-\s*)?\[\s*[xX]\s*\]/.test(target)) {
      lines[lineIdx] = target.replace(/\[\s*[xX]\s*\]/, "[ ]");
    }
    setDraft(prev => ({ ...prev, content: lines.join("\n") }));
  };

  const commitCards = async (nextCards: JournalEntry[]) => {
    const key = getPluginId("journalCards");
    await OBR.scene.items.updateItems([tokenId], items => {
      if (items.length === 0) return;
      saveCompactMetadataArray(items[0].metadata, key, nextCards);
    });
  };

  const handleSave = async () => {
    if (!draft.title.trim()) return;
    playClickSound();
    const finalId = draft.id || Date.now().toString() + Math.random().toString(36).slice(2, 6);
    const finalCard: JournalEntry = {
      ...draft,
      id: finalId,
      title: draft.title.trim(),
      createdAt: draft.createdAt || Date.now()
    };

    // Guard against OBR's 16KB per-metadata-key limit on extremely long notes
    const byteSize = new Blob([JSON.stringify(finalCard)]).size;
    if (byteSize > 14800) {
      triggerToast("單篇筆記已接近 16KB 上限，請拆分為兩篇儲存");
      return;
    }

    const exists = allCards.some(c => c.id === finalId);
    const nextCards = exists
      ? allCards.map(c => (c.id === finalId ? finalCard : c))
      : [finalCard, ...allCards];

    await commitCards(nextCards);
    setDraft(finalCard);
    setSavedSnapshot(JSON.stringify(finalCard));
    triggerToast(`已儲存「${finalCard.title}」`);
  };

  const handleTogglePin = async (card: JournalEntry) => {
    playClickSound();
    const updated: JournalEntry = { ...card, pinned: !card.pinned };
    const nextCards = allCards.map(c => (c.id === card.id ? updated : c));
    await commitCards(nextCards);
    if (draft.id === card.id) {
      setDraft(prev => ({ ...prev, pinned: updated.pinned }));
      setSavedSnapshot(prev => {
        try {
          return JSON.stringify({ ...JSON.parse(prev), pinned: updated.pinned });
        } catch {
          return prev;
        }
      });
    }
  };

  const handleDelete = async (id: string) => {
    playClickSound();
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      window.setTimeout(() => setConfirmDeleteId(prev => (prev === id ? null : prev)), 2800);
      return;
    }
    setConfirmDeleteId(null);
    const nextCards = allCards.filter(c => c.id !== id);
    await commitCards(nextCards);
    if (draft.id === id) {
      const blank = createBlankNote();
      setDraft(blank);
      setSavedSnapshot(JSON.stringify(blank));
    }
    triggerToast("已刪除筆記");
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async ev => {
      try {
        const json = JSON.parse(ev.target?.result as string);
        if (!Array.isArray(json)) return;
        const imported: JournalEntry[] = json.map((raw: any) => ({
          ...createBlankNote(),
          ...raw,
          id: Date.now().toString() + Math.random().toString(36).slice(2, 7),
          createdAt: raw.createdAt || Date.now()
        }));
        await commitCards([...imported, ...allCards]);
        playClickSound();
        triggerToast(`已匯入 ${imported.length} 則筆記`);
      } catch {
        triggerToast("匯入失敗，請確認 JSON 格式");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleExport = () => {
    playClickSound();
    const blob = new Blob([JSON.stringify(allCards, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const baseName = (token.item as any).text?.plainText || token.item.name || "Character";
    a.download = `${baseName}_Journal.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 w-screen h-screen flex flex-col bg-mirage-50 dark:bg-mirage-950 text-mirage-900 dark:text-mirage-50 font-sans select-none overflow-hidden">
      {toastMsg && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[500] px-4 py-1.5 rounded-full bg-slate-200 text-slate-900 text-xs font-black shadow-xl animate-in fade-in slide-in-from-top-2">
          {toastMsg}
        </div>
      )}

      {/* Top header */}
      <div className="shrink-0 px-5 py-3 bg-white dark:bg-mirage-900 border-b border-mirage-200 dark:border-mirage-800 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-full bg-cyan-500/20 text-cyan-400 flex items-center justify-center">
            <JournalBookIcon className="size-3.5" />
          </div>
          <h2 className="text-sm font-black">冒險日誌</h2>
          <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-mirage-100 dark:bg-mirage-800 text-mirage-500">
            {allCards.length}
          </span>
          {isDirty && (
            <span className="text-[11px] font-black text-amber-400 bg-amber-500/15 border border-amber-400/35 px-2.5 py-0.5 rounded-full">
              未儲存
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => OBR.modal.close("com.yourname.character-sheet-extension/journal-modal")}
          className="w-8 h-8 rounded-full bg-mirage-100 dark:bg-mirage-800 hover:bg-rose-500 hover:text-white flex items-center justify-center transition-colors outline-none"
        >
          <Cross2Icon className="size-4" />
        </button>
      </div>

      {/* 2-column body */}
      <div className="flex-1 min-h-0 grid grid-cols-12 divide-x divide-mirage-200 dark:divide-mirage-800 overflow-hidden">
        {/* Left column: Search, category tags, note list, import/export */}
        <div className="col-span-4 h-full min-h-0 flex flex-col p-3 bg-mirage-100/40 dark:bg-mirage-900/30 gap-2.5 overflow-hidden">
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="flex-1 flex items-center bg-white dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 h-8 px-3 gap-1.5">
              <SearchMagnifyIcon className="size-3.5 text-mirage-400 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="搜尋標題或內容..."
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
                const blank = createBlankNote();
                setDraft(blank);
                setSavedSnapshot(JSON.stringify(blank));
                setIsPreviewing(false);
              }}
              className="h-8 px-3 rounded-full bg-[#bb99ff] text-slate-950 text-xs font-black shrink-0 hover:opacity-90 outline-none flex items-center gap-1"
            >
              <PlusIcon className="size-3.5" /> 新增
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setTagFilter("all");
              }}
              className={cn(
                "px-2.5 py-0.5 rounded-full text-[11px] font-black border shrink-0 outline-none",
                tagFilter === "all"
                  ? "bg-[#bb99ff] text-slate-950 border-[#bb99ff]"
                  : "bg-white dark:bg-mirage-950 text-mirage-500 border-mirage-200 dark:border-mirage-800"
              )}
            >
              全
            </button>
            {JOURNAL_TAGS.map(t => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  playClickSound();
                  setTagFilter(prev => (prev === t.id ? "all" : t.id));
                }}
                className={cn(
                  "px-2.5 py-0.5 rounded-full text-[11px] font-bold border shrink-0 outline-none",
                  tagFilter === t.id
                    ? "bg-[#bb99ff] text-slate-950 border-[#bb99ff]"
                    : "bg-white dark:bg-mirage-950 text-mirage-500 border-mirage-200 dark:border-mirage-800"
                )}
              >
                {t.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setSortOrder(prev => (prev === "newest" ? "oldest" : "newest"));
              }}
              className="ml-auto px-2 py-0.5 rounded-full text-[10px] font-bold bg-white dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 text-mirage-400 shrink-0 outline-none"
            >
              {sortOrder === "newest" ? "新至舊" : "舊至新"}
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto editor-scrollbar flex flex-col gap-1.5 pr-0.5">
            {filteredCards.length === 0 ? (
              <div className="py-10 text-center text-xs font-bold text-mirage-400">
                尚無符合的筆記
              </div>
            ) : (
              filteredCards.map(card => {
                const isCurrent = draft.id === card.id;
                const cardPaper = getJournalPaperTheme(card.color);
                const tagInfo = JOURNAL_TAGS.find(t => t.id === card.tag);
                const isConfirming = confirmDeleteId === card.id;
                const cleanPreview = stripNoteFormatting(card.content || "");
                return (
                  <div
                    key={card.id}
                    onClick={() => {
                      if (isDirty && draft.id !== card.id && pendingSwitchId !== card.id) {
                        playClickSound();
                        setPendingSwitchId(card.id);
                        triggerToast("目前筆記尚未儲存，再點一次切換");
                        return;
                      }
                      playClickSound();
                      loadNoteIntoEditor(card);
                    }}
                    className={cn(
                      "p-2.5 rounded-2xl border cursor-pointer transition-all flex flex-col gap-1",
                      isCurrent
                        ? "bg-[#bb99ff]/15 border-[#bb99ff]"
                        : "bg-white dark:bg-mirage-950 border-mirage-200/70 dark:border-mirage-800/70 hover:border-mirage-400"
                    )}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <span
                          style={{ backgroundColor: cardPaper.bg, borderColor: cardPaper.accent }}
                          className="w-3 h-3 rounded-full border-2 shrink-0"
                        />
                        <span className="text-xs font-black truncate">{card.title || "無標題"}</span>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            handleTogglePin(card);
                          }}
                          aria-label={card.pinned ? "取消釘選" : "釘選"}
                          className={cn(
                            "p-1 rounded-full outline-none transition-colors",
                            card.pinned ? "text-amber-400" : "text-mirage-400 hover:text-amber-400"
                          )}
                        >
                          <PinTackIcon className={cn("size-3", card.pinned && "fill-current")} />
                        </button>
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            handleDelete(card.id);
                          }}
                          aria-label="刪除筆記"
                          className={cn(
                            "p-1 rounded-full outline-none transition-colors",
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

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-mirage-500 dark:text-mirage-400 truncate flex-1">
                        {cleanPreview || "無內容"}
                      </span>
                      {tagInfo && (
                        <span className={cn("text-[10px] font-bold px-2 py-0.2 rounded-full shrink-0", tagInfo.bg, tagInfo.color)}>
                          {tagInfo.label}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="shrink-0 pt-2 border-t border-mirage-200 dark:border-mirage-800 flex items-center gap-1.5">
            <label className="flex-1 h-7 rounded-full bg-white dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 hover:border-[#bb99ff] flex items-center justify-center gap-1 text-[11px] font-bold cursor-pointer transition-colors">
              <UploadIcon className="size-3 text-[#bb99ff]" />
              <span>匯入</span>
              <input type="file" accept=".json" className="hidden" onChange={handleImport} />
            </label>
            <button
              type="button"
              onClick={handleExport}
              className="flex-1 h-7 rounded-full bg-white dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 hover:border-sky-400 flex items-center justify-center gap-1 text-[11px] font-bold transition-colors outline-none"
            >
              <DownloadIcon className="size-3 text-sky-400" />
              <span>匯出</span>
            </button>
          </div>
        </div>

        {/* Right column: Paper theme selector, 7-icon toolbar, and styled canvas */}
        <div className="col-span-8 h-full min-h-0 flex flex-col p-4 gap-2.5 overflow-hidden">
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <div className="flex-1 min-w-[180px] flex items-center bg-white dark:bg-mirage-900 rounded-full border border-mirage-200 dark:border-mirage-800 h-9 px-4">
              <input
                type="text"
                value={draft.title}
                onChange={e => setDraft({ ...draft, title: e.target.value })}
                placeholder="輸入筆記標題..."
                className="flex-1 min-w-0 bg-transparent text-sm font-black outline-none"
              />
            </div>

            <Select value={draft.tag || "none"} onValueChange={v => setDraft({ ...draft, tag: v })}>
              <SelectTrigger className="w-24 h-9 rounded-full bg-white dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-xs font-bold px-3">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper" className="z-[9999] rounded-2xl">
                <SelectItem value="none" className="text-xs rounded-xl">無標籤</SelectItem>
                {JOURNAL_TAGS.map(t => (
                  <SelectItem key={t.id} value={t.id} className={cn("text-xs font-bold rounded-xl", t.color)}>
                    {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Single Curated Paper Theme Swatch Picker */}
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="選擇紙張風格"
                  className="h-9 px-3 rounded-full bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 hover:border-[#bb99ff] flex items-center gap-2 text-xs font-bold outline-none transition-colors shrink-0"
                >
                  <span
                    style={{ backgroundColor: activePaper.bg, borderColor: activePaper.accent }}
                    className="w-4 h-4 rounded-full border-2 shrink-0"
                  />
                  <span>{activePaper.label}</span>
                </button>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                sideOffset={6}
                className="z-[9999] w-72 p-3 rounded-3xl bg-white dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 shadow-2xl"
              >
                <div className="grid grid-cols-3 gap-1.5">
                  {JOURNAL_PAPER_THEMES.map(pt => {
                    const selected = activePaper.id === pt.id;
                    return (
                      <button
                        key={pt.id}
                        type="button"
                        onClick={() => {
                          playClickSound();
                          setDraft({ ...draft, color: pt.id });
                        }}
                        style={{
                          backgroundColor: pt.bg,
                          color: pt.text,
                          borderColor: selected ? "#bb99ff" : pt.border
                        }}
                        className={cn(
                          "py-2 px-2 rounded-2xl border-2 text-[11px] font-black transition-all outline-none flex flex-col items-center gap-1",
                          selected && "ring-2 ring-[#bb99ff]/50 scale-[1.02]"
                        )}
                      >
                        <span
                          style={{ backgroundColor: pt.accent }}
                          className="w-3 h-1 rounded-full"
                        />
                        <span className="truncate">{pt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </PopoverContent>
            </Popover>

            <button
              type="button"
              onClick={() => {
                playClickSound();
                setDraft({ ...draft, pinned: !draft.pinned });
              }}
              aria-label="釘選筆記"
              className={cn(
                "h-9 w-9 rounded-full border flex items-center justify-center transition-all outline-none shrink-0",
                draft.pinned
                  ? "bg-amber-500/20 border-amber-400 text-amber-400"
                  : "bg-white dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-mirage-400"
              )}
            >
              <PinTackIcon className={cn("size-3.5", draft.pinned && "fill-current")} />
            </button>
          </div>

          {/* 7-Icon Simple Formatting Toolbar + Preview Toggle */}
          <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-full bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 shrink-0">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => applyTextFormat("heading")}
                aria-label="標題"
                className="w-7 h-7 rounded-full hover:bg-[#bb99ff]/20 hover:text-[#bb99ff] text-xs font-black flex items-center justify-center transition-colors outline-none"
              >
                H
              </button>
              <button
                type="button"
                onClick={() => applyTextFormat("bold")}
                aria-label="粗體"
                className="w-7 h-7 rounded-full hover:bg-[#bb99ff]/20 hover:text-[#bb99ff] text-xs font-black flex items-center justify-center transition-colors outline-none"
              >
                B
              </button>
              <button
                type="button"
                onClick={() => applyTextFormat("italic")}
                aria-label="斜體"
                className="w-7 h-7 rounded-full hover:bg-[#bb99ff]/20 hover:text-[#bb99ff] text-xs italic font-serif font-bold flex items-center justify-center transition-colors outline-none"
              >
                I
              </button>
              <button
                type="button"
                onClick={() => applyTextFormat("highlight")}
                aria-label="重點標記"
                className="w-7 h-7 rounded-full hover:bg-amber-500/20 hover:text-amber-400 flex items-center justify-center transition-colors outline-none"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m9 11-6 6v3h9l3-3" />
                  <path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => applyTextFormat("quote")}
                aria-label="引言"
                className="w-7 h-7 rounded-full hover:bg-[#bb99ff]/20 hover:text-[#bb99ff] flex items-center justify-center transition-colors outline-none"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V20c0 1 0 1 1 1z" />
                  <path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => applyTextFormat("divider")}
                aria-label="分隔線"
                className="w-7 h-7 rounded-full hover:bg-[#bb99ff]/20 hover:text-[#bb99ff] flex items-center justify-center transition-colors outline-none"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                  <line x1="4" y1="12" x2="20" y2="12" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => applyTextFormat("checklist")}
                aria-label="待辦清單"
                className="w-7 h-7 rounded-full hover:bg-emerald-500/20 hover:text-emerald-400 flex items-center justify-center transition-colors outline-none"
              >
                <ChecklistIcon className="size-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                playClickSound();
                setIsPreviewing(p => !p);
              }}
              aria-label={isPreviewing ? "返回編輯" : "預覽紙張效果"}
              className={cn(
                "h-7 px-3 rounded-full text-[11px] font-black flex items-center gap-1 transition-all outline-none",
                isPreviewing
                  ? "bg-[#bb99ff] text-slate-950"
                  : "bg-mirage-100 dark:bg-mirage-800 text-mirage-500 hover:text-white"
              )}
            >
              {isPreviewing ? <Pencil1Icon className="size-3" /> : <EyeOpenIcon className="size-3" />}
              <span>{isPreviewing ? "編輯" : "預覽"}</span>
            </button>
          </div>

          {/* Paper Canvas: Live Styled Textarea or Rendered Paper Preview */}
          {isPreviewing ? (
            <div
              style={{
                backgroundColor: activePaper.bg,
                color: activePaper.text,
                borderColor: activePaper.border
              }}
              className="flex-1 min-h-0 w-full rounded-3xl border-2 p-5 overflow-y-auto editor-scrollbar shadow-inner"
            >
              <div
                style={{ borderColor: activePaper.border }}
                className="text-[21px] font-black pb-2 mb-3 border-b break-words"
              >
                {draft.title || "無標題"}
              </div>
              <NoteContentRenderer
                content={draft.content}
                theme={activePaper}
                onToggleChecklist={handleTogglePreviewChecklist}
              />
            </div>
          ) : (
            <textarea
              ref={textareaRef}
              value={draft.content}
              onChange={e => setDraft({ ...draft, content: e.target.value })}
              style={{
                backgroundColor: activePaper.bg,
                color: activePaper.text,
                borderColor: activePaper.border
              }}
              placeholder="寫下冒險紀錄、線索、任務待辦..."
              className="flex-1 min-h-0 w-full rounded-3xl border-2 p-4 text-[17px] outline-none resize-none editor-scrollbar leading-relaxed shadow-inner placeholder:opacity-50"
            />
          )}

          <div className="shrink-0 flex items-center justify-between pt-2 border-t border-mirage-200 dark:border-mirage-800">
            <span className="text-[11px] font-bold text-mirage-400">{draft.content.length} 字</span>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                className="rounded-full text-xs font-bold h-8 px-4 text-mirage-500"
                onClick={() =>
                  OBR.modal.close("com.yourname.character-sheet-extension/journal-modal")
                }
              >
                關閉
              </Button>
              <Button
                style={{ backgroundColor: "#bb99ff", color: "#0f172a" }}
                className="rounded-full text-xs font-black h-8 px-6 border-none"
                disabled={!draft.title.trim()}
                onClick={handleSave}
              >
                <CheckIcon className="mr-1 size-3.5" /> 儲存筆記
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}