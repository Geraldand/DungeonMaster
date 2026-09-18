import React, { useEffect, useState } from "react";
import OBR from "@owlbear-rodeo/sdk";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectGroup, SelectLabel, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TrashIcon, Pencil1Icon, DragHandleDots2Icon, Link2Icon, Cross2Icon } from "@radix-ui/react-icons";
import { cn } from "@/lib/utils";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { rollDice } from "./diceLink";
import { getAbilityModifier, formatModifier } from "@/dndCalculations";
import { ALL_ACTION_TYPES, DAMAGE_TYPES } from "@/constants/dndSettings";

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
  await OBR.player.setMetadata({
    "eu.armindo.embers/selected-spell": embersId,
    "eu.armindo.embers/spell-parameters": variants
  });
  await OBR.tool.activateTool("eu.armindo.embers/effect-tool");
};

export function useEmbersSpells() {
  const [spells, setSpells] = useState<any[]>([]);
  useEffect(() => {
    let isMounted = true;
    const load = async () => {
      const meta = await OBR.scene.getMetadata();
      if (isMounted) setSpells((meta["com.battle-system.smoke/spell-index"] as any[]) || []);
    };
    load();
    const unsub = OBR.scene.onMetadataChange((meta) => {
      if (isMounted) setSpells((meta["com.battle-system.smoke/spell-index"] as any[]) || []);
    });
    return () => { isMounted = false; unsub(); };
  }, []);
  return spells;
}

