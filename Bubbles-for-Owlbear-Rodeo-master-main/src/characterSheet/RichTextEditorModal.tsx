// File: src/characterSheet/RichTextEditorModal.tsx
import { useEffect, useState } from "react";
import OBR from "@owlbear-rodeo/sdk";
import { CheckIcon, Cross2Icon } from "@radix-ui/react-icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { RichTextCanvasEditor, RichTextRenderer } from "./RichTextSystem";
import GlossaryManagerModal from "./GlossaryManagerModal";

export const RICH_TEXT_MODAL_ID = "com.yourname.character-sheet-extension/richtext-editor";
const RICH_TEXT_CHANNEL_NAME = "obr_sheet_richtext_v1";

function playUiClick() {
  try {
    const audio = new Audio("/click.mp3");
    audio.volume = 0.15;
    audio.play().catch(() => {});
  } catch {
    // Ignore audio playback restrictions
  }
}

// Open the rich text editor as a wide independent OBR modal and return edited text to the caller
export async function openRichTextEditorModal(options: {
  title: string;
  initialValue: string;
  onSave: (nextValue: string) => void;
}) {
  playUiClick();
  const sessionId = `rt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const initKey = `obr_rt_init_${sessionId}`;
  const resultKey = `obr_rt_res_${sessionId}`;

  // Prune any orphaned rich-text session keys older than 30 minutes
  try {
    const now = Date.now();
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (!k || (!k.startsWith("obr_rt_init_") && !k.startsWith("obr_rt_res_"))) continue;
      const raw = localStorage.getItem(k);
      if (!raw) continue;
      try {
        const p = JSON.parse(raw);
        if (typeof p?.ts === "number" && now - p.ts > 30 * 60 * 1000) {
          localStorage.removeItem(k);
        }
      } catch {
        localStorage.removeItem(k);
      }
    }
    localStorage.setItem(
      initKey,
      JSON.stringify({
        title: options.title,
        initialValue: options.initialValue || "",
        ts: now
      })
    );
  } catch {
    // Ignore storage quota errors
  }

  let finished = false;
  let channel: BroadcastChannel | null = null;
  let safetyTimer: ReturnType<typeof setTimeout> | null = null;

  const cleanup = () => {
    if (finished) return;
    finished = true;
    if (safetyTimer) {
      clearTimeout(safetyTimer);
      safetyTimer = null;
    }
    try {
      channel?.close();
    } catch {
      // Ignore close error
    }
    window.removeEventListener("storage", onStorage);
    try {
      localStorage.removeItem(initKey);
      localStorage.removeItem(resultKey);
    } catch {
      // Ignore cleanup error
    }
  };
  safetyTimer = setTimeout(cleanup, 15 * 60 * 1000);

  const applyValue = (val: string) => {
    if (finished) return;
    cleanup();
    options.onSave(val);
  };

  const onStorage = (e: StorageEvent) => {
    if (e.key !== resultKey || !e.newValue) return;
    try {
      const payload = JSON.parse(e.newValue);
      if (payload?.type === "save" && typeof payload.value === "string") {
        applyValue(payload.value);
      } else if (payload?.type === "close") {
        cleanup();
      }
    } catch {
      // Ignore parse error
    }
  };

  if (typeof BroadcastChannel !== "undefined") {
    channel = new BroadcastChannel(RICH_TEXT_CHANNEL_NAME);
    channel.onmessage = ev => {
      const msg = ev.data;
      if (!msg || msg.sessionId !== sessionId) return;
      if (msg.type === "save" && typeof msg.value === "string") {
        applyValue(msg.value);
      } else if (msg.type === "close") {
        cleanup();
      }
    };
  }
  window.addEventListener("storage", onStorage);

  const [vw, vh] = await Promise.all([
    OBR.viewport.getWidth().catch(() => 1040),
    OBR.viewport.getHeight().catch(() => 680)
  ]);
  const width = Math.min(980, Math.max(720, Math.floor((vw || 1040) * 0.86)));
  const height = Math.min(680, Math.max(500, Math.floor((vh || 680) * 0.84)));

  const modalUrl = new URL(window.location.href);
  modalUrl.search = "";
  modalUrl.searchParams.set("richTextSession", sessionId);

  await OBR.modal.open({
    id: RICH_TEXT_MODAL_ID,
    url: `${modalUrl.pathname}${modalUrl.search}`,
    width,
    height,
    fullScreen: false
  });
}

// Compact trigger button placed next to description fields or preview bars
export function RichTextEditTrigger({
  onClick,
  label = "排版",
  className
}: {
  onClick: () => void;
  label?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => {
        playUiClick();
        onClick();
      }}
      className={cn(
        "inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-[#bb99ff]/15 hover:bg-[#bb99ff]/30 text-[#7c3aed] dark:text-[#d8b4fe] border border-[#bb99ff]/35 transition-colors outline-none shrink-0",
        className
      )}
    >
      <svg
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
      </svg>
      <span>{label}</span>
    </button>
  );
}

export default function RichTextEditorModal({
  title = "說明排版編輯",
  initialValue = "",
  standalone = false,
  sessionId,
  onSave,
  onClose
}: {
  title?: string;
  initialValue?: string;
  standalone?: boolean;
  sessionId?: string | null;
  onSave?: (nextValue: string) => void;
  onClose?: () => void;
}) {
  const [resolvedTitle, setResolvedTitle] = useState<string>(title);
  const [text, setText] = useState<string>(initialValue || "");
  const [glossaryOpen, setGlossaryOpen] = useState<boolean>(false);

  // Hydrate initial draft when launched as a standalone OBR modal
  useEffect(() => {
    if (!standalone || !sessionId) return;
    try {
      const raw = localStorage.getItem(`obr_rt_init_${sessionId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed.title === "string") setResolvedTitle(parsed.title);
        if (typeof parsed.initialValue === "string") setText(parsed.initialValue);
      }
    } catch {
      // Ignore storage read errors
    }
  }, [standalone, sessionId]);

  const emitStandaloneMessage = (type: "save" | "close", value?: string) => {
    if (!sessionId) return;
    const payload = { type, sessionId, value, ts: Date.now() };
    try {
      if (typeof BroadcastChannel !== "undefined") {
        const ch = new BroadcastChannel(RICH_TEXT_CHANNEL_NAME);
        ch.postMessage(payload);
        ch.close();
      }
    } catch {
      // Ignore broadcast errors
    }
    try {
      localStorage.setItem(`obr_rt_res_${sessionId}`, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }
  };

  const handleApply = () => {
    playUiClick();
    if (standalone) {
      emitStandaloneMessage("save", text);
      OBR.modal.close(RICH_TEXT_MODAL_ID);
      return;
    }
    onSave?.(text);
    onClose?.();
  };

  const handleCancel = () => {
    playUiClick();
    if (standalone) {
      emitStandaloneMessage("close");
      OBR.modal.close(RICH_TEXT_MODAL_ID);
      return;
    }
    onClose?.();
  };

  return (
    <div
      onClick={e => e.stopPropagation()}
      className="fixed inset-0 z-[550] flex flex-col bg-mirage-50 dark:bg-mirage-950 text-mirage-900 dark:text-mirage-50 font-sans overflow-hidden animate-in fade-in duration-150"
    >
      {/* Top Header Bar */}
      <div className="shrink-0 px-4 py-2.5 bg-white dark:bg-mirage-900 border-b border-mirage-200 dark:border-mirage-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h3 className="text-sm font-black truncate">{resolvedTitle}</h3>
          <span className="text-[11px] font-mono font-bold text-mirage-400 shrink-0">
            {text.length} 字
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            style={{ backgroundColor: "#bb99ff", color: "#0f172a" }}
            onClick={handleApply}
            className="h-8 px-4 rounded-full text-xs font-black border-none"
          >
            <CheckIcon className="size-3.5 mr-1" /> 套用
          </Button>
          <button
            type="button"
            onClick={handleCancel}
            aria-label="關閉"
            className="w-8 h-8 rounded-full bg-mirage-100 dark:bg-mirage-800 hover:bg-rose-500 hover:text-white flex items-center justify-center transition-colors outline-none"
          >
            <Cross2Icon className="size-4" />
          </button>
        </div>
      </div>

      {/* Wide Dual-Pane Workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-12 divide-x divide-mirage-200 dark:divide-mirage-800 overflow-hidden">
        <div className="col-span-7 h-full min-h-0 flex flex-col p-3 overflow-hidden">
          <RichTextCanvasEditor
            value={text}
            onChange={setText}
            mode="rich"
            onOpenGlossary={() => setGlossaryOpen(true)}
            placeholder="輸入規則與能力說明，點擊上方關鍵詞可直接插入游標處..."
          />
        </div>

        <div className="col-span-5 h-full min-h-0 flex flex-col p-3 bg-mirage-100/35 dark:bg-black/20 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto editor-scrollbar [scrollbar-gutter:stable] rounded-2xl bg-white dark:bg-[#2d3143] border border-mirage-200 dark:border-white/15 p-4 shadow-inner">
            <RichTextRenderer content={text} emptyText="即時預覽將顯示於此..." />
          </div>
        </div>
      </div>

      {glossaryOpen && <GlossaryManagerModal onClose={() => setGlossaryOpen(false)} />}
    </div>
  );
}