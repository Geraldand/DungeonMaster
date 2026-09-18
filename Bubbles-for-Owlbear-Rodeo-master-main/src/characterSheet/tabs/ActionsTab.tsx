import React, { useState } from "react";
import { useTokenState, useTokenDispatch } from "../TokenContext";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EyeOpenIcon, EyeClosedIcon, PlusIcon, Pencil1Icon, ChevronDownIcon, DragHandleDots2Icon } from "@radix-ui/react-icons";
import { cn } from "@/lib/utils";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, DragEndEvent } from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, rectSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ACTION_TYPE_LABELS } from "@/constants/dndSettings";
import { DEFAULT_ACTIONS } from "@/metadataHelpers/itemMetadataHelpers";
import { playClickSound, SortableActionItem, ActionForm } from "../SheetComponents";
import { PLUGIN_METADATA_ID } from "@/getPluginId";
import { ACTIONS_METADATA_ID, DELETED_DEFAULTS_METADATA_ID, ACTION_ORDER_METADATA_ID, TAG_ORDER_METADATA_ID } from "@/metadataHelpers/itemMetadataIds";
import { CustomAction } from "@/metadataHelpers/TokenType";

// 獨立的標籤排序拖曳項目
function SortableTagItem({ tag }: { tag: string }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: tag });
  const style = { transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 10 : 1, opacity: isDragging ? 0.8 : 1 };
  return (
    <div ref={setNodeRef} style={style} className={cn("flex items-center gap-3 p-3 bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 rounded-xl shadow-sm mb-2 touch-none", isDragging && "shadow-lg border-[#bb99ff]/50")}>
      <div className="cursor-grab text-mirage-400 hover:text-primary outline-none shrink-0" {...attributes} {...listeners}>
        <DragHandleDots2Icon className="size-5" />
      </div>
      <span className="font-bold text-[15px] text-mirage-900 dark:text-mirage-50 truncate">{tag || "未分類"}</span>
    </div>
  );
}

