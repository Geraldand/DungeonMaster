// File: src/characterSheet/RichTextSystem.tsx
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDownIcon, Cross2Icon, QuestionMarkCircledIcon } from "@radix-ui/react-icons";
import { cn } from "@/lib/utils";
import {
  GLOSSARY_CATEGORY_LABELS,
  GlossaryEntry,
  useRoomGlossary
} from "./glossarySystem";

const AUTO_GLOSSARY_STORAGE_KEY = "obr_sheet_auto_glossary_v1";
const AUTO_GLOSSARY_EVENT = "obr-sheet-auto-glossary-change";

function playUiClick() {
  try {
    const audio = new Audio("/click.mp3");
    audio.volume = 0.15;
    audio.play().catch(() => {});
  } catch {
    // Ignore audio playback restrictions
  }
}

export function getAutoGlossaryEnabled(): boolean {
  try {
    return localStorage.getItem(AUTO_GLOSSARY_STORAGE_KEY) !== "0";
  } catch {
    return true;
  }
}

export function setAutoGlossaryEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(AUTO_GLOSSARY_STORAGE_KEY, enabled ? "1" : "0");
    window.dispatchEvent(new Event(AUTO_GLOSSARY_EVENT));
  } catch {
    // Ignore storage restrictions
  }
}

