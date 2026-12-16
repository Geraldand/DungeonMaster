// File: src/characterSheet/tabs/InventoryTab.tsx
import React, { useState, useEffect, useRef } from "react";
import OBR from "@owlbear-rodeo/sdk";
import { useTokenState, useTokenDispatch } from "../TokenContext";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createPortal } from "react-dom";
import { RichTextRenderer, stripRichTextFormatting } from "../RichTextSystem";
import { openRichTextEditorModal, RichTextEditTrigger } from "../RichTextEditorModal";
import { getCarryCapacityMultiplier } from "@/constants/dndSettings";
import {
  PlusIcon,
  Pencil1Icon,
  TrashIcon,
  ChevronDownIcon,
  UploadIcon,
  DownloadIcon,
  Cross2Icon,
  ImageIcon,
  CheckIcon,
  QuestionMarkCircledIcon
} from "@radix-ui/react-icons";
import { cn } from "@/lib/utils";
import { InventoryItem, Currency } from "@/metadataHelpers/TokenType";
import {
  playClickSound,
  SyncInput,
  INVENTORY_CATEGORIES,
  readShardedMetadataArray,
  saveCompactMetadataArray,
  SparklesStarIcon,
  FloatingHoverCard
} from "../SheetComponents";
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
  rectSortingStrategy,
  useSortable
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { getPluginId, PLUGIN_METADATA_ID } from "@/getPluginId";
import { parseItems } from "../../metadataHelpers/itemMetadataHelpers";
import { getName } from "../../metadataHelpers/nameHelpers";
import {
  CroppedImage,
  ImageCropper,
  LightboxOverlay,
  AdaptiveItemDetailHeader,
  DEFAULT_IMAGE_CROP,
  compressImageFile
} from "../ImageCropper";

const RARITY_COLORS: Record<string, string> = {
  none: "text-mirage-900 dark:text-mirage-50",
  common: "text-slate-600 dark:text-slate-300",
  uncommon: "text-emerald-600 dark:text-emerald-400",
  rare: "text-sky-600 dark:text-sky-400",
  very_rare: "text-purple-600 dark:text-purple-400",
  legendary: "text-amber-500 dark:text-amber-400",
  artifact: "text-rose-600 dark:text-rose-500"
};

const RARITY_LABELS: Record<string, string> = {
  none: "一般",
  common: "普通",
  uncommon: "非凡",
  rare: "稀有",
  very_rare: "極稀有",
  legendary: "傳說",
  artifact: "神器"
};

// Compact portal icon for extradimensional space containers
const PocketSpaceIcon = ({ className = "size-3" }: { className?: string }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <ellipse cx="12" cy="12" rx="9" ry="5" />
    <ellipse cx="12" cy="12" rx="4" ry="9" />
  </svg>
);

const SortableInventoryItem = React.memo(function SortableInventoryItem({
  item,
  isReadOnly,
  isInExtradimensional,
  onInspect,
  onEdit,
  onDelete,
  onTransfer,
  onToggleAttuned
}: any) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id
  });
  const [confirmDelete, setConfirmDelete] = useState(false);

  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition: isDragging ? undefined : transition,
    zIndex: isDragging ? 50 : 1
  };
  const nameColor = item.rarity
    ? RARITY_COLORS[item.rarity] || RARITY_COLORS.none
    : RARITY_COLORS.none;
  const isNewItem = Boolean(item.addedAt && Date.now() - item.addedAt < 60000);
  const weightExempt = Boolean(isInExtradimensional || item.isExtradimensional);
  const showAttunePill = Boolean(
    item.requiresAttunement || item.isAttuned || (item.description || "").includes("需同調")
  );

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...(!isReadOnly ? { ...attributes, ...listeners } : {})}
      onClick={() => {
        if (!isDragging) {
          onInspect(item);
        }
      }}
      className={cn(
        "group/row relative flex items-center gap-2.5 p-2.5 rounded-2xl border bg-white dark:bg-mirage-900/50 shadow-sm cursor-pointer select-none",
        isDragging
          ? "border-[#bb99ff] ring-2 ring-[#bb99ff] shadow-[0_0_18px_rgba(187,153,255,0.45)] opacity-95"
          : item.isAttuned
          ? "border-[#bb99ff]/55 dark:border-[#bb99ff]/45 transition-colors"
          : "border-mirage-200/70 dark:border-mirage-800/60 hover:border-mirage-300 dark:hover:border-mirage-700 transition-colors"
      )}
    >
      {item.imageUrl && (
        <CroppedImage
          src={item.imageUrl}
          alt={item.name}
          crop={item.imageCrop}
          objectFit="contain"
          containerClassName="w-11 h-11 rounded-xl shrink-0"
        />
      )}

      <div className="flex flex-col min-w-0 flex-1">
        <div className="flex items-center gap-1.5 min-w-0">
          {isNewItem && (
            <span
              className="w-2 h-2 rounded-full bg-yellow-400 shadow-[0_0_8px_rgba(250,204,21,0.8)] animate-pulse shrink-0"
              title="新物品"
            />
          )}
          <span className={cn("font-black text-[15px] truncate", nameColor)}>{item.name}</span>
          <span className="text-xs font-mono font-bold text-mirage-400 shrink-0">
            x{item.quantity}
          </span>
        </div>

        <div className="flex items-center flex-wrap gap-1.5 text-[11.5px] font-bold mt-0.5 text-mirage-500 dark:text-mirage-300">
          <span className="text-amber-600 dark:text-amber-400">
            {Number(item.cost || 0).toFixed(2)} GP
          </span>
          <span className="opacity-45">•</span>
          <span className={cn(weightExempt && "line-through opacity-55")} title={weightExempt ? "異次元收納免計負重" : undefined}>
            {item.weight || 0} lb
          </span>
          {showAttunePill && (
            <button
              type="button"
              disabled={isReadOnly}
              onPointerDown={e => e.stopPropagation()}
              onClick={e => {
                e.stopPropagation();
                onToggleAttuned(item);
              }}
              title={item.isAttuned ? "已同調，點擊解除" : "點擊進行同調"}
              className={cn(
                "inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-black border transition-colors outline-none",
                item.isAttuned
                  ? "bg-[#bb99ff]/20 border-[#bb99ff]/60 text-[#7c3aed] dark:text-[#d8b4fe]"
                  : "bg-mirage-100 dark:bg-mirage-800 border-transparent text-mirage-400 hover:text-[#bb99ff]"
              )}
            >
              <SparklesStarIcon className="size-2.5" />
              <span>{item.isAttuned ? "已同調" : "同調"}</span>
            </button>
          )}
        </div>

        {item.description && (
          <div className="mt-0.5 text-[12px] text-mirage-400 dark:text-mirage-400 truncate">
            {stripRichTextFormatting(item.description)}
          </div>
        )}
      </div>

      {!isReadOnly && (
        <div
          onPointerDown={e => e.stopPropagation()}
          onClick={e => e.stopPropagation()}
          className="absolute right-2 top-2 flex gap-0.5 opacity-0 group-hover/row:opacity-100 transition-opacity bg-white/95 dark:bg-[#1e2235]/95 backdrop-blur-sm px-1.5 py-0.5 rounded-full shadow-md border border-mirage-200 dark:border-white/15 z-10"
        >
          <button
            onClick={() => {
              playClickSound();
              onTransfer(item.id);
            }}
            className="p-1 rounded-full text-mirage-400 hover:text-emerald-400 outline-none"
            title="轉移物品"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="20 12 20 22 4 22 4 12" />
              <rect x="2" y="7" width="20" height="5" />
              <line x1="12" y1="22" x2="12" y2="7" />
              <path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z" />
              <path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z" />
            </svg>
          </button>
          <button
            onClick={() => {
              playClickSound();
              onEdit(item.id);
            }}
            className="p-1 rounded-full text-mirage-400 hover:text-primary outline-none"
            title="編輯物品"
          >
            <Pencil1Icon className="size-3.5" />
          </button>
          <button
            onClick={() => {
              playClickSound();
              if (confirmDelete) {
                onDelete(item.id);
              } else {
                setConfirmDelete(true);
                setTimeout(() => setConfirmDelete(false), 3000);
              }
            }}
            className={cn(
              "p-1 rounded-full outline-none transition-colors",
              confirmDelete ? "text-red-500" : "text-mirage-400 hover:text-red-500"
            )}
            title={confirmDelete ? "再按一次確認刪除" : "刪除物品"}
          >
            {confirmDelete ? <Cross2Icon className="size-3.5" /> : <TrashIcon className="size-3.5" />}
          </button>
        </div>
      )}
    </div>
  );
});

