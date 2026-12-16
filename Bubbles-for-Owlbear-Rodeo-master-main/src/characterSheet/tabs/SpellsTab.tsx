// File: src/characterSheet/tabs/SpellsTab.tsx
import React, { useState, useEffect, useRef } from "react";
import OBR from "@owlbear-rodeo/sdk";
import { useTokenState, useTokenDispatch } from "../TokenContext";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { createPortal } from "react-dom";
import { stripRichTextFormatting } from "../RichTextSystem";
import {
  PlusIcon,
  ChevronDownIcon,
  Pencil1Icon,
  TrashIcon,
  BookmarkIcon,
  Cross2Icon,
  EyeOpenIcon,
  EyeClosedIcon,
  QuestionMarkCircledIcon
} from "@radix-ui/react-icons";
import { cn } from "@/lib/utils";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  rectSortingStrategy,
  useSortable
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  playClickSound,
  playRememberSound,
  playRemoveSound,
  playRippingSound,
  playFailToCastSound,
  playHealingSound,
  handleNumberWheel,
  castEmbersSpell,
  computeEffectiveStats,
  getSpellCastingBadge,
  getShortCastingLabel,
  getScaledSpellDice,
  doubleDiceExpression,
  getUnifiedSpells,
  computePreparedSpellLimit,
  openSpellWorkshopModal,
  openSpellbookModal,
  getSpellVisualTheme,
  SPELL_VISUAL_THEMES,
  SpellDetailContent,
  FloatingHoverCard,
  HitBadgeIcon,
  DamageBadgeIcon,
  HealBadgeIcon,
  WandSparkIcon,
  ConcentrationIcon,
  RangeTargetIcon,
  SparklesStarIcon,
  SettingsSliderIcon,
  BookOpenIcon,
  readShardedMetadataArray,
  saveCompactMetadataArray,
  upsertCompactMetadataItem,
  removeCompactMetadataItem,
  extractLinkedStatuses,
  analyzeConditionImpacts,
  formatTargetDcInfo
} from "../SheetComponents";
import { CroppedImage, LightboxOverlay } from "../ImageCropper";
import { rollDice } from "../diceLink";
import { CustomSpell, PactMagicConfig, SpellPrepLimitConfig } from "@/metadataHelpers/TokenType";
import {
  SPELLS_METADATA_ID,
  SPELLCASTING_ABILITY_METADATA_ID,
  SPELL_SLOTS_METADATA_ID
} from "@/metadataHelpers/itemMetadataIds";
import { getPluginId, PLUGIN_METADATA_ID } from "@/getPluginId";
import { getAbilityModifier, formatModifier, getSaveBonus } from "@/dndCalculations";
import {
  MAX_SPELL_SLOTS,
  DAMAGE_TYPES,
  ABILITY_NAMES,
  CONDITIONS_2024,
  AOE_SHAPES,
  evaluateEquippedArmorStatus
} from "@/constants/dndSettings";

const QUICK_CASTING_FILTERS = [
  { id: "all", label: "全部", dot: "bg-[#bb99ff]", activeClass: "bg-[#bb99ff] text-slate-950 shadow-sm" },
  { id: "action", label: "主要", dot: "bg-emerald-400", activeClass: "bg-emerald-500/25 text-emerald-300 shadow-sm" },
  { id: "bonus_action", label: "附贈", dot: "bg-orange-400", activeClass: "bg-orange-500/25 text-orange-300 shadow-sm" },
  { id: "reaction", label: "反應", dot: "bg-purple-400", activeClass: "bg-purple-500/25 text-purple-300 shadow-sm" },
  { id: "ritual", label: "儀式", dot: "bg-cyan-400", activeClass: "bg-cyan-500/25 text-cyan-300 shadow-sm" },
  { id: "concentration", label: "專注", dot: "bg-amber-400", activeClass: "bg-amber-500/25 text-amber-300 shadow-sm" }
];

