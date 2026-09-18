// 檔案路徑: src/characterSheet/tabs/SpellsTab.tsx
import { useState } from "react";
import { useTokenState, useTokenDispatch } from "../TokenContext";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PlusIcon, ChevronDownIcon, Pencil1Icon, TrashIcon, ClockIcon, StarIcon, DragHandleDots2Icon, SpeakerLoudIcon, HandIcon, BookmarkIcon, UploadIcon, DownloadIcon, Cross2Icon, ListBulletIcon, GridIcon, CheckIcon } from "@radix-ui/react-icons";
import { cn } from "@/lib/utils";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, DragEndEvent } from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, rectSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { playClickSound, handleNumberWheel, SpellForm } from "../SheetComponents";
import { rollDice } from "../diceLink";
import { CustomSpell } from "@/metadataHelpers/TokenType";
import { SPELLS_METADATA_ID, SPELLCASTING_ABILITY_METADATA_ID, SPELL_SLOTS_METADATA_ID } from "@/metadataHelpers/itemMetadataIds";
import { PLUGIN_METADATA_ID } from "@/getPluginId";
import { getAbilityModifier, formatModifier, getSpellSaveDC } from "@/dndCalculations";
import { MAX_SPELL_SLOTS, DAMAGE_TYPES } from "@/constants/dndSettings";
import { Checkbox } from "@/components/ui/checkbox";