export default function InventoryTab() {
  const { token, isReadOnly, campaignSettings } = useTokenState();
  const { updateTokenData, updateTokenArrayItem, deleteTokenArrayItem } = useTokenDispatch() as any;

  const [addingItem, setAddingItem] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [inspectingItemId, setInspectingItemId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{ src: string; title?: string } | null>(null);

  const [collapsedTags, setCollapsedTags] = useState<Record<string, boolean>>({});
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  const [transferringItem, setTransferringItem] = useState<string | null>(null);
  const [transferTarget, setTransferTarget] = useState<string>("");
  const [transferQty, setTransferQty] = useState<number>(1);
  const [isProcessingTransfer, setIsProcessingTransfer] = useState<boolean>(false);
  const [availableTokens, setAvailableTokens] = useState<{ id: string; name: string; image: string }[]>([]);
  const [transferError, setTransferError] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const rawMeta = (token.item.metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};
  const inventory = token.inventory || [];
  const currency = token.currency || { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };
  const extradimensionalCategories: string[] = Array.isArray(rawMeta.extradimensionalCategories)
    ? rawMeta.extradimensionalCategories
    : [];
  const ignoreEncumbrance = Boolean((campaignSettings as any)?.ignoreEncumbrance);

  const itemToTransfer = transferringItem ? inventory.find(i => i.id === transferringItem) : null;
  const inspectingEntry = inspectingItemId
    ? inventory.find(i => i.id === inspectingItemId) || null
    : null;
  const inspectingCategoryLabel = inspectingEntry
    ? INVENTORY_CATEGORIES.find(c => c.id === inspectingEntry.category)?.name || "備用格"
    : "";

  useEffect(() => {
    if (inspectingItemId && !inspectingEntry) {
      setInspectingItemId(null);
    }
  }, [inspectingItemId, inspectingEntry]);

  useEffect(() => {
    if (transferringItem) {
      OBR.scene.items.getItems().then(items => {
        const parsedTokens = parseItems(items);
        const currentMeta = (token.item.metadata[PLUGIN_METADATA_ID] as any) || {};
        const currentCategory = currentMeta.sheetCategory || "uncategorized";

        const sameGroupTokens = parsedTokens.filter(t => {
          const targetMeta = (t.item.metadata[PLUGIN_METADATA_ID] as any) || {};
          const targetCategory = targetMeta.sheetCategory || "uncategorized";
          return targetCategory === currentCategory && t.item.id !== token.item.id;
        });

        const filtered = sameGroupTokens.map(t => ({
          id: t.item.id,
          name: getName(t.item),
          image: (t.item as any).image?.url || ""
        }));

        setAvailableTokens(filtered);
        setTransferTarget("");
        setTransferQty(1);
      });
    }
  }, [transferringItem, token, inventory]);

  const handleUpdateCurrency = (key: keyof Currency, value: number) => {
    updateTokenData("currency", { ...currency, [key]: Math.max(0, value) });
  };

  const handleSaveItem = (itemData: InventoryItem) => {
    playClickSound();
    const finalItem: InventoryItem = {
      ...itemData,
      id: itemData.id || Date.now().toString() + Math.random().toString(36).substring(2, 7)
    };
    updateTokenArrayItem("inventory", finalItem.id, finalItem);
    setAddingItem(null);
    setEditingId(null);
  };

  const handleToggleAttuned = (item: InventoryItem) => {
    if (isReadOnly) return;
    playClickSound();
    const nextAttuned = !item.isAttuned;
    updateTokenArrayItem("inventory", item.id, {
      ...item,
      requiresAttunement: item.requiresAttunement || nextAttuned,
      isAttuned: nextAttuned
    });
  };

  const handleToggleCategoryExtradimensional = (catId: string) => {
    if (isReadOnly || catId === "equipped") return;
    playClickSound();
    const exists = extradimensionalCategories.includes(catId);
    const next = exists
      ? extradimensionalCategories.filter(id => id !== catId)
      : [...extradimensionalCategories, catId];
    updateTokenData("extradimensionalCategories", next);
  };

  const handleDeleteItem = (id: string) => {
    deleteTokenArrayItem("inventory", id);
  };

  const handleImportInventory = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async event => {
      try {
        const json = JSON.parse(event.target?.result as string);
        if (Array.isArray(json)) {
          const newItems = json.map(i => ({
            ...i,
            id: Date.now().toString() + Math.random().toString(36).substring(2, 7)
          }));
          updateTokenData("inventory", [...inventory, ...newItems]);
        }
      } catch {
        // Ignore invalid JSON file
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleExportInventory = () => {
    playClickSound();
    const blob = new Blob([JSON.stringify(inventory, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(token.item as any).text?.plainText || token.item.name || "Character"}_Inventory.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const executeTransfer = async () => {
    if (!transferTarget || transferQty <= 0 || !itemToTransfer || isProcessingTransfer) return;
    playClickSound();
    setIsProcessingTransfer(true);

    try {
      const targetItemsRaw = await OBR.scene.items.getItems([transferTarget]);
      if (targetItemsRaw.length === 0) throw new Error("Target not found");

      const targetParsed = parseItems(targetItemsRaw)[0];
      const targetMeta = (targetParsed.item.metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};
      const targetExtraCats: string[] = Array.isArray(targetMeta.extradimensionalCategories)
        ? targetMeta.extradimensionalCategories
        : [];
      const targetInventory = targetParsed.inventory || [];
      const targetCurrency = targetParsed.currency || { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };

      if (!ignoreEncumbrance) {
        const coinWeight =
          (targetCurrency.cp +
            targetCurrency.sp +
            targetCurrency.ep +
            targetCurrency.gp +
            targetCurrency.pp) /
          50;
        const simulatedInventory = [...targetInventory];
        const existingIndex = simulatedInventory.findIndex(i => i.name === itemToTransfer.name);

        if (existingIndex !== -1) {
          simulatedInventory[existingIndex] = {
            ...simulatedInventory[existingIndex],
            quantity: simulatedInventory[existingIndex].quantity + transferQty
          };
        } else {
          simulatedInventory.push({ ...itemToTransfer, quantity: transferQty, isAttuned: false });
        }

        const newItemsWeight = simulatedInventory.reduce((acc, item) => {
          if (item.isExtradimensional || targetExtraCats.includes(item.category)) return acc;
          return acc + item.weight * item.quantity;
        }, 0);
        let newActiveContainersWeight = 0;
        INVENTORY_CATEGORIES.forEach(cat => {
          if (simulatedInventory.some(i => i.category === cat.id)) {
            newActiveContainersWeight += cat.weight || 0;
          }
        });

        const targetTraits = targetMeta.characterTraits || {};
        const targetMult = getCarryCapacityMultiplier(
          targetTraits.size,
          Boolean(targetTraits.powerfulBuild)
        );
        const targetMaxCapacity = Math.round((targetParsed.abilities?.str || 10) * 15 * targetMult);
        const newTotalWeight = coinWeight + newItemsWeight + newActiveContainersWeight;

        if (newTotalWeight > targetMaxCapacity) {
          setTransferError(
            `目標角色最大負重為 ${targetMaxCapacity} lb，此次轉移後會達到 ${newTotalWeight.toFixed(1)} lb，無法轉移。`
          );
          setIsProcessingTransfer(false);
          return;
        }
      }

      await OBR.scene.items.updateItems([transferTarget], items => {
        const target = items[0];
        const invKey = getPluginId("inventory");
        const tMeta = (target.metadata[PLUGIN_METADATA_ID] as any) || {};
        const shardedList = readShardedMetadataArray<InventoryItem>(target.metadata, invKey);
        const targetInvList: InventoryItem[] =
          shardedList.length > 0
            ? shardedList
            : Array.isArray(tMeta.inventory)
            ? [...tMeta.inventory]
            : [];

        const existingIdx = targetInvList.findIndex(i => i.name === itemToTransfer.name);
        if (existingIdx !== -1) {
          targetInvList[existingIdx] = {
            ...targetInvList[existingIdx],
            quantity: targetInvList[existingIdx].quantity + transferQty,
            addedAt: Date.now()
          };
        } else {
          targetInvList.push({
            ...itemToTransfer,
            id: Date.now().toString() + Math.random().toString(36).substring(2, 6),
            quantity: transferQty,
            isAttuned: false,
            addedAt: Date.now()
          });
        }

        saveCompactMetadataArray(target.metadata, invKey, targetInvList);
        if (tMeta.inventory) {
          delete tMeta.inventory;
          target.metadata[PLUGIN_METADATA_ID] = tMeta;
        }
      });

      const remainingQty = itemToTransfer.quantity - transferQty;
      if (remainingQty <= 0) {
        deleteTokenArrayItem("inventory", transferringItem);
      } else {
        updateTokenArrayItem("inventory", transferringItem, {
          ...itemToTransfer,
          quantity: remainingQty
        });
      }
      setTransferringItem(null);
    } catch {
      setTransferError("轉移失敗，找不到目標對象。");
    } finally {
      setIsProcessingTransfer(false);
    }
  };

  const handleConsolidateCurrency = () => {
    playClickSound();
    const totalCP =
      (currency.cp || 0) +
      (currency.sp || 0) * 10 +
      (currency.ep || 0) * 50 +
      (currency.gp || 0) * 100 +
      (currency.pp || 0) * 1000;

    const newGP = Math.floor(totalCP / 100);
    const remainderAfterGP = totalCP % 100;
    const newSP = Math.floor(remainderAfterGP / 10);
    const newCP = remainderAfterGP % 10;

    updateTokenData("currency", {
      cp: newCP,
      sp: newSP,
      ep: 0,
      gp: newGP,
      pp: 0
    });
  };

  const handleDragEnd = (event: DragEndEvent) => {
    if (isReadOnly) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = inventory.findIndex(i => i.id === active.id);
    const newIndex = inventory.findIndex(i => i.id === over.id);

    if (oldIndex !== -1 && newIndex !== -1) {
      const newInventory = [...inventory];
      const [moved] = newInventory.splice(oldIndex, 1);
      newInventory.splice(newIndex, 0, moved);
      updateTokenData("inventory", newInventory);
    }
  };

  const attunedItems = inventory.filter(i => Boolean(i.isAttuned));
  const attunedCount = attunedItems.length;

  const coinWeight = (currency.cp + currency.sp + currency.ep + currency.gp + currency.pp) / 50;
  const itemsWeight = inventory.reduce((acc, item) => {
    if (item.isExtradimensional || extradimensionalCategories.includes(item.category)) {
      return acc;
    }
    return acc + item.weight * item.quantity;
  }, 0);

  let activeContainersWeight = 0;
  INVENTORY_CATEGORIES.forEach(cat => {
    if (inventory.some(i => i.category === cat.id)) {
      activeContainersWeight += cat.weight || 0;
    }
  });

  const totalWeight = coinWeight + itemsWeight + activeContainersWeight;
  const traits = rawMeta.characterTraits || {};
  const carryMult = getCarryCapacityMultiplier(traits.size, Boolean(traits.powerfulBuild));
  const strScore = token.abilities.str || 10;
  const maxCapacity = Math.round(strScore * 15 * carryMult);
  const warningLimit = maxCapacity * 0.8;

  let weightColor = "text-emerald-600 dark:text-emerald-400";
  let barColor = "bg-emerald-500";
  let weightWarning = "";

  if (!ignoreEncumbrance) {
    if (totalWeight > maxCapacity) {
      weightColor = "text-red-600 dark:text-red-500";
      barColor = "bg-red-500";
      weightWarning = "超重無法移動";
    } else if (totalWeight > warningLimit) {
      weightColor = "text-orange-600 dark:text-orange-400";
      barColor = "bg-orange-500";
      weightWarning = "接近上限";
    }
  }

  const totalGP =
    currency.cp / 100 +
    currency.sp / 10 +
    currency.ep / 2 +
    currency.gp +
    currency.pp * 10;

  const renderCurrencyInput = (
    label: string,
    subLabel: string,
    key: keyof Currency,
    textColorClass: string
  ) => (
    <div className="flex flex-col items-center justify-center p-1.5 rounded-2xl bg-transparent border border-transparent transition-colors hover:bg-mirage-50/50 dark:hover:bg-mirage-800/30">
      <div className={cn("flex items-center gap-1 mb-1", textColorClass)}>
        <span className="text-[14px] font-black">{label}</span>
        <span className="text-[12px] font-bold opacity-70">{subLabel}</span>
      </div>
      <SyncInput
        isReadOnly={isReadOnly}
        type="number"
        value={currency[key] || 0}
        onSave={(val: any) => handleUpdateCurrency(key, Number(val))}
        className={cn(
          "w-full h-6 text-center text-[13px] font-bold bg-mirage-100/50 dark:bg-mirage-950/50 rounded-full border-none shadow-inner p-0 focus:ring-1 focus:ring-current outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none [-moz-appearance:textfield]",
          textColorClass
        )}
      />
    </div>
  );

  return (
    <div className="m-0 flex flex-col gap-4 pb-20 relative overflow-x-hidden">
      <div className="flex items-center justify-between z-20 sticky top-0 bg-mirage-50/95 dark:bg-mirage-950/95 backdrop-blur-md py-2 border-b border-mirage-200 dark:border-mirage-800">
        <Select
          value={categoryFilter}
          onValueChange={v => {
            playClickSound();
            setCategoryFilter(v);
          }}
        >
          <SelectTrigger className="w-[120px] h-9 bg-white dark:bg-mirage-900 rounded-full font-bold text-xs shadow-sm border border-mirage-200 dark:border-mirage-800">
            <SelectValue placeholder="所有物品" />
          </SelectTrigger>
          <SelectContent position="popper" sideOffset={4} className="z-[9999] rounded-2xl max-h-[160px] overflow-y-auto">
            <SelectItem value="all" className="rounded-xl">
              所有物品
            </SelectItem>
            {INVENTORY_CATEGORIES.map(cat => (
              <SelectItem key={cat.id} value={cat.id} className="rounded-xl">
                {cat.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {!isReadOnly && (
          <div className="flex items-center gap-2">
            <label
              onClick={() => playClickSound()}
              className="flex items-center justify-center w-8 h-8 bg-white/50 dark:bg-mirage-900/50 hover:bg-mirage-100 dark:hover:bg-mirage-800 text-mirage-600 dark:text-mirage-300 rounded-full cursor-pointer transition-colors shadow-sm outline-none border border-dashed border-mirage-300 dark:border-mirage-700"
              title="匯入背包 JSON"
            >
              <UploadIcon className="size-4" />
              <input type="file" accept=".json" className="hidden" onChange={handleImportInventory} />
            </label>
            <button
              onClick={handleExportInventory}
              className="flex items-center justify-center w-8 h-8 bg-white/50 dark:bg-mirage-900/50 hover:bg-mirage-100 dark:hover:bg-mirage-800 text-mirage-600 dark:text-mirage-300 rounded-full cursor-pointer transition-colors shadow-sm outline-none border border-dashed border-mirage-300 dark:border-mirage-700"
              title="匯出背包 JSON"
            >
              <DownloadIcon className="size-4" />
            </button>
            <Button
              variant="outline"
              className="h-9 rounded-full text-xs font-bold border-dashed border-mirage-300 dark:border-mirage-700 bg-white/50 dark:bg-mirage-900/50 hover:bg-mirage-100"
              onClick={() => {
                playClickSound();
                setAddingItem(addingItem ? null : "backpack");
              }}
            >
              <PlusIcon className="mr-1 size-3.5" /> 新增物品
            </Button>
          </div>
        )}
      </div>

      {/* Currency, Attunement & Weight Card */}
      <div className="flex flex-col gap-3 p-4 rounded-[1.5rem] border shadow-sm bg-white dark:bg-mirage-900/40 border-mirage-200 dark:border-mirage-800">
        <div className="grid grid-cols-3 gap-2">
          {renderCurrencyInput("金幣", "GP", "gp", "text-amber-600 dark:text-amber-400")}
          {renderCurrencyInput("銀幣", "SP", "sp", "text-slate-500 dark:text-slate-400")}
          {renderCurrencyInput("銅幣", "CP", "cp", "text-orange-600 dark:text-orange-400")}
          {renderCurrencyInput("白金幣", "PP", "pp", "text-sky-600 dark:text-sky-400")}
          {renderCurrencyInput("銀金幣", "EP", "ep", "text-indigo-500 dark:text-amber-300")}
          <div className="flex flex-col items-center justify-center p-1.5 rounded-2xl border border-transparent bg-transparent">
            <div className="flex items-center gap-1 mb-1">
              <span className="text-[14px] font-black text-mirage-700 dark:text-mirage-300">總額</span>
              <span className="text-[12px] font-bold opacity-70 text-amber-400">GP</span>
            </div>
            <div className="flex items-center gap-1 w-full">
              <div className="flex-1 h-6 flex items-center justify-center text-[13px] font-black text-mirage-900 dark:text-mirage-50 bg-mirage-100/50 dark:bg-mirage-950/50 rounded-full shadow-inner">
                {totalGP.toFixed(2)}
              </div>
              {!isReadOnly && (
                <button
                  onClick={handleConsolidateCurrency}
                  title="將所有貨幣整理為金幣"
                  className="w-6 h-6 flex items-center justify-center rounded-full bg-mirage-200 dark:bg-mirage-800 text-mirage-600 dark:text-mirage-300 hover:text-amber-500 transition-colors shadow-sm outline-none shrink-0"
                >
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                    <path d="M3 3v5h5" />
                    <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
                    <path d="M16 16h5v5" />
                  </svg>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Magic Attunement 3-Slot Strip */}
        <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-mirage-100 dark:border-mirage-800/50 px-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <SparklesStarIcon
              className={cn(
                "size-3.5 shrink-0",
                attunedCount > 3 ? "text-rose-400" : "text-[#bb99ff]"
              )}
            />
            <span className="text-xs font-black text-mirage-600 dark:text-mirage-300 shrink-0">
              魔法同調
            </span>
            <span
              className={cn(
                "px-2 py-0.2 rounded-full text-[11px] font-mono font-black shrink-0",
                attunedCount > 3
                  ? "bg-rose-500/20 text-rose-400"
                  : attunedCount === 3
                  ? "bg-amber-500/20 text-amber-400"
                  : "bg-[#bb99ff]/15 text-[#7c3aed] dark:text-[#d8b4fe]"
              )}
            >
              {attunedCount} / 3
            </span>
          </div>

          <div className="flex items-center gap-1 min-w-0 overflow-x-auto no-scrollbar">
            {attunedCount === 0 ? (
              <span className="text-[11px] font-bold text-mirage-400">尚未同調物品</span>
            ) : (
              attunedItems.map(it => (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setInspectingItemId(it.id);
                  }}
                  className="px-2 py-0.5 rounded-full bg-[#bb99ff]/15 hover:bg-[#bb99ff]/30 text-[#7c3aed] dark:text-[#d8b4fe] text-[10.5px] font-bold truncate max-w-[95px] shrink-0 outline-none"
                >
                  {it.name}
                </button>
              ))
            )}
          </div>
        </div>

        {/* Weight Tracker */}
        <div className="pt-2.5 border-t border-mirage-100 dark:border-mirage-800/50">
          <div className="flex justify-between items-center text-[13px] font-bold mb-1.5 px-1">
            <span className="text-mirage-600 dark:text-mirage-400">
              負重狀況
              {ignoreEncumbrance && (
                <span className="ml-1.5 text-[10.5px] font-black text-sky-400">簡易免算模式</span>
              )}
              {weightWarning && <span className={cn("ml-1.5", weightColor)}>{weightWarning}</span>}
            </span>
            <span className={cn("transition-colors font-mono", ignoreEncumbrance ? "text-mirage-400" : weightColor)}>
              {totalWeight.toFixed(1)} / {maxCapacity} lb
            </span>
          </div>
          <div className="w-full h-2 bg-mirage-100 dark:bg-mirage-950 rounded-full overflow-hidden shadow-inner">
            <div
              className={cn("h-full transition-all duration-500", ignoreEncumbrance ? "bg-sky-400/60" : barColor)}
              style={{ width: `${Math.min(100, (totalWeight / Math.max(1, maxCapacity)) * 100)}%` }}
            />
          </div>
          <div className="text-[11.5px] font-bold text-mirage-400 text-right mt-1.5 pr-1">
            硬幣 {coinWeight.toFixed(1)} lb | 內容物 {itemsWeight.toFixed(1)} lb | 容器 {activeContainersWeight} lb
          </div>
        </div>
      </div>

      {/* Category Lists */}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <div className="flex flex-col gap-4 mt-1">
          {INVENTORY_CATEGORIES.map(cat => {
            if (categoryFilter !== "all" && categoryFilter !== cat.id) return null;
            const catItems = inventory.filter(i => i.category === cat.id);
            if (catItems.length === 0 && cat.id !== "equipped" && cat.id !== "backpack" && addingItem !== cat.id) {
              return null;
            }

            const isCatExtradimensional = extradimensionalCategories.includes(cat.id);
            const baseWeight = cat.weight || 0;
            const itemsInCatWeight = isCatExtradimensional
              ? 0
              : catItems.reduce(
                  (acc, item) => (item.isExtradimensional ? acc : acc + item.weight * item.quantity),
                  0
                );
            const catTotalWeight = (catItems.length > 0 ? baseWeight : 0) + itemsInCatWeight;

            return (
              <div key={cat.id} className="flex flex-col gap-2 group">
                <div
                  className="flex items-center justify-between bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 p-3 rounded-2xl cursor-pointer hover:bg-mirage-100 dark:hover:bg-mirage-800 transition-colors select-none shadow-sm"
                  onClick={() => {
                    playClickSound();
                    setCollapsedTags(p => ({ ...p, [cat.id]: !p[cat.id] }));
                  }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={cn(
                        "w-1.5 h-5 rounded-full shrink-0",
                        isCatExtradimensional ? "bg-[#bb99ff]" : "bg-mirage-400"
                      )}
                    />
                    <h4 className="text-[15px] font-bold text-mirage-900 dark:text-mirage-50 truncate">
                      {cat.name}
                    </h4>
                    <span className="text-[10px] font-bold text-mirage-400 bg-mirage-50 dark:bg-mirage-950 px-2 py-0.5 rounded-full shrink-0">
                      {catItems.length}
                    </span>
                    {isCatExtradimensional && (
                      <span className="text-[10px] font-black text-[#7c3aed] dark:text-[#d8b4fe] bg-[#bb99ff]/15 px-2 py-0.2 rounded-full shrink-0">
                        異次元
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-xs font-bold text-mirage-500 dark:text-mirage-400 mr-0.5">
                      {catTotalWeight.toFixed(1)} lb
                    </span>
                    {!isReadOnly && cat.id !== "equipped" && (
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          handleToggleCategoryExtradimensional(cat.id);
                        }}
                        title={
                          isCatExtradimensional
                            ? "已設為異次元空間，內容物不計負重，點擊取消"
                            : "標記為異次元容器如次元袋，內容物不計入角色負重"
                        }
                        className={cn(
                          "w-6 h-6 flex items-center justify-center rounded-full border transition-colors outline-none shrink-0",
                          isCatExtradimensional
                            ? "bg-[#bb99ff]/20 border-[#bb99ff]/50 text-[#bb99ff]"
                            : "bg-mirage-100 dark:bg-mirage-800 border-transparent text-mirage-400 hover:text-[#bb99ff]"
                        )}
                      >
                        <PocketSpaceIcon className="size-3.5" />
                      </button>
                    )}
                    {!isReadOnly && (
                      <button
                        onClick={e => {
                          e.stopPropagation();
                          playClickSound();
                          setAddingItem(cat.id);
                        }}
                        className="w-6 h-6 flex items-center justify-center rounded-full bg-mirage-200 dark:bg-mirage-800 text-mirage-700 dark:text-mirage-300 hover:bg-[#bb99ff] hover:text-mirage-950 transition-all shadow-sm outline-none shrink-0"
                        title="新增物品至此分類"
                      >
                        <PlusIcon className="size-4" />
                      </button>
                    )}
                    <ChevronDownIcon
                      className={cn(
                        "size-5 text-mirage-400 transition-transform",
                        collapsedTags[cat.id] && "-rotate-90"
                      )}
                    />
                  </div>
                </div>

                {!collapsedTags[cat.id] && (
                  <div className="w-full">
                    {catItems.length === 0 ? (
                      <div className="text-center text-xs font-bold text-mirage-400 py-4 bg-white/60 dark:bg-mirage-900/30 border border-mirage-200/60 dark:border-mirage-800/50 rounded-2xl">
                        此分類沒有物品
                      </div>
                    ) : (
                      <SortableContext
                        items={catItems.map((i: any) => i.id)}
                        strategy={rectSortingStrategy}
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {catItems.map((item: any) => (
                            <SortableInventoryItem
                              key={item.id}
                              item={item}
                              isReadOnly={isReadOnly}
                              isInExtradimensional={isCatExtradimensional}
                              onInspect={(it: InventoryItem) => {
                                playClickSound();
                                setInspectingItemId(it.id);
                              }}
                              onEdit={(id: string) => setEditingId(prev => (prev === id ? null : id))}
                              onDelete={handleDeleteItem}
                              onTransfer={(id: string) => setTransferringItem(id)}
                              onToggleAttuned={handleToggleAttuned}
                            />
                          ))}
                        </div>
                      </SortableContext>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </DndContext>

      {/* Full-Page Item Detail View */}
      {inspectingEntry &&
        createPortal(
          <div className="fixed inset-0 z-[180] flex flex-col bg-mirage-50 dark:bg-mirage-950 text-mirage-900 dark:text-mirage-50 animate-in fade-in duration-150">
            <div className="shrink-0 px-4 py-2.5 bg-white dark:bg-mirage-900 border-b border-mirage-200 dark:border-mirage-800 flex items-center justify-between gap-2">
              <span className="text-xs font-black text-mirage-500 dark:text-mirage-400 truncate">
                {inspectingCategoryLabel}
              </span>

              <div className="flex items-center gap-1.5 shrink-0">
                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={() => handleToggleAttuned(inspectingEntry)}
                    title={inspectingEntry.isAttuned ? "解除同調" : "設為已同調"}
                    className={cn(
                      "h-8 px-2.5 rounded-full text-[11px] font-black border flex items-center gap-1 transition-colors outline-none",
                      inspectingEntry.isAttuned
                        ? "bg-[#bb99ff] text-slate-950 border-[#bb99ff]"
                        : "bg-mirage-100 dark:bg-mirage-800 text-mirage-500 border-transparent hover:text-[#bb99ff]"
                    )}
                  >
                    <SparklesStarIcon className="size-3" />
                    <span>{inspectingEntry.isAttuned ? "已同調" : "同調"}</span>
                  </button>
                )}
                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      const targetId = inspectingEntry.id;
                      setInspectingItemId(null);
                      setEditingId(targetId);
                    }}
                    aria-label="編輯物品"
                    className="w-8 h-8 rounded-full bg-mirage-100 dark:bg-mirage-800 hover:bg-[#bb99ff] hover:text-slate-950 flex items-center justify-center transition-colors outline-none"
                  >
                    <Pencil1Icon className="size-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setInspectingItemId(null);
                  }}
                  aria-label="關閉"
                  className="w-8 h-8 rounded-full bg-mirage-100 dark:bg-mirage-800 hover:bg-rose-500 hover:text-white flex items-center justify-center transition-colors outline-none"
                >
                  <Cross2Icon className="size-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto editor-scrollbar [scrollbar-gutter:stable] p-4 flex flex-col gap-3.5">
              <div className="rounded-2xl bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 p-3.5 shadow-sm">
                <AdaptiveItemDetailHeader
                  src={inspectingEntry.imageUrl}
                  alt={inspectingEntry.name}
                  layout={inspectingEntry.imageLayout || "auto"}
                  onImageClick={
                    inspectingEntry.imageUrl
                      ? () => {
                          playClickSound();
                          setLightboxImage({
                            src: inspectingEntry.imageUrl!,
                            title: inspectingEntry.name
                          });
                        }
                      : undefined
                  }
                  titleNode={
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h3
                        className={cn(
                          "text-lg font-black break-words leading-tight",
                          RARITY_COLORS[inspectingEntry.rarity || "none"] || RARITY_COLORS.none
                        )}
                      >
                        {inspectingEntry.name}
                      </h3>
                      <span className="px-2 py-0.5 rounded-full bg-mirage-100 dark:bg-mirage-800 text-[10px] font-bold text-mirage-500 dark:text-mirage-300">
                        {RARITY_LABELS[inspectingEntry.rarity || "none"]}
                      </span>
                    </div>
                  }
                  metaNode={
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-mirage-500 dark:text-mirage-300">
                      <span className="text-amber-600 dark:text-amber-400">
                        {Number(inspectingEntry.cost || 0).toFixed(2)} GP
                      </span>
                      <span className="opacity-40">•</span>
                      <span>{inspectingEntry.weight || 0} lb</span>
                      <span className="opacity-40">•</span>
                      <span>x{inspectingEntry.quantity || 1}</span>
                      {(inspectingEntry.isExtradimensional ||
                        extradimensionalCategories.includes(inspectingEntry.category)) && (
                        <>
                          <span className="opacity-40">•</span>
                          <span className="text-[#7c3aed] dark:text-[#d8b4fe]">異次元</span>
                        </>
                      )}
                    </div>
                  }
                />
              </div>

              <div className="rounded-2xl bg-white dark:bg-mirage-900 border border-mirage-200/80 dark:border-mirage-800 p-4 shadow-sm">
                <RichTextRenderer
                  content={inspectingEntry.description}
                  emptyText="此物品尚無詳細描述。"
                />
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Full Artwork Lightbox */}
      <LightboxOverlay
        src={lightboxImage?.src || null}
        title={lightboxImage?.title}
        onClose={() => {
          playClickSound();
          setLightboxImage(null);
        }}
      />

      {/* Full-Page Item Add / Edit View */}
      {!isReadOnly &&
        (addingItem !== null || editingId !== null) &&
        createPortal(
          addingItem !== null ? (
            <SimpleItemForm
              defaultCategory={addingItem}
              onSave={handleSaveItem}
              onCancel={() => {
                playClickSound();
                setAddingItem(null);
              }}
            />
          ) : (
            <SimpleItemForm
              initialData={inventory.find(i => i.id === editingId)}
              onSave={handleSaveItem}
              onCancel={() => {
                playClickSound();
                setEditingId(null);
              }}
            />
          ),
          document.body
        )}

      {/* Transfer Modal */}
      {!isReadOnly && transferringItem !== null && (
        <div
          onClick={() => {
            playClickSound();
            setTransferringItem(null);
            setTransferError(null);
          }}
          className="fixed inset-0 z-[190] flex items-center justify-center bg-mirage-950/75 p-4 animate-in fade-in duration-150"
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full max-w-[320px] bg-white dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 p-5 rounded-[1.5rem] shadow-2xl animate-in zoom-in-95 flex flex-col gap-4"
          >
            <h3 className="text-lg font-black text-mirage-900 dark:text-mirage-50">轉移物品給...</h3>

            <div className="flex flex-col items-center justify-center my-1">
              <span
                className={cn(
                  "text-2xl font-black truncate w-full text-center drop-shadow-sm",
                  itemToTransfer?.rarity ? RARITY_COLORS[itemToTransfer.rarity] : RARITY_COLORS.none
                )}
              >
                {itemToTransfer?.name}
              </span>
              <div className="flex items-center justify-center gap-3 mt-4">
                <div className="flex items-center gap-1.5 bg-mirage-100/50 dark:bg-mirage-800/80 px-3 py-1.5 rounded-full border border-mirage-200 dark:border-mirage-700 shadow-sm min-w-[90px] justify-center">
                  <span className="text-[10px] font-bold text-mirage-500">總重</span>
                  <span className="text-xs font-black text-mirage-700 dark:text-mirage-200">
                    {((itemToTransfer?.weight || 0) * transferQty).toFixed(1)} lb
                  </span>
                </div>
                <div className="flex items-center gap-1.5 bg-mirage-100/50 dark:bg-mirage-800/80 px-3 py-1.5 rounded-full border border-mirage-200 dark:border-mirage-700 shadow-sm min-w-[90px] justify-center">
                  <span className="text-[10px] font-bold text-mirage-500">價值</span>
                  <span className="text-xs font-black text-mirage-700 dark:text-mirage-200">
                    {((itemToTransfer?.cost || 0) * transferQty).toFixed(2)} GP
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2 mt-2">
              <label className="text-xs font-bold text-mirage-500 ml-1">選擇轉移目標</label>
              <Select
                value={transferTarget}
                onValueChange={val => {
                  playClickSound();
                  setTransferTarget(val);
                  setTransferError(null);
                }}
              >
                <SelectTrigger className="w-full h-11 bg-mirage-50 dark:bg-mirage-900 rounded-full font-bold text-sm border-mirage-200 dark:border-mirage-800 shadow-inner px-4">
                  <SelectValue placeholder="請選擇同隊伍的角色" />
                </SelectTrigger>
                <SelectContent position="popper" sideOffset={4} className="z-[9999] rounded-2xl max-h-[160px] overflow-y-auto">
                  {availableTokens.length === 0 ? (
                    <div className="p-3 text-xs text-center text-mirage-400 font-bold">
                      附近沒有其他隊伍成員
                    </div>
                  ) : (
                    availableTokens.map(t => (
                      <SelectItem key={t.id} value={t.id} className="rounded-xl">
                        <div className="flex items-center gap-2">
                          {t.image && (
                            <img
                              src={t.image}
                              alt={t.name}
                              className="w-5 h-5 rounded-full object-cover border border-mirage-200 dark:border-mirage-700"
                            />
                          )}
                          <span className="font-bold">{t.name}</span>
                        </div>
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-2">
              <label className="text-xs font-bold text-mirage-500 ml-1">轉移數量</label>
              <div className="flex items-center justify-between bg-mirage-50 dark:bg-mirage-900 rounded-full h-11 px-2 border border-mirage-200 dark:border-mirage-800 shadow-inner">
                <button
                  className="w-8 h-8 flex items-center justify-center text-mirage-500 hover:text-mirage-900 dark:hover:text-mirage-50 font-bold outline-none text-lg bg-white dark:bg-mirage-950 rounded-full shadow-sm"
                  onClick={() => {
                    playClickSound();
                    setTransferQty(Math.max(1, transferQty - 1));
                    setTransferError(null);
                  }}
                >
                  -
                </button>
                <input
                  type="number"
                  value={transferQty}
                  className="w-16 text-center text-lg font-black bg-transparent border-none p-0 outline-none [-moz-appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none text-mirage-900 dark:text-mirage-50"
                  onChange={e => {
                    const val = Number(e.target.value);
                    const max = itemToTransfer?.quantity || 1;
                    setTransferQty(Math.min(Math.max(1, val), max));
                    setTransferError(null);
                  }}
                />
                <button
                  className="w-8 h-8 flex items-center justify-center text-mirage-500 hover:text-mirage-900 dark:hover:text-mirage-50 font-bold outline-none text-lg bg-white dark:bg-mirage-950 rounded-full shadow-sm"
                  onClick={() => {
                    playClickSound();
                    const max = itemToTransfer?.quantity || 1;
                    setTransferQty(Math.min(max, transferQty + 1));
                    setTransferError(null);
                  }}
                >
                  +
                </button>
              </div>
            </div>

            {transferError && (
              <div className="text-xs font-bold text-red-500 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 p-2.5 rounded-xl text-center leading-relaxed">
                {transferError}
              </div>
            )}

            <div className="flex justify-end gap-2 mt-2 pt-3 border-t border-mirage-100 dark:border-mirage-800/50">
              <Button
                variant="ghost"
                className="rounded-full font-bold text-xs h-9 px-4 text-mirage-500 hover:text-mirage-900 dark:hover:text-mirage-50"
                onClick={() => {
                  playClickSound();
                  setTransferringItem(null);
                  setTransferError(null);
                }}
              >
                取消
              </Button>
              <Button
                style={{ backgroundColor: "#bb99ff", color: "#0f172a" }}
                className="rounded-full font-bold text-xs h-9 px-6 transition-opacity hover:opacity-80 shadow-sm border-none"
                onClick={executeTransfer}
                disabled={!transferTarget || transferQty <= 0 || isProcessingTransfer}
              >
                {isProcessingTransfer ? "處理中..." : "確認轉移"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Full-page item editor with wide standalone rich text modal trigger
function SimpleItemForm({ initialData, defaultCategory, onSave, onCancel }: any) {
  const [tab, setTab] = useState<"basic" | "image">("basic");
  const [form, setForm] = useState<any>({
    name: "",
    quantity: 1,
    weight: 1,
    cost: 0,
    category: defaultCategory || "backpack",
    rarity: "none",
    requiresAttunement: false,
    isAttuned: false,
    isExtradimensional: false,
    description: "",
    imageUrl: "",
    imageCrop: { ...DEFAULT_IMAGE_CROP },
    imageLayout: "auto",
    ...initialData
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handlePickOBRAsset = async () => {
    playClickSound();
    try {
      const assets = await OBR.assets.downloadImages(false);
      if (assets && assets.length > 0 && (assets[0] as any).image?.url) {
        setForm((prev: any) => ({
          ...prev,
          imageUrl: (assets[0] as any).image.url,
          imageCrop: { ...DEFAULT_IMAGE_CROP }
        }));
      }
    } catch {
      // Ignore cancelled picker
    }
  };

  const handleLocalFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 560, 0.8);
      setForm((prev: any) => ({
        ...prev,
        imageUrl: compressed,
        imageCrop: { ...DEFAULT_IMAGE_CROP }
      }));
    } catch {
      // Ignore compression error
    } finally {
      e.target.value = "";
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex flex-col bg-mirage-50 dark:bg-mirage-950 text-mirage-900 dark:text-mirage-50 overflow-hidden animate-in fade-in duration-150">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleLocalFileUpload}
      />

      {/* Fixed Header */}
      <div className="shrink-0 px-4 py-3 bg-white dark:bg-mirage-900 border-b border-mirage-200 dark:border-mirage-800 flex items-center justify-between gap-2">
        <h3 className="text-sm font-black truncate">
          {initialData ? `編輯物品：${form.name || "未命名"}` : "新增物品"}
        </h3>
        <button
          type="button"
          onClick={onCancel}
          aria-label="關閉"
          className="w-8 h-8 rounded-full bg-mirage-100 dark:bg-mirage-800 hover:bg-rose-500 hover:text-white flex items-center justify-center transition-colors outline-none"
        >
          <Cross2Icon className="size-4" />
        </button>
      </div>

      {/* Tab Switcher */}
      <div className="px-4 pt-3 pb-1 shrink-0">
        <div className="grid grid-cols-2 gap-1 bg-mirage-200/70 dark:bg-mirage-900 p-1 rounded-full">
          <button
            type="button"
            onClick={() => {
              playClickSound();
              setTab("basic");
            }}
            className={cn(
              "py-1.5 text-xs font-black rounded-full transition-all outline-none",
              tab === "basic"
                ? "bg-white dark:bg-mirage-800 text-[#bb99ff] shadow-sm"
                : "text-mirage-500"
            )}
          >
            基本資訊
          </button>
          <button
            type="button"
            onClick={() => {
              playClickSound();
              setTab("image");
            }}
            className={cn(
              "py-1.5 text-xs font-black rounded-full transition-all outline-none",
              tab === "image"
                ? "bg-white dark:bg-mirage-800 text-[#bb99ff] shadow-sm"
                : "text-mirage-500"
            )}
          >
            物品圖片
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto editor-scrollbar [scrollbar-gutter:stable] p-4 flex flex-col gap-3">
        {tab === "basic" && (
          <>
            <div className="flex w-full items-center bg-white dark:bg-mirage-900 rounded-full border border-mirage-200 dark:border-mirage-800 h-10 px-3 gap-2">
              <span className="text-[10px] font-black text-mirage-400 shrink-0">名稱</span>
              <input
                type="text"
                placeholder="輸入物品名稱"
                value={form.name}
                onChange={e => setForm({ ...form, name: e.target.value })}
                className={cn(
                  "flex-1 min-w-0 h-full bg-transparent text-sm font-black outline-none placeholder:text-mirage-400",
                  form.rarity ? RARITY_COLORS[form.rarity] : RARITY_COLORS.none
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Select
                value={form.rarity || "none"}
                onValueChange={v => {
                  playClickSound();
                  setForm({ ...form, rarity: v });
                }}
              >
                <SelectTrigger className="h-9 rounded-full bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 text-xs font-bold px-3.5 outline-none">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[10px] font-black text-mirage-400 shrink-0">稀有</span>
                    <span className={cn("truncate", RARITY_COLORS[form.rarity || "none"])}>
                      {RARITY_LABELS[form.rarity || "none"]}
                    </span>
                  </div>
                </SelectTrigger>
                <SelectContent position="popper" sideOffset={4} className="z-[9999] max-h-[180px] overflow-y-auto rounded-2xl">
                  {Object.keys(RARITY_LABELS).map(k => (
                    <SelectItem
                      key={k}
                      value={k}
                      className={cn("rounded-xl text-xs font-bold", RARITY_COLORS[k])}
                    >
                      {RARITY_LABELS[k]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={form.category}
                onValueChange={v => {
                  playClickSound();
                  setForm({ ...form, category: v });
                }}
              >
                <SelectTrigger className="h-9 rounded-full bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 text-xs font-bold px-3.5 outline-none">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[10px] font-black text-mirage-400 shrink-0">分類</span>
                    <span className="truncate">
                      {INVENTORY_CATEGORIES.find(c => c.id === form.category)?.name || "背包"}
                    </span>
                  </div>
                </SelectTrigger>
                <SelectContent position="popper" sideOffset={4} className="z-[9999] max-h-[180px] overflow-y-auto rounded-2xl">
                  {INVENTORY_CATEGORIES.map(cat => (
                    <SelectItem key={cat.id} value={cat.id} className="rounded-xl text-xs font-bold">
                      {cat.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="flex items-center justify-between bg-white dark:bg-mirage-900 rounded-full border border-mirage-200 dark:border-mirage-800 h-9 px-2">
                <button
                  type="button"
                  className="w-6 h-6 rounded-full flex items-center justify-center text-mirage-400 hover:text-mirage-900 dark:hover:text-white font-bold outline-none"
                  onClick={() => {
                    playClickSound();
                    setForm({ ...form, quantity: Math.max(1, form.quantity - 1) });
                  }}
                >
                  -
                </button>
                <input
                  type="number"
                  value={form.quantity}
                  className="w-9 text-center text-xs font-black bg-transparent border-none p-0 outline-none"
                  onChange={e => setForm({ ...form, quantity: Number(e.target.value) })}
                />
                <button
                  type="button"
                  className="w-6 h-6 rounded-full flex items-center justify-center text-mirage-400 hover:text-mirage-900 dark:hover:text-white font-bold outline-none"
                  onClick={() => {
                    playClickSound();
                    setForm({ ...form, quantity: form.quantity + 1 });
                  }}
                >
                  +
                </button>
              </div>

              <div className="flex items-center bg-white dark:bg-mirage-900 rounded-full border border-mirage-200 dark:border-mirage-800 h-9 px-3 gap-1">
                <span className="text-[10px] font-black text-mirage-400 shrink-0">重量</span>
                <input
                  type="number"
                  step="0.1"
                  value={form.weight}
                  className="flex-1 min-w-0 text-center text-xs font-black bg-transparent border-none p-0 outline-none"
                  onChange={e => setForm({ ...form, weight: Number(e.target.value) })}
                />
                <span className="text-[10px] font-bold text-mirage-400 shrink-0">lb</span>
              </div>

              <div className="flex items-center bg-white dark:bg-mirage-900 rounded-full border border-mirage-200 dark:border-mirage-800 h-9 px-3 gap-1">
                <span className="text-[10px] font-black text-amber-500 shrink-0">價值</span>
                <input
                  type="number"
                  step="0.1"
                  value={form.cost}
                  className="flex-1 min-w-0 text-center text-xs font-black bg-transparent border-none p-0 outline-none"
                  onChange={e => setForm({ ...form, cost: Number(e.target.value) })}
                />
                <span className="text-[10px] font-bold text-amber-500 shrink-0">GP</span>
              </div>
            </div>

            {/* Magic Attunement & Extradimensional Flags */}
            <div className="grid grid-cols-3 gap-1.5 shrink-0">
              <label className="flex items-center justify-between gap-1 px-2.5 py-2 rounded-2xl bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 cursor-pointer">
                <span className="inline-flex items-center gap-0.5 text-[11px] font-black truncate">
                  <span>需同調</span>
                  <FloatingHoverCard
                    cardWidth={205}
                    content="標記此魔法物品需要與角色建立同調連結才能發揮完整效果。"
                  >
                    <QuestionMarkCircledIcon className="size-3 text-mirage-400 shrink-0" />
                  </FloatingHoverCard>
                </span>
                <Checkbox
                  checked={Boolean(form.requiresAttunement)}
                  onCheckedChange={chk => {
                    playClickSound();
                    const req = Boolean(chk);
                    setForm({
                      ...form,
                      requiresAttunement: req,
                      isAttuned: req ? form.isAttuned : false
                    });
                  }}
                  className="rounded-full shrink-0"
                />
              </label>

              <label className="flex items-center justify-between gap-1 px-2.5 py-2 rounded-2xl bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 cursor-pointer">
                <span className="inline-flex items-center gap-0.5 text-[11px] font-black text-[#7c3aed] dark:text-[#d8b4fe] truncate">
                  <span>已同調</span>
                  <FloatingHoverCard
                    cardWidth={205}
                    content="佔用角色魔法同調槽位，每位角色同時上限為 3 件。"
                  >
                    <QuestionMarkCircledIcon className="size-3 text-mirage-400 shrink-0" />
                  </FloatingHoverCard>
                </span>
                <Checkbox
                  checked={Boolean(form.isAttuned)}
                  onCheckedChange={chk => {
                    playClickSound();
                    const att = Boolean(chk);
                    setForm({
                      ...form,
                      isAttuned: att,
                      requiresAttunement: att ? true : form.requiresAttunement
                    });
                  }}
                  className="rounded-full shrink-0"
                />
              </label>

              <label className="flex items-center justify-between gap-1 px-2.5 py-2 rounded-2xl bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 cursor-pointer">
                <span className="inline-flex items-center gap-0.5 text-[11px] font-black text-sky-500 truncate">
                  <span>免計重</span>
                  <FloatingHoverCard
                    cardWidth={205}
                    content="放於次元袋或魔法空間內的物品，勾選後不計入角色總負重。"
                  >
                    <QuestionMarkCircledIcon className="size-3 text-mirage-400 shrink-0" />
                  </FloatingHoverCard>
                </span>
                <Checkbox
                  checked={Boolean(form.isExtradimensional)}
                  onCheckedChange={chk => {
                    playClickSound();
                    setForm({ ...form, isExtradimensional: Boolean(chk) });
                  }}
                  className="rounded-full shrink-0"
                />
              </label>
            </div>

            <div className="flex flex-col gap-1.5 shrink-0 pb-4">
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-black text-mirage-400">物品說明與效果</span>
                <RichTextEditTrigger
                  onClick={() =>
                    openRichTextEditorModal({
                      title: `物品說明排版：${form.name || "未命名物品"}`,
                      initialValue: form.description || "",
                      onSave: val => setForm((prev: any) => ({ ...prev, description: val }))
                    })
                  }
                />
              </div>
              <textarea
                className="h-44 shrink-0 w-full rounded-2xl border border-mirage-200 dark:border-mirage-800 bg-white dark:bg-mirage-900 px-3.5 py-2.5 text-sm leading-relaxed outline-none resize-none editor-scrollbar [scrollbar-gutter:stable]"
                placeholder="輸入物品規則、效果或故事描述..."
                value={form.description}
                onChange={e => setForm({ ...form, description: e.target.value })}
              />
            </div>
          </>
        )}

        {tab === "image" && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePickOBRAsset}
                className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full bg-white dark:bg-mirage-900 hover:bg-mirage-100 dark:hover:bg-mirage-800 text-xs font-bold border border-mirage-200 dark:border-mirage-800 outline-none"
              >
                <UploadIcon className="size-3.5 text-[#bb99ff]" /> 圖庫選圖
              </button>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  fileInputRef.current?.click();
                }}
                className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full bg-white dark:bg-mirage-900 hover:bg-mirage-100 dark:hover:bg-mirage-800 text-xs font-bold border border-mirage-200 dark:border-mirage-800 outline-none"
              >
                <ImageIcon className="size-3.5 text-amber-400" /> 本機上傳
              </button>
              {form.imageUrl && (
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setForm({ ...form, imageUrl: "", imageCrop: { ...DEFAULT_IMAGE_CROP } });
                  }}
                  className="px-3.5 py-2.5 rounded-full bg-white dark:bg-mirage-900 text-xs font-bold text-rose-500 border border-mirage-200 dark:border-mirage-800 outline-none"
                >
                  移除
                </button>
              )}
            </div>

            {form.imageUrl ? (
              <>
                <div className="flex items-center justify-between gap-2 bg-white dark:bg-mirage-900 px-3 py-2 rounded-2xl border border-mirage-200 dark:border-mirage-800">
                  <span className="text-[11px] font-black text-mirage-500">顯示排版</span>
                  <div className="flex items-center gap-1">
                    {(
                      [
                        { id: "auto", label: "自動判斷" },
                        { id: "icon", label: "左側圖示" },
                        { id: "banner", label: "完整預覽" }
                      ] as const
                    ).map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          playClickSound();
                          setForm({ ...form, imageLayout: opt.id });
                        }}
                        className={cn(
                          "px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors outline-none",
                          (form.imageLayout || "auto") === opt.id
                            ? "bg-[#bb99ff] text-slate-950"
                            : "bg-mirage-100 dark:bg-mirage-800 text-mirage-500 hover:text-white"
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <ImageCropper
                  src={form.imageUrl}
                  crop={form.imageCrop}
                  aspectClassName="h-52"
                  onChange={nextCrop => setForm({ ...form, imageCrop: nextCrop })}
                />
              </>
            ) : (
              <div className="w-full h-48 rounded-2xl bg-white dark:bg-mirage-900 border border-dashed border-mirage-300 dark:border-mirage-800 flex flex-col items-center justify-center text-mirage-400 text-xs font-bold gap-2">
                <ImageIcon className="size-6 opacity-40" />
                <span>尚未設定物品圖片</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Fixed Footer */}
      <div className="shrink-0 px-4 py-3 bg-white dark:bg-mirage-900 border-t border-mirage-200 dark:border-mirage-800 flex justify-end gap-2">
        <Button
          variant="ghost"
          className="rounded-full font-bold text-xs h-8 px-4 text-mirage-500"
          onClick={onCancel}
        >
          取消
        </Button>
        <Button
          style={{ backgroundColor: "#bb99ff", color: "#0f172a" }}
          className="rounded-full font-black text-xs h-8 px-6 border-none"
          onClick={() => onSave(form)}
          disabled={!form.name.trim()}
        >
          <CheckIcon className="size-3.5 mr-1" /> 儲存
        </Button>
      </div>
    </div>
  );
}