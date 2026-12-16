// File: src/characterSheet/tabs/ActionsTab.tsx
import React, { useState, useEffect, useRef } from "react";
import OBR from "@owlbear-rodeo/sdk";
import { useTokenState, useTokenDispatch } from "../TokenContext";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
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
import { DEFAULT_ACTIONS } from "@/metadataHelpers/itemMetadataHelpers";
import {
  playClickSound,
  playChangingSound,
  SortableActionItem,
  computeEffectiveStats,
  openActionWorkshopModal,
  getActionForms,
  MorphIcon,
  readShardedMetadataArray,
  saveCompactMetadataArray,
  extractLinkedStatuses,
  analyzeConditionImpacts
} from "../SheetComponents";
import { getPluginId, PLUGIN_METADATA_ID } from "@/getPluginId";
import {
  ACTIONS_METADATA_ID,
  DELETED_DEFAULTS_METADATA_ID,
  ACTION_ORDER_METADATA_ID,
  TAG_ORDER_METADATA_ID,
  TEMP_HEALTH_METADATA_ID
} from "@/metadataHelpers/itemMetadataIds";
import { CustomAction, FormSwitchConfig } from "@/metadataHelpers/TokenType";

const QUICK_ACTION_TYPE_FILTERS = [
  { id: "all", label: "全部", dot: "bg-[#bb99ff]", activeClass: "bg-[#bb99ff] text-slate-950 shadow-sm" },
  { id: "action", label: "主要", dot: "bg-emerald-400", activeClass: "bg-emerald-500/25 text-emerald-300 shadow-sm" },
  { id: "bonus_action", label: "附贈", dot: "bg-orange-400", activeClass: "bg-orange-500/25 text-orange-300 shadow-sm" },
  { id: "reaction", label: "反應", dot: "bg-purple-400", activeClass: "bg-purple-500/25 text-purple-300 shadow-sm" },
  { id: "feature", label: "特性", dot: "bg-cyan-400", activeClass: "bg-cyan-500/25 text-cyan-300 shadow-sm" },
  { id: "free_action", label: "物品", dot: "bg-amber-400", activeClass: "bg-amber-500/25 text-amber-300 shadow-sm" }
];

