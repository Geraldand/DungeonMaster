// File: src/characterSheet/tabs/ActionsTab.tsx
import React, { useState, useEffect, useRef } from "react";
import OBR from "@owlbear-rodeo/sdk";
import { useTokenState, useTokenDispatch } from "../TokenContext";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  EyeOpenIcon,
  EyeClosedIcon,
  PlusIcon,
  Pencil1Icon,
  ChevronDownIcon,
  DragHandleDots2Icon,
  Cross2Icon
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
import { DEFAULT_ACTIONS, parseItems } from "@/metadataHelpers/itemMetadataHelpers";
import { getName } from "@/metadataHelpers/nameHelpers";
import {
  playClickSound,
  SortableActionItem,
  computeActivePassiveBonuses,
  openActionWorkshopModal,
  getActionForms,
  MorphIcon
} from "../SheetComponents";
import { getPluginId, PLUGIN_METADATA_ID } from "@/getPluginId";
import { CustomAction, FormSwitchConfig } from "@/metadataHelpers/TokenType";
import {
  ACTIONS_METADATA_ID,
  DELETED_DEFAULTS_METADATA_ID,
  ACTION_ORDER_METADATA_ID,
  TAG_ORDER_METADATA_ID,
  HEALTH_METADATA_ID,
  MAX_HEALTH_METADATA_ID,
  TEMP_HEALTH_METADATA_ID,
  ARMOR_CLASS_METADATA_ID,
  ABILITIES_METADATA_ID
} from "@/metadataHelpers/itemMetadataIds";


function SortableTagItem({ tag }: { tag: string }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: tag });
  const style = {
    transform: CSS.Translate.toString(transform),
    transition: isDragging ? undefined : transition,
    zIndex: isDragging ? 10 : 1,
    opacity: isDragging ? 0.85 : 1
  };
  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "flex items-center gap-3 p-3 bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 rounded-2xl shadow-sm mb-2 touch-none",
        isDragging && "shadow-lg border-[#bb99ff]"
      )}
    >
      <div className="cursor-grab text-mirage-400 hover:text-primary outline-none shrink-0" {...attributes} {...listeners}>
        <DragHandleDots2Icon className="size-5" />
      </div>
      <span className="font-bold text-[15px] text-mirage-900 dark:text-mirage-50 truncate">{tag || "未分類"}</span>
    </div>
  );
}

function evaluateDiceTotal(diceStr: string, bonus: number): number {
  const match = (diceStr || "1d6").toLowerCase().trim().match(/^(\d*)d(\d+)$/);
  if (!match) {
    const fixed = parseInt(diceStr, 10);
    return Math.max(0, (isNaN(fixed) ? 0 : fixed) + bonus);
  }
  const count = match[1] ? parseInt(match[1], 10) : 1;
  const sides = parseInt(match[2], 10) || 6;
  let sum = 0;
  for (let i = 0; i < count; i++) {
    sum += Math.floor(Math.random() * sides) + 1;
  }
  return Math.max(0, sum + bonus);
}