export function EmbersSelector({ form, setForm }: { form: any, setForm: (f: any) => void }) {
  const embersSpells = useEmbersSpells();
  const selectedSpell = embersSpells.find((s: any) => s.id === form.embersId);

  const handleSpellChange = (newSpellId: string) => {
    if (newSpellId === "none") {
      setForm({ ...form, embersId: undefined, embersVariants: {} });
      return;
    }
    const spell = embersSpells.find((s: any) => s.id === newSpellId);
    const defaults: Record<string, any> = {};
    if (spell?.parameters) {
      spell.parameters.forEach((p: any) => {
        if (p.defaultValue !== undefined) defaults[p.id] = p.defaultValue;
      });
    }
    setForm({ ...form, embersId: newSpellId, embersVariants: defaults });
  };

  const translateParamName = (name: string) => {
    const dict: Record<string, string> = {
      "Color": "顏色",
      "Radius (in cells)": "半徑範圍 (格)",
      "Transparency": "透明度",
      "Weapon variant": "武器樣式",
      "Type": "類型",
      "Size": "大小",
      "Speed": "速度",
      "Direction": "方向",
      "Distance": "距離",
      "Length": "長度",
      "Width": "寬度"
    };
    return dict[name] || name;
  };

  return (
    <div className="flex flex-col bg-mirage-50/30 dark:bg-mirage-900/20 border border-mirage-200/50 dark:border-mirage-800/40 rounded-xl overflow-hidden mb-2 shadow-sm animate-in fade-in zoom-in-95">
      <div className="flex h-9 items-center bg-transparent transition-colors focus-within:bg-mirage-100/50 dark:focus-within:bg-mirage-800/30">
        <div className="flex items-center px-3 shrink-0">
          <span className="text-[10px] font-bold text-mirage-500">特效</span>
        </div>
        <div className="flex-1 min-w-0 border-l border-mirage-200/50 dark:border-mirage-800/40 h-full">
          <Select value={form.embersId || "none"} onValueChange={handleSpellChange}>
            <SelectTrigger className="w-full h-full border-none bg-transparent shadow-none focus:ring-0 text-xs font-bold outline-none pl-3 truncate"><SelectValue placeholder="無特效" /></SelectTrigger>
            <SelectContent position="popper" sideOffset={4} className="max-h-[200px] overflow-y-auto rounded-xl z-[9999]">
              <SelectItem value="none" className="rounded-lg text-xs">無特效</SelectItem>
              {embersSpells.map((s: any) => <SelectItem key={s.id} value={s.id} className="rounded-lg text-xs">{s.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      {selectedSpell?.parameters && selectedSpell.parameters.length > 0 && (
        <div className="flex flex-col divide-y divide-mirage-200/40 dark:divide-mirage-800/40 bg-black/5 dark:bg-black/10 border-t border-mirage-200/50 dark:border-mirage-800/40">
          {selectedSpell.parameters.map((p: any) => {
            const currentValue = form.embersVariants?.[p.id] ?? p.defaultValue;
            return (
              <div key={p.id} className="flex h-8 items-center px-3 transition-colors focus-within:bg-mirage-100/50 dark:focus-within:bg-mirage-800/30">
                <span className="text-[10px] font-bold text-mirage-500 shrink-0 w-[90px] truncate pr-2" title={p.name}>
                  {translateParamName(p.name)}
                </span>

                <div className="flex-1 min-w-0 h-full flex items-center justify-end">
                  {p.type === "options" && (
                    <Select value={currentValue || ""} onValueChange={v => setForm({ ...form, embersVariants: { ...form.embersVariants, [p.id]: v } })}>
                      <SelectTrigger className="w-full h-full border-none bg-transparent shadow-none focus:ring-0 text-[10px] font-bold outline-none px-0 text-right justify-end [&>span]:truncate"><SelectValue /></SelectTrigger>
                      <SelectContent position="popper" sideOffset={4} className="max-h-[160px] overflow-y-auto rounded-xl z-[9999]">
                        {p.content?.map((opt: any) => <SelectItem key={opt.value} value={opt.value} className="rounded-lg text-[10px]">{opt.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  )}

                  {p.type === "number" && (
                    <input type="number" value={currentValue || 0} onChange={e => setForm({ ...form, embersVariants: { ...form.embersVariants, [p.id]: Number(e.target.value) } })} className="w-full h-full bg-transparent px-0 text-right text-[11px] font-bold outline-none text-mirage-900 dark:text-mirage-50 [-moz-appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" />
                  )}

                  {p.type === "boolean" && (
                    <div className="flex items-center justify-end h-full w-full">
                      <Checkbox checked={!!currentValue} onCheckedChange={chk => setForm({ ...form, embersVariants: { ...form.embersVariants, [p.id]: !!chk } })} className="w-3.5 h-3.5 rounded-full border-mirage-300 dark:border-mirage-700 data-[state=checked]:bg-[#bb99ff] data-[state=checked]:border-[#bb99ff] data-[state=checked]:text-[#0f172a]" />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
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

const getTypeBadge = (type: string) => {
  if (type === "bonus_action") return "bg-orange-100 text-orange-800 dark:bg-orange-900/50 dark:text-orange-300";
  if (type === "reaction") return "bg-purple-100 text-purple-800 dark:bg-purple-900/50 dark:text-purple-300";
  if (["feature", "record", "free_action", "note"].includes(type)) return "bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300";
  return "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300";
};

export const SortableActionItem = React.memo(function SortableActionItem({ act, onEdit, onDelete, onUpdate,  profBonus, tokenAbilities, isReadOnly, viewMode }: any) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: act.id });
  const [isExpanded, setIsExpanded] = useState(false);
  // Add state for double confirmation
  const [confirmDelete, setConfirmDelete] = useState(false);
  const style = { transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 10 : 1, opacity: isDragging ? 0.5 : 1 };
  const isGrid = viewMode === "grid";

  const showHit = act.hasHit ?? act.isWeapon;
  const showDamage = act.hasDamage ?? act.isWeapon;

  let toHitLabel = ""; let damageLabel = "";
  if (showHit || showDamage) {
    let mod = 0;
    if (act.weaponStat && act.weaponStat !== "none" && act.weaponStat !== "finesse") {
      mod = getAbilityModifier(tokenAbilities[act.weaponStat] || 10);
    } else if (act.weaponStat === "finesse") {
      mod = Math.max(getAbilityModifier(tokenAbilities.str), getAbilityModifier(tokenAbilities.dex));
    }
    
    const isBothOrHit = !act.bonusTarget || act.bonusTarget === "both" || act.bonusTarget === "hit";
    const isBothOrDmg = !act.bonusTarget || act.bonusTarget === "both" || act.bonusTarget === "damage";

    toHitLabel = formatModifier((act.weaponStat === "none" ? 0 : mod) + (act.isProficient ? profBonus : 0) + (isBothOrHit ? (act.flatBonus || 0) : 0));
    
    const addModToDmg = act.addModToDamage !== false;
    const dmgFlat = (act.weaponStat === "none" || !addModToDmg ? 0 : mod) + (isBothOrDmg ? (act.flatBonus || 0) : 0);
    damageLabel = `${act.damageDice || ""}${dmgFlat !== 0 ? formatModifier(dmgFlat) : ""}`;
  }

  return (
    <div ref={setNodeRef} style={style} className={cn("relative bg-white dark:bg-mirage-900/40 border border-mirage-200/60 dark:border-mirage-800/50 rounded-2xl shadow-sm transition-shadow hover:shadow-md flex flex-col overflow-hidden", !isReadOnly && "touch-none", isGrid ? "h-full" : "")}>
      <div className={cn("flex items-center gap-2 px-3 py-2.5 relative group/header min-h-[40px]", !isReadOnly && !isGrid && "pl-8", !isReadOnly && isGrid && "pl-8")}>
        {!isReadOnly && <div className="absolute left-1.5 top-2.5 cursor-grab text-mirage-400 hover:text-primary p-1 outline-none" {...attributes} {...listeners}><DragHandleDots2Icon className="size-4" /></div>}

        {/* 1. 恢復單純的名稱顯示 */}
        <div className="flex-1 min-w-0">
          <span className="font-bold text-[18px] text-mirage-900 dark:text-mirage-50 truncate block w-full">{act.name}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 group-hover/header:opacity-0 transition-opacity">
          {act.type !== "note" && (
            <span className={cn("text-[12px] px-2 py-0.5 rounded-full font-bold", getTypeBadge(act.type))}>
              {ALL_ACTION_TYPES[act.type] || act.type}
            </span>
          )}
        </div>

        {!isReadOnly && (
          <div className="absolute right-2 flex gap-1 shrink-0 opacity-0 group-hover/header:opacity-100 transition-opacity bg-white/95 dark:bg-mirage-900/95 backdrop-blur-sm px-1.5 py-0.5 rounded-full shadow-sm z-10 border border-mirage-200 dark:border-mirage-700">
            {/* 2. 將星星按鈕移到這裡，放在編輯按鈕左側，並調整大小為 size-3.5 */}
            <button onClick={(e) => { e.stopPropagation(); playClickSound(); onEdit(act); }} className="p-1 text-mirage-400 hover:text-primary outline-none"><Pencil1Icon className="size-3.5" /></button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                playClickSound();
                if (confirmDelete) {
                  onDelete(act.id);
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

      <div className={cn("px-3 pb-3 flex flex-col flex-grow", act.hasRestTracker && "pb-10")}>
        {(showHit || showDamage) && (
          <div className="flex flex-wrap gap-2 mb-1.5">
            {showHit && (
              <button
                onClick={(e) => { e.stopPropagation(); playClickSound(); rollDice("1d20", parseInt(toHitLabel) || 0, `${act.name} (命中)`); }}
                className="bg-sky-50 dark:bg-sky-900/30 text-sky-700 dark:text-sky-300 px-2.5 py-0.5 rounded-full text-[12px] font-bold border border-sky-200 dark:border-sky-800 cursor-pointer hover:bg-sky-100 shadow-sm hover:-translate-y-0.5 transition-transform"
              >
                命中{toHitLabel}
              </button>
            )}
            {showDamage && (
              <button
                onClick={(e) => {
                  e.stopPropagation(); playClickSound();
                  let dmgMod = 0;
                  if (act.weaponStat && act.weaponStat !== "none" && act.addModToDamage !== false) {
                    if (act.weaponStat === "finesse") dmgMod = Math.max(getAbilityModifier(tokenAbilities.str), getAbilityModifier(tokenAbilities.dex));
                    else dmgMod = getAbilityModifier(tokenAbilities[act.weaponStat] || 10);
                  }
                  const isBothOrDmg = !act.bonusTarget || act.bonusTarget === "both" || act.bonusTarget === "damage";
                  if (isBothOrDmg) dmgMod += (act.flatBonus || 0);
                  rollDice(act.damageDice || "1d4", dmgMod, `${act.name} (傷害)`);
                }}
                className="bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300 px-2.5 py-0.5 rounded-full text-[12px] font-bold border border-red-200 dark:border-red-800 cursor-pointer hover:bg-red-100 shadow-sm hover:-translate-y-0.5 transition-transform flex items-center"
              >
                骰{damageLabel}
                {act.damageType && act.damageType !== "none" && <span className="ml-1 opacity-70 font-medium">({DAMAGE_TYPES[act.damageType] || act.damageType})</span>}
              </button>
            )}
          </div>
        )}

        {act.description && (
          <div
            onClick={() => setIsExpanded(!isExpanded)}
            className={cn(
              "text-[15px] font-normal text-mirage-700 dark:text-mirage-300 leading-relaxed cursor-pointer hover:text-mirage-900 dark:hover:text-mirage-100 transition-colors",
              !isExpanded ? "line-clamp-2 overflow-hidden max-h-[3.2em]" : "whitespace-pre-wrap"
            )}
            title={!isExpanded ? "點擊展開完整說明" : "點擊收合"}
          >
            {act.description}
          </div>
        )}
      </div>

      {act.hasRestTracker && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            playClickSound();
            onUpdate({ ...act, isRestUsed: !act.isRestUsed });
          }}
          className={cn(
            "absolute bottom-2.5 right-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-black shrink-0 transition-all shadow-sm z-10 cursor-pointer border hover:-translate-y-0.5",
            act.isRestUsed
              ? "bg-mirage-100 dark:bg-mirage-800 text-mirage-400 border-mirage-200 dark:border-mirage-700"
              : (act.restType === "long" ? "bg-blue-600 text-white border-blue-500 hover:bg-blue-700" : "bg-emerald-600 text-white border-emerald-500 hover:bg-emerald-700")
          )}
          title={act.isRestUsed ? "已消耗 (點擊恢復)" : "點擊消耗"}
        >
          {act.restType === "long" ? "長休" : "短休"}
        </button>
      )}
    </div>
  );
}, (prevProps, nextProps) => {
  return (
    prevProps.act === nextProps.act &&
    prevProps.viewMode === nextProps.viewMode &&
    prevProps.isReadOnly === nextProps.isReadOnly &&
    prevProps.profBonus === nextProps.profBonus &&
    prevProps.tokenAbilities === nextProps.tokenAbilities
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
};

export const JOURNAL_TAGS = [
  { id: "trait", label: "特質", color: "text-amber-700 dark:text-amber-400", bg: "bg-amber-500/15" },
  { id: "npc", label: "人物", color: "text-blue-700 dark:text-blue-400", bg: "bg-blue-500/15" },
  { id: "location", label: "地點", color: "text-emerald-700 dark:text-emerald-400", bg: "bg-emerald-500/15" },
  { id: "quest", label: "任務", color: "text-purple-700 dark:text-purple-400", bg: "bg-purple-500/15" },
  { id: "loot", label: "戰利品", color: "text-orange-700 dark:text-orange-400", bg: "bg-orange-500/15" },
  { id: "other", label: "其他", color: "text-slate-700 dark:text-slate-400", bg: "bg-slate-500/15" }
];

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

export function ActionForm({ initialData, defaultTag, allowedTypes, isNote, onSave, onCancel, role, inventory }: any) {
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