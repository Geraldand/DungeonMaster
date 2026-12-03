import { useEffect, useState, useMemo } from "react";
import OBR from "@owlbear-rodeo/sdk";
import Token, { CustomAction, ActionType } from "@/metadataHelpers/TokenType";
import { parseItems, DEFAULT_ACTIONS } from "@/metadataHelpers/itemMetadataHelpers";
import { getName } from "@/metadataHelpers/nameHelpers";
import { getAbilityModifier, getProficiencyBonus, formatModifier } from "@/dndCalculations";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getPluginId } from "@/getPluginId";
import { Cross1Icon, DragHandleDots2Icon } from "@radix-ui/react-icons";
import { ACTION_ORDER_METADATA_ID } from "@/metadataHelpers/itemMetadataIds";

import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, DragEndEvent } from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, rectSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

const ACTION_TYPE_LABELS: Record<string, string> = { action: "主要動作", bonus_action: "附贈動作", reaction: "反應動作", free_action: "不耗動作", feature: "特性" };

function playClickSound() {
  try {
    const audio = new Audio('/click.mp3');
    audio.volume = 0.4;
    audio.play().catch(() => {});
  } catch(e) {}
}

const customScrollbar = "[&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:bg-mirage-700 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-track]:bg-transparent";

// 👑 升級版卡片：支援六個點拖曳、字體放大、直接顯示命中傷害
function SortableHotbarItem({ item, selectedId, onClick, profBonus, tokenAbilities }: any) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });
  const style = { transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 10 : 1, opacity: isDragging ? 0.5 : 1 };
  
  let toHitLabel = ""; let damageLabel = "";
  if (item.isWeapon) {
    let mod = 0;
    if (item.weaponStat === "str") mod = getAbilityModifier(tokenAbilities.str);
    else if (item.weaponStat === "dex") mod = getAbilityModifier(tokenAbilities.dex);
    else if (item.weaponStat === "finesse") mod = Math.max(getAbilityModifier(tokenAbilities.str), getAbilityModifier(tokenAbilities.dex));
    toHitLabel = formatModifier((item.weaponStat === "none" ? 0 : mod) + (item.isProficient ? profBonus : 0));
    damageLabel = `${item.damageDice || ""}${item.weaponStat === "none" ? "" : formatModifier(mod)}`;
  }

  return (
    <div ref={setNodeRef} style={style} 
      className={cn("relative flex items-center p-1.5 rounded-lg border transition-all h-20 group overflow-hidden",
        selectedId === item.id ? "ring-2 ring-primary ring-offset-2 ring-offset-mirage-950 bg-mirage-800 border-primary" : "border-mirage-700 bg-mirage-900 hover:bg-mirage-800 hover:border-mirage-500",
      )}
    >
      {/* 六個點的拖曳把手 */}
      <div className={cn("absolute left-1 top-1/2 -translate-y-1/2 p-1.5 touch-none text-mirage-500 hover:text-mirage-300", isDragging ? "cursor-grabbing text-primary" : "cursor-grab")} 
        {...attributes} {...listeners}>
        <DragHandleDots2Icon className="size-5" />
      </div>

      {/* 點擊區域 (避開拖曳把手) */}
      <button onClick={() => { playClickSound(); onClick(item); }} className="w-full h-full pl-7 flex flex-col items-start justify-center outline-none">
        <span className="font-bold text-sm truncate w-full text-left text-mirage-50 leading-tight mb-1">{item.name}</span>
        
        {/* 如果是武器，直接顯示命中與傷害；否則顯示標籤 */}
        {item.isWeapon ? (
          <div className="flex gap-1.5">
            <span className="bg-emerald-950/80 border border-emerald-800 text-emerald-400 px-1.5 py-0.5 rounded text-[11px] font-bold">命中 {toHitLabel}</span>
            <span className="bg-red-950/80 border border-red-800 text-red-400 px-1.5 py-0.5 rounded text-[11px] font-bold">傷害 {damageLabel}</span>
          </div>
        ) : (
          <span className={cn("text-[11px] px-2 py-0.5 rounded font-bold shadow-sm", 
            item.type === "action" ? "bg-green-900/60 text-green-300" :
            item.type === "bonus_action" ? "bg-orange-900/60 text-orange-300" :
            item.type === "spell" ? "bg-indigo-900/60 text-indigo-300" : "bg-mirage-700/60 text-mirage-300")}>
            {item.type === "spell" ? `${item.level === 0 ? '戲法' : `${item.level}環法術`}` : item.tag}
          </span>
        )}
      </button>
    </div>
  );
}

