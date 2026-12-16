import React, { useEffect, useLayoutEffect, useState, useRef } from "react";
import { createPortal } from "react-dom";
import OBR from "@owlbear-rodeo/sdk";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectGroup, SelectLabel, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  TrashIcon,
  Pencil1Icon,
  DragHandleDots2Icon,
  Link2Icon,
  Cross2Icon,
  EyeOpenIcon,
  EyeClosedIcon
} from "@radix-ui/react-icons";
import { cn } from "@/lib/utils";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { rollDice } from "./diceLink";
import { getAbilityModifier, formatModifier } from "@/dndCalculations";
import {
  ALL_ACTION_TYPES,
  DAMAGE_TYPES,
  COMBAT_MASTERIES,
  ABILITY_NAMES,
  SKILLS_INFO,
  CONDITIONS_2024,
  WEAPON_CATEGORIES,
  SPELL_SCHOOLS,
  AOE_SHAPES,
  SPELL_CASTING_TIME_LABELS
} from "@/constants/dndSettings";
import { CroppedImage, LightboxOverlay, AdaptiveItemDetailHeader } from "./ImageCropper";
import { EmbersEffectPicker } from "./EmbersEffectPicker";
import { RichTextRenderer, stripRichTextFormatting } from "./RichTextSystem";
import { GLOSSARY_MODAL_ID } from "./GlossaryManagerModal";
import {
  CustomAction,
  CustomSpell,
  PassiveBonusRule,
  FormSwitchConfig,
  SpellPrepLimitConfig,
  ActionSubMode,
  StatusMechanicalEffects
} from "@/metadataHelpers/TokenType";
import {
  readChunkedMetadataValue,
  writeChunkedMetadataValue
} from "@/metadataHelpers/metadataHelpers";
export const HitBadgeIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="9" />
    <line x1="12" y1="2" x2="12" y2="6" />
    <line x1="12" y1="18" x2="12" y2="22" />
    <line x1="2" y1="12" x2="6" y2="12" />
    <line x1="18" y1="12" x2="22" y2="12" />
  </svg>
);

export const DamageBadgeIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z" />
  </svg>
);

export const HealBadgeIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 5v14" />
    <path d="M5 12h14" />
  </svg>
);