const getStatTheme = (stat: string) => {
  const themes: Record<string, any> = {
    int: { text: "text-blue-600/80 dark:text-blue-300/80", value: "text-blue-700 dark:text-blue-200", bg: "bg-blue-500", lightBg: "bg-blue-500/5 dark:bg-blue-500/10", lightBorder: "border-blue-500/20 dark:border-blue-400/20", cardBtn: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30 hover:bg-blue-500/20" },
    wis: { text: "text-amber-600/80 dark:text-amber-300/80", value: "text-amber-700 dark:text-amber-200", bg: "bg-amber-500", lightBg: "bg-amber-500/5 dark:bg-amber-500/10", lightBorder: "border-amber-500/20 dark:border-amber-400/20", cardBtn: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/20" },
    cha: { text: "text-purple-600/80 dark:text-purple-300/80", value: "text-purple-700 dark:text-purple-200", bg: "bg-purple-500", lightBg: "bg-purple-500/5 dark:bg-purple-500/10", lightBorder: "border-purple-500/20 dark:border-purple-400/20", cardBtn: "bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/30 hover:bg-purple-500/20" },
    emerald: { text: "text-emerald-600/80 dark:text-emerald-300/80", value: "text-emerald-700 dark:text-emerald-200", bg: "bg-emerald-500", lightBg: "bg-emerald-500/5 dark:bg-emerald-500/10", lightBorder: "border-emerald-500/20 dark:border-emerald-400/20", cardBtn: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20" },
    red: { text: "text-red-600/80 dark:text-red-300/80", value: "text-red-700 dark:text-red-200", bg: "bg-red-500", lightBg: "bg-red-500/5 dark:bg-red-500/10", lightBorder: "border-red-500/20 dark:border-red-400/20", cardBtn: "bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/30 hover:bg-red-500/20" },
    rose: { text: "text-rose-600/80 dark:text-rose-300/80", value: "text-rose-700 dark:text-rose-200", bg: "bg-rose-500", lightBg: "bg-rose-500/5 dark:bg-rose-500/10", lightBorder: "border-rose-500/20 dark:border-rose-400/20", cardBtn: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30 hover:bg-rose-500/20" },
    cyan: { text: "text-cyan-600/80 dark:text-cyan-300/80", value: "text-cyan-700 dark:text-cyan-200", bg: "bg-cyan-500", lightBg: "bg-cyan-500/5 dark:bg-cyan-500/10", lightBorder: "border-cyan-500/20 dark:border-cyan-400/20", cardBtn: "bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/30 hover:bg-cyan-500/20" },
    orange: { text: "text-orange-600/80 dark:text-orange-300/80", value: "text-orange-700 dark:text-orange-200", bg: "bg-orange-500", lightBg: "bg-orange-500/5 dark:bg-orange-500/10", lightBorder: "border-orange-500/20 dark:border-orange-400/20", cardBtn: "bg-orange-500/10 text-orange-700 dark:text-orange-300 border-orange-500/30 hover:bg-orange-500/20" },
    default: { text: "text-[#bb99ff]/80 dark:text-[#bb99ff]/80", value: "text-mirage-900 dark:text-white", bg: "bg-[#bb99ff]", lightBg: "bg-[#bb99ff]/5 dark:bg-[#bb99ff]/10", lightBorder: "border-[#bb99ff]/30 dark:border-[#bb99ff]/30", cardBtn: "bg-[#bb99ff]/10 text-[#bb99ff] border-[#bb99ff]/30 hover:bg-[#bb99ff]/20" }
  };
  return themes[stat] || themes["int"];
};

const SPELL_THEMES = [
  { id: "default", bg: "bg-mirage-500" },
  { id: "int", bg: "bg-blue-500" },
  { id: "wis", bg: "bg-amber-500" },
  { id: "cha", bg: "bg-purple-500" },
  { id: "red", bg: "bg-red-500" },
  { id: "orange", bg: "bg-orange-500" },
  { id: "emerald", bg: "bg-emerald-500" },
  { id: "cyan", bg: "bg-cyan-500" },
  { id: "rose", bg: "bg-rose-500" }
];

const DURATION_LABELS: Record<string, string> = {
  "instantaneous": "瞬間",
  "1 minute": "1 分鐘",
  "10 minutes": "10 分鐘",
  "1 hour": "1 小時",
  "8 hours": "8 小時",
  "24 hours": "24 小時"
};
const CASTING_TIME_LABELS: Record<string, string> = {
  "action": "主要動作",
  "bonus_action": "附贈動作",
  "reaction": "反應",
  "1 minute": "1 分鐘",
  "10 minutes": "10 分鐘",
  "1 hour": "1 小時"
};
const getTypeBadge = (type: string) => {
  if (type === "bonus_action") return "bg-orange-100 text-orange-800 dark:bg-orange-900/50 dark:text-orange-300";
  if (type === "reaction") return "bg-purple-100 text-purple-800 dark:bg-purple-900/50 dark:text-purple-300";
  return "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300";
};

// ==========================================
// 法術書專用卡片元件
// ==========================================
const SpellbookCard = ({ spell, onEdit, onDelete, onPrepare, onUnprepare, isPrepared,  isBulkMode, isSelected, onToggleSelect, viewMode }: any) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  // List mode render
  if (isBulkMode) {
    return (
      <label className={cn("flex items-center gap-3 p-2.5 bg-white dark:bg-mirage-900/40 border border-mirage-200/60 dark:border-mirage-800/50 rounded-xl cursor-pointer hover:bg-mirage-50 dark:hover:bg-mirage-800/50 transition-colors shadow-sm", isSelected ? "border-[#bb99ff]/50 bg-[#bb99ff]/5 dark:bg-[#bb99ff]/10" : "", viewMode === "grid" ? "h-full flex-col justify-center text-center" : "mb-1.5")}>
        <Checkbox checked={isSelected} onCheckedChange={() => onToggleSelect(spell.name)} className="w-4 h-4 rounded-full shrink-0" />
        <span className={cn("font-bold text-[15px] text-mirage-900 dark:text-mirage-50", viewMode === "grid" ? "w-full line-clamp-2" : "truncate flex-1")}>{spell.name}</span>
      </label>
    );
  }

  // Normal card render
  return (
    <div className={cn("relative group border border-mirage-200/60 dark:border-mirage-800/50 rounded-2xl shadow-sm transition-all flex flex-col overflow-hidden", isPrepared ? "opacity-60 grayscale-[30%] bg-mirage-50/50 dark:bg-mirage-950/40" : "bg-white dark:bg-mirage-900/40 hover:shadow-md", viewMode === "grid" ? "h-full" : "mb-2")}>
      <div className="flex items-center gap-2 px-3 py-2.5 relative min-h-[40px]">
        <div className="flex-1 min-w-0">
          <span className="font-bold text-[17px] text-mirage-900 dark:text-mirage-50 truncate block w-full">{spell.name}</span>
        </div>
        
        <div className="flex items-center gap-1.5 shrink-0 transition-opacity group-hover:opacity-0">
          {spell.castingTime && (
            <span className={cn("text-[13px] px-2 py-0.5 rounded-full font-bold", getTypeBadge(spell.castingTime))}>
              {CASTING_TIME_LABELS[spell.castingTime] || spell.castingTime}
            </span>
          )}
        </div>

        <div className="absolute right-2 flex gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity bg-white/95 dark:bg-mirage-900/95 backdrop-blur-sm px-1.5 py-0.5 rounded-full shadow-sm z-10 border border-mirage-200 dark:border-mirage-700">
          {isPrepared ? (
            <button
              onClick={(e) => { e.stopPropagation(); playClickSound(); onUnprepare(spell.name); }}
              className="p-1 text-[#bb99ff] hover:text-red-400 outline-none transition-colors"
              title="取消記憶 (從法術清單移除)"
            >
              <BookmarkIcon className="size-3.5 fill-current" />
            </button>
          ) : (
            <button
              onClick={(e) => { e.stopPropagation(); playClickSound(); onPrepare(spell); }}
              className="p-1 text-mirage-400 hover:text-[#bb99ff] outline-none transition-colors"
              title="記住法術"
            >
              <BookmarkIcon className="size-3.5" />
            </button>
          )}
          <button
            onClick={(e) => { e.stopPropagation(); playClickSound(); onEdit(spell.id); }}
            className="p-1 text-mirage-400 hover:text-primary outline-none transition-colors"
            title="編輯法術"
          >
            <Pencil1Icon className="size-3.5" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              playClickSound();
              if (confirmDelete) {
                onDelete(spell.id);
              } else {
                setConfirmDelete(true);
                setTimeout(() => setConfirmDelete(false), 3000);
              }
            }}
            className={cn("p-1 outline-none transition-colors", confirmDelete ? "text-red-500" : "text-mirage-400 hover:text-red-500")}
            title={confirmDelete ? "再按一次確認刪除" : "刪除法術"}
          >
            {confirmDelete ? <Cross2Icon className="size-3.5" /> : <TrashIcon className="size-3.5" />}
          </button>
        </div>
      </div>

      {(spell.isRitual || spell.materials || spell.duration || spell.range || spell.hasVerbal || spell.hasSomatic) && (
        <div className="px-3 pb-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-bold text-mirage-500 dark:text-mirage-400">
          {spell.range && (
            <span className="flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400" title="距離">
              <svg className="size-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>
              {spell.range}
            </span>
          )}
          {spell.duration && (
            <span className="flex items-center gap-0.5 text-sky-600 dark:text-sky-400" title="持續時間">
              <ClockIcon className="size-3" />
              {DURATION_LABELS[spell.duration] || spell.duration}
            </span>
          )}
          {spell.hasVerbal && <span className="flex items-center gap-0.5 text-mirage-600 dark:text-mirage-300" title="言語(V)"><SpeakerLoudIcon className="size-3" /></span>}
          {spell.hasSomatic && <span className="flex items-center gap-0.5 text-mirage-600 dark:text-mirage-300" title="姿勢(S)"><HandIcon className="size-3" /></span>}
          {spell.isRitual && <span className="flex items-center gap-0.5 text-cyan-400 dark:text-violet-400"><StarIcon className="size-3" /> 儀式</span>}
          {spell.materials && <span className="text-amber-600 dark:text-amber-300 break-words max-w-full mt-0.5" title={`材料: ${spell.materials}`}><span className="opacity-50 mr-1">材料:</span>{spell.materials}</span>}
        </div>
      )}

      {spell.description && (
        <div
          onClick={() => setIsExpanded(!isExpanded)}
          className={cn(
            "px-3 pb-3 text-[14px] font-normal text-mirage-700 dark:text-mirage-300 leading-relaxed cursor-pointer hover:text-mirage-900 dark:hover:text-mirage-100 transition-colors whitespace-pre-wrap break-words",
            !isExpanded && "line-clamp-2 overflow-hidden max-h-[3.2em]"
          )}
          title={!isExpanded ? "點擊展開完整內容" : "點擊收起內容"}
        >
          {spell.description}
        </div>
      )}
    </div>
  );
};

// ==========================================
// 主法術列表卡片元件
// ==========================================
function SortableSpellCard({ spell, token, isReadOnly, profBonus, updateTokenArrayItem, deleteTokenArrayItem, viewMode, setEditingSpellId, statTheme }: any) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: spell.id });
  const [isExpanded, setIsExpanded] = useState(false);
  // Add state for double confirmation
  const [confirmDelete, setConfirmDelete] = useState(false);
  const style = { transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 10 : 1, opacity: isDragging ? 0.5 : 1 };

  return (
    <div ref={setNodeRef} style={style} className={cn("relative group bg-white dark:bg-mirage-900/40 border border-mirage-200/60 dark:border-mirage-800/50 rounded-2xl shadow-sm transition-shadow hover:shadow-md flex flex-col overflow-hidden", viewMode === "grid" ? "h-full" : "", spell.isConcentration && "pb-8", !isReadOnly && "touch-none")}>
      <div className={cn("flex items-center gap-2 px-3 py-2.5 relative group/spheader min-h-[40px]", !isReadOnly && "pl-8")}>
        {!isReadOnly && <div className="absolute left-1.5 top-2.5 cursor-grab text-mirage-400 hover:text-primary p-1 outline-none" {...attributes} {...listeners}><DragHandleDots2Icon className="size-4" /></div>}
        <div className="flex-1 min-w-0">
          <span className="font-bold text-[17px] text-mirage-900 dark:text-mirage-50 truncate block w-full">{spell.name}</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0 group-hover/spheader:opacity-0 transition-opacity">
          {spell.castingTime && (
            <span className={cn("text-[13px] px-2 py-0.5 rounded-full font-bold", getTypeBadge(spell.castingTime))}>
              {CASTING_TIME_LABELS[spell.castingTime] || spell.castingTime}
            </span>
          )}
        </div>
        {!isReadOnly && (
          <div className="absolute right-2 flex gap-1 shrink-0 opacity-0 group-hover/spheader:opacity-100 transition-opacity bg-white/95 dark:bg-mirage-900/95 backdrop-blur-sm px-1.5 py-0.5 rounded-full shadow-sm z-10 border border-mirage-200 dark:border-mirage-700">
            <button
              onClick={(e) => {
                e.stopPropagation();
                playClickSound();
                setEditingSpellId((prev: string | null) => prev === spell.id ? null : spell.id);
              }}
              className="p-1 text-mirage-400 hover:text-primary outline-none"
            >
              <Pencil1Icon className="size-3.5" />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                playClickSound();
                if (confirmDelete) {
                  deleteTokenArrayItem(SPELLS_METADATA_ID, spell.id);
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
      </div>

      {(spell.isRitual || spell.materials || spell.duration || spell.range || spell.hasVerbal || spell.hasSomatic) && (
        <div className="px-3 pb-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-bold text-mirage-500 dark:text-mirage-400">
          {spell.range && (
            <span className="flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400" title="距離">
              <svg className="size-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>
              {spell.range}
            </span>
          )}
          {spell.duration && (
            <span className="flex items-center gap-0.5 text-sky-600 dark:text-sky-400" title="持續時間">
              <ClockIcon className="size-3" />
              {DURATION_LABELS[spell.duration] || spell.duration}
            </span>
          )}
          {spell.hasVerbal && <span className="flex items-center gap-0.5 text-mirage-600 dark:text-mirage-400" title="言語 (V)"><SpeakerLoudIcon className="size-3" /></span>}
          {spell.hasSomatic && <span className="flex items-center gap-0.5 text-mirage-600 dark:text-mirage-400" title="姿勢 (S)"><HandIcon className="size-3" /></span>}
          {spell.isRitual && <span className="flex items-center gap-0.5 text-indigo-500 dark:text-indigo-400"><StarIcon className="size-3" /> 儀式</span>}
          {spell.materials && <span className="text-amber-600 dark:text-amber-500 break-words max-w-full mt-0.5" title={`材料: ${spell.materials}`}><span className="opacity-70 mr-1">材料:</span>{spell.materials}</span>}
        </div>
      )}

      {((spell.hasHit ?? spell.hasRoll) || (spell.hasDamage ?? spell.hasRoll)) && (
        <div className="flex flex-wrap gap-2 px-3 pb-2">
          {(spell.hasHit ?? spell.hasRoll) && (
            <button onClick={(e) => {
              e.stopPropagation(); playClickSound();
              let hitMod = 0;
              if (spell.rollStat && spell.rollStat !== "none") hitMod += getAbilityModifier(token.abilities[spell.rollStat as keyof typeof token.abilities] || 10);
              if (spell.isProficient) hitMod += profBonus;
              const isBothOrHit = !spell.bonusTarget || spell.bonusTarget === "both" || spell.bonusTarget === "hit";
              if (isBothOrHit) hitMod += (spell.flatBonus || 0);
              rollDice("1d20", hitMod, `${spell.name} (法術攻擊)`);
            }} className={cn("px-2.5 py-0.5 rounded-full text-[12px] font-bold border cursor-pointer shadow-sm hover:-translate-y-0.5 transition-transform flex items-center justify-center gap-1", statTheme.cardBtn)}>
                    命中 {formatModifier((spell.rollStat && spell.rollStat !== "none" ? getAbilityModifier(token.abilities[spell.rollStat as keyof typeof token.abilities] || 10) : 0) + (spell.isProficient ? profBonus : 0) + ((!spell.bonusTarget || spell.bonusTarget === "both" || spell.bonusTarget === "hit") ? (spell.flatBonus || 0) : 0))}
            </button>
          )}
          {(spell.hasDamage ?? spell.hasRoll) && (
            <button onClick={(e) => {
              e.stopPropagation(); playClickSound();
              let dmgMod = 0;
              if (spell.rollStat && spell.rollStat !== "none" && spell.addModToDamage) {
                dmgMod = getAbilityModifier(token.abilities[spell.rollStat as keyof typeof token.abilities] || 10);
              }
              const isBothOrDmg = !spell.bonusTarget || spell.bonusTarget === "both" || spell.bonusTarget === "damage";
              if (isBothOrDmg) dmgMod += (spell.flatBonus || 0);
              rollDice(spell.damageDice || "1d4", dmgMod, `${spell.name} (法術傷害)`);
            }} className={cn("px-2.5 py-0.5 rounded-full text-[12px] font-bold border cursor-pointer shadow-sm hover:-translate-y-0.5 transition-transform flex items-center justify-center gap-1", statTheme.cardBtn)}>
                    骰 {spell.damageDice || ""}{(spell.rollStat !== "none" && spell.addModToDamage) || ((!spell.bonusTarget || spell.bonusTarget === "both" || spell.bonusTarget === "damage") && spell.flatBonus) ? formatModifier((spell.rollStat !== "none" && spell.addModToDamage ? getAbilityModifier(token.abilities[spell.rollStat as keyof typeof token.abilities] || 10) : 0) + ((!spell.bonusTarget || spell.bonusTarget === "both" || spell.bonusTarget === "damage") ? (spell.flatBonus || 0) : 0)) : ""}
              {spell.damageType && spell.damageType !== "none" && <span className="ml-1 opacity-70 font-medium">({DAMAGE_TYPES[spell.damageType]})</span>}
            </button>
          )}
        </div>
      )}
      {spell.description && (
        <div
          onClick={() => setIsExpanded(!isExpanded)}
          className={cn(
            "px-3 pb-3 text-[14px] font-normal text-mirage-700 dark:text-mirage-300 leading-relaxed cursor-pointer hover:text-mirage-900 dark:hover:text-mirage-100 transition-colors whitespace-pre-wrap break-words",
            !isExpanded && "line-clamp-2 overflow-hidden max-h-[3.2em]"
          )}
          title={!isExpanded ? "點擊展開完整內容" : "點擊收起內容"}
        >
          {spell.description}
        </div>
      )}

      {spell.isConcentration && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            playClickSound();
            updateTokenArrayItem(SPELLS_METADATA_ID, spell.id, { ...spell, isConcentrating: !spell.isConcentrating });
          }}
          className={cn(
            "absolute bottom-2.5 right-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-black shrink-0 transition-all shadow-sm z-10 cursor-pointer border",
            spell.isConcentrating
              ? "bg-emerald-700 text-white border-emerald-400 hover:bg-emerald-700 shadow-emerald-500/20"
              : "bg-mirage-100 dark:bg-mirage-800 text-mirage-400 border-mirage-200 dark:border-mirage-700 hover:bg-mirage-200 dark:hover:bg-mirage-700 hover:-translate-y-0.5"
          )}
          title={spell.isConcentrating ? "停止專注" : "開始專注"}
        >
          {spell.isConcentrating ? "正專注中" : "需要專注"}
        </button>
      )}
    </div>
  );
}