export default function ActionsTab() {
  const { token, role, isReadOnly, profBonus, viewMode } = useTokenState();
  const { updateTokenData, updateMultipleTokenData, updateTokenArrayItem, deleteTokenArrayItem } = useTokenDispatch() as any;

  // Marquee category filter: "all" flows slowly, selecting a tag pauses marquee and isolates that tag
  const [selectedTag, setSelectedTag] = useState<string>("all");
  const [editingTagTitle, setEditingTagTitle] = useState<{ old: string; new: string } | null>(null);
  const [collapsedTags, setCollapsedTags] = useState<Record<string, boolean>>({ 基礎: true });
  const [isEditingTagOrder, setIsEditingTagOrder] = useState(false);

  const marqueeRef = useRef<HTMLDivElement | null>(null);
  const isMarqueeHoverRef = useRef<boolean>(false);
  const scrollPosRef = useRef<number>(0);
  const scrollDirRef = useRef<1 | -1>(1);
  const [formPickerAction, setFormPickerAction] = useState<CustomAction | null>(null);
  const [targetModalState, setTargetModalState] = useState<{
    action: CustomAction;
    amount: number;
    useHalf: boolean;
    partyTokens: { id: string; name: string; hp: number; maxHp: number; tempHp: number }[];
    selectedIds: Set<string>;
  } | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const rawMetadata = (token.item.metadata[PLUGIN_METADATA_ID] as Record<string, unknown>) || {};
  const hiddenTags = (rawMetadata.hiddenTags as string[]) || [];
  const savedTagOrder = (rawMetadata.tagOrder as string[]) || [];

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
    const iA = token.actionOrder.indexOf(a.id);
    const iB = token.actionOrder.indexOf(b.id);
    if (iA === -1 && iB === -1) return 0;
    if (iA === -1) return 1;
    if (iB === -1) return -1;
    return iA - iB;
  });

  const actionTabActions = displayActions.filter(a =>
    ["action", "bonus_action", "reaction", "free_action", "feature"].includes(a.type)
  );

  const passiveTotals = computeActivePassiveBonuses(actionTabActions);

  // Separate user tags from the isolated "基礎" tag
  const nonBasicTags = Array.from(
    new Set(actionTabActions.map(a => a.tag || "一般").filter(t => t !== "基礎"))
  ).sort((a, b) => {
    const orderA = savedTagOrder.indexOf(a);
    const orderB = savedTagOrder.indexOf(b);
    if (orderA !== -1 && orderB !== -1) return orderA - orderB;
    if (orderA !== -1) return -1;
    if (orderB !== -1) return 1;
    if (a === "一般") return 1;
    if (b === "一般") return -1;
    return a.localeCompare(b);
  });

  const visibleMarqueeTags = isReadOnly
    ? nonBasicTags.filter(t => !hiddenTags.includes(t))
    : nonBasicTags;

  const hasBasicActions = actionTabActions.some(a => (a.tag || "") === "基礎");

  // Slow continuous marquee animation when selectedTag is "all"
  // Attach non-passive wheel listener so hovering over marquee scrolls horizontally cleanly
  useEffect(() => {
    const el = marqueeRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      const maxScroll = el.scrollWidth - el.clientWidth;
      if (maxScroll <= 1) return;
      if (e.deltaY !== 0) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
        scrollPosRef.current = el.scrollLeft;
      }
    };
    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [visibleMarqueeTags.length]);

  const handleTriggerTargetEffect = async (act: CustomAction, flatBonus: number) => {
    const rolledAmount = evaluateDiceTotal(act.damageDice || "1d6", flatBonus);
    const allItems = await OBR.scene.items.getItems();
    const parsedTokens = parseItems(allItems);
    const currentCategory = (rawMetadata.sheetCategory as string) || "uncategorized";

    const partyList = parsedTokens
      .filter(t => {
        if (t.item.id === token.item.id) return true;
        const tMeta = (t.item.metadata[PLUGIN_METADATA_ID] as any) || {};
        return (tMeta.sheetCategory || "uncategorized") === currentCategory;
      })
      .map(t => ({
        id: t.item.id,
        name: getName(t.item),
        hp: t.health,
        maxHp: t.maxHealth,
        tempHp: t.tempHealth
      }));

    setTargetModalState({
      action: act,
      amount: rolledAmount,
      useHalf: false,
      partyTokens: partyList,
      selectedIds: new Set([token.item.id])
    });
  };

  const handleApplyTargetEffect = async () => {
    if (!targetModalState || targetModalState.selectedIds.size === 0) return;
    playClickSound();
    const { action, amount, useHalf, selectedIds } = targetModalState;
    const effectiveAmount = useHalf ? Math.floor(amount / 2) : amount;
    const ids = Array.from(selectedIds);

    await OBR.scene.items.updateItems(ids, items => {
      for (const item of items) {
        const meta = (item.metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};
        const curHp = Number(meta[HEALTH_METADATA_ID]) || 0;
        const maxHp = Number(meta[MAX_HEALTH_METADATA_ID]) || 0;
        const curTemp = Number(meta[TEMP_HEALTH_METADATA_ID]) || 0;

        if (action.targetEffect === "heal") {
          meta[HEALTH_METADATA_ID] =
            maxHp > 0 ? Math.min(maxHp, curHp + effectiveAmount) : curHp + effectiveAmount;
        } else if (action.targetEffect === "temp_hp") {
          meta[TEMP_HEALTH_METADATA_ID] = Math.max(curTemp, effectiveAmount);
        } else if (action.targetEffect === "damage") {
          const remainingDmg = Math.max(0, effectiveAmount - curTemp);
          meta[TEMP_HEALTH_METADATA_ID] = Math.max(0, curTemp - effectiveAmount);
          meta[HEALTH_METADATA_ID] = Math.max(0, curHp - remainingDmg);
        }
        item.metadata[PLUGIN_METADATA_ID] = meta;
      }
    });

    if (action.consumeLinkedItem && action.linkedInventoryId) {
      const invItem = (token.inventory || []).find(i => i.id === action.linkedInventoryId);
      if (invItem) {
        const rem = (invItem.quantity || 1) - 1;
        if (rem <= 0) deleteTokenArrayItem("inventory", invItem.id);
        else updateTokenArrayItem("inventory", invItem.id, { ...invItem, quantity: rem });
      }
    }

    setTargetModalState(null);
  };

  // Apply a chosen form or deactivate form while safely backing up and restoring stats and token image
  const applyFormSelection = async (act: CustomAction, chosenForm: FormSwitchConfig | null) => {
    playClickSound();
    const actionsKey = getPluginId("actions");
    const flatKey = `${actionsKey}_${act.id}`;

    await OBR.scene.items.updateItems([token.item.id], items => {
      if (items.length === 0) return;
      const item = items[0] as any;
      const meta = (item.metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};

      if (chosenForm) {
        // Backup original character state only when transitioning from normal state
        if (!meta.formBackup) {
          meta.formBackup = {
            ac: token.armorClass,
            abilities: { ...token.abilities },
            image: item.image ? { ...item.image } : undefined,
            grid: item.grid ? { ...item.grid } : undefined
          };
        }

        const baseBackup = meta.formBackup;
        const baseAc = baseBackup.ac ?? token.armorClass ?? 10;
        const baseAbilities = baseBackup.abilities ? { ...baseBackup.abilities } : { ...token.abilities };

        if (chosenForm.tempHp && chosenForm.tempHp > 0) {
          meta[TEMP_HEALTH_METADATA_ID] = Math.max(Number(meta[TEMP_HEALTH_METADATA_ID]) || 0, chosenForm.tempHp);
        }

        if (chosenForm.acMode === "override" && chosenForm.acValue !== undefined) {
          meta[ARMOR_CLASS_METADATA_ID] = chosenForm.acValue;
        } else if (chosenForm.acMode === "bonus" && chosenForm.acValue !== undefined) {
          meta[ARMOR_CLASS_METADATA_ID] = baseAc + chosenForm.acValue;
        } else {
          meta[ARMOR_CLASS_METADATA_ID] = baseAc;
        }

        const nextAbilities = { ...baseAbilities };
        if (chosenForm.overrideStr && chosenForm.overrideStr > 0) nextAbilities.str = chosenForm.overrideStr;
        if (chosenForm.overrideDex && chosenForm.overrideDex > 0) nextAbilities.dex = chosenForm.overrideDex;
        if (chosenForm.overrideCon && chosenForm.overrideCon > 0) nextAbilities.con = chosenForm.overrideCon;
        if (chosenForm.overrideInt && chosenForm.overrideInt > 0) nextAbilities.int = chosenForm.overrideInt;
        if (chosenForm.overrideWis && chosenForm.overrideWis > 0) nextAbilities.wis = chosenForm.overrideWis;
        if (chosenForm.overrideCha && chosenForm.overrideCha > 0) nextAbilities.cha = chosenForm.overrideCha;
        meta[ABILITIES_METADATA_ID] = nextAbilities;

        // Temporarily swap map token image if configured for this form
        if (chosenForm.tokenImageData) {
          item.image = { ...chosenForm.tokenImageData };
          if (chosenForm.tokenGridData) {
            item.grid = { ...chosenForm.tokenGridData };
          }
        } else if (baseBackup.image) {
          item.image = { ...baseBackup.image };
          if (baseBackup.grid) {
            item.grid = { ...baseBackup.grid };
          }
        }
      } else {
        // Restore original stats and token image upon deactivating
        const backup = meta.formBackup;
        if (backup) {
          if (backup.ac !== undefined) meta[ARMOR_CLASS_METADATA_ID] = backup.ac;
          if (backup.abilities) meta[ABILITIES_METADATA_ID] = backup.abilities;
          if (backup.image) item.image = { ...backup.image };
          if (backup.grid) item.grid = { ...backup.grid };
          delete meta.formBackup;
        }
      }

      item.metadata[PLUGIN_METADATA_ID] = meta;

      const updatedAct: CustomAction = {
        ...act,
        isFormActive: Boolean(chosenForm),
        activeFormId: chosenForm?.id || ""
      };
      const baseArr = Array.isArray(item.metadata[actionsKey])
        ? [...(item.metadata[actionsKey] as any[])]
        : [];
      const idx = baseArr.findIndex(a => a.id === act.id);
      if (idx !== -1) baseArr[idx] = updatedAct;
      else baseArr.push(updatedAct);
      item.metadata[actionsKey] = baseArr;
      item.metadata[flatKey] = updatedAct;
    });

    setFormPickerAction(null);
  };

  const handleToggleFormSwitch = async (act: CustomAction) => {
    const forms = getActionForms(act);
    if (forms.length === 0) return;

    if (forms.length === 1) {
      if (act.isFormActive) {
        await applyFormSelection(act, null);
      } else {
        await applyFormSelection(act, forms[0]);
      }
      return;
    }

    setFormPickerAction(act);
  };

  const toggleTagVisibility = (e: React.MouseEvent, tag: string) => {
    e.stopPropagation();
    const newHidden = hiddenTags.includes(tag)
      ? hiddenTags.filter(t => t !== tag)
      : [...hiddenTags, tag];
    updateTokenData("hiddenTags", newHidden);
  };

  const handleRenameTag = (oldTag: string, newTag: string) => {
    if (!newTag || oldTag === newTag || newTag === "基礎") return;
    const updatedActions = token.actions.map(a =>
      a.tag === oldTag ? { ...a, tag: newTag } : a
    );
    const currentOrder = savedTagOrder.length ? [...savedTagOrder] : [...nonBasicTags];
    const updatedOrder = currentOrder.map(t => (t === oldTag ? newTag : t));
    updateMultipleTokenData({
      [ACTIONS_METADATA_ID]: updatedActions,
      [TAG_ORDER_METADATA_ID]: updatedOrder
    });
  };

  const handleDeleteAction = (id: string) => {
    if (id.startsWith("basic-"))
      updateTokenData(DELETED_DEFAULTS_METADATA_ID, [...token.deletedDefaults, id]);
    else deleteTokenArrayItem(ACTIONS_METADATA_ID, id);
  };

  const handleUpdateSingleAction = (updatedAct: CustomAction) => {
    updateTokenArrayItem(ACTIONS_METADATA_ID, updatedAct.id, updatedAct);
  };

  const handleTagDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = nonBasicTags.indexOf(active.id as string);
    const newIndex = nonBasicTags.indexOf(over.id as string);
    if (oldIndex !== -1 && newIndex !== -1) {
      const newOrder = [...nonBasicTags];
      const [moved] = newOrder.splice(oldIndex, 1);
      newOrder.splice(newIndex, 0, moved);
      updateTokenData(TAG_ORDER_METADATA_ID, newOrder);
    }
  };

  const handleDragEnd = (
    event: DragEndEvent,
    groupKey: string,
    subsetActions: CustomAction[]
  ) => {
    if (isReadOnly) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = subsetActions.findIndex(a => a.id === active.id);
    const newIndex = subsetActions.findIndex(a => a.id === over.id);

    if (oldIndex !== -1 && newIndex !== -1) {
      const newSubsetOrder = [...subsetActions];
      const [movedItem] = newSubsetOrder.splice(oldIndex, 1);
      newSubsetOrder.splice(newIndex, 0, movedItem);

      const allGroups = [...nonBasicTags, "基礎"];
      const finalOrder: string[] = [];
      for (const g of allGroups) {
        if (g === groupKey) {
          const allGroupActions = displayActions.filter(a => (a.tag || "一般") === g);
          const otherActions = allGroupActions.filter(
            a => !subsetActions.find(sa => sa.id === a.id)
          );
          finalOrder.push(...newSubsetOrder.map(a => a.id), ...otherActions.map(a => a.id));
        } else {
          finalOrder.push(
            ...displayActions.filter(a => (a.tag || "一般") === g).map(a => a.id)
          );
        }
      }
      updateTokenData(ACTION_ORDER_METADATA_ID, finalOrder);
    }
  };

  const groupsToRender =
    selectedTag === "all"
      ? [...nonBasicTags, ...(hasBasicActions ? ["基礎"] : [])]
      : [selectedTag];

  return (
    <div className="flex flex-col gap-3.5 pb-20 relative">
      {/* Top Slow Marquee Category Bar + Sort & Add Controls */}
      <div className="flex items-center gap-2 z-20 sticky top-0 bg-mirage-50/95 dark:bg-mirage-950/95 backdrop-blur-md py-2 border-b border-mirage-200 dark:border-mirage-800">
        <div
          ref={marqueeRef}
          onMouseEnter={() => {
            isMarqueeHoverRef.current = true;
          }}
          onMouseLeave={() => {
            isMarqueeHoverRef.current = false;
          }}
          onWheel={e => {
            if (marqueeRef.current && e.deltaY !== 0) {
              marqueeRef.current.scrollLeft += e.deltaY;
              scrollPosRef.current = marqueeRef.current.scrollLeft;
            }
          }}
          className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5"
        >
          <button
            type="button"
            onClick={() => {
              playClickSound();
              setSelectedTag("all");
            }}
            className={cn(
              "px-3 py-1.5 rounded-full text-xs font-black shrink-0 border transition-all outline-none",
              selectedTag === "all"
                ? "bg-[#bb99ff] text-slate-950 border-[#bb99ff] shadow-sm"
                : "bg-white dark:bg-mirage-900 text-mirage-500 border-mirage-200 dark:border-mirage-800 hover:text-mirage-900 dark:hover:text-white"
            )}
          >
            全部
          </button>

          {visibleMarqueeTags.map(tag => {
            const active = selectedTag === tag;
            return (
              <button
                key={tag}
                type="button"
                onClick={() => {
                  playClickSound();
                  setSelectedTag(prev => (prev === tag ? "all" : tag));
                  setCollapsedTags(p => ({ ...p, [tag]: false }));
                }}
                className={cn(
                  "px-3 py-1.5 rounded-full text-xs font-bold shrink-0 border transition-all outline-none",
                  active
                    ? "bg-[#bb99ff] text-slate-950 border-[#bb99ff] shadow-sm"
                    : "bg-white dark:bg-mirage-900 text-mirage-600 dark:text-mirage-300 border-mirage-200 dark:border-mirage-800 hover:border-[#bb99ff]/50"
                )}
              >
                {tag}
              </button>
            );
          })}
        </div>

        {!isReadOnly && (
          <div className="flex items-center gap-1.5 shrink-0 pl-1">
            <Button
              variant="outline"
              className="h-8 w-8 rounded-full p-0 border-mirage-300 dark:border-mirage-700 bg-white/50 dark:bg-mirage-900/50 hover:bg-mirage-100 shadow-sm outline-none shrink-0"
              onClick={() => {
                playClickSound();
                setIsEditingTagOrder(true);
              }}
              title="調整分類順序"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 15 15"
                fill="none"
                stroke="currentColor"
                className="size-3.5 text-mirage-600 dark:text-mirage-300"
              >
                <path
                  d="M4.5 5.5L7.5 2.5L10.5 5.5M4.5 9.5L7.5 12.5L10.5 9.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </Button>

            <Button
              variant="outline"
              className="h-8 w-8 rounded-full p-0 border-dashed border-mirage-300 dark:border-mirage-700 bg-white/50 dark:bg-mirage-900/50 hover:bg-mirage-100 shadow-sm outline-none shrink-0"
              onClick={() =>
                openActionWorkshopModal(token.item.id, {
                  defaultTag: selectedTag === "all" ? "一般" : selectedTag,
                  mode: "library"
                })
              }
              title="開啟動作與能力設定工坊"
            >
              <PlusIcon className="size-4" />
            </Button>
          </div>
        )}
      </div>

      {/* Category Accordions (Basic Category Always Pinned at Bottom & Collapsed by Default) */}
      {groupsToRender.map(groupKey => {
        const isBasicGroup = groupKey === "基礎";
        const groupActions = actionTabActions.filter(a => (a.tag || "一般") === groupKey);
        if (groupActions.length === 0) return null;

        const isTagHidden = hiddenTags.includes(groupKey);
        if (isReadOnly && !isBasicGroup && isTagHidden) return null;

        return (
          <div key={groupKey} className="flex flex-col gap-2 mb-2">
            <div
              className={cn(
                "flex items-center justify-between p-3 rounded-2xl cursor-pointer transition-colors select-none shadow-sm group",
                isBasicGroup
                  ? "bg-mirage-100/35 dark:bg-mirage-900/25 opacity-80 hover:opacity-100"
                  : "bg-mirage-100/50 dark:bg-mirage-900/40 hover:bg-mirage-200/50 dark:hover:bg-mirage-800/60"
              )}
              onClick={() => {
                playClickSound();
                setCollapsedTags(p => ({ ...p, [groupKey]: !p[groupKey] }));
              }}
            >
              <div className="flex items-center gap-3">
                <div
                  className={cn(
                    "w-1.5 h-6 rounded-full",
                    isBasicGroup ? "bg-mirage-500/50" : "bg-[#bb99ff]/80"
                  )}
                />
                {!isReadOnly &&
                !isBasicGroup &&
                editingTagTitle !== null &&
                editingTagTitle.old === groupKey ? (
                  <div className="flex items-center gap-2" onClick={e => e.stopPropagation()}>
                    <Input
                      value={editingTagTitle.new}
                      onChange={e =>
                        setEditingTagTitle({ ...editingTagTitle, new: e.target.value })
                      }
                      className="h-8 text-sm font-bold rounded-full w-32 shadow-inner"
                    />
                    <Button
                      size="sm"
                      style={{ backgroundColor: "#bb99ff", color: "#0f172a" }}
                      className="h-8 px-4 text-xs font-bold rounded-full shadow-sm border-none"
                      onClick={() => {
                        playClickSound();
                        handleRenameTag(groupKey, editingTagTitle.new);
                        setEditingTagTitle(null);
                      }}
                    >
                      儲存
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-[15px] font-bold text-mirage-900 dark:text-mirage-50">
                      {groupKey}
                    </h3>
                    {!isReadOnly && !isBasicGroup && (
                      <button
                        onClick={e => {
                          playClickSound();
                          toggleTagVisibility(e, groupKey);
                        }}
                        className={cn(
                          "flex items-center justify-center p-1.5 rounded-full border transition-all shadow-sm outline-none shrink-0",
                          isTagHidden
                            ? "bg-mirage-100 dark:bg-mirage-800/80 text-mirage-400 border-mirage-200 dark:border-mirage-700"
                            : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60"
                        )}
                        title={isTagHidden ? "顯示此分類" : "隱藏此分類"}
                      >
                        {isTagHidden ? (
                          <EyeClosedIcon className="size-3.5" />
                        ) : (
                          <EyeOpenIcon className="size-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                {!isReadOnly && !isBasicGroup && editingTagTitle === null && (
                  <div className="flex opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={e => {
                        e.stopPropagation();
                        openActionWorkshopModal(token.item.id, {
                          defaultTag: groupKey,
                          mode: "manage"
                        });
                      }}
                      className="p-1.5 text-mirage-400 hover:text-primary bg-white dark:bg-mirage-950 rounded-full mr-1 shadow-sm"
                    >
                      <PlusIcon className="size-4" />
                    </button>
                    <button
                      onClick={e => {
                        e.stopPropagation();
                        playClickSound();
                        setEditingTagTitle({ old: groupKey, new: groupKey });
                      }}
                      className="p-1.5 text-mirage-400 hover:text-primary"
                    >
                      <Pencil1Icon className="size-4" />
                    </button>
                  </div>
                )}
                <ChevronDownIcon
                  className={cn(
                    "size-5 text-mirage-400 transition-transform",
                    collapsedTags[groupKey] && "-rotate-90"
                  )}
                />
              </div>
            </div>

            {!collapsedTags[groupKey] && (
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={e => handleDragEnd(e, groupKey, groupActions)}
              >
                <SortableContext
                  items={groupActions.map((a: CustomAction) => a.id || "")}
                  strategy={
                    viewMode === "grid" ? rectSortingStrategy : verticalListSortingStrategy
                  }
                >
                  <div
                    className={cn(
                      viewMode === "grid" ? "grid grid-cols-2 gap-3" : "flex flex-col gap-3"
                    )}
                  >
                    {groupActions.map((act: CustomAction, index: number) => (
                      <SortableActionItem
                        key={act.id || `act-${index}`}
                        act={act}
                        viewMode={viewMode}
                        isReadOnly={isReadOnly || isBasicGroup}
                        onEdit={(a: CustomAction) =>
                          openActionWorkshopModal(token.item.id, {
                            actionId: a.id,
                            mode: "manage"
                          })
                        }
                        onDelete={handleDeleteAction}
                        onUpdate={handleUpdateSingleAction}
                        onTriggerTargetEffect={handleTriggerTargetEffect}
                        onToggleFormSwitch={handleToggleFormSwitch}
                        passiveTotals={passiveTotals}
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

      {/* Multi-Target Healing / Temp HP / Damage Selection Modal with Half Toggle */}
      {targetModalState && (
        <div
          onClick={() => setTargetModalState(null)}
          className="fixed inset-0 z-[200] flex items-center justify-center bg-mirage-950/70 backdrop-blur-sm p-4 animate-in fade-in duration-150"
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full max-w-[350px] rounded-[1.5rem] bg-white dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 p-5 shadow-2xl flex flex-col gap-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-black text-base text-mirage-900 dark:text-mirage-50">
                {targetModalState.action.targetEffect === "heal"
                  ? "選擇治療目標"
                  : targetModalState.action.targetEffect === "temp_hp"
                  ? "選擇賦予臨時生命目標"
                  : "選擇傷害目標"}
              </h3>
              <button
                onClick={() => setTargetModalState(null)}
                className="text-mirage-400 hover:text-mirage-900 dark:hover:text-white outline-none"
              >
                <Cross2Icon className="size-4" />
              </button>
            </div>

            <div className="flex items-center justify-between bg-mirage-50 dark:bg-mirage-900 rounded-2xl p-3 border border-mirage-200 dark:border-mirage-800">
              <div className="flex flex-col">
                <span className="text-xs font-bold text-mirage-500">實際套用點數</span>
                <button
                  type="button"
                  onClick={() =>
                    setTargetModalState(prev => (prev ? { ...prev, useHalf: !prev.useHalf } : null))
                  }
                  className={cn(
                    "mt-1 px-2.5 py-0.5 rounded-full text-[11px] font-black border w-fit outline-none transition-colors",
                    targetModalState.useHalf
                      ? "bg-amber-500/20 border-amber-400 text-amber-400"
                      : "bg-white dark:bg-mirage-950 border-mirage-200 dark:border-mirage-700 text-mirage-400"
                  )}
                >
                  {targetModalState.useHalf ? "已切換半額" : "切換半額"}
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setTargetModalState(prev =>
                      prev ? { ...prev, amount: Math.max(0, prev.amount - 1) } : null
                    )
                  }
                  className="w-7 h-7 rounded-full bg-white dark:bg-mirage-800 font-bold text-sm outline-none"
                >
                  -
                </button>
                <span className="text-2xl font-black text-emerald-500 w-10 text-center">
                  {targetModalState.useHalf
                    ? Math.floor(targetModalState.amount / 2)
                    : targetModalState.amount}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setTargetModalState(prev =>
                      prev ? { ...prev, amount: prev.amount + 1 } : null
                    )
                  }
                  className="w-7 h-7 rounded-full bg-white dark:bg-mirage-800 font-bold text-sm outline-none"
                >
                  +
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1.5 max-h-52 overflow-y-auto editor-scrollbar">
              {targetModalState.partyTokens.map(pt => {
                const checked = targetModalState.selectedIds.has(pt.id);
                return (
                  <label
                    key={pt.id}
                    className={cn(
                      "flex items-center justify-between p-2.5 rounded-xl border cursor-pointer transition-colors",
                      checked
                        ? "bg-[#bb99ff]/15 border-[#bb99ff]"
                        : "bg-mirage-50 dark:bg-mirage-900 border-transparent"
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() => {
                          setTargetModalState(prev => {
                            if (!prev) return null;
                            const next = new Set(prev.selectedIds);
                            if (next.has(pt.id)) next.delete(pt.id);
                            else next.add(pt.id);
                            return { ...prev, selectedIds: next };
                          });
                        }}
                      />
                      <span className="text-xs font-bold truncate">{pt.name}</span>
                    </div>
                    <span className="text-[11px] font-mono font-bold text-mirage-500 shrink-0">
                      HP {pt.hp}/{pt.maxHp}
                      {pt.tempHp > 0 ? ` (+${pt.tempHp})` : ""}
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-mirage-100 dark:border-mirage-800">
              <Button
                variant="ghost"
                className="rounded-full text-xs font-bold h-8 px-4"
                onClick={() => setTargetModalState(null)}
              >
                取消
              </Button>
              <Button
                style={{ backgroundColor: "#bb99ff", color: "#0f172a" }}
                className="rounded-full text-xs font-black h-8 px-6 border-none"
                disabled={targetModalState.selectedIds.size === 0}
                onClick={handleApplyTargetEffect}
              >
                套用至 {targetModalState.selectedIds.size} 名目標
              </Button>
            </div>
          </div>
        </div>
      )}
      {/* Multi-Form Switch Selection Modal */}
      {formPickerAction && (
        <div
          onClick={() => setFormPickerAction(null)}
          className="fixed inset-0 z-[210] flex items-center justify-center bg-mirage-950/70 backdrop-blur-sm p-4 animate-in fade-in duration-150"
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full max-w-[330px] rounded-[1.5rem] bg-white dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 p-5 shadow-2xl flex flex-col gap-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MorphIcon className="size-4 text-[#bb99ff]" />
                <h3 className="font-black text-base text-mirage-900 dark:text-mirage-50">
                  選擇變身型態
                </h3>
              </div>
              <button
                onClick={() => setFormPickerAction(null)}
                className="text-mirage-400 hover:text-mirage-900 dark:hover:text-white outline-none"
              >
                <Cross2Icon className="size-4" />
              </button>
            </div>

            <div className="flex flex-col gap-2 max-h-64 overflow-y-auto editor-scrollbar">
              {getActionForms(formPickerAction).map((fCfg, idx) => {
                const isCurrent =
                  formPickerAction.isFormActive &&
                  (formPickerAction.activeFormId === fCfg.id ||
                    (!formPickerAction.activeFormId && idx === 0));
                return (
                  <button
                    key={fCfg.id || idx}
                    type="button"
                    onClick={() => applyFormSelection(formPickerAction, fCfg)}
                    className={cn(
                      "flex items-center gap-3 p-2.5 rounded-2xl border text-left transition-all outline-none",
                      isCurrent
                        ? "bg-[#bb99ff]/20 border-[#bb99ff]"
                        : "bg-mirage-50 dark:bg-mirage-900 border-transparent hover:border-[#bb99ff]/50"
                    )}
                  >
                    {fCfg.tokenImageUrl ? (
                      <img
                        src={fCfg.tokenImageUrl}
                        alt={fCfg.formName}
                        className="w-9 h-9 rounded-full object-cover border border-[#bb99ff]/50 shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-purple-500/20 text-purple-400 flex items-center justify-center shrink-0">
                        <MorphIcon className="size-4" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-black truncate">{fCfg.formName}</div>
                      <div className="text-[11px] font-bold text-mirage-400 flex items-center gap-2">
                        {fCfg.acMode && fCfg.acMode !== "none" && <span>AC {fCfg.acValue}</span>}
                        {fCfg.tempHp ? <span>臨時 +{fCfg.tempHp}</span> : null}
                        {fCfg.darkvision ? <span>黑暗 {fCfg.darkvision} 呎</span> : null}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {formPickerAction.isFormActive && (
              <Button
                variant="outline"
                className="w-full rounded-full text-xs font-black h-9 border-rose-500/40 text-rose-500 hover:bg-rose-500/10"
                onClick={() => applyFormSelection(formPickerAction, null)}
              >
                解除目前型態並還原
              </Button>
            )}
          </div>
        </div>
      )}
      {/* Tag Order Modal (Excludes "基礎") */}
      {isEditingTagOrder && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-mirage-950/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-[320px] max-h-[80vh] flex flex-col bg-mirage-50 dark:bg-mirage-950 shadow-2xl rounded-[1.5rem] animate-in zoom-in-95 border border-mirage-200 dark:border-mirage-800 overflow-hidden">
            <div className="p-4 border-b border-mirage-200 dark:border-mirage-800 bg-mirage-50/95 dark:bg-mirage-950/95 backdrop-blur-md z-10">
              <h3 className="text-lg font-black text-mirage-900 dark:text-mirage-50">
                調整分類順序
              </h3>
              <p className="text-xs font-bold text-mirage-500 mt-1">
                拖曳以上下調整顯示順序
              </p>
            </div>
            <div className="flex-1 overflow-y-auto p-4 [&::-webkit-scrollbar]:hidden">
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleTagDragEnd}
              >
                <SortableContext items={nonBasicTags} strategy={verticalListSortingStrategy}>
                  {nonBasicTags.map(tag => (
                    <SortableTagItem key={tag} tag={tag} />
                  ))}
                </SortableContext>
              </DndContext>
            </div>
            <div className="p-3 border-t border-mirage-200 dark:border-mirage-800 flex justify-end bg-mirage-50/95 dark:bg-mirage-950/95 backdrop-blur-md">
              <Button
                style={{ backgroundColor: "#bb99ff", color: "#0f172a" }}
                className="rounded-full font-bold text-xs h-8 px-6 hover:opacity-80 transition-opacity border-none"
                onClick={() => {
                  playClickSound();
                  setIsEditingTagOrder(false);
                }}
              >
                完成
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}