export function useAutoGlossaryEnabled(): [boolean, (next: boolean) => void] {
  const [enabled, setEnabled] = useState<boolean>(getAutoGlossaryEnabled);

  useEffect(() => {
    const sync = () => setEnabled(getAutoGlossaryEnabled());
    window.addEventListener(AUTO_GLOSSARY_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(AUTO_GLOSSARY_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const update = useCallback((next: boolean) => {
    setAutoGlossaryEnabled(next);
    setEnabled(next);
  }, []);

  return [enabled, update];
}

interface GlossaryLookup {
  byKey: Map<string, GlossaryEntry>;
  regex: RegExp | null;
}

interface ParsedBlock {
  kind:
    | "heading"
    | "divider"
    | "quote"
    | "callout"
    | "drawer"
    | "table"
    | "tag_bar"
    | "ability_item"
    | "checklist"
    | "bullet"
    | "paragraph";
  title?: string;
  lines?: string[];
  headers?: string[];
  rows?: string[][];
  text?: string;
  tags?: string[];
  checked?: boolean;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildGlossaryLookup(
  entries: GlossaryEntry[],
  excludeTerms?: Set<string>
): GlossaryLookup {
  const byKey = new Map<string, GlossaryEntry>();
  const allKeys: string[] = [];

  for (const entry of entries) {
    const names = [entry.term, ...(entry.aliases || [])]
      .map(s => s.trim())
      .filter(s => s.length >= 2);
    for (const name of names) {
      const lower = name.toLowerCase();
      if (excludeTerms && excludeTerms.has(lower)) continue;
      if (!byKey.has(lower)) {
        byKey.set(lower, entry);
        allKeys.push(name);
      }
    }
  }

  allKeys.sort((a, b) => b.length - a.length);
  const regex =
    allKeys.length > 0 ? new RegExp(`(${allKeys.map(escapeRegExp).join("|")})`, "gi") : null;

  return { byKey, regex };
}

function parsePipeRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|")) s = s.slice(0, -1);
  return s.split("|").map(c => c.trim());
}

function isMarkdownDividerRow(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|") && !trimmed.includes("-")) return false;
  const cells = parsePipeRow(trimmed);
  return cells.length >= 2 && cells.every(c => /^:?-{2,}:?$/.test(c));
}

// Explicit-only block parser so normal prose never gets unexpectedly hijacked
function parseRichBlocks(raw: string): ParsedBlock[] {
  const normalized = (raw || "").replace(/\r\n?/g, "\n");
  const lines = normalized.split("\n");
  const blocks: ParsedBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    if (/^(-{3,}|={3,}|—{2,})$/.test(trimmed)) {
      blocks.push({ kind: "divider" });
      i++;
      continue;
    }

    const drawerOpen = trimmed.match(/^\+{3}\s*(.+)$/);
    if (drawerOpen) {
      const title = drawerOpen[1].trim();
      const inner: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim() !== "+++") {
        inner.push(lines[i]);
        i++;
      }
      if (i < lines.length && lines[i].trim() === "+++") i++;
      blocks.push({ kind: "drawer", title, lines: inner });
      continue;
    }

    const calloutOpen = trimmed.match(/^:{3}\s*(.*)$/);
    if (calloutOpen) {
      const title = calloutOpen[1].trim() || "重點說明";
      const inner: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim() !== ":::") {
        inner.push(lines[i]);
        i++;
      }
      if (i < lines.length && lines[i].trim() === ":::") i++;
      blocks.push({ kind: "callout", title, lines: inner });
      continue;
    }

    const headingMatch = trimmed.match(/^#{1,3}\s+(.+)$/);
    if (headingMatch) {
      blocks.push({ kind: "heading", title: headingMatch[1].trim() });
      i++;
      continue;
    }

    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push({ kind: "quote", lines: quoteLines });
      continue;
    }

    if (trimmed.includes("|") && i + 1 < lines.length && isMarkdownDividerRow(lines[i + 1])) {
      const headers = parsePipeRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes("|")) {
        const rowCells = parsePipeRow(lines[i]);
        if (rowCells.some(Boolean)) rows.push(rowCells);
        i++;
      }
      blocks.push({ kind: "table", headers, rows });
      continue;
    }

    // Explicit tag pills inserted via toolbar button (@@tag)
    if (trimmed.startsWith("@@") && trimmed.length > 2) {
      const tags: string[] = [trimmed.slice(2).trim()];
      i++;
      while (i < lines.length && lines[i].trim().startsWith("@@") && lines[i].trim().length > 2) {
        tags.push(lines[i].trim().slice(2).trim());
        i++;
      }
      blocks.push({ kind: "tag_bar", tags: tags.filter(Boolean) });
      continue;
    }

    // Explicit ability box inserted via toolbar button (【title】)
    const bracketAbility = trimmed.match(/^【([^】]{1,30})】\s*(.*)$/);
    if (bracketAbility) {
      const rawTitle = bracketAbility[1].trim();
      const firstBody = bracketAbility[2].trim();
      const bodyLines = firstBody ? [firstBody] : [];
      i++;
      while (i < lines.length) {
        const nextT = lines[i].trim();
        if (
          !nextT ||
          /^([•·\-*]|#{1,3}\s|>{1}|\+{3}|:{3}|【|@@|-{3,}|(?:- )?\[\s*[xX]?\s*\])/.test(nextT)
        ) {
          break;
        }
        bodyLines.push(nextT);
        i++;
      }
      blocks.push({ kind: "ability_item", title: rawTitle, text: bodyLines.join("\n") });
      continue;
    }

    const unchecked = trimmed.match(/^(?:-\s*)?\[\s*\]\s*(.*)$/);
    const checked = trimmed.match(/^(?:-\s*)?\[\s*[xX]\s*\]\s*(.*)$/);
    if (unchecked || checked) {
      blocks.push({
        kind: "checklist",
        checked: Boolean(checked),
        text: (checked ? checked[1] : unchecked![1]) || ""
      });
      i++;
      continue;
    }

    const bulletMatch = trimmed.match(/^[•·\-*]\s+(.+)$/);
    if (bulletMatch) {
      blocks.push({ kind: "bullet", text: bulletMatch[1].trim() });
      i++;
      continue;
    }

    blocks.push({ kind: "paragraph", text: trimmed });
    i++;
  }

  return blocks;
}

export function stripRichTextFormatting(raw?: string): string {
  if (!raw) return "";
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/^\s*(\+{3}|:{3}|@@)\s*/gm, "")
    .replace(/^\s*#{1,3}\s+/gm, "")
    .replace(/^\s*>\s?/gm, "")
    .replace(/^\s*(?:-\s*)?\[\s*[xX]?\s*\]\s*/gm, "")
    .replace(/^\s*-{3,}\s*$/gm, "")
    .replace(/^\s*\|?[\s:|-]+\|?\s*$/gm, "")
    .replace(/\|/g, " ")
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/==(.*?)==/g, "$1")
    .replace(/~~(.*?)~~/g, "$1")
    .replace(/\n+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function convertPlainLinesToTable(selectedText: string): string {
  const lines = selectedText
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map(l => l.trim())
    .filter(Boolean);
  if (lines.length === 0) {
    return "| 欄位一 | 欄位二 | 欄位三 |\n| --- | --- | --- |\n| 內容 | 內容 | 內容 |";
  }

  const matrix = lines.map(line => {
    if (line.includes("|")) return parsePipeRow(line);
    if (line.includes("\t")) return line.split(/\t+/).map(c => c.trim());
    const multiSpace = line.split(/\s{2,}/).map(c => c.trim());
    if (multiSpace.length >= 2) return multiSpace;
    return line.split(/\s+/).map(c => c.trim());
  });

  const colCount = Math.max(2, ...matrix.map(r => r.length));
  const formatRow = (cells: string[]) => {
    const padded = Array.from({ length: colCount }, (_, idx) => cells[idx] || "");
    return `| ${padded.join(" | ")} |`;
  };

  const header = formatRow(matrix[0]);
  const divider = `| ${Array.from({ length: colCount }, () => "---").join(" | ")} |`;
  const body =
    matrix.length > 1
      ? matrix.slice(1).map(formatRow)
      : [formatRow(Array.from({ length: colCount }, () => "內容"))];

  return [header, divider, ...body].join("\n");
}

// Scan text and explicitly tag matching room glossary terms into [[term]] while respecting `escaped` plain text
export function smartFormatPlainText(raw: string, entries: GlossaryEntry[] = []): string {
  let organized = (raw || "").replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!organized || entries.length === 0) return organized;

  const lookup = buildGlossaryLookup(entries);
  if (!lookup.regex) return organized;

  const seenIds = new Set<string>();
  const existingMatches = organized.match(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]|《([^》]+)》/g) || [];
  for (const tok of existingMatches) {
    const inner = tok.startsWith("[[")
      ? tok.slice(2, -2).split("|")[0].trim().toLowerCase()
      : tok.slice(1, -1).trim().toLowerCase();
    const found = lookup.byKey.get(inner);
    if (found) seenIds.add(found.id);
  }

  organized = organized
    .split("\n")
    .map(line => {
      const t = line.trim();
      if (!t || /^(-{3,}|\+{3}|:{3})$/.test(t) || isMarkdownDividerRow(t)) {
        return line;
      }
      const chunks = line.split(/(\[\[[^\]]+\]\]|《[^》]+》|`[^`]+`)/g);
      return chunks
        .map(chunk => {
          if (
            !chunk ||
            (chunk.startsWith("[[") && chunk.endsWith("]]")) ||
            (chunk.startsWith("《") && chunk.endsWith("》")) ||
            (chunk.startsWith("`") && chunk.endsWith("`"))
          ) {
            return chunk;
          }
          return chunk.replace(lookup.regex!, matched => {
            const entry = lookup.byKey.get(matched.toLowerCase());
            if (!entry || seenIds.has(entry.id)) return matched;
            seenIds.add(entry.id);
            if (matched.toLowerCase() === entry.term.toLowerCase()) {
              return `[[${entry.term}]]`;
            }
            return `[[${entry.term}|${matched}]]`;
          });
        })
        .join("");
    })
    .join("\n");

  return organized;
}

interface ActivePopupState {
  entry: GlossaryEntry;
  history: GlossaryEntry[];
  anchorRect: DOMRect;
  pinned: boolean;
}

function GlossaryFloatingPopup({
  popup,
  lookup,
  onJumpEntry,
  onGoBack,
  onClose
}: {
  popup: ActivePopupState;
  lookup: GlossaryLookup;
  onJumpEntry: (entry: GlossaryEntry) => void;
  onGoBack: () => void;
  onClose: () => void;
}) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{ top: number; left: number; ready: boolean }>({
    top: 0,
    left: 0,
    ready: false
  });

  useLayoutEffect(() => {
    const pad = 10;
    const gap = 8;
    const cardRect = cardRef.current?.getBoundingClientRect();
    const width = cardRect?.width || Math.min(310, window.innerWidth - pad * 2);
    const height = cardRect?.height || 160;

    let left = popup.anchorRect.left + popup.anchorRect.width / 2 - width / 2;
    if (left < pad) left = pad;
    if (left + width > window.innerWidth - pad) {
      left = Math.max(pad, window.innerWidth - width - pad);
    }

    const spaceBelow = window.innerHeight - popup.anchorRect.bottom - pad;
    const spaceAbove = popup.anchorRect.top - pad;
    let top: number;

    if (spaceBelow >= height + gap) {
      top = popup.anchorRect.bottom + gap;
    } else if (spaceAbove >= height + gap) {
      top = popup.anchorRect.top - height - gap;
    } else if (spaceAbove > spaceBelow) {
      top = Math.max(pad, popup.anchorRect.top - height - gap);
    } else {
      top = Math.min(window.innerHeight - height - pad, popup.anchorRect.bottom + gap);
    }

    top = Math.max(pad, Math.min(top, Math.max(pad, window.innerHeight - height - pad)));
    setCoords({ top, left, ready: true });
  }, [popup]);

  useEffect(() => {
    if (!popup.pinned) return;
    const onPointerDown = (e: MouseEvent) => {
      if (cardRef.current && !cardRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [popup.pinned, onClose]);

  const nestedExclude = useMemo(() => {
    const set = new Set<string>([popup.entry.term.toLowerCase()]);
    (popup.entry.aliases || []).forEach(a => set.add(a.toLowerCase()));
    return set;
  }, [popup.entry]);

  const renderPopupBody = (text: string) => {
    const lines = text.replace(/\r\n?/g, "\n").split("\n");
    return lines.map((line, lineIdx) => {
      const tokens = line.split(/(\[\[[^\]]+\]\]|《[^》]+》)/g);
      return (
        <p key={lineIdx} className="leading-relaxed">
          {tokens.map((tk, tIdx) => {
            if (tk.startsWith("[[") && tk.endsWith("]]")) {
              const inner = tk.slice(2, -2);
              const [rawTerm, customLabel] = inner.split("|");
              const target = lookup.byKey.get(rawTerm.trim().toLowerCase());
              const display = (customLabel || rawTerm).trim();
              if (target && !nestedExclude.has(target.term.toLowerCase())) {
                return (
                  <button
                    key={tIdx}
                    type="button"
                    onClick={e => {
                      e.stopPropagation();
                      playUiClick();
                      onJumpEntry(target);
                    }}
                    className="text-[#c4b5fd] font-black no-underline hover:brightness-125 transition-all outline-none"
                  >
                    {display}
                  </button>
                );
              }
              return (
                <span key={tIdx} className="text-[#c4b5fd] font-bold">
                  {display}
                </span>
              );
            }
            if (tk.startsWith("《") && tk.endsWith("》")) {
              const inner = tk.slice(1, -1).trim();
              const target = lookup.byKey.get(inner.toLowerCase());
              if (target && !nestedExclude.has(target.term.toLowerCase())) {
                return (
                  <button
                    key={tIdx}
                    type="button"
                    onClick={e => {
                      e.stopPropagation();
                      playUiClick();
                      onJumpEntry(target);
                    }}
                    className="text-[#bb99ff] font-black no-underline hover:brightness-125 transition-all outline-none"
                  >
                    {tk}
                  </button>
                );
              }
            }
            return <React.Fragment key={tIdx}>{tk}</React.Fragment>;
          })}
        </p>
      );
    });
  };

  return createPortal(
    <div
      ref={cardRef}
      style={{
        position: "fixed",
        top: coords.top,
        left: coords.left,
        width: Math.min(310, window.innerWidth - 20),
        visibility: coords.ready ? "visible" : "hidden"
      }}
      onClick={e => e.stopPropagation()}
      className={cn(
        "z-[99999] rounded-2xl bg-[#25293b] text-gray-100 border border-[#bb99ff]/45 shadow-2xl p-3.5 text-xs flex flex-col gap-2 max-h-[65vh]",
        popup.pinned ? "pointer-events-auto" : "pointer-events-none"
      )}
    >
      <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-2 shrink-0">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            {popup.history.length > 0 && popup.pinned && (
              <button
                type="button"
                onClick={() => {
                  playUiClick();
                  onGoBack();
                }}
                className="px-2 py-0.2 rounded-full bg-white/10 hover:bg-white/20 text-[10px] font-bold text-gray-200 outline-none"
              >
                返回
              </button>
            )}
            <span className="text-sm font-black text-white">{popup.entry.term}</span>
            <span className="px-1.5 py-0.2 rounded-full bg-[#bb99ff]/20 text-[#d8b4fe] text-[10px] font-bold">
              {GLOSSARY_CATEGORY_LABELS[popup.entry.category] || "詞條"}
            </span>
          </div>
          {popup.entry.summary && (
            <div className="text-[11px] font-bold text-amber-300/95 mt-0.5 leading-snug">
              {popup.entry.summary}
            </div>
          )}
        </div>

        {popup.pinned && (
          <button
            type="button"
            onClick={() => {
              playUiClick();
              onClose();
            }}
            aria-label="關閉詞條卡片"
            className="p-1 rounded-full text-gray-400 hover:text-white hover:bg-white/10 outline-none shrink-0"
          >
            <Cross2Icon className="size-3.5" />
          </button>
        )}
      </div>

      <div className="overflow-y-auto editor-scrollbar [scrollbar-gutter:stable] flex flex-col gap-1.5 text-[12.5px] text-gray-200">
        {renderPopupBody(popup.entry.content || popup.entry.summary || "無詳細說明。")}
      </div>

      {!popup.pinned && (
        <div className="text-[10px] font-bold text-gray-400 pt-1 border-t border-white/5 shrink-0">
          點擊詞彙可釘選檢視
        </div>
      )}
    </div>,
    document.body
  );
}

function CollapsibleDrawerBlock({
  title,
  lines,
  tone,
  renderChildContent
}: {
  title: string;
  lines: string[];
  tone: "auto" | "dark";
  renderChildContent: (raw: string) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div
      className={cn(
        "rounded-2xl border overflow-hidden",
        tone === "dark"
          ? "bg-[#222639] border-white/12"
          : "bg-mirage-100/70 dark:bg-[#222639] border-mirage-200 dark:border-white/12"
      )}
    >
      <button
        type="button"
        onClick={e => {
          e.stopPropagation();
          playUiClick();
          setOpen(prev => !prev);
        }}
        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-black/5 dark:hover:bg-white/5 transition-colors outline-none"
      >
        <span className="text-xs font-black text-[#8b5cf6] dark:text-[#c4b5fd] truncate">
          {title}
        </span>
        <ChevronDownIcon
          className={cn(
            "size-4 text-mirage-400 transition-transform shrink-0",
            open && "rotate-180"
          )}
        />
      </button>
      {open && (
        <div className="px-3.5 pb-3 pt-1 border-t border-mirage-200/70 dark:border-white/10">
          {renderChildContent(lines.join("\n"))}
        </div>
      )}
    </div>
  );
}

export function RichTextRenderer({
  content,
  emptyText = "尚無詳細說明。",
  tone = "auto",
  compact = false,
  className,
  glossaryOverride
}: {
  content?: string;
  emptyText?: string;
  tone?: "auto" | "dark";
  compact?: boolean;
  className?: string;
  glossaryOverride?: GlossaryEntry[];
}) {
  const { allEntries } = useRoomGlossary();
  const [autoGlossaryEnabled] = useAutoGlossaryEnabled();
  const entries = glossaryOverride || allEntries;
  const lookup = useMemo(() => buildGlossaryLookup(entries), [entries]);
  const blocks = useMemo(() => parseRichBlocks(content || ""), [content]);

  const [popup, setPopup] = useState<ActivePopupState | null>(null);

  const handleHoverKeyword = (entry: GlossaryEntry, el: HTMLElement) => {
    setPopup(prev => {
      if (prev?.pinned) return prev;
      return {
        entry,
        history: [],
        anchorRect: el.getBoundingClientRect(),
        pinned: false
      };
    });
  };

  const handleLeaveKeyword = () => {
    setPopup(prev => (prev && !prev.pinned ? null : prev));
  };

  const handleClickKeyword = (entry: GlossaryEntry, el: HTMLElement) => {
    playUiClick();
    setPopup(prev => {
      if (prev?.pinned && prev.entry.id === entry.id) {
        return null;
      }
      return {
        entry,
        history: [],
        anchorRect: el.getBoundingClientRect(),
        pinned: true
      };
    });
  };

  if (!content || !content.trim()) {
    return (
      <div
        className={cn(
          "text-sm",
          tone === "dark" ? "text-gray-400" : "text-mirage-400",
          className
        )}
      >
        {emptyText}
      </div>
    );
  }

  const seenAutoTerms = new Set<string>();

  const renderKeywordSpan = (
    entry: GlossaryEntry,
    displayText: string,
    key: string,
    explicit = false
  ) => (
    <button
      key={key}
      type="button"
      onMouseEnter={e => handleHoverKeyword(entry, e.currentTarget)}
      onMouseLeave={handleLeaveKeyword}
      onClick={e => {
        e.stopPropagation();
        handleClickKeyword(entry, e.currentTarget);
      }}
      className={cn(
        "inline font-black no-underline transition-all outline-none cursor-pointer hover:brightness-125",
        explicit
          ? "text-[#8b5cf6] dark:text-[#c4b5fd]"
          : "text-[#8b5cf6] dark:text-[#bb99ff]"
      )}
    >
      {displayText}
    </button>
  );

  const renderAutoText = (plain: string, keyPrefix: string): React.ReactNode => {
    if (!plain || !autoGlossaryEnabled || !lookup.regex) return plain;
    const segments = plain.split(lookup.regex);
    return segments.map((seg, idx) => {
      if (!seg) return null;
      const lower = seg.toLowerCase();
      const matched = lookup.byKey.get(lower);
      if (matched && !seenAutoTerms.has(matched.id)) {
        seenAutoTerms.add(matched.id);
        return renderKeywordSpan(matched, seg, `${keyPrefix}-kw-${idx}`, false);
      }
      return <React.Fragment key={`${keyPrefix}-t-${idx}`}>{seg}</React.Fragment>;
    });
  };

  const renderInline = (text: string, keyPrefix: string): React.ReactNode => {
    if (!text) return null;
    const tokenRegex = /(\[\[[^\]]+\]\]|《[^》]+》|`[^`]+`|\*\*[^*]+\*\*|==[^=]+==|~~[^~]+~~|\*[^*]+\*)/g;
    const parts = text.split(tokenRegex);

    return parts.map((part, idx) => {
      if (!part) return null;

      // Escaped plain text: never auto-detected as glossary keyword
      if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
        return <React.Fragment key={`${keyPrefix}-esc-${idx}`}>{part.slice(1, -1)}</React.Fragment>;
      }

      if (part.startsWith("[[") && part.endsWith("]]") && part.length > 4) {
        const inner = part.slice(2, -2);
        const [rawTerm, customLabel] = inner.split("|");
        const lookupKey = rawTerm.trim().toLowerCase();
        const display = (customLabel || rawTerm).trim();
        const entry = lookup.byKey.get(lookupKey);
        if (entry) {
          seenAutoTerms.add(entry.id);
          return renderKeywordSpan(entry, display, `${keyPrefix}-ex-${idx}`, true);
        }
        return (
          <span
            key={`${keyPrefix}-exm-${idx}`}
            className="font-black text-[#8b5cf6] dark:text-[#c4b5fd]"
          >
            {display}
          </span>
        );
      }

      if (part.startsWith("《") && part.endsWith("》") && part.length > 2) {
        const inner = part.slice(1, -1).trim();
        const entry = lookup.byKey.get(inner.toLowerCase());
        if (entry) {
          seenAutoTerms.add(entry.id);
          return renderKeywordSpan(entry, part, `${keyPrefix}-bk-${idx}`, true);
        }
        return (
          <span
            key={`${keyPrefix}-bkm-${idx}`}
            className="font-black text-[#8b5cf6] dark:text-[#bb99ff]"
          >
            {part}
          </span>
        );
      }

      if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
        return (
          <strong key={`${keyPrefix}-b-${idx}`} className="font-black">
            {renderAutoText(part.slice(2, -2), `${keyPrefix}-bi-${idx}`)}
          </strong>
        );
      }

      if (part.startsWith("==") && part.endsWith("==") && part.length > 4) {
        return (
          <mark
            key={`${keyPrefix}-hl-${idx}`}
            className="px-1.5 py-0.2 rounded-full bg-amber-400/25 text-inherit font-bold"
          >
            {renderAutoText(part.slice(2, -2), `${keyPrefix}-hli-${idx}`)}
          </mark>
        );
      }

      if (part.startsWith("~~") && part.endsWith("~~") && part.length > 4) {
        return (
          <del key={`${keyPrefix}-del-${idx}`} className="line-through opacity-65">
            {renderAutoText(part.slice(2, -2), `${keyPrefix}-deli-${idx}`)}
          </del>
        );
      }

      if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
        return (
          <em key={`${keyPrefix}-i-${idx}`} className="italic opacity-90">
            {renderAutoText(part.slice(1, -1), `${keyPrefix}-ii-${idx}`)}
          </em>
        );
      }

      return (
        <React.Fragment key={`${keyPrefix}-p-${idx}`}>
          {renderAutoText(part, `${keyPrefix}-pt-${idx}`)}
        </React.Fragment>
      );
    });
  };

  const renderBlocksNode = (blockList: ParsedBlock[], scopeKey: string): React.ReactNode => (
    <div className={cn("flex flex-col", compact ? "gap-2 text-[13.5px]" : "gap-2.5 text-[14.5px]")}>
      {blockList.map((blk, bIdx) => {
        const k = `${scopeKey}-${bIdx}`;

        if (blk.kind === "divider") {
          return (
            <hr
              key={k}
              className={cn(
                "my-1 border-t",
                tone === "dark" ? "border-white/15" : "border-mirage-200 dark:border-white/15"
              )}
            />
          );
        }

        if (blk.kind === "heading") {
          return (
            <h4
              key={k}
              className="text-[15px] font-black text-[#7c3aed] dark:text-[#c4b5fd] pt-1 border-b border-mirage-200/70 dark:border-white/10 pb-1"
            >
              {renderInline(blk.title || "", k)}
            </h4>
          );
        }

        if (blk.kind === "quote") {
          return (
            <blockquote
              key={k}
              className={cn(
                "rounded-r-2xl px-3.5 py-2 border-l-[3px] italic leading-relaxed flex flex-col gap-1",
                tone === "dark"
                  ? "bg-white/[0.04] border-slate-400/70 text-gray-300"
                  : "bg-mirage-100/75 dark:bg-white/[0.04] border-slate-400/70 text-mirage-700 dark:text-gray-300"
              )}
            >
              {(blk.lines || []).map((ln, lIdx) => (
                <p key={`${k}-qt-${lIdx}`} className="whitespace-pre-wrap break-words">
                  {renderInline(ln, `${k}-qt-${lIdx}`)}
                </p>
              ))}
            </blockquote>
          );
        }

        if (blk.kind === "tag_bar" && blk.tags) {
          return (
            <div key={k} className="flex flex-wrap gap-1.5">
              {blk.tags.map((tg, tIdx) => (
                <span
                  key={`${k}-tg-${tIdx}`}
                  className={cn(
                    "px-2.5 py-0.5 rounded-full text-[11px] font-black border",
                    tone === "dark"
                      ? "bg-amber-500/15 text-amber-300 border-amber-400/35"
                      : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-400/40"
                  )}
                >
                  {renderInline(tg, `${k}-tg-${tIdx}`)}
                </span>
              ))}
            </div>
          );
        }

        if (blk.kind === "callout") {
          return (
            <div
              key={k}
              className={cn(
                "rounded-2xl px-3.5 py-2.5 border-l-[3px] border-[#bb99ff] flex flex-col gap-1 leading-relaxed",
                tone === "dark"
                  ? "bg-[#bb99ff]/10 text-gray-100"
                  : "bg-[#bb99ff]/10 text-mirage-900 dark:text-gray-100"
              )}
            >
              {blk.title && (
                <div className="text-xs font-black text-[#7c3aed] dark:text-[#d8b4fe]">
                  {blk.title}
                </div>
              )}
              {(blk.lines || []).map((ln, lIdx) => (
                <p key={`${k}-cl-${lIdx}`} className="whitespace-pre-wrap break-words">
                  {renderInline(ln, `${k}-cl-${lIdx}`)}
                </p>
              ))}
            </div>
          );
        }

        if (blk.kind === "drawer") {
          return (
            <CollapsibleDrawerBlock
              key={k}
              title={blk.title || "延伸說明"}
              lines={blk.lines || []}
              tone={tone}
              renderChildContent={childRaw => renderBlocksNode(parseRichBlocks(childRaw), `${k}-sub`)}
            />
          );
        }

        if (blk.kind === "table" && blk.headers) {
          return (
            <div
              key={k}
              className={cn(
                "w-full overflow-x-auto rounded-2xl border",
                tone === "dark"
                  ? "border-white/15 bg-[#1d2133]"
                  : "border-mirage-200 dark:border-white/15 bg-white dark:bg-[#1d2133]"
              )}
            >
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr
                    className={cn(
                      "border-b font-black",
                      tone === "dark"
                        ? "bg-white/[0.06] border-white/15 text-[#d8b4fe]"
                        : "bg-mirage-100/90 dark:bg-white/[0.06] border-mirage-200 dark:border-white/15 text-[#6d28d9] dark:text-[#d8b4fe]"
                    )}
                  >
                    {blk.headers.map((h, hIdx) => (
                      <th key={`${k}-th-${hIdx}`} className="px-2.5 py-2 whitespace-nowrap">
                        {renderInline(h, `${k}-th-${hIdx}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-mirage-200/70 dark:divide-white/10">
                  {(blk.rows || []).map((row, rIdx) => (
                    <tr key={`${k}-tr-${rIdx}`} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03]">
                      {blk.headers!.map((_, cIdx) => (
                        <td
                          key={`${k}-td-${rIdx}-${cIdx}`}
                          className="px-2.5 py-1.5 align-top leading-relaxed"
                        >
                          {renderInline(row[cIdx] || "", `${k}-td-${rIdx}-${cIdx}`)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        if (blk.kind === "ability_item") {
          return (
            <div
              key={k}
              className={cn(
                "rounded-2xl px-3 py-2.5 border flex flex-col gap-1 leading-relaxed",
                tone === "dark"
                  ? "bg-white/[0.04] border-white/10"
                  : "bg-white/80 dark:bg-white/[0.04] border-mirage-200/80 dark:border-white/10"
              )}
            >
              <div className="text-[13.5px] font-black text-[#6d28d9] dark:text-[#d8b4fe]">
                {blk.title}
              </div>
              {blk.text && (
                <div className="whitespace-pre-wrap break-words">
                  {renderInline(blk.text, `${k}-ab`)}
                </div>
              )}
            </div>
          );
        }

        if (blk.kind === "checklist") {
          return (
            <div key={k} className="flex items-start gap-2 leading-relaxed">
              <span
                className={cn(
                  "w-4 h-4 mt-1 rounded-full border-2 flex items-center justify-center shrink-0 text-[10px] font-black",
                  blk.checked
                    ? "bg-[#bb99ff] border-[#bb99ff] text-slate-950"
                    : "border-mirage-400 dark:border-white/30"
                )}
              >
                {blk.checked ? "✓" : ""}
              </span>
              <span className={cn("flex-1 min-w-0 whitespace-pre-wrap break-words", blk.checked && "line-through opacity-55")}>
                {renderInline(blk.text || "", `${k}-chk`)}
              </span>
            </div>
          );
        }

        if (blk.kind === "bullet") {
          return (
            <div key={k} className="flex items-start gap-2 leading-relaxed">
              <span className="w-1.5 h-1.5 rounded-full bg-[#bb99ff] mt-2 shrink-0" />
              <div className="flex-1 min-w-0 whitespace-pre-wrap break-words">
                {renderInline(blk.text || "", `${k}-bu`)}
              </div>
            </div>
          );
        }

        return (
          <p key={k} className="leading-relaxed whitespace-pre-wrap break-words">
            {renderInline(blk.text || "", `${k}-pa`)}
          </p>
        );
      })}
    </div>
  );

  return (
    <div className={cn("w-full min-w-0", className)}>
      {renderBlocksNode(blocks, "root")}
      {popup && (
        <GlossaryFloatingPopup
          popup={popup}
          lookup={lookup}
          onJumpEntry={nextEntry =>
            setPopup(prev =>
              prev
                ? {
                    ...prev,
                    history: [...prev.history, prev.entry],
                    entry: nextEntry,
                    pinned: true
                  }
                : null
            )
          }
          onGoBack={() =>
            setPopup(prev => {
              if (!prev || prev.history.length === 0) return prev;
              const prevEntry = prev.history[prev.history.length - 1];
              return {
                ...prev,
                entry: prevEntry,
                history: prev.history.slice(0, -1)
              };
            })
          }
          onClose={() => setPopup(null)}
        />
      )}
    </div>
  );
}

export interface PaperThemeColors {
  bg: string;
  text: string;
  border: string;
  accent: string;
}

export function PaperRichTextRenderer({
  content,
  theme,
  isReadOnly,
  onToggleChecklist
}: {
  content: string;
  theme: PaperThemeColors;
  isReadOnly?: boolean;
  onToggleChecklist?: (lineIndex: number) => void;
}) {
  const { allEntries } = useRoomGlossary();
  const [autoGlossaryEnabled] = useAutoGlossaryEnabled();
  const lookup = useMemo(() => buildGlossaryLookup(allEntries), [allEntries]);
  const [popup, setPopup] = useState<ActivePopupState | null>(null);

  if (!content || !content.trim()) {
    return <div className="text-sm opacity-55">尚無內容</div>;
  }

  const lines = content.replace(/\r\n?/g, "\n").split("\n");
  const seenAutoTerms = new Set<string>();

  const renderPaperKeyword = (entry: GlossaryEntry, display: string, key: string) => (
    <button
      key={key}
      type="button"
      onMouseEnter={e => {
        const rect = e.currentTarget.getBoundingClientRect();
        setPopup(prev =>
          prev?.pinned ? prev : { entry, history: [], anchorRect: rect, pinned: false }
        );
      }}
      onMouseLeave={() => setPopup(prev => (prev && !prev.pinned ? null : prev))}
      onClick={e => {
        e.stopPropagation();
        playUiClick();
        const rect = e.currentTarget.getBoundingClientRect();
        setPopup(prev =>
          prev?.pinned && prev.entry.id === entry.id
            ? null
            : { entry, history: [], anchorRect: rect, pinned: true }
        );
      }}
      style={{ color: theme.accent }}
      className="inline font-black no-underline hover:brightness-125 transition-all outline-none cursor-pointer"
    >
      {display}
    </button>
  );

  const renderPaperAuto = (plain: string, keyPrefix: string): React.ReactNode => {
    if (!plain || !autoGlossaryEnabled || !lookup.regex) return plain;
    const segments = plain.split(lookup.regex);
    return segments.map((seg, idx) => {
      if (!seg) return null;
      const matched = lookup.byKey.get(seg.toLowerCase());
      if (matched && !seenAutoTerms.has(matched.id)) {
        seenAutoTerms.add(matched.id);
        return renderPaperKeyword(matched, seg, `${keyPrefix}-ak-${idx}`);
      }
      return <React.Fragment key={`${keyPrefix}-ap-${idx}`}>{seg}</React.Fragment>;
    });
  };

  const renderPaperInline = (text: string, keyPrefix: string): React.ReactNode => {
    const regex = /(\[\[[^\]]+\]\]|《[^》]+》|`[^`]+`|\*\*[^*]+\*\*|==[^=]+==|~~[^~]+~~|\*[^*]+\*)/g;
    const parts = text.split(regex);
    return parts.map((part, idx) => {
      if (!part) return null;
      if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
        return <React.Fragment key={`${keyPrefix}-esc-${idx}`}>{part.slice(1, -1)}</React.Fragment>;
      }
      if (part.startsWith("[[") && part.endsWith("]]") && part.length > 4) {
        const inner = part.slice(2, -2);
        const [rawTerm, customLabel] = inner.split("|");
        const display = (customLabel || rawTerm).trim();
        const entry = lookup.byKey.get(rawTerm.trim().toLowerCase());
        if (entry) {
          seenAutoTerms.add(entry.id);
          return renderPaperKeyword(entry, display, `${keyPrefix}-ex-${idx}`);
        }
        return (
          <span key={`${keyPrefix}-exm-${idx}`} style={{ color: theme.accent }} className="font-black">
            {display}
          </span>
        );
      }
      if (part.startsWith("《") && part.endsWith("》") && part.length > 2) {
        const entry = lookup.byKey.get(part.slice(1, -1).trim().toLowerCase());
        if (entry) {
          seenAutoTerms.add(entry.id);
          return renderPaperKeyword(entry, part, `${keyPrefix}-bk-${idx}`);
        }
      }
      if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
        return (
          <strong key={`${keyPrefix}-b-${idx}`} className="font-black">
            {renderPaperAuto(part.slice(2, -2), `${keyPrefix}-bi-${idx}`)}
          </strong>
        );
      }
      if (part.startsWith("==") && part.endsWith("==") && part.length > 4) {
        return (
          <mark
            key={`${keyPrefix}-hl-${idx}`}
            style={{ backgroundColor: `${theme.accent}33`, color: "inherit" }}
            className="px-1.5 rounded-full font-bold"
          >
            {renderPaperAuto(part.slice(2, -2), `${keyPrefix}-hli-${idx}`)}
          </mark>
        );
      }
      if (part.startsWith("~~") && part.endsWith("~~") && part.length > 4) {
        return (
          <del key={`${keyPrefix}-del-${idx}`} className="line-through opacity-60">
            {renderPaperAuto(part.slice(2, -2), `${keyPrefix}-deli-${idx}`)}
          </del>
        );
      }
      if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
        return (
          <em key={`${keyPrefix}-i-${idx}`} className="italic opacity-90">
            {renderPaperAuto(part.slice(1, -1), `${keyPrefix}-ii-${idx}`)}
          </em>
        );
      }
      return (
        <React.Fragment key={`${keyPrefix}-p-${idx}`}>
          {renderPaperAuto(part, `${keyPrefix}-pt-${idx}`)}
        </React.Fragment>
      );
    });
  };

  return (
    <div className="flex flex-col gap-2 text-[16px] leading-relaxed">
      {lines.map((line, idx) => {
        if (/^\s*---+\s*$/.test(line)) {
          return <hr key={idx} style={{ borderColor: theme.border }} className="my-1.5 border-t" />;
        }

        const headingMatch = line.match(/^\s*#{1,3}\s+(.*)$/);
        if (headingMatch) {
          return (
            <div
              key={idx}
              style={{ color: theme.accent }}
              className="text-[19px] font-black pt-1 pb-0.5 break-words"
            >
              {renderPaperInline(headingMatch[1], `l-${idx}`)}
            </div>
          );
        }

        const quoteMatch = line.match(/^\s*>\s?(.*)$/);
        if (quoteMatch) {
          return (
            <div
              key={idx}
              style={{ borderLeftColor: theme.accent, backgroundColor: `${theme.accent}18` }}
              className="border-l-[3px] pl-3 py-1 rounded-r-xl italic break-words"
            >
              {renderPaperInline(quoteMatch[1], `l-${idx}`)}
            </div>
          );
        }

        const unchecked = line.match(/^\s*(?:-\s*)?\[\s*\]\s*(.*)$/);
        const checked = line.match(/^\s*(?:-\s*)?\[\s*[xX]\s*\]\s*(.*)$/);
        if (unchecked || checked) {
          const isDone = Boolean(checked);
          const label = (checked ? checked[1] : unchecked![1]) || "";
          return (
            <button
              key={idx}
              type="button"
              disabled={isReadOnly || !onToggleChecklist}
              onClick={() => {
                playUiClick();
                if (onToggleChecklist) onToggleChecklist(idx);
              }}
              className="flex items-start gap-2.5 text-left py-0.5 px-2 rounded-full hover:bg-black/10 transition-colors outline-none"
            >
              <span
                style={{
                  borderColor: isDone ? theme.accent : theme.border,
                  backgroundColor: isDone ? theme.accent : "transparent",
                  color: theme.bg
                }}
                className="w-5 h-5 mt-1 rounded-full border-2 flex items-center justify-center shrink-0 text-[11px] font-black transition-all"
              >
                {isDone ? "✓" : ""}
              </span>
              <span className={cn("flex-1 break-words", isDone && "line-through opacity-55")}>
                {renderPaperInline(label, `l-${idx}`)}
              </span>
            </button>
          );
        }

        return (
          <div key={idx} className="whitespace-pre-wrap break-words min-h-[1.25em]">
            {renderPaperInline(line, `l-${idx}`)}
          </div>
        );
      })}

      {popup && (
        <GlossaryFloatingPopup
          popup={popup}
          lookup={lookup}
          onJumpEntry={nextEntry =>
            setPopup(prev =>
              prev
                ? {
                    ...prev,
                    history: [...prev.history, prev.entry],
                    entry: nextEntry,
                    pinned: true
                  }
                : null
            )
          }
          onGoBack={() =>
            setPopup(prev => {
              if (!prev || prev.history.length === 0) return prev;
              const prevEntry = prev.history[prev.history.length - 1];
              return {
                ...prev,
                entry: prevEntry,
                history: prev.history.slice(0, -1)
              };
            })
          }
          onClose={() => setPopup(null)}
        />
      )}
    </div>
  );
}

const KEYWORD_CAT_TABS = [
  { id: "all", label: "全部" },
  { id: "condition", label: "狀態" },
  { id: "combat", label: "戰鬥" },
  { id: "sense", label: "感官" },
  { id: "action", label: "動作" },
  { id: "spell_item", label: "法術" },
  { id: "custom", label: "自訂" }
];

interface HistorySnapshot {
  stack: string[];
  index: number;
}

// Fully explicit pill-button editor with atomic crash-proof Undo/Redo and auto-glossary control
export function RichTextCanvasEditor({
  value,
  onChange,
  mode = "rich",
  placeholder,
  textareaStyle,
  textareaClassName,
  onOpenGlossary,
  compact = false
}: {
  value: string;
  onChange: (next: string) => void;
  mode?: "rich" | "journal";
  placeholder?: string;
  textareaStyle?: React.CSSProperties;
  textareaClassName?: string;
  onOpenGlossary?: () => void;
  compact?: boolean;
}) {
  const { allEntries } = useRoomGlossary();
  const [autoGlossary, setAutoGlossary] = useAutoGlossaryEnabled();
  const safeValue = typeof value === "string" ? value : "";

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const chipMarqueeRef = useRef<HTMLDivElement | null>(null);
  const isChipHoverRef = useRef<boolean>(false);
  const chipScrollPosRef = useRef<number>(0);
  const chipScrollDirRef = useRef<1 | -1>(1);

  // Atomic history state prevents index/stack desync that previously caused Ctrl+Z crashes
  const [hist, setHist] = useState<HistorySnapshot>({ stack: [safeValue], index: 0 });
  const histRef = useRef<HistorySnapshot>(hist);
  histRef.current = hist;

  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastExternalRef = useRef<string>(safeValue);

  const [keywordBarOpen, setKeywordBarOpen] = useState<boolean>(true);
  const [keywordSearch, setKeywordSearch] = useState<string>("");
  const [keywordCat, setKeywordCat] = useState<string>("all");
  const [helpOpen, setHelpOpen] = useState<boolean>(false);
  const [scanDoneFlash, setScanDoneFlash] = useState<boolean>(false);

  useEffect(() => {
    if (safeValue !== lastExternalRef.current) {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      lastExternalRef.current = safeValue;
      const reset: HistorySnapshot = { stack: [safeValue], index: 0 };
      histRef.current = reset;
      setHist(reset);
    }
  }, [safeValue]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, []);

  const filteredChips = useMemo(() => {
    const q = keywordSearch.trim().toLowerCase();
    return allEntries.filter(entry => {
      if (keywordCat !== "all" && entry.category !== keywordCat) return false;
      if (!q) return true;
      return `${entry.term} ${(entry.aliases || []).join(" ")}`.toLowerCase().includes(q);
    });
  }, [allEntries, keywordCat, keywordSearch]);

  useEffect(() => {
    chipScrollPosRef.current = 0;
    chipScrollDirRef.current = 1;
    if (chipMarqueeRef.current) chipMarqueeRef.current.scrollLeft = 0;
  }, [keywordCat, keywordSearch]);

  useEffect(() => {
    if (!keywordBarOpen || keywordSearch.trim()) return;
    let rafId: number | null = null;
    let lastTime = 0;

    const handleBlur = () => {
      isChipHoverRef.current = false;
    };
    window.addEventListener("blur", handleBlur);

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      lastTime = 0;
    };

    const step = (now: number) => {
      const el = chipMarqueeRef.current;
      if (!el || el.scrollWidth - el.clientWidth <= 2) {
        stopLoop();
        return;
      }
      if (lastTime === 0) {
        lastTime = now;
        rafId = requestAnimationFrame(step);
        return;
      }
      const dt = Math.min(50, Math.max(0, now - lastTime));
      lastTime = now;

      if (!isChipHoverRef.current) {
        const maxScroll = el.scrollWidth - el.clientWidth;
        chipScrollPosRef.current += chipScrollDirRef.current * (dt * 0.022);
        if (chipScrollPosRef.current >= maxScroll) {
          chipScrollPosRef.current = maxScroll;
          chipScrollDirRef.current = -1;
        } else if (chipScrollPosRef.current <= 0) {
          chipScrollPosRef.current = 0;
          chipScrollDirRef.current = 1;
        }
        el.scrollLeft = chipScrollPosRef.current;
      } else {
        chipScrollPosRef.current = el.scrollLeft;
      }
      rafId = requestAnimationFrame(step);
    };

    const maybeStart = () => {
      const el = chipMarqueeRef.current;
      if (el && el.scrollWidth - el.clientWidth > 2) {
        if (rafId === null) rafId = requestAnimationFrame(step);
      } else {
        stopLoop();
      }
    };

    maybeStart();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && chipMarqueeRef.current) {
      ro = new ResizeObserver(maybeStart);
      ro.observe(chipMarqueeRef.current);
    }

    return () => {
      stopLoop();
      ro?.disconnect();
      window.removeEventListener("blur", handleBlur);
    };
  }, [keywordBarOpen, keywordSearch, filteredChips.length]);

  useEffect(() => {
    const el = chipMarqueeRef.current;
    if (!el || !keywordBarOpen) return;
    const handleWheel = (e: WheelEvent) => {
      const maxScroll = el.scrollWidth - el.clientWidth;
      if (maxScroll <= 1) return;
      if (e.deltaY !== 0) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
        chipScrollPosRef.current = el.scrollLeft;
      }
    };
    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [keywordBarOpen, filteredChips.length]);

  const pushSnapshot = useCallback((nextVal: string) => {
    setHist(prev => {
      const safeIdx = Math.max(0, Math.min(prev.index, prev.stack.length - 1));
      const sliced = prev.stack.slice(0, safeIdx + 1);
      if (sliced[sliced.length - 1] === nextVal) {
        return prev;
      }
      const nextStack = [...sliced, nextVal];
      const capped = nextStack.length > 60 ? nextStack.slice(nextStack.length - 60) : nextStack;
      const updated = { stack: capped, index: capped.length - 1 };
      histRef.current = updated;
      return updated;
    });
  }, []);

  const commitHistoryImmediate = useCallback(
    (nextVal: string) => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      lastExternalRef.current = nextVal;
      pushSnapshot(nextVal);
      onChange(nextVal);
    },
    [onChange, pushSnapshot]
  );

  const handleTypingChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const nextVal = e.target.value;
    const caret = e.target.selectionStart ?? nextVal.length;
    lastExternalRef.current = nextVal;
    onChange(nextVal);

    if (caret >= 2 && nextVal.slice(caret - 2, caret) === "[[") {
      setKeywordBarOpen(true);
    }

    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      pushSnapshot(nextVal);
    }, 320);
  };

  const canUndo =
    hist.index > 0 ||
    (debounceTimerRef.current !== null &&
      safeValue !== hist.stack[Math.min(hist.index, hist.stack.length - 1)]);
  const canRedo = hist.index < hist.stack.length - 1;

  const handleUndo = useCallback(() => {
    const cur = histRef.current;
    const clampedIdx = Math.max(0, Math.min(cur.index, cur.stack.length - 1));

    // If user typed recently before debounce committed, revert directly to the latest saved snapshot
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
      const latestCommitted = cur.stack[clampedIdx];
      if (typeof latestCommitted === "string" && latestCommitted !== lastExternalRef.current) {
        playUiClick();
        const nextStack = [...cur.stack.slice(0, clampedIdx + 1), lastExternalRef.current];
        const nextState = { stack: nextStack, index: clampedIdx };
        histRef.current = nextState;
        setHist(nextState);
        lastExternalRef.current = latestCommitted;
        onChange(latestCommitted);
        return;
      }
    }

    if (clampedIdx <= 0) return;
    playUiClick();
    const nextIdx = clampedIdx - 1;
    const target = cur.stack[nextIdx];
    if (typeof target !== "string") return;

    const nextState = { stack: cur.stack, index: nextIdx };
    histRef.current = nextState;
    setHist(nextState);
    lastExternalRef.current = target;
    onChange(target);
  }, [onChange]);

  const handleRedo = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const cur = histRef.current;
    const clampedIdx = Math.max(0, Math.min(cur.index, cur.stack.length - 1));
    if (clampedIdx >= cur.stack.length - 1) return;

    playUiClick();
    const nextIdx = clampedIdx + 1;
    const target = cur.stack[nextIdx];
    if (typeof target !== "string") return;

    const nextState = { stack: cur.stack, index: nextIdx };
    histRef.current = nextState;
    setHist(nextState);
    lastExternalRef.current = target;
    onChange(target);
  }, [onChange]);

  const replaceSelection = (
    transform: (selected: string, full: string, start: number) => { next: string; cursorOffset?: number }
  ) => {
    playUiClick();
    const el = textareaRef.current;
    const cur = safeValue;
    const start = el ? el.selectionStart ?? cur.length : cur.length;
    const end = el ? el.selectionEnd ?? cur.length : cur.length;
    const selected = cur.slice(start, end);
    const { next, cursorOffset } = transform(selected, cur, start);
    const updated = cur.slice(0, start) + next + cur.slice(end);
    commitHistoryImmediate(updated);

    window.requestAnimationFrame(() => {
      if (!textareaRef.current) return;
      textareaRef.current.focus();
      const pos = cursorOffset !== undefined ? start + cursorOffset : start + next.length;
      textareaRef.current.setSelectionRange(pos, pos);
    });
  };

  const handleInsertKeywordChip = (entry: GlossaryEntry) => {
    playUiClick();
    const el = textareaRef.current;
    const cur = safeValue;
    const start = el ? el.selectionStart ?? cur.length : cur.length;
    const end = el ? el.selectionEnd ?? cur.length : cur.length;
    const beforeTwo = cur.slice(Math.max(0, start - 2), start);
    const replaceStart = beforeTwo === "[[" ? start - 2 : start;
    const token = `[[${entry.term}]]`;
    const updated = cur.slice(0, replaceStart) + token + cur.slice(end);
    commitHistoryImmediate(updated);

    window.requestAnimationFrame(() => {
      if (!textareaRef.current) return;
      textareaRef.current.focus();
      const pos = replaceStart + token.length;
      textareaRef.current.setSelectionRange(pos, pos);
    });
  };

  const handleScanKeywords = () => {
    playUiClick();
    const scanned = smartFormatPlainText(safeValue, allEntries);
    commitHistoryImmediate(scanned);
    setScanDoneFlash(true);
    window.setTimeout(() => setScanDoneFlash(false), 1400);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const isMod = e.ctrlKey || e.metaKey;
    if (!isMod) return;
    const key = e.key.toLowerCase();
    if (key === "z" && !e.shiftKey) {
      e.preventDefault();
      handleUndo();
    } else if (key === "y" || (key === "z" && e.shiftKey)) {
      e.preventDefault();
      handleRedo();
    } else if (key === "b") {
      e.preventDefault();
      replaceSelection(sel => ({ next: `**${sel || "粗體"}**`, cursorOffset: sel ? undefined : 2 }));
    } else if (key === "i") {
      e.preventDefault();
      replaceSelection(sel => ({ next: `*${sel || "斜體"}*`, cursorOffset: sel ? undefined : 1 }));
    }
  };

  const toolBtnClass =
    "w-7 h-7 rounded-full hover:bg-[#bb99ff]/20 hover:text-[#bb99ff] text-mirage-600 dark:text-gray-200 flex items-center justify-center transition-colors outline-none disabled:opacity-30 shrink-0";

  return (
    <div className="flex flex-col gap-2 flex-1 min-h-0">
      {/* Complete Explicit Icon Toolbar */}
      <div className="shrink-0 flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-2xl bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 flex-wrap relative">
        <div className="flex items-center gap-0.5 flex-wrap">
          {/* Undo & Redo */}
          <button
            type="button"
            disabled={!canUndo}
            onMouseDown={e => e.preventDefault()}
            onClick={handleUndo}
            title="復原 Ctrl+Z"
            className={toolBtnClass}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 14 4 9l5-5" />
              <path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11" />
            </svg>
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onMouseDown={e => e.preventDefault()}
            onClick={handleRedo}
            title="重做 Ctrl+Y"
            className={toolBtnClass}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
              <path d="m15 14 5-5-5-5" />
              <path d="M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13" />
            </svg>
          </button>

          <div className="w-px h-4 bg-mirage-200 dark:bg-white/10 mx-1" />

          {/* Inline Text Styles */}
          <button
            type="button"
            onMouseDown={e => e.preventDefault()}
            onClick={() =>
              replaceSelection((sel, full, start) => {
                const prefix = start > 0 && full[start - 1] !== "\n" ? "\n" : "";
                return { next: `${prefix}## ${sel || "標題"}\n` };
              })
            }
            title="段落標題"
            className={cn(toolBtnClass, "text-xs font-black")}
          >
            H
          </button>
          <button
            type="button"
            onMouseDown={e => e.preventDefault()}
            onClick={() =>
              replaceSelection(sel => ({
                next: `**${sel || "粗體"}**`,
                cursorOffset: sel ? undefined : 2
              }))
            }
            title="粗體 Ctrl+B"
            className={cn(toolBtnClass, "text-xs font-black")}
          >
            B
          </button>
          <button
            type="button"
            onMouseDown={e => e.preventDefault()}
            onClick={() =>
              replaceSelection(sel => ({
                next: `*${sel || "斜體"}*`,
                cursorOffset: sel ? undefined : 1
              }))
            }
            title="斜體 Ctrl+I"
            className={cn(toolBtnClass, "text-xs italic font-serif font-bold")}
          >
            I
          </button>
          <button
            type="button"
            onMouseDown={e => e.preventDefault()}
            onClick={() =>
              replaceSelection(sel => ({
                next: `~~${sel || "刪除線"}~~`,
                cursorOffset: sel ? undefined : 2
              }))
            }
            title="刪除線"
            className={cn(toolBtnClass, "text-xs line-through font-bold")}
          >
            S
          </button>
          <button
            type="button"
            onMouseDown={e => e.preventDefault()}
            onClick={() =>
              replaceSelection(sel => ({
                next: `==${sel || "標註"}==`,
                cursorOffset: sel ? undefined : 2
              }))
            }
            title="重點螢光標註"
            className={cn(toolBtnClass, "hover:bg-amber-500/20 hover:text-amber-400")}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m9 11-6 6v3h9l3-3" />
              <path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4" />
            </svg>
          </button>
          <button
            type="button"
            onMouseDown={e => e.preventDefault()}
            onClick={() =>
              replaceSelection(sel => ({
                next: `\`${sel || "純文字"}\``,
                cursorOffset: sel ? undefined : 1
              }))
            }
            title="純文字防標記：選中字詞點此後不會被自動偵測為關鍵詞"
            className={cn(toolBtnClass, "hover:bg-rose-500/20 hover:text-rose-400")}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="9" />
              <line x1="5.6" y1="5.6" x2="18.4" y2="18.4" />
            </svg>
          </button>

          <div className="w-px h-4 bg-mirage-200 dark:bg-white/10 mx-1" />

          {/* Quote Block (Always Available) */}
          <button
            type="button"
            onMouseDown={e => e.preventDefault()}
            onClick={() =>
              replaceSelection((sel, full, start) => {
                const prefix = start > 0 && full[start - 1] !== "\n" ? "\n" : "";
                const body = (sel || "引言或背景描述").replace(/\n/g, "\n> ");
                return { next: `${prefix}> ${body}\n` };
              })
            }
            title="引言區塊"
            className={toolBtnClass}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V20c0 1 0 1 1 1z" />
              <path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z" />
            </svg>
          </button>

          {/* Rich Mode Block Tools */}
          {mode !== "journal" && (
            <>
              <button
                type="button"
                onMouseDown={e => e.preventDefault()}
                onClick={() =>
                  replaceSelection((sel, full, start) => {
                    const prefix = start > 0 && full[start - 1] !== "\n" ? "\n" : "";
                    return { next: `${prefix}【${sel || "能力名稱"}】\n效果說明\n` };
                  })
                }
                title="能力方塊：建立帶標題的獨立效果卡片"
                className={toolBtnClass}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="4" width="18" height="16" rx="3" />
                  <path d="M7 9h6" />
                  <path d="M7 13h10" />
                  <path d="M7 16h7" />
                </svg>
              </button>

              <button
                type="button"
                onMouseDown={e => e.preventDefault()}
                onClick={() =>
                  replaceSelection((sel, full, start) => {
                    const prefix = start > 0 && full[start - 1] !== "\n" ? "\n" : "";
                    return { next: `${prefix}::: 重點說明\n${sel || "重點規則內容"}\n:::\n` };
                  })
                }
                title="重點提示框"
                className={toolBtnClass}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 2L2 7l10 5 10-5-10-5z" />
                  <path d="M2 17l10 5 10-5" />
                  <path d="M2 12l10 5 10-5" />
                </svg>
              </button>

              <button
                type="button"
                onMouseDown={e => e.preventDefault()}
                onClick={() =>
                  replaceSelection((sel, full, start) => {
                    const prefix = start > 0 && full[start - 1] !== "\n" ? "\n" : "";
                    return { next: `${prefix}@@${sel || "需同調"}\n` };
                  })
                }
                title="條件標籤膠囊：如前置條件、需同調"
                className={cn(toolBtnClass, "hover:bg-amber-500/20 hover:text-amber-400")}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
                  <line x1="7" y1="7" x2="7.01" y2="7" />
                </svg>
              </button>

              <button
                type="button"
                onMouseDown={e => e.preventDefault()}
                onClick={() =>
                  replaceSelection((sel, full, start) => {
                    const prefix = start > 0 && full[start - 1] !== "\n" ? "\n" : "";
                    return { next: `${prefix}+++ 延伸說明\n${sel || "可折疊的詳細內容"}\n+++\n` };
                  })
                }
                title="折疊延伸區塊"
                className={toolBtnClass}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="4" width="18" height="6" rx="3" />
                  <path d="m9 15 3 3 3-3" />
                </svg>
              </button>

              <button
                type="button"
                onMouseDown={e => e.preventDefault()}
                onClick={() =>
                  replaceSelection((sel, full, start) => {
                    const prefix = start > 0 && full[start - 1] !== "\n" ? "\n" : "";
                    if (sel.trim()) {
                      return { next: `${prefix}${convertPlainLinesToTable(sel)}\n` };
                    }
                    return {
                      next: `${prefix}| 項目 | 效果 | 備註 |\n| --- | --- | --- |\n| 選項一 | 說明 | 備註 |\n`
                    };
                  })
                }
                title="表格：直接插入表格或將選取文字轉為表格"
                className={toolBtnClass}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="4" width="18" height="16" rx="3" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                  <line x1="10" y1="4" x2="10" y2="20" />
                </svg>
              </button>
            </>
          )}

          {/* Bullet List, Checklist & Divider */}
          <button
            type="button"
            onMouseDown={e => e.preventDefault()}
            onClick={() =>
              replaceSelection((sel, full, start) => {
                const prefix = start > 0 && full[start - 1] !== "\n" ? "\n" : "";
                return { next: `${prefix}• ${sel || "項目內容"}\n` };
              })
            }
            title="項目清單"
            className={toolBtnClass}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="8" y1="6" x2="21" y2="6" />
              <line x1="8" y1="12" x2="21" y2="12" />
              <line x1="8" y1="18" x2="21" y2="18" />
              <circle cx="4" cy="6" r="1" fill="currentColor" />
              <circle cx="4" cy="12" r="1" fill="currentColor" />
              <circle cx="4" cy="18" r="1" fill="currentColor" />
            </svg>
          </button>

          <button
            type="button"
            onMouseDown={e => e.preventDefault()}
            onClick={() =>
              replaceSelection((sel, full, start) => {
                const prefix = start > 0 && full[start - 1] !== "\n" ? "\n" : "";
                return { next: `${prefix}- [ ] ${sel || "待辦事項"}\n` };
              })
            }
            title="待辦核取方塊"
            className={cn(toolBtnClass, "hover:bg-emerald-500/20 hover:text-emerald-400")}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m3 17 2 2 4-4" />
              <path d="m3 7 2 2 4-4" />
              <line x1="13" y1="6" x2="21" y2="6" />
              <line x1="13" y1="12" x2="21" y2="12" />
              <line x1="13" y1="18" x2="21" y2="18" />
            </svg>
          </button>

          <button
            type="button"
            onMouseDown={e => e.preventDefault()}
            onClick={() =>
              replaceSelection((_, full, start) => {
                const prefix = start > 0 && full[start - 1] !== "\n" ? "\n" : "";
                return { next: `${prefix}---\n` };
              })
            }
            title="分隔線"
            className={toolBtnClass}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
              <line x1="4" y1="12" x2="20" y2="12" />
            </svg>
          </button>
        </div>

        {/* Right Controls: Auto-Glossary Switch, Manual Scan, Keyword Bar, Glossary Manager & Guide */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onMouseDown={e => e.preventDefault()}
            onClick={() => {
              playUiClick();
              setAutoGlossary(!autoGlossary);
            }}
            title={
              autoGlossary
                ? "目前開啟自動偵測詞庫，點擊改為僅顯示手動標記的關鍵詞"
                : "目前僅顯示手動插入的關鍵詞，點擊開啟自動偵測詞庫"
            }
            className={cn(
              "h-7 px-2.5 rounded-full text-[11px] font-black border flex items-center gap-1 transition-all outline-none",
              autoGlossary
                ? "bg-[#9c81d8]/20 text-[#7c3aed] dark:text-[#bb99ff] border-[#bb99ff]/45"
                : "bg-mirage-100 dark:bg-mirage-950 text-mirage-400 border-mirage-200 dark:border-mirage-800"
            )}
          >
            <span
              className={cn(
                "w-1.5 h-1.5 rounded-full shrink-0",
                autoGlossary ? "bg-[#bb99ff]" : "bg-mirage-400"
              )}
            />
            <span>{autoGlossary ? "自動詞庫" : "手動詞庫"}</span>
          </button>

          <button
            type="button"
            onMouseDown={e => e.preventDefault()}
            onClick={handleScanKeywords}
            title="掃描內文並將符合詞庫的字詞標記為明確關鍵詞"
            className={cn(
              "h-7 px-2.5 rounded-full text-[11px] font-black border flex items-center gap-1 transition-all outline-none",
              scanDoneFlash
                ? "bg-emerald-500 text-slate-950 border-emerald-400"
                : "bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-600 dark:text-emerald-300 border-emerald-400/40"
            )}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
              <path d="m12 3-1.9 5.8L4 11l6.1 2.2L12 19l1.9-5.8L20 11l-6.1-2.2L12 3z" />
            </svg>
            <span>{scanDoneFlash ? "已標記" : "掃描詞庫"}</span>
          </button>

          <button
            type="button"
            onMouseDown={e => e.preventDefault()}
            onClick={() => {
              playUiClick();
              setKeywordBarOpen(p => !p);
            }}
            title="展開或收合快速關鍵詞列"
            className={cn(
              "h-7 px-2.5 rounded-full text-[11px] font-black border flex items-center gap-1 transition-colors outline-none",
              keywordBarOpen
                ? "bg-amber-500/20 text-amber-600 dark:text-amber-300 border-amber-400/40"
                : "bg-mirage-50 dark:bg-mirage-950 text-mirage-400 border-transparent hover:text-white"
            )}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
            </svg>
            {!compact && <span>關鍵詞</span>}
          </button>

          {onOpenGlossary && (
            <button
              type="button"
              onClick={() => {
                playUiClick();
                onOpenGlossary();
              }}
              title="管理房間詞庫"
              className="w-7 h-7 rounded-full bg-[#9c81d8]/20 hover:bg-[#9c81d8]/35 text-[#7c3aed] dark:text-[#bb99ff] flex items-center justify-center transition-colors outline-none"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
              </svg>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              playUiClick();
              setHelpOpen(p => !p);
            }}
            title="完整按鈕與排版說明"
            className={cn(
              "w-7 h-7 rounded-full flex items-center justify-center transition-colors outline-none",
              helpOpen ? "bg-[#bb99ff] text-slate-950" : "text-mirage-400 hover:text-[#bb99ff]"
            )}
          >
            <QuestionMarkCircledIcon className="size-3.5" />
          </button>
        </div>

        {helpOpen && (
          <div className="absolute right-2 top-full mt-1.5 z-40 w-72 p-3.5 rounded-2xl bg-[#25293b] text-gray-200 border border-white/15 shadow-2xl text-[11px] leading-relaxed flex flex-col gap-1.5">
            <div className="font-black text-[#bb99ff] border-b border-white/10 pb-1">排版按鈕與快捷鍵</div>
            <div><strong className="text-white">快捷鍵</strong>：Ctrl+Z 復原、Ctrl+Y 重做、Ctrl+B 粗體、Ctrl+I 斜體。</div>
            <div><strong className="text-white">區塊工具</strong>：全部透過上方圖標插入，包含引言、能力方塊、重點提示框、條件標籤、折疊延伸、表格、清單與待辦。</div>
            <div><strong className="text-white">詞庫控制</strong>：切換「自動詞庫 / 手動詞庫」決定是否自動掃描；若只想排除單一字詞，選取該詞後點「純文字防標記」圓圈斜線鈕即可。</div>
          </div>
        )}
      </div>

      {/* Zero-Blocking Keyword Chip Rail */}
      {keywordBarOpen && (
        <div className="shrink-0 flex flex-col gap-1.5 px-2.5 py-2 rounded-2xl bg-mirage-100/70 dark:bg-mirage-900/70 border border-mirage-200/80 dark:border-mirage-800">
          <div className="flex items-center gap-1.5 flex-wrap">
            <input
              type="text"
              value={keywordSearch}
              onChange={e => setKeywordSearch(e.target.value)}
              placeholder="搜尋詞彙..."
              className="w-24 h-6 rounded-full bg-white dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 px-2.5 text-[11px] font-bold outline-none focus:border-amber-400"
            />
            {KEYWORD_CAT_TABS.map(cat => (
              <button
                key={cat.id}
                type="button"
                onMouseDown={e => e.preventDefault()}
                onClick={() => {
                  playUiClick();
                  setKeywordCat(cat.id);
                }}
                className={cn(
                  "px-2.5 h-6 rounded-full text-[10.5px] font-bold border transition-colors outline-none shrink-0",
                  keywordCat === cat.id
                    ? "bg-[#bb99ff] text-slate-950 border-[#bb99ff]"
                    : "bg-white dark:bg-mirage-950 text-mirage-500 border-transparent hover:text-mirage-900 dark:hover:text-white"
                )}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div
            ref={chipMarqueeRef}
            onMouseEnter={() => {
              isChipHoverRef.current = true;
            }}
            onMouseLeave={() => {
              isChipHoverRef.current = false;
            }}
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5"
          >
            {filteredChips.length === 0 ? (
              <span className="text-[10.5px] font-bold text-mirage-400 px-1">查無詞彙</span>
            ) : (
              filteredChips.map(entry => (
                <button
                  key={entry.id}
                  type="button"
                  onMouseDown={e => e.preventDefault()}
                  onClick={() => handleInsertKeywordChip(entry)}
                  title={entry.summary || entry.term}
                  className="px-2.5 py-0.5 rounded-full bg-amber-500/15 hover:bg-amber-500/30 text-amber-600 dark:text-amber-300 border border-amber-400/35 text-[11px] font-black shrink-0 transition-colors outline-none"
                >
                  +[{entry.term}]
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Main Textarea */}
      <textarea
        ref={textareaRef}
        value={safeValue}
        onChange={handleTypingChange}
        onKeyDown={handleKeyDown}
        style={textareaStyle}
        placeholder={placeholder}
        className={cn(
          "flex-1 min-h-0 w-full rounded-2xl bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 p-3.5 text-sm leading-relaxed outline-none resize-none editor-scrollbar [scrollbar-gutter:stable] select-text",
          textareaClassName
        )}
      />
    </div>
  );
}