export default function BG3HotbarApp({ tokenId }: { tokenId: string }) {
  const [token, setToken] = useState<Token | null>(null);
  const [name, setName] = useState("");
  const [activeTab, setActiveTab] = useState<ActionType | "spell">("action");
  const [selectedItem, setSelectedItem] = useState<any>(null);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  useEffect(() => {
    const load = async () => {
      const items = await OBR.scene.items.getItems([tokenId]);
      if (items.length > 0) { setToken(parseItems(items)[0]); setName(getName(items[0], true)); }
    };
    load();
    return OBR.scene.items.onChange((items) => {
      const updated = items.find((i) => i.id === tokenId);
      if (updated) { setToken(parseItems([updated])[0]); setName(getName(updated, true)); }
    });
  }, [tokenId]);

  const updateTokenData = async (key: string, value: any) => {
    setToken((prev) => (prev ? { ...prev, [key]: value } : prev));
    await OBR.scene.items.updateItems([tokenId], (items) => {
      for (const item of items) {
        const metadata = (item.metadata[getPluginId("metadata")] as any) || {};
        metadata[key] = value;
        item.metadata[getPluginId("metadata")] = metadata;
      }
    });
  };

  const updateSpellSlots = async (level: number, max: number, current: number) => {
    if (!token) return;
    if (max < 0) max = 0;
    if (current < 0) current = 0;
    if (current > max) current = max;
    const nextEntry = { max, current };
    const nextSlots = { ...token.spellSlots, [level]: nextEntry };
    setToken((prev) => (prev ? { ...prev, spellSlots: nextSlots } : prev));
    const slotsKey = getPluginId("spellSlots");
    await OBR.scene.items.updateItems([tokenId], (items) => {
      for (const item of items) {
        item.metadata[`${slotsKey}_${level}`] = nextEntry;
        const base = (item.metadata[slotsKey] as Record<string, any>) || {};
        item.metadata[slotsKey] = { ...base, [level]: nextEntry };
      }
    });
  };

  const displayActions = useMemo(() => {
    if (!token) return [];
    const raw = [...token.actions, ...DEFAULT_ACTIONS.filter(da => !token.deletedDefaults.includes(da.id))];
    return raw.sort((a, b) => {
      const iA = token.actionOrder.indexOf(a.id), iB = token.actionOrder.indexOf(b.id);
      if (iA === -1 && iB === -1) return 0;
      if (iA === -1) return 1; if (iB === -1) return -1; return iA - iB;
    });
  }, [token]);

  const availableTabs = useMemo(() => {
    if (!token) return [];
    const types = new Set<string>();
    displayActions.forEach(a => types.add(a.type));
    if (token.spells.length > 0) types.add("spell");
    const weight: Record<string, number> = { "action": 1, "bonus_action": 2, "spell": 3, "reaction": 4, "free_action": 5, "feature": 6 };
    return Array.from(types).sort((a, b) => (weight[a] || 99) - (weight[b] || 99));
  }, [displayActions, token]);

  useEffect(() => {
    if (availableTabs.length > 0 && !availableTabs.includes(activeTab)) {
      setActiveTab(availableTabs[0] as any);
    }
  }, [availableTabs, activeTab]);

  const groupedItems = useMemo(() => {
    if (!token) return {};
    const items = activeTab === "spell" 
      ? token.spells.map(s => ({ ...s, type: "spell", tag: `${s.level === 0 ? "戲法" : `${s.level}環法術`}` }))
      : displayActions.filter(a => a.type === activeTab);

    const groups: Record<string, any[]> = {};
    items.forEach(item => {
      const tag = item.tag || "未分類";
      if (!groups[tag]) groups[tag] = [];
      groups[tag].push(item);
    });
    return groups;
  }, [activeTab, displayActions, token]);

  const sortedGroupKeys = useMemo(() => {
    return Object.keys(groupedItems).sort((a, b) => {
      if (a === "戲法") return -1; if (b === "戲法") return 1;
      if (a === "武器") return -1; if (b === "武器") return 1;
      if (a === "基礎") return 1; if (b === "基礎") return -1;
      return a.localeCompare(b);
    });
  }, [groupedItems]);

  if (!token) return <div className="p-4 text-white">載入中...</div>;

  const profBonus = getProficiencyBonus(token.level);
  const getWeaponStats = (act: CustomAction) => {
    if (!act.isWeapon) return null;
    let mod = 0;
    if (act.weaponStat === "str") mod = getAbilityModifier(token.abilities.str);
    else if (act.weaponStat === "dex") mod = getAbilityModifier(token.abilities.dex);
    else if (act.weaponStat === "finesse") mod = Math.max(getAbilityModifier(token.abilities.str), getAbilityModifier(token.abilities.dex));
    return { 
      toHit: formatModifier((act.weaponStat === "none" ? 0 : mod) + (act.isProficient ? profBonus : 0)), 
      damage: `${act.damageDice || ""}${act.weaponStat === "none" ? "" : formatModifier(mod)}` 
    };
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const flatItems = Object.values(groupedItems).flat();
    const oldIndex = flatItems.findIndex((a: any) => a.id === active.id);
    const newIndex = flatItems.findIndex((a: any) => a.id === over.id);
    if (oldIndex !== -1 && newIndex !== -1) {
      const newOrder = [...flatItems];
      const [movedItem] = newOrder.splice(oldIndex, 1);
      newOrder.splice(newIndex, 0, movedItem);
      
      const finalOrder: string[] = [];
      newOrder.forEach((item: any) => finalOrder.push(item.id));
      const notInView = displayActions.filter(a => !newOrder.find((no: any) => no.id === a.id));
      notInView.forEach(a => finalOrder.push(a.id));
      
      updateTokenData(ACTION_ORDER_METADATA_ID, finalOrder);
    }
  };

  const imageUrl = (token.item as any).image?.url;

  return (
    <div className="flex h-full w-full bg-mirage-950 text-mirage-50 font-sans overflow-hidden border border-mirage-700 shadow-2xl relative">
      
      {/* 👑 主面板的關閉按鈕：當右側 Overlay 打開時，這個叉叉會自動隱藏！ */}
      {!selectedItem && (
        <Button size="icon" variant="ghost" className="absolute top-2 right-2 text-mirage-400 hover:text-white hover:bg-red-500/20 z-50 rounded-full h-8 w-8"
          onClick={() => { playClickSound(); OBR.popover.close(getPluginId("hotbar-view")); }}>
          <Cross1Icon className="size-5" />
        </Button>
      )}

      {/* 左側：加大版的頭像與數值 */}
      <div className="w-[160px] flex flex-col items-center justify-center p-3 border-r border-mirage-800 bg-mirage-900/80 shrink-0">
        {imageUrl ? (
          <img src={imageUrl} className="w-28 h-28 rounded-full object-cover border-2 border-primary/60 shadow-[0_0_20px_rgba(0,0,0,0.5)] mb-3" />
        ) : (
          <div className="w-28 h-28 rounded-full bg-mirage-800 mb-3" />
        )}
        <h2 className="font-bold text-base text-center w-full truncate px-1">{name}</h2>
        <div className="flex flex-col gap-2 mt-3 w-full px-2">
          <div className="flex justify-between items-center bg-red-950/80 border border-red-900 px-3 py-1.5 rounded text-sm font-bold text-red-400">
            <span>HP</span> <span>{token.health}/{token.maxHealth}</span>
          </div>
          <div className="flex justify-between items-center bg-blue-950/80 border border-blue-900 px-3 py-1.5 rounded text-sm font-bold text-blue-400">
            <span>AC</span> <span>{token.armorClass}</span>
          </div>
        </div>
      </div>

      {/* 中間：頂層動作分類與列表 */}
      <div className="flex flex-col flex-grow relative overflow-hidden">
        <div className="flex p-3 pr-12 gap-2 bg-mirage-900 border-b border-mirage-800 overflow-x-auto no-scrollbar shrink-0">
          {availableTabs.map(tab => (
            <button key={tab} onClick={() => { setActiveTab(tab as any); setSelectedItem(null); playClickSound(); }}
              className={cn("px-5 py-2 rounded-full text-sm font-bold transition-all whitespace-nowrap",
                activeTab === tab ? "bg-primary text-white shadow-md scale-105" : "bg-mirage-800/50 text-mirage-400 hover:text-mirage-100 hover:bg-mirage-700/50")}>
              {tab === "spell" ? "法術" : ACTION_TYPE_LABELS[tab]}
            </button>
          ))}
        </div>

        <ScrollArea className={cn("flex-grow p-4 bg-mirage-950/50", customScrollbar)}>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
             <SortableContext items={Object.values(groupedItems).flat().map((i:any) => i.id)} strategy={rectSortingStrategy}>
                <div className="flex flex-col gap-5 pb-6">
                  {sortedGroupKeys.map(tag => (
                    <div key={tag}>
                      <h3 className="text-sm font-bold text-mirage-500 mb-2 uppercase tracking-wider flex items-center gap-2">
                        <div className="w-1.5 h-1.5 rounded-full bg-mirage-600"></div>{tag}
                      </h3>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                        {groupedItems[tag].map((item: any) => (
                          <SortableHotbarItem key={item.id} item={item} 
                             selectedId={selectedItem?.id} profBonus={profBonus} tokenAbilities={token.abilities}
                             onClick={(it: any) => setSelectedItem(selectedItem?.id === it.id ? null : it)} 
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                  {sortedGroupKeys.length === 0 && <div className="text-base text-mirage-500 text-center mt-6">此分類尚無動作。</div>}
                </div>
             </SortableContext>
          </DndContext>
        </ScrollArea>
      </div>

      {/* 右側：側邊詳細資訊面板 (Overlay) */}
      {selectedItem && (
        <div className="absolute right-0 top-0 bottom-0 w-[300px] bg-mirage-900/95 backdrop-blur-md border-l border-mirage-700 p-5 shadow-[-15px_0_30px_rgba(0,0,0,0.5)] z-40 flex flex-col animate-in slide-in-from-right-4">
          <div className="flex items-center justify-between mb-4 border-b border-mirage-700 pb-3 shrink-0">
            <h3 className="font-bold text-lg text-primary-400 truncate pr-2">{selectedItem.name}</h3>
            <button onClick={() => { playClickSound(); setSelectedItem(null); }} className="text-mirage-300 hover:text-white hover:bg-mirage-700 text-xs bg-mirage-800 px-3 py-1.5 rounded-full font-bold shrink-0 transition-colors">
              收起面板 ❯
            </button>
          </div>
          
          <ScrollArea className={cn("flex-grow pr-3", customScrollbar)}>
            {selectedItem.isWeapon && (
              <div className="flex flex-col gap-2 mb-4">
                <div className="bg-emerald-950 border border-emerald-800 px-3 py-1.5 rounded-lg text-sm font-bold text-emerald-400 flex justify-between">
                  <span>命中加值</span><span className="text-emerald-300">{getWeaponStats(selectedItem)?.toHit}</span>
                </div>
                <div className="bg-red-950 border border-red-800 px-3 py-1.5 rounded-lg text-sm font-bold text-red-400 flex justify-between">
                  <span>傷害擲骰</span><span className="text-red-300">{getWeaponStats(selectedItem)?.damage}</span>
                </div>
              </div>
            )}
            <div className="text-[14px] text-mirage-300 whitespace-pre-wrap leading-relaxed mb-6">{selectedItem.description}</div>

            {/* 👑 升環施法介面 (專屬靛藍/紫色魔法風格 + 圓點泡泡) */}
            {selectedItem.type === "spell" && (
              <div className="mt-4 p-4 bg-mirage-950/80 rounded-xl border border-indigo-900/50 shadow-inner">
                <h4 className="text-sm font-bold text-indigo-400 mb-3 border-b border-indigo-900/50 pb-1.5">點擊消耗法術位</h4>
                <div className="flex flex-col gap-3">
                  {selectedItem.level === 0 ? (
                    <Button className="bg-indigo-600 hover:bg-indigo-500 text-white text-sm h-10 w-full font-bold shadow-md border border-indigo-400" onClick={playClickSound}>
                      施放戲法 (無消耗)
                    </Button>
                  ) : (
                    [1, 2, 3, 4, 5, 6, 7, 8, 9].map((lvl) => {
                      if (lvl < selectedItem.level) return null;
                      const slots = token.spellSlots[lvl] || { max: 0, current: 0 };
                      if (slots.max === 0) return null;
                      
                      const canCast = slots.current > 0;
                      return (
                        <div key={lvl} className="flex flex-col gap-2 bg-mirage-900 p-2.5 rounded-lg border border-indigo-900/30">
                          <Button variant={canCast ? "default" : "outline"} disabled={!canCast}
                            onClick={() => { updateSpellSlots(lvl, slots.max, slots.current - 1); playClickSound(); }}
                            className={cn("h-9 text-xs font-bold w-full justify-between px-3", 
                              canCast ? "bg-indigo-600 hover:bg-indigo-500 text-white shadow-md border border-indigo-400" : "text-mirage-500 border-mirage-800 bg-mirage-900/50")}
                          >
                            <span>{lvl === selectedItem.level ? `標準施放 (${lvl}環)` : `升環施放 (${lvl}環)`}</span>
                          </Button>
                          <div className="flex items-center justify-center gap-1.5 mt-0.5">
                            {Array.from({ length: Math.min(slots.max, 4) }).map((_, i) => (
                              <button key={i} onClick={() => { updateSpellSlots(lvl, slots.max, i + 1 === slots.current ? i : i + 1); playClickSound(); }} className="outline-none shrink-0 cursor-pointer p-1">
                                <div className={cn("w-3.5 h-3.5 rounded-full border-2 transition-all", 
                                  i < slots.current ? "border-indigo-400 bg-indigo-500 shadow-[0_0_8px_rgba(99,102,241,0.6)]" : "border-mirage-700 bg-transparent")} />
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </ScrollArea>
        </div>
      )}
    </div>
  );
}