const SortableSpellCard = React.memo(function SortableSpellCard({
  spell,
  token,
  effectiveAbilities,
  isReadOnly,
  role,
  profBonus,
  viewMode,
  statTheme,
  frameStyle,
  slotStatus,
  exhaustionPenalty = 0,
  canCastEmbers = false,
  isSpellLocked = false,
  onLockedAction,
  onEdit,
  onDelete,
  onTogglePrepared,
  onToggleHidden,
  onToggleBuff,
  onOpenCastModal
}: any) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: spell.id });
  const [detailOpen, setDetailOpen] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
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

  const showHit = spell.hasHit ?? spell.hasRoll ?? false;
  const showDamage = spell.hasDamage ?? spell.hasRoll ?? false;
  const effectiveStatKey =
    spell.rollStat && spell.rollStat !== "default"
      ? spell.rollStat
      : token.spellcastingAbility !== "none"
      ? token.spellcastingAbility
      : "none";
  const statMod =
    effectiveStatKey !== "none" ? getAbilityModifier(effectiveAbilities[effectiveStatKey] || 10) : 0;

  const isBothOrHit = !spell.bonusTarget || spell.bonusTarget === "both" || spell.bonusTarget === "hit";
  const isBothOrDmg = !spell.bonusTarget || spell.bonusTarget === "both" || spell.bonusTarget === "damage";

  const totalHit =
    (effectiveStatKey === "none" ? 0 : statMod) +
    (spell.isProficient !== false ? profBonus : 0) +
    (isBothOrHit ? Number(spell.flatBonus || 0) : 0) -
    exhaustionPenalty;
  const dmgFlat =
    (effectiveStatKey === "none" || !spell.addModToDamage ? 0 : statMod) +
    (isBothOrDmg ? Number(spell.flatBonus || 0) : 0);

  const displayCastLvl =
    spell.activeCastLevel && spell.activeCastLevel > spell.level
      ? spell.activeCastLevel
      : spell.level || 0;
  const scaledDice = getScaledSpellDice(
    spell.damageDice || "",
    spell.level || 0,
    displayCastLvl,
    token.level || 1,
    spell.cantripScaling,
    spell.upcastDice
  );
  const damageLabel = `${scaledDice}${dmgFlat !== 0 ? formatModifier(dmgFlat) : ""}`;
  const saveDc = 8 + profBonus + statMod;

  const spellHitBreakdown: Array<{ label: string; detail: string }> = [];
  if (effectiveStatKey !== "none") {
    spellHitBreakdown.push({
      label: `${ABILITY_NAMES[effectiveStatKey as keyof typeof ABILITY_NAMES] || effectiveStatKey}調整值`,
      detail: formatModifier(statMod)
    });
  }
  if (spell.isProficient !== false) {
    spellHitBreakdown.push({ label: "熟練加值", detail: formatModifier(profBonus) });
  }
  if (isBothOrHit && Number(spell.flatBonus || 0) !== 0) {
    spellHitBreakdown.push({
      label: "法器或額外加值",
      detail: formatModifier(Number(spell.flatBonus))
    });
  }
  if (exhaustionPenalty > 0) {
    spellHitBreakdown.push({ label: "力竭懲罰", detail: `-${exhaustionPenalty}` });
  }

  const spellDmgBreakdown: Array<{ label: string; detail: string }> = [];
  if (spell.damageDice) {
    spellDmgBreakdown.push({ label: "基礎骰數", detail: spell.damageDice });
  }
  if (scaledDice && scaledDice !== (spell.damageDice || "").trim().toLowerCase()) {
    spellDmgBreakdown.push({
      label: spell.level === 0 ? `戲法成長 Lv ${token.level || 1}` : `升環至 ${displayCastLvl} 環`,
      detail: scaledDice
    });
  }
  if (effectiveStatKey !== "none" && spell.addModToDamage) {
    spellDmgBreakdown.push({
      label: `${ABILITY_NAMES[effectiveStatKey as keyof typeof ABILITY_NAMES] || effectiveStatKey}調整值`,
      detail: formatModifier(statMod)
    });
  }
  if (isBothOrDmg && Number(spell.flatBonus || 0) !== 0) {
    spellDmgBreakdown.push({
      label: "法器或額外加值",
      detail: formatModifier(Number(spell.flatBonus))
    });
  }

  const compParts: string[] = [];
  if (spell.hasVerbal) compParts.push("聲音");
  if (spell.hasSomatic) compParts.push("手勢");
  if (spell.materials) compParts.push(`材料：${spell.materials}`);

  const isCantrip = spell.level === 0;
  const prepState = spell.preparedState || "prepared";
  const isUnprepared = prepState === "unprepared";
  const isAlways = prepState === "always";
  const isPrepared = prepState !== "unprepared";

  const hasBuffBonuses = Array.isArray(spell.passiveBonuses) && spell.passiveBonuses.length > 0;
  const isSpellActive = spell.isConcentration ? Boolean(spell.isConcentrating) : Boolean(spell.isBuffActive);
  const freeCastMax = Number(spell.freeCastMax) || 0;
  const freeCastCurrent = spell.freeCastCurrent !== undefined ? Number(spell.freeCastCurrent) : freeCastMax;
  const isHiddenCard = Boolean(spell.isHidden);

  const isCompletelyDepleted = slotStatus === "depleted" && !isSpellActive;
  const isUpcastOnly = slotStatus === "upcast_only" && !isSpellActive;
  const shouldDimContent = isUnprepared || isCompletelyDepleted;

  const hasSpellMetaInfo = Boolean(
    spell.range ||
      (spell.areaShape && spell.areaShape !== "none") ||
      spell.duration ||
      spell.isConcentration ||
      spell.isRitual ||
      compParts.length > 0 ||
      (spell.appliedConditions && spell.appliedConditions.length > 0)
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
            setDetailOpen(true);
          }
        }}
        className={cn(
          "relative border rounded-2xl shadow-sm flex flex-col overflow-hidden cursor-pointer select-none",
          shouldDimContent
            ? "bg-mirage-100/50 dark:bg-mirage-950/75"
            : frameStyle === "astral"
            ? cn("bg-white dark:bg-mirage-900/60", statTheme.lightBg)
            : "bg-white dark:bg-mirage-900/50",
          frameStyle === "runic" && !shouldDimContent && cn("ring-1 ring-inset", statTheme.accentRing),
          frameStyle === "crystal" && !shouldDimContent && "border-2 shadow-md",
          isHiddenCard && "opacity-55 border-dashed",
          isDragging
            ? "border-[#bb99ff] ring-2 ring-[#bb99ff] shadow-[0_0_18px_rgba(187,153,255,0.45)] opacity-95"
            : isSpellActive
            ? "border-emerald-400 shadow-[0_0_14px_rgba(16,185,129,0.28)] transition-colors"
            : isUnprepared
            ? "border-dashed border-mirage-300/60 dark:border-mirage-700/60 transition-colors"
            : isCompletelyDepleted
            ? "border-mirage-200/40 dark:border-mirage-800/40 transition-colors"
            : isAlways
            ? "border-amber-400/55 dark:border-amber-400/45 shadow-[0_0_10px_rgba(251,191,36,0.12)] transition-colors"
            : !isCantrip
            ? cn(statTheme.preparedBorder, "transition-colors")
            : "border-mirage-200/70 dark:border-mirage-800/60 hover:border-mirage-300 dark:hover:border-mirage-700 transition-colors",
          isGrid ? "h-full" : ""
        )}
      >
        {frameStyle === "grimoire" && !shouldDimContent && (
          <div className={cn("absolute left-0 top-0 bottom-0 w-1", statTheme.bar)} />
        )}
        {frameStyle === "runic" && !shouldDimContent && (
          <>
            <span className={cn("absolute top-1.5 left-1.5 w-1 h-1 rounded-full opacity-75", statTheme.orb)} />
            <span className={cn("absolute bottom-1.5 right-1.5 w-1 h-1 rounded-full opacity-75", statTheme.orb)} />
          </>
        )}
        {frameStyle === "astral" && !shouldDimContent && (
          <div className={cn("absolute top-0 left-6 right-6 h-0.5 rounded-full opacity-90", statTheme.orb)} />
        )}
        {frameStyle === "crystal" && !shouldDimContent && (
          <>
            <div className={cn("absolute bottom-0 left-0 right-0 h-1 opacity-80", statTheme.orb)} />
            <span className={cn("absolute top-1.5 right-1.5 w-1.5 h-1.5 rotate-45 opacity-70", statTheme.orb)} />
          </>
        )}

        {/* Layer 1: Streamlined Header */}
        <div className="flex items-center justify-between gap-2 px-3 pt-2.5 pb-1.5 relative group/spheader">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {isHiddenCard && <EyeClosedIcon className="size-3.5 text-mirage-400 shrink-0" />}
            {!isReadOnly && (
              <button
                type="button"
                onPointerDown={e => e.stopPropagation()}
                onClick={e => {
                  e.stopPropagation();
                  onTogglePrepared(spell);
                }}
                aria-label={isPrepared ? "取消記憶" : "記憶法術"}
                className={cn(
                  "shrink-0 outline-none transition-transform hover:scale-110",
                  isAlways
                    ? "text-amber-400"
                    : isPrepared
                    ? "text-[#bb99ff]"
                    : "text-mirage-400 hover:text-[#bb99ff]"
                )}
              >
                <BookmarkIcon className={cn("size-3.5", isPrepared && "fill-current")} />
              </button>
            )}
            <span
              className={cn(
                "font-bold text-[16px] text-mirage-900 dark:text-mirage-50 truncate transition-opacity",
                shouldDimContent && "opacity-45 grayscale"
              )}
            >
              {spell.name}
            </span>
          </div>

          <div
            className={cn(
              "flex items-center gap-1 shrink-0 group-hover/spheader:opacity-0 transition-opacity",
              shouldDimContent && "opacity-40 grayscale"
            )}
          >
            {spell.castingTime && (
              <span className={cn("text-[10.5px] px-2 py-0.2 rounded-full font-bold", getSpellCastingBadge(spell.castingTime))}>
                {getShortCastingLabel(spell.castingTime)}
              </span>
            )}
          </div>

          {!isReadOnly && (
            <div
              onPointerDown={e => e.stopPropagation()}
              onClick={e => e.stopPropagation()}
              className="absolute right-2 top-2 flex gap-1 shrink-0 opacity-0 group-hover/spheader:opacity-100 transition-opacity bg-white/95 dark:bg-[#1e2235]/95 backdrop-blur-sm px-1.5 py-0.5 rounded-full shadow-md z-10 border border-mirage-200 dark:border-white/15"
            >
              {role === "GM" && (
                <button
                  onClick={() => {
                    playClickSound();
                    onToggleHidden(spell);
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
                  onEdit(spell);
                }}
                aria-label="編輯法術"
                className="p-1 rounded-full text-mirage-400 hover:text-primary outline-none"
              >
                <Pencil1Icon className="size-3.5" />
              </button>
              <button
                onClick={() => {
                  playClickSound();
                  if (confirmDelete) {
                    onDelete(spell);
                  } else {
                    setConfirmDelete(true);
                    setTimeout(() => setConfirmDelete(false), 3000);
                  }
                }}
                aria-label="刪除法術"
                className={cn("p-1 rounded-full outline-none transition-colors", confirmDelete ? "text-red-500" : "text-mirage-400 hover:text-red-500")}
              >
                {confirmDelete ? <Cross2Icon className="size-3.5" /> : <TrashIcon className="size-3.5" />}
              </button>
            </div>
          )}
        </div>

        {/* Layer 2: Streamlined Core Cast / Roll Pills + Folded Micro-Icons */}
        <div
          onPointerDown={e => e.stopPropagation()}
          className="px-3 pb-2 flex flex-wrap gap-1.5 items-center"
        >
          {!isReadOnly && (!isCantrip || spell.isConcentration) && (
            <button
              type="button"
              onClick={e => {
                e.stopPropagation();
                if (isSpellLocked) {
                  onLockedAction?.();
                  return;
                }
                onOpenCastModal(spell, isUnprepared, isCompletelyDepleted);
              }}
              className={cn(
                "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black border transition-all outline-none",
                isSpellLocked
                  ? "bg-mirage-200/70 dark:bg-mirage-800/80 text-mirage-400 border-transparent opacity-55 cursor-not-allowed"
                  : isSpellActive
                  ? "bg-emerald-500 text-slate-950 border-emerald-400 shadow-sm hover:brightness-110 cursor-pointer"
                  : isUnprepared || isCompletelyDepleted
                  ? "bg-mirage-200/70 dark:bg-mirage-800/80 text-mirage-400 border-transparent opacity-60 hover:opacity-85 cursor-pointer"
                  : isUpcastOnly
                  ? "bg-amber-500/20 text-amber-300 border-amber-400/45 hover:bg-amber-500/30 cursor-pointer"
                  : "bg-[#bb99ff] text-slate-950 border-[#bb99ff] shadow-sm hover:opacity-90 cursor-pointer"
              )}
            >
              {spell.isConcentration && isSpellActive ? <ConcentrationIcon /> : <WandSparkIcon />}
              <span>
                {isSpellLocked
                  ? "鎖定"
                  : isSpellActive && spell.activeCastLevel
                  ? `${spell.activeCastLevel}環`
                  : isSpellActive
                  ? "專注中"
                  : isUpcastOnly
                  ? "升環"
                  : "施放"}
              </span>
            </button>
          )}

          {showHit && (
            <div className="relative inline-flex items-center">
              <FloatingHoverCard
                cardWidth={210}
                content={
                  <div className="flex flex-col gap-1">
                    <div className="font-black text-sky-400 border-b border-white/10 pb-1 flex items-center justify-between">
                      <span>法術命中</span>
                      <span className="font-mono">{formatModifier(totalHit)}</span>
                    </div>
                    {spellHitBreakdown.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-2 text-[11px] font-bold">
                        <span className="text-gray-300 truncate">{item.label}</span>
                        <span className="text-white font-mono shrink-0">{item.detail}</span>
                      </div>
                    ))}
                    {isCantrip && (
                      <div className="text-[10px] text-gray-400 pt-1 border-t border-white/10">
                        右鍵可選擇優勢或劣勢擲骰
                      </div>
                    )}
                  </div>
                }
              >
                {isCantrip ? (
                  <button
                    onClick={e => {
                      e.stopPropagation();
                      if (isSpellLocked) {
                        onLockedAction?.();
                        return;
                      }
                      playClickSound();
                      setHitAdvMenuOpen(false);
                      rollDice("1d20", totalHit, `${spell.name}法術攻擊`);
                    }}
                    onContextMenu={e => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (isSpellLocked) {
                        onLockedAction?.();
                        return;
                      }
                      playClickSound();
                      setHitAdvMenuOpen(prev => !prev);
                    }}
                    className={cn(
                      "inline-flex items-center gap-1 bg-sky-100 dark:bg-sky-500/20 text-sky-800 dark:text-sky-200 px-2.5 py-0.5 rounded-full text-[12px] font-black border border-sky-300 dark:border-sky-400/40 shadow-sm transition-all outline-none",
                      isSpellLocked
                        ? "opacity-45 grayscale cursor-not-allowed"
                        : "cursor-pointer hover:brightness-110 hover:-translate-y-0.5"
                    )}
                  >
                    <HitBadgeIcon />
                    <span>{formatModifier(totalHit)}</span>
                  </button>
                ) : (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 bg-sky-100/70 dark:bg-sky-500/15 text-sky-800 dark:text-sky-200 px-2 py-0.5 rounded-full text-[11px] font-black border border-sky-300/60 dark:border-sky-400/25",
                      (shouldDimContent || isSpellLocked) && "opacity-40 grayscale"
                    )}
                  >
                    <HitBadgeIcon />
                    <span>{formatModifier(totalHit)}</span>
                  </span>
                )}
              </FloatingHoverCard>

              {isCantrip && hitAdvMenuOpen && (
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
                      rollDice("1d20", totalHit, `${spell.name}法術攻擊`, undefined, "ADVANTAGE");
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
                      rollDice("1d20", totalHit, `${spell.name}法術攻擊`, undefined, "DISADVANTAGE");
                    }}
                    className="px-2 py-0.5 rounded-full bg-rose-500/25 hover:bg-rose-500/40 text-rose-300 text-[10.5px] font-black outline-none whitespace-nowrap"
                  >
                    劣勢
                  </button>
                </div>
              )}
            </div>
          )}

          {showDamage && damageLabel && (
            <FloatingHoverCard
              cardWidth={215}
              content={
                <div className="flex flex-col gap-1">
                  <div
                    className={cn(
                      "font-black border-b border-white/10 pb-1 flex items-center justify-between",
                      spell.isHealing ? "text-emerald-400" : "text-rose-400"
                    )}
                  >
                    <span>{spell.isHealing ? "治療骰數" : "傷害骰數"}</span>
                    <span className="font-mono">{damageLabel}</span>
                  </div>
                  {spellDmgBreakdown.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-2 text-[11px] font-bold">
                      <span className="text-gray-300 truncate">{item.label}</span>
                      <span className="text-white font-mono shrink-0">{item.detail}</span>
                    </div>
                  ))}
                  {!spell.isHealing && spell.damageType && spell.damageType !== "none" && (
                    <div className="flex items-center justify-between text-[11px] font-bold pt-0.5 border-t border-white/10">
                      <span className="text-gray-400">傷害類型</span>
                      <span className="text-rose-300">{DAMAGE_TYPES[spell.damageType]}</span>
                    </div>
                  )}
                  {isCantrip && !spell.isHealing && scaledDice && (
                    <div className="text-[10px] text-amber-300 pt-1 border-t border-white/10">
                      右鍵直接擲重擊雙倍骰 {doubleDiceExpression(scaledDice)}
                    </div>
                  )}
                </div>
              }
            >
              {isCantrip ? (
                <button
                  onClick={e => {
                    e.stopPropagation();
                    if (isSpellLocked) {
                      onLockedAction?.();
                      return;
                    }
                    if (spell.isHealing) playHealingSound();
                    else playClickSound();
                    rollDice(
                      scaledDice || "1d6",
                      dmgFlat,
                      spell.isHealing ? `${spell.name}治療` : `${spell.name}傷害`
                    );
                  }}
                  onContextMenu={e => {
                    if (spell.isHealing || !scaledDice || isSpellLocked) return;
                    e.preventDefault();
                    e.stopPropagation();
                    playClickSound();
                    rollDice(doubleDiceExpression(scaledDice), dmgFlat, `${spell.name}重擊`);
                  }}
                  className={cn(
                    "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[12px] font-black border shadow-sm transition-all outline-none",
                    spell.isHealing
                      ? "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-400/40"
                      : "bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-200 border-rose-300 dark:border-rose-400/40",
                    isSpellLocked
                      ? "opacity-45 grayscale cursor-not-allowed"
                      : "cursor-pointer hover:brightness-110 hover:-translate-y-0.5"
                  )}
                >
                  {spell.isHealing ? <HealBadgeIcon /> : <DamageBadgeIcon />}
                  <span>{damageLabel}</span>
                  {!spell.isHealing && spell.damageType && spell.damageType !== "none" && (
                    <span className="opacity-85 font-bold">{DAMAGE_TYPES[spell.damageType]}</span>
                  )}
                </button>
              ) : (
                <span
                  className={cn(
                    "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-black border",
                    spell.isHealing
                      ? "bg-emerald-100/70 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 border-emerald-300/60 dark:border-emerald-400/25"
                      : "bg-rose-100/70 dark:bg-rose-500/15 text-rose-800 dark:text-rose-200 border-rose-300/60 dark:border-rose-400/25",
                    (shouldDimContent || isSpellLocked) && "opacity-40 grayscale"
                  )}
                >
                  {spell.isHealing ? <HealBadgeIcon /> : <DamageBadgeIcon />}
                  <span>{damageLabel}</span>
                </span>
              )}
            </FloatingHoverCard>
          )}

          {/* Compact Save or Check DC indicator */}
          {spell.hasSaveDc && (() => {
            const dcInfo = formatTargetDcInfo(saveDc, spell);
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
                <span
                  className={cn(
                    "bg-violet-100/80 dark:bg-violet-500/15 text-violet-800 dark:text-violet-200 px-2 py-0.5 rounded-full text-[10.5px] font-black border border-violet-300/60 dark:border-violet-400/25",
                    shouldDimContent && "opacity-40 grayscale"
                  )}
                >
                  DC {saveDc}
                </span>
              </FloatingHoverCard>
            );
          })()}

          {/* Free Cast compact indicator */}
          {freeCastMax > 0 && (
            <span
              className={cn(
                "px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/15 text-amber-500 dark:text-amber-300 border border-amber-400/30",
                isUnprepared && "opacity-40"
              )}
            >
              免 {freeCastCurrent}/{freeCastMax}
            </span>
          )}

          {/* Consolidated Spell Metadata Micro-Icon (Range, Area, Duration, V/S/M, Ritual, Concentration, Conditions) */}
          {hasSpellMetaInfo && (
            <FloatingHoverCard
              cardWidth={225}
              content={
                <div className="flex flex-col gap-1 text-[11px]">
                  {spell.range && (
                    <div className="flex justify-between gap-2 font-bold">
                      <span className="text-gray-400">距離</span>
                      <span className="text-emerald-300">{spell.range}</span>
                    </div>
                  )}
                  {spell.areaShape && spell.areaShape !== "none" && (
                    <div className="flex justify-between gap-2 font-bold">
                      <span className="text-gray-400">範圍</span>
                      <span className="text-amber-300">
                        {AOE_SHAPES[spell.areaShape]} {spell.areaSize || ""}
                      </span>
                    </div>
                  )}
                  {(spell.duration || spell.isConcentration) && (
                    <div className="flex justify-between gap-2 font-bold">
                      <span className="text-gray-400">持續</span>
                      <span className="text-sky-300">
                        {spell.isConcentration ? "專注・" : ""}
                        {spell.duration || "瞬間"}
                      </span>
                    </div>
                  )}
                  {spell.isRitual && (
                    <div className="text-cyan-300 font-black">支援儀式施法</div>
                  )}
                  {compParts.length > 0 && (
                    <div className="pt-1 border-t border-white/10 text-gray-300 font-bold break-words">
                      要素：{compParts.join("、")}
                    </div>
                  )}
                  {spell.appliedConditions && spell.appliedConditions.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1 border-t border-white/10">
                      {spell.appliedConditions.map((cid: string) => (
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
              <span
                className={cn(
                  "h-6 px-1.5 rounded-full bg-mirage-100 dark:bg-white/10 inline-flex items-center gap-1 border border-mirage-200 dark:border-white/15",
                  shouldDimContent && "opacity-40"
                )}
              >
                {spell.isConcentration && <ConcentrationIcon className="size-3 text-amber-400" />}
                {spell.isRitual && <SparklesStarIcon className="size-3 text-cyan-400" />}
                {!spell.isConcentration && !spell.isRitual && (
                  <RangeTargetIcon className="size-3 text-emerald-400" />
                )}
              </span>
            </FloatingHoverCard>
          )}

          {!isReadOnly && !spell.isConcentration && hasBuffBonuses && !isUnprepared && (
            <button
              type="button"
              onClick={e => {
                e.stopPropagation();
                if (!spell.isBuffActive && isSpellLocked) {
                  onLockedAction?.();
                  return;
                }
                playClickSound();
                onToggleBuff(spell);
              }}
              className={cn(
                "px-2 py-0.5 rounded-full text-[10px] font-black border transition-all outline-none",
                !spell.isBuffActive && isSpellLocked
                  ? "bg-mirage-100 dark:bg-mirage-800 text-mirage-400 border-transparent opacity-45 cursor-not-allowed"
                  : spell.isBuffActive
                  ? "bg-indigo-500/25 text-indigo-300 border-indigo-400/50 cursor-pointer"
                  : "bg-mirage-100 dark:bg-mirage-800 text-mirage-400 border-transparent cursor-pointer"
              )}
            >
              {spell.isBuffActive ? "增益中" : "增益"}
            </button>
          )}

          {spell.embersId && isCantrip && canCastEmbers && (
            <button
              type="button"
              onClick={e => {
                e.stopPropagation();
                if (isSpellLocked) {
                  onLockedAction?.();
                  return;
                }
                playClickSound();
                castEmbersSpell(spell.embersId, spell.embersVariants || {});
              }}
              title="施放特效"
              className={cn(
                "w-6 h-6 rounded-full bg-orange-500/15 text-orange-400 border border-orange-400/35 inline-flex items-center justify-center outline-none",
                isSpellLocked ? "opacity-40 grayscale cursor-not-allowed" : "hover:bg-orange-500/25"
              )}
            >
              <WandSparkIcon className="size-3" />
            </button>
          )}
        </div>

        {/* Layer 3: Non-clickable thumbnail and clean description preview */}
        {(spell.imageUrl || spell.description) && (
          <div className={cn("px-3 pb-3 flex items-start gap-2.5 flex-grow transition-opacity", shouldDimContent && "opacity-35 grayscale")}>
            {spell.imageUrl && (
              <CroppedImage
                src={spell.imageUrl}
                alt={spell.name}
                crop={spell.imageCrop}
                containerClassName="w-10 h-10 rounded-xl shrink-0 border border-mirage-200 dark:border-white/15 bg-black/25 pointer-events-none"
              />
            )}
            {spell.description && (
              <div className="flex-1 min-w-0 text-[12.5px] font-normal text-mirage-600 dark:text-mirage-300 leading-relaxed line-clamp-2 break-words">
                {stripRichTextFormatting(spell.description)}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Full-page spell detail view */}
      {detailOpen &&
        createPortal(
          <div className="fixed inset-0 z-[180] flex flex-col bg-mirage-50 dark:bg-mirage-950 animate-in fade-in duration-150">
            <SpellDetailContent
              spell={spell}
              charLevel={token.level || 1}
              profBonus={profBonus}
              tokenAbilities={effectiveAbilities}
              defaultSpellStat={token.spellcastingAbility}
              fullPage={true}
              onClose={() => {
                playClickSound();
                setDetailOpen(false);
              }}
              onOpenLightbox={() => setLightboxOpen(true)}
            />
          </div>,
          document.body
        )}

      {lightboxOpen && spell.imageUrl && (
        <LightboxOverlay
          src={spell.imageUrl}
          title={spell.name}
          onClose={() => {
            playClickSound();
            setLightboxOpen(false);
          }}
        />
      )}
    </>
  );
});

export default function SpellsTab() {
  const { token, role, isReadOnly, profBonus, viewMode, campaignSettings } = useTokenState();
  const canCastEmbers = role === "GM" || campaignSettings.allowPlayerEmbers;
  const { updateTokenData, updateMultipleTokenData, updateTokenObjectKey } = useTokenDispatch() as any;

  const [levelFilter, setLevelFilter] = useState<string>("all");
  const [castingFilter, setCastingFilter] = useState<string>("all");
  const [showPreparedOnly, setShowPreparedOnly] = useState<boolean>(true);
  const [collapsedTags, setCollapsedTags] = useState<Record<string, boolean>>({});
  const [isManagingSlots, setIsManagingSlots] = useState<boolean>(false);
  const [alertBanner, setAlertBanner] = useState<string | null>(null);
  const [castHitAdvMenu, setCastHitAdvMenu] = useState<boolean>(false);

  const levelMarqueeRef = useRef<HTMLDivElement | null>(null);
  const isLevelMarqueeHoverRef = useRef<boolean>(false);
  const levelScrollPosRef = useRef<number>(0);
  const levelScrollDirRef = useRef<1 | -1>(1);

  const [castModalState, setCastModalState] = useState<{
    spell: CustomSpell;
    step: "select" | "roll";
    selectedLevel: number;
    selectedSource: "slot" | "pact" | "free" | "ritual" | "unslotted";
  } | null>(null);

  const [prepModalOpen, setPrepModalOpen] = useState(false);
  const [prepDraft, setPrepDraft] = useState<SpellPrepLimitConfig>({
    mode: "level_plus_mod",
    customMax: 4,
    cantripMax: 0,
    bonusMax: 0
  });
  const [pactDraft, setPactDraft] = useState<PactMagicConfig>({
    enabled: false,
    max: 2,
    current: 2,
    level: 1
  });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const rawMetadata = (token.item.metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};
  const legacySpellbook = (rawMetadata.spellbook as CustomSpell[]) || [];
  const unifiedSpells = getUnifiedSpells(token.spells || [], legacySpellbook);

  const pactMagic: PactMagicConfig = rawMetadata.pactMagic || {
    enabled: false,
    max: 2,
    current: 2,
    level: 1
  };
  const prepLimitCfg: SpellPrepLimitConfig | undefined = rawMetadata.spellPrepLimit;
  const spellFrameStyle: "modern" | "grimoire" | "runic" | "astral" | "crystal" =
    rawMetadata.spellFrameStyle || "modern";

  const showFailBanner = (msg: string) => {
    playFailToCastSound();
    setAlertBanner(msg);
    window.setTimeout(() => setAlertBanner(prev => (prev === msg ? null : prev)), 2400);
  };

  const linkedStatuses = extractLinkedStatuses(token.item);
  const conditionImpacts = analyzeConditionImpacts(linkedStatuses);
  const exhaustionLevel = Math.max(0, Math.min(6, Number(rawMetadata.exhaustion) || 0));
  const effectiveStats = computeEffectiveStats(
    token.abilities,
    token.armorClass,
    token.actions || [],
    unifiedSpells,
    exhaustionLevel,
    conditionImpacts.conditionIds,
    linkedStatuses
  );
  const { effectiveAbilities, passiveTotals } = effectiveStats;

  const armorStatus = evaluateEquippedArmorStatus(
    token.inventory || [],
    rawMetadata.characterTraits,
    effectiveAbilities.str
  );

  const currentThemeId =
    token.spellThemeOverride && token.spellThemeOverride !== "default"
      ? token.spellThemeOverride
      : token.spellcastingAbility;
  const statTheme = getSpellVisualTheme(currentThemeId);

  const spellcastingMod =
    token.spellcastingAbility !== "none"
      ? getAbilityModifier(effectiveAbilities[token.spellcastingAbility] || 10)
      : 0;
  const spellAttackBonus =
    token.spellcastingAbility !== "none"
      ? spellcastingMod + profBonus - passiveTotals.exhaustionD20Penalty
      : 0;
  const spellSaveDc = token.spellcastingAbility !== "none" ? 8 + profBonus + spellcastingMod : 8 + profBonus;

  const maxPrepared = computePreparedSpellLimit(prepLimitCfg, token.level || 1, spellcastingMod);
  const preparedCount = unifiedSpells.filter(
    s => s.level > 0 && (s.preparedState || "prepared") === "prepared"
  ).length;
  const maxCantrips = Number(prepLimitCfg?.cantripMax) || 0;
  const preparedCantripCount = unifiedSpells.filter(
    s => s.level === 0 && (s.preparedState || "prepared") === "prepared"
  ).length;
  const leveledExcess = maxPrepared > 0 ? Math.max(0, preparedCount - maxPrepared) : 0;
  const cantripExcess = maxCantrips > 0 ? Math.max(0, preparedCantripCount - maxCantrips) : 0;
  const isOverSpellLimit = !isReadOnly && (leveledExcess > 0 || cantripExcess > 0);
  const overLimitParts: string[] = [];
  if (leveledExcess > 0) overLimitParts.push(`${leveledExcess} 首法術`);
  if (cantripExcess > 0) overLimitParts.push(`${cantripExcess} 首戲法`);
  const overLimitMessage = isOverSpellLimit
    ? `超出記憶上限，請先移出 ${overLimitParts.join("、")} 才能施法`
    : "";

  const concentratingSpell = unifiedSpells.find(s => s.isConcentration && s.isConcentrating);
  const conSaveBonus =
    getSaveBonus("con", effectiveAbilities, token.saves, token.level) +
    passiveTotals.all_saves +
    passiveTotals.saves.con;

  const isPlayerView = role !== "GM" || isReadOnly;
  const visibleSpellsPool = unifiedSpells.filter(sp => {
    if (isPlayerView && sp.isHidden) return false;
    if (showPreparedOnly && (sp.preparedState || "prepared") === "unprepared") {
      return false;
    }
    if (castingFilter === "ritual") return Boolean(sp.isRitual);
    if (castingFilter === "concentration") return Boolean(sp.isConcentration);
    if (castingFilter !== "all" && sp.castingTime !== castingFilter) return false;
    return true;
  });

  const activeSpellLevels = Array.from(new Set(visibleSpellsPool.map(s => s.level))).sort(
    (a, b) => a - b
  );

  useEffect(() => {
    if (levelFilter !== "all" && !activeSpellLevels.includes(Number(levelFilter))) {
      setLevelFilter("all");
    }
  }, [levelFilter, activeSpellLevels]);

  useEffect(() => {
    if (levelFilter !== "all") return;
    let rafId: number;
    let lastTime = 0;

    const handleBlur = () => {
      isLevelMarqueeHoverRef.current = false;
    };
    window.addEventListener("blur", handleBlur);

    const step = (now: number) => {
      if (lastTime === 0) {
        lastTime = now;
        rafId = requestAnimationFrame(step);
        return;
      }
      const dt = Math.min(50, Math.max(0, now - lastTime));
      lastTime = now;

      const el = levelMarqueeRef.current;
      if (el) {
        if (!isLevelMarqueeHoverRef.current) {
          const maxScroll = el.scrollWidth - el.clientWidth;
          if (maxScroll > 2) {
            levelScrollPosRef.current += levelScrollDirRef.current * (dt * 0.026);
            if (levelScrollPosRef.current >= maxScroll) {
              levelScrollPosRef.current = maxScroll;
              levelScrollDirRef.current = -1;
            } else if (levelScrollPosRef.current <= 0) {
              levelScrollPosRef.current = 0;
              levelScrollDirRef.current = 1;
            }
            el.scrollLeft = levelScrollPosRef.current;
          }
        } else {
          levelScrollPosRef.current = el.scrollLeft;
        }
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("blur", handleBlur);
    };
  }, [levelFilter, activeSpellLevels.length]);

  useEffect(() => {
    const el = levelMarqueeRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      const maxScroll = el.scrollWidth - el.clientWidth;
      if (maxScroll <= 1) return;
      if (e.deltaY !== 0) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
        levelScrollPosRef.current = el.scrollLeft;
      }
    };
    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [activeSpellLevels.length]);

  const hasAnyConfiguredSlot =
    pactMagic.enabled || [1, 2, 3, 4, 5, 6, 7, 8, 9].some(l => (token.spellSlots[l]?.max || 0) > 0);

  const getSpellSlotStatus = (sp: CustomSpell): "available" | "upcast_only" | "depleted" => {
    if (sp.level === 0 || sp.isRitual || !hasAnyConfiguredSlot) return "available";
    const freeCur =
      sp.freeCastCurrent !== undefined ? Number(sp.freeCastCurrent) : Number(sp.freeCastMax) || 0;
    if ((Number(sp.freeCastMax) || 0) > 0 && freeCur > 0) return "available";

    if ((token.spellSlots[sp.level]?.current || 0) > 0) return "available";
    if (pactMagic.enabled && pactMagic.current > 0 && pactMagic.level === sp.level) return "available";

    let hasHigher = false;
    if (pactMagic.enabled && pactMagic.current > 0 && pactMagic.level > sp.level) {
      hasHigher = true;
    }
    for (let l = sp.level + 1; l <= 9; l++) {
      if ((token.spellSlots[l]?.current || 0) > 0) {
        hasHigher = true;
        break;
      }
    }
    return hasHigher ? "upcast_only" : "depleted";
  };

  const updateSpellSlots = (level: number, max: number, current: number, prevCurrent?: number) => {
    const hardCap = MAX_SPELL_SLOTS[level] || 0;
    if (max < 0) max = 0;
    if (max > hardCap) max = hardCap;
    if (current < 0) current = 0;
    if (current > max) current = max;

    if (prevCurrent !== undefined && current < prevCurrent) {
      playRippingSound();
    } else {
      playClickSound();
    }
    updateTokenObjectKey(SPELL_SLOTS_METADATA_ID, level, { max, current });
  };

  const updatePactCurrent = (nextVal: number) => {
    const clamped = Math.max(0, Math.min(pactMagic.max || 0, nextVal));
    if (clamped < pactMagic.current) playRippingSound();
    else playClickSound();
    updateTokenData("pactMagic", { ...pactMagic, current: clamped });
  };

  const handleTogglePrepared = async (sp: CustomSpell) => {
    const cur = sp.preparedState || "prepared";
    const next: "unprepared" | "prepared" | "always" = cur === "unprepared" ? "prepared" : "unprepared";

    if (next === "prepared") {
      if (sp.level === 0) {
        if (maxCantrips > 0 && preparedCantripCount >= maxCantrips) {
          showFailBanner(`戲法額度已滿 ${preparedCantripCount}/${maxCantrips}`);
          return;
        }
      } else if (maxPrepared > 0 && preparedCount >= maxPrepared) {
        showFailBanner(`記憶額度已滿 ${preparedCount}/${maxPrepared}`);
        return;
      }
    }

    if (next === "unprepared") playRemoveSound();
    else playRememberSound();

    const updatedSpell: CustomSpell = { ...sp, preparedState: next };
    const spellsKey = getPluginId("spells");

    await OBR.scene.items.updateItems([token.item.id], items => {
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

  const handleToggleHidden = async (sp: CustomSpell) => {
    const updatedSpell: CustomSpell = { ...sp, isHidden: !sp.isHidden };
    const spellsKey = getPluginId("spells");
    await OBR.scene.items.updateItems([token.item.id], items => {
      if (items.length === 0) return;
      upsertCompactMetadataItem(items[0].metadata, spellsKey, updatedSpell);
    });
  };

  const handleToggleBuff = async (sp: CustomSpell) => {
    const nextActive = !sp.isBuffActive;
    const updatedSpell: CustomSpell = {
      ...sp,
      isBuffActive: nextActive
    };
    if (nextActive) {
      updatedSpell.activeCastLevel = sp.activeCastLevel || sp.level;
    } else {
      delete updatedSpell.activeCastLevel;
    }
    const spellsKey = getPluginId("spells");
    await OBR.scene.items.updateItems([token.item.id], items => {
      if (items.length === 0) return;
      upsertCompactMetadataItem(items[0].metadata, spellsKey, updatedSpell);
    });
  };

  const handleDeleteSpell = async (sp: CustomSpell) => {
    const spellsKey = getPluginId("spells");
    await OBR.scene.items.updateItems([token.item.id], items => {
      if (items.length === 0) return;
      const item = items[0];
      const meta = (item.metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};
      if (Array.isArray(meta.spellbook)) {
        meta.spellbook = meta.spellbook.filter((x: any) => x.id !== sp.id && x.name !== sp.name);
        item.metadata[PLUGIN_METADATA_ID] = meta;
      }
      removeCompactMetadataItem(item.metadata, spellsKey, sp.id);
    });
  };

  const setExclusiveConcentration = async (targetSpellId: string | null) => {
    const spellsKey = getPluginId("spells");
    await OBR.scene.items.updateItems([token.item.id], items => {
      if (items.length === 0) return;
      const item = items[0];
      const fullList = readShardedMetadataArray<CustomSpell>(item.metadata, spellsKey);
      const nextArr = fullList.map(merged => {
        const shouldConcentrate = targetSpellId !== null && merged.id === targetSpellId;
        if (Boolean(merged.isConcentrating) !== shouldConcentrate) {
          const updated: CustomSpell = {
            ...merged,
            isConcentrating: shouldConcentrate
          };
          if (shouldConcentrate) {
            updated.activeCastLevel = merged.activeCastLevel || merged.level;
          } else {
            delete updated.activeCastLevel;
          }
          return updated;
        }
        return merged;
      });
      saveCompactMetadataArray(item.metadata, spellsKey, nextArr);
    });
  };

  const handleOpenCastModal = (
    sp: CustomSpell,
    isUnpreparedCard?: boolean,
    isCompletelyDepletedCard?: boolean
  ) => {
    if (isOverSpellLimit) {
      showFailBanner(overLimitMessage);
      return;
    }
    if (isUnpreparedCard) {
      showFailBanner("尚未記憶此法術");
      return;
    }
    if (isCompletelyDepletedCard) {
      showFailBanner("法術位已用盡");
      return;
    }

    playClickSound();
    setCastHitAdvMenu(false);
    if (sp.level === 0) {
      if (sp.isConcentration) {
        setExclusiveConcentration(sp.isConcentrating ? null : sp.id);
      }
      return;
    }

    const freeCur =
      sp.freeCastCurrent !== undefined ? Number(sp.freeCastCurrent) : Number(sp.freeCastMax) || 0;
    let initSource: "slot" | "pact" | "free" | "ritual" | "unslotted" = "slot";
    let initLevel = sp.level;

    if (!hasAnyConfiguredSlot) {
      initSource = sp.isRitual ? "ritual" : "unslotted";
      initLevel = sp.level;
    } else if ((Number(sp.freeCastMax) || 0) > 0 && freeCur > 0) {
      initSource = "free";
    } else if (pactMagic.enabled && pactMagic.current > 0 && pactMagic.level >= sp.level) {
      initSource = "pact";
      initLevel = pactMagic.level;
    } else {
      let foundLvl = sp.level;
      let hasSlot = false;
      for (let l = sp.level; l <= 9; l++) {
        if ((token.spellSlots[l]?.current || 0) > 0) {
          foundLvl = l;
          hasSlot = true;
          break;
        }
      }
      initLevel = foundLvl;
      if (!hasSlot && sp.isRitual) {
        initSource = "ritual";
      }
    }

    setCastModalState({
      spell: sp,
      step: "select",
      selectedLevel: initLevel,
      selectedSource: initSource
    });
  };

  const handleConfirmCast = async () => {
    if (!castModalState) return;
    if (isOverSpellLimit) {
      showFailBanner(overLimitMessage);
      setCastModalState(null);
      return;
    }
    const { spell, selectedLevel, selectedSource } = castModalState;

    if (selectedSource === "slot" && (token.spellSlots[selectedLevel]?.current || 0) <= 0) {
      showFailBanner("法術位已用盡");
      return;
    }
    if (selectedSource === "pact" && pactMagic.current <= 0) {
      showFailBanner("契約法術位已用盡");
      return;
    }
    if (selectedSource === "free") {
      const curFree =
        spell.freeCastCurrent !== undefined
          ? Number(spell.freeCastCurrent)
          : Number(spell.freeCastMax) || 0;
      if (curFree <= 0) {
        showFailBanner("免費施法次數已用盡");
        return;
      }
    }

    if (selectedSource === "slot" || selectedSource === "pact") {
      playRippingSound();
    } else {
      playClickSound();
    }

    const spellsKey = getPluginId("spells");
    const slotsKey = getPluginId("spellSlots");

    await OBR.scene.items.updateItems([token.item.id], items => {
      if (items.length === 0) return;
      const item = items[0];
      const meta = (item.metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};

      if (selectedSource === "slot") {
        const curSlot =
          (item.metadata[`${slotsKey}_${selectedLevel}`] as any) ||
          (item.metadata[slotsKey] as any)?.[selectedLevel] ||
          token.spellSlots[selectedLevel] || { max: 0, current: 0 };
        const nextSlot = {
          max: Number(curSlot.max) || 0,
          current: Math.max(0, (Number(curSlot.current) || 0) - 1)
        };
        item.metadata[`${slotsKey}_${selectedLevel}`] = nextSlot;
        const baseSlots =
          item.metadata[slotsKey] && typeof item.metadata[slotsKey] === "object"
            ? { ...(item.metadata[slotsKey] as Record<string, any>) }
            : { ...token.spellSlots };
        baseSlots[selectedLevel] = nextSlot;
        item.metadata[slotsKey] = baseSlots;
      } else if (selectedSource === "pact" && meta.pactMagic) {
        meta.pactMagic = {
          ...meta.pactMagic,
          current: Math.max(0, (Number(meta.pactMagic.current) || 0) - 1)
        };
        item.metadata[PLUGIN_METADATA_ID] = meta;
      }

      const fullList = readShardedMetadataArray<CustomSpell>(item.metadata, spellsKey);
      const nextArr = fullList.map(merged => {
        const updated: CustomSpell = { ...merged };

        if (merged.id === spell.id) {
          if (selectedSource === "free" && (Number(merged.freeCastMax) || 0) > 0) {
            const curFree =
              merged.freeCastCurrent !== undefined
                ? Number(merged.freeCastCurrent)
                : Number(merged.freeCastMax) || 0;
            updated.freeCastCurrent = Math.max(0, curFree - 1);
          }
          if (merged.isConcentration) {
            updated.isConcentrating = true;
            updated.activeCastLevel = selectedLevel;
          } else if (Array.isArray(merged.passiveBonuses) && merged.passiveBonuses.length > 0) {
            updated.isBuffActive = true;
            updated.activeCastLevel = selectedLevel;
          }
        } else if (spell.isConcentration && merged.isConcentrating) {
          updated.isConcentrating = false;
          delete updated.activeCastLevel;
        }

        return updated;
      });
      saveCompactMetadataArray(item.metadata, spellsKey, nextArr);
    });

    const hasInteractiveRoll = Boolean(
      (spell.hasHit ?? spell.hasRoll) ||
        (spell.hasDamage ?? spell.hasRoll) ||
        spell.hasSaveDc ||
        spell.embersId
    );

    if (hasInteractiveRoll) {
      setCastModalState(prev => (prev ? { ...prev, step: "roll" } : null));
    } else {
      setCastModalState(null);
    }
  };

  const handleDragEnd = (event: DragEndEvent, lvl: number, lvlSpells: CustomSpell[]) => {
    if (isReadOnly) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = lvlSpells.findIndex(s => s.id === active.id);
    const newIndex = lvlSpells.findIndex(s => s.id === over.id);

    if (oldIndex !== -1 && newIndex !== -1) {
      const newLvlSpells = [...lvlSpells];
      const [movedItem] = newLvlSpells.splice(oldIndex, 1);
      newLvlSpells.splice(newIndex, 0, movedItem);

      const otherSpells = unifiedSpells.filter(s => s.level !== lvl);
      updateTokenData(SPELLS_METADATA_ID, [...otherSpells, ...newLvlSpells]);
    }
  };

  const openPrepSettingsModal = () => {
    playClickSound();
    setPrepDraft({
      mode: prepLimitCfg?.mode || "level_plus_mod",
      customMax: prepLimitCfg?.customMax ?? 4,
      cantripMax: prepLimitCfg?.cantripMax ?? 0,
      bonusMax: prepLimitCfg?.bonusMax ?? 0
    });
    setPactDraft({
      enabled: Boolean(pactMagic.enabled),
      max: pactMagic.max || 2,
      current: pactMagic.current ?? (pactMagic.max || 2),
      level: pactMagic.level || 1
    });
    setPrepModalOpen(true);
  };

  const handleSavePrepAndPact = () => {
    playClickSound();
    updateMultipleTokenData({
      spellPrepLimit: prepDraft,
      pactMagic: {
        ...pactDraft,
        current: Math.min(pactDraft.max, pactDraft.current)
      }
    });
    setPrepModalOpen(false);
  };

  let castRollInfo: {
    showHit: boolean;
    showDamage: boolean;
    totalHit: number;
    dmgFlat: number;
    scaledDice: string;
    damageLabel: string;
    saveDc: number;
  } | null = null;

  if (castModalState) {
    const sp = castModalState.spell;
    const showHit = sp.hasHit ?? sp.hasRoll ?? false;
    const showDamage = sp.hasDamage ?? sp.hasRoll ?? false;
    const statKey =
      sp.rollStat && sp.rollStat !== "default"
        ? sp.rollStat
        : token.spellcastingAbility !== "none"
        ? token.spellcastingAbility
        : "none";
    const sMod = statKey !== "none" ? getAbilityModifier(effectiveAbilities[statKey] || 10) : 0;
    const isBothOrHit = !sp.bonusTarget || sp.bonusTarget === "both" || sp.bonusTarget === "hit";
    const isBothOrDmg = !sp.bonusTarget || sp.bonusTarget === "both" || sp.bonusTarget === "damage";

    const totalHit =
      (statKey === "none" ? 0 : sMod) +
      (sp.isProficient !== false ? profBonus : 0) +
      (isBothOrHit ? Number(sp.flatBonus || 0) : 0) -
      passiveTotals.exhaustionD20Penalty;
    const dmgFlat =
      (statKey === "none" || !sp.addModToDamage ? 0 : sMod) +
      (isBothOrDmg ? Number(sp.flatBonus || 0) : 0);
    const scaledDice = getScaledSpellDice(
      sp.damageDice || "",
      sp.level || 0,
      castModalState.selectedLevel,
      token.level || 1,
      sp.cantripScaling,
      sp.upcastDice
    );
    const damageLabel = `${scaledDice}${dmgFlat !== 0 ? formatModifier(dmgFlat) : ""}`;
    castRollInfo = {
      showHit,
      showDamage,
      totalHit,
      dmgFlat,
      scaledDice,
      damageLabel,
      saveDc: 8 + profBonus + sMod
    };
  }

  return (
    <div className="m-0 flex flex-col gap-3.5 pb-20 relative">
      {/* Sticky top controls */}
      <div className="flex flex-col gap-2 z-20 sticky top-0 bg-mirage-50/95 dark:bg-mirage-950/95 backdrop-blur-md py-2 border-b border-mirage-200 dark:border-mirage-800">
        <div className="flex items-center gap-1.5">
          <div
            ref={levelMarqueeRef}
            onMouseEnter={() => {
              isLevelMarqueeHoverRef.current = true;
            }}
            onMouseLeave={() => {
              isLevelMarqueeHoverRef.current = false;
            }}
            className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5"
          >
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setLevelFilter("all");
              }}
              className={cn(
                "px-2.5 py-1 rounded-full text-xs font-black shrink-0 border transition-all outline-none",
                levelFilter === "all"
                  ? "bg-[#bb99ff] text-slate-950 border-[#bb99ff] shadow-sm"
                  : "bg-white dark:bg-mirage-900 text-mirage-500 border-mirage-200 dark:border-mirage-800"
              )}
            >
              全部
            </button>
            {activeSpellLevels.map(lvl => {
              const active = levelFilter === String(lvl);
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setLevelFilter(prev => (prev === String(lvl) ? "all" : String(lvl)));
                  }}
                  className={cn(
                    "px-2.5 py-1 rounded-full text-xs font-bold shrink-0 border transition-all outline-none",
                    active
                      ? "bg-[#bb99ff] text-slate-950 border-[#bb99ff] shadow-sm"
                      : "bg-white dark:bg-mirage-900 text-mirage-600 dark:text-mirage-300 border-mirage-200 dark:border-mirage-800"
                  )}
                >
                  {lvl === 0 ? "戲法" : `${lvl}環`}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setShowPreparedOnly(prev => !prev);
              }}
              aria-label={showPreparedOnly ? "僅顯示已記憶" : "顯示全部法術"}
              className={cn(
                "h-8 px-2.5 rounded-full text-[11px] font-black border transition-all outline-none flex items-center gap-1 shrink-0",
                showPreparedOnly
                  ? "bg-[#bb99ff]/15 text-[#bb99ff] border-[#bb99ff]/40"
                  : "bg-white dark:bg-mirage-900 text-mirage-500 border-mirage-200 dark:border-mirage-800"
              )}
            >
              <BookmarkIcon className={cn("size-3", showPreparedOnly && "fill-current")} />
              <span>{showPreparedOnly ? "出戰" : "全覽"}</span>
            </button>

            {!isReadOnly && (
              <>
                <button
                  type="button"
                  onClick={() => openSpellbookModal(token.item.id)}
                  aria-label="開啟法術書記憶視窗"
                  className="h-8 px-2.5 rounded-full text-[11px] font-black border border-mirage-300 dark:border-mirage-700 bg-white/70 dark:bg-mirage-900/70 hover:border-[#bb99ff] text-mirage-700 dark:text-mirage-200 flex items-center gap-1 transition-all outline-none shrink-0"
                >
                  <BookOpenIcon className="size-3.5 text-[#bb99ff]" />
                  <span>法術書</span>
                </button>

                <Popover>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      onClick={() => playClickSound()}
                      aria-label="自訂魔力主題與框飾"
                      className="w-8 h-8 rounded-full bg-white/70 dark:bg-mirage-900/70 border border-mirage-300 dark:border-mirage-700 shadow-sm flex items-center justify-center outline-none hover:border-[#bb99ff] transition-colors shrink-0"
                    >
                      <span className={cn("w-4 h-4 rounded-full shadow-inner", statTheme.orb)} />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="end"
                    sideOffset={6}
                    className="z-[9999] w-60 p-3 rounded-3xl bg-white dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 shadow-2xl flex flex-col gap-3"
                  >
                    <div className="grid grid-cols-5 gap-1.5">
                      {SPELL_VISUAL_THEMES.map(t => {
                        const selected = (token.spellThemeOverride || "default") === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              playClickSound();
                              updateTokenData("spellThemeOverride", t.id);
                            }}
                            className={cn(
                              "flex flex-col items-center gap-1 p-1.5 rounded-2xl border transition-all outline-none",
                              selected
                                ? "bg-[#bb99ff]/15 border-[#bb99ff]"
                                : "border-transparent hover:bg-mirage-100 dark:hover:bg-mirage-900"
                            )}
                          >
                            <span className={cn("w-5 h-5 rounded-full shadow-sm", t.orb)} />
                            <span className="text-[10px] font-bold text-mirage-500 dark:text-mirage-300">
                              {t.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="pt-2 border-t border-mirage-200 dark:border-mirage-800 grid grid-cols-5 gap-1">
                      {[
                        { id: "modern", label: "簡潔" },
                        { id: "grimoire", label: "書頁" },
                        { id: "runic", label: "符文" },
                        { id: "astral", label: "星輝" },
                        { id: "crystal", label: "水晶" }
                      ].map(st => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            playClickSound();
                            updateTokenData("spellFrameStyle", st.id);
                          }}
                          className={cn(
                            "py-1.5 rounded-full text-[10px] font-black border transition-all outline-none text-center",
                            spellFrameStyle === st.id
                              ? "bg-[#bb99ff] text-slate-950 border-[#bb99ff]"
                              : "bg-mirage-50 dark:bg-mirage-900 text-mirage-500 border-mirage-200 dark:border-mirage-800"
                          )}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </PopoverContent>
                </Popover>

                <Button
                  variant="outline"
                  className="h-8 w-8 rounded-full p-0 border-dashed border-mirage-300 dark:border-mirage-700 bg-white/50 dark:bg-mirage-900/50 hover:bg-mirage-100 shadow-sm outline-none shrink-0"
                  onClick={() => openSpellWorkshopModal(token.item.id, { mode: "manage" })}
                  aria-label="開啟法術工坊"
                >
                  <PlusIcon className="size-4" />
                </Button>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-6 gap-0.5 bg-white dark:bg-mirage-900 p-1 rounded-full border border-mirage-200 dark:border-mirage-800 shadow-sm">
          {QUICK_CASTING_FILTERS.map(cf => {
            const active = castingFilter === cf.id;
            return (
              <button
                key={cf.id}
                type="button"
                onClick={() => {
                  playClickSound();
                  setCastingFilter(prev => (prev === cf.id && cf.id !== "all" ? "all" : cf.id));
                }}
                className={cn(
                  "h-7 rounded-full text-[11px] font-bold transition-all outline-none flex items-center justify-center gap-1",
                  active
                    ? cf.activeClass
                    : "text-mirage-500 hover:text-mirage-900 dark:hover:text-mirage-100"
                )}
              >
                {!active && cf.id !== "all" && (
                  <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", cf.dot)} />
                )}
                <span>{cf.label}</span>
              </button>
            );
          })}
        </div>
      </div>
      {!isReadOnly && conditionImpacts.incapacitatedReasons.length > 0 && (
        <div className="px-3.5 py-2 rounded-2xl bg-rose-500/15 border border-rose-400/45 text-rose-500 dark:text-rose-300 text-[11px] font-black">
          受 {conditionImpacts.incapacitatedReasons.join("、")} 影響陷入失能，無法施放法術且專注立即中斷
        </div>
      )}

      {!isReadOnly && conditionImpacts.hasBless && (
        <div className="px-3.5 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-600 dark:text-emerald-300 text-[11px] font-black text-center">
          祝福生效中：法術攻擊檢定可額外加 1d4
        </div>
      )}
      {/* Unproficient Armor Spellcasting Reminder */}
      {armorStatus.unproficientItems.length > 0 && (
        <div className="px-3.5 py-2 rounded-2xl bg-amber-500/15 border border-amber-400/40 text-amber-600 dark:text-amber-300 text-[11px] font-bold">
          穿戴未熟練護甲提醒：{armorStatus.unproficientItems.join("、")}（規則上無法施放法術）
        </div>
      )}

      {alertBanner && (
        <div className="px-3 py-1.5 rounded-full bg-rose-500/20 border border-rose-400/50 text-rose-300 text-xs font-black text-center animate-in fade-in">
          {alertBanner}
        </div>
      )}

      {/* Spellcasting dashboard */}
      <div className={cn("flex flex-col gap-3 p-3.5 rounded-[1.5rem] border shadow-sm transition-colors", statTheme.lightBg, statTheme.lightBorder)}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col justify-center">
            <div className={cn("text-[10px] font-bold mb-1 ml-2", statTheme.text)}>施法屬性</div>
            <Select
              disabled={isReadOnly}
              value={token.spellcastingAbility}
              onValueChange={v => {
                playClickSound();
                updateTokenData(SPELLCASTING_ABILITY_METADATA_ID, v);
              }}
            >
              <SelectTrigger className={cn("w-[92px] h-8 bg-black/5 dark:bg-black/25 font-bold text-xs rounded-full px-3 border-none shadow-inner outline-none", statTheme.value)}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper" sideOffset={4} className="z-[9999] rounded-xl">
                <SelectItem value="none" className="rounded-lg">無</SelectItem>
                <SelectItem value="int" className="rounded-lg">智力</SelectItem>
                <SelectItem value="wis" className="rounded-lg">感知</SelectItem>
                <SelectItem value="cha" className="rounded-lg">魅力</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {token.spellcastingAbility !== "none" && (
            <div className="flex items-center gap-5">
              <FloatingHoverCard
                cardWidth={205}
                content={
                  <div className="flex flex-col gap-1">
                    <div className="font-black text-[#bb99ff] border-b border-white/10 pb-1 flex items-center justify-between">
                      <span>法術豁免 DC</span>
                      <span className="font-mono">{spellSaveDc}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-gray-300">基礎值</span>
                      <span className="font-mono text-white">8</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-gray-300">熟練加值</span>
                      <span className="font-mono text-white">{formatModifier(profBonus)}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-gray-300">
                        {ABILITY_NAMES[token.spellcastingAbility]}調整值
                      </span>
                      <span className="font-mono text-white">{formatModifier(spellcastingMod)}</span>
                    </div>
                  </div>
                }
              >
                <div className="flex flex-col items-center cursor-default">
                  <span className={cn("text-[10px] font-bold", statTheme.text)}>豁免 DC</span>
                  <span className={cn("text-xl font-black", statTheme.value)}>{spellSaveDc}</span>
                </div>
              </FloatingHoverCard>

              <FloatingHoverCard
                cardWidth={205}
                content={
                  <div className="flex flex-col gap-1">
                    <div className="font-black text-sky-400 border-b border-white/10 pb-1 flex items-center justify-between">
                      <span>法術攻擊</span>
                      <span className="font-mono">{formatModifier(spellAttackBonus)}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-gray-300">
                        {ABILITY_NAMES[token.spellcastingAbility]}調整值
                      </span>
                      <span className="font-mono text-white">{formatModifier(spellcastingMod)}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-gray-300">熟練加值</span>
                      <span className="font-mono text-white">{formatModifier(profBonus)}</span>
                    </div>
                    {passiveTotals.exhaustionD20Penalty > 0 && (
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span className="text-rose-300">力竭 Lv {exhaustionLevel}</span>
                        <span className="font-mono text-rose-300">
                          -{passiveTotals.exhaustionD20Penalty}
                        </span>
                      </div>
                    )}
                  </div>
                }
              >
                <div className="flex flex-col items-center">
                  <span className={cn("text-[10px] font-bold", statTheme.text)}>法術攻擊</span>
                  <button
                    onClick={() => {
                      if (isOverSpellLimit) {
                        showFailBanner(overLimitMessage);
                        return;
                      }
                      playClickSound();
                      rollDice("1d20", spellAttackBonus, "法術攻擊");
                    }}
                    className={cn(
                      "text-xl font-black transition-all outline-none",
                      isOverSpellLimit
                        ? "opacity-40 grayscale cursor-not-allowed"
                        : "hover:scale-125 cursor-pointer",
                      statTheme.value
                    )}
                  >
                    {formatModifier(spellAttackBonus)}
                  </button>
                </div>
              </FloatingHoverCard>
            </div>
          )}

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={isReadOnly}
              onClick={openPrepSettingsModal}
              className={cn(
                "px-2.5 py-1.5 rounded-full border transition-all outline-none flex items-center gap-1.5",
                isOverSpellLimit
                  ? "bg-rose-500/15 border-rose-400/50 text-rose-400"
                  : "bg-black/5 dark:bg-black/25 border-transparent hover:border-[#bb99ff]/40"
              )}
            >
              <BookmarkIcon className="size-3.5 text-[#bb99ff] fill-current shrink-0" />
              <span className="text-xs font-black font-mono">
                {preparedCount}
                {maxPrepared > 0 ? `/${maxPrepared}` : ""}
              </span>
              {!isReadOnly && <SettingsSliderIcon className="size-3 opacity-70" />}
            </button>
          </div>
        </div>

        {concentratingSpell && (
          <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 animate-in fade-in">
            <div className="flex items-center gap-1.5 min-w-0">
              <ConcentrationIcon className="size-3.5 text-emerald-400 shrink-0 animate-pulse" />
              <span className="text-xs font-black text-emerald-300 truncate">
                {concentratingSpell.name}
                {concentratingSpell.activeCastLevel ? `・${concentratingSpell.activeCastLevel}環` : ""}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  rollDice("1d20", conSaveBonus, "維持專注體質豁免");
                }}
                className="px-2.5 py-0.5 rounded-full bg-emerald-500/25 hover:bg-emerald-500/40 text-emerald-200 text-[11px] font-black outline-none"
              >
                體豁 {formatModifier(conSaveBonus)}
              </button>
              {!isReadOnly && (
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setExclusiveConcentration(null);
                  }}
                  aria-label="結束專注"
                  className="w-5 h-5 rounded-full bg-black/20 hover:bg-rose-500 text-gray-200 flex items-center justify-center outline-none"
                >
                  <Cross2Icon className="size-3" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Over-limit lock warning banner */}
      {isOverSpellLimit && (
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-rose-500/15 border border-rose-400/50 text-rose-300 shadow-sm animate-in fade-in">
          <div className="flex flex-col gap-0.5 min-w-0">
            <span className="text-xs font-black">已鎖定施法・超出記憶上限</span>
            <span className="text-[11px] font-bold text-rose-200/90">
              請先移出 {overLimitParts.join("、")}
            </span>
          </div>
          <button
            type="button"
            onClick={() => openSpellbookModal(token.item.id)}
            className="h-8 px-3 rounded-full bg-rose-500 hover:bg-rose-400 text-white text-[11px] font-black shrink-0 inline-flex items-center gap-1 shadow-sm transition-colors outline-none"
          >
            <BookOpenIcon className="size-3.5" />
            <span>法術書</span>
          </button>
        </div>
      )}

      {/* Spell slots and pact magic tracker */}
      {levelFilter === "all" && (
        <div className="flex flex-col gap-2.5">
          <div
            className="flex items-center justify-between bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 p-3 rounded-2xl cursor-pointer hover:bg-mirage-100 dark:hover:bg-mirage-800 transition-colors select-none shadow-sm group"
            onClick={() => {
              playClickSound();
              setCollapsedTags(p => ({ ...p, spell_slots: !p.spell_slots }));
            }}
          >
            <div className="flex items-center gap-3">
              <div className={cn("w-1.5 h-5 rounded-full transition-colors", statTheme.bar)} />
              <h3 className="text-[14px] font-bold text-mirage-900 dark:text-mirage-50">法術位追蹤</h3>
            </div>
            <div className="flex items-center gap-2">
              {!isReadOnly && (
                <button
                  onClick={e => {
                    e.stopPropagation();
                    playClickSound();
                    setIsManagingSlots(!isManagingSlots);
                  }}
                  className={cn(
                    "px-2.5 py-0.5 rounded-full text-xs font-bold border transition-colors outline-none",
                    isManagingSlots
                      ? "bg-[#bb99ff] text-slate-950 border-[#bb99ff]"
                      : "bg-transparent text-mirage-400 border-mirage-200 dark:border-mirage-700 hover:text-mirage-600 dark:hover:text-mirage-200"
                  )}
                >
                  管理
                </button>
              )}
              <ChevronDownIcon
                className={cn("size-5 text-mirage-400 transition-transform", collapsedTags.spell_slots && "-rotate-90")}
              />
            </div>
          </div>

          {!collapsedTags.spell_slots && (
            <div className="flex flex-col gap-2.5">
              {pactMagic.enabled && (
                <div className="flex items-center justify-between bg-purple-500/10 border border-purple-400/35 px-3 py-2 rounded-2xl shadow-sm">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black text-purple-300">
                      契約・{pactMagic.level} 環
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.2 rounded-full bg-emerald-500/20 text-emerald-300">
                      短休
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {Array.from({ length: Math.min(pactMagic.max, 6) }).map((_, i) => (
                      <button
                        key={i}
                        disabled={isReadOnly}
                        onClick={() => updatePactCurrent(i + 1 === pactMagic.current ? i : i + 1)}
                        className="outline-none p-0.5 transition-transform hover:scale-110"
                      >
                        <div
                          className={cn(
                            "w-3.5 h-3.5 rounded-full border-[1.5px] transition-all",
                            i < pactMagic.current
                              ? "bg-purple-400 border-transparent shadow-[0_0_8px_rgba(192,132,252,0.5)]"
                              : "border-purple-400/40 bg-transparent"
                          )}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9]
                  .filter(l => isManagingSlots || (token.spellSlots[l]?.max || 0) > 0)
                  .map(lvl => {
                    const slot = token.spellSlots[lvl] || { max: 0, current: 0 };
                    return (
                      <div
                        key={lvl}
                        className="flex items-center justify-between bg-white dark:bg-mirage-900 p-2 rounded-2xl border border-mirage-200 dark:border-mirage-800 shadow-sm"
                      >
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-xs font-bold text-mirage-400 w-7 ml-1">{lvl} 環</span>
                          {isManagingSlots && (
                            <Input
                              readOnly={isReadOnly}
                              type="number"
                              onWheel={handleNumberWheel}
                              className="w-9 h-6 text-center text-xs p-0 bg-mirage-50 dark:bg-mirage-950 font-bold rounded-full border-none shadow-inner"
                              value={slot.max}
                              onChange={e => updateSpellSlots(lvl, Number(e.target.value), slot.current)}
                            />
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 pr-1 flex-nowrap justify-end overflow-x-auto no-scrollbar">
                          {Array.from({ length: Math.min(slot.max, MAX_SPELL_SLOTS[lvl]) }).map((_, i) => (
                            <button
                              key={i}
                              disabled={isReadOnly}
                              onClick={() => {
                                const nextCur = i + 1 === slot.current ? i : i + 1;
                                updateSpellSlots(lvl, slot.max, nextCur, slot.current);
                              }}
                              className={cn("outline-none shrink-0 p-0.5 transition-transform", !isReadOnly && "cursor-pointer hover:scale-110")}
                            >
                              <div
                                className={cn(
                                  "w-3.5 h-3.5 rounded-full border-[1.5px] transition-all",
                                  i < slot.current
                                    ? `${statTheme.orb} border-transparent`
                                    : "border-mirage-300 dark:border-mirage-700 bg-transparent"
                                )}
                              />
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Spell level accordions */}
      <div className="flex flex-col gap-3">
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(lvl => {
          if (levelFilter !== "all" && levelFilter !== String(lvl)) return null;
          const lvlSpells = visibleSpellsPool.filter(s => s.level === lvl);
          if (lvlSpells.length === 0) return null;

          return (
            <div key={lvl} className="flex flex-col gap-2 group">
              <div
                className="flex items-center justify-between bg-mirage-100/50 dark:bg-mirage-900/40 p-3 rounded-2xl cursor-pointer hover:bg-mirage-200/50 dark:hover:bg-mirage-800/60 transition-colors select-none shadow-sm"
                onClick={() => {
                  playClickSound();
                  setCollapsedTags(p => ({ ...p, [`spell_${lvl}`]: !p[`spell_${lvl}`] }));
                }}
              >
                <div className="flex items-center gap-3">
                  <div className={cn("w-1.5 h-5 rounded-full transition-colors", statTheme.bar)} />
                  <h4 className="text-[15px] font-bold text-mirage-900 dark:text-mirage-50">
                    {lvl === 0 ? "戲法" : `${lvl} 環`}
                  </h4>
                  <span className="text-[10px] font-bold text-mirage-400 bg-white dark:bg-mirage-950 px-2 py-0.5 rounded-full">
                    {lvlSpells.length}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {!isReadOnly && (
                    <button
                      onClick={e => {
                        e.stopPropagation();
                        openSpellWorkshopModal(token.item.id, { defaultLevel: lvl, mode: "manage" });
                      }}
                      className="p-1.5 opacity-0 group-hover:opacity-100 transition-opacity text-mirage-400 hover:text-primary bg-white dark:bg-mirage-950 rounded-full shadow-sm"
                    >
                      <PlusIcon className="size-3.5" />
                    </button>
                  )}
                  <ChevronDownIcon
                    className={cn("size-5 text-mirage-400 transition-transform", collapsedTags[`spell_${lvl}`] && "-rotate-90")}
                  />
                </div>
              </div>

              {!collapsedTags[`spell_${lvl}`] && (
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={e => handleDragEnd(e, lvl, lvlSpells)}
                >
                  <SortableContext
                    items={lvlSpells.map(s => s.id)}
                    strategy={viewMode === "grid" ? rectSortingStrategy : verticalListSortingStrategy}
                  >
                    <div className={cn(viewMode === "grid" ? "grid grid-cols-2 gap-3" : "flex flex-col gap-3")}>
                      {lvlSpells.map(spell => (
                        <SortableSpellCard
                          key={spell.id}
                          spell={spell}
                          token={token}
                          effectiveAbilities={effectiveAbilities}
                          isReadOnly={isReadOnly}
                          role={role}
                          profBonus={profBonus}
                          viewMode={viewMode}
                          statTheme={statTheme}
                          frameStyle={spellFrameStyle}
                          slotStatus={getSpellSlotStatus(spell)}
                          exhaustionPenalty={passiveTotals.exhaustionD20Penalty}
                          canCastEmbers={canCastEmbers}
                          isSpellLocked={isOverSpellLimit}
                          onLockedAction={() => showFailBanner(overLimitMessage)}
                          onEdit={(sp: CustomSpell) =>
                            openSpellWorkshopModal(token.item.id, { spellId: sp.id, mode: "manage" })
                          }
                          onDelete={handleDeleteSpell}
                          onTogglePrepared={handleTogglePrepared}
                          onToggleHidden={handleToggleHidden}
                          onToggleBuff={handleToggleBuff}
                          onOpenCastModal={handleOpenCastModal}
                        />
                      ))}
                    </div>
                  </SortableContext>
                </DndContext>
              )}
            </div>
          );
        })}

        {visibleSpellsPool.length === 0 && (
          <div className="py-10 text-center text-xs font-bold text-mirage-400 bg-white/40 dark:bg-mirage-900/30 rounded-2xl border border-dashed border-mirage-200 dark:border-mirage-800">
            {showPreparedOnly ? "尚無已記憶法術" : "尚無任何法術"}
          </div>
        )}
      </div>

      {/* Two-stage cast modal with right-click advantage/disadvantage and crit support */}
      {castModalState && castRollInfo && (
        <div
          onClick={() => {
            playClickSound();
            setCastModalState(null);
          }}
          className="fixed inset-0 z-[200] flex items-center justify-center bg-mirage-950/75 p-4 animate-in fade-in duration-150"
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full max-w-[340px] rounded-3xl bg-white dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 p-4 shadow-2xl flex flex-col gap-3 animate-in zoom-in-95 duration-150"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <WandSparkIcon className="size-4 text-[#bb99ff] shrink-0" />
                <h3 className="font-black text-sm truncate">{castModalState.spell.name}</h3>
                {castModalState.step === "roll" && (
                  <span className="px-2 py-0.5 rounded-full bg-[#bb99ff]/20 text-[#bb99ff] text-[10px] font-black shrink-0">
                    {castModalState.selectedSource === "ritual"
                      ? "儀式"
                      : `${castModalState.selectedLevel} 環`}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setCastModalState(null);
                }}
                className="w-7 h-7 rounded-full hover:bg-mirage-100 dark:hover:bg-mirage-800 text-mirage-400 hover:text-white flex items-center justify-center outline-none"
              >
                <Cross2Icon className="size-4" />
              </button>
            </div>

            {castModalState.step === "select" ? (
              <>
                {((castModalState.spell.isConcentration && castModalState.spell.isConcentrating) ||
                  castModalState.spell.isBuffActive) &&
                  castModalState.spell.activeCastLevel && (
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        setCastModalState(prev =>
                          prev
                            ? {
                                ...prev,
                                selectedLevel: prev.spell.activeCastLevel || prev.spell.level,
                                step: "roll"
                              }
                            : null
                        );
                      }}
                      className="flex items-center justify-between px-3.5 py-2.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-300 text-xs font-black transition-all outline-none"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <ConcentrationIcon className="size-3.5" />
                        <span>延續 {castModalState.spell.activeCastLevel} 環施放</span>
                      </span>
                      <span className="text-[10px] opacity-85">免耗位</span>
                    </button>
                  )}

                {castModalState.spell.isConcentration &&
                  concentratingSpell &&
                  concentratingSpell.id !== castModalState.spell.id && (
                    <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500/15 border border-amber-400/40 text-[11px] font-bold text-amber-300">
                      <ConcentrationIcon className="size-3.5 shrink-0" />
                      <span className="truncate">將取代專注：{concentratingSpell.name}</span>
                    </div>
                  )}

                <div className="flex flex-col gap-1.5">
                  {(Number(castModalState.spell.freeCastMax) || 0) > 0 && (
                    <button
                      type="button"
                      disabled={
                        (castModalState.spell.freeCastCurrent !== undefined
                          ? Number(castModalState.spell.freeCastCurrent)
                          : Number(castModalState.spell.freeCastMax) || 0) <= 0
                      }
                      onClick={() => {
                        playClickSound();
                        setCastModalState(prev =>
                          prev
                            ? { ...prev, selectedSource: "free", selectedLevel: prev.spell.level }
                            : null
                        );
                      }}
                      className={cn(
                        "flex items-center justify-between px-3.5 py-2 rounded-full border text-xs font-bold transition-all outline-none disabled:opacity-35",
                        castModalState.selectedSource === "free"
                          ? "bg-amber-500/20 border-amber-400 text-amber-300"
                          : "bg-mirage-50 dark:bg-mirage-900 border-transparent"
                      )}
                    >
                      <span>免費次數</span>
                      <span className="font-mono">
                        {castModalState.spell.freeCastCurrent !== undefined
                          ? castModalState.spell.freeCastCurrent
                          : castModalState.spell.freeCastMax}
                      </span>
                    </button>
                  )}

                  {castModalState.spell.isRitual && (
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        setCastModalState(prev =>
                          prev
                            ? { ...prev, selectedSource: "ritual", selectedLevel: prev.spell.level }
                            : null
                        );
                      }}
                      className={cn(
                        "flex items-center justify-between px-3.5 py-2 rounded-full border text-xs font-bold transition-all outline-none",
                        castModalState.selectedSource === "ritual"
                          ? "bg-cyan-500/20 border-cyan-400 text-cyan-300"
                          : "bg-mirage-50 dark:bg-mirage-900 border-transparent"
                      )}
                    >
                      <span>儀式</span>
                      <span className="text-[11px] opacity-75">免耗位</span>
                    </button>
                  )}

                  {pactMagic.enabled && pactMagic.level >= castModalState.spell.level && (
                    <button
                      type="button"
                      disabled={pactMagic.current <= 0}
                      onClick={() => {
                        playClickSound();
                        setCastModalState(prev =>
                          prev
                            ? { ...prev, selectedSource: "pact", selectedLevel: pactMagic.level }
                            : null
                        );
                      }}
                      className={cn(
                        "flex items-center justify-between px-3.5 py-2 rounded-full border text-xs font-bold transition-all outline-none disabled:opacity-35",
                        castModalState.selectedSource === "pact"
                          ? "bg-purple-500/20 border-purple-400 text-purple-300"
                          : "bg-mirage-50 dark:bg-mirage-900 border-transparent"
                      )}
                    >
                      <span>契約 {pactMagic.level} 環</span>
                      <span className="font-mono">
                        {pactMagic.current}/{pactMagic.max}
                      </span>
                    </button>
                  )}

                  {!hasAnyConfiguredSlot ? (
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        setCastModalState(prev =>
                          prev
                            ? { ...prev, selectedSource: "unslotted", selectedLevel: prev.spell.level }
                            : null
                        );
                      }}
                      className={cn(
                        "flex items-center justify-between px-3.5 py-2 rounded-full border text-xs font-bold transition-all outline-none",
                        castModalState.selectedSource === "unslotted"
                          ? "bg-[#bb99ff]/20 border-[#bb99ff] text-[#bb99ff]"
                          : "bg-mirage-50 dark:bg-mirage-900 border-transparent"
                      )}
                    >
                      <span>{castModalState.spell.level} 環施放</span>
                      <span className="text-[10px] opacity-75">未設法術位</span>
                    </button>
                  ) : (
                    <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9]
                        .filter(l => l >= castModalState.spell.level && (token.spellSlots[l]?.max || 0) > 0)
                        .map(lvl => {
                          const slot = token.spellSlots[lvl] || { max: 0, current: 0 };
                          const active =
                            castModalState.selectedSource === "slot" &&
                            castModalState.selectedLevel === lvl;
                          return (
                            <button
                              key={lvl}
                              type="button"
                              disabled={slot.current <= 0}
                              onClick={() => {
                                playClickSound();
                                setCastModalState(prev =>
                                  prev ? { ...prev, selectedSource: "slot", selectedLevel: lvl } : null
                                );
                              }}
                              className={cn(
                                "py-1.5 px-2 rounded-2xl border text-xs font-black transition-all outline-none flex flex-col items-center disabled:opacity-30",
                                active
                                  ? "bg-[#bb99ff]/20 border-[#bb99ff] text-[#bb99ff]"
                                  : "bg-mirage-50 dark:bg-mirage-900 border-transparent text-mirage-500"
                              )}
                            >
                              <span>{lvl} 環</span>
                              <span className="text-[10px] font-mono opacity-75">
                                {slot.current}/{slot.max}
                              </span>
                            </button>
                          );
                        })}
                    </div>
                  )}
                </div>

                {castRollInfo.showDamage && castRollInfo.damageLabel && (
                  <div className="px-3.5 py-2 rounded-full bg-mirage-50 dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 flex items-center justify-between text-xs font-bold">
                    <span className="inline-flex items-center gap-1 text-mirage-400">
                      {castModalState.spell.isHealing ? <HealBadgeIcon /> : <DamageBadgeIcon />}
                      <span>{castModalState.selectedLevel} 環骰數</span>
                    </span>
                    <span className="font-black text-[#bb99ff] font-mono">
                      {castRollInfo.damageLabel}
                    </span>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2 border-t border-mirage-100 dark:border-mirage-800">
                  <Button
                    variant="ghost"
                    className="rounded-full text-xs font-bold h-8 px-4"
                    onClick={() => {
                      playClickSound();
                      setCastModalState(null);
                    }}
                  >
                    取消
                  </Button>
                  <Button
                    style={{ backgroundColor: "#bb99ff", color: "#0f172a" }}
                    className="rounded-full text-xs font-black h-8 px-6 border-none"
                    onClick={handleConfirmCast}
                  >
                    確認施放
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div className="flex flex-col gap-2 py-1">
                  {castRollInfo.showHit && (
                    <div className="flex flex-col gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          setCastHitAdvMenu(false);
                          rollDice(
                            "1d20",
                            castRollInfo!.totalHit,
                            `${castModalState.spell.name} ${castModalState.selectedLevel}環法術攻擊`
                          );
                        }}
                        onContextMenu={e => {
                          e.preventDefault();
                          playClickSound();
                          setCastHitAdvMenu(p => !p);
                        }}
                        title="左鍵普通檢定，右鍵選擇優勢或劣勢"
                        className="w-full h-11 rounded-full bg-sky-500/20 hover:bg-sky-500/30 text-sky-700 dark:text-sky-200 border border-sky-400/50 font-black text-sm flex items-center justify-between px-4 transition-all active:scale-[0.98] outline-none shadow-sm"
                      >
                        <span className="inline-flex items-center gap-2">
                          <HitBadgeIcon />
                          <span>法術命中</span>
                        </span>
                        <span className="font-mono text-base">
                          {formatModifier(castRollInfo.totalHit)}
                        </span>
                      </button>

                      {castHitAdvMenu && (
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              setCastHitAdvMenu(false);
                              rollDice(
                                "1d20",
                                castRollInfo!.totalHit,
                                `${castModalState.spell.name} ${castModalState.selectedLevel}環法術攻擊`,
                                undefined,
                                "ADVANTAGE"
                              );
                            }}
                            className="h-8 rounded-full bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-400 border border-emerald-400/40 text-xs font-black outline-none"
                          >
                            優勢擲骰
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              setCastHitAdvMenu(false);
                              rollDice(
                                "1d20",
                                castRollInfo!.totalHit,
                                `${castModalState.spell.name} ${castModalState.selectedLevel}環法術攻擊`,
                                undefined,
                                "DISADVANTAGE"
                              );
                            }}
                            className="h-8 rounded-full bg-rose-500/20 hover:bg-rose-500/35 text-rose-400 border border-rose-400/40 text-xs font-black outline-none"
                          >
                            劣勢擲骰
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {castRollInfo.showDamage && castRollInfo.damageLabel && (
                    <button
                      type="button"
                      onClick={() => {
                        if (castModalState.spell.isHealing) playHealingSound();
                        else playClickSound();
                        rollDice(
                          castRollInfo!.scaledDice || "1d6",
                          castRollInfo!.dmgFlat,
                          `${castModalState.spell.name} ${castModalState.selectedLevel}環${
                            castModalState.spell.isHealing ? "治療" : "傷害"
                          }`
                        );
                      }}
                      onContextMenu={e => {
                        if (castModalState.spell.isHealing || !castRollInfo!.scaledDice) return;
                        e.preventDefault();
                        playClickSound();
                        rollDice(
                          doubleDiceExpression(castRollInfo!.scaledDice),
                          castRollInfo!.dmgFlat,
                          `${castModalState.spell.name} ${castModalState.selectedLevel}環重擊`
                        );
                      }}
                      title={
                        castModalState.spell.isHealing
                          ? "點擊擲治療骰"
                          : "左鍵普通傷害，右鍵擲重擊雙倍骰"
                      }
                      className={cn(
                        "w-full h-11 rounded-full border font-black text-sm flex items-center justify-between px-4 transition-all active:scale-[0.98] outline-none shadow-sm",
                        castModalState.spell.isHealing
                          ? "bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-700 dark:text-emerald-200 border-emerald-400/50"
                          : "bg-rose-500/20 hover:bg-rose-500/30 text-rose-700 dark:text-rose-200 border-rose-400/50"
                      )}
                    >
                      <span className="inline-flex items-center gap-2">
                        {castModalState.spell.isHealing ? <HealBadgeIcon /> : <DamageBadgeIcon />}
                        <span>{castModalState.spell.isHealing ? "擲治療骰" : "擲傷害骰"}</span>
                      </span>
                      <span className="font-mono text-base flex items-center gap-1.5">
                        <span>{castRollInfo.damageLabel}</span>
                        {!castModalState.spell.isHealing &&
                          castModalState.spell.damageType &&
                          castModalState.spell.damageType !== "none" && (
                            <span className="text-xs opacity-85 font-sans">
                              {DAMAGE_TYPES[castModalState.spell.damageType]}
                            </span>
                          )}
                      </span>
                    </button>
                  )}

                  {(castModalState.spell.hasSaveDc ||
                    (castModalState.spell.appliedConditions &&
                      castModalState.spell.appliedConditions.length > 0)) && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {castModalState.spell.hasSaveDc && (
                        <span className="px-2.5 py-1 rounded-full bg-[#bb99ff]/20 text-[#bb99ff] border border-[#bb99ff]/40 text-xs font-black">
                          {formatTargetDcInfo(castRollInfo.saveDc, castModalState.spell).pill}
                        </span>
                      )}
                      {(castModalState.spell.appliedConditions || []).map(cid => (
                        <span
                          key={cid}
                          className="px-2.5 py-1 rounded-full bg-rose-500/20 text-rose-200 border border-rose-400/40 text-xs font-black"
                        >
                          {CONDITIONS_2024[cid] || cid}
                        </span>
                      ))}
                    </div>
                  )}

                  {castModalState.spell.embersId && canCastEmbers && (
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        castEmbersSpell(
                          castModalState.spell.embersId,
                          castModalState.spell.embersVariants || {}
                        );
                      }}
                      className="w-full h-9 rounded-full bg-orange-500/20 hover:bg-orange-500/30 text-orange-400 border border-orange-400/40 font-black text-xs transition-all outline-none"
                    >
                      觸發法術特效
                    </button>
                  )}

                  {castModalState.selectedLevel > castModalState.spell.level &&
                    castModalState.spell.upcastNote && (
                      <div className="px-3 py-2 rounded-2xl bg-mirage-50 dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 text-[11px] font-bold text-mirage-500 dark:text-mirage-300">
                        {castModalState.spell.upcastNote}
                      </div>
                    )}
                </div>

                <div className="flex justify-end pt-2 border-t border-mirage-100 dark:border-mirage-800">
                  <Button
                    style={{ backgroundColor: "#bb99ff", color: "#0f172a" }}
                    className="w-full rounded-full text-xs font-black h-8 border-none"
                    onClick={() => {
                      playClickSound();
                      setCastModalState(null);
                    }}
                  >
                    完成
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Prepared quota and pact magic settings modal */}
      {prepModalOpen && (
        <div
          onClick={() => {
            playClickSound();
            setPrepModalOpen(false);
          }}
          className="fixed inset-0 z-[200] flex items-center justify-center bg-mirage-950/75 p-4 animate-in fade-in duration-150"
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full max-w-[340px] rounded-3xl bg-white dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 p-4 shadow-2xl flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SettingsSliderIcon className="size-4 text-[#bb99ff]" />
                <h3 className="font-black text-sm">額度與契約</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setPrepModalOpen(false);
                }}
                className="w-7 h-7 rounded-full hover:bg-mirage-100 dark:hover:bg-mirage-800 text-mirage-400 hover:text-white flex items-center justify-center outline-none"
              >
                <Cross2Icon className="size-4" />
              </button>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-1.5 text-xs font-black text-[#bb99ff]">
                  <BookmarkIcon className="size-3.5 fill-current" />
                  <span>記憶額度</span>
                </div>
                <FloatingHoverCard
                  cardWidth={210}
                  content={
                    <div className="text-[11px] text-gray-200 leading-relaxed">
                      填 0 代表不設上限；戲法與常駐記憶法術不會計入額度。
                    </div>
                  }
                >
                  <QuestionMarkCircledIcon className="size-3.5 text-mirage-400 hover:text-[#bb99ff] cursor-help" />
                </FloatingHoverCard>
              </div>

              <Select
                value={prepDraft.mode}
                onValueChange={(v: any) => {
                  playClickSound();
                  setPrepDraft({ ...prepDraft, mode: v });
                }}
              >
                <SelectTrigger className="h-8 rounded-full bg-mirage-50 dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-xs font-bold px-3.5">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper" className="z-[9999] rounded-2xl">
                  <SelectItem value="custom" className="text-xs rounded-xl">自訂上限</SelectItem>
                  <SelectItem value="level_plus_mod" className="text-xs rounded-xl">等級 + 屬性</SelectItem>
                  <SelectItem value="half_level_plus_mod" className="text-xs rounded-xl">半等級 + 屬性</SelectItem>
                </SelectContent>
              </Select>

              <div className="grid grid-cols-2 gap-2">
                {prepDraft.mode === "custom" ? (
                  <div className="flex items-center bg-mirage-50 dark:bg-mirage-900 rounded-full border border-mirage-200 dark:border-mirage-800 px-3 h-8 gap-1.5">
                    <BookmarkIcon className="size-3 text-[#bb99ff] shrink-0" />
                    <input
                      type="number"
                      min={0}
                      max={40}
                      value={prepDraft.customMax}
                      onChange={e =>
                        setPrepDraft({ ...prepDraft, customMax: Math.max(0, Number(e.target.value)) })
                      }
                      className="flex-1 min-w-0 bg-transparent text-center text-xs font-black outline-none"
                    />
                  </div>
                ) : (
                  <div className="flex items-center justify-center gap-1.5 bg-mirage-50 dark:bg-mirage-900 rounded-full border border-mirage-200 dark:border-mirage-800 h-8 px-3 text-xs font-black text-emerald-400">
                    <BookmarkIcon className="size-3 shrink-0" />
                    <span className="font-mono">
                      {computePreparedSpellLimit(prepDraft, token.level || 1, spellcastingMod)}
                    </span>
                  </div>
                )}

                <div className="flex items-center bg-mirage-50 dark:bg-mirage-900 rounded-full border border-mirage-200 dark:border-mirage-800 px-3 h-8 gap-1.5">
                  <WandSparkIcon className="size-3 text-sky-400 shrink-0" />
                  <span className="text-[10px] font-black text-mirage-400 shrink-0">戲法</span>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={prepDraft.cantripMax}
                    onChange={e =>
                      setPrepDraft({ ...prepDraft, cantripMax: Math.max(0, Number(e.target.value)) })
                    }
                    className="flex-1 min-w-0 bg-transparent text-center text-xs font-black outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-mirage-200 dark:border-mirage-800 flex flex-col gap-2">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-1.5">
                  <WandSparkIcon className="size-3.5 text-purple-400" />
                  <span className="text-xs font-black text-purple-400">契約魔法</span>
                  <span className="text-[10px] font-bold px-2 py-0.2 rounded-full bg-emerald-500/15 text-emerald-400">
                    短休
                  </span>
                </div>
                <Checkbox
                  checked={pactDraft.enabled}
                  onCheckedChange={chk => {
                    playClickSound();
                    setPactDraft({ ...pactDraft, enabled: Boolean(chk) });
                  }}
                  className="rounded-full"
                />
              </div>

              {pactDraft.enabled && (
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex items-center bg-mirage-50 dark:bg-mirage-900 rounded-full border border-mirage-200 dark:border-mirage-800 px-3 h-8 gap-1.5">
                    <span className="text-[10px] font-black text-mirage-400 shrink-0">格數</span>
                    <input
                      type="number"
                      min={1}
                      max={6}
                      value={pactDraft.max}
                      onChange={e => {
                        const v = Math.max(1, Math.min(6, Number(e.target.value)));
                        setPactDraft({ ...pactDraft, max: v, current: v });
                      }}
                      className="flex-1 min-w-0 bg-transparent text-center text-xs font-black outline-none"
                    />
                  </div>
                  <div className="flex items-center bg-mirage-50 dark:bg-mirage-900 rounded-full border border-mirage-200 dark:border-mirage-800 px-3 h-8 gap-1.5">
                    <span className="text-[10px] font-black text-mirage-400 shrink-0">環階</span>
                    <input
                      type="number"
                      min={1}
                      max={5}
                      value={pactDraft.level}
                      onChange={e =>
                        setPactDraft({
                          ...pactDraft,
                          level: Math.max(1, Math.min(5, Number(e.target.value)))
                        })
                      }
                      className="flex-1 min-w-0 bg-transparent text-center text-xs font-black outline-none"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-mirage-100 dark:border-mirage-800">
              <Button
                variant="ghost"
                className="rounded-full text-xs font-bold h-8 px-4"
                onClick={() => {
                  playClickSound();
                  setPrepModalOpen(false);
                }}
              >
                取消
              </Button>
              <Button
                style={{ backgroundColor: "#bb99ff", color: "#0f172a" }}
                className="rounded-full text-xs font-black h-8 px-6 border-none"
                onClick={handleSavePrepAndPact}
              >
                儲存
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}