export default function ActionsTab() {
  const { token, role, isReadOnly, profBonus, viewMode } = useTokenState();
  const { updateTokenData, updateMultipleTokenData, updateTokenArrayItem, deleteTokenArrayItem } = useTokenDispatch() as any;
  
  // 預設為標籤模式，並支援常用過濾
  const [actionGroupBy, setActionGroupBy] = useState<"tag" | "category" | "favorite">("tag");
  const [actionFilter, setActionFilter] = useState<string>("all");
  const [addingInTag, setAddingInTag] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTagTitle, setEditingTagTitle] = useState<{ old: string, new: string } | null>(null);
  const [collapsedTags, setCollapsedTags] = useState<Record<string, boolean>>({ "一般": true });
  const [isEditingTagOrder, setIsEditingTagOrder] = useState(false); // 控制標籤排序視窗

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const rawMetadata = (token.item.metadata[PLUGIN_METADATA_ID] as Record<string, unknown>) || {};
  const hiddenTags = (rawMetadata.hiddenTags as string[]) || [];
  const savedTagOrder = (rawMetadata.tagOrder as string[]) || []; // Retrieve saved tag order directly

  const tokenActionIds = new Set(token.actions.map(a => a.id));
  const rawDisplayActions = [
    ...DEFAULT_ACTIONS.filter(da => !token.deletedDefaults.includes(da.id) && !tokenActionIds.has(da.id)), 
    ...token.actions
  ];

  const seenIds = new Set();
  const uniqueDisplayActions = rawDisplayActions.filter(a => {
    if (seenIds.has(a.id)) return false;
    seenIds.add(a.id);
    return true;
  });

  const displayActions = [...uniqueDisplayActions].sort((a, b) => {
    const iA = token.actionOrder.indexOf(a.id), iB = token.actionOrder.indexOf(b.id);
    if (iA === -1 && iB === -1) return 0;
    if (iA === -1) return 1; if (iB === -1) return -1; return iA - iB;
  });

  const actionTabActions = displayActions.filter(a => ["action", "bonus_action", "reaction", "free_action", "feature"].includes(a.type));
  
  // Create unique tags and sort them based on saved order
  const uniqueTags = Array.from(new Set(displayActions.map(a => a.tag || ""))).sort((a, b) => {
    const orderA = savedTagOrder.indexOf(a);
    const orderB = savedTagOrder.indexOf(b);
    if (orderA !== -1 && orderB !== -1) return orderA - orderB;
    if (orderA !== -1) return -1; if (orderB !== -1) return 1;
    if (a === "一般") return 1; if (b === "一般") return -1;
    return a.localeCompare(b);
  });

  const toggleTagVisibility = (e: React.MouseEvent, tag: string) => {
    e.stopPropagation();
    const newHidden = hiddenTags.includes(tag) ? hiddenTags.filter(t => t !== tag) : [...hiddenTags, tag];
    updateTokenData("hiddenTags", newHidden);
  };

  const handleRenameTag = (oldTag: string, newTag: string) => {
    if (!newTag || oldTag === newTag) return;
    const updatedActions = token.actions.map(a => a.tag === oldTag ? { ...a, tag: newTag } : a);
    const currentOrder = savedTagOrder.length ? [...savedTagOrder] : [...uniqueTags];
    const updatedOrder = currentOrder.map(t => t === oldTag ? newTag : t);
    updateMultipleTokenData({
      [ACTIONS_METADATA_ID]: updatedActions,
      [TAG_ORDER_METADATA_ID]: updatedOrder
    });
  };

  const handleSaveAction = (actionData: CustomAction) => {
    const updatedDeletedDefaults = [...token.deletedDefaults];
    const updatedActionOrder = token.actionOrder ? [...token.actionOrder] : [];
    
    const newId = (actionData.id && !actionData.id.startsWith("basic-")) 
      ? actionData.id 
      : Date.now().toString() + Math.random().toString(36).substring(2, 7);

    if (actionData.id && actionData.id.startsWith("basic-")) {
      updatedDeletedDefaults.push(actionData.id);
    }
    actionData.id = newId;

    if (!updatedActionOrder.includes(newId)) {
      updatedActionOrder.push(newId);
    }

    updateMultipleTokenData({
      [ACTION_ORDER_METADATA_ID]: updatedActionOrder,
      [DELETED_DEFAULTS_METADATA_ID]: updatedDeletedDefaults
    });
    
    updateTokenArrayItem("actions", newId, actionData);
    setAddingInTag(null);
    setEditingId(null);
  };

  const handleDeleteAction = (id: string) => {
    if (id.startsWith("basic-")) updateTokenData(DELETED_DEFAULTS_METADATA_ID, [...token.deletedDefaults, id]);
    else deleteTokenArrayItem(ACTIONS_METADATA_ID, id);
  };

  const handleUpdateSingleAction = (updatedAct: CustomAction) => {
    updateTokenArrayItem(ACTIONS_METADATA_ID, updatedAct.id, updatedAct);
  };

  const handleToggleFavorite = (act: CustomAction) => {
    updateTokenArrayItem(ACTIONS_METADATA_ID, act.id, { ...act, isFavorite: !act.isFavorite });
  };

  // 獨立標籤拖曳處理
  const handleTagDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = uniqueTags.indexOf(active.id as string);
    const newIndex = uniqueTags.indexOf(over.id as string);
    if (oldIndex !== -1 && newIndex !== -1) {
      const newOrder = [...uniqueTags];
      const [moved] = newOrder.splice(oldIndex, 1);
      newOrder.splice(newIndex, 0, moved);
      updateTokenData(TAG_ORDER_METADATA_ID, newOrder);
    }
  };

  // 群組內動作拖曳處理
  const handleDragEnd = (event: DragEndEvent, groupKey: string, subsetActions: CustomAction[]) => {
    if (isReadOnly) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = subsetActions.findIndex(a => a.id === active.id);
    const newIndex = subsetActions.findIndex(a => a.id === over.id);

    if (oldIndex !== -1 && newIndex !== -1) {
      const newSubsetOrder = [...subsetActions];
      const [movedItem] = newSubsetOrder.splice(oldIndex, 1);
      newSubsetOrder.splice(newIndex, 0, movedItem);

      const finalOrder: string[] = [];
      const TEMP_GROUPS = actionGroupBy === "tag" ? uniqueTags : Object.keys(ACTION_TYPE_LABELS);

      for (const g of TEMP_GROUPS) {
        if (g === groupKey) {
          const allGroupActions = displayActions.filter(a => actionGroupBy === "tag" ? a.tag === g : a.type === g);
          const otherActions = allGroupActions.filter(a => !subsetActions.find(sa => sa.id === a.id));
          finalOrder.push(...newSubsetOrder.map(a => a.id), ...otherActions.map(a => a.id));
        } else {
          finalOrder.push(...displayActions.filter(a => actionGroupBy === "tag" ? a.tag === g : a.type === g).map(a => a.id));
        }
      }
      updateTokenData(ACTION_ORDER_METADATA_ID, finalOrder);
    }
  };

  const effectiveActions = isReadOnly ? actionTabActions.filter(a => !hiddenTags.includes(a.tag)) : actionTabActions;
  
  const filteredActions = effectiveActions.filter(a => {
    if (actionFilter === "all") return true;
    if (actionGroupBy === "tag") return (a.tag || "") === actionFilter;
    if (actionGroupBy === "category") return a.type === actionFilter;
    if (actionGroupBy === "favorite") return actionFilter === "favorite" ? !!a.isFavorite : !a.isFavorite;
    return true;
  });

  let GROUPS: string[] = [];
  if (actionGroupBy === "tag") GROUPS = uniqueTags;
  else if (actionGroupBy === "category") GROUPS = Object.keys(ACTION_TYPE_LABELS);
  else GROUPS = ["favorite", "other"];

  return (
    <div className="flex flex-col gap-4 pb-20 relative">
      <div className="flex items-center justify-between z-20 sticky top-0 bg-mirage-50/95 dark:bg-mirage-950/95 backdrop-blur-md py-2 border-b border-mirage-200 dark:border-mirage-800">
        <Select value={actionFilter} onValueChange={setActionFilter}>
          <SelectTrigger className="w-[110px] h-9 bg-white dark:bg-mirage-900 rounded-full font-bold text-[14px] shadow-sm border border-mirage-200 dark:border-mirage-800">
            <SelectValue placeholder={actionGroupBy === "tag" ? "過濾標籤" : actionGroupBy === "category" ? "過濾類型" : "過濾清單"} />
          </SelectTrigger>
          <SelectContent className="z-[9999] rounded-2xl">
            <SelectItem value="all" className="rounded-xl">全部顯示</SelectItem>
            {actionGroupBy === "tag" && uniqueTags.map(t => <SelectItem key={t} value={t} className="rounded-xl">{t || "未分類"}</SelectItem>)}
            {actionGroupBy === "category" && Object.keys(ACTION_TYPE_LABELS).map(k => <SelectItem key={k} value={k} className="rounded-xl">{ACTION_TYPE_LABELS[k]}</SelectItem>)}
            {actionGroupBy === "favorite" && (
              <>
                <SelectItem value="favorite" className="rounded-xl">僅常用</SelectItem>
                <SelectItem value="other" className="rounded-xl">其他</SelectItem>
              </>
            )}
          </SelectContent>
        </Select>
        <div className="flex items-center gap-2 bg-white dark:bg-mirage-900 rounded-full p-1 border border-mirage-200 dark:border-mirage-800 shadow-sm">
          <button onClick={() => { playClickSound(); setActionGroupBy("tag"); setActionFilter("all"); }} className={cn("px-3 py-1.5 rounded-full text-xs font-bold transition-all outline-none", actionGroupBy === "tag" ? "bg-mirage-100 dark:bg-mirage-800 text-mirage-900 dark:text-mirage-50 shadow-sm" : "text-mirage-400 hover:text-mirage-600")}>標籤</button>
          <button onClick={() => { playClickSound(); setActionGroupBy("category"); setActionFilter("all"); }} className={cn("px-3 py-1.5 rounded-full text-xs font-bold transition-all outline-none", actionGroupBy === "category" ? "bg-mirage-100 dark:bg-mirage-800 text-mirage-900 dark:text-mirage-50 shadow-sm" : "text-mirage-400 hover:text-mirage-600")}>類型</button>
          <button onClick={() => { playClickSound(); setActionGroupBy("favorite"); setActionFilter("all"); }} className={cn("px-3 py-1.5 rounded-full text-xs font-bold transition-all outline-none", actionGroupBy === "favorite" ? "bg-mirage-100 dark:bg-mirage-800 text-mirage-900 dark:text-mirage-50 shadow-sm" : "text-mirage-400 hover:text-mirage-600")}>常用</button>
        </div>
        <div className="flex items-center gap-1.5">
          {!isReadOnly && actionGroupBy === "tag" && (
            <Button variant="outline" className="h-9 w-9 rounded-full p-0 border-mirage-300 dark:border-mirage-700 bg-white/50 dark:bg-mirage-900/50 hover:bg-mirage-100 shadow-sm outline-none shrink-0" onClick={() => { playClickSound(); setIsEditingTagOrder(true); }} title="自訂標籤順序">
              <svg width="15" height="15" viewBox="0 0 15 15" fill="none" stroke="currentColor" className="size-4 text-mirage-600 dark:text-mirage-300"><path d="M4.5 5.5L7.5 2.5L10.5 5.5M4.5 9.5L7.5 12.5L10.5 9.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
            </Button>
          )}
          {!isReadOnly && (
            <Button variant="outline" className="h-9 w-9 rounded-full p-0 border-dashed border-mirage-300 dark:border-mirage-700 bg-white/50 dark:bg-mirage-900/50 hover:bg-mirage-100 shadow-sm outline-none shrink-0" onClick={() => { playClickSound(); setAddingInTag(prev => prev === "NEW_TAG_IN_ACTION" ? null : "NEW_TAG_IN_ACTION"); }}>
              <PlusIcon className="size-4" />
            </Button>
          )}
        </div>
      </div>

      {GROUPS.map((groupKey) => {
        const safeGroupKey = groupKey === "" ? "__empty_group__" : String(groupKey);
        
        const groupActions = filteredActions.filter((a) => {
          if (actionGroupBy === "category") return a.type === groupKey;
          if (actionGroupBy === "tag") return (a.tag || "") === groupKey;
          return groupKey === "favorite" ? !!a.isFavorite : !a.isFavorite;
        });

        if (groupActions.length === 0 && isReadOnly) return null;
        if (groupActions.length === 0 && actionGroupBy === "favorite") return null;
        
        let groupTitle = "";
        if (actionGroupBy === "category") groupTitle = ACTION_TYPE_LABELS[groupKey] || groupKey;
        else if (actionGroupBy === "tag") groupTitle = groupKey || "未分類";
        else groupTitle = groupKey === "favorite" ? "常用動作" : "其他動作";

        const isTagHidden = hiddenTags.includes(safeGroupKey);
        const isHideable = actionGroupBy === "tag";
        
        if (isReadOnly && isHideable && isTagHidden) return null;

        return (
          <div key={safeGroupKey} className="flex flex-col gap-2 mb-3">
            <div className="flex items-center justify-between bg-mirage-100/50 dark:bg-mirage-900/40 p-3 rounded-2xl cursor-pointer hover:bg-mirage-200/50 dark:hover:bg-mirage-800/60 transition-colors select-none shadow-sm group" onClick={() => { playClickSound(); setCollapsedTags(p => ({ ...p, [safeGroupKey]: !p[safeGroupKey] })); }}>
              <div className="flex items-center gap-3">
                <div className="w-1.5 h-6 rounded-full bg-mirage-400 dark:bg-mirage-600"></div>
                {!isReadOnly && editingTagTitle !== null && editingTagTitle.old === safeGroupKey && isHideable ? (
                  <div className="flex items-center gap-2" onClick={e => e.stopPropagation()}>
                    <Input value={editingTagTitle.new} onChange={e => setEditingTagTitle({ ...editingTagTitle, new: e.target.value })} className="h-8 text-sm font-bold rounded-full w-32 shadow-inner" />
                    <Button size="sm" style={{ backgroundColor: "#bb99ff", color: "#0f172a" }} className="h-8 px-4 text-xs font-bold rounded-full shadow-sm transition-opacity hover:opacity-80 border-none" onClick={() => { playClickSound(); handleRenameTag(safeGroupKey, editingTagTitle.new); setEditingTagTitle(null); }}>儲存</Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-[15px] font-bold text-mirage-900 dark:text-mirage-50">{groupTitle}</h3>
                    {!isReadOnly && isHideable && (
                      <button onClick={(e) => { playClickSound(); toggleTagVisibility(e, safeGroupKey); }} className={cn("flex items-center justify-center p-1.5 rounded-full border transition-all shadow-sm outline-none shrink-0", isTagHidden ? "bg-mirage-100 dark:bg-mirage-800/80 text-mirage-400 border-mirage-200 dark:border-mirage-700 hover:text-mirage-600" : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60 hover:bg-emerald-100/80")} title={isTagHidden ? "顯示此標籤群組" : "隱藏此標籤群組"}>
                        {isTagHidden ? <EyeClosedIcon className="size-4" /> : <EyeOpenIcon className="size-4" />}
                      </button>
                    )}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2">
                {!isReadOnly && editingTagTitle === null && (
                  <div className="flex opacity-0 group-hover:opacity-100 transition-opacity">
                    <button onClick={(e) => { e.stopPropagation(); playClickSound(); setAddingInTag(prev => prev === safeGroupKey ? null : safeGroupKey); }} className="p-1.5 text-mirage-400 hover:text-primary bg-white dark:bg-mirage-950 rounded-full mr-1 shadow-sm"><PlusIcon className="size-4" /></button>
                    {isHideable && <button onClick={(e) => { e.stopPropagation(); playClickSound(); setEditingTagTitle(prev => prev?.old === safeGroupKey ? null : { old: safeGroupKey, new: safeGroupKey }); }} className="p-1.5 text-mirage-400 hover:text-primary"><Pencil1Icon className="size-4" /></button>}
                  </div>
                )}
                <ChevronDownIcon className={cn("size-5 text-mirage-400 transition-transform", collapsedTags[safeGroupKey] && "-rotate-90")} />
              </div>
            </div>

            {!collapsedTags[safeGroupKey] && (
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={(e) => handleDragEnd(e, safeGroupKey, groupActions)}>
                <SortableContext items={groupActions.map((a: CustomAction) => a.id || "")} strategy={viewMode === "grid" ? rectSortingStrategy : verticalListSortingStrategy}>
                  <div className={cn(viewMode === "grid" ? "grid grid-cols-2 gap-3" : "flex flex-col gap-3")}>
                    {groupActions.map((act: CustomAction, index: number) => (
                      <SortableActionItem 
                        key={act.id || `act-${index}`} 
                        act={act} 
                        viewMode={viewMode} 
                        isReadOnly={isReadOnly} 
                        onEdit={(a: CustomAction) => setEditingId(a.id)} 
                        onDelete={handleDeleteAction} 
                        onUpdate={handleUpdateSingleAction} 
                        onToggleFavorite={handleToggleFavorite} 
                        profBonus={profBonus} 
                        tokenAbilities={token.abilities} 
                        role={role} 
                      />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
            )}
          </div>
        );
      })}

      {/* 獨立標籤排序視窗 */}
      {isEditingTagOrder && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-mirage-950/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-[320px] max-h-[80vh] flex flex-col bg-mirage-50 dark:bg-mirage-950 shadow-2xl rounded-[1.5rem] animate-in zoom-in-95 border border-mirage-200 dark:border-mirage-800 overflow-hidden">
            <div className="p-4 border-b border-mirage-200 dark:border-mirage-800 bg-mirage-50/95 dark:bg-mirage-950/95 backdrop-blur-md z-10">
              <h3 className="text-lg font-black text-mirage-900 dark:text-mirage-50">自訂標籤順序</h3>
              <p className="text-xs font-bold text-mirage-500 mt-1">拖曳以上下調整顯示順序</p>
            </div>
            <div className="flex-1 overflow-y-auto p-4 [&::-webkit-scrollbar]:hidden">
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleTagDragEnd}>
                <SortableContext items={uniqueTags} strategy={verticalListSortingStrategy}>
                  {uniqueTags.map(tag => <SortableTagItem key={tag} tag={tag} />)}
                </SortableContext>
              </DndContext>
            </div>
            <div className="p-3 border-t border-mirage-200 dark:border-mirage-800 flex justify-end bg-mirage-50/95 dark:bg-mirage-950/95 backdrop-blur-md">
              <Button style={{ backgroundColor: "#bb99ff", color: "#0f172a" }} className="rounded-full font-bold text-xs h-8 px-6 hover:opacity-80 transition-opacity border-none" onClick={() => { playClickSound(); setIsEditingTagOrder(false); }}>完成</Button>
            </div>
          </div>
        </div>
      )}

      {/* 新增與編輯動作表單 */}
      {(!isReadOnly && (addingInTag !== null || editingId !== null)) && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-mirage-950/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-[420px] max-h-[90vh] overflow-y-auto no-scrollbar shadow-2xl rounded-[1.5rem] animate-in zoom-in-95">
            {addingInTag !== null && (
              <ActionForm defaultTag={addingInTag === "NEW_TAG_IN_ACTION" ? "" : addingInTag} defaultType={actionGroupBy === "category" ? addingInTag : undefined} allowedTypes={ACTION_TYPE_LABELS} isNote={false} onSave={handleSaveAction} onCancel={() => setAddingInTag(null)} role={role} inventory={token.inventory || []} />
            )}
            {editingId !== null && (
              <ActionForm initialData={displayActions.find((a: any) => a.id === editingId)} defaultTag={displayActions.find((a: any) => a.id === editingId)?.tag || ""} allowedTypes={ACTION_TYPE_LABELS} isNote={false} onSave={handleSaveAction} onCancel={() => setEditingId(null)} role={role} inventory={token.inventory || []} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}