function evaluateFormTempHp(form: FormSwitchConfig, level: number): number {
  const mode = form.tempHpMode || "fixed";
  if (mode === "level_mult") {
    return Math.max(0, Math.floor((level || 1) * (Number(form.tempHpMult) || 1)));
  }
  if (mode === "dice") {
    const raw = (form.tempHpDice || "1d8").replace(/\s+/g, "").toLowerCase();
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
  return Math.max(0, Number(form.tempHp) || 0);
}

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

export default function ActionsTab() {
  const { token, role, isReadOnly, profBonus, viewMode, campaignSettings, syncGroupId } = useTokenState();
  const {
    updateTokenData,
    updateMultipleTokenData,
    updateTokenArrayItem,
    deleteTokenArrayItem,
    syncToGroup
  } = useTokenDispatch() as any;

  const [selectedTag, setSelectedTag] = useState<string>("all");
  const [selectedType, setSelectedType] = useState<string>("all");
  const [editingTagTitle, setEditingTagTitle] = useState<{ old: string; new: string } | null>(null);
  const [collapsedTags, setCollapsedTags] = useState<Record<string, boolean>>({ 基礎: true });
  const [isEditingTagOrder, setIsEditingTagOrder] = useState(false);
  const [formPickerAction, setFormPickerAction] = useState<CustomAction | null>(null);

  const marqueeRef = useRef<HTMLDivElement | null>(null);
  const isMarqueeHoverRef = useRef<boolean>(false);
  const scrollPosRef = useRef<number>(0);
  const scrollDirRef = useRef<1 | -1>(1);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const canCastEmbers = role === "GM" || campaignSettings.allowPlayerEmbers;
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

  const allActionTabActions = displayActions.filter(a =>
    ["action", "bonus_action", "reaction", "free_action", "feature"].includes(a.type)
  );

  const linkedStatuses = extractLinkedStatuses(token.item);
  const conditionImpacts = analyzeConditionImpacts(linkedStatuses);

  const effectiveStats = computeEffectiveStats(
    token.abilities,
    token.armorClass,
    allActionTabActions,
    token.spells || [],
    Number(rawMetadata.exhaustion) || 0,
    conditionImpacts.conditionIds,
    linkedStatuses
  );

  // Filter hidden actions out for players
  const isPlayerView = role !== "GM" || isReadOnly;
  const visibleActionsPool = isPlayerView
    ? allActionTabActions.filter(a => {
        if (a.isHidden) return false;
        if (a.tag !== "基礎" && hiddenTags.includes(a.tag || "一般")) return false;
        return true;
      })
    : allActionTabActions;

  const nonBasicTags = Array.from(
    new Set(visibleActionsPool.map(a => a.tag || "一般").filter(t => t !== "基礎"))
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

  const hasBasicActions = visibleActionsPool.some(a => (a.tag || "") === "基礎");

  useEffect(() => {
    if (selectedTag !== "all" && !nonBasicTags.includes(selectedTag)) {
      setSelectedTag("all");
    }
  }, [selectedTag, nonBasicTags]);

  useEffect(() => {
    if (selectedTag !== "all") return;
    let rafId: number;
    let lastTime = 0;

    const handleBlur = () => {
      isMarqueeHoverRef.current = false;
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

      const el = marqueeRef.current;
      if (el) {
        if (!isMarqueeHoverRef.current) {
          const maxScroll = el.scrollWidth - el.clientWidth;
          if (maxScroll > 2) {
            scrollPosRef.current += scrollDirRef.current * (dt * 0.026);
            if (scrollPosRef.current >= maxScroll) {
              scrollPosRef.current = maxScroll;
              scrollDirRef.current = -1;
            } else if (scrollPosRef.current <= 0) {
              scrollPosRef.current = 0;
              scrollDirRef.current = 1;
            }
            el.scrollLeft = scrollPosRef.current;
          }
        } else {
          scrollPosRef.current = el.scrollLeft;
        }
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("blur", handleBlur);
    };
  }, [selectedTag, nonBasicTags.length]);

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
  }, [nonBasicTags.length]);

  // Single active form mutual exclusion using compact sharded storage
  const applyFormSelection = async (act: CustomAction, chosenForm: FormSwitchConfig | null) => {
    playChangingSound();
    const actionsKey = getPluginId("actions");

    await OBR.scene.items.updateItems([token.item.id], items => {
      if (items.length === 0) return;
      const item = items[0] as any;
      const meta = (item.metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};
      const fullList = readShardedMetadataArray<CustomAction>(item.metadata, actionsKey);

      if (chosenForm) {
        if (!meta.formImageBackup) {
          meta.formImageBackup = {
            image: item.image ? { ...item.image } : undefined,
            grid: item.grid ? { ...item.grid } : undefined,
            scale: item.scale ? { ...item.scale } : { x: 1, y: 1 },
            clearTempHpOnExit: chosenForm.clearTempHpOnExit !== false
          };
        } else {
          meta.formImageBackup.clearTempHpOnExit = chosenForm.clearTempHpOnExit !== false;
        }

        const gainedTempHp = evaluateFormTempHp(chosenForm, token.level || 1);
        if (gainedTempHp > 0) {
          const prevTemp = Number(meta[TEMP_HEALTH_METADATA_ID]) || 0;
          if (gainedTempHp >= prevTemp) {
            meta[TEMP_HEALTH_METADATA_ID] = gainedTempHp;
            meta.tempHpSource = chosenForm.formName || act.name;
          }
        }

        if (chosenForm.tokenImageData) {
          item.image = { ...chosenForm.tokenImageData };
          if (chosenForm.tokenGridData) {
            item.grid = { ...chosenForm.tokenGridData };
          }
        } else if (meta.formImageBackup?.image) {
          item.image = { ...meta.formImageBackup.image };
          if (meta.formImageBackup.grid) {
            item.grid = { ...meta.formImageBackup.grid };
          }
        }

        const baseScale = meta.formImageBackup?.scale || { x: 1, y: 1 };
        if (chosenForm.tokenScale && chosenForm.tokenScale > 0) {
          item.scale = {
            x: baseScale.x * chosenForm.tokenScale,
            y: baseScale.y * chosenForm.tokenScale
          };
        } else {
          item.scale = { ...baseScale };
        }

        let foundTarget = false;
        const nextArr = fullList.map(entry => {
          if (entry.id === act.id) {
            foundTarget = true;
            return {
              ...entry,
              isFormActive: true,
              activeFormId: chosenForm.id || ""
            };
          }
          if (entry.isFormActive) {
            return { ...entry, isFormActive: false, activeFormId: "" };
          }
          return entry;
        });

        if (!foundTarget) {
          nextArr.push({
            ...act,
            isFormActive: true,
            activeFormId: chosenForm.id || ""
          });
        }
        saveCompactMetadataArray(item.metadata, actionsKey, nextArr);
      } else {
        if (meta.formImageBackup) {
          if (meta.formImageBackup.image) item.image = { ...meta.formImageBackup.image };
          if (meta.formImageBackup.grid) item.grid = { ...meta.formImageBackup.grid };
          if (meta.formImageBackup.scale) item.scale = { ...meta.formImageBackup.scale };
          if (meta.formImageBackup.clearTempHpOnExit !== false) {
            meta[TEMP_HEALTH_METADATA_ID] = 0;
            delete meta.tempHpSource;
          }
          delete meta.formImageBackup;
        }

        const nextArr = fullList.map(entry => {
          if (entry.id === act.id || entry.isFormActive) {
            return { ...entry, isFormActive: false, activeFormId: "" };
          }
          return entry;
        });
        saveCompactMetadataArray(item.metadata, actionsKey, nextArr);
      }

      item.metadata[PLUGIN_METADATA_ID] = meta;
    });

    setFormPickerAction(null);
  };

  const handleToggleFormSwitch = async (act: CustomAction) => {
    const forms = getActionForms(act);
    if (forms.length === 0) return;

    if (forms.length === 1) {
      if (act.isFormActive) await applyFormSelection(act, null);
      else await applyFormSelection(act, forms[0]);
      return;
    }

    setFormPickerAction(act);
  };

  // Toggle visibility of a single action and propagate to sibling tokens in the same sync group
  const handleToggleActionHidden = async (act: CustomAction) => {
    const nextHidden = !act.isHidden;
    const tag = act.tag || "一般";

    if (!nextHidden && hiddenTags.includes(tag)) {
      await updateTokenData(
        "hiddenTags",
        hiddenTags.filter(t => t !== tag)
      );
    }

    await updateTokenArrayItem(ACTIONS_METADATA_ID, act.id, {
      ...act,
      isHidden: nextHidden
    });

    if (role === "GM" && syncGroupId && syncToGroup) {
      const actionsKey = getPluginId("actions");
      await syncToGroup((peerItem: any) => {
        const peerMeta = (peerItem.metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};
        if (!nextHidden && Array.isArray(peerMeta.hiddenTags)) {
          peerMeta.hiddenTags = peerMeta.hiddenTags.filter((t: string) => t !== tag);
          peerItem.metadata[PLUGIN_METADATA_ID] = peerMeta;
        }
        const peerList = readShardedMetadataArray<CustomAction>(peerItem.metadata, actionsKey);
        let modified = false;
        const nextPeerList = peerList.map(entry => {
          if (entry.id === act.id || entry.name === act.name) {
            modified = true;
            return { ...entry, isHidden: nextHidden };
          }
          return entry;
        });
        if (modified) {
          saveCompactMetadataArray(peerItem.metadata, actionsKey, nextPeerList);
        }
      });
    }
  };

  // Category eye button controls batch hide/reveal using compact storage and syncs to group peers
  const toggleCategoryBatchVisibility = async (e: React.MouseEvent, tag: string) => {
    e.stopPropagation();
    const groupActs = allActionTabActions.filter(a => (a.tag || "一般") === tag);
    if (groupActs.length === 0) return;

    const allCurrentlyHidden = groupActs.every(a => Boolean(a.isHidden));
    const nextHiddenState = !allCurrentlyHidden;
    const actionsKey = getPluginId("actions");
    const groupIds = new Set(groupActs.map(a => a.id));

    const applyBatchToItem = (item: any, matchByTagOnly: boolean) => {
      const meta = (item.metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};
      const currentHiddenTags = Array.isArray(meta.hiddenTags) ? [...meta.hiddenTags] : [];
      meta.hiddenTags = currentHiddenTags.filter((t: string) => t !== tag);
      item.metadata[PLUGIN_METADATA_ID] = meta;

      const fullList = readShardedMetadataArray<CustomAction>(item.metadata, actionsKey);
      const nextList = fullList.map(entry => {
        const matches = matchByTagOnly
          ? (entry.tag || "一般") === tag
          : groupIds.has(entry.id);
        return matches ? { ...entry, isHidden: nextHiddenState } : entry;
      });
      saveCompactMetadataArray(item.metadata, actionsKey, nextList);
    };

    await OBR.scene.items.updateItems([token.item.id], items => {
      if (items.length === 0) return;
      applyBatchToItem(items[0], false);
    });

    if (role === "GM" && syncGroupId && syncToGroup) {
      await syncToGroup((peerItem: any) => {
        applyBatchToItem(peerItem, true);
      });
    }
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

  const handleDeleteAction = async (id: string) => {
    const targetAct = allActionTabActions.find(a => a.id === id);
    if (targetAct?.isFormActive) {
      await applyFormSelection(targetAct, null);
    }
    if (id.startsWith("basic-")) {
      updateTokenData(DELETED_DEFAULTS_METADATA_ID, [...token.deletedDefaults, id]);
    } else {
      deleteTokenArrayItem(ACTIONS_METADATA_ID, id);
    }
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

        // Streamlined flat action list for player readonly view without tag clutter or default basic actions
  const readonlyFilteredActions = isReadOnly
    ? visibleActionsPool.filter((a) => {
        if ((a.tag || "") === "基礎" || a.id.startsWith("basic-")) return false;
        if (selectedType !== "all" && a.type !== selectedType) return false;
        return true;
      })
    : [];

  return (
    <div className="flex flex-col gap-3 pb-20 relative">
      <div className="flex flex-col gap-2 z-20 sticky top-0 bg-mirage-50/95 dark:bg-mirage-950/95 backdrop-blur-md py-2 border-b border-mirage-200 dark:border-mirage-800">
        {!isReadOnly && (
          <div className="flex items-center gap-2">
            <div
              ref={marqueeRef}
              onMouseEnter={() => {
                isMarqueeHoverRef.current = true;
              }}
              onMouseLeave={() => {
                isMarqueeHoverRef.current = false;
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
                  "px-3 py-1 rounded-full text-xs font-black shrink-0 border transition-all outline-none",
                  selectedTag === "all"
                    ? "bg-[#bb99ff] text-slate-950 border-[#bb99ff] shadow-sm"
                    : "bg-white dark:bg-mirage-900 text-mirage-500 border-mirage-200 dark:border-mirage-800 hover:text-mirage-900 dark:hover:text-white"
                )}
              >
                全部
              </button>

              {nonBasicTags.map((tag) => {
                const active = selectedTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setSelectedTag((prev) => (prev === tag ? "all" : tag));
                      setCollapsedTags((p) => ({ ...p, [tag]: false }));
                    }}
                    className={cn(
                      "px-3 py-1 rounded-full text-xs font-bold shrink-0 border transition-all outline-none",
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

            <div className="flex items-center gap-1.5 shrink-0 pl-1">
              <Button
                variant="outline"
                className="h-8 w-8 rounded-full p-0 border-mirage-300 dark:border-mirage-700 bg-white/50 dark:bg-mirage-900/50 hover:bg-mirage-100 shadow-sm outline-none shrink-0"
                onClick={() => {
                  playClickSound();
                  setIsEditingTagOrder(true);
                }}
                aria-label="調整分類順序"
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
                    mode: "library",
                  })
                }
                aria-label="開啟動作與能力設定工坊"
              >
                <PlusIcon className="size-4" />
              </Button>
            </div>
          </div>
        )}

        {/* Full-width segmented action type track */}
        <div className="grid grid-cols-6 gap-0.5 bg-white dark:bg-mirage-900 p-1 rounded-full border border-mirage-200 dark:border-mirage-800 shadow-sm">
          {QUICK_ACTION_TYPE_FILTERS.map((tf) => {
            const active = selectedType === tf.id;
            return (
              <button
                key={tf.id}
                type="button"
                onClick={() => {
                  playClickSound();
                  setSelectedType((prev) => (prev === tf.id && tf.id !== "all" ? "all" : tf.id));
                }}
                className={cn(
                  "h-7 rounded-full text-[11px] font-bold transition-all outline-none flex items-center justify-center gap-1",
                  active
                    ? tf.activeClass
                    : "text-mirage-500 hover:text-mirage-900 dark:hover:text-mirage-100"
                )}
              >
                {!active && tf.id !== "all" && (
                  <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", tf.dot)} />
                )}
                <span>{tf.label}</span>
              </button>
            );
          })}
        </div>
      </div>
      {!isReadOnly && conditionImpacts.incapacitatedReasons.length > 0 && (
        <div className="px-3.5 py-2 rounded-2xl bg-rose-500/15 border border-rose-400/45 text-rose-500 dark:text-rose-300 text-[11px] font-black">
          受 {conditionImpacts.incapacitatedReasons.join("、")} 影響陷入失能，目前無法執行動作、附贈動作與反應
        </div>
      )}

      {!isReadOnly && conditionImpacts.hasBless && (
        <div className="px-3.5 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-600 dark:text-emerald-300 text-[11px] font-black text-center">
          祝福生效中：攻擊檢定可額外加 1d4
        </div>
      )}
      {/* Player Readonly View: Direct Flat Cards Without Sub-Category Accordions */}
      {isReadOnly ? (
        readonlyFilteredActions.length === 0 ? (
          <div className="py-10 text-center text-xs font-bold text-mirage-400 bg-white/40 dark:bg-mirage-900/30 rounded-2xl border border-dashed border-mirage-200 dark:border-mirage-800">
            尚待觀察此目標的行動模式
          </div>
        ) : (
          <div
            className={cn(
              viewMode === "grid" ? "grid grid-cols-2 gap-3" : "flex flex-col gap-3"
            )}
          >
            {readonlyFilteredActions.map((act: CustomAction, index: number) => (
              <SortableActionItem
                key={act.id || `ro-act-${index}`}
                act={act}
                viewMode={viewMode}
                isReadOnly={true}
                onEdit={() => {}}
                onDelete={() => {}}
                onUpdate={() => {}}
                passiveTotals={effectiveStats.passiveTotals}
                profBonus={profBonus}
                charLevel={token.level || 1}
                tokenAbilities={effectiveStats.effectiveAbilities}
                role={role}
                canCastEmbers={canCastEmbers}
              />
            ))}
          </div>
        )
      ) : (
        /* Full Editable View: Category Accordions */
        groupsToRender.map((groupKey) => {
          const isBasicGroup = groupKey === "基礎";
          const groupActions = visibleActionsPool.filter((a) => {
            if ((a.tag || "一般") !== groupKey) return false;
            if (selectedType !== "all" && a.type !== selectedType) return false;
            return true;
          });

          if (groupActions.length === 0) return null;

          const allHiddenInGroup = groupActions.every((a) => Boolean(a.isHidden));
          const someHiddenInGroup = groupActions.some((a) => Boolean(a.isHidden));
          const visibleCountInGroup = groupActions.filter((a) => !a.isHidden).length;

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
                  setCollapsedTags((p) => ({ ...p, [groupKey]: !p[groupKey] }));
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
                    <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                      <Input
                        value={editingTagTitle.new}
                        onChange={(e) =>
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
                    <div className="flex items-center gap-2">
                      <h3 className="text-[15px] font-bold text-mirage-900 dark:text-mirage-50">
                        {groupKey}
                      </h3>
                      {role === "GM" && !isBasicGroup && (
                        <button
                          onClick={(e) => {
                            playClickSound();
                            toggleCategoryBatchVisibility(e, groupKey);
                          }}
                          aria-label={allHiddenInGroup ? "顯示整組分類" : "隱藏整組分類"}
                          className={cn(
                            "inline-flex items-center gap-1 px-2 py-1 rounded-full border transition-all shadow-sm outline-none shrink-0 text-[10px] font-black",
                            allHiddenInGroup
                              ? "bg-mirage-100 dark:bg-mirage-800/80 text-mirage-400 border-mirage-200 dark:border-mirage-700"
                              : someHiddenInGroup
                              ? "bg-amber-500/15 text-amber-400 border-amber-500/40"
                              : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60"
                          )}
                        >
                          {allHiddenInGroup ? (
                            <EyeClosedIcon className="size-3.5" />
                          ) : (
                            <EyeOpenIcon className="size-3.5" />
                          )}
                          {someHiddenInGroup && !allHiddenInGroup && (
                            <span>
                              {visibleCountInGroup}/{groupActions.length}
                            </span>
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
                        onClick={(e) => {
                          e.stopPropagation();
                          openActionWorkshopModal(token.item.id, {
                            defaultTag: groupKey,
                            mode: "manage",
                          });
                        }}
                        className="p-1.5 text-mirage-400 hover:text-primary bg-white dark:bg-mirage-950 rounded-full mr-1 shadow-sm"
                      >
                        <PlusIcon className="size-4" />
                      </button>
                      <button
                        onClick={(e) => {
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
                  onDragEnd={(e) => handleDragEnd(e, groupKey, groupActions)}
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
                              mode: "manage",
                            })
                          }
                          onDelete={handleDeleteAction}
                          onUpdate={handleUpdateSingleAction}
                          onToggleHidden={handleToggleActionHidden}
                          onToggleFormSwitch={handleToggleFormSwitch}
                          passiveTotals={effectiveStats.passiveTotals}
                          profBonus={profBonus}
                          charLevel={token.level || 1}
                          tokenAbilities={effectiveStats.effectiveAbilities}
                          role={role}
                          canCastEmbers={canCastEmbers}
                        />
                      ))}
                    </div>
                  </SortableContext>
                </DndContext>
              )}
            </div>
          );
        })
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

      {/* Tag Order Modal */}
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