// ==========================================
// 主頁籤元件
// ==========================================
export default function SpellsTab() {
  const { token, role, isReadOnly, profBonus, viewMode } = useTokenState();
  const { updateTokenData,  updateTokenArrayItem, updateTokenObjectKey, deleteTokenArrayItem } = useTokenDispatch() as any;
  
  const [spellFilter, setSpellFilter] = useState<string>("all");
  const [addingSpellLevel, setAddingSpellLevel] = useState<number | null>(null);
  const [editingSpellId, setEditingSpellId] = useState<string | null>(null);
  const [collapsedTags, setCollapsedTags] = useState<Record<string, boolean>>({});
  const [isManagingSlots, setIsManagingSlots] = useState<boolean>(false);

  // 法術書狀態與過濾器
  const [isSpellbookOpen, setIsSpellbookOpen] = useState(false);
  const [spellbookFilter, setSpellbookFilter] = useState<string>("all"); // 環數過濾
  
  // 修改點：新增法術書狀態的圖示切換
  // 狀態循環： "all" -> "prepared" -> "unprepared" -> "all"
  const [spellbookStatusFilter, setSpellbookStatusFilter] = useState<"all" | "prepared" | "unprepared">("all");
  const [spellbookViewMode, setSpellbookViewMode] = useState<"list" | "grid">("list");
  const [addingSpellbookLevel, setAddingSpellbookLevel] = useState<number | null>(null);
  const [editingSpellbookId, setEditingSpellbookId] = useState<string | null>(null);
  const [confirmClearSpellbook, setConfirmClearSpellbook] = useState(false);

  // 批次記憶狀態
  const [isBulkPrepareMode, setIsBulkPrepareMode] = useState(false);
  const [bulkSelectedSpells, setBulkSelectedSpells] = useState<Set<string>>(new Set());

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const rawMetadata = (token.item.metadata[PLUGIN_METADATA_ID] as Record<string, unknown>) || {};
  const spellbook = (rawMetadata.spellbook as CustomSpell[]) || [];

  const handleSaveSpell = (spellData: CustomSpell) => {
    const newId = spellData.id || Date.now().toString() + Math.random().toString(36).substring(2, 7);
    spellData.id = newId;

    updateTokenArrayItem("spells", newId, spellData);

    setAddingSpellLevel(null);
    setEditingSpellId(null);
  };

  const updateSpellSlots = (level: number, max: number, current: number) => {
    const hardCap = MAX_SPELL_SLOTS[level] || 0;
    if (max < 0) max = 0; if (max > hardCap) max = hardCap;
    if (current < 0) current = 0; if (current > max) current = max;
    updateTokenObjectKey(SPELL_SLOTS_METADATA_ID, level, { max, current });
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

      const otherSpells = token.spells.filter(s => s.level !== lvl);
      updateTokenData(SPELLS_METADATA_ID, [...otherSpells, ...newLvlSpells]);
    }
  };

  const handleSaveSpellbook = (spellData: CustomSpell) => {
    let updatedSpells = [...spellbook];
    const newId = spellData.id || Date.now().toString() + Math.random().toString(36).substring(2, 7);
    spellData.id = newId;

    const existingIndex = updatedSpells.findIndex(s => s.id === newId);
    if (existingIndex !== -1) {
      updatedSpells[existingIndex] = spellData;
    } else {
      updatedSpells.push(spellData);
    }
    
    updateTokenData("spellbook", updatedSpells);
    setAddingSpellbookLevel(null);
    setEditingSpellbookId(null);
  };

  const handleDeleteSpellbookItem = (id: string) => {
    const updated = spellbook.filter(s => s.id !== id);
    updateTokenData("spellbook", updated);
  };

  const handlePrepareSpell = (spell: CustomSpell) => {
    playClickSound();
    const newActiveSpell = {
      ...spell,
      id: Date.now().toString() + Math.random().toString(36).substring(2, 7),
      isConcentrating: false
    };
    const updatedSpells = [...token.spells, newActiveSpell];
    updateTokenData(SPELLS_METADATA_ID, updatedSpells);
  };

  const handleSaveBulkPrepare = () => {
    playClickSound();
    const currentSpells = [...token.spells];
    const spellbookMap = new Map(spellbook.map(s => [s.name, s]));
    const newSpells: CustomSpell[] = [];
    
    for (const spell of currentSpells) {
      if (spellbookMap.has(spell.name) && !bulkSelectedSpells.has(spell.name)) {
        continue; 
      }
      newSpells.push(spell);
    }
    
    const currentSpellNames = new Set(currentSpells.map(s => s.name));
    for (const spellName of Array.from(bulkSelectedSpells)) {
      if (!currentSpellNames.has(spellName)) {
        const sbSpell = spellbookMap.get(spellName);
        if (sbSpell) {
          newSpells.push({
            ...sbSpell,
            id: Date.now().toString() + Math.random().toString(36).substring(2, 7),
            isConcentrating: false
          });
        }
      }
    }
    
    updateTokenData(SPELLS_METADATA_ID, newSpells);
    setIsBulkPrepareMode(false);
  };

  const handleImportSpellbook = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const json = JSON.parse(event.target?.result as string);
        if (Array.isArray(json)) {
          const newSpells = json.map(s => ({
            ...s,
            id: Date.now().toString() + Math.random().toString(36).substring(2, 7)
          }));
          updateTokenData("spellbook", [...spellbook, ...newSpells]);
          alert("法術書匯入成功！");
        } else {
          alert("JSON 格式不正確，必須是法術陣列。");
        }
      } catch (err) {
        alert("解析 JSON 發生錯誤！");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleExportSpellbook = () => {
    playClickSound();
    const blob = new Blob([JSON.stringify(spellbook, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(token.item as any).text?.plainText || token.item.name || "Character"}_Spellbook.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const currentThemeId = token.spellThemeOverride && token.spellThemeOverride !== "default" ? token.spellThemeOverride : token.spellcastingAbility;
  const spellcastingMod = token.spellcastingAbility !== "none" ? getAbilityModifier(token.abilities[token.spellcastingAbility]) : 0;
  const spellAttackBonus = token.spellcastingAbility !== "none" ? spellcastingMod + profBonus : 0;
  const statTheme = getStatTheme(currentThemeId);

  return (
    <div className="m-0 flex flex-col gap-4 pb-20 relative">
      <div className="flex items-center justify-between z-20 sticky top-0 bg-mirage-50/95 dark:bg-mirage-950/95 backdrop-blur-md py-2 border-b border-mirage-200 dark:border-mirage-800">
        <Select value={spellFilter} onValueChange={setSpellFilter}>
          <SelectTrigger className="w-[140px] h-9 bg-white dark:bg-mirage-900 rounded-full font-bold text-sm shadow-sm border border-mirage-200 dark:border-mirage-800"><SelectValue placeholder="所有法術環數" /></SelectTrigger>
          <SelectContent position="popper" sideOffset={4} className="z-[9999] max-h-[250px] rounded-2xl">
            <SelectItem value="all" className="rounded-xl">所有法術環數</SelectItem>
            <SelectItem value="0" className="rounded-xl">戲法</SelectItem>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(l => <SelectItem key={l} value={l.toString()} className="rounded-xl">{l} 環法術</SelectItem>)}
          </SelectContent>
        </Select>

        {!isReadOnly && (
          <div className="flex items-center gap-2">
            <Select value={token.spellThemeOverride || "default"} onValueChange={v => { playClickSound(); updateTokenData("spellThemeOverride", v); }}>
              <SelectTrigger className="w-9 h-9 rounded-full bg-white/50 dark:bg-mirage-900/50 border border-mirage-300 dark:border-mirage-700 shadow-sm px-0 flex justify-center items-center outline-none focus:ring-0" title="切換法術主題色">
                <div className={cn("w-3 h-3 rounded-full", SPELL_THEMES.find(t => t.id === (token.spellThemeOverride || "default"))?.bg || "bg-mirage-500")} />
              </SelectTrigger>
              <SelectContent className="min-w-[64px] rounded-2xl z-[9999]">
                {SPELL_THEMES.map(t => <SelectItem key={t.id} value={t.id} className="flex justify-center" title={t.bg}><div className={cn("w-3 h-3 rounded-full", t.bg)} /></SelectItem>)}
              </SelectContent>
            </Select>
            <Button variant="outline" className="h-9 rounded-full text-xs font-bold border-dashed border-mirage-300 dark:border-mirage-700 bg-white/50 dark:bg-mirage-900/50 hover:bg-mirage-100" onClick={() => { playClickSound(); setIsSpellbookOpen(true); }}>
              <BookmarkIcon className="mr-1 size-3.5" /> 法術書
            </Button>
            <Button variant="outline" className="h-9 rounded-full text-xs font-bold border-dashed border-mirage-300 dark:border-mirage-700 bg-white/50 dark:bg-mirage-900/50 hover:bg-mirage-100" onClick={() => { playClickSound(); setAddingSpellLevel(prev => prev === -1 ? null : -1); }}>
              <PlusIcon className="mr-0 size-3.5" /> 
            </Button>
          </div>
        )}
      </div>

      <div className={cn("flex gap-4 p-4 rounded-[1.5rem] border shadow-sm transition-colors", statTheme.lightBg, statTheme.lightBorder)}>
        <div className="flex flex-col justify-center">
          <div className={cn("text-[11px] font-bold mb-1.5 ml-2 transition-colors", statTheme.text)}>施法屬性</div>
          <Select disabled={isReadOnly} value={token.spellcastingAbility} onValueChange={v => { playClickSound(); updateTokenData(SPELLCASTING_ABILITY_METADATA_ID, v); }}>
            <SelectTrigger className={cn("w-[100px] h-8 bg-black/5 dark:bg-black/20 font-bold text-xs rounded-xl px-3 border-none shadow-inner outline-none", statTheme.value)}><SelectValue /></SelectTrigger>
            <SelectContent position="popper" sideOffset={4} className="z-[9999] max-h-[160px] rounded-xl">
              <SelectItem value="none" className="rounded-lg">無</SelectItem>
              <SelectItem value="int" className="rounded-lg">智力</SelectItem>
              <SelectItem value="wis" className="rounded-lg">感知</SelectItem>
              <SelectItem value="cha" className="rounded-lg">魅力</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {token.spellcastingAbility !== "none" && (
          <div className="flex gap-6 ml-auto mr-4 items-center">
            <div className="flex flex-col items-center">
              <div className={cn("text-[11px] font-bold mb-1 transition-colors", statTheme.text)}>豁免 DC</div>
              <div className={cn("text-2xl font-black transition-colors", statTheme.value)}>{getSpellSaveDC(token.spellcastingAbility, token.abilities, token.level)}</div>
            </div>
            <div className="flex flex-col items-center">
              <div className={cn("text-[11px] font-bold mb-1 transition-colors", statTheme.text)}>法術攻擊</div>
              <button onClick={() => { playClickSound(); rollDice("1d20", spellAttackBonus, "法術攻擊"); }} className={cn("text-2xl font-black hover:scale-125 transition-all outline-none cursor-pointer", statTheme.value)} title="骰法術攻擊">{formatModifier(spellAttackBonus)}</button>
            </div>
          </div>
        )}
      </div>

      {spellFilter === "all" && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 p-3.5 rounded-2xl cursor-pointer hover:bg-mirage-100 dark:hover:bg-mirage-800 transition-colors select-none shadow-sm group" onClick={() => setCollapsedTags(p => ({ ...p, ['spell_slots']: !p['spell_slots'] }))}>
            <div className="flex items-center gap-3">
              <div className={cn("w-1.5 h-6 rounded-full transition-colors", statTheme.bg)}></div>
              <h3 className="text-[15px] font-bold text-mirage-900 dark:text-mirage-50">法術位追蹤</h3>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={(e) => { e.stopPropagation(); playClickSound(); setIsManagingSlots(!isManagingSlots); }} className={cn("px-2 py-1 rounded-full text-[13px] font-bold border transition-colors outline-none", isManagingSlots ? "bg-[#bb99ff] text-mirage-900 border-[#bb99ff]" : "bg-transparent text-mirage-400 border-mirage-200 dark:border-mirage-700 hover:text-mirage-600 dark:hover:text-mirage-200")}>管理</button>
              <ChevronDownIcon className={cn("size-5 text-mirage-400 transition-transform group-hover:text-mirage-600", collapsedTags['spell_slots'] && "-rotate-90")} />
            </div>
          </div>

          {!collapsedTags['spell_slots'] && (
            <div className="grid grid-cols-2 gap-x-4 gap-y-3">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].filter(l => isManagingSlots || (token.spellSlots[l]?.max || 0) > 0).map(lvl => {
                const slot = token.spellSlots[lvl] || { max: 0, current: 0 };
                return (
                  <div key={lvl} className="flex items-center justify-between bg-white dark:bg-mirage-900 p-2.5 rounded-2xl border border-mirage-200 dark:border-mirage-800 shadow-sm">
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[13px] font-bold text-mirage-400 w-6 ml-1">{lvl} 環</span>
                      <Input readOnly={isReadOnly} type="number" onWheel={handleNumberWheel} className="w-10 h-6 text-center text-xs p-0 bg-mirage-50 dark:bg-mirage-950 font-bold rounded-full border-none shadow-inner" value={slot.max} onChange={e => updateSpellSlots(lvl, Number(e.target.value), slot.current)} />
                    </div>
                    <div className="flex items-center gap-1.5 pl-4 pr-1 flex-nowrap justify-end overflow-x-auto py-1 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
                      {Array.from({ length: Math.min(slot.max, MAX_SPELL_SLOTS[lvl]) }).map((_, i) => (
                        <button key={i} disabled={isReadOnly} onClick={() => { playClickSound(); updateSpellSlots(lvl, slot.max, i + 1 === slot.current ? i : i + 1); }} className={cn("outline-none shrink-0 p-0.5 transition-transform", !isReadOnly && "cursor-pointer hover:scale-110")}>
                          <div className={cn("w-3.5 h-3.5 rounded-full border-[1.5px] transition-all", i < slot.current ? `${statTheme.bg} border-transparent` : "border-mirage-200 dark:border-mirage-700 bg-transparent")} />
                        </button>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      <div className="flex flex-col gap-4 mt-2">
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(lvl => {
          if (spellFilter !== "all" && spellFilter !== lvl.toString()) return null;
          const lvlSpells = token.spells.filter(s => s.level === lvl);
          if (lvlSpells.length === 0 && addingSpellLevel !== lvl) return null;

          return (
            <div key={lvl} className="flex flex-col gap-3 group">
              <div className="flex items-center justify-between bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 p-3.5 rounded-2xl cursor-pointer hover:bg-mirage-100 dark:hover:bg-mirage-800 transition-colors select-none shadow-sm" onClick={() => { playClickSound(); setCollapsedTags(p => ({ ...p, [`spell_${lvl}`]: !p[`spell_${lvl}`] })); }}>
                <div className="flex items-center gap-3">
                  <div className={cn("w-1.5 h-6 rounded-full transition-colors", statTheme.bg)}></div>
                  <h4 className="text-[15px] font-bold text-mirage-900 dark:text-mirage-50">{lvl === 0 ? "戲法" : `${lvl} 環`}</h4>
                </div>
                <div className="flex items-center gap-2">
                  {!isReadOnly && (
                    <div className="flex opacity-0 group-hover:opacity-100 transition-opacity">
                      <button onClick={(e) => { e.stopPropagation(); playClickSound(); setAddingSpellLevel(prev => prev === lvl ? null : lvl); }} className="p-1.5 text-mirage-400 hover:text-primary bg-mirage-50 dark:bg-mirage-950 rounded-full mr-1"><PlusIcon className="size-4" /></button>
                    </div>
                  )}
                  <ChevronDownIcon className={cn("size-5 text-mirage-400 transition-transform", collapsedTags[`spell_${lvl}`] && "-rotate-90")} />
                </div>
              </div>

              {!collapsedTags[`spell_${lvl}`] && (
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={(e) => handleDragEnd(e, lvl, lvlSpells)}>
                  <SortableContext items={lvlSpells.map((s: CustomSpell) => s.id)} strategy={viewMode === "grid" ? rectSortingStrategy : verticalListSortingStrategy}>
                    <div className={cn(viewMode === "grid" ? "grid grid-cols-2 gap-3" : "flex flex-col gap-3")}>
                      {lvlSpells.map(spell => (
                        <SortableSpellCard key={spell.id} spell={spell} token={token} role={role} isReadOnly={isReadOnly} profBonus={profBonus} updateTokenData={updateTokenData} updateTokenArrayItem={updateTokenArrayItem} deleteTokenArrayItem={deleteTokenArrayItem} viewMode={viewMode} setEditingSpellId={setEditingSpellId} statTheme={statTheme} />
                      ))}
                    </div>
                  </SortableContext>
                </DndContext>
              )}
            </div>
          )
        })}
      </div>

      {/* 法術書 Modal */}
      {isSpellbookOpen && (
        <div className="fixed inset-0 z-[50] flex items-center justify-center bg-mirage-950/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-[480px] h-[85vh] flex flex-col shadow-2xl rounded-[1.5rem] bg-mirage-50 dark:bg-mirage-950 relative animate-in zoom-in-95 border border-mirage-200 dark:border-mirage-800 overflow-hidden">
            <div className="flex-none bg-mirage-50/95 dark:bg-mirage-950/95 backdrop-blur-md px-4 py-3 border-b border-mirage-200 dark:border-mirage-800 flex items-center justify-between z-10">
              <h2 className="text-lg font-black text-mirage-900 dark:text-mirage-50">法術書</h2>
              <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full" onClick={() => { playClickSound(); setIsSpellbookOpen(false); }}>
                <Cross2Icon className="size-4 text-mirage-500" />
              </Button>
            </div>

            <div className="flex-none flex items-center justify-between px-4 py-3 border-b border-mirage-100 dark:border-mirage-800/50 bg-white/50 dark:bg-mirage-900/20">
              <div className="flex items-center gap-2">
                <Select value={spellbookFilter} onValueChange={setSpellbookFilter}>
                  <SelectTrigger className="w-[100px] h-8 bg-white dark:bg-mirage-950 rounded-full font-bold text-[12px] shadow-sm border border-mirage-200 dark:border-mirage-800 outline-none"><SelectValue placeholder="環數" /></SelectTrigger>
                  <SelectContent position="popper" sideOffset={4} className="z-[9999] max-h-[250px] rounded-2xl">
                    <SelectItem value="all" className="rounded-xl text-[12px] font-bold">所有環數</SelectItem>
                    <SelectItem value="0" className="rounded-xl text-[12px] font-bold">戲法</SelectItem>
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(l => <SelectItem key={l} value={l.toString()} className="rounded-xl text-[12px] font-bold">{l} 環</SelectItem>)}
                  </SelectContent>
                </Select>

                {/* 修改點：改用圖示按鈕切換法術書狀態 */}
                <button
                  onClick={() => {
                    playClickSound();
                    setSpellbookStatusFilter(prev => {
                      if (prev === "all") return "prepared";
                      if (prev === "prepared") return "unprepared";
                      return "all";
                    });
                  }}
                  className="flex items-center justify-center gap-1.5 px-3 h-8 bg-white dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 shadow-sm rounded-full cursor-pointer transition-colors outline-none shrink-0"
                  title="過濾記憶狀態"
                >
                  {spellbookStatusFilter === "all" && <><BookmarkIcon className="size-3.5 text-mirage-400" /><span className="text-[12px] font-bold text-mirage-600 dark:text-mirage-300">所有狀態</span></>}
                  {spellbookStatusFilter === "prepared" && <><BookmarkIcon className="size-3.5 text-[#bb99ff] fill-[#bb99ff]" /><span className="text-[12px] font-bold text-[#bb99ff]">已記憶</span></>}
                  {spellbookStatusFilter === "unprepared" && <><BookmarkIcon className="size-3.5 text-mirage-300 dark:text-mirage-600" /><span className="text-[12px] font-bold text-mirage-400">未記憶</span></>}
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <div className="flex items-center bg-mirage-200/50 dark:bg-mirage-800/50 rounded-full p-1 gap-1 mr-1 shrink-0">
                  <button tabIndex={-1} onClick={() => { playClickSound(); setSpellbookViewMode("list"); }} className={cn("p-1 rounded-full transition-colors outline-none", spellbookViewMode === "list" ? "bg-white dark:bg-mirage-700 shadow-sm text-mirage-900 dark:text-white" : "text-mirage-500 hover:text-mirage-800 dark:text-mirage-400 dark:hover:text-white")} title="清單檢視">
                    <ListBulletIcon className="size-3.5" />
                  </button>
                  <button tabIndex={-1} onClick={() => { playClickSound(); setSpellbookViewMode("grid"); }} className={cn("p-1 rounded-full transition-colors outline-none", spellbookViewMode === "grid" ? "bg-white dark:bg-mirage-700 shadow-sm text-mirage-900 dark:text-white" : "text-mirage-500 hover:text-mirage-800 dark:text-mirage-400 dark:hover:text-white")} title="網格檢視">
                    <GridIcon className="size-3.5" />
                  </button>
                </div>

                {isBulkPrepareMode ? (
                  <Button className="h-8 rounded-full px-4 text-xs font-bold border-none transition-opacity hover:opacity-80" style={{ backgroundColor: "#bb99ff", color: "#0f172a" }} onClick={handleSaveBulkPrepare}>
                    <CheckIcon className="mr-1 size-3.5" /> 儲存
                  </Button>
                ) : (
                  <>
                    <button onClick={() => { playClickSound(); setIsBulkPrepareMode(true); setBulkSelectedSpells(new Set(token.spells.map((s:any) => s.name))); }} className="flex items-center justify-center gap-1.5 px-3 h-8 bg-[#bb99ff]/20 hover:bg-[#bb99ff]/40 text-[#bb99ff] font-bold text-[12px] rounded-full cursor-pointer transition-colors shadow-sm outline-none">
                      <BookmarkIcon className="size-3.5" />
                    </button>
                    {/* 將新增法術按鈕加回這裡 */}
                    <button onClick={() => { playClickSound(); setAddingSpellbookLevel(0); }} className="flex items-center justify-center gap-1.5 px-3 h-8 bg-emerald-500/20 hover:bg-emerald-500/40 text-emerald-600 dark:text-emerald-400 font-bold text-[12px] rounded-full cursor-pointer transition-colors shadow-sm outline-none shrink-0">
                      <PlusIcon className="size-3.5" /> 新增
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 [&::-webkit-scrollbar]:hidden">
              {spellbook.length === 0 ? (
                <div className="text-center text-mirage-400 font-bold text-sm mt-10">法術書目前是空的，請新增或匯入法術。</div>
              ) : (
                <div className="flex flex-col gap-5">
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(lvl => {
                    if (spellbookFilter !== "all" && spellbookFilter !== lvl.toString()) return null;
                    
                    const preparedSpellNames = new Set(token.spells.map((s: any) => s.name));
                    let lvlSpells = spellbook.filter(s => s.level === lvl);

                    if (spellbookStatusFilter === "prepared") {
                      lvlSpells = lvlSpells.filter(s => preparedSpellNames.has(s.name));
                    } else if (spellbookStatusFilter === "unprepared") {
                      lvlSpells = lvlSpells.filter(s => !preparedSpellNames.has(s.name));
                    }

                    if (lvlSpells.length === 0) return null;

                    const totalLvlCount = spellbook.filter(s => s.level === lvl).length;
                    const lvlPreparedCount = spellbook.filter(s => s.level === lvl && preparedSpellNames.has(s.name)).length;

                    return (
                      <div key={`sb-lvl-${lvl}`} className="flex flex-col gap-2">
                        <div className="flex items-center gap-3 mb-1 pl-1">
                          <div className={cn("w-1.5 h-4 rounded-full transition-colors", statTheme.bg)}></div>
                          <h4 className="text-[15px] font-black text-mirage-900 dark:text-mirage-50">{lvl === 0 ? "戲法" : `${lvl} 環`}</h4>
                          <span className="text-[11px] font-bold text-mirage-500 bg-mirage-200/50 dark:bg-mirage-800/50 px-2 py-0.5 rounded-full">
                            共 {totalLvlCount} 首 / 已記憶 {lvlPreparedCount} 首
                          </span>
                        </div>
                        <div className={cn(spellbookViewMode === "grid" ? "grid grid-cols-2 gap-3" : "flex flex-col gap-2")}>
                          {lvlSpells.map(spell => {
                            const isPrepared = preparedSpellNames.has(spell.name);
                            const isSelected = bulkSelectedSpells.has(spell.name);
                            
                            return (
                              <SpellbookCard 
                                key={spell.id} 
                                spell={spell} 
                                isPrepared={isPrepared}
                                isBulkMode={isBulkPrepareMode}
                                isSelected={isSelected}
                                viewMode={spellbookViewMode}
                                onToggleSelect={(spellName: string) => {
                                  playClickSound();
                                  setBulkSelectedSpells(prev => {
                                    const next = new Set(prev);
                                    if (next.has(spellName)) next.delete(spellName);
                                    else next.add(spellName);
                                    return next;
                                  });
                                }}
                                onEdit={setEditingSpellbookId} 
                                onDelete={handleDeleteSpellbookItem} 
                                onPrepare={handlePrepareSpell} 
                                onUnprepare={(spellName: string) => {
                                  const newSpells = token.spells.filter((s: any) => s.name !== spellName);
                                  updateTokenData(SPELLS_METADATA_ID, newSpells);
                                }}
                                statTheme={statTheme} 
                              />
                            );
                          })}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* 修改點：在底部新增法術書專屬的匯出入與清空按鈕區塊，避免上方過於擁擠 */}
            {isBulkPrepareMode ? (
              <div className="flex-none bg-mirage-50/95 dark:bg-mirage-950/95 backdrop-blur-md px-4 py-3 border-t border-mirage-200 dark:border-mirage-800 flex items-center justify-between">
                <span className="text-sm font-bold text-mirage-500">批次記憶模式</span>
                <Button variant="ghost" className="h-8 rounded-full px-3 text-xs font-bold text-mirage-500 hover:text-mirage-900" onClick={() => { playClickSound(); setIsBulkPrepareMode(false); }}>取消編輯</Button>
              </div>
            ) : (
              <div className="flex-none bg-mirage-50/95 dark:bg-mirage-950/95 backdrop-blur-md px-4 py-3 border-t border-mirage-200 dark:border-mirage-800 flex items-center justify-between">
                <button
                  onClick={() => {
                    playClickSound();
                    if (confirmClearSpellbook) {
                      updateTokenData("spellbook", []);
                      setConfirmClearSpellbook(false);
                    } else {
                      setConfirmClearSpellbook(true);
                      setTimeout(() => setConfirmClearSpellbook(false), 3000);
                    }
                  }}
                  className={cn("flex items-center justify-center px-3 h-8 rounded-full cursor-pointer transition-colors shadow-sm outline-none border", confirmClearSpellbook ? "bg-red-100 border-red-300 text-red-600 dark:bg-red-900 dark:border-red-700 dark:text-red-300" : "bg-mirage-100/50 border-mirage-200 dark:bg-mirage-900/50 dark:border-mirage-800 hover:bg-mirage-200 dark:hover:bg-mirage-800 text-mirage-600 dark:text-mirage-300")}
                  title={confirmClearSpellbook ? "再按一次清空整本法術書！" : "清空法術書"}
                >
                  {confirmClearSpellbook ? <><Cross2Icon className="size-4 mr-1" /><span className="text-[11px] font-bold">確認清空</span></> : <><TrashIcon className="size-4 mr-1" /><span className="text-[11px] font-bold">清空</span></>}
                </button>

                <div className="flex items-center gap-2">
                  <label className="flex items-center justify-center gap-1.5 px-3 h-8 bg-mirage-100/50 border border-mirage-200 dark:border-mirage-800 dark:bg-mirage-900/50 hover:bg-mirage-200 dark:hover:bg-mirage-800 text-mirage-600 dark:text-mirage-300 rounded-full cursor-pointer transition-colors shadow-sm outline-none" title="匯入 JSON">
                    <UploadIcon className="size-3.5" />
                    <span className="text-[11px] font-bold">匯入</span>
                    <input type="file" accept=".json" className="hidden" onChange={handleImportSpellbook} />
                  </label>
                  <button onClick={handleExportSpellbook} className="flex items-center justify-center gap-1.5 px-3 h-8 bg-mirage-100/50 border border-mirage-200 dark:border-mirage-800 dark:bg-mirage-900/50 hover:bg-mirage-200 dark:hover:bg-mirage-800 text-mirage-600 dark:text-mirage-300 rounded-full cursor-pointer transition-colors shadow-sm outline-none" title="匯出 JSON">
                    <DownloadIcon className="size-3.5" />
                    <span className="text-[11px] font-bold">匯出</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 獨立彈出視窗表單 (編輯或新增) */}
      {(!isReadOnly && (addingSpellLevel !== null || editingSpellId !== null || addingSpellbookLevel !== null || editingSpellbookId !== null)) && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-mirage-950/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-[420px] max-h-[90vh] overflow-y-auto no-scrollbar shadow-2xl rounded-[1.5rem] animate-in zoom-in-95">
            {addingSpellLevel !== null && (
              <SpellForm defaultLevel={addingSpellLevel === -1 ? 0 : addingSpellLevel} onSave={handleSaveSpell} onCancel={() => setAddingSpellLevel(null)} role={role} inventory={token.inventory || []} />
            )}
            {editingSpellId !== null && (
              <SpellForm initialData={token.spells.find((s: any) => s.id === editingSpellId)} defaultLevel={token.spells.find((s: any) => s.id === editingSpellId)?.level || 0} onSave={handleSaveSpell} onCancel={() => setEditingSpellId(null)} role={role} inventory={token.inventory || []} />
            )}
            {addingSpellbookLevel !== null && (
              <SpellForm defaultLevel={addingSpellbookLevel === -1 ? 0 : addingSpellbookLevel} onSave={handleSaveSpellbook} onCancel={() => setAddingSpellbookLevel(null)} role={role} inventory={token.inventory || []} />
            )}
            {editingSpellbookId !== null && (
              <SpellForm initialData={spellbook.find((s: any) => s.id === editingSpellbookId)} defaultLevel={spellbook.find((s: any) => s.id === editingSpellbookId)?.level || 0} onSave={handleSaveSpellbook} onCancel={() => setEditingSpellbookId(null)} role={role} inventory={token.inventory || []} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}