// File: src/characterSheet/tabs/InventoryTab.tsx
import React, { useState, useEffect, useRef } from "react";
import OBR from "@owlbear-rodeo/sdk";
import { useTokenState, useTokenDispatch } from "../TokenContext";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  PlusIcon,
  Pencil1Icon,
  TrashIcon,
  ChevronDownIcon,
  DragHandleDots2Icon,
  UploadIcon,
  DownloadIcon,
  Cross2Icon,
  ImageIcon
} from "@radix-ui/react-icons";
import { cn } from "@/lib/utils";
import { InventoryItem, Currency } from "@/metadataHelpers/TokenType";
import { playClickSound, SyncInput, INVENTORY_CATEGORIES } from "../SheetComponents";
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

const RARITY_DETAIL_COLORS: Record<string, string> = {
  none: "text-white",
  common: "text-slate-300",
  uncommon: "text-emerald-400",
  rare: "text-sky-400",
  very_rare: "text-purple-400",
  legendary: "text-amber-400",
  artifact: "text-rose-500"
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

function playInspectSound() {
  try {
    const audio = new Audio("/quest_check.mp3");
    audio.volume = 0.25;
    audio.play().catch(() => {});
  } catch (e) {}
}

const SortableInventoryItem = React.memo(function SortableInventoryItem({
  item,
  isReadOnly,
  onInspect,
  onEdit,
  onDelete,
  onTransfer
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
          : "border-mirage-200/70 dark:border-mirage-800/60 hover:border-mirage-300 dark:hover:border-mirage-700 transition-colors"
      )}
    >
      {item.imageUrl && (
        <CroppedImage
          src={item.imageUrl}
          alt={item.name}
          crop={item.imageCrop}
          containerClassName="w-11 h-11 rounded-xl shrink-0 border border-mirage-200 dark:border-white/15 bg-black/25"
        />
      )}

      <div className="flex flex-col min-w-0 flex-1">
        <div className="flex items-baseline gap-1.5 min-w-0">
          {isNewItem && (
            <span
              className="w-2 h-2 rounded-full bg-yellow-400 shadow-[0_0_8px_rgba(250,204,21,0.8)] animate-pulse shrink-0 self-center"
              title="新物品"
            />
          )}
          <span className={cn("font-black text-[15px] truncate", nameColor)}>{item.name}</span>
          <span className="text-xs font-mono font-bold text-mirage-400 shrink-0">
            x{item.quantity}
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-[12px] font-bold mt-0.5 text-mirage-500 dark:text-mirage-300">
          <span className="text-amber-600 dark:text-amber-400">
            {Number(item.cost || 0).toFixed(2)} GP
          </span>
          <span className="opacity-50">•</span>
          <span>{item.weight || 0} lb</span>
        </div>

        {item.description && (
          <div className="mt-0.5 text-[12px] text-mirage-400 dark:text-mirage-400 truncate">
            {item.description}
          </div>
        )}
      </div>

      {!isReadOnly && (
        <div
          onPointerDown={e => e.stopPropagation()}
          onClick={e => e.stopPropagation()}
          className="absolute right-2 top-2 flex gap-0.5 opacity-0 group-hover/row:opacity-100 transition-opacity bg-white/95 dark:bg-[#1e2235]/95 backdrop-blur-sm px-1.5 py-1 rounded-xl shadow-md border border-mirage-200 dark:border-white/15 z-10"
        >
          <button
            onClick={() => {
              playClickSound();
              onTransfer(item.id);
            }}
            className="p-1 text-mirage-400 hover:text-emerald-400 outline-none"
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
            className="p-1 text-mirage-400 hover:text-primary outline-none"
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
              "p-1 outline-none transition-colors",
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
  const { token, isReadOnly } = useTokenState();
  const { updateTokenData, updateTokenArrayItem, deleteTokenArrayItem } = useTokenDispatch() as any;

  const [addingItem, setAddingItem] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [inspectingItem, setInspectingItem] = useState<{ item: InventoryItem; label: string } | null>(null);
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

  const inventory = token.inventory || [];
  const currency = token.currency || { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };
  const itemToTransfer = transferringItem ? inventory.find(i => i.id === transferringItem) : null;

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
    const updatedInventory = [...inventory];
    if (itemData.id) {
      const idx = updatedInventory.findIndex(i => i.id === itemData.id);
      if (idx !== -1) updatedInventory[idx] = itemData;
      else updatedInventory.push(itemData);
    } else {
      itemData.id = Date.now().toString() + Math.random().toString(36).substring(2, 7);
      updatedInventory.push(itemData);
    }
    updateTokenData("inventory", updatedInventory);
    updateTokenArrayItem("inventory", itemData.id, itemData);
    setAddingItem(null);
    setEditingId(null);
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
      } catch (err) {}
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
      const targetInventory = targetParsed.inventory || [];
      const targetCurrency = targetParsed.currency || { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };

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
        simulatedInventory.push({ ...itemToTransfer, quantity: transferQty });
      }

      const newItemsWeight = simulatedInventory.reduce(
        (acc, item) => acc + item.weight * item.quantity,
        0
      );
      let newActiveContainersWeight = 0;
      INVENTORY_CATEGORIES.forEach(cat => {
        if (simulatedInventory.some(i => i.category === cat.id)) {
          newActiveContainersWeight += cat.weight || 0;
        }
      });

      const targetMaxCapacity = (targetParsed.abilities?.str || 10) * 15;
      const newTotalWeight = coinWeight + newItemsWeight + newActiveContainersWeight;

      if (newTotalWeight > targetMaxCapacity) {
        setTransferError(
          `目標角色最大負重為 ${targetMaxCapacity} lb，此次轉移後會達到 ${newTotalWeight.toFixed(1)} lb，無法轉移。`
        );
        setIsProcessingTransfer(false);
        return;
      }

      await OBR.scene.items.updateItems([transferTarget], items => {
        const target = items[0];
        const invKey = getPluginId("inventory");
        const targetMeta = (target.metadata[PLUGIN_METADATA_ID] as any) || {};
        const rawInv = target.metadata[invKey] || targetMeta.inventory || [];
        const targetInvList = Array.isArray(rawInv) ? [...rawInv] : [];

        const existingIdx = targetInvList.findIndex((i: any) => i.name === itemToTransfer.name);
        if (existingIdx !== -1) {
          const updatedItem = {
            ...targetInvList[existingIdx],
            quantity: targetInvList[existingIdx].quantity + transferQty,
            addedAt: Date.now()
          };
          targetInvList[existingIdx] = updatedItem;
          target.metadata[`${invKey}_${updatedItem.id}`] = updatedItem;
        } else {
          const newEntry = {
            ...itemToTransfer,
            id: Date.now().toString(),
            quantity: transferQty,
            addedAt: Date.now()
          };
          targetInvList.push(newEntry);
          target.metadata[`${invKey}_${newEntry.id}`] = newEntry;
        }

        target.metadata[invKey] = targetInvList;
      });

      const remainingQty = itemToTransfer.quantity - transferQty;
      if (remainingQty <= 0) {
        deleteTokenArrayItem("inventory", transferringItem);
      } else {
        updateTokenArrayItem("inventory", transferringItem, { quantity: remainingQty });
      }

      setTransferringItem(null);
    } catch (error) {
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

  const coinWeight = (currency.cp + currency.sp + currency.ep + currency.gp + currency.pp) / 50;
  const itemsWeight = inventory.reduce((acc, item) => acc + item.weight * item.quantity, 0);

  let activeContainersWeight = 0;
  INVENTORY_CATEGORIES.forEach(cat => {
    if (inventory.some(i => i.category === cat.id)) {
      activeContainersWeight += cat.weight || 0;
    }
  });

  const totalWeight = coinWeight + itemsWeight + activeContainersWeight;
  const strScore = token.abilities.str || 10;
  const maxCapacity = strScore * 15;
  const warningLimit = maxCapacity * 0.8;

  let weightColor = "text-emerald-600 dark:text-emerald-400";
  let barColor = "bg-emerald-500";
  let weightWarning = "";

  if (totalWeight > maxCapacity) {
    weightColor = "text-red-600 dark:text-red-500";
    barColor = "bg-red-500";
    weightWarning = "無法移動";
  } else if (totalWeight > warningLimit) {
    weightColor = "text-orange-600 dark:text-orange-400";
    barColor = "bg-orange-500";
    weightWarning = "背包快滿了";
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
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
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

      {/* Currency & Weight Card */}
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

        <div className="mt-2 pt-3 border-t border-mirage-100 dark:border-mirage-800/50">
          <div className="flex justify-between text-[14px] font-bold mb-1.5 px-1">
            <span className="text-mirage-600 dark:text-mirage-400">
              負重狀況
              {weightWarning && <span className={cn("ml-1", weightColor)}>{weightWarning}</span>}
            </span>
            <span className={cn("transition-colors", weightColor)}>
              {totalWeight.toFixed(1)} / {maxCapacity} lb
            </span>
          </div>
          <div className="w-full h-2.5 bg-mirage-100 dark:bg-mirage-950 rounded-full overflow-hidden shadow-inner">
            <div
              className={cn("h-full transition-all duration-500", barColor)}
              style={{ width: `${Math.min(100, (totalWeight / maxCapacity) * 100)}%` }}
            />
          </div>
          <div className="text-[12px] font-bold text-mirage-400 text-right mt-1.5 pr-1">
            硬幣 {coinWeight.toFixed(1)} lb | 內容物 {itemsWeight.toFixed(1)} lb | 容器 {activeContainersWeight} lb
          </div>
        </div>
      </div>

      {/* Category Lists with Parallel 2-Column Item Cards */}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <div className="flex flex-col gap-4 mt-2">
          {INVENTORY_CATEGORIES.map(cat => {
            if (categoryFilter !== "all" && categoryFilter !== cat.id) return null;
            const catItems = inventory.filter(i => i.category === cat.id);
            if (catItems.length === 0 && cat.id !== "equipped" && cat.id !== "backpack" && addingItem !== cat.id) {
              return null;
            }

            const baseWeight = cat.weight || 0;
            const itemsInCatWeight = catItems.reduce(
              (acc, item) => acc + item.weight * item.quantity,
              0
            );
            const catTotalWeight = (catItems.length > 0 ? baseWeight : 0) + itemsInCatWeight;

            return (
              <div key={cat.id} className="flex flex-col gap-2 group">
                <div
                  className="flex items-center justify-between bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 p-3.5 rounded-2xl cursor-pointer hover:bg-mirage-100 dark:hover:bg-mirage-800 transition-colors select-none shadow-sm"
                  onClick={() => {
                    playClickSound();
                    setCollapsedTags(p => ({ ...p, [cat.id]: !p[cat.id] }));
                  }}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-1.5 h-6 rounded-full bg-mirage-400"></div>
                    <h4 className="text-[15px] font-bold text-mirage-900 dark:text-mirage-50">
                      {cat.name}
                    </h4>
                    <span className="text-[10px] font-bold text-mirage-400 bg-mirage-50 dark:bg-mirage-950 px-2 py-0.5 rounded-full">
                      {catItems.length}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-mirage-500 dark:text-mirage-400 mr-1">
                      {catTotalWeight.toFixed(1)} lb
                    </span>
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
                              onInspect={(it: InventoryItem) => {
                                playInspectSound();
                                setInspectingItem({ item: it, label: cat.name });
                              }}
                              onEdit={(id: string) => setEditingId(prev => (prev === id ? null : id))}
                              onDelete={handleDeleteItem}
                              onTransfer={(id: string) => setTransferringItem(id)}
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

      {/* Item Detail Inspection Modal matching Shop Theme (#2d3143 / #222639) */}
      {inspectingItem && (
        <div
          onClick={() => setInspectingItem(null)}
          className="fixed inset-0 z-[150] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in duration-150"
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full max-w-[380px] max-h-[82vh] flex flex-col rounded-2xl bg-[#2d3143] text-[#f3f4f6] border border-white/15 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
          >
            {inspectingItem.item.imageUrl && (
              <CroppedImage
                src={inspectingItem.item.imageUrl}
                alt={inspectingItem.item.name}
                crop={inspectingItem.item.imageCrop}
                title="點擊檢視完整圖片"
                onClick={() => {
                  playInspectSound();
                  setLightboxImage({
                    src: inspectingItem.item.imageUrl!,
                    title: inspectingItem.item.name
                  });
                }}
                containerClassName="w-full h-44 bg-[#1e2235] border-b border-white/10 shrink-0"
              />
            )}

            <div className="p-5 overflow-y-auto editor-scrollbar flex-1">
              <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-3 mb-3">
                <div className="min-w-0 flex-1">
                  <span className="text-[11px] font-bold text-gray-400 block mb-0.5">
                    {inspectingItem.label}
                  </span>
                  <h3
                    className={cn(
                      "text-xl font-black break-words",
                      inspectingItem.item.rarity === "none" || !inspectingItem.item.rarity
                        ? "text-white"
                        : RARITY_DETAIL_COLORS[inspectingItem.item.rarity]
                    )}
                  >
                    {inspectingItem.item.name}
                  </h3>
                </div>
                <button
                  onClick={() => setInspectingItem(null)}
                  className="p-1.5 text-gray-400 hover:text-white outline-none shrink-0"
                >
                  <Cross2Icon className="size-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 py-2 px-3 mb-3.5 rounded-xl bg-[#222639] border border-white/10 text-xs font-bold text-center">
                <span
                  className={
                    inspectingItem.item.rarity === "none" || !inspectingItem.item.rarity
                      ? "text-gray-200"
                      : RARITY_DETAIL_COLORS[inspectingItem.item.rarity]
                  }
                >
                  稀有度：{RARITY_LABELS[inspectingItem.item.rarity || "none"]}
                </span>
                <span className="opacity-40">|</span>
                <span className="text-amber-400">
                  價值：{Number(inspectingItem.item.cost || 0).toFixed(2)} GP
                </span>
                <span className="opacity-40">|</span>
                <span className="text-gray-200">
                  重量：{inspectingItem.item.weight || 0} lb
                </span>
              </div>

              <div className="text-[15px] leading-relaxed whitespace-pre-wrap break-words text-gray-100">
                {inspectingItem.item.description || "此物品尚無詳細描述。"}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Full Artwork Lightbox */}
      <LightboxOverlay
        src={lightboxImage?.src || null}
        title={lightboxImage?.title}
        onClose={() => setLightboxImage(null)}
      />

      {/* Simplified Item Add / Edit Modal */}
      {!isReadOnly && (addingItem !== null || editingId !== null) && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-mirage-950/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-[420px] max-h-[90vh] overflow-y-auto no-scrollbar shadow-2xl rounded-[1.5rem] animate-in zoom-in-95">
            {addingItem !== null && (
              <SimpleItemForm
                defaultCategory={addingItem}
                onSave={handleSaveItem}
                onCancel={() => setAddingItem(null)}
              />
            )}
            {editingId !== null && (
              <SimpleItemForm
                initialData={inventory.find(i => i.id === editingId)}
                onSave={handleSaveItem}
                onCancel={() => setEditingId(null)}
              />
            )}
          </div>
        </div>
      )}

      {/* Transfer Modal */}
      {!isReadOnly && transferringItem !== null && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-mirage-950/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-[320px] bg-white dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 p-5 rounded-[1.5rem] shadow-2xl animate-in zoom-in-95 flex flex-col gap-4">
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
                  setTransferTarget(val);
                  setTransferError(null);
                }}
              >
                <SelectTrigger className="w-full h-12 bg-mirage-50 dark:bg-mirage-900 rounded-2xl font-bold text-sm border-mirage-200 dark:border-mirage-800 shadow-inner px-4">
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
              <div className="flex items-center justify-between bg-mirage-50 dark:bg-mirage-900 rounded-full h-12 px-2 border border-mirage-200 dark:border-mirage-800 shadow-inner">
                <button
                  className="w-9 h-9 flex items-center justify-center text-mirage-500 hover:text-mirage-900 dark:hover:text-mirage-50 font-bold outline-none text-xl bg-white dark:bg-mirage-950 rounded-full shadow-sm transition-transform hover:scale-105"
                  onClick={() => {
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
                  className="w-9 h-9 flex items-center justify-center text-mirage-500 hover:text-mirage-900 dark:hover:text-mirage-50 font-bold outline-none text-xl bg-white dark:bg-mirage-950 rounded-full shadow-sm transition-transform hover:scale-105"
                  onClick={() => {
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

// Clean 2-tab form: Basic attributes & Image
function SimpleItemForm({ initialData, defaultCategory, onSave, onCancel }: any) {
  const [tab, setTab] = useState<"basic" | "image">("basic");
  const [form, setForm] = useState<any>({
    name: "",
    quantity: 1,
    weight: 1,
    cost: 0,
    category: defaultCategory || "backpack",
    rarity: "none",
    description: "",
    imageUrl: "",
    imageCrop: { ...DEFAULT_IMAGE_CROP },
    ...initialData
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handlePickOBRAsset = async () => {
    try {
      const assets = await OBR.assets.downloadImages(false);
      if (assets && assets.length > 0 && (assets[0] as any).image?.url) {
        setForm((prev: any) => ({
          ...prev,
          imageUrl: (assets[0] as any).image.url,
          imageCrop: { ...DEFAULT_IMAGE_CROP }
        }));
      }
    } catch (e) {}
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
    } catch (err) {
    } finally {
      e.target.value = "";
    }
  };

  return (
    <div className="border border-primary/20 bg-white dark:bg-mirage-950 p-4 rounded-[1.5rem] shadow-inner animate-in fade-in">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleLocalFileUpload}
      />

      <div className="flex bg-mirage-100 dark:bg-mirage-900/50 rounded-2xl p-1.5 mb-3.5 shadow-inner">
        <button
          type="button"
          onClick={() => {
            playClickSound();
            setTab("basic");
          }}
          className={cn(
            "flex-1 py-1.5 text-xs font-bold rounded-xl transition-all outline-none",
            tab === "basic"
              ? "bg-white dark:bg-mirage-800 text-[#bb99ff] shadow-sm border border-mirage-200/50 dark:border-mirage-700/50"
              : "text-mirage-500 hover:text-mirage-700 dark:hover:text-mirage-300 border border-transparent"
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
            "flex-1 py-1.5 text-xs font-bold rounded-xl transition-all outline-none",
            tab === "image"
              ? "bg-white dark:bg-mirage-800 text-[#bb99ff] shadow-sm border border-mirage-200/50 dark:border-mirage-700/50"
              : "text-mirage-500 hover:text-mirage-700 dark:hover:text-mirage-300 border border-transparent"
          )}
        >
          物品圖片
        </button>
      </div>

      {tab === "basic" && (
        <div className="flex flex-col gap-3">
          <div className="flex w-full items-center bg-mirage-50 dark:bg-mirage-900 rounded-2xl border border-mirage-200 dark:border-mirage-800/60 shadow-sm overflow-hidden h-11 divide-x divide-mirage-200 dark:divide-mirage-800">
            <div className="flex-1 h-full">
              <input
                type="text"
                placeholder="物品名稱"
                value={form.name}
                onChange={e => setForm({ ...form, name: e.target.value })}
                className={cn(
                  "w-full h-full bg-transparent px-4 text-sm font-bold outline-none placeholder:text-mirage-400",
                  form.rarity ? RARITY_COLORS[form.rarity] : RARITY_COLORS.none
                )}
              />
            </div>
            <div className="w-[80px] h-full bg-transparent shrink-0">
              <Select value={form.rarity || "none"} onValueChange={v => setForm({ ...form, rarity: v })}>
                <SelectTrigger className="w-full h-full border-none bg-transparent shadow-none focus:ring-0 text-[11px] font-bold rounded-none outline-none px-2">
                  <SelectValue placeholder="稀有度" />
                </SelectTrigger>
                <SelectContent position="popper" sideOffset={4} className="z-[9999] max-h-[160px] overflow-y-auto rounded-2xl">
                  {Object.keys(RARITY_LABELS).map(k => (
                    <SelectItem
                      key={k}
                      value={k}
                      className={cn("rounded-xl text-[11px] font-bold", RARITY_COLORS[k])}
                    >
                      {RARITY_LABELS[k]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="w-[80px] h-full bg-transparent shrink-0">
              <Select value={form.category} onValueChange={v => setForm({ ...form, category: v })}>
                <SelectTrigger className="w-full h-full border-none bg-transparent shadow-none focus:ring-0 text-[11px] font-bold rounded-none outline-none px-2">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper" sideOffset={4} className="z-[9999] max-h-[160px] overflow-y-auto rounded-2xl">
                  {INVENTORY_CATEGORIES.map(cat => (
                    <SelectItem key={cat.id} value={cat.id} className="rounded-xl text-[11px] font-bold">
                      {cat.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex w-full items-center bg-mirage-50 dark:bg-mirage-900 rounded-2xl border border-mirage-200 dark:border-mirage-800/60 shadow-sm overflow-hidden h-11 divide-x divide-mirage-200 dark:divide-mirage-800">
            <div className="flex-[1.2] flex items-center justify-between px-2 h-full min-w-0">
              <span className="text-[10px] font-bold text-mirage-500">數量</span>
              <div className="flex items-center shrink-0 gap-0.5">
                <button
                  type="button"
                  className="w-6 h-6 rounded-full flex items-center justify-center text-mirage-400 hover:text-mirage-900 dark:hover:text-mirage-50 hover:bg-white dark:hover:bg-mirage-950 font-bold outline-none text-sm"
                  onClick={() => setForm({ ...form, quantity: Math.max(1, form.quantity - 1) })}
                >
                  -
                </button>
                <input
                  type="number"
                  value={form.quantity}
                  className="w-8 text-center text-xs font-bold bg-transparent border-none p-0 outline-none [-moz-appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none text-mirage-900 dark:text-mirage-50"
                  onChange={e => setForm({ ...form, quantity: Number(e.target.value) })}
                />
                <button
                  type="button"
                  className="w-6 h-6 rounded-full flex items-center justify-center text-mirage-400 hover:text-mirage-900 dark:hover:text-mirage-50 hover:bg-white dark:hover:bg-mirage-950 font-bold outline-none text-sm"
                  onClick={() => setForm({ ...form, quantity: form.quantity + 1 })}
                >
                  +
                </button>
              </div>
            </div>

            <div className="flex-1 flex items-center justify-between px-2.5 h-full min-w-0">
              <span className="text-[10px] font-bold text-mirage-500">重(lb)</span>
              <input
                type="number"
                step="0.1"
                value={form.weight}
                className="w-10 text-right text-xs font-bold bg-transparent border-none p-0 outline-none [-moz-appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none text-mirage-900 dark:text-mirage-50"
                onChange={e => setForm({ ...form, weight: Number(e.target.value) })}
              />
            </div>

            <div className="flex-[1.2] flex items-center justify-between px-2.5 h-full min-w-0">
              <span className="text-[10px] font-bold text-mirage-500">價(gp)</span>
              <input
                type="number"
                step="0.1"
                value={form.cost}
                className="w-10 text-right text-xs font-bold bg-transparent border-none p-0 outline-none [-moz-appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none text-mirage-900 dark:text-mirage-50"
                onChange={e => setForm({ ...form, cost: Number(e.target.value) })}
              />
            </div>
          </div>

          <textarea
            className="flex min-h-[100px] w-full rounded-2xl border border-mirage-200 dark:border-mirage-800/60 bg-mirage-50 dark:bg-mirage-900 px-4 py-3 text-sm font-normal text-mirage-800 dark:text-mirage-200 shadow-sm resize-none leading-relaxed focus:bg-mirage-100/50 dark:focus:bg-mirage-800/30 transition-colors outline-none editor-scrollbar"
            placeholder="物品描述..."
            value={form.description}
            onChange={e => setForm({ ...form, description: e.target.value })}
          />
        </div>
      )}

      {tab === "image" && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePickOBRAsset}
              className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-mirage-50 dark:bg-mirage-900 hover:bg-mirage-100 dark:hover:bg-mirage-800 text-xs font-bold border border-mirage-200 dark:border-mirage-800 outline-none"
            >
              <UploadIcon className="size-3.5 text-[#bb99ff]" /> 圖庫選圖
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-mirage-50 dark:bg-mirage-900 hover:bg-mirage-100 dark:hover:bg-mirage-800 text-xs font-bold border border-mirage-200 dark:border-mirage-800 outline-none"
            >
              <ImageIcon className="size-3.5 text-amber-400" /> 本機上傳
            </button>
            {form.imageUrl && (
              <button
                type="button"
                onClick={() =>
                  setForm({ ...form, imageUrl: "", imageCrop: { ...DEFAULT_IMAGE_CROP } })
                }
                className="px-3 py-2.5 rounded-xl bg-mirage-50 dark:bg-mirage-900 text-xs font-bold text-rose-500 border border-mirage-200 dark:border-mirage-800 outline-none"
              >
                移除
              </button>
            )}
          </div>

          {form.imageUrl ? (
            <ImageCropper
              src={form.imageUrl}
              crop={form.imageCrop}
              aspectClassName="h-44"
              onChange={nextCrop => setForm({ ...form, imageCrop: nextCrop })}
            />
          ) : (
            <div className="w-full h-44 rounded-xl bg-mirage-50 dark:bg-mirage-900 border border-dashed border-mirage-300 dark:border-mirage-800 flex flex-col items-center justify-center text-mirage-400 text-xs font-bold gap-2">
              <ImageIcon className="size-6 opacity-40" />
              <span>尚未設定物品圖片</span>
            </div>
          )}
        </div>
      )}

      <div className="flex justify-end gap-2 mt-4 pt-3 border-t border-mirage-100 dark:border-mirage-800/50">
        <Button
          variant="ghost"
          className="rounded-full font-bold text-xs h-8 px-4 text-mirage-500 hover:text-mirage-900 dark:hover:text-mirage-50"
          onClick={() => {
            playClickSound();
            onCancel();
          }}
        >
          取消
        </Button>
        <Button
          style={{ backgroundColor: "#bb99ff", color: "#0f172a" }}
          className="rounded-full font-bold text-xs h-8 px-6 transition-opacity hover:opacity-80 shadow-sm border-none"
          onClick={() => {
            playClickSound();
            onSave(form);
          }}
          disabled={!form.name}
        >
          儲存
        </Button>
      </div>
    </div>
  );
}