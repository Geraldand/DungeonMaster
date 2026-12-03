// File: src/characterSheet/tabs/InfoTab.tsx
import React, { useState, useMemo, useEffect } from "react";
import OBR from "@owlbear-rodeo/sdk";
import { useTokenState, useTokenDispatch } from "../TokenContext";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectGroup, SelectLabel, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  PlusIcon,
  ChevronDownIcon,
  TokensIcon,
  DoubleArrowUpIcon,
  SunIcon,
  HeartIcon,
  Pencil1Icon,
  TrashIcon,
  Cross2Icon,
  Link2Icon,
  CheckIcon
} from "@radix-ui/react-icons";
import { cn } from "@/lib/utils";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, DragEndEvent } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, rectSortingStrategy, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  playClickSound,
  playLevelUpSound,
  playHealingSound,
  playRippingSound,
  openSpellbookModal,
  openJournalModal,
  saveCompactMetadataArray,
  readShardedMetadataArray,
  getSpellVisualTheme,
  SPELL_VISUAL_THEMES,
  getJournalPaperTheme,
  stripNoteFormatting,
  NoteContentRenderer,
  HeaderNumericInput,
  JOURNAL_TAGS,
  TRACKER_ICONS,
  INVENTORY_CATEGORIES,
  JournalBookIcon,
  PinTackIcon,
  ExhaustionFlameIcon,
  RestCampfireIcon,
  RestMoonIcon,
  DiceD20Icon,
  SparkIdeaIcon,
  WandSparkIcon,
  SearchMagnifyIcon,
  ChecklistIcon
} from "../SheetComponents";
import { getPluginId, PLUGIN_METADATA_ID } from "@/getPluginId";
import {
  LEVEL_METADATA_ID,
  HEALTH_METADATA_ID,
  TEMP_HEALTH_METADATA_ID
} from "@/metadataHelpers/itemMetadataIds";
import { XP_THRESHOLDS, ABILITY_NAMES } from "@/constants/dndSettings";
import { rollDice } from "../diceLink";
import { getAbilityModifier, getProficiencyBonus } from "@/dndCalculations";
import { getMergedArray } from "@/metadataHelpers/metadataHelpers";
import { CustomAction, CustomSpell, PactMagicConfig, RoleplayAnchors } from "@/metadataHelpers/TokenType";

export interface Tracker {
  id: string;
  name: string;
  max: number;
  current: number;
  trackerType: "dots" | "bar" | "number" | "dice" | string;
  maxMode?: "fixed" | "pb" | "str" | "dex" | "con" | "int" | "wis" | "cha";
  dieFace?: string;
  step?: number;
  color?: string;
  icon?: string;
  linkedItemId?: string;
  restType?: "short" | "long" | "none";
  shortRestRecovery?: "full" | "half" | "one" | "none";
  lowThreshold?: number;
  description?: string;
}

export interface JournalCard {
  id: string;
  title: string;
  content: string;
  color: string;
  tag?: string;
  pinned?: boolean;
  createdAt?: number;
}

const TRACKER_TEMPLATES: Array<Omit<Tracker, "id" | "current">> = [
  { name: "自訂資源", max: 3, maxMode: "fixed", trackerType: "dots", color: "default", icon: "gem", restType: "short", shortRestRecovery: "full", step: 1, description: "" },
  { name: "卓越骰", max: 4, maxMode: "fixed", trackerType: "dice", dieFace: "d8", color: "red", icon: "sword", restType: "short", shortRestRecovery: "full", step: 1, description: "消耗一枚卓越骰執行戰技，短休或長休後全數恢復。" },
  { name: "吟遊詩人激勵", max: 3, maxMode: "cha", trackerType: "dice", dieFace: "d8", color: "cha", icon: "star", restType: "long", shortRestRecovery: "none", step: 1, description: "次數等同魅力調整值，消耗並擲激勵骰支援同伴。" },
  { name: "專注點", max: 3, maxMode: "fixed", trackerType: "dots", color: "cyan", icon: "droplet", restType: "short", shortRestRecovery: "full", step: 1, description: "武僧專注點，短休或長休後全數恢復。" },
  { name: "術法點", max: 3, maxMode: "fixed", trackerType: "dots", color: "default", icon: "gem", restType: "long", shortRestRecovery: "none", step: 1, description: "術士超魔與法術位轉換資源，長休後恢復。" },
  { name: "狂暴", max: 2, maxMode: "fixed", trackerType: "dots", color: "rose", icon: "flame", restType: "long", shortRestRecovery: "one", step: 1, description: "2024 規則短休可恢復 1 次，長休全數恢復。" },
  { name: "彈藥", max: 20, maxMode: "fixed", trackerType: "number", color: "emerald", icon: "bow", restType: "none", shortRestRecovery: "none", step: 1, description: "箭矢或弩矢數量追蹤。" }
];

const INSPIRATION_CATEGORY_LABELS: Record<string, string> = {
  camp: "營地閒聊",
  explore: "探索反應",
  npc: "NPC 互動",
  combat_desc: "戰場描寫",
  short_rest: "短休事件",
  trait: "角色特質",
  trinket: "隨身小物",
  secret: "個人秘密",
  battle_cry: "戰鬥吶喊",
  social: "社交舉止",
  memory: "回憶過往",
  fear: "恐懼直覺"
};

const INSPIRATION_TABLES: Record<string, string[]> = {
  camp: [
    "你正專注保養裝備。同伴走向你時，你會主動挑起話題還是等待對方開口？",
    "今晚的營火讓你想起過去某個難忘的夜晚。你會分享經歷還是保持沉默？",
    "你注意到某位隊友心事重重。你會如何表達關心，或給予獨處空間？",
    "輪流守夜時，在寂靜的深夜裡你最想向同班夥伴確認哪件事？",
    "整理背包時不慎掉出一件具特殊意義的小物，面對隊友好奇目光你如何回應？",
    "臨睡前你做了一個固定的祈禱或儀式，這帶給你平靜還是沉重的責任？"
  ],
  explore: [
    "踏入古老遺跡時，空氣中的氣味讓你第一時間聯想到什麼？",
    "面對刻滿符文的石門，你的直覺是找機關、解讀文字還是強行突破？",
    "地面積灰留下混亂腳印，你試圖從中判斷敵人數量、體型還是離開時間？",
    "四周突然陷入詭異寂靜，你如何向隊友傳遞戒備信號？"
  ],
  npc: [
    "對方說話時眼神不斷閃躲，你會溫和安撫、直接戳破還是順勢套話？",
    "這位陌生人主動提出看似過於優渥的報酬，你最先懷疑哪個環節？",
    "對方的口音或飾品讓你聯想到某個舊識，你會試探對方的來歷嗎？",
    "談判陷入僵局，你打算拿出什麼非金錢的籌碼打破平衡？"
  ],
  combat_desc: [
    "描寫你閃避攻擊時衣擺與腳步的細微變化，展現角色的戰鬥流派。",
    "法術或武器命中瞬間，周遭空氣產生了什麼獨特的聲響、氣味或光影？",
    "即使承受重擊仍咬牙站穩，你的眼神與呼吸流露出怎樣的執念？",
    "終結對手的最後一擊，你刻意選擇了俐落收尾還是留有餘地？"
  ],
  short_rest: [
    "喘息包紮的空檔，你隨手遞給身旁隊友什麼補給或講了一句什麼話？",
    "檢視剛剛戰鬥在裝備上留下的新缺口，這個痕跡讓你意識到哪個破綻？",
    "短暫靜坐調息時，哪個剛才戰鬥中的畫面在你腦海裡反覆重播？"
  ],
  trait: [
    "面臨艱難抉擇時，你最難割捨的是公平正義、同伴安危還是自身利益？",
    "當個人原則與團隊利益衝突時，你習慣用什麼方式尋求平衡？",
    "什麼樣的情境最容易觸碰你的底線，讓你失去往日冷靜？"
  ],
  trinket: [
    "腰帶皮囊裡裝的不是金幣，而是什麼讓你無比珍惜的小物件？",
    "主要武器或法器上刻著一道特殊痕跡，背後代表著什麼故事？",
    "行囊中有件毫無戰鬥價值卻始終帶著的物品，真正原因是什麼？"
  ],
  secret: [
    "你向隊伍隱瞞了真正的姓氏或出身，是為了逃避追捕還是家族陰影？",
    "你深知自身力量伴隨著某種代價，你是如何壓制並隱瞞它的？",
    "若有一天秘密不得不公開，你最害怕失去的是信任、自由還是現有生活？"
  ],
  battle_cry: [
    "拔出武器凝聚魔力的瞬間，你的喊話是在威懾敵人還是激勵隊友？",
    "遭遇伏擊陷入混亂時，你發出的第一聲號令是如何穩住陣型的？",
    "看見同伴陷入重圍衝上前時，你的怒吼展現了此刻怎樣的情緒？"
  ],
  social: [
    "走進繁華酒館或議會時，你習慣先在角落觀察還是直接走向中心？",
    "談判涉及報酬分配時，你的神情與語氣會有什麼明顯變化？",
    "當隊友在社交場合說錯話引發緊張時，你會如何出面打圓場？"
  ],
  memory: [
    "聞到某種熟悉氣味時，腦海中浮現起童年的哪座場景？",
    "遇見某位氣質特殊的陌生人，對方的神態讓你想起了哪位失聯故人？",
    "若能對當初剛踏上旅程的自己說一句話，你會提醒自己什麼？"
  ],
  fear: [
    "踏入此處瞬間，空氣中難以言喻的壓迫感讓你後頸發涼。",
    "眼前看似唾手可得的寶藏卻毫無防禦痕跡，這份反常讓你作何推斷？",
    "解開謎題的瞬間，你的危機直覺告訴你機關聲剛驚醒了某個存在。"
  ]
};

const ROLEPLAY_MOODS = [
  "強裝鎮定",
  "戒心拉滿",
  "興致勃勃",
  "暗自憂慮",
  "自信從容",
  "略顯焦躁",
  "溫和克制",
  "蓄勢待發",
  "帶點諷刺",
  "懷念過去"
];

const SkullIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="9" cy="12" r="1" />
    <circle cx="15" cy="12" r="1" />
    <path d="M8 20v2h8v-2" />
    <path d="M12.5 17l-.5-1-.5 1h1z" />
    <path d="M16 20a2 2 0 0 0 1.56-3.25 8 8 0 1 0-11.12 0A2 2 0 0 0 8 20" />
  </svg>
);

function resolveTrackerMax(t: Tracker, profBonus: number, abilities: any): number {
  const mode = t.maxMode || "fixed";
  if (mode === "pb") return profBonus;
  if (["str", "dex", "con", "int", "wis", "cha"].includes(mode)) {
    return Math.max(1, getAbilityModifier(abilities?.[mode] || 10));
  }
  return Math.max(0, Number(t.max) || 0);
}