export const ShieldBadgeIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
  </svg>
);
export const EyeVisionIcon = ({ className = "size-3" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

export const SpeedBootIcon = ({ className = "size-3" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z" />
  </svg>
);

export const ResistShieldIcon = ({ className = "size-3" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);

export const VulnerableCrackIcon = ({ className = "size-3" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    <path d="m12 7-2 5 4 2-2 5" />
  </svg>
);

export const CardPreviewIcon = ({ className = "size-3.5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4" width="18" height="16" rx="3" />
    <line x1="7" y1="9" x2="17" y2="9" />
    <line x1="7" y1="14" x2="13" y2="14" />
  </svg>
);

export const ModalPreviewIcon = ({ className = "size-3.5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="4" y="3" width="16" height="18" rx="3" />
    <rect x="7" y="6" width="10" height="5" rx="1" />
    <line x1="7" y1="15" x2="17" y2="15" />
    <line x1="7" y1="18" x2="14" y2="18" />
  </svg>
);

export const MorphIcon = ({ className = "size-3" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3z" />
  </svg>
);
export const ImmunityStarIcon = ({ className = "size-3" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    <circle cx="12" cy="11" r="2.5" />
  </svg>
);

export const ConditionBanIcon = ({ className = "size-3" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="9" />
    <line x1="5.6" y1="5.6" x2="18.4" y2="18.4" />
  </svg>
);

export const LanguageBubbleIcon = ({ className = "size-3" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
  </svg>
);

export const SettingsSliderIcon = ({ className = "size-3.5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="4" y1="21" x2="4" y2="14" />
    <line x1="4" y1="10" x2="4" y2="3" />
    <line x1="12" y1="21" x2="12" y2="12" />
    <line x1="12" y1="8" x2="12" y2="3" />
    <line x1="20" y1="21" x2="20" y2="16" />
    <line x1="20" y1="12" x2="20" y2="3" />
    <line x1="1" y1="14" x2="7" y2="14" />
    <line x1="9" y1="8" x2="15" y2="8" />
    <line x1="17" y1="16" x2="23" y2="16" />
  </svg>
);

// Viewport-safe portal tooltip card that measures real dimensions and clamps inside screen bounds
export function FloatingHoverCard({
  children,
  content,
  className,
  cardWidth = 230
}: {
  children: React.ReactNode;
  content: React.ReactNode;
  className?: string;
  cardWidth?: number;
}) {
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; ready: boolean }>({
    top: 0,
    left: 0,
    ready: false
  });

  const clampAndPosition = () => {
    const triggerEl = triggerRef.current;
    if (!triggerEl) return;
    const triggerRect = triggerEl.getBoundingClientRect();
    const pad = 8;
    const gap = 8;

    const cardRect = cardRef.current?.getBoundingClientRect();
    const width = cardRect?.width || Math.min(cardWidth, window.innerWidth - pad * 2);
    const height = cardRect?.height || 160;

    let left = triggerRect.left + triggerRect.width / 2 - width / 2;
    if (left < pad) left = pad;
    if (left + width > window.innerWidth - pad) {
      left = Math.max(pad, window.innerWidth - width - pad);
    }

    const spaceBelow = window.innerHeight - triggerRect.bottom - pad;
    const spaceAbove = triggerRect.top - pad;
    let top: number;

    if (spaceBelow >= height + gap) {
      top = triggerRect.bottom + gap;
    } else if (spaceAbove >= height + gap) {
      top = triggerRect.top - height - gap;
    } else if (spaceAbove > spaceBelow) {
      top = Math.max(pad, triggerRect.top - height - gap);
    } else {
      top = Math.min(window.innerHeight - height - pad, triggerRect.bottom + gap);
    }

    top = Math.max(pad, Math.min(top, Math.max(pad, window.innerHeight - height - pad)));
    setCoords({ top, left, ready: true });
  };

  useLayoutEffect(() => {
    if (!visible) return;
    clampAndPosition();
  }, [visible, content, cardWidth]);

  const handleEnter = () => {
    setCoords((prev) => ({ ...prev, ready: false }));
    setVisible(true);
  };

  return (
    <div
      ref={triggerRef}
      onMouseEnter={handleEnter}
      onMouseLeave={() => setVisible(false)}
      className={cn("inline-flex items-center", className)}
    >
      {children}
      {visible &&
        content &&
        createPortal(
          <div
            ref={cardRef}
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              width: Math.min(cardWidth, window.innerWidth - 16),
              visibility: coords.ready ? "visible" : "hidden"
            }}
            className="z-[99999] pointer-events-none rounded-2xl bg-[#2d3143] text-gray-100 border border-white/15 shadow-2xl p-3 text-xs leading-relaxed max-h-[75vh] overflow-y-auto editor-scrollbar"
          >
            {content}
          </div>,
          document.body
        )}
    </div>
  );
}
// Normalize single legacy formConfig into an array of forms
export function getActionForms(act: Partial<CustomAction>): FormSwitchConfig[] {
  if (Array.isArray(act.formConfigs) && act.formConfigs.length > 0) {
    return act.formConfigs;
  }
  if (act.formConfig) {
    return [
      {
        id: act.formConfig.id || "default-form",
        formName: act.formConfig.formName || act.name || "預設型態",
        ...act.formConfig
      }
    ];
  }
  return [];
}

export function getActiveFormConfig(act: Partial<CustomAction>): FormSwitchConfig | null {
  if (!act.hasFormSwitch || !act.isFormActive) return null;
  const forms = getActionForms(act);
  if (forms.length === 0) return null;
  if (act.activeFormId) {
    const matched = forms.find(f => f.id === act.activeFormId);
    if (matched) return matched;
  }
  return forms[0];
}
export type UnifiedRestMode =
  | "short_full"
  | "long_full"
  | "short_partial_long_full"
  | "long_partial"
  | "manual";

export interface RestRecoveryFields {
  restType?: "short" | "long" | "none";
  shortRestRecovery?: "full" | "half" | "one" | "custom" | "none";
  shortRestRecoveryAmount?: number;
  longRestRecovery?: "full" | "custom" | "dice" | "none";
  longRestRecoveryAmount?: string;
}

export const UNIFIED_REST_MODE_OPTIONS: Array<{ value: UnifiedRestMode; label: string }> = [
  { value: "short_full", label: "短休與長休全滿" },
  { value: "long_full", label: "僅長休全滿" },
  { value: "short_partial_long_full", label: "短休回指定次數・長休全滿" },
  { value: "long_partial", label: "長休回指定次數或骰數" },
  { value: "manual", label: "手動管理・與長短休無關" }
];

// Map legacy or new rest recovery fields into one of the five unified modes
export function getUnifiedRestMode(item: RestRecoveryFields): UnifiedRestMode {
  if (item.restType === "none") return "manual";
  if (item.restType === "short") return "short_full";
  if (item.longRestRecovery === "custom" || item.longRestRecovery === "dice") {
    return "long_partial";
  }
  if (
    item.shortRestRecovery === "one" ||
    item.shortRestRecovery === "half" ||
    item.shortRestRecovery === "custom"
  ) {
    return "short_partial_long_full";
  }
  return "long_full";
}

// Build normalized recovery fields when the user picks a unified mode
export function buildRestFieldsForMode(
  mode: UnifiedRestMode,
  prev?: RestRecoveryFields
): RestRecoveryFields {
  if (mode === "short_full") {
    return {
      restType: "short",
      shortRestRecovery: "full",
      shortRestRecoveryAmount: undefined,
      longRestRecovery: "full",
      longRestRecoveryAmount: undefined
    };
  }
  if (mode === "long_full") {
    return {
      restType: "long",
      shortRestRecovery: "none",
      shortRestRecoveryAmount: undefined,
      longRestRecovery: "full",
      longRestRecoveryAmount: undefined
    };
  }
  if (mode === "short_partial_long_full") {
    return {
      restType: "long",
      shortRestRecovery: "custom",
      shortRestRecoveryAmount: Math.max(1, Number(prev?.shortRestRecoveryAmount) || 1),
      longRestRecovery: "full",
      longRestRecoveryAmount: undefined
    };
  }
  if (mode === "long_partial") {
    return {
      restType: "long",
      shortRestRecovery: "none",
      shortRestRecoveryAmount: undefined,
      longRestRecovery: "custom",
      longRestRecoveryAmount: (prev?.longRestRecoveryAmount || "").trim() || "1"
    };
  }
  return {
    restType: "none",
    shortRestRecovery: "none",
    shortRestRecoveryAmount: undefined,
    longRestRecovery: "none",
    longRestRecoveryAmount: undefined
  };
}

// Evaluate integer or simple dice expression such as "1", "2", or "1d6+1"
export function evaluateRecoveryExpression(expr: string | number | undefined): number {
  if (typeof expr === "number") return Math.max(0, Math.floor(expr));
  const raw = String(expr || "1").replace(/\s+/g, "").toLowerCase();
  if (!raw) return 1;
  const tokens = raw.match(/[+-]?[^+-]+/g) || [];
  let total = 0;
  for (const tk of tokens) {
    const sign = tk.startsWith("-") ? -1 : 1;
    const body = tk.replace(/^[+-]/, "");
    const m = body.match(/^(\d*)d(\d+)$/);
    if (m) {
      const count = m[1] ? parseInt(m[1], 10) : 1;
      const sides = parseInt(m[2], 10) || 6;
      for (let i = 0; i < count; i++) {
        total += sign * (Math.floor(Math.random() * sides) + 1);
      }
    } else {
      const num = parseInt(body, 10);
      if (!isNaN(num)) total += sign * num;
    }
  }
  return Math.max(0, total);
}

// Compute updated charge count after a short or long rest
export function computeRestoredCharge(
  item: RestRecoveryFields,
  currentVal: number,
  maxVal: number,
  restKind: "short" | "long"
): number {
  const safeMax = Math.max(0, maxVal);
  const safeCur = Math.max(0, currentVal);
  const mode = getUnifiedRestMode(item);

  if (mode === "manual") return safeCur;
  if (restKind === "short") {
    if (mode === "short_full") return safeMax;
    if (mode === "short_partial_long_full") {
      const gain =
        item.shortRestRecovery === "half"
          ? Math.max(1, Math.floor(safeMax / 2))
          : Math.max(1, Number(item.shortRestRecoveryAmount) || 1);
      return safeMax > 0 ? Math.min(safeMax, safeCur + gain) : safeCur + gain;
    }
    return safeCur;
  }

  if (mode === "short_full" || mode === "long_full" || mode === "short_partial_long_full") {
    return safeMax;
  }
  if (mode === "long_partial") {
    const gain = evaluateRecoveryExpression(item.longRestRecoveryAmount || "1");
    return safeMax > 0 ? Math.min(safeMax, safeCur + gain) : safeCur + gain;
  }
  return safeCur;
}

export function getRestShortBadge(item: RestRecoveryFields, compact = false): string {
  const mode = getUnifiedRestMode(item);
  if (mode === "manual") return "手動";
  if (mode === "short_full") return compact ? "短" : "短休";
  if (mode === "long_full") return compact ? "長" : "長休";
  if (mode === "short_partial_long_full") {
    if (item.shortRestRecovery === "half") return compact ? "短半/長" : "短休回半";
    const amt = Math.max(1, Number(item.shortRestRecoveryAmount) || 1);
    return compact ? `短+${amt}/長` : `短休+${amt}`;
  }
  const expr = (item.longRestRecoveryAmount || "1").trim() || "1";
  return compact ? `長+${expr}` : `長休+${expr}`;
}

export function getRestFullLabel(item: RestRecoveryFields): string {
  const mode = getUnifiedRestMode(item);
  if (mode === "manual") return "手動管理・與長短休無關";
  if (mode === "short_full") return "短休與長休全滿";
  if (mode === "long_full") return "僅長休全滿";
  if (mode === "short_partial_long_full") {
    if (item.shortRestRecovery === "half") return "短休回復一半・長休全滿";
    const amt = Math.max(1, Number(item.shortRestRecoveryAmount) || 1);
    return `短休回復 ${amt} 次・長休全滿`;
  }
  const expr = (item.longRestRecoveryAmount || "1").trim() || "1";
  return `長休回復 ${expr} 次`;
}
export function playClickSound() {
  try { const audio = new Audio('/click.mp3'); audio.volume = 0.15; audio.play().catch(() => { }); } catch (e) { }
}

export function playLevelUpSound() {
  try {
    const audio = new Audio('/levelup.mp3');
    audio.volume = 0.1;
    audio.play().catch(() => { });
  } catch (e) { }
}

export function playHealingSound() {
  try {
    const audio = new Audio('/healing.mp3');
    audio.volume = 0.25;
    audio.play().catch(() => { });
  } catch (e) { }
}

export function playChangingSound() {
  try {
    const audio = new Audio('/changing.mp3');
    audio.volume = 0.25;
    audio.play().catch(() => { });
  } catch (e) { }
}
export function playRememberSound() {
  try {
    const audio = new Audio("/remember.mp3");
    audio.volume = 0.25;
    audio.play().catch(() => {});
  } catch (e) {}
}

export function playRemoveSound() {
  try {
    const audio = new Audio("/remove.mp3");
    audio.volume = 0.25;
    audio.play().catch(() => {});
  } catch (e) {}
}
export function playRippingSound() {
  try {
    const audio = new Audio("/ripping.mp3");
    audio.volume = 0.25;
    audio.play().catch(() => {});
  } catch (e) {}
}
export function playFailToCastSound() {
  try {
    const audio = new Audio("/failtocast.mp3");
    audio.volume = 0.28;
    audio.play().catch(() => {});
  } catch (e) {}
}

export function getShortCastingLabel(castingTime?: string): string {
  const map: Record<string, string> = {
    action: "主要",
    bonus_action: "附贈",
    reaction: "反應",
    "1 minute": "1分",
    "10 minutes": "10分",
    "1 hour": "1時"
  };
  return map[castingTime || "action"] || "動作";
}
export const WandSparkIcon = ({ className = "size-3" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M15 4V2" />
    <path d="M15 16v-2" />
    <path d="M8 9h2" />
    <path d="M20 9h2" />
    <path d="M17.8 11.8 19 13" />
    <path d="M15 9h.01" />
    <path d="M17.8 6.2 19 5" />
    <path d="m3 21 9-9" />
    <path d="M12.2 6.2 11 5" />
  </svg>
);

export const ConcentrationIcon = ({ className = "size-3" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

export const RangeTargetIcon = ({ className = "size-3" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="4" />
  </svg>
);
export const BookOpenIcon = ({ className = "size-3.5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
    <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
  </svg>
);

export const SearchMagnifyIcon = ({ className = "size-3.5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="7" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
);

export const SparklesStarIcon = ({ className = "size-3" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
  </svg>
);

export const LoadoutPresetIcon = ({ className = "size-3.5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4" width="18" height="4" rx="1.5" />
    <rect x="3" y="10" width="18" height="4" rx="1.5" />
    <rect x="3" y="16" width="12" height="4" rx="1.5" />
  </svg>
);

export interface SpellVisualTheme {
  id: string;
  label: string;
  orb: string;
  bar: string;
  text: string;
  value: string;
  lightBg: string;
  lightBorder: string;
  preparedBorder: string;
  accentRing: string;
}

// 10 dual-tone gradient spell themes supporting light and dark modes
export const SPELL_VISUAL_THEMES: SpellVisualTheme[] = [
  {
    id: "default",
    label: "奧術",
    orb: "bg-gradient-to-br from-[#bb99ff] to-indigo-500",
    bar: "bg-gradient-to-b from-[#bb99ff] to-indigo-500",
    text: "text-purple-600/80 dark:text-[#bb99ff]/90",
    value: "text-purple-700 dark:text-[#d8c4ff]",
    lightBg: "bg-gradient-to-br from-[#bb99ff]/10 via-indigo-500/5 to-transparent",
    lightBorder: "border-[#bb99ff]/35 dark:border-[#bb99ff]/30",
    preparedBorder: "border-[#bb99ff]/60 dark:border-[#bb99ff]/50 shadow-[0_0_12px_rgba(187,153,255,0.18)]",
    accentRing: "ring-[#bb99ff]/40"
  },
  {
    id: "int",
    label: "星辰",
    orb: "bg-gradient-to-br from-blue-500 to-cyan-400",
    bar: "bg-gradient-to-b from-blue-500 to-cyan-400",
    text: "text-blue-600/80 dark:text-sky-300/90",
    value: "text-blue-700 dark:text-sky-200",
    lightBg: "bg-gradient-to-br from-blue-500/10 via-cyan-400/5 to-transparent",
    lightBorder: "border-blue-400/30 dark:border-sky-400/25",
    preparedBorder: "border-sky-400/60 dark:border-sky-400/45 shadow-[0_0_12px_rgba(56,189,248,0.18)]",
    accentRing: "ring-sky-400/40"
  },
  {
    id: "wis",
    label: "聖光",
    orb: "bg-gradient-to-br from-amber-400 to-yellow-200",
    bar: "bg-gradient-to-b from-amber-400 to-yellow-300",
    text: "text-amber-600/85 dark:text-amber-300/90",
    value: "text-amber-700 dark:text-amber-200",
    lightBg: "bg-gradient-to-br from-amber-400/15 via-yellow-300/5 to-transparent",
    lightBorder: "border-amber-400/35 dark:border-amber-400/25",
    preparedBorder: "border-amber-400/60 dark:border-amber-400/45 shadow-[0_0_12px_rgba(251,191,36,0.18)]",
    accentRing: "ring-amber-400/40"
  },
  {
    id: "cha",
    label: "星雲",
    orb: "bg-gradient-to-br from-fuchsia-500 to-purple-500",
    bar: "bg-gradient-to-b from-fuchsia-500 to-purple-500",
    text: "text-fuchsia-600/80 dark:text-fuchsia-300/90",
    value: "text-fuchsia-700 dark:text-fuchsia-200",
    lightBg: "bg-gradient-to-br from-fuchsia-500/10 via-purple-500/5 to-transparent",
    lightBorder: "border-fuchsia-400/35 dark:border-fuchsia-400/25",
    preparedBorder: "border-fuchsia-400/60 dark:border-fuchsia-400/45 shadow-[0_0_12px_rgba(217,70,239,0.18)]",
    accentRing: "ring-fuchsia-400/40"
  },
  {
    id: "emerald",
    label: "森語",
    orb: "bg-gradient-to-br from-emerald-400 to-teal-500",
    bar: "bg-gradient-to-b from-emerald-400 to-teal-500",
    text: "text-emerald-600/80 dark:text-emerald-300/90",
    value: "text-emerald-700 dark:text-emerald-200",
    lightBg: "bg-gradient-to-br from-emerald-500/10 via-teal-400/5 to-transparent",
    lightBorder: "border-emerald-400/35 dark:border-emerald-400/25",
    preparedBorder: "border-emerald-400/60 dark:border-emerald-400/45 shadow-[0_0_12px_rgba(16,185,129,0.18)]",
    accentRing: "ring-emerald-400/40"
  },
  {
    id: "red",
    label: "烈焰",
    orb: "bg-gradient-to-br from-red-500 to-orange-400",
    bar: "bg-gradient-to-b from-red-500 to-orange-400",
    text: "text-red-600/80 dark:text-orange-300/90",
    value: "text-red-700 dark:text-orange-200",
    lightBg: "bg-gradient-to-br from-red-500/10 via-orange-400/5 to-transparent",
    lightBorder: "border-red-400/35 dark:border-orange-400/25",
    preparedBorder: "border-orange-400/60 dark:border-orange-400/45 shadow-[0_0_12px_rgba(249,115,22,0.18)]",
    accentRing: "ring-orange-400/40"
  },
  {
    id: "cyan",
    label: "極光",
    orb: "bg-gradient-to-br from-cyan-400 to-indigo-400",
    bar: "bg-gradient-to-b from-cyan-400 to-indigo-400",
    text: "text-cyan-600/80 dark:text-cyan-300/90",
    value: "text-cyan-700 dark:text-cyan-200",
    lightBg: "bg-gradient-to-br from-cyan-400/10 via-indigo-400/5 to-transparent",
    lightBorder: "border-cyan-400/35 dark:border-cyan-400/25",
    preparedBorder: "border-cyan-400/60 dark:border-cyan-400/45 shadow-[0_0_12px_rgba(34,211,238,0.18)]",
    accentRing: "ring-cyan-400/40"
  },
  {
    id: "rose",
    label: "血月",
    orb: "bg-gradient-to-br from-rose-500 to-red-700",
    bar: "bg-gradient-to-b from-rose-500 to-red-700",
    text: "text-rose-600/80 dark:text-rose-300/90",
    value: "text-rose-700 dark:text-rose-200",
    lightBg: "bg-gradient-to-br from-rose-500/15 via-red-700/10 to-transparent",
    lightBorder: "border-rose-400/35 dark:border-rose-500/30",
    preparedBorder: "border-rose-400/60 dark:border-rose-400/45 shadow-[0_0_12px_rgba(244,63,94,0.18)]",
    accentRing: "ring-rose-400/40"
  },
  {
    id: "necro",
    label: "幽火",
    orb: "bg-gradient-to-br from-lime-400 to-emerald-600",
    bar: "bg-gradient-to-b from-lime-400 to-emerald-600",
    text: "text-lime-600/85 dark:text-lime-300/90",
    value: "text-lime-700 dark:text-lime-200",
    lightBg: "bg-gradient-to-br from-lime-400/10 via-emerald-600/5 to-transparent",
    lightBorder: "border-lime-400/35 dark:border-lime-400/25",
    preparedBorder: "border-lime-400/60 dark:border-lime-400/45 shadow-[0_0_12px_rgba(163,230,53,0.16)]",
    accentRing: "ring-lime-400/40"
  },
  {
    id: "void",
    label: "深淵",
    orb: "bg-gradient-to-br from-violet-600 to-slate-700",
    bar: "bg-gradient-to-b from-violet-500 to-slate-600",
    text: "text-violet-600/85 dark:text-violet-300/90",
    value: "text-violet-700 dark:text-violet-200",
    lightBg: "bg-gradient-to-br from-violet-500/15 via-slate-600/10 to-transparent",
    lightBorder: "border-violet-500/35 dark:border-violet-400/30",
    preparedBorder: "border-violet-400/60 dark:border-violet-400/50 shadow-[0_0_12px_rgba(139,92,246,0.2)]",
    accentRing: "ring-violet-400/40"
  }
];

export function getSpellVisualTheme(id?: string): SpellVisualTheme {
  if (id === "orange") return SPELL_VISUAL_THEMES.find(t => t.id === "red") || SPELL_VISUAL_THEMES[0];
  return SPELL_VISUAL_THEMES.find(t => t.id === id) || SPELL_VISUAL_THEMES[0];
}
export const handleNumberWheel = (e: React.WheelEvent<HTMLInputElement>) => { (e.target as HTMLElement).blur(); };

// 依照 2024 D&D 玩家手冊建立的完整容器標準與重量
export const INVENTORY_CATEGORIES = [
  { id: "equipped", name: "裝備中", weight: 0 },
  { id: "backpack", name: "背包", weight: 5 },
  { id: "pouch", name: "囊袋", weight: 1 },
  { id: "sack", name: "麻袋", weight: 0.5 },
  { id: "quiver", name: "箭袋/弩矢匣", weight: 1 },
  { id: "component_pouch", name: "材料包", weight: 2 },
  { id: "magic", name: "魔法物品", weight: 0 },
  { id: "other", name: "備用格", weight: 0 }
];

export function SyncInput({ value, onSave, isReadOnly, className, placeholder, type = "text" }: any) {
  const [localVal, setLocalVal] = useState(value);
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (!isFocused) {
      setLocalVal(value);
    }
  }, [value, isFocused]);

  useEffect(() => {
    if (isFocused && localVal !== value) {
      const handler = setTimeout(() => {
        onSave(localVal);
      }, 500);
      return () => clearTimeout(handler);
    }
  }, [localVal, isFocused, value, onSave]);

  return (
    <input
      type={type}
      readOnly={isReadOnly}
      value={localVal}
      placeholder={placeholder}
      className={className}
      onFocus={() => setIsFocused(true)}
      onChange={(e) => setLocalVal(e.target.value)}
      onBlur={() => {
        setIsFocused(false);
        if (localVal !== value) onSave(localVal);
      }}
      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
    />
  );
}

export function SyncTextArea({ value, onSave, isReadOnly, className, placeholder }: any) {
  const [localVal, setLocalVal] = useState(value);
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (!isFocused) {
      setLocalVal(value);
    }
  }, [value, isFocused]);

  useEffect(() => {
    if (isFocused && localVal !== value) {
      const handler = setTimeout(() => {
        onSave(localVal);
      }, 500);
      return () => clearTimeout(handler);
    }
  }, [localVal, isFocused, value, onSave]);

  return (
    <textarea
      readOnly={isReadOnly}
      value={localVal}
      placeholder={placeholder}
      className={className}
      onFocus={() => setIsFocused(true)}
      onChange={(e) => setLocalVal(e.target.value)}
      onBlur={() => {
        setIsFocused(false);
        if (localVal !== value) onSave(localVal);
      }}
    />
  );
}

export const castEmbersSpell = async (embersId?: string, variants: Record<string, any> = {}) => {
  if (!embersId) return;
  try {
    await OBR.player.setMetadata({
      "eu.armindo.embers/selected-spell": embersId,
      "eu.armindo.embers/spell-parameters": variants,
    });
    await OBR.tool.activateTool("eu.armindo.embers/effect-tool");
  } catch (err) {
    console.warn("Failed to activate Embers effect tool:", err);
  }
};

export function EmbersSelector({ form, setForm }: { form: any; setForm: (f: any) => void }) {
  return <EmbersEffectPicker form={form} setForm={setForm} />;
}

async function getSafeViewportSize(): Promise<[number, number]> {
  const [vw, vh] = await Promise.all([
    OBR.viewport.getWidth().catch(() => 1120),
    OBR.viewport.getHeight().catch(() => 740),
  ]);
  return [vw || 1120, vh || 740];
}

export function SmoothSlider({ t, isReadOnly, updateTokenArrayItem }: any) {
  const [localVal, setLocalVal] = useState(t.current || 0);
  useEffect(() => { setLocalVal(t.current || 0); }, [t.current]);
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => { setLocalVal(Number(e.target.value)); };

  const handleCommit = () => {
    playClickSound();
    // Pass the entire object
    updateTokenArrayItem("trackers", t.id, { ...t, current: localVal });
  };

  return (
    <div className="flex items-center gap-3 bg-white dark:bg-mirage-950 py-1.5 px-3 rounded-xl border border-mirage-200 dark:border-mirage-800 flex-1 min-w-0">
      <input disabled={isReadOnly} type="range" min="0" max={t.max} value={localVal} onChange={handleChange} onMouseUp={handleCommit} onTouchEnd={handleCommit} className="flex-1 accent-amber-500 cursor-pointer min-w-0" />
      <span className="font-mono text-sm font-bold w-6 text-right shrink-0 text-mirage-700 dark:text-mirage-300">{localVal}</span>
    </div>
  );
}

// Export badge style helper so workshop preview matches sidebar cards
export const getTypeBadge = (type: string) => {
  if (type === "bonus_action") return "bg-orange-100 text-orange-800 dark:bg-orange-900/50 dark:text-orange-300";
  if (type === "reaction") return "bg-purple-100 text-purple-800 dark:bg-purple-900/50 dark:text-purple-300";
  if (type === "feature") return "bg-cyan-100 text-cyan-800 dark:bg-cyan-900/50 dark:text-cyan-300";
  if (type === "free_action") return "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300";
  if (["record", "note"].includes(type)) return "bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300";
  return "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300";
};

// Highlight key combat mastery rule terms for readability
export function renderHighlightedMasteryText(text: string): React.ReactNode {
  if (!text) return null;
  const regex = /(優勢|劣勢|體質豁免|倒地狀態|10\s*呎|5\s*呎|每回合限一次|主要攻擊動作|附贈動作|力量調整值|屬性調整值)/g;
  const parts = text.split(regex);
  return parts.map((part, idx) => {
    if (part === "優勢") {
      return <span key={idx} className="text-emerald-400 font-black">{part}</span>;
    }
    if (part === "劣勢") {
      return <span key={idx} className="text-rose-400 font-black">{part}</span>;
    }
    if (part === "體質豁免") {
      return <span key={idx} className="text-[#bb99ff] font-black">{part}</span>;
    }
    if (["倒地狀態", "10 呎", "5 呎", "10呎", "5呎"].includes(part)) {
      return <span key={idx} className="text-sky-300 font-black">{part}</span>;
    }
    if (["每回合限一次", "主要攻擊動作", "附贈動作", "力量調整值", "屬性調整值"].includes(part)) {
      return <span key={idx} className="text-amber-300 font-bold">{part}</span>;
    }
    return <span key={idx}>{part}</span>;
  });
}

export interface AcBreakdownItem {
  label: string;
  detail: string;
}

export interface FormVisualTheme {
  id: string;
  label: string;
  swatch: string;
  cardBorder: string;
  badge: string;
  banner: string;
  bannerText: string;
  iconText: string;
  panel: string;
  activeButton: string;
}

export const FORM_VISUAL_THEMES: FormVisualTheme[] = [
  {
    id: "default",
    label: "稜鏡",
    swatch: "form-glass-pill form-fx-prism-pill",
    cardBorder: "border-sky-300/75 dark:border-[#c4b5fd]/80 shadow-[0_0_16px_rgba(167,139,250,0.28)]",
    badge: "form-glass-pill form-fx-prism-pill text-slate-950",
    banner: "form-glass-surface form-fx-prism-bg border-violet-400/55 dark:border-sky-300/45",
    bannerText: "text-indigo-950 dark:text-white",
    iconText: "text-violet-600 dark:text-sky-200",
    panel: "form-glass-surface form-fx-prism-bg border-violet-400/40 dark:border-sky-300/35",
    activeButton: "form-glass-pill form-fx-prism-pill text-slate-950 border-white/40"
  },
  {
    id: "crimson",
    label: "餘燼",
    swatch: "form-glass-pill form-fx-ember-pill",
    cardBorder: "border-rose-400/80 shadow-[0_0_16px_rgba(244,63,94,0.26)]",
    badge: "form-glass-pill form-fx-ember-pill text-white",
    banner: "form-glass-surface form-fx-ember-bg border-rose-400/55 dark:border-orange-300/45",
    bannerText: "text-rose-950 dark:text-rose-50",
    iconText: "text-rose-600 dark:text-orange-200",
    panel: "form-glass-surface form-fx-ember-bg border-rose-400/40 dark:border-orange-300/35",
    activeButton: "form-glass-pill form-fx-ember-pill text-white border-white/35"
  },
  {
    id: "emerald",
    label: "極光",
    swatch: "form-glass-pill form-fx-aurora-pill",
    cardBorder: "border-emerald-400/80 shadow-[0_0_16px_rgba(16,185,129,0.25)]",
    badge: "form-glass-pill form-fx-aurora-pill text-slate-950",
    banner: "form-glass-surface form-fx-aurora-bg border-emerald-400/55 dark:border-teal-300/45",
    bannerText: "text-emerald-950 dark:text-emerald-50",
    iconText: "text-emerald-600 dark:text-teal-200",
    panel: "form-glass-surface form-fx-aurora-bg border-emerald-400/40 dark:border-teal-300/35",
    activeButton: "form-glass-pill form-fx-aurora-pill text-slate-950 border-white/35"
  },
  {
    id: "sky",
    label: "星塵",
    swatch: "form-glass-pill form-fx-stardust-pill",
    cardBorder: "border-sky-400/80 shadow-[0_0_16px_rgba(56,189,248,0.26)]",
    badge: "form-glass-pill form-fx-stardust-pill text-white",
    banner: "form-glass-surface form-fx-stardust-bg border-sky-400/55 dark:border-indigo-300/45",
    bannerText: "text-blue-950 dark:text-sky-50",
    iconText: "text-blue-600 dark:text-sky-200",
    panel: "form-glass-surface form-fx-stardust-bg border-sky-400/40 dark:border-indigo-300/35",
    activeButton: "form-glass-pill form-fx-stardust-pill text-white border-white/35"
  },
  {
    id: "amber",
    label: "鎏金",
    swatch: "form-glass-pill form-fx-gold-pill",
    cardBorder: "border-amber-400/80 shadow-[0_0_16px_rgba(251,191,36,0.25)]",
    badge: "form-glass-pill form-fx-gold-pill text-slate-950",
    banner: "form-glass-surface form-fx-gold-bg border-amber-400/55 dark:border-yellow-200/45",
    bannerText: "text-amber-950 dark:text-amber-50",
    iconText: "text-amber-600 dark:text-yellow-200",
    panel: "form-glass-surface form-fx-gold-bg border-amber-400/40 dark:border-yellow-200/35",
    activeButton: "form-glass-pill form-fx-gold-pill text-slate-950 border-white/40"
  },
  {
    id: "cyan",
    label: "冰晶",
    swatch: "form-glass-pill form-fx-frost-pill",
    cardBorder: "border-cyan-300/80 shadow-[0_0_16px_rgba(34,211,238,0.26)]",
    badge: "form-glass-pill form-fx-frost-pill text-slate-950",
    banner: "form-glass-surface form-fx-frost-bg border-cyan-400/55 dark:border-sky-200/45",
    bannerText: "text-cyan-950 dark:text-cyan-50",
    iconText: "text-cyan-600 dark:text-cyan-200",
    panel: "form-glass-surface form-fx-frost-bg border-cyan-400/40 dark:border-sky-200/35",
    activeButton: "form-glass-pill form-fx-frost-pill text-slate-950 border-white/45"
  },
  {
    id: "slate",
    label: "星銀",
    swatch: "form-glass-pill form-fx-umbral-pill",
    cardBorder: "border-slate-300/75 dark:border-violet-300/60 shadow-[0_0_16px_rgba(148,163,184,0.24)]",
    badge: "form-glass-pill form-fx-umbral-pill text-white",
    banner: "form-glass-surface form-fx-umbral-bg border-slate-400/50 dark:border-violet-300/40",
    bannerText: "text-slate-900 dark:text-slate-50",
    iconText: "text-slate-600 dark:text-violet-200",
    panel: "form-glass-surface form-fx-umbral-bg border-slate-400/35 dark:border-violet-300/30",
    activeButton: "form-glass-pill form-fx-umbral-pill text-white border-white/35"
  }
];

export function getFormVisualTheme(id?: string): FormVisualTheme {
  return FORM_VISUAL_THEMES.find(t => t.id === id) || FORM_VISUAL_THEMES[0];
}

export function getRuleRollMode(rule: PassiveBonusRule): "none" | "advantage" | "disadvantage" {
  if (rule.rollMode === "advantage" || rule.rollMode === "disadvantage" || rule.rollMode === "none") {
    return rule.rollMode;
  }
  return rule.grantAdvantage ? "advantage" : "none";
}

// Cancel out when both advantage and disadvantage apply
export function resolveRollAdvantage(
  hasAdv?: boolean,
  hasDisadv?: boolean
): "ADVANTAGE" | "DISADVANTAGE" | null {
  if (hasAdv && hasDisadv) return null;
  if (hasAdv) return "ADVANTAGE";
  if (hasDisadv) return "DISADVANTAGE";
  return null;
}
export const INITIATIVE_METADATA_ID = "com.pretty-initiative/metadata";

export interface LinkedStatusEntry {
  name: string;
  duration: number;
  unit?: "round" | "rounds" | "minute" | "minutes" | "hour" | "hours" | "permanent";
  tone?: string;
  description?: string;
  conditionId?: string;
  source?: string;
  customStatusId?: string;
  effects?: StatusMechanicalEffects;
}

export interface IncomingAttackNote {
  label: string;
  detail: string;
  severity: "danger" | "warn" | "safe";
}

export interface ConditionImpactSummary {
  conditionIds: string[];
  zeroSpeedReasons: string[];
  isProne: boolean;
  incapacitatedReasons: string[];
  autoFailStrDexReasons: string[];
  incomingAttackNotes: IncomingAttackNote[];
  hasBless: boolean;
  hasCurse: boolean;
}

const STATUS_NAME_TO_CONDITION_ID: Record<string, string> = {
  目盲: "blinded",
  魅惑: "charmed",
  耳聾: "deafened",
  恐慌: "frightened",
  擒抱: "grappled",
  失能: "incapacitated",
  隱形: "invisible",
  麻痺: "paralyzed",
  石化: "petrified",
  中毒: "poisoned",
  倒地: "prone",
  束縛: "restrained",
  震懾: "stunned",
  昏迷: "unconscious",
  力竭: "exhaustion"
};

export const CONDITION_FALLBACK_DESC: Record<string, string> = {
  blinded: "無法視物，依賴視覺檢定自動失敗；自身攻擊劣勢，敵方攻擊具優勢。",
  charmed: "無法攻擊魅惑源或將其作為有害效應目標；魅惑源對其社交檢定具優勢。",
  deafened: "無法聽見，依賴聽覺的屬性檢定自動失敗。",
  frightened: "視線內可見恐懼源時，屬性檢定與攻擊檢定皆具劣勢，且無法主動靠近。",
  grappled: "移動速度降為 0，無法受惠於速度加值；攻擊擒抱者以外目標具劣勢。",
  incapacitated: "無法執行動作、附贈動作或反應，專注立即中斷，無法說話。",
  invisible: "處於隱形狀態，攻擊檢定與先攻具優勢，敵方攻擊具劣勢。",
  paralyzed: "失能且無法移動說話；力敏豁免自動失敗；5 呎內命中自動重擊。",
  petrified: "失能且化為無生命物質，速度歸零，力敏豁免自動失敗，對所有傷害具抗性。",
  poisoned: "所有攻擊檢定與屬性檢定皆具劣勢。",
  prone: "自身攻擊具劣勢；5 呎內受擊具優勢、5 呎外具劣勢；起身消耗一半移動速度。",
  restrained: "速度歸零；自身攻擊與敏捷豁免具劣勢，敵方攻擊具優勢。",
  stunned: "失能且無法移動；力量與敏捷豁免自動失敗；敵方攻擊具優勢。",
  unconscious: "失能、倒地、鬆手；力敏豁免自動失敗；5 呎內命中自動重擊。",
  exhaustion: "每級力竭使所有 d20 檢定減 2、速度減 5 呎，達 6 級時死亡。"
};

// Read active statuses directly from the initiative tracker extension metadata
export function extractLinkedStatuses(item: any): LinkedStatusEntry[] {
  const initMeta = item?.metadata?.[INITIATIVE_METADATA_ID] as Record<string, any> | undefined;
  const rawList = Array.isArray(initMeta?.statuses) ? initMeta!.statuses : [];
  const results: LinkedStatusEntry[] = [];
  const seen = new Set<string>();

  for (const st of rawList) {
    if (!st || typeof st.name !== "string") continue;
    if (st.duration === 0) continue;
    const trimmed = st.name.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    const condId = STATUS_NAME_TO_CONDITION_ID[trimmed];
    results.push({
      name: trimmed,
      duration: typeof st.duration === "number" ? st.duration : -1,
      unit: st.unit,
      tone: st.tone,
      description:
        (typeof st.description === "string" && st.description.trim()) ||
        (condId ? CONDITION_FALLBACK_DESC[condId] : ""),
      conditionId: condId,
      source: typeof st.source === "string" ? st.source : undefined,
      customStatusId: typeof st.customStatusId === "string" ? st.customStatusId : undefined,
      effects: st.effects && typeof st.effects === "object" ? st.effects : undefined
    });
  }

  return results;
}

export function formatLinkedStatusDuration(st: LinkedStatusEntry): string {
  if (st.duration < 0 || st.unit === "permanent") return "";
  if (st.unit === "hour" || st.unit === "hours") return `${st.duration}時`;
  if (st.unit === "minute" || st.unit === "minutes") return `${st.duration}分`;
  return `${st.duration}回`;
}

const ROLL_EFFECT_TARGET_LABELS: Record<string, string> = {
  all_d20: "全部檢定",
  all_attacks: "全部攻擊",
  melee_attack: "近戰命中",
  ranged_attack: "遠程命中",
  spell_attack: "法術命中",
  all_saves: "全部豁免",
  all_skills: "全部技能",
  initiative: "先攻",
  damage: "全部傷害",
  melee_damage: "近戰傷害",
  ranged_damage: "遠程傷害",
  death_save: "死亡豁免",
  save_str: "力量豁免",
  save_dex: "敏捷豁免",
  save_con: "體質豁免",
  save_int: "智力豁免",
  save_wis: "感知豁免",
  save_cha: "魅力豁免",
  check_str: "力量檢定",
  check_dex: "敏捷檢定",
  check_con: "體質檢定",
  check_int: "智力檢定",
  check_wis: "感知檢定",
  check_cha: "魅力檢定"
};

export function formatStatusEffectsSummary(
  effects?: StatusMechanicalEffects,
  statusName?: string
): string[] {
  const tags: string[] = [];
  if (effects?.acMod) tags.push(`AC ${formatModifier(effects.acMod)}`);
  if (effects?.speedMod) tags.push(`速度 ${formatModifier(effects.speedMod)}呎`);
  if (effects?.tempHp && effects.tempHp > 0) tags.push(`臨時HP +${effects.tempHp}`);

  if (Array.isArray(effects?.rollEffects) && effects!.rollEffects.length > 0) {
    effects!.rollEffects.forEach(ef => {
      if (!ef?.target) return;
      const tLabel =
        ROLL_EFFECT_TARGET_LABELS[ef.target] ||
        (ef.target.startsWith("skill_") ? SKILLS_INFO[ef.target.slice(6)]?.name || ef.target.slice(6) : ef.target);
      const parts: string[] = [];
      if (ef.flatBonus) parts.push(formatModifier(ef.flatBonus));
      if (ef.bonusDice?.trim()) {
        const d = ef.bonusDice.trim();
        parts.push(d.startsWith("+") || d.startsWith("-") ? d : `+${d}`);
      }
      if (ef.rollMode === "advantage") parts.push("優勢");
      if (ef.rollMode === "disadvantage") parts.push("劣勢");
      if (parts.length > 0) tags.push(`${tLabel} ${parts.join(" ")}`);
    });
  } else if (statusName === "祝福") {
    tags.push("攻擊/豁免 +1d4");
  } else if (statusName === "詛咒") {
    tags.push("攻擊/豁免 -1d4");
  } else if (statusName === "神導術") {
    tags.push("檢定 +1d4");
  }

  return tags;
}

// Derive mechanical rule reminders from active linked statuses
export function analyzeConditionImpacts(linkedStatuses: LinkedStatusEntry[]): ConditionImpactSummary {
  const conditionIds: string[] = [];
  const zeroSpeedReasons: string[] = [];
  const incapacitatedReasons: string[] = [];
  const autoFailStrDexReasons: string[] = [];
  const incomingAttackNotes: IncomingAttackNote[] = [];
  let isProne = false;
  let hasBless = false;
  let hasCurse = false;

  for (const st of linkedStatuses) {
    const cid = st.conditionId;
    if (cid && !conditionIds.includes(cid)) conditionIds.push(cid);

    if (st.name === "祝福") hasBless = true;
    if (st.name === "詛咒") hasCurse = true;

    if (cid && ["grappled", "restrained", "paralyzed", "petrified", "stunned", "unconscious"].includes(cid)) {
      zeroSpeedReasons.push(st.name);
    }
    if (cid === "prone") {
      isProne = true;
      incomingAttackNotes.push({
        label: "倒地",
        detail: "5 呎內敵方攻擊具優勢，遠距攻擊具劣勢",
        severity: "warn"
      });
    }
    if (cid && ["incapacitated", "paralyzed", "petrified", "stunned", "unconscious"].includes(cid)) {
      incapacitatedReasons.push(st.name);
    }
    if (cid && ["paralyzed", "petrified", "stunned", "unconscious"].includes(cid)) {
      autoFailStrDexReasons.push(st.name);
    }
    if (cid === "paralyzed" || cid === "unconscious") {
      incomingAttackNotes.push({
        label: st.name,
        detail: "敵方攻擊具優勢，5 呎內命中自動重擊",
        severity: "danger"
      });
    } else if (cid === "petrified") {
      incomingAttackNotes.push({
        label: "石化",
        detail: "敵方攻擊具優勢，但對所有傷害具抗性",
        severity: "danger"
      });
    } else if (cid === "stunned" || cid === "restrained" || cid === "blinded") {
      incomingAttackNotes.push({
        label: st.name,
        detail: "敵方對你的攻擊檢定具優勢",
        severity: "warn"
      });
    } else if (cid === "invisible") {
      incomingAttackNotes.push({
        label: "隱形",
        detail: "敵方對你的攻擊檢定具劣勢",
        severity: "safe"
      });
    }
  }

  return {
    conditionIds,
    zeroSpeedReasons,
    isProne,
    incapacitatedReasons,
    autoFailStrDexReasons,
    incomingAttackNotes,
    hasBless,
    hasCurse
  };
}
export interface RollStateTargets {
  melee_hit: boolean;
  ranged_hit: boolean;
  initiative: boolean;
  all_saves: boolean;
  saves: Record<"str" | "dex" | "con" | "int" | "wis" | "cha", boolean>;
  all_skills: boolean;
  skills: Record<string, boolean>;
}

export interface PassiveBonusSummary {
  melee_hit: number;
  ranged_hit: number;
  melee_damage: number;
  ranged_damage: number;
  meleeHitSources: AcBreakdownItem[];
  rangedHitSources: AcBreakdownItem[];
  meleeDamageSources: AcBreakdownItem[];
  rangedDamageSources: AcBreakdownItem[];
  ac: number;
  initiative: number;
  initiativeSources: AcBreakdownItem[];
  speedBonus: number;
  speedSources: AcBreakdownItem[];
  exhaustionLevel: number;
  exhaustionD20Penalty: number;
  darkvision: number;
  blindsight: number;
  tremorsense: number;
  truesight: number;
  all_saves: number;
  saves: Record<"str" | "dex" | "con" | "int" | "wis" | "cha", number>;
  allSaveSources: AcBreakdownItem[];
  saveSources: Record<"str" | "dex" | "con" | "int" | "wis" | "cha", AcBreakdownItem[]>;
  all_skills: number;
  skills: Record<string, number>;
  allSkillSources: AcBreakdownItem[];
  skillSources: Record<string, AcBreakdownItem[]>;
  advantageTargets: RollStateTargets;
  disadvantageTargets: RollStateTargets;
  acSources: AcBreakdownItem[];
  activeFormNames: string[];
  activeImmunities: string[];
  activeResistances: string[];
  activeVulnerabilities: string[];
  activeConditionImmunities: string[];
}

export interface EffectiveStatsResult {
  baseAbilities: Record<"str" | "dex" | "con" | "int" | "wis" | "cha", number>;
  effectiveAbilities: Record<"str" | "dex" | "con" | "int" | "wis" | "cha", number>;
  overriddenAbilities: Record<"str" | "dex" | "con" | "int" | "wis" | "cha", boolean>;
  baseAC: number;
  effectiveAC: number;
  acBreakdown: AcBreakdownItem[];
  activeForm: FormSwitchConfig | null;
  activeFormActionName: string;
  passiveTotals: PassiveBonusSummary;
}

function createEmptyRollTargets(): RollStateTargets {
  return {
    melee_hit: false,
    ranged_hit: false,
    initiative: false,
    all_saves: false,
    saves: { str: false, dex: false, con: false, int: false, wis: false, cha: false },
    all_skills: false,
    skills: {}
  };
}

export function computeActivePassiveBonuses(
  actions: CustomAction[] = [],
  spells: CustomSpell[] = [],
  exhaustion: number = 0,
  activeConditions: string[] = [],
  linkedStatuses: LinkedStatusEntry[] = []
): PassiveBonusSummary {
  const exhLevel = Math.max(0, Math.min(6, Number(exhaustion) || 0));
  const exhD20Penalty = exhLevel * 2;
  const totals: PassiveBonusSummary = {
    melee_hit: 0,
    ranged_hit: 0,
    melee_damage: 0,
    ranged_damage: 0,
    meleeHitSources: [],
    rangedHitSources: [],
    meleeDamageSources: [],
    rangedDamageSources: [],
    ac: 0,
    initiative: 0,
    initiativeSources: [],
    speedBonus: 0,
    speedSources: [],
    exhaustionLevel: exhLevel,
    exhaustionD20Penalty: exhD20Penalty,
    darkvision: 0,
    blindsight: 0,
    tremorsense: 0,
    truesight: 0,
    all_saves: 0,
    saves: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
    allSaveSources: [],
    saveSources: { str: [], dex: [], con: [], int: [], wis: [], cha: [] },
    all_skills: 0,
    skills: {},
    allSkillSources: [],
    skillSources: {},
    advantageTargets: createEmptyRollTargets(),
    disadvantageTargets: createEmptyRollTargets(),
    acSources: [],
    activeFormNames: [],
    activeImmunities: [],
    activeResistances: [],
    activeVulnerabilities: [],
    activeConditionImmunities: []
  };

  const formatSourceDetail = (val: number, mode: "none" | "advantage" | "disadvantage") => {
    const modeTag = mode === "advantage" ? " 優勢" : mode === "disadvantage" ? " 劣勢" : "";
    return `${val !== 0 ? formatModifier(val) : ""}${modeTag}`.trim();
  };

  const applyBonusRules = (sourceName: string, rules?: PassiveBonusRule[]) => {
    if (!Array.isArray(rules)) return;
    rules.forEach((rule: PassiveBonusRule) => {
      const val = Number(rule.value) || 0;
      const mode = getRuleRollMode(rule);
      const isAdv = mode === "advantage";
      const isDis = mode === "disadvantage";
      const detail = formatSourceDetail(val, mode);

      switch (rule.target) {
        case "all_hit":
          totals.melee_hit += val;
          totals.ranged_hit += val;
          if (detail) {
            totals.meleeHitSources.push({ label: sourceName, detail });
            totals.rangedHitSources.push({ label: sourceName, detail });
          }
          if (isAdv) {
            totals.advantageTargets.melee_hit = true;
            totals.advantageTargets.ranged_hit = true;
          }
          if (isDis) {
            totals.disadvantageTargets.melee_hit = true;
            totals.disadvantageTargets.ranged_hit = true;
          }
          break;
        case "all_damage":
          totals.melee_damage += val;
          totals.ranged_damage += val;
          if (val !== 0) {
            totals.meleeDamageSources.push({ label: sourceName, detail: formatModifier(val) });
            totals.rangedDamageSources.push({ label: sourceName, detail: formatModifier(val) });
          }
          break;
        case "melee_hit":
          totals.melee_hit += val;
          if (detail) totals.meleeHitSources.push({ label: sourceName, detail });
          if (isAdv) totals.advantageTargets.melee_hit = true;
          if (isDis) totals.disadvantageTargets.melee_hit = true;
          break;
        case "ranged_hit":
          totals.ranged_hit += val;
          if (detail) totals.rangedHitSources.push({ label: sourceName, detail });
          if (isAdv) totals.advantageTargets.ranged_hit = true;
          if (isDis) totals.disadvantageTargets.ranged_hit = true;
          break;
        case "melee_damage":
          totals.melee_damage += val;
          if (val !== 0) {
            totals.meleeDamageSources.push({ label: sourceName, detail: formatModifier(val) });
          }
          break;
        case "ranged_damage":
          totals.ranged_damage += val;
          if (val !== 0) {
            totals.rangedDamageSources.push({ label: sourceName, detail: formatModifier(val) });
          }
          break;
        case "ac":
          totals.ac += val;
          if (val !== 0) {
            totals.acSources.push({ label: sourceName, detail: formatModifier(val) });
          }
          break;
        case "initiative":
          totals.initiative += val;
          if (detail) totals.initiativeSources.push({ label: sourceName, detail });
          if (isAdv) totals.advantageTargets.initiative = true;
          if (isDis) totals.disadvantageTargets.initiative = true;
          break;
        case "speed":
          totals.speedBonus += val;
          if (val !== 0) {
            totals.speedSources.push({ label: sourceName, detail: `${formatModifier(val)} 呎` });
          }
          break;
        case "darkvision":
          if (val > totals.darkvision) totals.darkvision = val;
          break;
        case "all_saves":
          totals.all_saves += val;
          if (detail) totals.allSaveSources.push({ label: sourceName, detail });
          if (isAdv) totals.advantageTargets.all_saves = true;
          if (isDis) totals.disadvantageTargets.all_saves = true;
          break;
        case "str_save":
          totals.saves.str += val;
          if (detail) totals.saveSources.str.push({ label: sourceName, detail });
          if (isAdv) totals.advantageTargets.saves.str = true;
          if (isDis) totals.disadvantageTargets.saves.str = true;
          break;
        case "dex_save":
          totals.saves.dex += val;
          if (detail) totals.saveSources.dex.push({ label: sourceName, detail });
          if (isAdv) totals.advantageTargets.saves.dex = true;
          if (isDis) totals.disadvantageTargets.saves.dex = true;
          break;
        case "con_save":
          totals.saves.con += val;
          if (detail) totals.saveSources.con.push({ label: sourceName, detail });
          if (isAdv) totals.advantageTargets.saves.con = true;
          if (isDis) totals.disadvantageTargets.saves.con = true;
          break;
        case "int_save":
          totals.saves.int += val;
          if (detail) totals.saveSources.int.push({ label: sourceName, detail });
          if (isAdv) totals.advantageTargets.saves.int = true;
          if (isDis) totals.disadvantageTargets.saves.int = true;
          break;
        case "wis_save":
          totals.saves.wis += val;
          if (detail) totals.saveSources.wis.push({ label: sourceName, detail });
          if (isAdv) totals.advantageTargets.saves.wis = true;
          if (isDis) totals.disadvantageTargets.saves.wis = true;
          break;
        case "cha_save":
          totals.saves.cha += val;
          if (detail) totals.saveSources.cha.push({ label: sourceName, detail });
          if (isAdv) totals.advantageTargets.saves.cha = true;
          if (isDis) totals.disadvantageTargets.saves.cha = true;
          break;
        case "all_skills":
          totals.all_skills += val;
          if (detail) totals.allSkillSources.push({ label: sourceName, detail });
          if (isAdv) totals.advantageTargets.all_skills = true;
          if (isDis) totals.disadvantageTargets.all_skills = true;
          break;
        case "skill":
          if (rule.skillKey) {
            totals.skills[rule.skillKey] = (totals.skills[rule.skillKey] || 0) + val;
            if (detail) {
              if (!totals.skillSources[rule.skillKey]) totals.skillSources[rule.skillKey] = [];
              totals.skillSources[rule.skillKey].push({ label: sourceName, detail });
            }
            if (isAdv) totals.advantageTargets.skills[rule.skillKey] = true;
            if (isDis) totals.disadvantageTargets.skills[rule.skillKey] = true;
          }
          break;
      }
    });
  };

  actions.forEach(act => {
    const isActive = act.hasFormSwitch ? Boolean(act.isFormActive) : act.isPassiveActive !== false;
    if (!isActive) return;

    const activeForm = getActiveFormConfig(act);
    if (activeForm) {
      totals.activeFormNames.push(activeForm.formName || act.name);
      if (activeForm.darkvision && activeForm.darkvision > totals.darkvision) {
        totals.darkvision = activeForm.darkvision;
      }
      if (activeForm.blindsight && activeForm.blindsight > totals.blindsight) {
        totals.blindsight = activeForm.blindsight;
      }
      if (activeForm.tremorsense && activeForm.tremorsense > totals.tremorsense) {
        totals.tremorsense = activeForm.tremorsense;
      }
      if (activeForm.truesight && activeForm.truesight > totals.truesight) {
        totals.truesight = activeForm.truesight;
      }
      (activeForm.immunities || []).forEach(im => {
        if (!totals.activeImmunities.includes(im)) totals.activeImmunities.push(im);
      });
      (activeForm.resistances || []).forEach(r => {
        if (!totals.activeResistances.includes(r)) totals.activeResistances.push(r);
      });
      (activeForm.vulnerabilities || []).forEach(v => {
        if (!totals.activeVulnerabilities.includes(v)) totals.activeVulnerabilities.push(v);
      });
      (activeForm.conditionImmunities || []).forEach(ci => {
        if (!totals.activeConditionImmunities.includes(ci)) {
          totals.activeConditionImmunities.push(ci);
        }
      });
    }

    applyBonusRules(act.name, act.passiveBonuses);
  });

  spells.forEach(sp => {
    const spellActive = sp.isConcentration ? Boolean(sp.isConcentrating) : Boolean(sp.isBuffActive);
    if (!spellActive) return;
    applyBonusRules(sp.name, sp.passiveBonuses);
  });

  // Apply active condition roll modifiers
  if (Array.isArray(activeConditions) && activeConditions.length > 0) {
    if (activeConditions.includes("poisoned")) {
      totals.disadvantageTargets.melee_hit = true;
      totals.disadvantageTargets.ranged_hit = true;
      totals.disadvantageTargets.all_skills = true;
      totals.meleeHitSources.push({ label: "中毒狀態", detail: "劣勢" });
      totals.rangedHitSources.push({ label: "中毒狀態", detail: "劣勢" });
      totals.allSkillSources.push({ label: "中毒狀態", detail: "劣勢" });
    }
    if (activeConditions.includes("frightened")) {
      totals.disadvantageTargets.melee_hit = true;
      totals.disadvantageTargets.ranged_hit = true;
      totals.disadvantageTargets.all_skills = true;
      totals.meleeHitSources.push({ label: "恐慌狀態", detail: "劣勢" });
      totals.rangedHitSources.push({ label: "恐慌狀態", detail: "劣勢" });
      totals.allSkillSources.push({ label: "恐慌狀態", detail: "劣勢" });
    }
    if (activeConditions.includes("blinded")) {
      totals.disadvantageTargets.melee_hit = true;
      totals.disadvantageTargets.ranged_hit = true;
      totals.meleeHitSources.push({ label: "目盲狀態", detail: "劣勢" });
      totals.rangedHitSources.push({ label: "目盲狀態", detail: "劣勢" });
    }
    if (activeConditions.includes("prone")) {
      totals.disadvantageTargets.melee_hit = true;
      totals.disadvantageTargets.ranged_hit = true;
      totals.meleeHitSources.push({ label: "倒地狀態", detail: "劣勢" });
      totals.rangedHitSources.push({ label: "倒地狀態", detail: "劣勢" });
    }
    if (activeConditions.includes("restrained")) {
      totals.disadvantageTargets.melee_hit = true;
      totals.disadvantageTargets.ranged_hit = true;
      totals.disadvantageTargets.saves.dex = true;
      totals.meleeHitSources.push({ label: "束縛狀態", detail: "劣勢" });
      totals.rangedHitSources.push({ label: "束縛狀態", detail: "劣勢" });
      totals.saveSources.dex.push({ label: "束縛狀態", detail: "劣勢" });
    }
    if (activeConditions.includes("invisible")) {
      totals.advantageTargets.melee_hit = true;
      totals.advantageTargets.ranged_hit = true;
      totals.advantageTargets.initiative = true;
      totals.meleeHitSources.push({ label: "隱形狀態", detail: "優勢" });
      totals.rangedHitSources.push({ label: "隱形狀態", detail: "優勢" });
      totals.initiativeSources.push({ label: "隱形狀態", detail: "優勢" });
    }
  }

  // Apply mechanical effects from timed statuses (Shop / Initiative / DM buffs & debuffs)
  if (Array.isArray(linkedStatuses) && linkedStatuses.length > 0) {
    linkedStatuses.forEach(st => {
      const eff = st.effects;
      if (!eff) return;
      const dur = formatLinkedStatusDuration(st);
      const srcLabel = dur ? `${st.name} (${dur})` : st.name;

      if (eff.acMod) {
        const acDelta = Number(eff.acMod) || 0;
        if (acDelta !== 0) {
          totals.ac += acDelta;
          totals.acSources.push({ label: srcLabel, detail: formatModifier(acDelta) });
        }
      }
      if (eff.speedMod) {
        const spDelta = Number(eff.speedMod) || 0;
        if (spDelta !== 0) {
          totals.speedBonus += spDelta;
          totals.speedSources.push({ label: srcLabel, detail: `${formatModifier(spDelta)} 呎` });
        }
      }
      if (Array.isArray(eff.rollEffects)) {
        eff.rollEffects.forEach(re => {
          if (!re?.target) return;
          const val = Number(re.flatBonus) || 0;
          const mode: "none" | "advantage" | "disadvantage" =
            re.rollMode === "advantage" || re.rollMode === "disadvantage" ? re.rollMode : "none";
          const isAdv = mode === "advantage";
          const isDis = mode === "disadvantage";
          const diceTag = re.bonusDice?.trim()
            ? re.bonusDice.trim().startsWith("+") || re.bonusDice.trim().startsWith("-")
              ? re.bonusDice.trim()
              : `+${re.bonusDice.trim()}`
            : "";
          const detail = [formatSourceDetail(val, mode), diceTag].filter(Boolean).join(" ").trim();

          const target = re.target;
          if (target === "all_d20") {
            totals.melee_hit += val;
            totals.ranged_hit += val;
            totals.initiative += val;
            totals.all_saves += val;
            totals.all_skills += val;
            if (detail) {
              totals.meleeHitSources.push({ label: srcLabel, detail });
              totals.rangedHitSources.push({ label: srcLabel, detail });
              totals.initiativeSources.push({ label: srcLabel, detail });
              totals.allSaveSources.push({ label: srcLabel, detail });
              totals.allSkillSources.push({ label: srcLabel, detail });
            }
            if (isAdv) {
              totals.advantageTargets.melee_hit = true;
              totals.advantageTargets.ranged_hit = true;
              totals.advantageTargets.initiative = true;
              totals.advantageTargets.all_saves = true;
              totals.advantageTargets.all_skills = true;
            }
            if (isDis) {
              totals.disadvantageTargets.melee_hit = true;
              totals.disadvantageTargets.ranged_hit = true;
              totals.disadvantageTargets.initiative = true;
              totals.disadvantageTargets.all_saves = true;
              totals.disadvantageTargets.all_skills = true;
            }
          } else if (target === "all_attacks") {
            totals.melee_hit += val;
            totals.ranged_hit += val;
            if (detail) {
              totals.meleeHitSources.push({ label: srcLabel, detail });
              totals.rangedHitSources.push({ label: srcLabel, detail });
            }
            if (isAdv) {
              totals.advantageTargets.melee_hit = true;
              totals.advantageTargets.ranged_hit = true;
            }
            if (isDis) {
              totals.disadvantageTargets.melee_hit = true;
              totals.disadvantageTargets.ranged_hit = true;
            }
          } else if (target === "melee_attack") {
            totals.melee_hit += val;
            if (detail) totals.meleeHitSources.push({ label: srcLabel, detail });
            if (isAdv) totals.advantageTargets.melee_hit = true;
            if (isDis) totals.disadvantageTargets.melee_hit = true;
          } else if (target === "ranged_attack") {
            totals.ranged_hit += val;
            if (detail) totals.rangedHitSources.push({ label: srcLabel, detail });
            if (isAdv) totals.advantageTargets.ranged_hit = true;
            if (isDis) totals.disadvantageTargets.ranged_hit = true;
          } else if (target === "damage") {
            totals.melee_damage += val;
            totals.ranged_damage += val;
            if (detail) {
              totals.meleeDamageSources.push({ label: srcLabel, detail });
              totals.rangedDamageSources.push({ label: srcLabel, detail });
            }
          } else if (target === "melee_damage") {
            totals.melee_damage += val;
            if (detail) totals.meleeDamageSources.push({ label: srcLabel, detail });
          } else if (target === "ranged_damage") {
            totals.ranged_damage += val;
            if (detail) totals.rangedDamageSources.push({ label: srcLabel, detail });
          } else if (target === "initiative") {
            totals.initiative += val;
            if (detail) totals.initiativeSources.push({ label: srcLabel, detail });
            if (isAdv) totals.advantageTargets.initiative = true;
            if (isDis) totals.disadvantageTargets.initiative = true;
          } else if (target === "all_saves") {
            totals.all_saves += val;
            if (detail) totals.allSaveSources.push({ label: srcLabel, detail });
            if (isAdv) totals.advantageTargets.all_saves = true;
            if (isDis) totals.disadvantageTargets.all_saves = true;
          } else if (target.startsWith("save_")) {
            const ab = target.slice(5) as "str" | "dex" | "con" | "int" | "wis" | "cha";
            if (ab in totals.saves) {
              totals.saves[ab] += val;
              if (detail) totals.saveSources[ab].push({ label: srcLabel, detail });
              if (isAdv) totals.advantageTargets.saves[ab] = true;
              if (isDis) totals.disadvantageTargets.saves[ab] = true;
            }
          } else if (target === "all_skills") {
            totals.all_skills += val;
            if (detail) totals.allSkillSources.push({ label: srcLabel, detail });
            if (isAdv) totals.advantageTargets.all_skills = true;
            if (isDis) totals.disadvantageTargets.all_skills = true;
          } else if (target.startsWith("skill_")) {
            const sk = target.slice(6);
            if (sk) {
              totals.skills[sk] = (totals.skills[sk] || 0) + val;
              if (detail) {
                if (!totals.skillSources[sk]) totals.skillSources[sk] = [];
                totals.skillSources[sk].push({ label: srcLabel, detail });
              }
              if (isAdv) totals.advantageTargets.skills[sk] = true;
              if (isDis) totals.disadvantageTargets.skills[sk] = true;
            }
          }
        });
      }
    });
  }

  // Apply 2024 exhaustion penalties
  if (exhLevel > 0) {
    const exhLabel = `力竭 Lv ${exhLevel}`;
    const exhDetail = `-${exhD20Penalty}`;
    totals.melee_hit -= exhD20Penalty;
    totals.ranged_hit -= exhD20Penalty;
    totals.meleeHitSources.push({ label: exhLabel, detail: exhDetail });
    totals.rangedHitSources.push({ label: exhLabel, detail: exhDetail });
    totals.initiative -= exhD20Penalty;
    totals.initiativeSources.push({ label: exhLabel, detail: exhDetail });
    totals.all_saves -= exhD20Penalty;
    totals.allSaveSources.push({ label: exhLabel, detail: exhDetail });
    totals.all_skills -= exhD20Penalty;
    totals.allSkillSources.push({ label: exhLabel, detail: exhDetail });
    totals.speedBonus -= exhLevel * 5;
    totals.speedSources.push({
      label: exhLabel,
      detail: `-${exhLevel * 5} 呎`
    });
  }

  return totals;
}

export function computeEffectiveStats(
  baseAbilities: Record<"str" | "dex" | "con" | "int" | "wis" | "cha", number>,
  baseAC: number,
  actions: CustomAction[] = [],
  spells: CustomSpell[] = [],
  exhaustion: number = 0,
  activeConditions: string[] = [],
  linkedStatuses: LinkedStatusEntry[] = []
): EffectiveStatsResult {
  const passiveTotals = computeActivePassiveBonuses(
    actions,
    spells,
    exhaustion,
    activeConditions,
    linkedStatuses
  );
  const safeBase = {
    str: baseAbilities?.str ?? 10,
    dex: baseAbilities?.dex ?? 10,
    con: baseAbilities?.con ?? 10,
    int: baseAbilities?.int ?? 10,
    wis: baseAbilities?.wis ?? 10,
    cha: baseAbilities?.cha ?? 10
  };

  let activeForm: FormSwitchConfig | null = null;
  let activeFormActionName = "";

  for (const act of actions) {
    const found = getActiveFormConfig(act);
    if (found) {
      activeForm = found;
      activeFormActionName = found.formName || act.name;
      break;
    }
  }

  const effectiveAbilities = { ...safeBase };
  const overriddenAbilities = {
    str: false,
    dex: false,
    con: false,
    int: false,
    wis: false,
    cha: false
  };

  if (activeForm) {
    const map: Array<{ key: keyof typeof safeBase; field: keyof FormSwitchConfig }> = [
      { key: "str", field: "overrideStr" },
      { key: "dex", field: "overrideDex" },
      { key: "con", field: "overrideCon" },
      { key: "int", field: "overrideInt" },
      { key: "wis", field: "overrideWis" },
      { key: "cha", field: "overrideCha" }
    ];
    map.forEach(({ key, field }) => {
      const overrideVal = Number(activeForm?.[field]) || 0;
      if (overrideVal > 0 && overrideVal !== safeBase[key]) {
        effectiveAbilities[key] = overrideVal;
        overriddenAbilities[key] = true;
      }
    });
  }

  const acBreakdown: AcBreakdownItem[] = [{ label: "基礎護甲", detail: `${baseAC}` }];
  let effectiveAC = baseAC;

  if (activeForm && activeForm.acMode === "override" && activeForm.acValue !== undefined) {
    effectiveAC = Number(activeForm.acValue) || baseAC;
    acBreakdown.push({
      label: activeFormActionName,
      detail: `覆蓋為 ${effectiveAC}`
    });
  } else if (activeForm && activeForm.acMode === "bonus" && activeForm.acValue) {
    const delta = Number(activeForm.acValue) || 0;
    effectiveAC += delta;
    acBreakdown.push({
      label: activeFormActionName,
      detail: formatModifier(delta)
    });
  }

  if (passiveTotals.ac !== 0) {
    effectiveAC += passiveTotals.ac;
    acBreakdown.push(...passiveTotals.acSources);
  }

  return {
    baseAbilities: safeBase,
    effectiveAbilities,
    overriddenAbilities,
    baseAC,
    effectiveAC,
    acBreakdown,
    activeForm,
    activeFormActionName,
    passiveTotals
  };
}

export async function openActionWorkshopModal(
  tokenId: string,
  options: { actionId?: string; defaultTag?: string; mode?: "manage" | "library" } = {}
) {
  playClickSound();
  const [vw, vh] = await getSafeViewportSize();
  const modalUrl = new URL(window.location.href);
  modalUrl.search = "";
  modalUrl.searchParams.set("workshopTokenId", tokenId);
  if (options.actionId) modalUrl.searchParams.set("actionId", options.actionId);
  if (options.defaultTag) modalUrl.searchParams.set("defaultTag", options.defaultTag);
  if (options.mode) modalUrl.searchParams.set("mode", options.mode);

  await OBR.modal.open({
    id: "com.yourname.character-sheet-extension/action-workshop",
    url: `${modalUrl.pathname}${modalUrl.search}`,
    width: Math.min(1120, Math.max(760, Math.floor(vw * 0.92))),
    height: Math.min(720, Math.max(500, Math.floor(vh * 0.88))),
    fullScreen: false
  });
}
export function getSpellCastingBadge(castingTime?: string) {
  if (castingTime === "bonus_action") return "bg-orange-100 text-orange-800 dark:bg-orange-900/50 dark:text-orange-300";
  if (castingTime === "reaction") return "bg-purple-100 text-purple-800 dark:bg-purple-900/50 dark:text-purple-300";
  if (castingTime === "1 minute" || castingTime === "10 minutes" || castingTime === "1 hour") {
    return "bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-300";
  }
  return "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300";
}

// Compute cantrip tier scaling or higher-level slot upcast dice string
export function getScaledSpellDice(
  baseDice: string,
  spellLevel: number,
  castLevel: number,
  charLevel: number,
  cantripScaling?: boolean,
  upcastDice?: string
): string {
  const raw = (baseDice || "").trim().toLowerCase();
  if (!raw) return "";

  if (spellLevel === 0 && cantripScaling) {
    const tierMult = charLevel >= 17 ? 4 : charLevel >= 11 ? 3 : charLevel >= 5 ? 2 : 1;
    if (tierMult === 1) return raw;
    const m = raw.match(/^(\d*)d(\d+)(.*)$/);
    if (m) {
      const baseCount = m[1] ? parseInt(m[1], 10) : 1;
      return `${baseCount * tierMult}d${m[2]}${m[3] || ""}`;
    }
    return raw;
  }

  const extraLevels = Math.max(0, castLevel - spellLevel);
  if (extraLevels > 0 && upcastDice && upcastDice.trim()) {
    const upRaw = upcastDice.trim().toLowerCase();
    const baseMatch = raw.match(/^(\d*)d(\d+)$/);
    const upMatch = upRaw.match(/^(\d*)d(\d+)$/);
    if (baseMatch && upMatch && baseMatch[2] === upMatch[2]) {
      const bCount = baseMatch[1] ? parseInt(baseMatch[1], 10) : 1;
      const uCount = upMatch[1] ? parseInt(upMatch[1], 10) : 1;
      return `${bCount + uCount * extraLevels}d${baseMatch[2]}`;
    }
    if (upMatch) {
      const uCount = upMatch[1] ? parseInt(upMatch[1], 10) : 1;
      return `${raw}+${uCount * extraLevels}d${upMatch[2]}`;
    }
    return `${raw}+${upRaw}`;
  }

  return raw;
}

// Compute prepared spell quota including temporary bonus slots from magic items
export function computePreparedSpellLimit(
  config: SpellPrepLimitConfig | undefined,
  charLevel: number,
  spellcastingMod: number
): number {
  if (!config) return 0;
  let base = 0;
  if (config.mode === "level_plus_mod") {
    base = Math.max(1, (charLevel || 1) + spellcastingMod);
  } else if (config.mode === "half_level_plus_mod") {
    base = Math.max(1, Math.floor((charLevel || 1) / 2) + spellcastingMod);
  } else {
    base = Math.max(0, Number(config.customMax) || 0);
  }
  if (base === 0) return 0;
  return Math.max(1, base + (Number(config.bonusMax) || 0));
}

export async function openSpellbookModal(tokenId: string) {
  playClickSound();
  const [vw, vh] = await getSafeViewportSize();
  const modalUrl = new URL(window.location.href);
  modalUrl.search = "";
  modalUrl.searchParams.set("spellbookTokenId", tokenId);

  await OBR.modal.open({
    id: "com.yourname.character-sheet-extension/spellbook-modal",
    url: `${modalUrl.pathname}${modalUrl.search}`,
    width: Math.min(1120, Math.max(760, Math.floor(vw * 0.92))),
    height: Math.min(720, Math.max(500, Math.floor(vh * 0.88))),
    fullScreen: false
  });
}
// Read full items by merging base id stubs with isolated or chunked flat keys
export function readShardedMetadataArray<T extends { id: string }>(
  metadata: Record<string, any>,
  storageKey: string
): T[] {
  const rawArr = Array.isArray(metadata[storageKey]) ? (metadata[storageKey] as any[]) : [];
  const seen = new Set<string>();
  const result: T[] = [];
  for (const entry of rawArr) {
    if (!entry || !entry.id || seen.has(entry.id)) continue;
    seen.add(entry.id);
    const flat = readChunkedMetadataValue<T>(metadata, `${storageKey}_${entry.id}`);
    result.push(flat ? { ...entry, ...flat } : entry);
  }
  return result;
}

// Write full items into isolated flat keys with automatic sub-chunking for entries over 11KB
export function saveCompactMetadataArray<T extends { id: string }>(
  metadata: Record<string, any>,
  storageKey: string,
  items: T[]
) {
  const nextIds = new Set(items.map(x => x.id));
  const prefix = `${storageKey}_`;
  for (const key of Object.keys(metadata)) {
    if (!key.startsWith(prefix)) continue;
    const suffix = key.slice(prefix.length);
    const baseId = suffix.replace(/_p\d+$/, "");
    if (!nextIds.has(suffix) && !nextIds.has(baseId)) {
      delete metadata[key];
    }
  }
  const stubs: Array<{ id: string }> = [];
  for (const entry of items) {
    writeChunkedMetadataValue(metadata, `${storageKey}_${entry.id}`, entry);
    stubs.push({ id: entry.id });
  }
  metadata[storageKey] = stubs;
}

// Upsert a single item while keeping the main metadata key compact
export function upsertCompactMetadataItem<T extends { id: string }>(
  metadata: Record<string, any>,
  storageKey: string,
  itemToSave: T
) {
  const fullList = readShardedMetadataArray<T>(metadata, storageKey);
  const idx = fullList.findIndex(x => x.id === itemToSave.id);
  if (idx !== -1) fullList[idx] = itemToSave;
  else fullList.push(itemToSave);
  saveCompactMetadataArray(metadata, storageKey, fullList);
}

// Remove a single item and clean up its flat key and any chunk slices
export function removeCompactMetadataItem<T extends { id: string }>(
  metadata: Record<string, any>,
  storageKey: string,
  targetId: string
) {
  const fullList = readShardedMetadataArray<T>(metadata, storageKey).filter(x => x.id !== targetId);
  saveCompactMetadataArray(metadata, storageKey, fullList);
}
export async function openJournalModal(tokenId: string, cardId?: string) {
  playClickSound();
  const [vw, vh] = await getSafeViewportSize();
  const modalUrl = new URL(window.location.href);
  modalUrl.search = "";
  modalUrl.searchParams.set("journalTokenId", tokenId);
  if (cardId) modalUrl.searchParams.set("cardId", cardId);

  await OBR.modal.open({
    id: "com.yourname.character-sheet-extension/journal-modal",
    url: `${modalUrl.pathname}${modalUrl.search}`,
    width: Math.min(1040, Math.max(720, Math.floor(vw * 0.88))),
    height: Math.min(680, Math.max(480, Math.floor(vh * 0.85))),
    fullScreen: false
  });
}
export async function openGlossaryModal() {
  playClickSound();
  const [vw, vh] = await getSafeViewportSize();
  const modalUrl = new URL(window.location.href);
  modalUrl.search = "";
  modalUrl.searchParams.set("glossaryModal", "1");

  await OBR.modal.open({
    id: GLOSSARY_MODAL_ID,
    url: `${modalUrl.pathname}${modalUrl.search}`,
    width: Math.min(960, Math.max(680, Math.floor(vw * 0.86))),
    height: Math.min(680, Math.max(480, Math.floor(vh * 0.84))),
    fullScreen: false
  });
}
export const JournalBookIcon = ({ className = "size-3.5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
    <line x1="8" y1="7" x2="16" y2="7" />
    <line x1="8" y1="11" x2="14" y2="11" />
  </svg>
);

export const PinTackIcon = ({ className = "size-3" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 17v5" />
    <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
  </svg>
);

export const ExhaustionFlameIcon = ({ className = "size-3.5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 2v4" />
    <path d="m16.2 7.8 2.9-2.9" />
    <path d="M18 12h4" />
    <path d="m16.2 16.2 2.9 2.9" />
    <path d="M12 18v4" />
    <path d="m4.9 19.1 2.9-2.9" />
    <path d="M2 12h4" />
    <path d="m4.9 4.9 2.9 2.9" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

export const RestCampfireIcon = ({ className = "size-3.5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z" />
    <line x1="4" y1="21" x2="20" y2="21" />
  </svg>
);

export const RestMoonIcon = ({ className = "size-3.5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
  </svg>
);

export const DiceD20Icon = ({ className = "size-3.5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <polygon points="12 2 21 7 21 17 12 22 3 17 3 7 12 2" />
    <polyline points="3 7 12 12 21 7" />
    <line x1="12" y1="22" x2="12" y2="12" />
  </svg>
);

export const SparkIdeaIcon = ({ className = "size-3.5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 18h6" />
    <path d="M10 22h4" />
    <path d="M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z" />
  </svg>
);
// Merge unified spells with any legacy spellbook entries without losing data
export function getUnifiedSpells(tokenSpells: CustomSpell[] = [], legacySpellbook: CustomSpell[] = []): CustomSpell[] {
  const result: CustomSpell[] = [];
  const seenNames = new Set<string>();
  const seenIds = new Set<string>();

  tokenSpells.forEach(sp => {
    seenIds.add(sp.id);
    seenNames.add(sp.name);
    result.push({
      ...sp,
      preparedState: sp.preparedState || "prepared"
    });
  });

  legacySpellbook.forEach(sb => {
    if (seenIds.has(sb.id) || seenNames.has(sb.name)) return;
    seenIds.add(sb.id);
    seenNames.add(sb.name);
    result.push({
      ...sb,
      preparedState: sb.preparedState || "unprepared"
    });
  });

  return result;
}

export async function openSpellWorkshopModal(
  tokenId: string,
  options: { spellId?: string; defaultLevel?: number; mode?: "manage" | "backpack" } = {}
) {
  playClickSound();
  const [vw, vh] = await getSafeViewportSize();
  const modalUrl = new URL(window.location.href);
  modalUrl.search = "";
  modalUrl.searchParams.set("spellWorkshopTokenId", tokenId);
  if (options.spellId) modalUrl.searchParams.set("spellId", options.spellId);
  if (options.defaultLevel !== undefined) {
    modalUrl.searchParams.set("defaultLevel", String(options.defaultLevel));
  }
  if (options.mode) modalUrl.searchParams.set("mode", options.mode);

  await OBR.modal.open({
    id: "com.yourname.character-sheet-extension/spell-workshop",
    url: `${modalUrl.pathname}${modalUrl.search}`,
    width: Math.min(1120, Math.max(760, Math.floor(vw * 0.92))),
    height: Math.min(720, Math.max(500, Math.floor(vh * 0.88))),
    fullScreen: false
  });
}
// Format target DC label across saves, ability checks, and skill checks
export function formatTargetDcInfo(
  dc: number,
  config: {
    saveKind?: "save" | "ability_check" | "skill_check";
    saveAbility?: string;
    saveSkill?: string;
    saveHalfOnSuccess?: boolean;
  }
): { pill: string; title: string; subtitle: string } {
  const kind = config.saveKind || "save";
  const abLabel =
    ABILITY_NAMES[(config.saveAbility || "dex") as keyof typeof ABILITY_NAMES] || "敏捷";

  if (kind === "ability_check") {
    return {
      pill: `DC ${dc} ${abLabel}檢定`,
      title: `${abLabel}檢定 DC ${dc}`,
      subtitle: "目標須進行此屬性檢定"
    };
  }
  if (kind === "skill_check") {
    const skLabel = (config.saveSkill && SKILLS_INFO[config.saveSkill]?.name) || "察覺";
    return {
      pill: `DC ${dc} ${skLabel}檢定`,
      title: `${skLabel}檢定 DC ${dc}`,
      subtitle: "目標須進行此技能檢定"
    };
  }
  return {
    pill: `DC ${dc} ${abLabel}豁免${config.saveHalfOnSuccess ? " 半傷" : " 無效"}`,
    title: `${abLabel}豁免 DC ${dc}`,
    subtitle: `豁免成功：${config.saveHalfOnSuccess ? "承受一半傷害" : "完全無效"}`
  };
}
// Shared spell detail view supporting both full-page inspection and workshop preview
export function SpellDetailContent({
  spell,
  charLevel,
  profBonus,
  tokenAbilities,
  defaultSpellStat,
  onClose,
  onOpenLightbox,
  isPreview = false,
  fullPage = false
}: {
  spell: CustomSpell;
  charLevel: number;
  profBonus: number;
  tokenAbilities: Record<"str" | "dex" | "con" | "int" | "wis" | "cha", number>;
  defaultSpellStat: "none" | "int" | "wis" | "cha";
  onClose?: () => void;
  onOpenLightbox?: () => void;
  isPreview?: boolean;
  fullPage?: boolean;
}) {
  const showHit = spell.hasHit ?? spell.hasRoll ?? false;
  const showDamage = spell.hasDamage ?? spell.hasRoll ?? false;

  const effectiveStatKey =
    spell.rollStat && spell.rollStat !== "default"
      ? spell.rollStat
      : defaultSpellStat !== "none"
      ? defaultSpellStat
      : "none";
  const statMod =
    effectiveStatKey !== "none" ? getAbilityModifier(tokenAbilities[effectiveStatKey] || 10) : 0;

  const isBothOrHit = !spell.bonusTarget || spell.bonusTarget === "both" || spell.bonusTarget === "hit";
  const isBothOrDmg = !spell.bonusTarget || spell.bonusTarget === "both" || spell.bonusTarget === "damage";

  const totalHit =
    (effectiveStatKey === "none" ? 0 : statMod) +
    (spell.isProficient !== false ? profBonus : 0) +
    (isBothOrHit ? Number(spell.flatBonus || 0) : 0);

  const dmgFlat =
    (effectiveStatKey === "none" || !spell.addModToDamage ? 0 : statMod) +
    (isBothOrDmg ? Number(spell.flatBonus || 0) : 0);

  const scaledDice = getScaledSpellDice(
    spell.damageDice || "",
    spell.level || 0,
    spell.level || 0,
    charLevel,
    spell.cantripScaling,
    spell.upcastDice
  );
  const damageLabel = `${scaledDice}${dmgFlat !== 0 ? formatModifier(dmgFlat) : ""}`;
  const saveDc = 8 + profBonus + statMod;

  const compParts: string[] = [];
  if (spell.hasVerbal) compParts.push("聲音");
  if (spell.hasSomatic) compParts.push("手勢");
  if (spell.materials) compParts.push(`材料：${spell.materials}`);

  const durationText =
    ({
      instantaneous: "瞬間",
      "1 minute": "1 分鐘",
      "10 minutes": "10 分鐘",
      "1 hour": "1 小時",
      "8 hours": "8 小時",
      "24 hours": "24 小時"
    } as Record<string, string>)[spell.duration || ""] ||
    spell.duration ||
    "瞬間";

  const spellCombatBadges = (showHit || (showDamage && damageLabel)) ? (
    <div className="flex flex-wrap items-center gap-1.5 mt-1">
      {showHit &&
        (spell.level === 0 && !isPreview ? (
          <button
            type="button"
            onClick={() => {
              playClickSound();
              rollDice("1d20", totalHit, `${spell.name}法術攻擊`);
            }}
            className="inline-flex items-center gap-1 bg-sky-500/20 text-sky-700 dark:text-sky-200 px-2.5 py-0.5 rounded-full text-xs font-black border border-sky-400/40 hover:brightness-110 outline-none"
          >
            <HitBadgeIcon />
            <span>{formatModifier(totalHit)}</span>
          </button>
        ) : (
          <span className="inline-flex items-center gap-1 bg-sky-500/15 text-sky-700 dark:text-sky-200 px-2.5 py-0.5 rounded-full text-xs font-black border border-sky-400/30">
            <HitBadgeIcon />
            <span>{formatModifier(totalHit)}</span>
          </span>
        ))}

      {showDamage &&
        damageLabel &&
        (spell.level === 0 && !isPreview ? (
          <button
            type="button"
            onClick={() => {
              if (spell.isHealing) playHealingSound();
              else playClickSound();
              rollDice(
                scaledDice || "1d6",
                dmgFlat,
                spell.isHealing ? `${spell.name}治療` : `${spell.name}傷害`
              );
            }}
            className={cn(
              "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-black border hover:brightness-110 outline-none",
              spell.isHealing
                ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-200 border-emerald-400/40"
                : "bg-rose-500/20 text-rose-700 dark:text-rose-200 border-rose-400/40"
            )}
          >
            {spell.isHealing ? <HealBadgeIcon /> : <DamageBadgeIcon />}
            <span>{damageLabel}</span>
            {!spell.isHealing && spell.damageType && spell.damageType !== "none" && (
              <span className="opacity-90 font-bold">
                {DAMAGE_TYPES[spell.damageType] || spell.damageType}
              </span>
            )}
          </button>
        ) : (
          <span
            className={cn(
              "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-black border",
              spell.isHealing
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-200 border-emerald-400/30"
                : "bg-rose-500/15 text-rose-700 dark:text-rose-200 border-rose-400/30"
            )}
          >
            {spell.isHealing ? <HealBadgeIcon /> : <DamageBadgeIcon />}
            <span>{damageLabel}</span>
            {!spell.isHealing && spell.damageType && spell.damageType !== "none" && (
              <span className="opacity-90 font-bold">
                {DAMAGE_TYPES[spell.damageType] || spell.damageType}
              </span>
            )}
          </span>
        ))}
    </div>
  ) : null;

  const spellHeaderNode = (
    <AdaptiveItemDetailHeader
      src={spell.imageUrl}
      alt={spell.name || "法術"}
      layout={spell.imageLayout || "auto"}
      onImageClick={
        !isPreview && onOpenLightbox
          ? () => {
              playClickSound();
              onOpenLightbox();
            }
          : undefined
      }
      rightAction={
        onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉"
            className={cn(
              "w-8 h-8 rounded-full flex items-center justify-center transition-colors outline-none shrink-0",
              fullPage
                ? "bg-mirage-100 dark:bg-mirage-800 hover:bg-rose-500 hover:text-white"
                : "bg-black/35 text-gray-300 hover:bg-rose-500 hover:text-white"
            )}
          >
            <Cross2Icon className="size-4" />
          </button>
        ) : undefined
      }
      titleNode={
        <h3 className={cn("text-lg sm:text-xl font-black break-words leading-snug", fullPage ? "" : "text-white")}>
          {spell.name || "未命名法術"}
        </h3>
      }
      metaNode={
        <div className="flex flex-col gap-1">
          <div className="flex items-center flex-wrap gap-1.5 text-[11px] font-bold text-mirage-500 dark:text-gray-400">
            <span>{spell.level === 0 ? "戲法" : `${spell.level} 環法術`}</span>
            {spell.school && spell.school !== "none" && (
              <>
                <span>•</span>
                <span className="text-[#7c3aed] dark:text-[#bb99ff]">
                  {SPELL_SCHOOLS[spell.school] || spell.school}
                </span>
              </>
            )}
            {spell.castingTime && (
              <>
                <span>•</span>
                <span className={cn("px-2 py-0.2 rounded-full text-[10px]", getSpellCastingBadge(spell.castingTime))}>
                  {SPELL_CASTING_TIME_LABELS[spell.castingTime] || spell.castingTime}
                </span>
              </>
            )}
          </div>
          {spellCombatBadges}
        </div>
      }
    />
  );

  const bodySection = (
    <>
      {/* Save DC, Ritual & Conditions */}
      {(spell.hasSaveDc ||
        spell.isRitual ||
        (spell.appliedConditions && spell.appliedConditions.length > 0)) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {spell.hasSaveDc && (
            <span className="px-2.5 py-1 rounded-full bg-[#bb99ff]/20 text-[#7c3aed] dark:text-[#d8b4fe] border border-[#bb99ff]/40 text-xs font-black">
              {formatTargetDcInfo(saveDc, spell).pill}
            </span>
          )}

          {spell.isRitual && (
            <span className="px-2.5 py-1 rounded-full bg-cyan-500/20 text-cyan-700 dark:text-cyan-200 border border-cyan-400/40 text-xs font-black">
              儀式
            </span>
          )}

          {(spell.appliedConditions || []).map(cid => (
            <span
              key={cid}
              className="px-2.5 py-1 rounded-full bg-rose-500/20 text-rose-700 dark:text-rose-200 border border-rose-400/40 text-xs font-black"
            >
              {CONDITIONS_2024[cid] || cid}
            </span>
          ))}
        </div>
      )}

      {/* Core Metadata Grid */}
      <div
        className={cn(
          "grid grid-cols-2 gap-1.5 p-2.5 rounded-2xl border text-[11px] font-bold",
          fullPage
            ? "bg-white dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800"
            : "bg-[#222639] border-white/10"
        )}
      >
        <div className="flex items-center justify-between gap-1 px-1">
          <span className={fullPage ? "text-mirage-400" : "text-gray-400"}>距離</span>
          <span className="text-emerald-600 dark:text-emerald-300 truncate">
            {spell.range || "未設定"}
          </span>
        </div>
        <div className="flex items-center justify-between gap-1 px-1">
          <span className={fullPage ? "text-mirage-400" : "text-gray-400"}>持續</span>
          <span className="text-sky-600 dark:text-sky-300 truncate">
            {spell.isConcentration ? "專注・" : ""}
            {durationText}
          </span>
        </div>
        {spell.areaShape && spell.areaShape !== "none" && (
          <div className="flex items-center justify-between gap-1 px-1">
            <span className={fullPage ? "text-mirage-400" : "text-gray-400"}>範圍</span>
            <span className="text-amber-600 dark:text-amber-300 truncate">
              {AOE_SHAPES[spell.areaShape]} {spell.areaSize || ""}
            </span>
          </div>
        )}
        {compParts.length > 0 && (
          <div className="col-span-2 flex items-start justify-between gap-2 px-1 pt-1 border-t border-mirage-200/60 dark:border-white/10">
            <span className={cn("shrink-0", fullPage ? "text-mirage-400" : "text-gray-400")}>
              要素
            </span>
            <span className="text-right break-words">{compParts.join("、")}</span>
          </div>
        )}
      </div>

      {/* Upcast / Cantrip Scaling Highlight */}
      {((spell.level === 0 && spell.cantripScaling) || spell.upcastDice || spell.upcastNote) && (
        <div
          className={cn(
            "p-3 rounded-2xl border text-xs leading-relaxed",
            fullPage
              ? "bg-white dark:bg-mirage-900 border-[#bb99ff]/35"
              : "bg-[#222639] border-[#bb99ff]/30"
          )}
        >
          <div className="font-black text-[#7c3aed] dark:text-[#bb99ff] mb-0.5">
            {spell.level === 0 ? "戲法等級成長" : "升環施法強化"}
          </div>
          {spell.level === 0 && spell.cantripScaling && (
            <div>
              隨角色等級於 5、11、17 級自動增加骰數，目前生效為 {scaledDice || spell.damageDice}。
            </div>
          )}
          {spell.level > 0 && (
            <div>
              {spell.upcastDice ? `每使用高一環法術位額外增加 ${spell.upcastDice}。` : ""}
              {spell.upcastNote ? ` ${spell.upcastNote}` : ""}
            </div>
          )}
        </div>
      )}

      <div
        className={cn(
          fullPage &&
            "rounded-2xl bg-white dark:bg-mirage-900 border border-mirage-200/80 dark:border-mirage-800 p-4 shadow-sm"
        )}
      >
        <RichTextRenderer
          content={spell.description}
          emptyText="尚無詳細說明。"
          tone={fullPage ? "auto" : "dark"}
        />
      </div>
    </>
  );

  if (fullPage) {
    return (
      <div className="w-full h-full flex flex-col bg-mirage-50 dark:bg-mirage-950 text-mirage-900 dark:text-mirage-50 overflow-hidden">
        <div className="shrink-0 px-4 py-3 bg-white dark:bg-mirage-900 border-b border-mirage-200 dark:border-mirage-800">
          {spellHeaderNode}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto editor-scrollbar p-4 flex flex-col gap-3">
          {bodySection}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col rounded-2xl bg-[#2d3143] text-[#f3f4f6] border border-white/15 shadow-2xl overflow-hidden">
      <div className="p-4 sm:p-5 overflow-y-auto editor-scrollbar flex-1 flex flex-col gap-3">
        <div className="border-b border-white/10 pb-3">
          {spellHeaderNode}
        </div>

        {bodySection}
      </div>
    </div>
  );
}

// Shared action detail view supporting both full-page inspection and workshop preview
export function computeLevelBonus(mode?: string, charLevel: number = 1): number {
  const safeLevel = Math.max(1, Number(charLevel) || 1);
  if (mode === "level") return safeLevel;
  if (mode === "half_level") return Math.max(1, Math.floor(safeLevel / 2));
  return 0;
}

export function computeSubModeStats(
  sub: ActionSubMode,
  profBonus: number,
  tokenAbilities: any,
  charLevel: number = 1,
  passiveTotals?: PassiveBonusSummary,
  isRanged: boolean = false
) {
  let mod = 0;
  if (sub.weaponStat === "finesse") {
    mod = Math.max(
      getAbilityModifier(tokenAbilities?.str || 10),
      getAbilityModifier(tokenAbilities?.dex || 10)
    );
  } else if (sub.weaponStat && sub.weaponStat !== "none") {
    mod = getAbilityModifier(tokenAbilities?.[sub.weaponStat] || 10);
  }

  const effectKind = sub.effectKind || "damage";
  const levelBonus = computeLevelBonus(sub.levelBonusMode, charLevel);
  const passiveHit =
    sub.hasHit && passiveTotals
      ? isRanged
        ? passiveTotals.ranged_hit
        : passiveTotals.melee_hit
      : 0;
  const passiveDmg =
    effectKind === "damage" && sub.modeKind === "alt" && passiveTotals
      ? isRanged
        ? passiveTotals.ranged_damage
        : passiveTotals.melee_damage
      : 0;

  const hitTotal =
    (sub.weaponStat === "none" ? 0 : mod) +
    (sub.isProficient !== false ? profBonus : 0) +
    passiveHit;

  const flatTotal =
    (sub.weaponStat === "none" || sub.addModToDamage === false ? 0 : mod) +
    (Number(sub.flatBonus) || 0) +
    levelBonus +
    passiveDmg;

  const diceStr = (sub.dice || "").trim();
  const rollLabel = diceStr
    ? `${diceStr}${flatTotal !== 0 ? formatModifier(flatTotal) : ""}`
    : flatTotal !== 0
    ? `${flatTotal}`
    : "";

  return {
    effectKind,
    hitTotal,
    flatTotal,
    diceStr,
    rollLabel
  };
}

// Shared action detail view supporting full-page inspection, healing/temp HP, level formulas, and compound modes
export function ActionDetailContent({
  act,
  profBonus,
  charLevel = 1,
  tokenAbilities,
  passiveTotals,
  onClose,
  onOpenLightbox,
  isPreview = false,
  fullPage = false
}: {
  act: CustomAction;
  profBonus: number;
  charLevel?: number;
  tokenAbilities: any;
  passiveTotals?: PassiveBonusSummary;
  onClose?: () => void;
  onOpenLightbox?: () => void;
  isPreview?: boolean;
  fullPage?: boolean;
}) {
  const showHit = act.hasHit ?? act.isWeapon;
  const showDamage = act.hasDamage ?? act.isWeapon;
  const effectKind =
    act.targetEffect === "heal" || act.targetEffect === "temp_hp" ? act.targetEffect : "damage";
  const isRanged =
    act.attackType === "ranged" ||
    act.weaponCategory === "simple_ranged" ||
    act.weaponCategory === "martial_ranged";

  let mod = 0;
  if (act.weaponStat && act.weaponStat !== "none" && act.weaponStat !== "finesse") {
    mod = getAbilityModifier(tokenAbilities?.[act.weaponStat] || 10);
  } else if (act.weaponStat === "finesse") {
    mod = Math.max(
      getAbilityModifier(tokenAbilities?.str || 10),
      getAbilityModifier(tokenAbilities?.dex || 10)
    );
  }

  const passiveHitBonus = passiveTotals
    ? isRanged
      ? passiveTotals.ranged_hit
      : passiveTotals.melee_hit
    : 0;
  const passiveDmgBonus =
    effectKind === "damage" && passiveTotals
      ? isRanged
        ? passiveTotals.ranged_damage
        : passiveTotals.melee_damage
      : 0;

  const levelBonus = computeLevelBonus(act.levelBonusMode, charLevel);
  const isBothOrHit = !act.bonusTarget || act.bonusTarget === "both" || act.bonusTarget === "hit";
  const isBothOrDmg = !act.bonusTarget || act.bonusTarget === "both" || act.bonusTarget === "damage";

  const totalHit =
    (act.weaponStat === "none" ? 0 : mod) +
    (act.isProficient ? profBonus : 0) +
    (isBothOrHit ? Number(act.flatBonus || 0) : 0) +
    passiveHitBonus;
  const dmgFlat =
    (act.weaponStat === "none" || act.addModToDamage === false ? 0 : mod) +
    (isBothOrDmg ? Number(act.flatBonus || 0) : 0) +
    levelBonus +
    passiveDmgBonus;
  const rawDice = (act.damageDice || "").trim();
  const damageLabel = rawDice
    ? `${rawDice}${dmgFlat !== 0 ? formatModifier(dmgFlat) : ""}`
    : dmgFlat !== 0
    ? `${dmgFlat}`
    : "1d6";

  const masteryInfo = act.weaponMastery ? COMBAT_MASTERIES[act.weaponMastery] : null;
  const toppleDc = 8 + mod + profBonus;
  const weaponCatInfo =
    act.weaponCategory && act.weaponCategory !== "none"
      ? WEAPON_CATEGORIES[act.weaponCategory]
      : null;

  let computedSaveDc = 0;
  if (act.hasSaveDc) {
    computedSaveDc =
      act.saveDcMode === "fixed"
        ? Number(act.saveDcFixed) || 12
        : 8 + profBonus + getAbilityModifier(tokenAbilities?.[act.saveDcAbility || "str"] || 10);
  }

  const effectiveRange = (act.range || act.weaponRange || "").trim();
  const hasSpellLikeInfo = Boolean(
    effectiveRange ||
      (act.areaShape && act.areaShape !== "none") ||
      (act.duration || "").trim() ||
      act.isConcentration
  );
  const extraModes = Array.isArray(act.extraModes) ? act.extraModes : [];

  const actionCombatBadges = (showHit || showDamage) ? (
    <div className="flex flex-wrap items-center gap-1.5 mt-1">
      {showHit && (
        <button
          type="button"
          disabled={isPreview}
          onClick={() => {
            playClickSound();
            rollDice("1d20", totalHit, `${act.name}命中`);
          }}
          className="inline-flex items-center gap-1 bg-sky-500/20 text-sky-700 dark:text-sky-200 px-2.5 py-0.5 rounded-full text-xs font-black border border-sky-400/40 hover:brightness-110 outline-none"
        >
          <HitBadgeIcon />
          <span>{formatModifier(totalHit)}</span>
        </button>
      )}

      {showDamage && (
        <button
          type="button"
          disabled={isPreview}
          onClick={() => {
            playClickSound();
            const rollTitle =
              effectKind === "heal"
                ? `${act.name}治療`
                : effectKind === "temp_hp"
                ? `${act.name}臨時生命`
                : `${act.name}`;
            rollDice(rawDice || "0", dmgFlat, rollTitle);
          }}
          className={cn(
            "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-black border hover:brightness-110 outline-none",
            effectKind === "heal"
              ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-200 border-emerald-400/40"
              : effectKind === "temp_hp"
              ? "bg-cyan-500/20 text-cyan-700 dark:text-cyan-200 border-cyan-400/40"
              : "bg-rose-500/20 text-rose-700 dark:text-rose-200 border-rose-400/40"
          )}
        >
          {effectKind === "heal" ? (
            <HealBadgeIcon />
          ) : effectKind === "temp_hp" ? (
            <ShieldBadgeIcon />
          ) : (
            <DamageBadgeIcon />
          )}
          <span>{damageLabel}</span>
          {effectKind === "heal" ? (
            <span className="opacity-90 font-bold">治療</span>
          ) : effectKind === "temp_hp" ? (
            <span className="opacity-90 font-bold">臨時</span>
          ) : (
            act.damageType &&
            act.damageType !== "none" && (
              <span className="opacity-90 font-bold">
                {DAMAGE_TYPES[act.damageType] || act.damageType}
              </span>
            )
          )}
        </button>
      )}
    </div>
  ) : null;

  const actionHeaderNode = (
    <AdaptiveItemDetailHeader
      src={act.imageUrl}
      alt={act.name || "動作"}
      layout={act.imageLayout || "auto"}
      onImageClick={
        !isPreview && onOpenLightbox
          ? () => {
              playClickSound();
              onOpenLightbox();
            }
          : undefined
      }
      rightAction={
        onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉"
            className={cn(
              "w-8 h-8 rounded-full flex items-center justify-center transition-colors outline-none shrink-0",
              fullPage
                ? "bg-mirage-100 dark:bg-mirage-800 hover:bg-rose-500 hover:text-white"
                : "bg-black/35 text-gray-300 hover:bg-rose-500 hover:text-white"
            )}
          >
            <Cross2Icon className="size-4" />
          </button>
        ) : undefined
      }
      titleNode={
        <h3 className={cn("text-lg sm:text-xl font-black break-words leading-snug", fullPage ? "" : "text-white")}>
          {act.name || "未命名項目"}
        </h3>
      }
      metaNode={
        <div className="flex flex-col gap-1">
          <div className="flex items-center flex-wrap gap-1.5 text-[11px] font-bold text-mirage-500 dark:text-gray-400">
            <span>{act.tag || "一般"}</span>
            <span>•</span>
            <span className={cn("px-2 py-0.2 rounded-full text-[10px]", getTypeBadge(act.type))}>
              {ALL_ACTION_TYPES[act.type] || act.type}
            </span>
            {weaponCatInfo && (
              <>
                <span>•</span>
                <span className="text-[#7c3aed] dark:text-[#bb99ff]">{weaponCatInfo.label}</span>
              </>
            )}
          </div>
          {actionCombatBadges}
        </div>
      }
    />
  );

  const bodySection = (
    <>
      {hasSpellLikeInfo && (
        <div
          className={cn(
            "grid grid-cols-2 gap-1.5 p-2.5 rounded-2xl border text-[11px] font-bold",
            fullPage
              ? "bg-white dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800"
              : "bg-[#222639] border-white/10"
          )}
        >
          {effectiveRange && (
            <div className="flex items-center justify-between gap-1 px-1">
              <span className={fullPage ? "text-mirage-400" : "text-gray-400"}>距離</span>
              <span className="text-emerald-600 dark:text-emerald-300 truncate">
                {effectiveRange}
              </span>
            </div>
          )}
          {(act.duration || act.isConcentration) && (
            <div className="flex items-center justify-between gap-1 px-1">
              <span className={fullPage ? "text-mirage-400" : "text-gray-400"}>持續</span>
              <span className="text-sky-600 dark:text-sky-300 truncate">
                {act.isConcentration ? "專注・" : ""}
                {act.duration || "瞬間"}
              </span>
            </div>
          )}
          {act.areaShape && act.areaShape !== "none" && (
            <div className="col-span-2 flex items-center justify-between gap-1 px-1">
              <span className={fullPage ? "text-mirage-400" : "text-gray-400"}>影響範圍</span>
              <span className="text-amber-600 dark:text-amber-300 truncate">
                {AOE_SHAPES[act.areaShape]} {act.areaSize || ""}
              </span>
            </div>
          )}
        </div>
      )}

      {((act.hasSaveDc && computedSaveDc > 0) ||
        act.hasRestTracker ||
        (act.appliedConditions && act.appliedConditions.length > 0)) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {act.hasSaveDc && computedSaveDc > 0 && (
            <span className="px-2.5 py-1 rounded-full bg-[#bb99ff]/20 text-[#7c3aed] dark:text-[#d8b4fe] border border-[#bb99ff]/40 text-xs font-black">
              {formatTargetDcInfo(computedSaveDc, act).pill}
            </span>
          )}

          {act.hasRestTracker && (
            <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-400/35 text-xs font-black">
              {getRestFullLabel(act)}
            </span>
          )}

          {(act.appliedConditions || []).map(cid => (
            <span
              key={cid}
              className="px-2.5 py-1 rounded-full bg-rose-500/20 text-rose-700 dark:text-rose-200 border border-rose-400/40 text-xs font-black"
            >
              {CONDITIONS_2024[cid] || cid}
            </span>
          ))}
        </div>
      )}

      {extraModes.length > 0 && (
        <div className="flex flex-col gap-1.5">
          {extraModes.map(sub => {
            const st = computeSubModeStats(
              sub,
              profBonus,
              tokenAbilities,
              charLevel,
              passiveTotals,
              isRanged
            );
            return (
              <div
                key={sub.id}
                className={cn(
                  "flex items-center justify-between gap-2 flex-wrap px-3 py-2 rounded-2xl border",
                  fullPage
                    ? "bg-white dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800"
                    : "bg-[#222639] border-white/10"
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-black">{sub.label || "附加模式"}</span>
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-[#bb99ff]/15 text-[#7c3aed] dark:text-[#d8b4fe]">
                      {sub.modeKind === "alt" ? "替換模式" : "附加擲骰"}
                    </span>
                  </div>
                  {sub.note && (
                    <div className="text-[11px] opacity-75 mt-0.5">{sub.note}</div>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {sub.hasHit && (
                    <button
                      type="button"
                      disabled={isPreview}
                      onClick={() => {
                        playClickSound();
                        rollDice("1d20", st.hitTotal, `${act.name}・${sub.label}命中`);
                      }}
                      className="inline-flex items-center gap-1 bg-sky-500/20 text-sky-700 dark:text-sky-200 px-2 py-0.5 rounded-full text-[11px] font-black border border-sky-400/40 outline-none"
                    >
                      <HitBadgeIcon />
                      <span>{formatModifier(st.hitTotal)}</span>
                    </button>
                  )}
                  {st.rollLabel && (
                    <button
                      type="button"
                      disabled={isPreview}
                      onClick={() => {
                        playClickSound();
                        rollDice(st.diceStr || "0", st.flatTotal, `${act.name}・${sub.label}`);
                      }}
                      className={cn(
                        "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-black border outline-none",
                        st.effectKind === "heal"
                          ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-200 border-emerald-400/40"
                          : st.effectKind === "temp_hp"
                          ? "bg-cyan-500/20 text-cyan-700 dark:text-cyan-200 border-cyan-400/40"
                          : "bg-rose-500/20 text-rose-700 dark:text-rose-200 border-rose-400/40"
                      )}
                    >
                      {st.effectKind === "heal" ? (
                        <HealBadgeIcon />
                      ) : st.effectKind === "temp_hp" ? (
                        <ShieldBadgeIcon />
                      ) : (
                        <DamageBadgeIcon />
                      )}
                      <span>{st.rollLabel}</span>
                      {st.effectKind === "damage" && sub.damageType && sub.damageType !== "none" && (
                        <span>{DAMAGE_TYPES[sub.damageType] || sub.damageType}</span>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {masteryInfo && masteryInfo.id !== "none" && (
        <div
          className={cn(
            "p-3.5 rounded-2xl border leading-relaxed",
            fullPage
              ? "bg-white dark:bg-mirage-900 border-amber-400/40"
              : "bg-[#222639] border-amber-400/35"
          )}
        >
          <div className="flex items-center justify-between font-black text-amber-500 dark:text-amber-400 text-sm mb-1">
            <span>戰鬥專精：{masteryInfo.name}</span>
            {masteryInfo.hasToppleSave && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#bb99ff]/20 text-[#7c3aed] dark:text-[#bb99ff] text-xs font-black">
                體質豁免 DC {toppleDc}
              </span>
            )}
          </div>
          <div className="text-xs font-bold opacity-80 mb-1">
            觸發條件：{renderHighlightedMasteryText(masteryInfo.trigger)}
          </div>
          <div className="text-sm leading-relaxed">
            {renderHighlightedMasteryText(masteryInfo.summary)}
          </div>
        </div>
      )}

      <div
        className={cn(
          fullPage &&
            "rounded-2xl bg-white dark:bg-mirage-900 border border-mirage-200/80 dark:border-mirage-800 p-4 shadow-sm"
        )}
      >
        <RichTextRenderer
          content={act.description}
          emptyText="尚無詳細說明。"
          tone={fullPage ? "auto" : "dark"}
        />
      </div>
    </>
  );

  if (fullPage) {
    return (
      <div className="w-full h-full flex flex-col bg-mirage-50 dark:bg-mirage-950 text-mirage-900 dark:text-mirage-50 overflow-hidden">
        <div className="shrink-0 px-4 py-3 bg-white dark:bg-mirage-900 border-b border-mirage-200 dark:border-mirage-800">
          {actionHeaderNode}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto editor-scrollbar p-4 flex flex-col gap-3">
          {bodySection}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col rounded-2xl bg-[#2d3143] text-[#f3f4f6] border border-white/15 shadow-2xl overflow-hidden">
      <div className="p-4 sm:p-5 overflow-y-auto editor-scrollbar flex-1 flex flex-col gap-3">
        <div className="border-b border-white/10 pb-3">
          {actionHeaderNode}
        </div>

        {bodySection}
      </div>
    </div>
  );
}

// Double dice counts in a dice formula while keeping flat bonuses unchanged for critical hits
export function doubleDiceExpression(diceExpr: string): string {
  const raw = (diceExpr || "").trim();
  if (!raw || raw === "0") return raw;
  return raw.replace(/(\d*)d(\d+)/gi, (_, countStr, sides) => {
    const count = countStr ? parseInt(countStr, 10) : 1;
    return `${Math.max(1, count) * 2}d${sides}`;
  });
}

const SHORT_ACTION_TYPE_LABELS: Record<string, string> = {
  action: "主要",
  bonus_action: "附贈",
  reaction: "反應",
  feature: "特性",
  free_action: "物品",
  note: "筆記"
};

export const SortableActionItem = React.memo(function SortableActionItem({
  act,
  onEdit,
  onDelete,
  onUpdate,
  onToggleHidden,
  onToggleFormSwitch,
  passiveTotals,
  profBonus,
  charLevel = 1,
  tokenAbilities,
  isReadOnly,
  role,
  canCastEmbers,
  viewMode
}: any) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: act.id });
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [hitAdvMenuOpen, setHitAdvMenuOpen] = useState(false);

  useEffect(() => {
    if (!hitAdvMenuOpen) return;
    const closeMenu = () => setHitAdvMenuOpen(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setHitAdvMenuOpen(false);
    };
    window.addEventListener("mousedown", closeMenu);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", closeMenu);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [hitAdvMenuOpen]);

  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition: isDragging ? undefined : transition,
    zIndex: isDragging ? 50 : 1
  };
  const isGrid = viewMode === "grid";
  const activeForm = getActiveFormConfig(act);
  const isExpandedActiveForm = Boolean(activeForm);
  const activeFormTheme = getFormVisualTheme(activeForm?.formTheme);

  const showHit = act.hasHit ?? act.isWeapon;
  const showDamage = act.hasDamage ?? act.isWeapon;
  const effectKind =
    act.targetEffect === "heal" || act.targetEffect === "temp_hp" ? act.targetEffect : "damage";
  const isRanged =
    act.attackType === "ranged" ||
    act.weaponCategory === "simple_ranged" ||
    act.weaponCategory === "martial_ranged";

  let mod = 0;
  let statSourceLabel = "";
  if (act.weaponStat && act.weaponStat !== "none" && act.weaponStat !== "finesse") {
    mod = getAbilityModifier(tokenAbilities[act.weaponStat] || 10);
    statSourceLabel = `${ABILITY_NAMES[act.weaponStat as keyof typeof ABILITY_NAMES] || act.weaponStat}調整值`;
  } else if (act.weaponStat === "finesse") {
    const strMod = getAbilityModifier(tokenAbilities.str);
    const dexMod = getAbilityModifier(tokenAbilities.dex);
    mod = Math.max(strMod, dexMod);
    statSourceLabel = dexMod >= strMod ? "靈巧・敏捷調整值" : "靈巧・力量調整值";
  }

  const passiveHitBonus = passiveTotals
    ? isRanged
      ? passiveTotals.ranged_hit
      : passiveTotals.melee_hit
    : 0;
  const passiveDmgBonus =
    effectKind === "damage" && passiveTotals
      ? isRanged
        ? passiveTotals.ranged_damage
        : passiveTotals.melee_damage
      : 0;
  const passiveHitSources: AcBreakdownItem[] = passiveTotals
    ? isRanged
      ? passiveTotals.rangedHitSources || []
      : passiveTotals.meleeHitSources || []
    : [];
  const passiveDmgSources: AcBreakdownItem[] =
    effectKind === "damage" && passiveTotals
      ? isRanged
        ? passiveTotals.rangedDamageSources || []
        : passiveTotals.meleeDamageSources || []
      : [];
  const hitHasAdvantage = passiveTotals
    ? isRanged
      ? passiveTotals.advantageTargets?.ranged_hit
      : passiveTotals.advantageTargets?.melee_hit
    : false;
  const hitHasDisadvantage = passiveTotals
    ? isRanged
      ? passiveTotals.disadvantageTargets?.ranged_hit
      : passiveTotals.disadvantageTargets?.melee_hit
    : false;
  const hitRollMode = resolveRollAdvantage(hitHasAdvantage, hitHasDisadvantage);

  const levelBonus = computeLevelBonus(act.levelBonusMode, charLevel);

  let toHitLabel = "";
  let damageLabel = "";
  let dmgFlat = 0;
  const rawDice = (act.damageDice || "").trim();
  const hitBreakdown: AcBreakdownItem[] = [];
  const dmgBreakdown: AcBreakdownItem[] = [];

  if (showHit || showDamage) {
    const isBothOrHit = !act.bonusTarget || act.bonusTarget === "both" || act.bonusTarget === "hit";
    const isBothOrDmg = !act.bonusTarget || act.bonusTarget === "both" || act.bonusTarget === "damage";

    const totalHit =
      (act.weaponStat === "none" ? 0 : mod) +
      (act.isProficient ? profBonus : 0) +
      (isBothOrHit ? Number(act.flatBonus || 0) : 0) +
      passiveHitBonus;
    toHitLabel = formatModifier(totalHit);

    if (act.weaponStat !== "none" && statSourceLabel) {
      hitBreakdown.push({ label: statSourceLabel, detail: formatModifier(mod) });
    }
    if (act.isProficient) {
      hitBreakdown.push({ label: "熟練加值", detail: formatModifier(profBonus) });
    }
    if (isBothOrHit && Number(act.flatBonus || 0) !== 0) {
      hitBreakdown.push({ label: "武器或額外加值", detail: formatModifier(Number(act.flatBonus)) });
    }
    hitBreakdown.push(...passiveHitSources);

    const addModToDmg = act.addModToDamage !== false;
    dmgFlat =
      (act.weaponStat === "none" || !addModToDmg ? 0 : mod) +
      (isBothOrDmg ? Number(act.flatBonus || 0) : 0) +
      levelBonus +
      passiveDmgBonus;
    damageLabel = rawDice
      ? `${rawDice}${dmgFlat !== 0 ? formatModifier(dmgFlat) : ""}`
      : dmgFlat !== 0
      ? `${dmgFlat}`
      : "1d4";

    if (rawDice) {
      dmgBreakdown.push({
        label: effectKind === "heal" ? "基礎治療骰" : effectKind === "temp_hp" ? "基礎臨時生命骰" : "基礎傷害骰",
        detail: rawDice
      });
    }
    if (act.weaponStat !== "none" && addModToDmg && statSourceLabel) {
      dmgBreakdown.push({ label: statSourceLabel, detail: formatModifier(mod) });
    }
    if (levelBonus !== 0) {
      dmgBreakdown.push({
        label: act.levelBonusMode === "half_level" ? "半角色等級加值" : "角色等級加值",
        detail: formatModifier(levelBonus)
      });
    }
    if (isBothOrDmg && Number(act.flatBonus || 0) !== 0) {
      dmgBreakdown.push({ label: "武器或額外加值", detail: formatModifier(Number(act.flatBonus)) });
    }
    dmgBreakdown.push(...passiveDmgSources);
  }

  const extraModes: ActionSubMode[] = Array.isArray(act.extraModes) ? act.extraModes : [];
  const masteryInfo = act.weaponMastery ? COMBAT_MASTERIES[act.weaponMastery] : null;
  const toppleDc = 8 + mod + profBonus;
  const hasPassives = Array.isArray(act.passiveBonuses) && act.passiveBonuses.length > 0;
  const effectiveRange = (act.range || act.weaponRange || "").trim();
  const hasMetaTraits = Boolean(
    effectiveRange ||
      (act.areaShape && act.areaShape !== "none") ||
      (act.duration || "").trim() ||
      act.isConcentration ||
      (act.appliedConditions && act.appliedConditions.length > 0)
  );

  let computedSaveDc = 0;
  if (act.hasSaveDc) {
    computedSaveDc =
      act.saveDcMode === "fixed"
        ? Number(act.saveDcFixed) || 12
        : 8 + profBonus + getAbilityModifier(tokenAbilities[act.saveDcAbility || "str"] || 10);
  }

  const maxCharges = act.hasRestTracker
    ? act.restMaxMode === "pb"
      ? profBonus
      : Math.max(1, Number(act.restMax) || 1)
    : 0;
  const currentCharges =
    act.restCurrent !== undefined
      ? Math.min(maxCharges, Math.max(0, Number(act.restCurrent)))
      : act.isRestUsed
      ? 0
      : maxCharges;

  const extraFormActions = activeForm?.extraActions || [];
  const hasActiveFormTraits = Boolean(
    activeForm &&
      (activeForm.speedNote ||
        (activeForm.darkvision && activeForm.darkvision > 0) ||
        (activeForm.blindsight && activeForm.blindsight > 0) ||
        (activeForm.tremorsense && activeForm.tremorsense > 0) ||
        (activeForm.truesight && activeForm.truesight > 0) ||
        (activeForm.immunities && activeForm.immunities.length > 0) ||
        (activeForm.resistances && activeForm.resistances.length > 0) ||
        (activeForm.vulnerabilities && activeForm.vulnerabilities.length > 0) ||
        (activeForm.conditionImmunities && activeForm.conditionImmunities.length > 0))
  );
  const hasFormCardContent = Boolean(
    activeForm && (hasActiveFormTraits || extraFormActions.length > 0)
  );
  const isHiddenCard = Boolean(act.isHidden);
  const isDepleted = Boolean(act.hasRestTracker && currentCharges <= 0);
  const restMode = getUnifiedRestMode(act);
  const restBadgeText = getRestShortBadge(act, true);
  const hasLayer2 = Boolean(
    showHit ||
      showDamage ||
      extraModes.length > 0 ||
      act.hasSaveDc ||
      (masteryInfo && masteryInfo.id !== "none") ||
      hasMetaTraits ||
      act.hasFormSwitch ||
      hasPassives ||
      act.embersId
  );

  return (
    <>
      <div
        ref={setNodeRef}
        style={style}
        {...(!isReadOnly ? { ...attributes, ...listeners } : {})}
        onClick={() => {
          if (!isDragging) {
            playClickSound();
            setDetailModalOpen(true);
          }
        }}
        className={cn(
          "relative border rounded-2xl shadow-sm flex flex-col overflow-hidden cursor-pointer select-none",
          isDepleted
            ? "bg-mirage-100/50 dark:bg-mirage-950/75"
            : "bg-white dark:bg-mirage-900/50",
          hasFormCardContent && isGrid && "col-span-2",
          isHiddenCard && "opacity-55 border-dashed",
          isDragging
            ? "border-[#bb99ff] ring-2 ring-[#bb99ff] shadow-[0_0_18px_rgba(187,153,255,0.45)] opacity-95"
            : isExpandedActiveForm
            ? cn(activeFormTheme.cardBorder, "transition-colors")
            : isDepleted
            ? "border-mirage-200/40 dark:border-mirage-800/40 transition-colors"
            : "border-mirage-200/70 dark:border-mirage-800/60 hover:border-mirage-300 dark:hover:border-mirage-700 transition-colors",
          isGrid && !hasFormCardContent ? "h-full" : ""
        )}
      >
        {/* Layer 1: Streamlined title header with active form badge */}
        <div className="flex items-center justify-between gap-2 px-3 pt-2.5 pb-1.5 relative group/header">
          <div className={cn("flex items-center gap-1.5 min-w-0 flex-1 transition-opacity", isDepleted && "opacity-40 grayscale")}>
            {isHiddenCard && <EyeClosedIcon className="size-3.5 text-mirage-400 shrink-0" />}
            <span className="font-bold text-[16px] text-mirage-900 dark:text-mirage-50 truncate">
              {act.name}
            </span>
            {activeForm?.formName && (
              <span
                className={cn(
                  "text-[10.5px] font-black px-2 py-0.2 rounded-full shadow-sm shrink-0",
                  activeFormTheme.badge
                )}
              >
                {activeForm.formName}
              </span>
            )}
          </div>

          <div className={cn("flex items-center gap-1 shrink-0 group-hover/header:opacity-0 transition-opacity", isDepleted && "opacity-40 grayscale")}>
            {act.type !== "note" && (
              <span className={cn("text-[10.5px] px-2 py-0.2 rounded-full font-bold", getTypeBadge(act.type))}>
                {SHORT_ACTION_TYPE_LABELS[act.type] || ALL_ACTION_TYPES[act.type] || act.type}
              </span>
            )}
          </div>

          {!isReadOnly && (
            <div
              onPointerDown={e => e.stopPropagation()}
              onClick={e => e.stopPropagation()}
              className="absolute right-2 top-2 flex gap-1 shrink-0 opacity-0 group-hover/header:opacity-100 transition-opacity bg-white/95 dark:bg-[#1e2235]/95 backdrop-blur-sm px-1.5 py-0.5 rounded-full shadow-md z-10 border border-mirage-200 dark:border-white/15"
            >
              {role === "GM" && onToggleHidden && (
                <button
                  onClick={() => {
                    playClickSound();
                    onToggleHidden(act);
                  }}
                  aria-label={isHiddenCard ? "對玩家顯示" : "對玩家隱藏"}
                  className={cn(
                    "p-1 rounded-full outline-none transition-colors",
                    isHiddenCard ? "text-amber-400 hover:text-emerald-400" : "text-emerald-400 hover:text-mirage-400"
                  )}
                >
                  {isHiddenCard ? <EyeClosedIcon className="size-3.5" /> : <EyeOpenIcon className="size-3.5" />}
                </button>
              )}
              <button
                onClick={() => {
                  playClickSound();
                  onEdit(act);
                }}
                aria-label="編輯"
                className="p-1 rounded-full text-mirage-400 hover:text-primary outline-none"
              >
                <Pencil1Icon className="size-3.5" />
              </button>
              <button
                onClick={() => {
                  playClickSound();
                  if (confirmDelete) {
                    onDelete(act.id);
                  } else {
                    setConfirmDelete(true);
                    setTimeout(() => setConfirmDelete(false), 3000);
                  }
                }}
                aria-label="刪除"
                className={cn("p-1 rounded-full outline-none transition-colors", confirmDelete ? "text-red-500" : "text-mirage-400 hover:text-red-500")}
              >
                {confirmDelete ? <Cross2Icon className="size-3.5" /> : <TrashIcon className="size-3.5" />}
              </button>
            </div>
          )}
        </div>

        {/* Layer 2: Core interactive roll pills + compact hover micro-icons */}
        {hasLayer2 && (
          <div
            onPointerDown={e => e.stopPropagation()}
            className={cn(
              "px-3 pb-2 flex flex-wrap gap-1.5 items-center transition-opacity",
              isDepleted && "opacity-35 grayscale"
            )}
          >
            {showHit && (
              <div className="relative inline-flex items-center">
                <FloatingHoverCard
                  cardWidth={220}
                  content={
                    <div className="flex flex-col gap-1">
                      <div className="font-black text-sky-400 border-b border-white/10 pb-1 flex items-center justify-between">
                        <span>{isRanged ? "遠程命中" : "近戰命中"}</span>
                        <span className="font-mono">{toHitLabel}</span>
                      </div>
                      {hitBreakdown.length === 0 ? (
                        <span className="text-[11px] text-gray-300">無額外調整值</span>
                      ) : (
                        hitBreakdown.map((item, idx) => (
                          <div key={idx} className="flex items-center justify-between gap-2 text-[11px] font-bold">
                            <span className="text-gray-300 truncate">{item.label}</span>
                            <span className="text-white font-mono shrink-0">{item.detail}</span>
                          </div>
                        ))
                      )}
                      {hitRollMode === "ADVANTAGE" && (
                        <div className="text-[11px] font-black text-emerald-400 pt-0.5">
                          攻擊檢定具有優勢
                        </div>
                      )}
                      {hitRollMode === "DISADVANTAGE" && (
                        <div className="text-[11px] font-black text-rose-400 pt-0.5">
                          攻擊檢定具有劣勢
                        </div>
                      )}
                      <div className="text-[10px] text-gray-400 pt-1 border-t border-white/10">
                        右鍵可選擇優勢或劣勢擲骰
                      </div>
                    </div>
                  }
                >
                  <button
                    onClick={e => {
                      e.stopPropagation();
                      playClickSound();
                      setHitAdvMenuOpen(false);
                      rollDice(
                        "1d20",
                        parseInt(toHitLabel) || 0,
                        `${act.name}命中`,
                        undefined,
                        hitRollMode
                      );
                    }}
                    onContextMenu={e => {
                      e.preventDefault();
                      e.stopPropagation();
                      playClickSound();
                      setHitAdvMenuOpen(prev => !prev);
                    }}
                    className="inline-flex items-center gap-1 bg-sky-100 dark:bg-sky-500/20 text-sky-800 dark:text-sky-200 px-2.5 py-0.5 rounded-full text-[12px] font-black border border-sky-300 dark:border-sky-400/40 cursor-pointer hover:brightness-110 shadow-sm transition-transform hover:-translate-y-0.5 outline-none"
                  >
                    <HitBadgeIcon />
                    <span>{toHitLabel}</span>
                    {hitRollMode === "ADVANTAGE" && (
                      <span className="text-[10px] text-emerald-400 font-black">優</span>
                    )}
                    {hitRollMode === "DISADVANTAGE" && (
                      <span className="text-[10px] text-rose-400 font-black">劣</span>
                    )}
                  </button>
                </FloatingHoverCard>

                {hitAdvMenuOpen && (
                  <div
                    onMouseDown={e => e.stopPropagation()}
                    onClick={e => e.stopPropagation()}
                    className="absolute left-0 top-full mt-1 z-40 flex items-center gap-1 p-1 rounded-full bg-[#232739] border border-[#bb99ff]/50 shadow-xl animate-in fade-in zoom-in-95"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        setHitAdvMenuOpen(false);
                        rollDice("1d20", parseInt(toHitLabel) || 0, `${act.name}命中`, undefined, "ADVANTAGE");
                      }}
                      className="px-2 py-0.5 rounded-full bg-emerald-500/25 hover:bg-emerald-500/40 text-emerald-300 text-[10.5px] font-black outline-none whitespace-nowrap"
                    >
                      優勢
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        setHitAdvMenuOpen(false);
                        rollDice("1d20", parseInt(toHitLabel) || 0, `${act.name}命中`, undefined, "DISADVANTAGE");
                      }}
                      className="px-2 py-0.5 rounded-full bg-rose-500/25 hover:bg-rose-500/40 text-rose-300 text-[10.5px] font-black outline-none whitespace-nowrap"
                    >
                      劣勢
                    </button>
                  </div>
                )}
              </div>
            )}

            {showDamage && (
              <FloatingHoverCard
                cardWidth={220}
                content={
                  <div className="flex flex-col gap-1">
                    <div
                      className={cn(
                        "font-black border-b border-white/10 pb-1 flex items-center justify-between",
                        effectKind === "heal"
                          ? "text-emerald-400"
                          : effectKind === "temp_hp"
                          ? "text-cyan-400"
                          : "text-rose-400"
                      )}
                    >
                      <span>
                        {effectKind === "heal"
                          ? "治療組成"
                          : effectKind === "temp_hp"
                          ? "臨時生命組成"
                          : "傷害組成"}
                      </span>
                      <span className="font-mono">{damageLabel}</span>
                    </div>
                    {dmgBreakdown.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-2 text-[11px] font-bold">
                        <span className="text-gray-300 truncate">{item.label}</span>
                        <span className="text-white font-mono shrink-0">{item.detail}</span>
                      </div>
                    ))}
                    {effectKind === "damage" && act.damageType && act.damageType !== "none" && (
                      <div className="flex items-center justify-between text-[11px] font-bold pt-0.5 border-t border-white/10">
                        <span className="text-gray-400">傷害類型</span>
                        <span className="text-rose-300">{DAMAGE_TYPES[act.damageType] || act.damageType}</span>
                      </div>
                    )}
                    {effectKind === "damage" && rawDice && (
                      <div className="text-[10px] text-amber-300 pt-1 border-t border-white/10">
                        右鍵直接擲重擊雙倍骰 {doubleDiceExpression(rawDice)}
                      </div>
                    )}
                  </div>
                }
              >
                <button
                  onClick={e => {
                    e.stopPropagation();
                    if (effectKind === "heal") playHealingSound();
                    else playClickSound();
                    const rollTitle =
                      effectKind === "heal"
                        ? `${act.name}治療`
                        : effectKind === "temp_hp"
                        ? `${act.name}臨時生命`
                        : `${act.name}`;
                    rollDice(rawDice || "0", dmgFlat, rollTitle);
                  }}
                  onContextMenu={e => {
                    if (effectKind !== "damage" || !rawDice) return;
                    e.preventDefault();
                    e.stopPropagation();
                    playClickSound();
                    rollDice(doubleDiceExpression(rawDice), dmgFlat, `${act.name}重擊`);
                  }}
                  className={cn(
                    "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[12px] font-black border cursor-pointer shadow-sm transition-transform hover:-translate-y-0.5 hover:brightness-110 outline-none",
                    effectKind === "heal"
                      ? "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-400/40"
                      : effectKind === "temp_hp"
                      ? "bg-cyan-100 dark:bg-cyan-500/20 text-cyan-800 dark:text-cyan-200 border-cyan-300 dark:border-cyan-400/40"
                      : "bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-200 border-rose-300 dark:border-rose-400/40"
                  )}
                >
                  {effectKind === "heal" ? (
                    <HealBadgeIcon />
                  ) : effectKind === "temp_hp" ? (
                    <ShieldBadgeIcon />
                  ) : (
                    <DamageBadgeIcon />
                  )}
                  <span>{damageLabel}</span>
                  {effectKind === "heal" ? (
                    <span className="opacity-85 font-bold">治療</span>
                  ) : effectKind === "temp_hp" ? (
                    <span className="opacity-85 font-bold">臨時</span>
                  ) : (
                    act.damageType &&
                    act.damageType !== "none" && (
                      <span className="opacity-85 font-bold">
                        {DAMAGE_TYPES[act.damageType] || act.damageType}
                      </span>
                    )
                  )}
                </button>
              </FloatingHoverCard>
            )}

            {/* Extra / Alternative Roll Pills */}
            {extraModes.map(sub => {
              const st = computeSubModeStats(
                sub,
                profBonus,
                tokenAbilities,
                charLevel,
                passiveTotals,
                isRanged
              );
              if (!st.rollLabel && !sub.hasHit) return null;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={e => {
                    e.stopPropagation();
                    if (st.effectKind === "heal") playHealingSound();
                    else playClickSound();
                    if (st.rollLabel) {
                      rollDice(st.diceStr || "0", st.flatTotal, `${act.name}・${sub.label}`);
                    } else if (sub.hasHit) {
                      rollDice("1d20", st.hitTotal, `${act.name}・${sub.label}命中`);
                    }
                  }}
                  onContextMenu={e => {
                    if (st.effectKind !== "damage" || !st.diceStr) return;
                    e.preventDefault();
                    e.stopPropagation();
                    playClickSound();
                    rollDice(
                      doubleDiceExpression(st.diceStr),
                      st.flatTotal,
                      `${act.name}・${sub.label}重擊`
                    );
                  }}
                  title={
                    st.effectKind === "damage" && st.diceStr
                      ? `${sub.label}：左鍵擲骰，右鍵重擊雙倍骰`
                      : sub.note || `${sub.label}：點擊擲骰`
                  }
                  className={cn(
                    "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-black border cursor-pointer hover:brightness-110 transition-transform hover:-translate-y-0.5 outline-none",
                    st.effectKind === "heal"
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-200 border-emerald-400/40"
                      : st.effectKind === "temp_hp"
                      ? "bg-cyan-500/15 text-cyan-700 dark:text-cyan-200 border-cyan-400/40"
                      : "bg-orange-500/15 text-orange-700 dark:text-orange-200 border-orange-400/40"
                  )}
                >
                  <span>{sub.label}</span>
                  {st.rollLabel && <span>{st.rollLabel}</span>}
                </button>
              );
            })}

            {/* Compact Save or Check DC indicator with hover details */}
            {act.hasSaveDc && computedSaveDc > 0 && (() => {
              const dcInfo = formatTargetDcInfo(computedSaveDc, act);
              return (
                <FloatingHoverCard
                  cardWidth={195}
                  content={
                    <div className="flex flex-col gap-0.5 text-[11px] font-bold">
                      <div className="font-black text-[#bb99ff]">{dcInfo.title}</div>
                      <div className="text-gray-300">{dcInfo.subtitle}</div>
                    </div>
                  }
                >
                  <span className="bg-violet-100 dark:bg-violet-500/20 text-violet-800 dark:text-violet-200 px-2 py-0.5 rounded-full text-[10.5px] font-black border border-violet-300 dark:border-violet-400/35">
                    DC {computedSaveDc}
                  </span>
                </FloatingHoverCard>
              );
            })()}

            {/* Compact Weapon Mastery micro-badge with hover summary */}
            {masteryInfo && masteryInfo.id !== "none" && (
              <FloatingHoverCard
                cardWidth={240}
                content={
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between font-black text-amber-400 border-b border-white/10 pb-1">
                      <span>戰鬥專精：{masteryInfo.name}</span>
                      {masteryInfo.hasToppleSave && (
                        <span className="text-[10.5px] text-[#bb99ff]">DC {toppleDc}</span>
                      )}
                    </div>
                    <div className="text-[11px] text-gray-300 font-bold">
                      {masteryInfo.trigger}
                    </div>
                    <div className="text-[11.5px] text-gray-200 leading-relaxed">
                      {renderHighlightedMasteryText(masteryInfo.summary)}
                    </div>
                  </div>
                }
              >
                <span className="inline-flex items-center gap-0.5 bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-200 px-2 py-0.5 rounded-full text-[10.5px] font-black border border-amber-300 dark:border-amber-400/35">
                  <SparklesStarIcon className="size-2.5" />
                  <span>{masteryInfo.name}</span>
                </span>
              </FloatingHoverCard>
            )}

            {/* Folded meta info micro-icon (Range, Area, Duration, Concentration, Conditions) */}
            {hasMetaTraits && (
              <FloatingHoverCard
                cardWidth={215}
                content={
                  <div className="flex flex-col gap-1 text-[11px]">
                    {effectiveRange && (
                      <div className="flex justify-between gap-2 font-bold">
                        <span className="text-gray-400">距離</span>
                        <span className="text-emerald-300">{effectiveRange}</span>
                      </div>
                    )}
                    {act.areaShape && act.areaShape !== "none" && (
                      <div className="flex justify-between gap-2 font-bold">
                        <span className="text-gray-400">範圍</span>
                        <span className="text-amber-300">
                          {AOE_SHAPES[act.areaShape]} {act.areaSize || ""}
                        </span>
                      </div>
                    )}
                    {(act.duration || act.isConcentration) && (
                      <div className="flex justify-between gap-2 font-bold">
                        <span className="text-gray-400">持續</span>
                        <span className="text-sky-300">
                          {act.isConcentration ? "專注・" : ""}
                          {act.duration || "瞬間"}
                        </span>
                      </div>
                    )}
                    {act.appliedConditions && act.appliedConditions.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1 border-t border-white/10">
                        {act.appliedConditions.map((cid: string) => (
                          <span
                            key={cid}
                            className="px-2 py-0.2 rounded-full bg-rose-500/20 text-rose-200 text-[10px] font-black"
                          >
                            {CONDITIONS_2024[cid] || cid}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                }
              >
                <span className="w-6 h-6 rounded-full bg-mirage-100 dark:bg-white/10 text-emerald-500 dark:text-emerald-300 inline-flex items-center justify-center border border-mirage-200 dark:border-white/15">
                  {act.isConcentration ? (
                    <ConcentrationIcon className="size-3 text-amber-400" />
                  ) : (
                    <RangeTargetIcon className="size-3" />
                  )}
                </span>
              </FloatingHoverCard>
            )}

            {act.hasFormSwitch && !isReadOnly && (
              <button
                onClick={e => {
                  e.stopPropagation();
                  playClickSound();
                  if (onToggleFormSwitch) onToggleFormSwitch(act);
                }}
                className={cn(
                  "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black border transition-all cursor-pointer shadow-sm outline-none",
                  isExpandedActiveForm
                    ? activeFormTheme.activeButton
                    : "bg-purple-100 dark:bg-purple-500/20 text-purple-800 dark:text-purple-200 border-purple-300 dark:border-purple-400/40"
                )}
              >
                <MorphIcon />
                <span>{isExpandedActiveForm ? "切換" : "變身"}</span>
              </button>
            )}

            {!act.hasFormSwitch && hasPassives && !isReadOnly && (
              <button
                onClick={e => {
                  e.stopPropagation();
                  playClickSound();
                  onUpdate({ ...act, isPassiveActive: act.isPassiveActive === false });
                }}
                className={cn(
                  "px-2 py-0.5 rounded-full text-[10.5px] font-black border transition-all cursor-pointer outline-none",
                  act.isPassiveActive !== false
                    ? "bg-indigo-100 dark:bg-indigo-500/20 text-indigo-800 dark:text-indigo-200 border-indigo-300 dark:border-indigo-400/40"
                    : "bg-mirage-100 dark:bg-mirage-800 text-mirage-400 border-transparent"
                )}
              >
                {act.isPassiveActive !== false ? "生效" : "停用"}
              </button>
            )}

            {act.embersId && (canCastEmbers ?? role === "GM") && (
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  playClickSound();
                  castEmbersSpell(act.embersId, act.embersVariants || {});
                }}
                title="施放特效"
                className="w-6 h-6 rounded-full bg-orange-500/15 text-orange-400 border border-orange-400/35 hover:bg-orange-500/25 inline-flex items-center justify-center outline-none"
              >
                <WandSparkIcon className="size-3" />
              </button>
            )}
          </div>
        )}

        {/* Layer 3: Side-by-side non-clickable thumbnail and clean preview */}
        {(act.imageUrl || act.description) ? (
          <div
            className={cn(
              "px-3 pb-3 flex items-start gap-2.5 flex-grow transition-opacity",
              act.hasRestTracker && !hasFormCardContent && "pb-9",
              isDepleted && "opacity-35 grayscale"
            )}
          >
            {act.imageUrl && (
              <CroppedImage
                src={act.imageUrl}
                alt={act.name}
                crop={act.imageCrop}
                containerClassName="w-10 h-10 rounded-xl shrink-0 border border-mirage-200 dark:border-white/15 bg-black/25 pointer-events-none"
              />
            )}
            {act.description && (
              <div className="flex-1 min-w-0 text-[12.5px] font-normal text-mirage-600 dark:text-mirage-300 leading-relaxed line-clamp-2 break-words">
                {stripRichTextFormatting(act.description)}
              </div>
            )}
          </div>
        ) : act.hasRestTracker && !hasFormCardContent ? (
          <div className="h-7 shrink-0" />
        ) : null}

        {/* Layer 4: Active Form Traits & Exclusive Actions */}
        {activeForm && hasFormCardContent && (
          <div
            onPointerDown={e => e.stopPropagation()}
            onClick={e => e.stopPropagation()}
            className={cn(
              "mx-3 mb-3 p-3 rounded-2xl border flex flex-col gap-2 transition-opacity",
              activeFormTheme.panel,
              act.hasRestTracker && "mb-9",
              isDepleted && "opacity-35 grayscale"
            )}
          >
            {hasActiveFormTraits && (
              <div className="flex flex-wrap gap-1.5 text-[11px] font-black">
                {activeForm.speedNote && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/30">
                    <SpeedBootIcon />
                    <span>{activeForm.speedNote}</span>
                  </span>
                )}
                {activeForm.darkvision && activeForm.darkvision > 0 ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                    <EyeVisionIcon />
                    <span>黑暗 {activeForm.darkvision} 呎</span>
                  </span>
                ) : null}
                {activeForm.blindsight && activeForm.blindsight > 0 ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                    <EyeVisionIcon />
                    <span>盲視 {activeForm.blindsight} 呎</span>
                  </span>
                ) : null}
                {activeForm.tremorsense && activeForm.tremorsense > 0 ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                    <EyeVisionIcon />
                    <span>震顫 {activeForm.tremorsense} 呎</span>
                  </span>
                ) : null}
                {activeForm.truesight && activeForm.truesight > 0 ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                    <EyeVisionIcon />
                    <span>真實 {activeForm.truesight} 呎</span>
                  </span>
                ) : null}
                {(activeForm.immunities || []).map((im: string) => (
                  <span
                    key={`imm-${im}`}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-400/30"
                  >
                    <ImmunityStarIcon />
                    <span>{DAMAGE_TYPES[im] || im}</span>
                  </span>
                ))}
                {(activeForm.resistances || []).map((r: string) => (
                  <span
                    key={`res-${r}`}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30"
                  >
                    <ResistShieldIcon />
                    <span>{DAMAGE_TYPES[r] || r}</span>
                  </span>
                ))}
                {(activeForm.vulnerabilities || []).map((v: string) => (
                  <span
                    key={`vul-${v}`}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-400/30"
                  >
                    <VulnerableCrackIcon />
                    <span>{DAMAGE_TYPES[v] || v}</span>
                  </span>
                ))}
                {(activeForm.conditionImmunities || []).map((ci: string) => (
                  <span
                    key={`ci-${ci}`}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-200 border border-rose-400/35"
                  >
                    <ConditionBanIcon />
                    <span>{CONDITIONS_2024[ci] || ci}</span>
                  </span>
                ))}
              </div>
            )}

            {extraFormActions.map((ea: any) => {
              let eaMod = 0;
              if (ea.hitStat === "finesse") {
                eaMod = Math.max(getAbilityModifier(tokenAbilities.str), getAbilityModifier(tokenAbilities.dex));
              } else if (ea.hitStat && ea.hitStat !== "none" && ea.hitStat !== "flat") {
                eaMod = getAbilityModifier(tokenAbilities[ea.hitStat] || 10);
              }
              const eaHit =
                ea.hitStat === "flat"
                  ? Number(ea.flatHit || 0)
                  : eaMod + (ea.isProficient !== false ? profBonus : 0) + Number(ea.flatHit || 0);
              const eaDmgBonus =
                (ea.hitStat !== "none" && ea.hitStat !== "flat" && ea.addModToDamage !== false ? eaMod : 0) +
                Number(ea.damageBonus || 0);
              const eaDmgStr = `${ea.damageDice || "1d6"}${eaDmgBonus !== 0 ? formatModifier(eaDmgBonus) : ""}`;

              return (
                <div
                  key={ea.id}
                  className="flex flex-col gap-1 bg-black/15 dark:bg-black/30 rounded-xl px-3 py-2"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[13px] font-black text-mirage-900 dark:text-white">
                      {ea.name}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {ea.hitStat !== "none" && (
                        <button
                          type="button"
                          onClick={() => {
                            playClickSound();
                            rollDice("1d20", eaHit, `${ea.name}命中`);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-sky-500/20 text-sky-200 border border-sky-400/40 outline-none hover:brightness-110"
                        >
                          <HitBadgeIcon />
                          <span>{formatModifier(eaHit)}</span>
                        </button>
                      )}
                      {ea.damageDice && (
                        <button
                          type="button"
                          onClick={() => {
                            playClickSound();
                            rollDice(ea.damageDice, eaDmgBonus, `${ea.name}傷害`);
                          }}
                          onContextMenu={e => {
                            e.preventDefault();
                            playClickSound();
                            rollDice(doubleDiceExpression(ea.damageDice), eaDmgBonus, `${ea.name}重擊`);
                          }}
                          title="左鍵普通傷害，右鍵重擊雙倍骰"
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-rose-500/20 text-rose-200 border border-rose-400/40 outline-none hover:brightness-110"
                        >
                          <DamageBadgeIcon />
                          <span>{eaDmgStr}</span>
                          {ea.damageType && ea.damageType !== "none" && (
                            <span>{DAMAGE_TYPES[ea.damageType]}</span>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                  {ea.description && (
                    <p className="text-xs text-mirage-600 dark:text-gray-300 leading-relaxed whitespace-pre-wrap">
                      {ea.description}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Bottom-Right Multi-Charge Tracker */}
        {act.hasRestTracker && (
          <div
            onPointerDown={e => e.stopPropagation()}
            onClick={e => e.stopPropagation()}
            className="absolute bottom-2 right-2.5 flex items-center gap-1.5 z-10"
          >
            {maxCharges > 8 ? (
              <div className="flex items-center gap-1.5 bg-mirage-100 dark:bg-mirage-950/90 px-2 py-0.5 rounded-full border border-mirage-200 dark:border-mirage-700 shadow-sm text-[11px] font-black">
                <span className="text-[10px] text-mirage-500">{restBadgeText}</span>
                <button
                  type="button"
                  disabled={isReadOnly || currentCharges <= 0}
                  onClick={() => {
                    playClickSound();
                    const nextVal = Math.max(0, currentCharges - 1);
                    onUpdate({ ...act, restCurrent: nextVal, isRestUsed: nextVal === 0 });
                  }}
                  className="w-4 h-4 rounded-full bg-mirage-200 dark:bg-mirage-800 flex items-center justify-center disabled:opacity-35 outline-none"
                >
                  -
                </button>
                <span className="font-mono text-[#bb99ff]">
                  {currentCharges}/{maxCharges}
                </span>
                <button
                  type="button"
                  disabled={isReadOnly || currentCharges >= maxCharges}
                  onClick={() => {
                    playClickSound();
                    const nextVal = Math.min(maxCharges, currentCharges + 1);
                    onUpdate({ ...act, restCurrent: nextVal, isRestUsed: nextVal === 0 });
                  }}
                  className="w-4 h-4 rounded-full bg-mirage-200 dark:bg-mirage-800 flex items-center justify-center disabled:opacity-35 outline-none"
                >
                  +
                </button>
              </div>
            ) : maxCharges > 1 ? (
              <div className="flex items-center gap-1 bg-mirage-100 dark:bg-mirage-950/90 px-2 py-0.5 rounded-full border border-mirage-200 dark:border-mirage-700 shadow-sm">
                <span className="text-[10px] font-black text-mirage-500 mr-0.5">
                  {restBadgeText}
                </span>
                {Array.from({ length: maxCharges }).map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={isReadOnly}
                    onClick={() => {
                      playClickSound();
                      const nextVal = idx + 1 === currentCharges ? idx : idx + 1;
                      onUpdate({
                        ...act,
                        restCurrent: nextVal,
                        isRestUsed: nextVal === 0
                      });
                    }}
                    className={cn(
                      "w-2.5 h-2.5 rounded-full border transition-all outline-none",
                      idx < currentCharges
                        ? restMode === "manual"
                          ? "bg-[#bb99ff] border-[#bb99ff]"
                          : restMode === "short_full"
                          ? "bg-emerald-500 border-emerald-400"
                          : "bg-blue-500 border-blue-400"
                        : "border-mirage-400 dark:border-mirage-600 bg-transparent"
                    )}
                  />
                ))}
              </div>
            ) : (
              <button
                onClick={() => {
                  playClickSound();
                  const nextUsed = !act.isRestUsed;
                  onUpdate({
                    ...act,
                    isRestUsed: nextUsed,
                    restCurrent: nextUsed ? 0 : 1
                  });
                }}
                className={cn(
                  "px-2.5 py-0.5 rounded-full text-[10px] font-black shrink-0 transition-all shadow-sm cursor-pointer border",
                  act.isRestUsed
                    ? "bg-mirage-100 dark:bg-mirage-800 text-mirage-400 border-mirage-200 dark:border-mirage-700"
                    : restMode === "manual"
                    ? "bg-[#bb99ff] text-slate-950 border-[#bb99ff] hover:opacity-90"
                    : restMode === "short_full"
                    ? "bg-emerald-600 text-white border-emerald-500 hover:bg-emerald-700"
                    : "bg-blue-600 text-white border-blue-500 hover:bg-blue-700"
                )}
              >
                {act.rechargeRange ? `充能 ${act.rechargeRange}` : restBadgeText}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Full-page action detail view */}
      {detailModalOpen &&
        createPortal(
          <div className="fixed inset-0 z-[180] flex flex-col bg-mirage-50 dark:bg-mirage-950 animate-in fade-in duration-150">
            <ActionDetailContent
              act={act}
              profBonus={profBonus}
              charLevel={charLevel}
              tokenAbilities={tokenAbilities}
              passiveTotals={passiveTotals}
              fullPage={true}
              onClose={() => {
                playClickSound();
                setDetailModalOpen(false);
              }}
              onOpenLightbox={() => setLightboxOpen(true)}
            />
          </div>,
          document.body
        )}

      {lightboxOpen && act.imageUrl && (
        <LightboxOverlay
          src={act.imageUrl}
          title={act.name}
          onClose={() => {
            playClickSound();
            setLightboxOpen(false);
          }}
        />
      )}
    </>
  );
});

export const THEME_COLORS: Record<string, { bg: string, border: string, text: string }> = {
  emerald: { bg: "bg-emerald-500", border: "border-emerald-500", text: "text-emerald-500" },
  teal: { bg: "bg-teal-500", border: "border-teal-500", text: "text-teal-500" },
  cyan: { bg: "bg-cyan-500", border: "border-cyan-500", text: "text-cyan-500" },
  blue: { bg: "bg-blue-500", border: "border-blue-500", text: "text-blue-500" },
  indigo: { bg: "bg-indigo-500", border: "border-indigo-500", text: "text-indigo-500" },
  violet: { bg: "bg-violet-500", border: "border-violet-500", text: "text-violet-500" },
  purple: { bg: "bg-purple-500", border: "border-purple-500", text: "text-purple-500" },
  pink: { bg: "bg-pink-500", border: "border-pink-500", text: "text-pink-500" },
  rose: { bg: "bg-rose-500", border: "border-rose-500", text: "text-rose-500" },
  red: { bg: "bg-red-500", border: "border-red-500", text: "text-red-500" },
  orange: { bg: "bg-orange-500", border: "border-orange-500", text: "text-orange-500" },
  amber: { bg: "bg-amber-500", border: "border-amber-500", text: "text-amber-500" },
};

const getSliderThumbClass = (colorName: string) => {
  const map: Record<string, string> = {
    emerald: "[&::-webkit-slider-thumb]:bg-emerald-500 [&::-moz-range-thumb]:bg-emerald-500",
    teal: "[&::-webkit-slider-thumb]:bg-teal-500 [&::-moz-range-thumb]:bg-teal-500",
    cyan: "[&::-webkit-slider-thumb]:bg-cyan-500 [&::-moz-range-thumb]:bg-cyan-500",
    blue: "[&::-webkit-slider-thumb]:bg-blue-500 [&::-moz-range-thumb]:bg-blue-500",
    indigo: "[&::-webkit-slider-thumb]:bg-indigo-500 [&::-moz-range-thumb]:bg-indigo-500",
    violet: "[&::-webkit-slider-thumb]:bg-violet-500 [&::-moz-range-thumb]:bg-violet-500",
    purple: "[&::-webkit-slider-thumb]:bg-purple-500 [&::-moz-range-thumb]:bg-purple-500",
    pink: "[&::-webkit-slider-thumb]:bg-pink-500 [&::-moz-range-thumb]:bg-pink-500",
    rose: "[&::-webkit-slider-thumb]:bg-rose-500 [&::-moz-range-thumb]:bg-rose-500",
    red: "[&::-webkit-slider-thumb]:bg-red-500 [&::-moz-range-thumb]:bg-red-500",
    orange: "[&::-webkit-slider-thumb]:bg-orange-500 [&::-moz-range-thumb]:bg-orange-500",
    amber: "[&::-webkit-slider-thumb]:bg-amber-500 [&::-moz-range-thumb]:bg-amber-500",
    slate: "[&::-webkit-slider-thumb]:bg-slate-500 [&::-moz-range-thumb]:bg-slate-500"
  };
  return map[colorName] || map.amber;
};

export const TRACKER_ICONS: Record<string, JSX.Element> = {
  circle: <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="8" /></svg>,
  star: <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>,
  heart: <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" /></svg>,
  bolt: <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" /></svg>,
  shield: <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z" /></svg>,
  sword: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.5 17.5L3 6V3h3l11.5 11.5" /><path d="M13 19l6-6" /><path d="M16 16l4 4" /><path d="M19 21l2-2" /></svg>,
  droplet: <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" /></svg>,
  flame: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z" /></svg>,
  skull: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="12" r="1" /><circle cx="15" cy="12" r="1" /><path d="M8 20v2h8v-2" /><path d="M12.5 17l-.5-1-.5 1h1z" /><path d="M16 20a2 2 0 0 0 1.56-3.25 8 8 0 1 0-11.12 0A2 2 0 0 0 8 20" /></svg>,
  sun: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2" /><path d="M12 20v2" /><path d="M4.93 4.93l1.41 1.41" /><path d="M17.66 17.66l1.41 1.41" /><path d="M2 12h2" /><path d="M20 12h2" /><path d="M6.34 17.66l-1.41 1.41" /><path d="M19.07 4.93l-1.41 1.41" /></svg>,
  moon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" /></svg>,
  eye: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>,
  bow: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 5 5 19" /><path d="M15 5h4v4" /><path d="M5 15v4h4" /><path d="M7 7c5 1 9 5 10 10" /></svg>,
  gem: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="6 3 18 3 22 9 12 22 2 9 6 3" /><line x1="2" y1="9" x2="22" y2="9" /></svg>,
  potion: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 3h6" /><path d="M10 3v5l-4.5 7.5A3 3 0 0 0 8 20h8a3 3 0 0 0 2.5-4.5L14 8V3" /></svg>,
  leaf: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" /><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" /></svg>,
};

export const JOURNAL_TAGS = [
  { id: "trait", label: "特質", color: "text-amber-700 dark:text-amber-400", bg: "bg-amber-500/15" },
  { id: "npc", label: "人物", color: "text-blue-700 dark:text-blue-400", bg: "bg-blue-500/15" },
  { id: "location", label: "地點", color: "text-emerald-700 dark:text-emerald-400", bg: "bg-emerald-500/15" },
  { id: "quest", label: "任務", color: "text-purple-700 dark:text-purple-400", bg: "bg-purple-500/15" },
  { id: "loot", label: "戰利品", color: "text-orange-700 dark:text-orange-400", bg: "bg-orange-500/15" },
  { id: "other", label: "其他", color: "text-slate-700 dark:text-slate-400", bg: "bg-slate-500/15" }
];
export const CopyClipboardIcon = ({ className = "size-3" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="9" y="9" width="13" height="13" rx="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);

export const ChecklistIcon = ({ className = "size-3.5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m3 17 2 2 4-4" />
    <path d="m3 7 2 2 4-4" />
    <line x1="13" y1="6" x2="21" y2="6" />
    <line x1="13" y1="12" x2="21" y2="12" />
    <line x1="13" y1="18" x2="21" y2="18" />
  </svg>
);
export interface JournalPaperTheme {
  id: string;
  label: string;
  bg: string;
  text: string;
  border: string;
  accent: string;
}

// 12 curated paper and manuscript themes
export const JOURNAL_PAPER_THEMES: JournalPaperTheme[] = [
  { id: "panel", label: "深色面板", bg: "#2d3143", text: "#f3f4f6", border: "rgba(255, 255, 255, 0.14)", accent: "#bb99ff" },
  { id: "vellum", label: "象牙羊皮", bg: "#fbf7ec", text: "#2c1e16", border: "rgba(120, 85, 58, 0.28)", accent: "#9a3412" },
  { id: "standard", label: "泛黃手札", bg: "#f4e4bc", text: "#3e2723", border: "rgba(141, 110, 99, 0.3)", accent: "#b45309" },
  { id: "gilded_letter", label: "燙金信箋", bg: "#f9f3e5", text: "#3b2314", border: "rgba(180, 83, 9, 0.3)", accent: "#b45309" },
  { id: "official", label: "官方文獻", bg: "#f5f5f0", text: "#001f4d", border: "rgba(30, 64, 175, 0.24)", accent: "#2563eb" },
  { id: "herbarium", label: "植物手札", bg: "#e8ece2", text: "#1f3326", border: "rgba(21, 128, 61, 0.28)", accent: "#15803d" },
  { id: "academic", label: "探險皮冊", bg: "#5c4033", text: "#f0d4ae", border: "rgba(245, 158, 11, 0.32)", accent: "#fbbf24" },
  { id: "blueprint", label: "航海藍圖", bg: "#16324f", text: "#e0f2fe", border: "rgba(56, 189, 248, 0.32)", accent: "#38bdf8" },
  { id: "arcane", label: "奧術星輝", bg: "#1e1b4b", text: "#e0e7ff", border: "rgba(168, 85, 247, 0.32)", accent: "#c084fc" },
  { id: "nature", label: "翠林古卷", bg: "#14291e", text: "#dcfce7", border: "rgba(34, 197, 94, 0.28)", accent: "#4ade80" },
  { id: "blood", label: "染血秘卷", bg: "#2a0808", text: "#ffd0d0", border: "rgba(239, 68, 68, 0.3)", accent: "#f87171" },
  { id: "shadow", label: "幽影秘錄", bg: "#18181b", text: "#e4e4e7", border: "rgba(161, 161, 170, 0.24)", accent: "#f472b6" }
];

// Map both new theme IDs and legacy color keys safely
export function getJournalPaperTheme(id?: string): JournalPaperTheme {
  const found = JOURNAL_PAPER_THEMES.find(t => t.id === id);
  if (found) return found;
  const legacyMap: Record<string, string> = {
    cyan: "blueprint",
    blue: "blueprint",
    amber: "standard",
    orange: "academic",
    emerald: "nature",
    teal: "nature",
    purple: "arcane",
    violet: "arcane",
    indigo: "arcane",
    rose: "blood",
    red: "blood",
    pink: "shadow",
    slate: "panel"
  };
  const mappedId = (id && legacyMap[id]) || "panel";
  return JOURNAL_PAPER_THEMES.find(t => t.id === mappedId) || JOURNAL_PAPER_THEMES[0];
}

// Strip formatting syntax for clean card summary previews
export function stripNoteFormatting(raw: string): string {
  if (!raw) return "";
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/^\s*#{1,3}\s+/gm, "")
    .replace(/^\s*>\s+/gm, "")
    .replace(/^\s*---\s*$/gm, "")
    .replace(/^\s*(?:-\s*)?\[\s*[xX]?\s*\]\s*/gm, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/==(.*?)==/g, "$1")
    .replace(/\n+/g, " ")
    .trim();
}

// Parse inline bold, italic, and highlight tokens
function renderInlineNoteTokens(text: string, accent: string): React.ReactNode {
  const regex = /(\*\*[^*]+\*\*|==[^=]+==|\*[^*]+\*)/g;
  const parts = text.split(regex);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-black">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("==") && part.endsWith("==") && part.length > 4) {
      return (
        <mark
          key={idx}
          style={{ backgroundColor: `${accent}33`, color: "inherit" }}
          className="px-1 rounded font-bold"
        >
          {part.slice(2, -2)}
        </mark>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={idx} className="italic opacity-90">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

// Shared formatted note renderer supporting 7 lightweight styles and clickable checklists
export function NoteContentRenderer({
  content,
  theme,
  isReadOnly,
  onToggleChecklist
}: {
  content: string;
  theme: JournalPaperTheme;
  isReadOnly?: boolean;
  onToggleChecklist?: (lineIndex: number) => void;
}) {
  if (!content || !content.trim()) {
    return <div className="text-sm opacity-60">尚無內容</div>;
  }

  // Normalize line endings so regex matching works consistently across platforms
  const lines = content.replace(/\r\n?/g, "\n").split("\n");
  return (
    <div className="flex flex-col gap-2 text-[17px] leading-relaxed">
      {lines.map((line, idx) => {
        if (/^\s*---\s*$/.test(line)) {
          return (
            <hr
              key={idx}
              style={{ borderColor: theme.border }}
              className="my-1.5 border-t"
            />
          );
        }

        const headingMatch = line.match(/^\s*#{1,3}\s+(.*)$/);
        if (headingMatch) {
          return (
            <div
              key={idx}
              style={{ color: theme.accent }}
              className="text-[20px] font-black pt-1 pb-0.5 break-words"
            >
              {renderInlineNoteTokens(headingMatch[1], theme.accent)}
            </div>
          );
        }

        const quoteMatch = line.match(/^\s*>\s?(.*)$/);
        if (quoteMatch) {
          return (
            <div
              key={idx}
              style={{ borderLeftColor: theme.accent, backgroundColor: `${theme.accent}18` }}
              className="border-l-[3px] pl-3 py-1 rounded-r-lg italic break-words"
            >
              {renderInlineNoteTokens(quoteMatch[1], theme.accent)}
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
              onClick={() => onToggleChecklist && onToggleChecklist(idx)}
              className="flex items-start gap-2.5 text-left py-0.5 px-1.5 rounded-lg hover:bg-black/10 transition-colors outline-none"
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
                {renderInlineNoteTokens(label, theme.accent)}
              </span>
            </button>
          );
        }

        return (
          <div key={idx} className="whitespace-pre-wrap break-words min-h-[1.3em]">
            {renderInlineNoteTokens(line, theme.accent)}
          </div>
        );
      })}
    </div>
  );
}
export const SortableTrackerItem = React.memo(function SortableTrackerItem({ t, isReadOnly, updateTokenData, updateTokenArrayItem, inventory, viewMode, onEdit, onDelete }: any) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: t.id });
  const style = { transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 10 : 1, opacity: isDragging ? 0.8 : 1 };
  const [isExpanded, setIsExpanded] = useState(false);
  // Add state for double confirmation
  const [confirmDelete, setConfirmDelete] = useState(false);
  const theme = THEME_COLORS[t.color] || THEME_COLORS.amber;
  const currentIcon = TRACKER_ICONS[t.icon] || TRACKER_ICONS.circle;

  const linkedItem = t.linkedItemId ? inventory?.find((i: any) => i.id === t.linkedItemId) : null;
  const currentVal = linkedItem ? linkedItem.quantity : (t.current || 0);
  const maxVal = t.max || 0;
  const displayName = linkedItem ? linkedItem.name : t.name;

  const ratio = maxVal > 0 ? currentVal / maxVal : 1;
  const isLow = ratio <= 0.25 && maxVal > 0;

  const hexColor = ({
    emerald: "#10b981", teal: "#14b8a6", cyan: "#06b6d4", blue: "#3b82f6",
    indigo: "#6366f1", violet: "#8b5cf6", purple: "#a855f7", pink: "#ec4899",
    rose: "#f43f5e", red: "#ef4444", orange: "#f97316", amber: "#f59e0b"
  } as Record<string, string>)[t.color || 'amber'] || "#f59e0b";

  const [localVal, setLocalVal] = useState(currentVal);
  React.useEffect(() => { setLocalVal(currentVal); }, [currentVal]);

  const handleValChange = (newVal: number) => {
    playClickSound();
    setLocalVal(newVal);
    if (linkedItem) {
      const newInv = inventory.map((i: any) => i.id === linkedItem.id ? { ...i, quantity: newVal } : i);
      updateTokenData("inventory", newInv);
    } else {
      // Pass the entire object
      updateTokenArrayItem("trackers", t.id, { ...t, current: newVal });
    }
  };

  return (
    <div ref={setNodeRef} style={style} className={cn("flex flex-col bg-white/80 dark:bg-mirage-900/30 rounded-2xl border shadow-sm transition-shadow relative overflow-hidden group/item",
      !isReadOnly && "touch-none hover:shadow-md",
      viewMode === "grid" ? "h-full" : "",
      isLow ? "border-red-500/50 shadow-[0_0_10px_rgba(239,68,68,0.15)]" : "border-mirage-200/50 dark:border-mirage-800/40"
    )}>

      {!isReadOnly && (
        <div className="absolute right-2 top-2 flex gap-1 opacity-0 group-hover/item:opacity-100 transition-opacity bg-white/95 dark:bg-mirage-900/95 backdrop-blur-sm px-1.5 py-0.5 rounded-full shadow-sm z-10 border border-mirage-200 dark:border-mirage-700">
          <button onClick={(e) => { e.stopPropagation(); playClickSound(); onEdit(t); }} className="p-1 text-mirage-400 hover:text-primary outline-none"><Pencil1Icon className="size-3.5" /></button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              playClickSound();
              if (confirmDelete) {
                if (onDelete) onDelete(t.id);
              } else {
                setConfirmDelete(true);
                setTimeout(() => setConfirmDelete(false), 3000);
              }
            }}
            className={cn("p-1 outline-none transition-colors", confirmDelete ? "text-red-500" : "text-mirage-400 hover:text-red-500")}
          >
            {confirmDelete ? <Cross2Icon className="size-3.5" /> : <TrashIcon className="size-3.5" />}
          </button>
        </div>
      )}

      <div className="flex items-center gap-2 w-full p-3 pb-2">
        {!isReadOnly && <div className="cursor-grab text-mirage-400 hover:text-primary outline-none shrink-0" {...attributes} {...listeners}><DragHandleDots2Icon className="size-4" /></div>}

        <div className="flex items-center gap-2 flex-grow min-w-0">
          <div className={cn("flex items-center justify-center shrink-0 drop-shadow-sm", theme.text)}>{currentIcon}</div>
          <span className={cn("font-bold text-[17px] truncate flex-grow flex items-center", "text-mirage-900 dark:text-mirage-50")}>
            {displayName || "未命名"}
            {linkedItem && <span title="已綁定物品" className="flex items-center"><Link2Icon className="size-3.5 ml-1.5 shrink-0 text-mirage-400" /></span>}
          </span>
          {t.restType && t.restType !== "none" && (
            <span className={cn("text-[13px] px-2 py-0.5 rounded-full font-bold shadow-sm shrink-0",
              t.restType === "short" ? "bg-emerald-500/15 text-emerald-600 dark:text-green-300" :
                "bg-blue-500/15 text-blue-600 dark:text-blue-300")}
            >
              {t.restType === "short" ? "短休" : "長休"}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap w-full px-3 pb-3 flex-grow pt-0" onPointerDown={e => e.stopPropagation()}>
        {t.trackerType === "bar" ? (
          <div className="flex items-center gap-3 w-full bg-mirage-50/50 dark:bg-mirage-950/50 py-1.5 px-3 rounded-full shadow-inner border border-mirage-200/50 dark:border-mirage-800/50 relative">
            <input disabled={isReadOnly} type="range" min="0" max={maxVal} value={localVal}
              onChange={(e) => setLocalVal(Number(e.target.value))}
              onMouseUp={(e) => handleValChange(Number((e.target as HTMLInputElement).value))}
              onTouchEnd={(e) => handleValChange(Number((e.target as HTMLInputElement).value))}
              className={cn(
                "flex-1 cursor-pointer min-w-0 h-2 rounded-full appearance-none outline-none",
                "[&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full",
                "[&::-moz-range-thumb]:appearance-none [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0",
                getSliderThumbClass(t.color || "amber")
              )}
              style={{ background: `linear-gradient(to right, ${hexColor} ${maxVal > 0 ? (localVal / maxVal) * 100 : 0}%, rgba(100,116,139,0.2) ${maxVal > 0 ? (localVal / maxVal) * 100 : 0}%)` }}
            />
            <span className={cn("font-mono text-xs font-black w-8 text-right shrink-0", isLow ? "text-red-500" : "text-mirage-700 dark:text-mirage-300")}>{localVal}</span>
          </div>
        ) : t.trackerType === "number" ? (
          <div className="flex items-center justify-between w-full max-w-[160px] mx-auto bg-mirage-50/50 dark:bg-mirage-950/50 rounded-full h-10 px-1.5 border border-mirage-200/50 dark:border-mirage-800/50 shadow-inner">
            <button disabled={isReadOnly} className="w-8 h-8 flex items-center justify-center rounded-full bg-white dark:bg-mirage-900 text-mirage-500 hover:text-mirage-950 dark:hover:text-white text-lg font-bold shadow-sm outline-none disabled:opacity-50 transition-transform hover:scale-105" onClick={() => handleValChange(Math.max(0, currentVal - 1))}>-</button>
            <span className={cn("font-mono text-base font-black tracking-wide", theme.text)}>
              {currentVal} {maxVal > 0 ? <span className="text-xs text-mirage-400 font-bold mx-1">/ {maxVal}</span> : ""}
            </span>
            <button disabled={isReadOnly} className="w-8 h-8 flex items-center justify-center rounded-full bg-white dark:bg-mirage-900 text-mirage-500 hover:text-mirage-950 dark:hover:text-white text-lg font-bold shadow-sm outline-none disabled:opacity-50 transition-transform hover:scale-105" onClick={() => handleValChange(maxVal > 0 ? Math.min(maxVal, currentVal + 1) : currentVal + 1)}>+</button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-1 justify-center w-full">
            {Array.from({ length: Math.min(maxVal, 50) }).map((_, i) => (
              <button key={i} disabled={isReadOnly} onClick={() => handleValChange(i + 1 === currentVal ? i : i + 1)} className={cn("outline-none shrink-0 p-1", !isReadOnly && "cursor-pointer hover:scale-110")}>
                <div className={cn("flex items-center justify-center drop-shadow-sm", i < currentVal ? theme.text : "text-mirage-400 dark:text-mirage-500 opacity-60")} >
                  {currentIcon}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {t.description && (
        <div className="px-3 pb-3 pt-0 w-full min-w-0" onPointerDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); setIsExpanded(!isExpanded); }}>
          <div className={cn("text-[14px] text-mirage-700 dark:text-mirage-200 leading-relaxed cursor-pointer hover:text-mirage-900 dark:hover:text-mirage-100 transition-colors whitespace-pre-wrap break-words", !isExpanded && "line-clamp-2 overflow-hidden max-h-[3.2em]")} title={!isExpanded ? "點擊展開" : "點擊折疊"}>
            {t.description}
          </div>
        </div>
      )}
    </div>
  );
}, (prevProps, nextProps) => {
  return prevProps.t === nextProps.t && prevProps.isReadOnly === nextProps.isReadOnly && prevProps.inventory === nextProps.inventory && prevProps.viewMode === nextProps.viewMode;
});

export const SortableJournalCard = React.memo(function SortableJournalCard({ card, isReadOnly, viewMode, onEdit, onDelete }: any) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: card.id });
  const style = { transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 10 : 1, opacity: isDragging ? 0.8 : 1 };
  const tagInfo = JOURNAL_TAGS.find(t => t.id === card.tag);
  const [isExpanded, setIsExpanded] = useState(false);
  // Add state for double confirmation
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <div ref={setNodeRef} style={style} className={cn("flex flex-col bg-white/80 dark:bg-mirage-900/30 rounded-2xl border border-mirage-200/50 dark:border-mirage-800/40 shadow-sm transition-shadow overflow-hidden relative group/item",
      !isReadOnly && "touch-none hover:shadow-md",
      viewMode === "grid" ? "h-full" : ""
    )}>

      {tagInfo && (
        <div className="absolute right-3 top-2.5 transition-opacity duration-200 group-hover/item:opacity-0 pointer-events-none">
          <span className={cn("text-[13px] px-2 py-0.5 rounded-full font-bold shadow-sm", tagInfo.bg, tagInfo.color)}>
            {tagInfo.label}
          </span>
        </div>
      )}

      {!isReadOnly && (
        <div className="absolute right-2 top-2 flex gap-1 opacity-0 group-hover/item:opacity-100 transition-opacity bg-white/95 dark:bg-mirage-900/95 backdrop-blur-sm px-1.5 py-0.5 rounded-full shadow-sm z-10 border border-mirage-200 dark:border-mirage-700">
          <button onClick={(e) => { e.stopPropagation(); playClickSound(); onEdit(card); }} className="p-1 text-mirage-400 hover:text-primary outline-none"><Pencil1Icon className="size-3.5" /></button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              playClickSound();
              if (confirmDelete) {
                if (onDelete) onDelete(card.id);
              } else {
                setConfirmDelete(true);
                setTimeout(() => setConfirmDelete(false), 3000);
              }
            }}
            className={cn("p-1 outline-none transition-colors", confirmDelete ? "text-red-500" : "text-mirage-400 hover:text-red-500")}
          >
            {confirmDelete ? <Cross2Icon className="size-3.5" /> : <TrashIcon className="size-3.5" />}
          </button>
        </div>
      )}

      <div className={cn("flex items-start gap-2 w-full p-3", card.content ? "pb-1.5" : "")}>
        {!isReadOnly && <div className="cursor-grab text-mirage-400 hover:text-primary outline-none shrink-0 mt-0.5" {...attributes} {...listeners}><DragHandleDots2Icon className="size-4" /></div>}

        <div className="flex flex-col flex-grow min-w-0 pr-14">
          <span className={cn("font-bold text-[17px] truncate w-full", THEME_COLORS[card.color]?.text || "text-mirage-900 dark:text-mirage-50")}>
            {card.title || "無標題"}
          </span>
        </div>
      </div>

      {card.content && (
        <div className="px-3 pb-3 flex-grow min-w-0" onPointerDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); setIsExpanded(!isExpanded); }}>
          <div className={cn("text-[14px] text-mirage-700 dark:text-mirage-200 leading-relaxed cursor-pointer hover:text-mirage-900 dark:hover:text-mirage-100 transition-colors whitespace-pre-wrap break-words", !isExpanded && "line-clamp-2 overflow-hidden max-h-[3.2em]")} title={!isExpanded ? "展開顯示" : "點擊收合"}>
            {card.content}
          </div>
        </div>
      )}
    </div>
  );
}, (prevProps, nextProps) => {
  return prevProps.card === nextProps.card && prevProps.isReadOnly === nextProps.isReadOnly && prevProps.viewMode === nextProps.viewMode;
});

export function ActionForm({ initialData, defaultTag, allowedTypes, isNote, onSave, onCancel, role, inventory, tokenId }: any) {
  const [form, setForm] = useState<any>({
    name: "", tag: defaultTag || "一般", type: isNote ? "note" : Object.keys(allowedTypes)[0],
    hasRestTracker: false, restType: "short", weaponStat: "str", attackType: "melee", isProficient: true, addModToDamage: true, damageDice: "1d8", damageType: "none", description: "", flatBonus: initialData?.flatBonus || 0,
    ...initialData,
    hasHit: initialData?.hasHit ?? initialData?.isWeapon ?? false,
    hasDamage: initialData?.hasDamage ?? initialData?.isWeapon ?? false
  });

  const [activeTab, setActiveTab] = useState<"basic" | "effect">("basic");
  const effectType = (form.hasHit && form.hasDamage) ? "both" : form.hasHit ? "attack" : form.hasDamage ? "damage" : "none";

  const groupedInventory = inventory?.reduce((acc: any, item: any) => {
    const cat = item.category || "other";
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(item);
    return acc;
  }, {}) || {};

  const getToggleClass = (isActive: boolean) => cn(
    "shrink-0 p-1.5 rounded-xl transition-all outline-none border",
    isActive
      ? "text-[#bb99ff] bg-[#bb99ff]/10 border-[#bb99ff]/30 shadow-sm"
      : "text-mirage-400 border-transparent hover:text-mirage-600 hover:bg-mirage-200 dark:hover:bg-mirage-800"
  );

  const getTextToggleClass = (isActive: boolean) => cn(
    "shrink-0 px-2.5 py-1 rounded-full text-[10px] font-bold transition-colors outline-none",
    isActive
      ? "text-[#bb99ff] bg-[#bb99ff]/10"
      : "text-mirage-400 hover:text-mirage-600 hover:bg-mirage-200 dark:hover:bg-mirage-800"
  );

  const EffectTypeButton = ({ value, label }: { value: string, label: string }) => {
    const isActive = effectType === value;
    return (
      <button
        onClick={(e) => {
          e.preventDefault();
          playClickSound();
          setForm({
            ...form,
            hasHit: value === "attack" || value === "both",
            hasDamage: value === "damage" || value === "both"
          });
        }}
        className={cn(
          "flex-1 flex items-center justify-center text-[11px] font-bold py-2 px-1 transition-all outline-none rounded-xl border",
          isActive
            ? "bg-[#bb99ff]/10 text-[#bb99ff] border-[#bb99ff]/30 shadow-sm"
            : "bg-transparent text-mirage-500 border-transparent hover:text-mirage-700 dark:hover:text-mirage-300 hover:bg-mirage-200/50 dark:hover:bg-mirage-800/50"
        )}
      >
        {label}
      </button>
    );
  };

  return (
    
    <div className="border border-primary/20 bg-white dark:bg-mirage-950 p-4 rounded-[1.5rem] shadow-inner animate-in fade-in">
      {!isNote && tokenId && (
        <div className="flex items-center gap-2 mb-3">
          <button
            type="button"
            onClick={() => {
              onCancel();
              openActionWorkshopModal(tokenId, {
                actionId: initialData?.id,
                defaultTag: defaultTag || "一般",
                mode: "library"
              });
            }}
            className="flex-1 py-2 px-3 rounded-xl bg-[#bb99ff]/15 hover:bg-[#bb99ff]/25 text-[#bb99ff] border border-[#bb99ff]/30 text-xs font-black transition-all outline-none"
          >
            從背包引導匯入
          </button>
          <button
            type="button"
            onClick={() => {
              onCancel();
              openActionWorkshopModal(tokenId, {
                actionId: initialData?.id,
                defaultTag: defaultTag || "一般",
                mode: "manage"
              });
            }}
            className="flex-1 py-2 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-500 border border-amber-500/30 text-xs font-black transition-all outline-none"
          >
            進階專精與型態工坊
          </button>
        </div>
      )}

      {!isNote && (
        <div className="flex bg-mirage-100 dark:bg-mirage-900/50 rounded-2xl p-1.5 mb-4 shadow-inner">
          <button onClick={(e) => { e.preventDefault(); playClickSound(); setActiveTab("basic"); }}
            className={cn("flex-1 py-1.5 text-xs font-bold rounded-xl transition-all outline-none", activeTab === "basic" ? "bg-white dark:bg-mirage-800 text-[#bb99ff] shadow-sm border border-mirage-200/50 dark:border-mirage-700/50" : "text-mirage-500 hover:text-mirage-700 dark:hover:text-mirage-300 border border-transparent")}>
            基本資訊
          </button>
          <button onClick={(e) => { e.preventDefault(); playClickSound(); setActiveTab("effect"); }}
            className={cn("flex-1 py-1.5 text-xs font-bold rounded-xl transition-all outline-none", activeTab === "effect" ? "bg-white dark:bg-mirage-800 text-[#bb99ff] shadow-sm border border-mirage-200/50 dark:border-mirage-700/50" : "text-mirage-500 hover:text-mirage-700 dark:hover:text-mirage-300 border border-transparent")}>
            進階與傷害
          </button>
        </div>
      )}

      {(activeTab === "basic" || isNote) && (
        <div className="flex flex-col gap-3 animate-in fade-in slide-in-from-left-2">
          <div className="flex w-full items-center bg-mirage-50 dark:bg-mirage-900 rounded-2xl border border-mirage-200 dark:border-mirage-800/60 shadow-sm overflow-hidden h-11 divide-x divide-mirage-200 dark:divide-mirage-800 transition-colors focus-within:bg-mirage-100/50 dark:focus-within:bg-mirage-800/30">
            <div className="flex-1 h-full flex items-center">
              {inventory && inventory.length > 0 && (
                <div className="shrink-0 h-full flex items-center justify-center pl-2">
                  <Select value="none" onValueChange={(val) => {
                    if (val === "none") return;
                    const item = inventory.find((i: any) => i.id === val);
                    if (item) {
                      playClickSound();
                      setForm({ ...form, name: item.name, description: item.description || form.description });
                    }
                  }}>
                    <SelectTrigger className="w-11 h-9 p-0 border-none bg-mirage-200/50 dark:bg-mirage-800/50 hover:bg-[#bb99ff]/20 hover:text-[#bb99ff] rounded-xl flex items-center justify-center shadow-none focus:ring-0 outline-none transition-colors" title="從背包匯入">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 7H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2Z" /><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" /></svg>
                    </SelectTrigger>
                    <SelectContent position="popper" sideOffset={4} className="z-[9999] max-h-[200px] overflow-y-auto rounded-2xl">
                      <SelectItem value="none" className="rounded-xl text-xs font-bold text-mirage-400">無</SelectItem>
                      {INVENTORY_CATEGORIES.map(cat => {
                        if (!groupedInventory[cat.id] || groupedInventory[cat.id].length === 0) return null;
                        return (
                          <SelectGroup key={cat.id}>
                            <SelectLabel className="text-[10px] text-mirage-500 border-b border-mirage-100 dark:border-mirage-800 mx-2 mt-1">
                              {cat.name}
                            </SelectLabel>
                            {groupedInventory[cat.id].map((i: any) => (
                              <SelectItem key={i.id} value={i.id} className="text-xs pl-6">{i.name}</SelectItem>
                            ))}
                          </SelectGroup>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <input type="text" placeholder={isNote ? "記事名稱" : "動作名稱"} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="w-full h-full bg-transparent px-3 text-sm font-bold outline-none text-mirage-900 dark:text-mirage-50 placeholder:text-mirage-400" />
            </div>
            {!isNote && (
              <div className="w-[120px] h-full bg-transparent shrink-0">
                <Select value={form.type} onValueChange={(val) => setForm({ ...form, type: val })}>
                  <SelectTrigger className="w-full h-full border-none bg-transparent shadow-none focus:ring-0 text-xs font-bold rounded-none outline-none"><SelectValue /></SelectTrigger>
                  <SelectContent position="popper" sideOffset={4} className="z-[9999] rounded-2xl max-h-[200px] overflow-y-auto">
                    {Object.keys(allowedTypes).map(k => <SelectItem key={k} value={k} className="rounded-xl">{allowedTypes[k]}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          <div className="flex w-full items-center gap-2 h-11">
            <div className="flex-1 h-full flex items-center bg-mirage-50 dark:bg-mirage-900 rounded-2xl border border-mirage-200 dark:border-mirage-800/60 shadow-sm overflow-hidden px-3 transition-colors focus-within:bg-mirage-100/50 dark:focus-within:bg-mirage-800/30">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2 text-mirage-400 shrink-0"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" /><line x1="7" y1="7" x2="7.01" y2="7" /></svg>
              <input type="text" placeholder="標籤 (如: 基礎)" value={form.tag} onChange={e => setForm({ ...form, tag: e.target.value })} className="w-full h-full bg-transparent text-xs font-bold outline-none text-mirage-900 dark:text-mirage-50 placeholder:text-mirage-400" />
            </div>
            {!isNote && (
              <div className="flex w-[160px] items-center bg-mirage-50 dark:bg-mirage-900 rounded-2xl border border-mirage-200 dark:border-mirage-800/60 shadow-sm overflow-hidden h-full p-1 transition-colors focus-within:bg-mirage-100/50 dark:focus-within:bg-mirage-800/30 shrink-0 gap-1">
                <button onClick={(e) => { e.preventDefault(); playClickSound(); setForm({ ...form, hasRestTracker: !form.hasRestTracker }); }}
                  className={getToggleClass(form.hasRestTracker)} title="使用次數限制 (充能)">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /></svg>
                </button>
                {form.hasRestTracker && (
                  <Select value={form.restType || "short"} onValueChange={(val) => setForm({ ...form, restType: val })}>
                    <SelectTrigger className="flex-1 h-full border-none bg-transparent shadow-none focus:ring-0 text-xs font-bold rounded-xl text-mirage-600 dark:text-mirage-300 outline-none px-2 hover:bg-mirage-200/50 dark:hover:bg-mirage-800/50 transition-colors"><SelectValue /></SelectTrigger>
                    <SelectContent position="popper" sideOffset={4} className="z-[9999] rounded-2xl max-h-[200px] overflow-y-auto">
                      <SelectItem value="short" className="rounded-xl">短休恢復</SelectItem>
                      <SelectItem value="long" className="rounded-xl">長休恢復</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </div>
            )}
          </div>

          <textarea className="flex min-h-[100px] w-full rounded-2xl border border-mirage-200 dark:border-mirage-800/60 bg-mirage-50 dark:bg-mirage-900 px-4 py-3 text-sm font-normal text-mirage-800 dark:text-mirage-200 shadow-sm resize-none leading-relaxed focus:bg-mirage-100/50 dark:focus:bg-mirage-800/30 transition-colors outline-none [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:bg-mirage-300 dark:[&::-webkit-scrollbar-thumb]:bg-mirage-700 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-track]:bg-transparent" placeholder="說明..." value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
        </div>
      )}

      {activeTab === "effect" && !isNote && (
        <div className="flex flex-col gap-3 animate-in fade-in slide-in-from-right-2">
          <div className="flex w-full items-center bg-mirage-50 dark:bg-mirage-900 rounded-2xl border border-mirage-200 dark:border-mirage-800/60 shadow-sm p-1 gap-1">
            <EffectTypeButton value="none" label="無" />
            <EffectTypeButton value="attack" label="僅命中" />
            <EffectTypeButton value="damage" label="僅傷害" />
            <EffectTypeButton value="both" label="命中+傷害" />
          </div>

          {(form.hasHit || form.hasDamage) && (
            <div className="flex w-full items-center bg-mirage-50 dark:bg-mirage-900 rounded-2xl border border-mirage-200 dark:border-mirage-800/60 shadow-sm overflow-hidden h-11 divide-x divide-mirage-200 dark:divide-mirage-800 transition-colors focus-within:bg-mirage-100/50 dark:focus-within:bg-mirage-800/30 animate-in fade-in zoom-in-95">
              <div className="flex-[0.6] h-full min-w-0">
                <Select value={form.weaponStat || form.rollStat || "none"} onValueChange={(val) => setForm({ ...form, weaponStat: val, rollStat: val })}>
                  <SelectTrigger className="w-full h-full border-none bg-transparent shadow-none focus:ring-0 text-[11px] font-bold rounded-none outline-none px-2 [&>span]:truncate"><SelectValue placeholder="屬性"/></SelectTrigger>
                  <SelectContent position="popper" sideOffset={4} className="z-[9999] rounded-2xl max-h-[200px] overflow-y-auto">
                    <SelectItem value="str" className="rounded-xl">力量</SelectItem>
                    <SelectItem value="dex" className="rounded-xl">敏捷</SelectItem>
                    <SelectItem value="con" className="rounded-xl">體質</SelectItem>
                    <SelectItem value="int" className="rounded-xl">智力</SelectItem>
                    <SelectItem value="wis" className="rounded-xl">感知</SelectItem>
                    <SelectItem value="cha" className="rounded-xl">魅力</SelectItem>
                    {form.weaponStat !== undefined && <SelectItem value="finesse" className="rounded-xl">靈巧</SelectItem>}
                    <SelectItem value="none" className="rounded-xl">無</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex-[0.65] h-full min-w-0">
                <input type="text" placeholder="骰數" value={form.damageDice || ""} onChange={e => setForm({ ...form, damageDice: e.target.value })} className="w-full h-full bg-transparent px-1.5 text-center text-xs font-bold outline-none text-mirage-900 dark:text-mirage-50 placeholder:text-mirage-400" />
              </div>
              <div className="flex-[0.65] h-full min-w-0">
                <Select value={form.damageType || "none"} onValueChange={(val) => setForm({ ...form, damageType: val })}>
                  <SelectTrigger className="w-full h-full border-none bg-transparent shadow-none focus:ring-0 text-[11px] font-bold rounded-none outline-none px-2 [&>span]:truncate"><SelectValue placeholder="屬性"/></SelectTrigger>
                  <SelectContent position="popper" sideOffset={4} className="z-[9999] max-h-[200px] overflow-y-auto rounded-2xl">
                    {Object.keys(DAMAGE_TYPES).map(k => <SelectItem key={k} value={k} className="rounded-xl">{DAMAGE_TYPES[k]}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center px-1 shrink-0 bg-transparent h-full gap-0.5 justify-end">
                <button onClick={(e) => { e.preventDefault(); playClickSound(); setForm({...form, isProficient: !form.isProficient}); }}
                  className={getTextToggleClass(form.isProficient)} title="熟練加值">
                  熟練
                </button>
                <button onClick={(e) => { e.preventDefault(); playClickSound(); setForm({...form, addModToDamage: !form.addModToDamage}); }}
                  className={getTextToggleClass(form.addModToDamage)} title="傷害加上屬性調整值">
                  +屬性
                </button>
                <div className="flex items-center ml-0.5 shrink-0 bg-mirage-200/50 dark:bg-mirage-800/50 rounded-full p-0.5 border border-mirage-300/50 dark:border-mirage-700/50" title="額外加值目標與數值">
                  <Select value={form.bonusTarget || "both"} onValueChange={(val) => setForm({ ...form, bonusTarget: val })}>
                    <SelectTrigger className="h-5 px-1.5 border-none bg-transparent shadow-none focus:ring-0 text-[10px] font-bold rounded-full outline-none [&>svg]:hidden w-[36px] justify-center text-mirage-600 dark:text-mirage-300 hover:text-primary"><SelectValue /></SelectTrigger>
                    <SelectContent position="popper" sideOffset={4} className="z-[9999] rounded-xl min-w-[60px]">
                      <SelectItem value="both" className="text-[10px] font-bold">雙加</SelectItem>
                      <SelectItem value="hit" className="text-[10px] font-bold">命中</SelectItem>
                      <SelectItem value="damage" className="text-[10px] font-bold">傷害</SelectItem>
                    </SelectContent>
                  </Select>
                  <input type="text" inputMode="numeric" value={form.flatBonus === undefined ? 0 : form.flatBonus} onChange={e => { const val = e.target.value; if(val === '' || /^-?\d*$/.test(val)) setForm({ ...form, flatBonus: val }); }} onBlur={() => { let val = parseInt(form.flatBonus, 10); if(isNaN(val)) val = 0; setForm({ ...form, flatBonus: val }); }} className="w-6 h-5 bg-white dark:bg-mirage-950 text-center rounded-full outline-none focus:ring-1 focus:ring-[#bb99ff] text-mirage-900 dark:text-mirage-50 transition-colors text-[11px] font-bold" />
                </div>
              </div>
            </div>
          )}

          {role === "GM" && <EmbersSelector form={form} setForm={setForm} />}
        </div>
      )}

      <div className="flex justify-end gap-2 mt-4 pt-3 border-t border-mirage-100 dark:border-mirage-800/50">
        <Button variant="ghost" className="rounded-full font-bold text-xs h-8 px-4 text-mirage-500 hover:text-mirage-900 dark:hover:text-mirage-50" onClick={() => { playClickSound(); onCancel(); }}>取消</Button>
        <Button style={{ backgroundColor: "#bb99ff", color: "#0f172a" }} className="rounded-full font-bold text-xs h-8 px-6 transition-opacity hover:opacity-80 shadow-sm border-none" onClick={() => { playClickSound(); onSave(form); }} disabled={!form.name}>儲存</Button>
      </div>
    </div>
  );
}

export const SpellForm = ({ initialData, defaultLevel, onSave, onCancel, role, inventory }: any) => {
  const [form, setForm] = useState<any>({
    name: "", level: defaultLevel, description: "",
    range: initialData?.range || "", // Initialize range property
    rollStat: "none", isProficient: true, addModToDamage: false, damageDice: "1d8", damageType: "none",
    castingTime: "action",
    duration: initialData?.duration === "instantaneous" ? "瞬間" : (initialData?.duration || "瞬間"),
    isConcentration: false, isRitual: false, materials: "",
    hasSomatic: true, flatBonus: initialData?.flatBonus || 0,
    ...initialData,
    hasHit: initialData?.hasHit ?? initialData?.hasRoll ?? false,
    hasDamage: initialData?.hasDamage ?? initialData?.hasRoll ?? false
  });

  const [activeTab, setActiveTab] = useState<"basic" | "effect">("basic");
  const effectType = (form.hasHit && form.hasDamage) ? "both" : form.hasHit ? "attack" : form.hasDamage ? "damage" : "none";

  const groupedInventory = inventory?.reduce((acc: any, item: any) => {
    const cat = item.category || "other";
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(item);
    return acc;
  }, {}) || {};

  const getToggleClass = (isActive: boolean) => cn(
    "shrink-0 p-1.5 rounded-xl transition-all outline-none border",
    isActive
      ? "text-[#bb99ff] bg-[#bb99ff]/10 border-[#bb99ff]/30 shadow-sm"
      : "text-mirage-400 border-transparent hover:text-mirage-600 hover:bg-mirage-200 dark:hover:bg-mirage-800"
  );

  const getTextToggleClass = (isActive: boolean) => cn(
    "shrink-0 px-2.5 py-1 rounded-full text-[10px] font-bold transition-colors outline-none",
    isActive
      ? "text-[#bb99ff] bg-[#bb99ff]/10"
      : "text-mirage-400 hover:text-mirage-600 hover:bg-mirage-200 dark:hover:bg-mirage-800"
  );

  const EffectTypeButton = ({ value, label }: { value: string, label: string }) => {
    const isActive = effectType === value;
    return (
      <button
        onClick={(e) => {
          e.preventDefault();
          playClickSound();
          setForm({
            ...form,
            hasHit: value === "attack" || value === "both",
            hasDamage: value === "damage" || value === "both"
          });
        }}
        className={cn(
          "flex-1 flex items-center justify-center text-[11px] font-bold py-2 px-1 transition-all outline-none rounded-xl border",
          isActive
            ? "bg-[#bb99ff]/10 text-[#bb99ff] border-[#bb99ff]/30 shadow-sm"
            : "bg-transparent text-mirage-500 border-transparent hover:text-mirage-700 dark:hover:text-mirage-300 hover:bg-mirage-200/50 dark:hover:bg-mirage-800/50"
        )}
      >
        {label}
      </button>
    );
  };

  return (
    <div className="border border-primary/20 bg-white dark:bg-mirage-950 p-4 rounded-[1.5rem] shadow-inner animate-in fade-in">

      <div className="flex bg-mirage-100 dark:bg-mirage-900/50 rounded-2xl p-1.5 mb-4 shadow-inner">
        <button onClick={(e) => { e.preventDefault(); playClickSound(); setActiveTab("basic"); }}
          className={cn("flex-1 py-1.5 text-xs font-bold rounded-xl transition-all outline-none", activeTab === "basic" ? "bg-white dark:bg-mirage-800 text-[#bb99ff] shadow-sm border border-mirage-200/50 dark:border-mirage-700/50" : "text-mirage-500 hover:text-mirage-700 dark:hover:text-mirage-300 border border-transparent")}>
          基本資訊
        </button>
        <button onClick={(e) => { e.preventDefault(); playClickSound(); setActiveTab("effect"); }}
          className={cn("flex-1 py-1.5 text-xs font-bold rounded-xl transition-all outline-none", activeTab === "effect" ? "bg-white dark:bg-mirage-800 text-[#bb99ff] shadow-sm border border-mirage-200/50 dark:border-mirage-700/50" : "text-mirage-500 hover:text-mirage-700 dark:hover:text-mirage-300 border border-transparent")}>
          進階與傷害
        </button>
      </div>

      {activeTab === "basic" && (
        <div className="flex flex-col gap-3 animate-in fade-in slide-in-from-left-2">
          <div className="flex w-full items-center bg-mirage-50 dark:bg-mirage-900 rounded-2xl border border-mirage-200 dark:border-mirage-800/60 shadow-sm overflow-hidden h-11 divide-x divide-mirage-200 dark:divide-mirage-800 transition-colors focus-within:bg-mirage-100/50 dark:focus-within:bg-mirage-800/30">
            <div className="flex-1 h-full flex items-center">
              {inventory && inventory.length > 0 && (
                <div className="shrink-0 h-full flex items-center justify-center pl-2">
                  <Select value="none" onValueChange={(val) => {
                    if (val === "none") return;
                    const item = inventory.find((i: any) => i.id === val);
                    if (item) {
                      playClickSound();
                      setForm({ ...form, name: item.name, description: item.description || form.description });
                    }
                  }}>
                    <SelectTrigger className="w-11 h-9 p-0 border-none bg-mirage-200/50 dark:bg-mirage-800/50 hover:bg-[#bb99ff]/20 hover:text-[#bb99ff] rounded-xl flex items-center justify-center shadow-none focus:ring-0 outline-none transition-colors" title="從背包匯入">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 7H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2Z" /><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" /></svg>
                    </SelectTrigger>
                    <SelectContent position="popper" sideOffset={4} className="z-[9999] max-h-[200px] overflow-y-auto rounded-2xl">
                      <SelectItem value="none" className="rounded-xl text-xs font-bold text-mirage-400">無</SelectItem>
                      {INVENTORY_CATEGORIES.map(cat => {
                        if (!groupedInventory[cat.id] || groupedInventory[cat.id].length === 0) return null;
                        return (
                          <SelectGroup key={cat.id}>
                            <SelectLabel className="text-[10px] text-mirage-500 border-b border-mirage-100 dark:border-mirage-800 mx-2 mt-1">
                              {cat.name}
                            </SelectLabel>
                            {groupedInventory[cat.id].map((i: any) => (
                              <SelectItem key={i.id} value={i.id} className="text-xs pl-6">{i.name}</SelectItem>
                            ))}
                          </SelectGroup>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <input type="text" placeholder="法術名稱" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="w-full h-full bg-transparent px-3 text-sm font-bold outline-none text-mirage-900 dark:text-mirage-50 placeholder:text-mirage-400" />
            </div>
            <div className="w-[110px] h-full bg-transparent shrink-0">
              <Select value={form.level?.toString() || "0"} onValueChange={v => setForm({ ...form, level: Number(v) })}>
                <SelectTrigger className="w-full h-full border-none bg-transparent shadow-none focus:ring-0 text-xs font-bold rounded-none outline-none"><SelectValue /></SelectTrigger>
                <SelectContent position="popper" sideOffset={4} className="z-[9999] rounded-2xl max-h-[200px] overflow-y-auto">
                  <SelectItem value="0" className="rounded-xl">戲法</SelectItem>
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(l => <SelectItem key={l} value={l.toString()} className="rounded-xl">{l} 環法術</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex w-full items-center gap-2 h-11">
            {/* Casting Time and Ritual */}
            <div className="flex w-[160px] items-center bg-mirage-50 dark:bg-mirage-900 rounded-2xl border border-mirage-200 dark:border-mirage-800/60 shadow-sm overflow-hidden h-full p-1 transition-colors focus-within:bg-mirage-100/50 dark:focus-within:bg-mirage-800/30 shrink-0 gap-1">
              <Select value={form.castingTime || "action"} onValueChange={v => setForm({ ...form, castingTime: v })}>
                <SelectTrigger className="flex-1 h-full border-none bg-transparent shadow-none focus:ring-0 text-xs font-bold rounded-xl text-mirage-600 dark:text-mirage-300 outline-none px-2 hover:bg-mirage-200/50 dark:hover:bg-mirage-800/50 transition-colors"><SelectValue /></SelectTrigger>
                <SelectContent position="popper" sideOffset={4} className="z-[9999] rounded-2xl max-h-[200px] overflow-y-auto">
                  <SelectItem value="action" className="rounded-xl">主要動作</SelectItem>
                  <SelectItem value="bonus_action" className="rounded-xl">附贈動作</SelectItem>
                  <SelectItem value="reaction" className="rounded-xl">反應動作</SelectItem>
                  <SelectItem value="1 minute" className="rounded-xl">1 分鐘</SelectItem>
                  <SelectItem value="10 minutes" className="rounded-xl">10 分鐘</SelectItem>
                  <SelectItem value="1 hour" className="rounded-xl">1 小時</SelectItem>
                </SelectContent>
              </Select>
              <button onClick={(e) => { e.preventDefault(); playClickSound(); setForm({ ...form, isRitual: !form.isRitual }); }}
                className={getToggleClass(form.isRitual)} title="儀式施法">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>
              </button>
            </div>
            
            {/* Duration and Concentration */}
            <div className="flex-1 h-full flex items-center bg-mirage-50 dark:bg-mirage-900 rounded-2xl border border-mirage-200 dark:border-mirage-800/60 shadow-sm overflow-hidden p-1 transition-colors focus-within:bg-mirage-100/50 dark:focus-within:bg-mirage-800/30 gap-1 px-2">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-mirage-400 shrink-0 ml-1"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>
              <input type="text" placeholder="持續時間" value={form.duration || ""} onChange={e => setForm({ ...form, duration: e.target.value })} className="w-full h-full bg-transparent text-xs font-bold outline-none text-mirage-900 dark:text-mirage-50 placeholder:text-mirage-400 px-1" />
              <button onClick={(e) => { e.preventDefault(); playClickSound(); setForm({ ...form, isConcentration: !form.isConcentration }); }}
                className={getToggleClass(form.isConcentration)} title="需要專注">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></svg>
              </button>
            </div>
          </div>

          <div className="flex w-full items-center bg-mirage-50 dark:bg-mirage-900 rounded-2xl border border-mirage-200 dark:border-mirage-800/60 shadow-sm overflow-hidden h-11 divide-x divide-mirage-200 dark:divide-mirage-800 transition-colors focus-within:bg-mirage-100/50 dark:focus-within:bg-mirage-800/30">
            {/* Components */}
            <div className="flex items-center px-2 shrink-0 bg-transparent h-full gap-0.5">
              <span className="text-[13px] font-bold text-mirage-300 mr-1.5 ml-1">要素</span>
              <button onClick={(e) => { e.preventDefault(); playClickSound(); setForm({ ...form, hasVerbal: !form.hasVerbal }); }}
                className={getToggleClass(form.hasVerbal)} title="聲音">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" /><path d="M15.54 8.46a5 5 0 0 1 0 7.07" /><path d="M19.07 4.93a10 10 0 0 1 0 14.14" /></svg>
              </button>
              <button onClick={(e) => { e.preventDefault(); playClickSound(); setForm({ ...form, hasSomatic: !form.hasSomatic }); }}
                className={getToggleClass(form.hasSomatic)} title="手勢">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 11V6a2 2 0 0 0-4 0v4" /><path d="M14 10V5a2 2 0 0 0-4 0v5" /><path d="M10 10.5V4a2 2 0 0 0-4 0v8.5" /><path d="M6 14v-1.5a2 2 0 0 0-4 0v4a8 8 0 0 0 8 8h2a8 8 0 0 0 8-8V7a2 2 0 0 0-4 0v5" /></svg>
              </button>
            </div>
            
            {/* Materials */}
            <div className="flex-1 h-full flex items-center px-3">
              <input type="text" placeholder="耗材" value={form.materials || ""} onChange={e => setForm({ ...form, materials: e.target.value })} className="w-full h-full bg-transparent text-xs font-bold outline-none text-mirage-900 dark:text-mirage-50 placeholder:text-mirage-400" />
            </div>

            {/* Range */}
            <div className="flex w-[110px] h-full items-center px-2 gap-1 shrink-0 bg-transparent">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-mirage-400 shrink-0 ml-1"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>
              <input type="text" placeholder="距離" value={form.range || ""} onChange={e => setForm({ ...form, range: e.target.value })} className="w-full h-full bg-transparent text-xs font-bold outline-none text-mirage-900 dark:text-mirage-50 placeholder:text-mirage-400 px-1" />
            </div>
          </div>

          <textarea className="flex min-h-[80px] w-full rounded-2xl border border-mirage-200 dark:border-mirage-800/60 bg-mirage-50 dark:bg-mirage-900 px-4 py-3 text-sm font-normal text-mirage-800 dark:text-mirage-200 shadow-sm resize-none leading-relaxed focus:bg-mirage-100/50 dark:focus:bg-mirage-800/30 transition-colors outline-none [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:bg-mirage-300 dark:[&::-webkit-scrollbar-thumb]:bg-mirage-700 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-track]:bg-transparent" placeholder="法術說明..." value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
        </div>
      )}

      {activeTab === "effect" && (
        <div className="flex flex-col gap-3 animate-in fade-in slide-in-from-right-2">
          <div className="flex w-full items-center bg-mirage-50 dark:bg-mirage-900 rounded-2xl border border-mirage-200 dark:border-mirage-800/60 shadow-sm p-1 gap-1 mb-1">
            <EffectTypeButton value="none" label="無" />
            <EffectTypeButton value="attack" label="僅攻擊" />
            <EffectTypeButton value="damage" label="僅傷害" />
            <EffectTypeButton value="both" label="攻擊+傷害" />
          </div>

          {(form.hasHit || form.hasDamage) && (
            <div className="flex w-full items-center bg-mirage-50 dark:bg-mirage-900 rounded-2xl border border-mirage-200 dark:border-mirage-800/60 shadow-sm overflow-hidden h-11 divide-x divide-mirage-200 dark:divide-mirage-800 transition-colors focus-within:bg-mirage-100/50 dark:focus-within:bg-mirage-800/30 animate-in fade-in zoom-in-95">
              <div className="flex-[0.6] h-full min-w-0">
                <Select value={form.weaponStat || form.rollStat || "none"} onValueChange={(val) => setForm({ ...form, weaponStat: val, rollStat: val })}>
                  <SelectTrigger className="w-full h-full border-none bg-transparent shadow-none focus:ring-0 text-[11px] font-bold rounded-none outline-none px-2 [&>span]:truncate"><SelectValue placeholder="屬性"/></SelectTrigger>
                  <SelectContent position="popper" sideOffset={4} className="z-[9999] rounded-2xl max-h-[200px] overflow-y-auto">
                    <SelectItem value="str" className="rounded-xl">力量</SelectItem>
                    <SelectItem value="dex" className="rounded-xl">敏捷</SelectItem>
                    <SelectItem value="con" className="rounded-xl">體質</SelectItem>
                    <SelectItem value="int" className="rounded-xl">智力</SelectItem>
                    <SelectItem value="wis" className="rounded-xl">感知</SelectItem>
                    <SelectItem value="cha" className="rounded-xl">魅力</SelectItem>
                    {form.weaponStat !== undefined && <SelectItem value="finesse" className="rounded-xl">靈巧</SelectItem>}
                    <SelectItem value="none" className="rounded-xl">無</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex-[0.65] h-full min-w-0">
                <input type="text" placeholder="骰數" value={form.damageDice || ""} onChange={e => setForm({ ...form, damageDice: e.target.value })} className="w-full h-full bg-transparent px-1.5 text-center text-xs font-bold outline-none text-mirage-900 dark:text-mirage-50 placeholder:text-mirage-400" />
              </div>
              <div className="flex-[0.65] h-full min-w-0">
                <Select value={form.damageType || "none"} onValueChange={(val) => setForm({ ...form, damageType: val })}>
                  <SelectTrigger className="w-full h-full border-none bg-transparent shadow-none focus:ring-0 text-[11px] font-bold rounded-none outline-none px-2 [&>span]:truncate"><SelectValue placeholder="屬性"/></SelectTrigger>
                  <SelectContent position="popper" sideOffset={4} className="z-[9999] max-h-[200px] overflow-y-auto rounded-2xl">
                    {Object.keys(DAMAGE_TYPES).map(k => <SelectItem key={k} value={k} className="rounded-xl">{DAMAGE_TYPES[k]}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center px-1 shrink-0 bg-transparent h-full gap-0.5 justify-end">
                <button onClick={(e) => { e.preventDefault(); playClickSound(); setForm({...form, isProficient: !form.isProficient}); }}
                  className={getTextToggleClass(form.isProficient)} title="熟練加值">
                  熟練
                </button>
                <button onClick={(e) => { e.preventDefault(); playClickSound(); setForm({...form, addModToDamage: !form.addModToDamage}); }}
                  className={getTextToggleClass(form.addModToDamage)} title="傷害加上屬性調整值">
                  +屬性
                </button>
                <div className="flex items-center ml-0.5 shrink-0 bg-mirage-200/50 dark:bg-mirage-800/50 rounded-full p-0.5 border border-mirage-300/50 dark:border-mirage-700/50" title="額外加值目標與數值">
                  <Select value={form.bonusTarget || "both"} onValueChange={(val) => setForm({ ...form, bonusTarget: val })}>
                    <SelectTrigger className="h-5 px-1.5 border-none bg-transparent shadow-none focus:ring-0 text-[10px] font-bold rounded-full outline-none [&>svg]:hidden w-[36px] justify-center text-mirage-600 dark:text-mirage-300 hover:text-primary"><SelectValue /></SelectTrigger>
                    <SelectContent position="popper" sideOffset={4} className="z-[9999] rounded-xl min-w-[60px]">
                      <SelectItem value="both" className="text-[10px] font-bold">雙加</SelectItem>
                      <SelectItem value="hit" className="text-[10px] font-bold">命中</SelectItem>
                      <SelectItem value="damage" className="text-[10px] font-bold">傷害</SelectItem>
                    </SelectContent>
                  </Select>
                  <input type="text" inputMode="numeric" value={form.flatBonus === undefined ? 0 : form.flatBonus} onChange={e => { const val = e.target.value; if(val === '' || /^-?\d*$/.test(val)) setForm({ ...form, flatBonus: val }); }} onBlur={() => { let val = parseInt(form.flatBonus, 10); if(isNaN(val)) val = 0; setForm({ ...form, flatBonus: val }); }} className="w-6 h-5 bg-white dark:bg-mirage-950 text-center rounded-full outline-none focus:ring-1 focus:ring-[#bb99ff] text-mirage-900 dark:text-mirage-50 transition-colors text-[11px] font-bold" />
                </div>
              </div>
            </div>
          )}
          {role === "GM" && <EmbersSelector form={form} setForm={setForm} />}
        </div>
      )}

      <div className="flex justify-end gap-2 mt-4 pt-3 border-t border-mirage-100 dark:border-mirage-800/50">
        <Button variant="ghost" className="rounded-full font-bold text-xs h-8 px-4 text-mirage-500 hover:text-mirage-900 dark:hover:text-mirage-50" onClick={() => { playClickSound(); onCancel(); }}>取消</Button>
        <Button style={{ backgroundColor: "#bb99ff", color: "#0f172a" }} className="rounded-full font-bold text-xs h-8 px-6 transition-opacity hover:opacity-80 shadow-sm border-none" onClick={() => { playClickSound(); onSave(form); }} disabled={!form.name}>儲存</Button>
      </div>
    </div>
  );
};

export function HeaderNumericInput({ value, onSave, className, isReadOnly, title }: { value: number, onSave: (val: number) => void, className?: string, isReadOnly?: boolean, title?: string }) {
  const [localVal, setLocalVal] = useState(value.toString());
  const [isFocused, setIsFocused] = useState(false);

  React.useEffect(() => {
    if (!isFocused) setLocalVal(value.toString());
  }, [value, isFocused]);

  return (
    <input
      type="text"
      title={title}
      inputMode="numeric"
      readOnly={isReadOnly}
      value={localVal}
      className={cn("outline-none focus:ring-0 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none [-moz-appearance:textfield]", className)}
      onFocus={(e) => { setIsFocused(true); e.target.select(); }}
      onChange={(e) => {
        const val = e.target.value;
        if (/^-?\d*$/.test(val)) setLocalVal(val);
      }}
      onBlur={() => {
        setIsFocused(false);
        let parsed = parseInt(localVal, 10);
        if (isNaN(parsed)) parsed = 0;
        setLocalVal(parsed.toString());
        if (parsed !== value) onSave(parsed);
      }}
      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
      onWheel={(e) => (e.target as HTMLElement).blur()}
    />
  );
}