// Clickable visual card for custom trackers without hover popups
const VisualTrackerCard = React.memo(function VisualTrackerCard({
  t,
  profBonus,
  abilities,
  isReadOnly,
  inventory,
  onValueChange,
  onInspect,
  onEdit,
  onDelete
}: any) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: t.id });
  const [confirmDelete, setConfirmDelete] = useState(false);

  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition: isDragging ? undefined : transition,
    zIndex: isDragging ? 40 : 1
  };

  const visualTheme = getSpellVisualTheme(t.color || "default");
  const currentIcon = TRACKER_ICONS[t.icon] || TRACKER_ICONS.gem;
  const linkedItem = t.linkedItemId ? inventory?.find((i: any) => i.id === t.linkedItemId) : null;
  const maxVal = resolveTrackerMax(t, profBonus, abilities);
  const currentVal = linkedItem
    ? Number(linkedItem.quantity) || 0
    : Math.min(maxVal > 0 ? maxVal : 999, Math.max(0, Number(t.current) || 0));
  const displayName = linkedItem ? linkedItem.name : t.name;
  const stepSize = Math.max(1, Number(t.step) || 1);
  const threshold = t.lowThreshold !== undefined ? Number(t.lowThreshold) : 0.25;
  const ratio = maxVal > 0 ? currentVal / maxVal : 1;
  const isLow = maxVal > 0 && (currentVal === 0 || ratio <= threshold);
  const isDepleted = maxVal > 0 && currentVal <= 0;

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...(!isReadOnly ? { ...attributes, ...listeners } : {})}
      onClick={() => {
        if (!isDragging) {
          playClickSound();
          onInspect(t.id);
        }
      }}
      className={cn(
        "relative group/item flex flex-col justify-between gap-2 p-3 rounded-2xl border overflow-hidden select-none cursor-pointer shadow-sm",
        isDepleted
          ? "bg-mirage-100/50 dark:bg-mirage-950/75 border-mirage-200/50 dark:border-mirage-800/50"
          : cn("bg-white dark:bg-mirage-900/60", visualTheme.lightBg, visualTheme.lightBorder),
        isDragging
          ? "border-[#bb99ff] ring-2 ring-[#bb99ff] shadow-[0_0_16px_rgba(187,153,255,0.45)] opacity-95"
          : isLow && !isDepleted
          ? "border-rose-400/60 shadow-[0_0_10px_rgba(244,63,94,0.18)] transition-colors"
          : "transition-colors"
      )}
    >
      <div className={cn("absolute left-0 top-0 bottom-0 w-1", isDepleted ? "bg-mirage-400/30" : visualTheme.bar)} />

      {/* Header row */}
      <div className="flex items-center justify-between gap-1.5 pl-1">
        <div className={cn("flex items-center gap-1.5 min-w-0 flex-1", isDepleted && "opacity-45 grayscale")}>
          <span className={cn("w-6 h-6 rounded-full flex items-center justify-center text-white shrink-0 shadow-sm", visualTheme.orb)}>
            {currentIcon}
          </span>
          <span className="text-[13px] font-black truncate">{displayName || "未命名"}</span>
          {linkedItem && <Link2Icon className="size-3 text-mirage-400 shrink-0" />}
        </div>

        <div className="flex items-center gap-1 shrink-0 group-hover/item:opacity-0 transition-opacity">
          {t.restType && t.restType !== "none" && (
            <span
              className={cn(
                "text-[10px] px-2 py-0.2 rounded-full font-black",
                t.restType === "short"
                  ? "bg-emerald-500/15 text-emerald-400"
                  : "bg-sky-500/15 text-sky-400"
              )}
            >
              {t.restType === "short" ? "短" : "長"}
            </span>
          )}
        </div>

        {!isReadOnly && (
          <div
            onPointerDown={e => e.stopPropagation()}
            onClick={e => e.stopPropagation()}
            className="absolute right-2 top-2 flex gap-0.5 opacity-0 group-hover/item:opacity-100 transition-opacity bg-white/95 dark:bg-[#1e2235]/95 px-1 py-0.5 rounded-full border border-mirage-200 dark:border-white/15 shadow-md z-10"
          >
            <button
              onClick={() => {
                playClickSound();
                onEdit(t);
              }}
              aria-label="編輯資源"
              className="p-1 text-mirage-400 hover:text-[#bb99ff] outline-none"
            >
              <Pencil1Icon className="size-3" />
            </button>
            <button
              onClick={() => {
                playClickSound();
                if (confirmDelete) onDelete(t.id);
                else {
                  setConfirmDelete(true);
                  setTimeout(() => setConfirmDelete(false), 3000);
                }
              }}
              aria-label="刪除資源"
              className={cn("p-1 outline-none", confirmDelete ? "text-rose-500" : "text-mirage-400 hover:text-rose-500")}
            >
              {confirmDelete ? <Cross2Icon className="size-3" /> : <TrashIcon className="size-3" />}
            </button>
          </div>
        )}
      </div>

      {/* Interactive control body */}
      <div className="pl-1">
        {t.trackerType === "dice" ? (
          <div className="flex items-center justify-center gap-2">
            <div className="flex items-center gap-1 bg-black/5 dark:bg-black/25 rounded-full px-1.5 h-7">
              <button
                type="button"
                disabled={isReadOnly || currentVal <= 0}
                onPointerDown={e => e.stopPropagation()}
                onClick={e => {
                  e.stopPropagation();
                  onValueChange(t, currentVal - stepSize);
                }}
                className="w-5 h-5 rounded-full bg-white/80 dark:bg-mirage-800 text-xs font-black flex items-center justify-center disabled:opacity-30 outline-none"
              >
                -
              </button>
              <span className={cn("font-mono text-xs font-black px-1", isLow ? "text-rose-400" : visualTheme.value)}>
                {currentVal}/{maxVal}
              </span>
              <button
                type="button"
                disabled={isReadOnly || (!linkedItem && maxVal > 0 && currentVal >= maxVal)}
                onPointerDown={e => e.stopPropagation()}
                onClick={e => {
                  e.stopPropagation();
                  onValueChange(t, currentVal + stepSize);
                }}
                className="w-5 h-5 rounded-full bg-white/80 dark:bg-mirage-800 text-xs font-black flex items-center justify-center disabled:opacity-30 outline-none"
              >
                +
              </button>
            </div>

            <button
              type="button"
              disabled={isReadOnly || currentVal <= 0}
              onPointerDown={e => e.stopPropagation()}
              onClick={e => {
                e.stopPropagation();
                onValueChange(t, currentVal - 1);
                rollDice(`1${t.dieFace || "d8"}`, 0, displayName);
              }}
              className={cn(
                "h-7 px-2.5 rounded-full text-[11px] font-black text-white flex items-center gap-1 shadow-sm transition-transform active:scale-95 disabled:opacity-30 outline-none",
                visualTheme.orb
              )}
            >
              <DiceD20Icon className="size-3" />
              <span>{t.dieFace || "d8"}</span>
            </button>
          </div>
        ) : t.trackerType === "bar" ? (
          <div className="flex flex-col gap-1">
            <div className="w-full h-2 rounded-full bg-black/10 dark:bg-black/35 overflow-hidden">
              <div
                className={cn("h-full transition-all duration-300", isLow ? "bg-rose-500" : visualTheme.orb)}
                style={{ width: `${maxVal > 0 ? Math.min(100, (currentVal / maxVal) * 100) : 0}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono font-black">
              <button
                type="button"
                disabled={isReadOnly || currentVal <= 0}
                onPointerDown={e => e.stopPropagation()}
                onClick={e => {
                  e.stopPropagation();
                  onValueChange(t, currentVal - stepSize);
                }}
                className="px-2 py-0.2 rounded-full bg-black/5 dark:bg-black/25 hover:bg-[#bb99ff]/25 disabled:opacity-30 outline-none"
              >
                -{stepSize}
              </button>
              <span className={cn(isLow ? "text-rose-400" : visualTheme.value)}>
                {currentVal}/{maxVal}
              </span>
              <button
                type="button"
                disabled={isReadOnly || (!linkedItem && maxVal > 0 && currentVal >= maxVal)}
                onPointerDown={e => e.stopPropagation()}
                onClick={e => {
                  e.stopPropagation();
                  onValueChange(t, currentVal + stepSize);
                }}
                className="px-2 py-0.2 rounded-full bg-black/5 dark:bg-black/25 hover:bg-[#bb99ff]/25 disabled:opacity-30 outline-none"
              >
                +{stepSize}
              </button>
            </div>
          </div>
        ) : t.trackerType === "number" || maxVal > 10 ? (
          <div className="flex items-center justify-between bg-black/5 dark:bg-black/25 rounded-full h-8 px-1.5">
            <button
              type="button"
              disabled={isReadOnly || currentVal <= 0}
              onPointerDown={e => e.stopPropagation()}
              onClick={e => {
                e.stopPropagation();
                onValueChange(t, currentVal - stepSize);
              }}
              className="w-6 h-6 rounded-full bg-white dark:bg-mirage-800 font-black text-xs flex items-center justify-center shadow-sm disabled:opacity-30 outline-none"
            >
              -
            </button>
            <span className={cn("font-mono text-sm font-black", isLow ? "text-rose-400" : visualTheme.value)}>
              {currentVal}
              {maxVal > 0 ? <span className="text-[10px] opacity-60">/{maxVal}</span> : ""}
            </span>
            <button
              type="button"
              disabled={isReadOnly || (!linkedItem && maxVal > 0 && currentVal >= maxVal)}
              onPointerDown={e => e.stopPropagation()}
              onClick={e => {
                e.stopPropagation();
                onValueChange(t, currentVal + stepSize);
              }}
              className="w-6 h-6 rounded-full bg-white dark:bg-mirage-800 font-black text-xs flex items-center justify-center shadow-sm disabled:opacity-30 outline-none"
            >
              +
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-1.5 py-0.5 min-h-[24px]">
            {Array.from({ length: Math.min(maxVal, 10) }).map((_, i) => {
              const filled = i < currentVal;
              return (
                <button
                  key={i}
                  type="button"
                  disabled={isReadOnly}
                  onPointerDown={e => e.stopPropagation()}
                  onClick={e => {
                    e.stopPropagation();
                    onValueChange(t, i + 1 === currentVal ? i : i + 1);
                  }}
                  className={cn(
                    "w-4 h-4 rounded-full border transition-all outline-none",
                    !isReadOnly && "cursor-pointer hover:scale-125",
                    filled
                      ? cn(visualTheme.orb, "border-transparent shadow-sm")
                      : "border-mirage-300 dark:border-mirage-700 bg-transparent opacity-50"
                  )}
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
});

export default function InfoTab() {
  const { token, isReadOnly, profBonus, viewMode: globalViewMode, campaignSettings } = useTokenState();
  const { updateTokenData, updateTokenArrayItem, deleteTokenArrayItem } = useTokenDispatch() as any;

  const [subTab, setSubTab] = useState<"resources" | "notes" | "survival">("resources");
  const [resourceFilter, setResourceFilter] = useState<"all" | "custom" | "synced">("all");
  const [exhaustionDrawerOpen, setExhaustionDrawerOpen] = useState(false);

  // Resource detail modal state
  const [inspectingTrackerId, setInspectingTrackerId] = useState<string | null>(null);

  // Notes grid/list state and paper reader modal
  const [noteTagFilter, setNoteTagFilter] = useState<string>("all");
  const [noteSortOrder, setNoteSortOrder] = useState<"newest" | "oldest">("newest");
  const [noteSearchOpen, setNoteSearchOpen] = useState(false);
  const [noteSearchQuery, setNoteSearchQuery] = useState("");
  const [readingNoteId, setReadingNoteId] = useState<string | null>(null);
  const [confirmDeleteNoteId, setConfirmDeleteNoteId] = useState<string | null>(null);

  // Survival & Roleplay state
  const [activeModal, setActiveModal] = useState<"none" | "tracker">("none");
  const [editingItem, setEditingItem] = useState<any>(null);
  const [inspirationCategory, setInspirationCategory] = useState<string>("camp");
  const [currentInspiration, setCurrentInspiration] = useState<string>("");
  const [currentMood, setCurrentMood] = useState<string>("");
  const [editingAnchors, setEditingAnchors] = useState(false);
  const [anchorsDraft, setAnchorsDraft] = useState<RoleplayAnchors>({});
  const [quickHealInput, setQuickHealInput] = useState<string>("");
  const [hasRolledHp, setHasRolledHp] = useState<boolean>(false);
  const [confirmRest, setConfirmRest] = useState<"short" | "long" | null>(null);
  const [restNotice, setRestNotice] = useState<string | null>(null);
  const [showPostRestSpellbook, setShowPostRestSpellbook] = useState<boolean>(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const rawMetadata = (token.item.metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};
  const trackers = getMergedArray<Tracker>(token.item, getPluginId("trackers"), "trackers");
  const journalCards = getMergedArray<JournalCard>(token.item, getPluginId("journalCards"), "journalCards");

  const filteredNotes = useMemo(() => {
    const q = noteSearchQuery.trim().toLowerCase();
    return [...journalCards]
      .filter(c => {
        if (noteTagFilter !== "all" && (c.tag || "none") !== noteTagFilter) return false;
        if (!q) return true;
        const tagLabel = JOURNAL_TAGS.find(t => t.id === c.tag)?.label || "";
        return `${c.title} ${c.content} ${tagLabel}`.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        const timeA = a.createdAt || 0;
        const timeB = b.createdAt || 0;
        return noteSortOrder === "newest" ? timeB - timeA : timeA - timeB;
      });
  }, [journalCards, noteTagFilter, noteSortOrder, noteSearchQuery]);

  const readingNote = readingNoteId ? journalCards.find(c => c.id === readingNoteId) || null : null;
  const inspectingTracker = inspectingTrackerId
    ? trackers.find(t => t.id === inspectingTrackerId) || null
    : null;

  useEffect(() => {
    if (readingNoteId && !readingNote) setReadingNoteId(null);
  }, [readingNoteId, readingNote]);

  useEffect(() => {
    if (inspectingTrackerId && !inspectingTracker) setInspectingTrackerId(null);
  }, [inspectingTrackerId, inspectingTracker]);

  const currentXp = Number(rawMetadata.xp) || 0;
  const currentLevel = token.level || 1;
  const nextLevelXp = XP_THRESHOLDS[currentLevel + 1] || XP_THRESHOLDS[XP_THRESHOLDS.length - 1];
  const prevLevelXp = XP_THRESHOLDS[currentLevel] || 0;
  const isMaxLevel = currentLevel >= 20;
  const canLevelUp = !isMaxLevel && currentXp >= nextLevelXp;
  const progressPercent = isMaxLevel
    ? 100
    : Math.max(0, Math.min(100, ((currentXp - prevLevelXp) / (nextLevelXp - prevLevelXp)) * 100));

  const deathSaves = rawMetadata.deathSaves || { successes: 0, failures: 0 };
  const heroicInspiration = Boolean(rawMetadata.heroicInspiration);
  const currentHitDice = rawMetadata.currentHitDice !== undefined ? Number(rawMetadata.currentHitDice) : currentLevel;
  const hitDiceType = (rawMetadata.hitDiceType as string) || "d8";
  const exhaustion = Math.max(0, Math.min(6, Number(rawMetadata.exhaustion) || 0));
  const pactMagic: PactMagicConfig | undefined = rawMetadata.pactMagic;
  const rpAnchors: RoleplayAnchors = rawMetadata.roleplayAnchors || {};

  const syncedActionResources = (token.actions || []).filter(a => a.hasRestTracker);
  const syncedSpellFreeCasts = (token.spells || []).filter(s => (Number(s.freeCastMax) || 0) > 0);
  const syncedCount =
    syncedActionResources.length +
    syncedSpellFreeCasts.length +
    (pactMagic?.enabled ? 1 : 0);

  const showToast = (msg: string) => {
    setRestNotice(msg);
    window.setTimeout(() => setRestNotice(prev => (prev === msg ? null : prev)), 2400);
  };

  const handleTrackerValueChange = (t: Tracker, nextVal: number) => {
    if (isReadOnly) return;
    playClickSound();
    const linkedItem = t.linkedItemId ? (token.inventory || []).find(i => i.id === t.linkedItemId) : null;
    if (linkedItem) {
      const clamped = Math.max(0, nextVal);
      updateTokenArrayItem("inventory", linkedItem.id, { ...linkedItem, quantity: clamped });
    } else {
      const maxVal = resolveTrackerMax(t, profBonus, token.abilities);
      const clamped = maxVal > 0 ? Math.max(0, Math.min(maxVal, nextVal)) : Math.max(0, nextVal);
      updateTokenArrayItem("trackers", t.id, { ...t, current: clamped });
    }
  };

  const handleStepActionCharge = (act: CustomAction, delta: number) => {
    if (isReadOnly) return;
    playClickSound();
    const maxUses = act.restMaxMode === "pb" ? profBonus : Math.max(1, Number(act.restMax) || 1);
    const curUses =
      act.restCurrent !== undefined
        ? Math.min(maxUses, Math.max(0, Number(act.restCurrent)))
        : act.isRestUsed
        ? 0
        : maxUses;
    const nextVal = Math.max(0, Math.min(maxUses, curUses + delta));
    updateTokenArrayItem("actions", act.id, {
      ...act,
      restCurrent: nextVal,
      isRestUsed: nextVal === 0
    });
  };

  const handleStepSpellFreeCast = (sp: CustomSpell, delta: number) => {
    if (isReadOnly) return;
    playClickSound();
    const maxUses = Number(sp.freeCastMax) || 0;
    const curUses = sp.freeCastCurrent !== undefined ? Number(sp.freeCastCurrent) : maxUses;
    const nextVal = Math.max(0, Math.min(maxUses, curUses + delta));
    updateTokenArrayItem("spells", sp.id, { ...sp, freeCastCurrent: nextVal });
  };

  const handleStepPactMagic = (delta: number) => {
    if (isReadOnly || !pactMagic?.enabled) return;
    const nextVal = Math.max(0, Math.min(pactMagic.max || 0, (pactMagic.current || 0) + delta));
    if (nextVal < pactMagic.current) playRippingSound();
    else playClickSound();
    updateTokenData("pactMagic", { ...pactMagic, current: nextVal });
  };

  const handleToggleChecklistLine = (card: JournalCard, lineIdx: number) => {
    if (isReadOnly) return;
    playClickSound();
    const lines = (card.content || "").replace(/\r\n?/g, "\n").split("\n");
    const target = lines[lineIdx];
    if (target === undefined) return;
    if (/^\s*(?:-\s*)?\[\s*\]/.test(target)) {
      lines[lineIdx] = target.replace(/\[\s*\]/, "[x]");
    } else if (/^\s*(?:-\s*)?\[\s*[xX]\s*\]/.test(target)) {
      lines[lineIdx] = target.replace(/\[\s*[xX]\s*\]/, "[ ]");
    }
    updateTokenArrayItem("journalCards", card.id, { ...card, content: lines.join("\n") });
  };

  // Unified rest handler using compact sharded storage
  const triggerRestAction = async (restKind: "short" | "long") => {
    if (confirmRest !== restKind) {
      playClickSound();
      setConfirmRest(restKind);
      window.setTimeout(() => {
        setConfirmRest(prev => (prev === restKind ? null : prev));
      }, 3000);
      return;
    }

    playHealingSound();
    setConfirmRest(null);
    const pb = getProficiencyBonus(currentLevel);
    const actionsKey = getPluginId("actions");
    const trackersKey = getPluginId("trackers");
    const spellsKey = getPluginId("spells");
    const slotsKey = getPluginId("spellSlots");

    try {
      await OBR.scene.items.updateItems([token.item.id], items => {
        if (items.length === 0) return;
        const item = items[0] as any;
        const meta = (item.metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};

        if (restKind === "long") {
          if (token.maxHealth > 0) meta[HEALTH_METADATA_ID] = token.maxHealth;
          meta[TEMP_HEALTH_METADATA_ID] = 0;
          meta.deathSaves = { successes: 0, failures: 0 };
          meta.currentHitDice = currentLevel;
          if (Number(meta.exhaustion) > 0) {
            meta.exhaustion = Math.max(0, Number(meta.exhaustion) - 1);
          }

          if (meta.formImageBackup) {
            if (meta.formImageBackup.image) item.image = { ...meta.formImageBackup.image };
            if (meta.formImageBackup.grid) item.grid = { ...meta.formImageBackup.grid };
            if (meta.formImageBackup.scale) item.scale = { ...meta.formImageBackup.scale };
            delete meta.formImageBackup;
          }
        }

        if (meta.pactMagic && meta.pactMagic.enabled) {
          meta.pactMagic = {
            ...meta.pactMagic,
            current: Number(meta.pactMagic.max) || 0
          };
        }
        item.metadata[PLUGIN_METADATA_ID] = meta;

        const fullActions = readShardedMetadataArray<CustomAction>(item.metadata, actionsKey).map(act => {
          const updated = { ...act };
          if (updated.hasRestTracker) {
            const shouldReset =
              restKind === "long" || (restKind === "short" && (updated.restType || "short") === "short");
            if (shouldReset) {
              const maxUses =
                updated.restMaxMode === "pb" ? pb : Math.max(1, Number(updated.restMax) || 1);
              updated.isRestUsed = false;
              updated.restCurrent = maxUses;
            }
          }
          if (restKind === "long" && updated.isFormActive) {
            updated.isFormActive = false;
            updated.activeFormId = "";
          }
          return updated;
        });
        saveCompactMetadataArray(item.metadata, actionsKey, fullActions);

        const fullTrackers = readShardedMetadataArray<Tracker>(item.metadata, trackersKey).map(tr => {
          if (tr.linkedItemId) return tr;
          const maxVal = resolveTrackerMax(tr, pb, token.abilities);
          if (restKind === "long" && (tr.restType === "short" || tr.restType === "long")) {
            return { ...tr, current: maxVal };
          }
          if (restKind === "short") {
            const mode = tr.shortRestRecovery || (tr.restType === "short" ? "full" : "none");
            if (mode === "full") return { ...tr, current: maxVal };
            if (mode === "half") {
              return { ...tr, current: Math.min(maxVal, (Number(tr.current) || 0) + Math.max(1, Math.floor(maxVal / 2))) };
            }
            if (mode === "one") {
              return { ...tr, current: Math.min(maxVal, (Number(tr.current) || 0) + 1) };
            }
          }
          return tr;
        });
        saveCompactMetadataArray(item.metadata, trackersKey, fullTrackers);

        if (restKind === "long") {
          const currentSlotsObj = {
            ...((item.metadata[slotsKey] as Record<string, any>) || token.spellSlots || {})
          };
          for (let lvl = 1; lvl <= 9; lvl++) {
            const entry = (item.metadata[`${slotsKey}_${lvl}`] as any) || currentSlotsObj[lvl];
            if (entry && entry.max > 0) {
              const restored = { ...entry, current: entry.max };
              item.metadata[`${slotsKey}_${lvl}`] = restored;
              currentSlotsObj[lvl] = restored;
            }
          }
          item.metadata[slotsKey] = currentSlotsObj;
        }

        const fullSpells = readShardedMetadataArray<CustomSpell>(item.metadata, spellsKey).map(sp => {
          const updated = { ...sp };
          if ((Number(updated.freeCastMax) || 0) > 0) {
            const shouldResetFree =
              restKind === "long" ||
              (restKind === "short" && (updated.freeCastRest || "long") === "short");
            if (shouldResetFree) {
              updated.freeCastCurrent = Number(updated.freeCastMax) || 0;
            }
          }
          if (restKind === "long") {
            updated.isConcentrating = false;
            updated.isBuffActive = false;
            delete updated.activeCastLevel;
          }
          return updated;
        });
        saveCompactMetadataArray(item.metadata, spellsKey, fullSpells);
      });
    } catch (err) {
      console.error("Rest update failed:", err);
      showToast("休息資料更新發生異常，請稍後重試");
      return;
    }

    showToast(restKind === "long" ? "長休完成，資源已恢復" : "短休完成，短休資源已恢復");

    const effectiveSpellStat =
      token.spellcastingAbility && token.spellcastingAbility !== "none"
        ? token.spellcastingAbility
        : (rawMetadata.spellcastingAbility as string) || "none";
    const isSpellcaster = effectiveSpellStat !== "none";

    if (restKind === "long" && isSpellcaster && campaignSettings.autoSpellbookRest) {
      setShowPostRestSpellbook(true);
      window.setTimeout(() => setShowPostRestSpellbook(false), 10000);
      window.setTimeout(() => {
        openSpellbookModal(token.item.id).catch((err) => {
          console.warn("Auto open spellbook failed:", err);
        });
      }, 180);
    }
  };

  const handleApplyQuickHeal = () => {
    const amt = parseInt(quickHealInput, 10) || 0;
    if (amt <= 0 || isReadOnly) return;
    playHealingSound();
    const nextHp =
      token.maxHealth > 0 ? Math.min(token.maxHealth, token.health + amt) : token.health + amt;
    updateTokenData(HEALTH_METADATA_ID, nextHp);
    setQuickHealInput("");
    showToast(`已恢復 ${amt} 點生命值`);
  };

  const handleSaveInspirationAsNote = async () => {
    if (!currentInspiration || isReadOnly) return;
    playClickSound();
    const catLabel = INSPIRATION_CATEGORY_LABELS[inspirationCategory] || "靈感";
    const snippet = currentInspiration.replace(/[，。！？、\s]/g, "").slice(0, 7);
    const id = Date.now().toString();
    const newCard: JournalCard = {
      id,
      title: `${catLabel}・${snippet}`,
      content: currentInspiration,
      color: "vellum",
      tag: "trait",
      pinned: false,
      createdAt: Date.now()
    };
    await updateTokenArrayItem("journalCards", id, newCard);
    setSubTab("notes");
    setReadingNoteId(id);
    showToast("已轉存為筆記");
  };

  const handleDragEndTracker = (event: DragEndEvent) => {
    if (isReadOnly) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = trackers.findIndex((t: Tracker) => t.id === active.id);
    const newIndex = trackers.findIndex((t: Tracker) => t.id === over.id);
    if (oldIndex !== -1 && newIndex !== -1) {
      const next = [...trackers];
      const [moved] = next.splice(oldIndex, 1);
      next.splice(newIndex, 0, moved);
      updateTokenData("trackers", next);
    }
  };

  const saveTracker = async (data: any) => {
    const id = data.id || Date.now().toString();
    const maxVal = resolveTrackerMax(data, profBonus, token.abilities);
    const finalData: Tracker = {
      ...data,
      id,
      current: data.current !== undefined ? Math.min(maxVal || 999, data.current) : maxVal
    };
    await updateTokenArrayItem("trackers", id, finalData);
    setActiveModal("none");
    setEditingItem(null);
  };

  const nextProfBonus = getProficiencyBonus(Math.min(20, currentLevel + 1));

  return (
    <div className="m-0 flex flex-col gap-3 pb-20 relative">
      {/* Top sticky survival strip + 3-subtab track */}
      <div className="flex flex-col gap-2 z-20 sticky top-0 bg-mirage-50/95 dark:bg-mirage-950/95 backdrop-blur-md py-2 border-b border-mirage-200 dark:border-mirage-800">
        {!isReadOnly && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => triggerRestAction("short")}
              className={cn(
                "flex-1 h-8 rounded-full text-xs font-black border transition-all outline-none flex items-center justify-center gap-1 shadow-sm",
                confirmRest === "short"
                  ? "bg-emerald-500 text-slate-950 border-emerald-400"
                  : "bg-white dark:bg-mirage-900 text-emerald-500 border-emerald-200 dark:border-emerald-900/60 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
              )}
            >
              <RestCampfireIcon className="size-3.5" />
              <span>{confirmRest === "short" ? "確認短休" : "短休"}</span>
            </button>

            <button
              type="button"
              onClick={() => triggerRestAction("long")}
              className={cn(
                "flex-1 h-8 rounded-full text-xs font-black border transition-all outline-none flex items-center justify-center gap-1 shadow-sm",
                confirmRest === "long"
                  ? "bg-sky-500 text-slate-950 border-sky-400"
                  : "bg-white dark:bg-mirage-900 text-sky-400 border-sky-200 dark:border-sky-900/60 hover:bg-sky-50 dark:hover:bg-sky-950/40"
              )}
            >
              <RestMoonIcon className="size-3.5" />
              <span>{confirmRest === "long" ? "確認長休" : "長休"}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playClickSound();
                updateTokenData("heroicInspiration", !heroicInspiration);
              }}
              aria-label="切換英雄激勵"
              className={cn(
                "h-8 px-2.5 rounded-full border transition-all outline-none flex items-center gap-1 shrink-0 text-[11px] font-black shadow-sm",
                heroicInspiration
                  ? "bg-amber-400/20 border-amber-400 text-amber-300 shadow-[0_0_10px_rgba(251,191,36,0.25)]"
                  : "bg-white dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-mirage-400"
              )}
            >
              <SunIcon className="size-3.5" />
              <span>激勵</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playClickSound();
                setExhaustionDrawerOpen(p => !p);
              }}
              aria-label="調整力竭等級"
              className={cn(
                "h-8 px-2.5 rounded-full border transition-all outline-none flex items-center gap-1 shrink-0 text-[11px] font-black shadow-sm",
                exhaustion > 0
                  ? "bg-rose-500/20 border-rose-400 text-rose-300"
                  : "bg-white dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-mirage-400"
              )}
            >
              <ExhaustionFlameIcon className="size-3.5" />
              <span className="font-mono">{exhaustion}</span>
            </button>
          </div>
        )}

        {exhaustionDrawerOpen && (
          <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-full bg-white dark:bg-mirage-900 border border-rose-400/35 animate-in fade-in">
            <span className="text-[11px] font-black text-rose-400 shrink-0">
              {exhaustion === 0
                ? "力竭 0"
                : exhaustion >= 6
                ? "力竭 6・死亡"
                : `d20 -${exhaustion * 2}・速 -${exhaustion * 5}呎`}
            </span>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5, 6].map(lvl => (
                <button
                  key={lvl}
                  type="button"
                  disabled={isReadOnly}
                  onClick={() => {
                    playClickSound();
                    updateTokenData("exhaustion", exhaustion === lvl ? lvl - 1 : lvl);
                  }}
                  className={cn(
                    "w-6 h-6 rounded-full text-[11px] font-black border transition-all outline-none",
                    lvl <= exhaustion
                      ? lvl >= 5
                        ? "bg-rose-600 text-white border-rose-400"
                        : "bg-rose-500/25 text-rose-300 border-rose-400"
                      : "bg-mirage-50 dark:bg-mirage-950 text-mirage-400 border-mirage-200 dark:border-mirage-800"
                  )}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-0.5 bg-white dark:bg-mirage-900 p-1 rounded-full border border-mirage-200 dark:border-mirage-800 shadow-sm">
          {[
            { id: "resources", label: "資源", count: trackers.length + syncedCount },
            { id: "notes", label: "筆記", count: journalCards.length },
            { id: "survival", label: "生存扮演", count: 0 }
          ].map(tab => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  playClickSound();
                  setSubTab(tab.id as any);
                }}
                className={cn(
                  "h-7 rounded-full text-xs font-black transition-all outline-none flex items-center justify-center gap-1.5",
                  active
                    ? "bg-[#bb99ff] text-slate-950 shadow-sm"
                    : "text-mirage-500 hover:text-mirage-900 dark:hover:text-white"
                )}
              >
                <span>{tab.label}</span>
                {tab.count > 0 && (
                  <span
                    className={cn(
                      "text-[10px] font-mono px-1.5 rounded-full",
                      active ? "bg-black/15 text-slate-950" : "bg-mirage-100 dark:bg-mirage-800 text-mirage-400"
                    )}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {restNotice && (
          <div className="text-center text-[11px] font-black text-[#bb99ff] animate-in fade-in">
            {restNotice}
          </div>
        )}

        {showPostRestSpellbook && (
          <button
            type="button"
            onClick={() => {
              setShowPostRestSpellbook(false);
              openSpellbookModal(token.item.id).catch(() => {});
            }}
            className="mx-auto px-3 py-1 rounded-full bg-[#bb99ff]/20 hover:bg-[#bb99ff]/35 border border-[#bb99ff]/45 text-[11px] font-black text-[#bb99ff] transition-colors outline-none animate-in fade-in"
          >
            開啟法術書調整今日記憶
          </button>
        )}
      </div>

      {/* SUB-TAB 1: RESOURCES HUB */}
      {subTab === "resources" && (
        <div className="flex flex-col gap-3 animate-in fade-in duration-150">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              {[
                { id: "all", label: "全部" },
                { id: "custom", label: "自訂" },
                { id: "synced", label: "連動" }
              ].map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setResourceFilter(f.id as any);
                  }}
                  className={cn(
                    "px-2.5 py-1 rounded-full text-[11px] font-black border transition-all outline-none",
                    resourceFilter === f.id
                      ? "bg-[#bb99ff]/20 text-[#bb99ff] border-[#bb99ff]/50"
                      : "bg-white dark:bg-mirage-900 text-mirage-400 border-mirage-200 dark:border-mirage-800"
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {!isReadOnly && (
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setEditingItem(null);
                  setActiveModal("tracker");
                }}
                className="h-7 px-3 rounded-full bg-[#bb99ff] text-slate-950 text-xs font-black flex items-center gap-1 shadow-sm hover:opacity-90 outline-none"
              >
                <PlusIcon className="size-3.5" />
                <span>新增</span>
              </button>
            )}
          </div>

          {(resourceFilter === "all" || resourceFilter === "custom") && trackers.length > 0 && (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEndTracker}>
              <SortableContext
                items={trackers.map(t => t.id)}
                strategy={globalViewMode === "grid" ? rectSortingStrategy : verticalListSortingStrategy}
              >
                <div className={cn(globalViewMode === "grid" ? "grid grid-cols-2 gap-2.5" : "flex flex-col gap-2.5")}>
                  {trackers.map(t => (
                    <VisualTrackerCard
                      key={t.id}
                      t={t}
                      profBonus={profBonus}
                      abilities={token.abilities}
                      isReadOnly={isReadOnly}
                      inventory={token.inventory}
                      onValueChange={handleTrackerValueChange}
                      onInspect={(id: string) => setInspectingTrackerId(id)}
                      onEdit={(item: any) => {
                        setEditingItem(item);
                        setActiveModal("tracker");
                      }}
                      onDelete={(id: string) => deleteTokenArrayItem("trackers", id)}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}

          {(resourceFilter === "all" || resourceFilter === "synced") && syncedCount > 0 && (
            <div className={cn(globalViewMode === "grid" ? "grid grid-cols-2 gap-2.5" : "flex flex-col gap-2.5")}>
              {pactMagic?.enabled && (
                <div className="relative flex flex-col justify-between gap-2 p-3 rounded-2xl border bg-gradient-to-br from-purple-500/15 via-fuchsia-500/5 to-transparent border-purple-400/35 overflow-hidden shadow-sm">
                  <div className="absolute left-0 top-0 bottom-0 w-1 bg-gradient-to-b from-fuchsia-500 to-purple-500" />
                  <div className="flex items-center justify-between pl-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-6 h-6 rounded-full bg-gradient-to-br from-fuchsia-500 to-purple-500 text-white flex items-center justify-center shrink-0">
                        <WandSparkIcon className="size-3" />
                      </span>
                      <span className="text-[13px] font-black truncate">契約 {pactMagic.level} 環</span>
                    </div>
                    <span className="text-[10px] px-2 py-0.2 rounded-full bg-emerald-500/15 text-emerald-400 font-black">短</span>
                  </div>
                  <div className="flex items-center justify-between bg-black/5 dark:bg-black/25 rounded-full h-7 px-1.5 ml-1">
                    <button
                      disabled={isReadOnly || pactMagic.current <= 0}
                      onClick={() => handleStepPactMagic(-1)}
                      className="w-5 h-5 rounded-full bg-white dark:bg-mirage-800 text-xs font-black flex items-center justify-center disabled:opacity-30 outline-none"
                    >
                      -
                    </button>
                    <span className="font-mono text-xs font-black text-purple-300">
                      {pactMagic.current}/{pactMagic.max}
                    </span>
                    <button
                      disabled={isReadOnly || pactMagic.current >= pactMagic.max}
                      onClick={() => handleStepPactMagic(1)}
                      className="w-5 h-5 rounded-full bg-white dark:bg-mirage-800 text-xs font-black flex items-center justify-center disabled:opacity-30 outline-none"
                    >
                      +
                    </button>
                  </div>
                </div>
              )}

              {syncedActionResources.map(act => {
                const maxUses = act.restMaxMode === "pb" ? profBonus : Math.max(1, Number(act.restMax) || 1);
                const curUses =
                  act.restCurrent !== undefined
                    ? Math.min(maxUses, Math.max(0, Number(act.restCurrent)))
                    : act.isRestUsed
                    ? 0
                    : maxUses;
                const isDepleted = curUses <= 0;
                const isLong = act.restType === "long";

                return (
                  <div
                    key={`card-act-${act.id}`}
                    className={cn(
                      "relative flex flex-col justify-between gap-2 p-3 rounded-2xl border overflow-hidden shadow-sm transition-all",
                      isDepleted
                        ? "bg-mirage-100/50 dark:bg-mirage-950/75 border-mirage-200/50 dark:border-mirage-800/50"
                        : isLong
                        ? "bg-gradient-to-br from-blue-500/10 via-cyan-400/5 to-transparent border-sky-400/30"
                        : "bg-gradient-to-br from-emerald-500/10 via-teal-400/5 to-transparent border-emerald-400/30"
                    )}
                  >
                    <div className={cn("absolute left-0 top-0 bottom-0 w-1", isDepleted ? "bg-mirage-500/30" : isLong ? "bg-sky-400" : "bg-emerald-400")} />
                    <div className="flex items-center justify-between gap-1 pl-1">
                      <span className={cn("text-[13px] font-black truncate", isDepleted && "opacity-45")}>
                        {act.name}
                      </span>
                      <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-black/10 dark:bg-white/10 text-mirage-400 font-bold shrink-0">
                        動作・{isLong ? "長" : "短"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between bg-black/5 dark:bg-black/25 rounded-full h-7 px-1.5 ml-1">
                      <button
                        disabled={isReadOnly || curUses <= 0}
                        onClick={() => handleStepActionCharge(act, -1)}
                        className="w-5 h-5 rounded-full bg-white dark:bg-mirage-800 text-xs font-black flex items-center justify-center disabled:opacity-30 outline-none"
                      >
                        -
                      </button>
                      <span className={cn("font-mono text-xs font-black", isDepleted ? "text-mirage-400" : isLong ? "text-sky-300" : "text-emerald-300")}>
                        {curUses}/{maxUses}
                      </span>
                      <button
                        disabled={isReadOnly || curUses >= maxUses}
                        onClick={() => handleStepActionCharge(act, 1)}
                        className="w-5 h-5 rounded-full bg-white dark:bg-mirage-800 text-xs font-black flex items-center justify-center disabled:opacity-30 outline-none"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}

              {syncedSpellFreeCasts.map(sp => {
                const maxUses = Number(sp.freeCastMax) || 0;
                const curUses = sp.freeCastCurrent !== undefined ? Number(sp.freeCastCurrent) : maxUses;
                const isDepleted = curUses <= 0;
                return (
                  <div
                    key={`card-sp-${sp.id}`}
                    className={cn(
                      "relative flex flex-col justify-between gap-2 p-3 rounded-2xl border overflow-hidden shadow-sm",
                      isDepleted
                        ? "bg-mirage-100/50 dark:bg-mirage-950/75 border-mirage-200/50 dark:border-mirage-800/50"
                        : "bg-gradient-to-br from-amber-400/15 via-yellow-300/5 to-transparent border-amber-400/35"
                    )}
                  >
                    <div className={cn("absolute left-0 top-0 bottom-0 w-1", isDepleted ? "bg-mirage-500/30" : "bg-amber-400")} />
                    <div className="flex items-center justify-between gap-1 pl-1">
                      <span className={cn("text-[13px] font-black truncate", isDepleted && "opacity-45")}>
                        {sp.name}
                      </span>
                      <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-amber-500/15 text-amber-300 font-bold shrink-0">
                        法術
                      </span>
                    </div>
                    <div className="flex items-center justify-between bg-black/5 dark:bg-black/25 rounded-full h-7 px-1.5 ml-1">
                      <button
                        disabled={isReadOnly || curUses <= 0}
                        onClick={() => handleStepSpellFreeCast(sp, -1)}
                        className="w-5 h-5 rounded-full bg-white dark:bg-mirage-800 text-xs font-black flex items-center justify-center disabled:opacity-30 outline-none"
                      >
                        -
                      </button>
                      <span className={cn("font-mono text-xs font-black", isDepleted ? "text-mirage-400" : "text-amber-300")}>
                        {curUses}/{maxUses}
                      </span>
                      <button
                        disabled={isReadOnly || curUses >= maxUses}
                        onClick={() => handleStepSpellFreeCast(sp, 1)}
                        className="w-5 h-5 rounded-full bg-white dark:bg-mirage-800 text-xs font-black flex items-center justify-center disabled:opacity-30 outline-none"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {trackers.length === 0 && syncedCount === 0 && (
            <div className="py-10 text-center text-xs font-bold text-mirage-400 bg-white/40 dark:bg-mirage-900/30 rounded-2xl border border-dashed border-mirage-200 dark:border-mirage-800">
              尚無資源，點擊右上方新增
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: PAPER NOTES GRID / LIST (CLICK TO OPEN PAPER READER) */}
      {subTab === "notes" && (
        <div className="flex flex-col gap-2.5 animate-in fade-in duration-150">
          {/* Compact category selector, time sort toggle, search toggle, and journal button */}
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <Select
                value={noteTagFilter}
                onValueChange={v => {
                  playClickSound();
                  setNoteTagFilter(v);
                }}
              >
                <SelectTrigger className="h-7 w-[92px] rounded-full bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 text-[11px] font-black px-2.5 shadow-sm outline-none">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper" sideOffset={4} className="z-[9999] rounded-2xl">
                  <SelectItem value="all" className="text-xs font-bold rounded-xl">
                    全部分類
                  </SelectItem>
                  {JOURNAL_TAGS.map(t => (
                    <SelectItem key={t.id} value={t.id} className={cn("text-xs font-bold rounded-xl", t.color)}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setNoteSortOrder(prev => (prev === "newest" ? "oldest" : "newest"));
                }}
                aria-label={noteSortOrder === "newest" ? "目前依最新排序，點擊改為最舊" : "目前依最舊排序，點擊改為最新"}
                className="h-7 px-2.5 rounded-full bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 hover:border-[#bb99ff] text-[11px] font-bold text-mirage-500 dark:text-mirage-300 flex items-center gap-1 transition-colors outline-none shrink-0"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  {noteSortOrder === "newest" ? (
                    <>
                      <line x1="12" y1="5" x2="12" y2="19" />
                      <polyline points="19 12 12 19 5 12" />
                    </>
                  ) : (
                    <>
                      <line x1="12" y1="19" x2="12" y2="5" />
                      <polyline points="5 12 12 5 19 12" />
                    </>
                  )}
                </svg>
                <span>{noteSortOrder === "newest" ? "最新" : "最舊"}</span>
              </button>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setNoteSearchOpen(p => !p);
                  if (noteSearchOpen) setNoteSearchQuery("");
                }}
                aria-label="搜尋筆記"
                className={cn(
                  "w-7 h-7 rounded-full border flex items-center justify-center transition-colors outline-none",
                  noteSearchOpen
                    ? "bg-[#bb99ff] text-slate-950 border-[#bb99ff]"
                    : "bg-white dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-mirage-400"
                )}
              >
                <SearchMagnifyIcon className="size-3.5" />
              </button>

              {!isReadOnly && (
                <button
                  type="button"
                  onClick={() => openJournalModal(token.item.id)}
                  aria-label="開啟冒險日誌"
                  className="h-7 px-2.5 rounded-full bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-400 border border-cyan-400/35 text-[11px] font-black flex items-center gap-1 outline-none"
                >
                  <JournalBookIcon className="size-3" />
                  <span>日誌</span>
                </button>
              )}
            </div>
          </div>

          {noteSearchOpen && (
            <div className="flex items-center bg-white dark:bg-mirage-900 rounded-full border border-[#bb99ff]/50 h-8 px-3 gap-1.5 animate-in fade-in">
              <SearchMagnifyIcon className="size-3.5 text-[#bb99ff] shrink-0" />
              <input
                type="text"
                autoFocus
                value={noteSearchQuery}
                onChange={e => setNoteSearchQuery(e.target.value)}
                placeholder="輸入關鍵字篩選筆記..."
                className="flex-1 min-w-0 bg-transparent text-xs font-bold outline-none"
              />
              {noteSearchQuery && (
                <button type="button" onClick={() => setNoteSearchQuery("")} className="text-mirage-400 hover:text-white outline-none">
                  <Cross2Icon className="size-3" />
                </button>
              )}
            </div>
          )}

          {/* Grid or List Paper Note Cards */}
          {filteredNotes.length === 0 ? (
            !isReadOnly ? (
              <button
                type="button"
                onClick={() => openJournalModal(token.item.id)}
                className="py-10 rounded-3xl border border-dashed border-mirage-300 dark:border-mirage-800 text-xs font-bold text-mirage-400 hover:border-[#bb99ff] hover:text-[#bb99ff] transition-colors outline-none flex items-center justify-center gap-1.5"
              >
                <PlusIcon className="size-4" />
                <span>開啟日誌建立筆記</span>
              </button>
            ) : (
              <div className="py-10 text-center text-xs font-bold text-mirage-400">尚無筆記</div>
            )
          ) : (
            <div className={cn(globalViewMode === "grid" ? "grid grid-cols-2 gap-2.5" : "flex flex-col gap-2.5")}>
              {filteredNotes.map(card => {
                const paper = getJournalPaperTheme(card.color);
                const tagInfo = JOURNAL_TAGS.find(t => t.id === card.tag);
                const previewText = stripNoteFormatting(card.content || "");
                const normalizedContent = (card.content || "").replace(/\r\n?/g, "\n");
                const allTasks = normalizedContent.match(/^\s*(?:-\s*)?\[\s*[xX]?\s*\]/gm) || [];
                const doneTasks = normalizedContent.match(/^\s*(?:-\s*)?\[\s*[xX]\s*\]/gm) || [];
                const isConfirmingDel = confirmDeleteNoteId === card.id;

                return (
                  <div
                    key={card.id}
                    onClick={() => {
                      playClickSound();
                      setReadingNoteId(card.id);
                    }}
                    style={{
                      backgroundColor: paper.bg,
                      color: paper.text,
                      borderColor: paper.border
                    }}
                    className="relative group/note flex flex-col justify-between gap-2 p-3 rounded-2xl border shadow-sm hover:shadow-md transition-all cursor-pointer select-none overflow-hidden min-h-[86px]"
                  >
                    <div
                      style={{ backgroundColor: paper.accent }}
                      className="absolute left-0 top-0 bottom-0 w-1 opacity-85"
                    />

                    <div className="flex items-start justify-between gap-1.5 pl-1">
                      <div className="flex items-center gap-1 min-w-0 flex-1">
                        {card.pinned && (
                          <span style={{ color: paper.accent }} className="inline-flex shrink-0">
                            <PinTackIcon className="size-3 fill-current" />
                          </span>
                        )}
                        <span className="font-black text-[16px] truncate">{card.title || "無標題"}</span>
                      </div>

                      {tagInfo && (
                        <span
                          style={{ backgroundColor: `${paper.accent}24`, color: paper.accent }}
                          className="text-[10px] font-black px-2 py-0.2 rounded-full shrink-0 group-hover/note:opacity-0 transition-opacity"
                        >
                          {tagInfo.label}
                        </span>
                      )}

                      {!isReadOnly && (
                        <div
                          onClick={e => e.stopPropagation()}
                          className="absolute right-2 top-2 flex gap-0.5 opacity-0 group-hover/note:opacity-100 transition-opacity bg-[#1e2235]/90 text-gray-200 px-1 py-0.5 rounded-full border border-white/15 shadow-md z-10"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              updateTokenArrayItem("journalCards", card.id, { ...card, pinned: !card.pinned });
                            }}
                            aria-label="釘選"
                            className={cn("p-1 outline-none", card.pinned ? "text-amber-400" : "hover:text-amber-400")}
                          >
                            <PinTackIcon className={cn("size-3", card.pinned && "fill-current")} />
                          </button>
                          <button
                            type="button"
                            onClick={() => openJournalModal(token.item.id, card.id)}
                            aria-label="編輯筆記"
                            className="p-1 hover:text-[#bb99ff] outline-none"
                          >
                            <Pencil1Icon className="size-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              if (isConfirmingDel) {
                                deleteTokenArrayItem("journalCards", card.id);
                                setConfirmDeleteNoteId(null);
                              } else {
                                setConfirmDeleteNoteId(card.id);
                                setTimeout(() => setConfirmDeleteNoteId(prev => (prev === card.id ? null : prev)), 3000);
                              }
                            }}
                            aria-label="刪除筆記"
                            className={cn("p-1 outline-none", isConfirmingDel ? "text-rose-400" : "hover:text-rose-400")}
                          >
                            {isConfirmingDel ? <Cross2Icon className="size-3" /> : <TrashIcon className="size-3" />}
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="pl-1 flex flex-col gap-1">
                      <p className="text-[15px] opacity-80 leading-relaxed line-clamp-2 break-words">
  {previewText || "點擊檢視內容"}
</p>
                      {allTasks.length > 0 && (
                        <div className="flex items-center gap-1 text-[10px] font-black font-mono opacity-85" style={{ color: paper.accent }}>
                          <ChecklistIcon className="size-3" />
                          <span>
                            {doneTasks.length}/{allTasks.length}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 3: SURVIVAL, XP & ROLEPLAY ASSISTANT */}
      {subTab === "survival" && (
        <div className="flex flex-col gap-3 animate-in fade-in duration-150">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex flex-col justify-between gap-2.5 bg-white dark:bg-mirage-900/60 border border-mirage-200/80 dark:border-mirage-800 p-3 rounded-2xl shadow-sm">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-black text-mirage-400">
                  <SkullIcon className="size-4" />
                  <span>死亡豁免</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    rollDice("1d20", -exhaustion * 2, "死亡豁免");
                  }}
                  aria-label="擲死亡豁免"
                  className="w-7 h-7 rounded-full bg-[#bb99ff]/20 hover:bg-[#bb99ff] text-[#bb99ff] hover:text-slate-950 flex items-center justify-center transition-colors outline-none"
                >
                  <DiceD20Icon className="size-3.5" />
                </button>
              </div>

              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-emerald-400">成功</span>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3].map(i => (
                      <button
                        key={`succ-${i}`}
                        disabled={isReadOnly}
                        onClick={() => {
                          playClickSound();
                          updateTokenData("deathSaves", {
                            ...deathSaves,
                            successes: deathSaves.successes === i ? i - 1 : i
                          });
                        }}
                        className="outline-none transition-transform hover:scale-110"
                      >
                        <div className={cn("w-3.5 h-3.5 rounded-full border-[1.5px]", i <= deathSaves.successes ? "border-emerald-500 bg-emerald-500" : "border-mirage-300 dark:border-mirage-700")} />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-rose-500">失敗</span>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3].map(i => (
                      <button
                        key={`fail-${i}`}
                        disabled={isReadOnly}
                        onClick={() => {
                          playClickSound();
                          updateTokenData("deathSaves", {
                            ...deathSaves,
                            failures: deathSaves.failures === i ? i - 1 : i
                          });
                        }}
                        className="outline-none transition-transform hover:scale-110"
                      >
                        <div className={cn("w-3.5 h-3.5 rounded-full border-[1.5px]", i <= deathSaves.failures ? "border-rose-500 bg-rose-500" : "border-mirage-300 dark:border-mirage-700")} />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-col justify-between gap-2 bg-white dark:bg-mirage-900/60 border border-mirage-200/80 dark:border-mirage-800 p-3 rounded-2xl shadow-sm">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1 text-xs font-black text-rose-400">
                  <HeartIcon className="size-3.5" />
                  <span>生命骰</span>
                </div>
                <Select disabled={isReadOnly} value={hitDiceType} onValueChange={v => { playClickSound(); updateTokenData("hitDiceType", v); }}>
                  <SelectTrigger className="w-12 h-6 text-[10px] font-bold bg-mirage-50 dark:bg-mirage-950 border-none px-1.5 rounded-full"><SelectValue /></SelectTrigger>
                  <SelectContent position="popper" sideOffset={4} className="z-[9999] min-w-[3rem] rounded-xl">
                    {["d6", "d8", "d10", "d12"].map(d => (
                      <SelectItem key={d} value={d} className="text-[10px] font-bold flex justify-center">{d}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center justify-between bg-mirage-50 dark:bg-mirage-950 rounded-full h-7 px-1.5 flex-1">
                  <button disabled={isReadOnly} onClick={() => { playClickSound(); updateTokenData("currentHitDice", Math.max(0, currentHitDice - 1)); }} className="text-mirage-500 font-bold outline-none">-</button>
                  <span className="font-mono text-[11px] font-black">{currentHitDice}/{currentLevel}</span>
                  <button disabled={isReadOnly} onClick={() => { playClickSound(); updateTokenData("currentHitDice", Math.min(currentLevel, currentHitDice + 1)); }} className="text-mirage-500 font-bold outline-none">+</button>
                </div>
                {!isReadOnly && (
                  <button
                    disabled={currentHitDice <= 0}
                    onClick={() => {
                      playHealingSound();
                      updateTokenData("currentHitDice", currentHitDice - 1);
                      rollDice(`1${hitDiceType}`, getAbilityModifier(token.abilities.con), "恢復生命");
                    }}
                    className="h-7 px-2.5 rounded-full bg-[#bb99ff]/20 hover:bg-[#bb99ff]/35 text-[#bb99ff] text-[11px] font-black disabled:opacity-35 outline-none shrink-0"
                  >
                    擲骰
                  </button>
                )}
              </div>

              {!isReadOnly && (
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={1}
                    value={quickHealInput}
                    onChange={e => setQuickHealInput(e.target.value)}
                    placeholder="回血點數"
                    className="flex-1 min-w-0 h-7 rounded-full bg-mirage-50 dark:bg-mirage-950 text-center text-[11px] font-black outline-none px-2"
                  />
                  <button
                    type="button"
                    disabled={!quickHealInput || Number(quickHealInput) <= 0}
                    onClick={handleApplyQuickHeal}
                    className="h-7 px-2.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-400 text-[11px] font-black disabled:opacity-35 outline-none shrink-0"
                  >
                    補血
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Progression Card: Milestone or XP */}
          {campaignSettings.levelingMode === "milestone" ? (
            <div className="flex items-center justify-between gap-2 bg-white dark:bg-mirage-900/60 border border-mirage-200/80 dark:border-mirage-800 p-3 rounded-2xl shadow-sm">
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-black text-[#bb99ff]">里程碑升級制</span>
                <span className="text-[11px] font-bold text-mirage-500 dark:text-mirage-400">
                  目前 Lv {currentLevel}・隊伍目標 Lv {campaignSettings.partyLevel}
                </span>
              </div>
              {currentLevel < campaignSettings.partyLevel ? (
                <span className="px-2.5 py-1 rounded-full bg-amber-400/20 text-amber-400 border border-amber-400/40 text-[11px] font-black">
                  請點擊名稱旁升級按鈕
                </span>
              ) : (
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400 text-[11px] font-black">
                  已達目前進度
                </span>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-2 bg-white dark:bg-mirage-900/60 border border-mirage-200/80 dark:border-mirage-800 p-3 rounded-2xl shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-black text-mirage-400">XP</span>
                  <HeaderNumericInput
                    isReadOnly={isReadOnly}
                    value={currentXp}
                    onSave={(val: number) => updateTokenData("xp", val)}
                    className="w-16 h-6 text-xs text-center font-black bg-mirage-50 dark:bg-mirage-950 rounded-full border-none p-0 focus:ring-1 focus:ring-primary"
                  />
                  {!isMaxLevel && (
                    <span className="text-[11px] font-mono font-bold text-mirage-400">/ {nextLevelXp}</span>
                  )}
                </div>

                {canLevelUp && !isReadOnly ? (
                  !hasRolledHp ? (
                    <Button
                      onClick={() => {
                        playClickSound();
                        rollDice(`1${hitDiceType}`, getAbilityModifier(token.abilities.con), "升級生命值");
                        setHasRolledHp(true);
                      }}
                      className="h-6 px-2.5 rounded-full font-black text-[11px] bg-emerald-500 hover:bg-emerald-400 text-emerald-950 border-none"
                    >
                      <TokensIcon className="size-3 mr-1" /> 擲升級生命
                    </Button>
                  ) : (
                    <Button
                      onClick={() => {
                        playLevelUpSound();
                        updateTokenData(LEVEL_METADATA_ID, currentLevel + 1);
                        setHasRolledHp(false);
                        showToast(`已升至 Lv ${currentLevel + 1}`);
                      }}
                      className="h-6 px-2.5 rounded-full font-black text-[11px] bg-amber-400 hover:bg-amber-300 text-amber-950 animate-pulse border-none"
                    >
                      <DoubleArrowUpIcon className="size-3 mr-1" /> 確認升級
                    </Button>
                  )
                ) : (
                  <span className="text-[10px] font-mono font-bold text-mirage-400">
                    {isMaxLevel ? "MAX" : `-${nextLevelXp - currentXp}`}
                  </span>
                )}
              </div>

              <div className="w-full h-1.5 bg-mirage-100 dark:bg-mirage-950 rounded-full overflow-hidden">
                <div
                  className={cn("h-full transition-all duration-500", canLevelUp ? "bg-amber-400" : "bg-[#bb99ff]")}
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              {canLevelUp && !isReadOnly && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[10px] font-black">
                  {nextProfBonus > profBonus && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300">
                      熟練加值 +{profBonus} → +{nextProfBonus}
                    </span>
                  )}
                  {token.spellcastingAbility !== "none" && (
                    <span className="px-2 py-0.5 rounded-full bg-[#bb99ff]/20 text-[#bb99ff]">
                      升級後可調整法術位與記憶額度
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Roleplay Assistant */}
          <div className="flex flex-col gap-2.5 bg-white dark:bg-mirage-900/60 border border-mirage-200/80 dark:border-mirage-800 p-3 rounded-3xl shadow-sm">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-1.5 text-rose-400">
                <SparkIdeaIcon className="size-3.5" />
                <span className="text-xs font-black">扮演助手</span>
              </div>
              {!isReadOnly && (
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    if (!editingAnchors) {
                      setAnchorsDraft({ ...rpAnchors });
                      setEditingAnchors(true);
                    } else {
                      updateTokenData("roleplayAnchors", anchorsDraft);
                      setEditingAnchors(false);
                    }
                  }}
                  className="h-6 px-2.5 rounded-full bg-mirage-100 dark:bg-mirage-800 hover:bg-[#bb99ff]/20 hover:text-[#bb99ff] text-[10px] font-black flex items-center gap-1 outline-none"
                >
                  {editingAnchors ? <CheckIcon className="size-3" /> : <Pencil1Icon className="size-3" />}
                  <span>{editingAnchors ? "儲存錨點" : "錨點"}</span>
                </button>
              )}
            </div>

            {editingAnchors ? (
              <div className="flex flex-col gap-1.5">
                {[
                  { key: "traits", label: "性格", ph: "如冷靜、重義氣、嘴硬心軟" },
                  { key: "quirk", label: "習慣", ph: "如緊張時轉戒指、愛喝熱茶" },
                  { key: "goal", label: "執念", ph: "如查清師父失蹤真相" }
                ].map(row => (
                  <div key={row.key} className="flex items-center bg-mirage-50 dark:bg-mirage-950 rounded-full border border-mirage-200 dark:border-mirage-800 px-3 h-8 gap-2">
                    <span className="text-[10px] font-black text-rose-400 shrink-0">{row.label}</span>
                    <input
                      type="text"
                      value={(anchorsDraft as any)[row.key] || ""}
                      onChange={e => setAnchorsDraft({ ...anchorsDraft, [row.key]: e.target.value })}
                      placeholder={row.ph}
                      className="flex-1 min-w-0 bg-transparent text-xs font-bold outline-none"
                    />
                  </div>
                ))}
              </div>
            ) : (
              (rpAnchors.traits || rpAnchors.quirk || rpAnchors.goal) && (
                <div className="flex flex-wrap gap-1.5">
                  {rpAnchors.traits && (
                    <span className="px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-300 text-[11px] font-bold">
                      性格・{rpAnchors.traits}
                    </span>
                  )}
                  {rpAnchors.quirk && (
                    <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 text-[11px] font-bold">
                      習慣・{rpAnchors.quirk}
                    </span>
                  )}
                  {rpAnchors.goal && (
                    <span className="px-2.5 py-1 rounded-full bg-sky-500/15 text-sky-300 text-[11px] font-bold">
                      執念・{rpAnchors.goal}
                    </span>
                  )}
                </div>
              )
            )}

            <div className="flex items-center gap-1.5 pt-1 border-t border-mirage-100 dark:border-mirage-800">
              <Select value={inspirationCategory} onValueChange={v => { playClickSound(); setInspirationCategory(v); }}>
                <SelectTrigger className="flex-1 h-8 text-[11px] font-bold bg-mirage-50 dark:bg-mirage-950 border-none rounded-full px-3"><SelectValue /></SelectTrigger>
                <SelectContent className="rounded-xl z-[9999] max-h-[240px] overflow-y-auto">
                  {Object.entries(INSPIRATION_CATEGORY_LABELS).map(([k, lbl]) => (
                    <SelectItem key={k} value={k} className="text-[11px] font-bold">{lbl}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  const mood = ROLEPLAY_MOODS[Math.floor(Math.random() * ROLEPLAY_MOODS.length)];
                  setCurrentMood(mood);
                }}
                className="h-8 px-3 rounded-full bg-amber-500/15 hover:bg-amber-500/25 text-amber-400 text-[11px] font-black outline-none shrink-0"
              >
                情緒
              </button>

              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  const list = INSPIRATION_TABLES[inspirationCategory] || INSPIRATION_TABLES.camp;
                  setCurrentInspiration(list[Math.floor(Math.random() * list.length)]);
                }}
                className="h-8 px-3 rounded-full bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 text-[11px] font-black outline-none shrink-0"
              >
                靈感
              </button>
            </div>

            {(currentMood || currentInspiration) && (
              <div className="p-3 rounded-2xl bg-mirage-50 dark:bg-mirage-950/70 border border-rose-400/30 flex flex-col gap-2 animate-in fade-in">
                {currentMood && (
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-black">
                      情緒基調・{currentMood}
                    </span>
                  </div>
                )}
                {currentInspiration && (
                  <p className="text-[13px] text-mirage-800 dark:text-mirage-200 leading-relaxed">
                    {currentInspiration}
                  </p>
                )}
                <div className="flex items-center justify-end gap-1.5">
                  {!isReadOnly && currentInspiration && (
                    <button
                      type="button"
                      onClick={handleSaveInspirationAsNote}
                      className="px-2.5 py-0.5 rounded-full bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-400 text-[10px] font-black flex items-center gap-1 outline-none"
                    >
                      <JournalBookIcon className="size-3" />
                      <span>存為筆記</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentInspiration("");
                      setCurrentMood("");
                    }}
                    className="w-5 h-5 rounded-full bg-mirage-200/70 dark:bg-mirage-800 text-mirage-400 hover:text-white flex items-center justify-center outline-none"
                  >
                    <Cross2Icon className="size-3" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Paper Reader Modal (Click any Note Card to open) */}
      {readingNote && (() => {
        const paper = getJournalPaperTheme(readingNote.color);
        const tagInfo = JOURNAL_TAGS.find(t => t.id === readingNote.tag);
        return (
          <div
            onClick={() => setReadingNoteId(null)}
            className="fixed inset-0 z-[160] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-in fade-in duration-150"
          >
            <div
              onClick={e => e.stopPropagation()}
              style={{
                backgroundColor: paper.bg,
                color: paper.text,
                borderColor: paper.border
              }}
              className="w-full max-w-[420px] max-h-[82vh] flex flex-col rounded-3xl border-2 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
            >
              <div
                style={{ borderColor: paper.border }}
                className="shrink-0 px-5 py-3.5 border-b flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  {readingNote.pinned && (
                    <span style={{ color: paper.accent }} className="inline-flex shrink-0">
                      <PinTackIcon className="size-3.5 fill-current" />
                    </span>
                  )}
                  <h3 className="text-[21px] font-black truncate">{readingNote.title || "無標題"}</h3>
                  {tagInfo && (
                    <span
                      style={{ backgroundColor: `${paper.accent}24`, color: paper.accent }}
                      className="text-[10px] font-black px-2 py-0.5 rounded-full shrink-0"
                    >
                      {tagInfo.label}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = readingNote.id;
                        setReadingNoteId(null);
                        openJournalModal(token.item.id, targetId);
                      }}
                      aria-label="編輯筆記"
                      style={{ backgroundColor: `${paper.accent}22`, color: paper.accent }}
                      className="w-7 h-7 rounded-full flex items-center justify-center hover:brightness-110 outline-none"
                    >
                      <Pencil1Icon className="size-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setReadingNoteId(null)}
                    aria-label="關閉"
                    className="w-7 h-7 rounded-full bg-black/15 hover:bg-black/30 flex items-center justify-center outline-none"
                  >
                    <Cross2Icon className="size-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto editor-scrollbar p-5">
                <NoteContentRenderer
                  content={readingNote.content}
                  theme={paper}
                  isReadOnly={isReadOnly}
                  onToggleChecklist={idx => handleToggleChecklistLine(readingNote, idx)}
                />
              </div>
            </div>
          </div>
        );
      })()}

      {/* Resource Detail Modal (Click any Resource Card to open) */}
      {inspectingTracker && (() => {
        const theme = getSpellVisualTheme(inspectingTracker.color || "default");
        const icon = TRACKER_ICONS[inspectingTracker.icon || "gem"] || TRACKER_ICONS.gem;
        const linkedItem = inspectingTracker.linkedItemId
          ? (token.inventory || []).find(i => i.id === inspectingTracker.linkedItemId)
          : null;
        const maxVal = resolveTrackerMax(inspectingTracker, profBonus, token.abilities);
        const curVal = linkedItem
          ? Number(linkedItem.quantity) || 0
          : Math.min(maxVal > 0 ? maxVal : 999, Math.max(0, Number(inspectingTracker.current) || 0));
        const stepSize = Math.max(1, Number(inspectingTracker.step) || 1);
        const restLabel =
          inspectingTracker.restType === "short"
            ? "短休與長休恢復"
            : inspectingTracker.restType === "long"
            ? inspectingTracker.shortRestRecovery === "one"
              ? "短休回 1・長休全滿"
              : inspectingTracker.shortRestRecovery === "half"
              ? "短休回半・長休全滿"
              : "長休恢復"
            : "手動管理";

        return (
          <div
            onClick={() => setInspectingTrackerId(null)}
            className="fixed inset-0 z-[160] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in duration-150"
          >
            <div
              onClick={e => e.stopPropagation()}
              className="w-full max-w-[360px] rounded-3xl bg-[#2d3143] text-gray-100 border border-white/15 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
            >
              <div className="p-4 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-2.5">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span className={cn("w-8 h-8 rounded-full flex items-center justify-center text-white shrink-0 shadow-sm", theme.orb)}>
                      {icon}
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-base font-black text-white truncate">
                        {linkedItem ? linkedItem.name : inspectingTracker.name}
                      </h3>
                      <span className="text-[11px] font-bold text-gray-400">{restLabel}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectingTrackerId(null)}
                    className="p-1 text-gray-400 hover:text-white outline-none"
                  >
                    <Cross2Icon className="size-4" />
                  </button>
                </div>

                {/* Centered interactive control matching the selected visual mode */}
                <div className={cn("flex flex-col items-center justify-center gap-2.5 bg-[#222639] rounded-2xl p-3.5 border", theme.lightBorder)}>
                  {inspectingTracker.trackerType === "dots" && maxVal > 0 && maxVal <= 10 ? (
                    <>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        {Array.from({ length: maxVal }).map((_, i) => {
                          const filled = i < curVal;
                          return (
                            <button
                              key={i}
                              type="button"
                              disabled={isReadOnly}
                              onClick={() => handleTrackerValueChange(inspectingTracker, i + 1 === curVal ? i : i + 1)}
                              className={cn(
                                "w-5 h-5 rounded-full border-2 transition-all outline-none",
                                !isReadOnly && "cursor-pointer hover:scale-125",
                                filled
                                  ? cn(theme.orb, "border-transparent shadow-sm")
                                  : "border-white/25 bg-transparent opacity-60"
                              )}
                            />
                          );
                        })}
                      </div>
                      <span className="font-mono text-xs font-black text-gray-300">
                        {curVal} / {maxVal}
                      </span>
                    </>
                  ) : inspectingTracker.trackerType === "bar" ? (
                    <div className="w-full flex flex-col gap-2">
                      <div className="w-full h-2.5 rounded-full bg-black/40 overflow-hidden">
                        <div
                          className={cn("h-full transition-all duration-300", theme.orb)}
                          style={{ width: `${maxVal > 0 ? Math.min(100, (curVal / maxVal) * 100) : 0}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-center gap-4">
                        <button
                          type="button"
                          disabled={isReadOnly || curVal <= 0}
                          onClick={() => handleTrackerValueChange(inspectingTracker, curVal - stepSize)}
                          className="h-7 px-3 rounded-full bg-white/10 hover:bg-white/20 text-white font-black text-xs disabled:opacity-30 outline-none"
                        >
                          -{stepSize}
                        </button>
                        <span className="font-mono text-base font-black text-white">
                          {curVal}
                          {maxVal > 0 ? <span className="text-xs text-gray-400"> / {maxVal}</span> : ""}
                        </span>
                        <button
                          type="button"
                          disabled={isReadOnly || (!linkedItem && maxVal > 0 && curVal >= maxVal)}
                          onClick={() => handleTrackerValueChange(inspectingTracker, curVal + stepSize)}
                          className="h-7 px-3 rounded-full bg-white/10 hover:bg-white/20 text-white font-black text-xs disabled:opacity-30 outline-none"
                        >
                          +{stepSize}
                        </button>
                      </div>
                    </div>
                  ) : inspectingTracker.trackerType === "dice" ? (
                    <div className="flex items-center justify-center gap-3 flex-wrap">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isReadOnly || curVal <= 0}
                          onClick={() => handleTrackerValueChange(inspectingTracker, curVal - stepSize)}
                          className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white font-black text-sm flex items-center justify-center disabled:opacity-30 outline-none"
                        >
                          -
                        </button>
                        <span className="font-mono text-lg font-black text-white px-2">
                          {curVal}
                          {maxVal > 0 ? <span className="text-xs text-gray-400"> / {maxVal}</span> : ""}
                        </span>
                        <button
                          type="button"
                          disabled={isReadOnly || (!linkedItem && maxVal > 0 && curVal >= maxVal)}
                          onClick={() => handleTrackerValueChange(inspectingTracker, curVal + stepSize)}
                          className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white font-black text-sm flex items-center justify-center disabled:opacity-30 outline-none"
                        >
                          +
                        </button>
                      </div>

                      {!isReadOnly && (
                        <button
                          type="button"
                          disabled={curVal <= 0}
                          onClick={() => {
                            handleTrackerValueChange(inspectingTracker, curVal - 1);
                            rollDice(
                              `1${inspectingTracker.dieFace || "d8"}`,
                              0,
                              linkedItem ? linkedItem.name : inspectingTracker.name
                            );
                          }}
                          className={cn("h-8 px-3.5 rounded-full text-xs font-black text-white flex items-center gap-1.5 shadow-sm disabled:opacity-30 outline-none", theme.orb)}
                        >
                          <DiceD20Icon className="size-3.5" />
                          <span>擲 {inspectingTracker.dieFace || "d8"}</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center justify-center gap-4">
                      <button
                        type="button"
                        disabled={isReadOnly || curVal <= 0}
                        onClick={() => handleTrackerValueChange(inspectingTracker, curVal - stepSize)}
                        className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white font-black text-sm flex items-center justify-center disabled:opacity-30 outline-none"
                      >
                        -
                      </button>
                      <span className="font-mono text-lg font-black text-white px-2">
                        {curVal}
                        {maxVal > 0 ? <span className="text-xs text-gray-400"> / {maxVal}</span> : ""}
                      </span>
                      <button
                        type="button"
                        disabled={isReadOnly || (!linkedItem && maxVal > 0 && curVal >= maxVal)}
                        onClick={() => handleTrackerValueChange(inspectingTracker, curVal + stepSize)}
                        className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white font-black text-sm flex items-center justify-center disabled:opacity-30 outline-none"
                      >
                        +
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Upgraded Resource Workshop Modal */}
      {activeModal === "tracker" && (
        <div
          onClick={() => setActiveModal("none")}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-mirage-950/70 backdrop-blur-sm p-4 animate-in fade-in duration-150"
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full max-w-[420px] max-h-[90vh] overflow-y-auto editor-scrollbar shadow-2xl rounded-3xl animate-in zoom-in-95"
          >
            <ResourceWorkshopForm
              initialData={editingItem}
              profBonus={profBonus}
              abilities={token.abilities}
              onSave={saveTracker}
              onCancel={() => {
                playClickSound();
                setActiveModal("none");
              }}
              inventory={token.inventory || []}
            />
          </div>
        </div>
      )}
    </div>
  );
}

// Upgraded Customizable Resource Workshop Form
function ResourceWorkshopForm({ initialData, profBonus, abilities, onSave, onCancel, inventory }: any) {
  const [form, setForm] = useState<any>(() => ({
    ...TRACKER_TEMPLATES[0],
    ...(initialData || {}),
    maxMode: initialData?.maxMode || "fixed",
    dieFace: initialData?.dieFace || "d8",
    step: initialData?.step || 1,
    shortRestRecovery: initialData?.shortRestRecovery || (initialData?.restType === "short" ? "full" : "none"),
    color: SPELL_VISUAL_THEMES.some(t => t.id === initialData?.color) ? initialData.color : "default"
  }));

  const groupedInventory =
    inventory?.reduce((acc: any, item: any) => {
      const cat = item.category || "other";
      if (!acc[cat]) acc[cat] = [];
      acc[cat].push(item);
      return acc;
    }, {}) || {};

  const computedMax = resolveTrackerMax(form, profBonus, abilities);

  return (
    <div className="bg-white dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 p-4 rounded-3xl flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-black">{initialData ? "編輯資源" : "建立資源"}</h3>
        <button type="button" onClick={onCancel} className="text-mirage-400 hover:text-white outline-none">
          <Cross2Icon className="size-4" />
        </button>
      </div>

      {!initialData && (
        <Select
          onValueChange={val => {
            const tmpl = TRACKER_TEMPLATES.find(t => t.name === val);
            if (tmpl) setForm({ ...tmpl, id: undefined });
          }}
        >
          <SelectTrigger className="w-full h-8 bg-mirage-50 dark:bg-mirage-900 rounded-full font-bold text-xs border-mirage-200 dark:border-mirage-800 px-3.5">
            <SelectValue placeholder="快速套用職業資源模板..." />
          </SelectTrigger>
          <SelectContent className="rounded-2xl z-[9999]">
            {TRACKER_TEMPLATES.map(t => (
              <SelectItem key={t.name} value={t.name} className="rounded-xl font-bold text-xs">
                {t.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      <div className="flex w-full items-center bg-mirage-50 dark:bg-mirage-900 rounded-full border border-mirage-200 dark:border-mirage-800 h-9 px-2 gap-1.5">
        {inventory && inventory.length > 0 && (
          <Select
            value={form.linkedItemId || "none"}
            onValueChange={v => {
              if (v === "none") {
                setForm({ ...form, linkedItemId: null });
                return;
              }
              const item = inventory.find((i: any) => i.id === v);
              if (item) {
                playClickSound();
                setForm({
                  ...form,
                  linkedItemId: v,
                  name: item.name,
                  trackerType: "number",
                  description: item.description || form.description
                });
              }
            }}
          >
            <SelectTrigger className="w-7 h-7 p-0 border-none bg-mirage-200/70 dark:bg-mirage-800 rounded-full flex items-center justify-center shrink-0">
              <Link2Icon className="size-3.5 text-[#bb99ff]" />
            </SelectTrigger>
            <SelectContent position="popper" sideOffset={4} className="z-[9999] max-h-[200px] overflow-y-auto rounded-2xl">
              <SelectItem value="none" className="rounded-xl text-xs font-bold text-mirage-400">
                不綁定背包
              </SelectItem>
              {INVENTORY_CATEGORIES.map(cat => {
                if (!groupedInventory[cat.id] || groupedInventory[cat.id].length === 0) return null;
                return (
                  <SelectGroup key={cat.id}>
                    <SelectLabel className="text-[10px] text-mirage-500 border-b border-mirage-100 dark:border-mirage-800 mx-2 mt-1">
                      {cat.name}
                    </SelectLabel>
                    {groupedInventory[cat.id].map((i: any) => (
                      <SelectItem key={i.id} value={i.id} className="text-xs pl-6">
                        {i.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                );
              })}
            </SelectContent>
          </Select>
        )}
        <input
          type="text"
          placeholder="資源名稱"
          value={form.name}
          onChange={e => setForm({ ...form, name: e.target.value })}
          className="flex-1 min-w-0 h-full bg-transparent px-2 text-xs font-black outline-none"
        />
      </div>

      <div className="grid grid-cols-4 gap-1 bg-mirage-100 dark:bg-mirage-900 p-1 rounded-full">
        {[
          { id: "dots", label: "寶石" },
          { id: "bar", label: "能量條" },
          { id: "number", label: "數字" },
          { id: "dice", label: "擲骰池" }
        ].map(m => (
          <button
            key={m.id}
            type="button"
            onClick={() => {
              playClickSound();
              setForm({ ...form, trackerType: m.id });
            }}
            className={cn(
              "h-7 rounded-full text-[11px] font-black transition-all outline-none",
              form.trackerType === m.id ? "bg-[#bb99ff] text-slate-950 shadow-sm" : "text-mirage-400"
            )}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Select value={form.maxMode || "fixed"} onValueChange={v => setForm({ ...form, maxMode: v })}>
          <SelectTrigger className="h-8 rounded-full bg-mirage-50 dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-xs font-bold px-3">
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper" className="z-[9999] rounded-2xl">
            <SelectItem value="fixed" className="text-xs">固定上限</SelectItem>
            <SelectItem value="pb" className="text-xs">熟練加值</SelectItem>
            {Object.entries(ABILITY_NAMES).map(([k, lbl]) => (
              <SelectItem key={k} value={k} className="text-xs">{lbl}調整值</SelectItem>
            ))}
          </SelectContent>
        </Select>

        {form.maxMode === "fixed" ? (
          <div className="flex items-center bg-mirage-50 dark:bg-mirage-900 rounded-full border border-mirage-200 dark:border-mirage-800 px-3 h-8 gap-1.5">
            <span className="text-[10px] font-black text-mirage-400 shrink-0">上限</span>
            <input
              type="number"
              min={0}
              max={999}
              value={form.max}
              onChange={e => setForm({ ...form, max: Math.max(0, Number(e.target.value)) })}
              className="flex-1 min-w-0 bg-transparent text-center text-xs font-black outline-none"
            />
          </div>
        ) : (
          <div className="flex items-center justify-center bg-mirage-50 dark:bg-mirage-900 rounded-full border border-mirage-200 dark:border-mirage-800 h-8 px-3 text-xs font-black text-emerald-400 font-mono">
            計算上限 {computedMax}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Select
          value={form.restType || "short"}
          onValueChange={v =>
            setForm({
              ...form,
              restType: v,
              shortRestRecovery: v === "short" ? "full" : form.shortRestRecovery
            })
          }
        >
          <SelectTrigger className="h-8 rounded-full bg-mirage-50 dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-xs font-bold px-3">
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper" className="z-[9999] rounded-2xl">
            <SelectItem value="short" className="text-xs">短休與長休恢復</SelectItem>
            <SelectItem value="long" className="text-xs">長休恢復</SelectItem>
            <SelectItem value="none" className="text-xs">僅手動調整</SelectItem>
          </SelectContent>
        </Select>

        {form.trackerType === "dice" ? (
          <Select value={form.dieFace || "d8"} onValueChange={v => setForm({ ...form, dieFace: v })}>
            <SelectTrigger className="h-8 rounded-full bg-mirage-50 dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-xs font-bold px-3">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" className="z-[9999] rounded-2xl">
              {["d4", "d6", "d8", "d10", "d12"].map(d => (
                <SelectItem key={d} value={d} className="text-xs">骰面 {d}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : form.restType === "long" ? (
          <Select
            value={form.shortRestRecovery || "none"}
            onValueChange={v => setForm({ ...form, shortRestRecovery: v })}
          >
            <SelectTrigger className="h-8 rounded-full bg-mirage-50 dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 text-xs font-bold px-3">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" className="z-[9999] rounded-2xl">
              <SelectItem value="none" className="text-xs">短休不回</SelectItem>
              <SelectItem value="one" className="text-xs">短休回 1 點</SelectItem>
              <SelectItem value="half" className="text-xs">短休回一半</SelectItem>
            </SelectContent>
          </Select>
        ) : (
          <div className="flex items-center bg-mirage-50 dark:bg-mirage-900 rounded-full border border-mirage-200 dark:border-mirage-800 px-3 h-8 gap-1.5">
            <span className="text-[10px] font-black text-mirage-400 shrink-0">步長</span>
            <input
              type="number"
              min={1}
              max={50}
              value={form.step ?? 1}
              onChange={e => setForm({ ...form, step: Math.max(1, Number(e.target.value)) })}
              className="flex-1 min-w-0 bg-transparent text-center text-xs font-black outline-none"
            />
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" className="w-full h-8 flex justify-between items-center bg-mirage-50 dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 rounded-full px-3">
              <div className="flex items-center gap-2">
                <span className={cn("w-4 h-4 rounded-full", getSpellVisualTheme(form.color).orb)} />
                <span className="text-[11px] font-bold">{getSpellVisualTheme(form.color).label}</span>
              </div>
              <ChevronDownIcon className="size-3.5 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="z-[9999] w-56 p-2.5 rounded-2xl bg-white dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800">
            <div className="grid grid-cols-5 gap-1.5">
              {SPELL_VISUAL_THEMES.map(t => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setForm({ ...form, color: t.id })}
                  className={cn(
                    "flex flex-col items-center gap-1 p-1 rounded-xl border outline-none",
                    form.color === t.id ? "border-[#bb99ff] bg-[#bb99ff]/15" : "border-transparent"
                  )}
                >
                  <span className={cn("w-4 h-4 rounded-full", t.orb)} />
                  <span className="text-[9px] font-bold text-mirage-400">{t.label}</span>
                </button>
              ))}
            </div>
          </PopoverContent>
        </Popover>

        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" className="w-full h-8 flex justify-between items-center bg-mirage-50 dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 rounded-full px-3">
              <div className="flex items-center gap-2">
                <span>{TRACKER_ICONS[form.icon] || TRACKER_ICONS.gem}</span>
                <span className="text-[11px] font-bold">圖示</span>
              </div>
              <ChevronDownIcon className="size-3.5 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="z-[9999] w-auto p-2.5 rounded-2xl bg-white dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800">
            <div className="grid grid-cols-4 gap-1.5">
              {Object.keys(TRACKER_ICONS).map(k => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setForm({ ...form, icon: k })}
                  className={cn(
                    "w-8 h-8 rounded-xl flex items-center justify-center border outline-none",
                    form.icon === k ? "border-[#bb99ff] text-[#bb99ff] bg-[#bb99ff]/15" : "border-transparent text-mirage-400"
                  )}
                >
                  {TRACKER_ICONS[k]}
                </button>
              ))}
            </div>
          </PopoverContent>
        </Popover>
      </div>

      <textarea
        value={form.description || ""}
        onChange={e => setForm({ ...form, description: e.target.value })}
        placeholder="輸入資源規則說明，點擊卡片時顯示..."
        className="min-h-[56px] w-full rounded-2xl border border-mirage-200 dark:border-mirage-800 bg-mirage-50 dark:bg-mirage-900 px-3 py-2 text-xs outline-none resize-none"
      />

      <div className="flex justify-end gap-2 pt-2 border-t border-mirage-100 dark:border-mirage-800">
        <Button variant="ghost" className="rounded-full font-bold text-xs h-8 px-4 text-mirage-500" onClick={onCancel}>
          取消
        </Button>
        <Button
          style={{ backgroundColor: "#bb99ff", color: "#0f172a" }}
          className="rounded-full font-black text-xs h-8 px-6 border-none"
          onClick={() => onSave(form)}
          disabled={!form.name.trim()}
        >
          儲存
        </Button>
      </div>
    </div>
  );
}