import React, { useState, useEffect } from "react";
import OBR from "@owlbear-rodeo/sdk";
import { useTokenState, useTokenDispatch } from "../TokenContext";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { PlusIcon, Pencil1Icon, TrashIcon, ChevronDownIcon, DragHandleDots2Icon, UploadIcon, DownloadIcon, Cross2Icon } from "@radix-ui/react-icons";
import { cn } from "@/lib/utils";
import { InventoryItem, Currency } from "@/metadataHelpers/TokenType";
import { playClickSound, SyncInput, INVENTORY_CATEGORIES } from "../SheetComponents";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, DragEndEvent } from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { getPluginId, PLUGIN_METADATA_ID } from "@/getPluginId";
import { parseItems } from "../../metadataHelpers/itemMetadataHelpers";
import { getName } from "../../metadataHelpers/nameHelpers";
import LZString from "lz-string"; // Add lz-string for decompression

const SHOP_EVENT_CHANNEL = "com.yourname.character-sheet-extension/shop-events";
const EMBERS_SYNC_CHANNEL = "eu.armindo.embers/story-sync";

const RARITY_COLORS: Record<string, string> = {
  none: "text-mirage-900 dark:text-mirage-50",
  common: "text-slate-600 dark:text-slate-300",
  uncommon: "text-emerald-600 dark:text-emerald-400",
  rare: "text-blue-600 dark:text-blue-400",
  very_rare: "text-purple-600 dark:text-purple-400",
  legendary: "text-orange-500 dark:text-orange-400",
  artifact: "text-red-600 dark:text-red-500"
};

const RARITY_LABELS: Record<string, string> = {
  none: "無",
  common: "普通",
  uncommon: "非凡",
  rare: "稀有",
  very_rare: "極稀有",
  legendary: "傳說",
  artifact: "神器"
};

// 獨立的販賣音效設定
function playSellSound() {
  try {
    const audio = new Audio("/coin drop.mp3");
    audio.volume = 0.35;
    audio.play().catch(() => {});
  } catch (e) {}
}

const CoinsIcon = ({ className }: { className?: string }) => (
  <svg className={className} width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="8" cy="8" r="6" />
    <path d="M18.09 10.37A6 6 0 1 1 10.34 18" />
    <path d="M7 6h1v4" />
    <path d="M16.71 13.88l.7.71-2.82 2.82" />
  </svg>
);

const SortableInventoryItem = React.memo(function SortableInventoryItem({ item, isReadOnly, onEdit, onDelete, onTransfer, onSell }: any) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });
  const [confirmDelete, setConfirmDelete] = useState(false);

  const style = { transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 10 : 1, opacity: isDragging ? 0.8 : 1 };
  const nameColor = item.rarity ? RARITY_COLORS[item.rarity] || RARITY_COLORS.none : RARITY_COLORS.none;
  
  // 修改：將 300000 縮短為 60000 (1分鐘)
  const isNewItem = item.addedAt && (Date.now() - item.addedAt < 60000);

  return (
    <div ref={setNodeRef} style={style} className={cn("group/row relative flex items-start gap-2 text-xs border-b border-mirage-100 dark:border-mirage-800/50 last:border-b-0 py-2.5 px-3 transition-colors bg-white dark:bg-mirage-900/40", isDragging && "rounded-2xl shadow-lg border border-primary/30")}>
      {!isReadOnly && <div className="mt-0.5 cursor-grab text-mirage-400 hover:text-primary outline-none shrink-0" {...attributes} {...listeners}><DragHandleDots2Icon className="size-4" /></div>}
      <div className="flex flex-col min-w-0 flex-grow">
        <div className="grid grid-cols-[1fr_30px_40px_40px] gap-2 items-start w-full pr-1">
          <div className="flex flex-col gap-0.5 min-w-0">
            <span className={cn("font-bold text-[15px] flex items-center gap-1.5 truncate", nameColor)}>
              {/* 新增光球提示 */}
              {isNewItem && <div className="w-2 h-2 rounded-full bg-yellow-400 shadow-[0_0_8px_rgba(250,204,21,0.8)] animate-pulse shrink-0" title="新物品" />}
              {item.name}
              {item.isAttuned && <span className="text-[17px] bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300 px-1 py-0.5 rounded font-black leading-none shrink-0" title="需要同調">同調</span>}
            </span>
            {item.cost ? <span className="text-[12px] text-amber-600 dark:text-amber-400 font-bold">{item.cost} GP</span> : null}
          </div>
          <div className="text-center font-mono font-bold text-mirage-700 dark:text-mirage-300 pt-0.5">{item.quantity}</div>
          <div className="text-center font-mono text-mirage-400 pt-0.5">{item.weight}</div>
          <div className="text-center font-mono font-bold text-mirage-900 dark:text-mirage-100 pt-0.5 relative">
            <span className="group-hover/row:opacity-0 transition-opacity">{(item.weight * item.quantity).toFixed(1)}</span>
          </div>
        </div>
        {item.description && <div className="mt-1 text-[13px] text-mirage-500 dark:text-mirage-300 whitespace-pre-wrap pr-16">{item.description}</div>}
      </div>

      {!isReadOnly && (
        <div className="absolute right-2 top-2 flex gap-1 opacity-0 group-hover/row:opacity-100 transition-opacity bg-white/95 dark:bg-mirage-900/95 backdrop-blur-sm px-1.5 py-1 rounded-xl shadow-sm border border-mirage-200 dark:border-mirage-700 z-10">
          <button onClick={(e) => { e.stopPropagation(); playClickSound(); onSell(item.id); }} className="p-1 text-mirage-400 hover:text-amber-500 outline-none" title="販賣物品">
            <CoinsIcon className="size-3.5" />
          </button>
          <button onClick={(e) => { e.stopPropagation(); playClickSound(); onTransfer(item.id); }} className="p-1 text-mirage-400 hover:text-emerald-500 outline-none" title="轉移物品">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 12 20 22 4 22 4 12" /><rect x="2" y="7" width="20" height="5" /><line x1="12" y1="22" x2="12" y2="7" /><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z" /><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z" /></svg>
          </button>
          <button onClick={(e) => { e.stopPropagation(); playClickSound(); onEdit(item.id); }} className="p-1 text-mirage-400 hover:text-primary outline-none" title="編輯物品"><Pencil1Icon className="size-3.5" /></button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              playClickSound();
              if (confirmDelete) {
                onDelete(item.id);
              } else {
                setConfirmDelete(true);
                setTimeout(() => setConfirmDelete(false), 3000);
              }
            }}
            className={cn("p-1 outline-none transition-colors", confirmDelete ? "text-red-500" : "text-mirage-400 hover:text-red-500")}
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
  const [shops, setShops] = useState<any[]>([]);
  const [isGM, setIsGM] = useState(false);

  useEffect(() => {
    OBR.player.getRole().then(role => setIsGM(role === "GM"));

    const handleSync = (msg: any) => {
      let data = msg.data;

      // Decompress data if it is a compressed string
      if (typeof data === "string") {
        try {
          data = JSON.parse(LZString.decompressFromUTF16(data));
        } catch (e) {
          console.warn("Failed to decompress broadcast message", e);
        }
      }

      if (data && data.type === "SYNC_SHOPS") {
        setShops(data.shops || []);
      } else if (data && data.type === "SYNC_FULL_STATE") {
        setShops(data.data?.shops || []);
      }
    };

    const unsub = OBR.broadcast.onMessage(EMBERS_SYNC_CHANNEL, handleSync);

    // Request shop data from GM when component mounts
    OBR.broadcast.sendMessage(EMBERS_SYNC_CHANNEL, { type: "REQUEST_SHOPS" }, { destination: "ALL" });

    return () => unsub();
  }, []);

  const visibleShops = isGM ? shops : shops.filter((s: any) => s.isVisible);

  const [addingItem, setAddingItem] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [collapsedTags, setCollapsedTags] = useState<Record<string, boolean>>({});
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  const [transferringItem, setTransferringItem] = useState<string | null>(null);
  const [transferTarget, setTransferTarget] = useState<string>("");
  const [transferQty, setTransferQty] = useState<number>(1);
  const [isProcessingTransfer, setIsProcessingTransfer] = useState<boolean>(false);
  const [availableTokens, setAvailableTokens] = useState<{ id: string, name: string, image: string }[]>([]);
  const [transferError, setTransferError] = useState<string | null>(null);

  const [sellingItem, setSellingItem] = useState<string | null>(null);
  const [sellTargetShopId, setSellTargetShopId] = useState<string>("");
  const [sellQty, setSellQty] = useState<number>(1);
  const [isProcessingSell, setIsProcessingSell] = useState<boolean>(false);
  const [sellError, setSellError] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const inventory = token.inventory || [];
  const currency = token.currency || { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };

  const itemToTransfer = transferringItem ? inventory.find(i => i.id === transferringItem) : null;
  const itemToSell = sellingItem ? inventory.find(i => i.id === sellingItem) : null;
  const selectedShop = shops.find((s: any) => s.id === sellTargetShopId);

  useEffect(() => {
    if (transferringItem) {
      OBR.scene.items.getItems()
        .then(items => {
          const parsedTokens = parseItems(items);
          const currentMeta = (token.item.metadata[PLUGIN_METADATA_ID] as any) || {};
          const currentCategory = currentMeta.sheetCategory || "uncategorized";

          const sameGroupTokens = parsedTokens.filter(t => {
            const targetMeta = (t.item.metadata[PLUGIN_METADATA_ID] as any) || {};
            const targetCategory = targetMeta.sheetCategory || "uncategorized";
            return targetCategory === currentCategory && t.item.id !== token.item.id;
          });

          const filtered = sameGroupTokens.map(t => {
            return {
              id: t.item.id,
              name: getName(t.item),
              image: (t.item as any).image?.url || ""
            };
          });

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
    let updatedInventory = [...inventory];
    if (itemData.id) {
      const idx = updatedInventory.findIndex(i => i.id === itemData.id);
      if (idx !== -1) updatedInventory[idx] = itemData;
      else updatedInventory.push(itemData);
    } else {
      itemData.id = Date.now().toString() + Math.random().toString(36).substring(2, 7);
      updatedInventory.push(itemData);
    }
    updateTokenData("inventory", updatedInventory);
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
    reader.onload = async (event) => {
      try {
        const json = JSON.parse(event.target?.result as string);
        if (Array.isArray(json)) {
          const newItems = json.map(i => ({
            ...i,
            id: Date.now().toString() + Math.random().toString(36).substring(2, 7)
          }));
          updateTokenData("inventory", [...inventory, ...newItems]);
          alert("背包匯入成功！");
        } else {
          alert("格式不正確，必須是物品陣列。");
        }
      } catch (err) {
        alert("解析發生錯誤！");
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
      const targetInventory = targetParsed.inventory || [];
      const targetCurrency = targetParsed.currency || { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };

      const coinWeight = (targetCurrency.cp + targetCurrency.sp + targetCurrency.ep + targetCurrency.gp + targetCurrency.pp) / 50;
      const simulatedInventory = [...targetInventory];
      const existingIndex = simulatedInventory.findIndex(i => i.name === itemToTransfer.name);

      if (existingIndex !== -1) {
        simulatedInventory[existingIndex] = { ...simulatedInventory[existingIndex], quantity: simulatedInventory[existingIndex].quantity + transferQty };
      } else {
        simulatedInventory.push({ ...itemToTransfer, quantity: transferQty });
      }

      const newItemsWeight = simulatedInventory.reduce((acc, item) => acc + (item.weight * item.quantity), 0);
      let newActiveContainersWeight = 0;
      INVENTORY_CATEGORIES.forEach(cat => {
        if (simulatedInventory.some(i => i.category === cat.id)) {
          newActiveContainersWeight += cat.weight || 0;
        }
      });

      const targetMaxCapacity = (targetParsed.abilities?.str || 10) * 15;
      const newTotalWeight = coinWeight + newItemsWeight + newActiveContainersWeight;

      if (newTotalWeight > targetMaxCapacity) {
        setTransferError(`目標角色最大負重為 ${targetMaxCapacity} lb，此次轉移後會達到 ${newTotalWeight.toFixed(1)} lb，無法轉移。`);
        setIsProcessingTransfer(false);
        return;
      }

      await OBR.scene.items.updateItems([transferTarget], (items) => {
        const target = items[0];
        const invKey = getPluginId("inventory");
        const targetMeta = (target.metadata[PLUGIN_METADATA_ID] as any) || {};
        const rawInv = target.metadata[invKey] || targetMeta.inventory || [];
        const targetInventory = Array.isArray(rawInv) ? [...rawInv] : [];

        const existingIndex = targetInventory.findIndex((i: any) => i.name === itemToTransfer.name);
        if (existingIndex !== -1) {
          const updatedItem = { ...targetInventory[existingIndex] };
          updatedItem.quantity += transferQty;
          targetInventory[existingIndex] = updatedItem;
        } else {
          targetInventory.push({ ...itemToTransfer, id: Date.now().toString(), quantity: transferQty });
        }

        target.metadata[invKey] = targetInventory;

        if (targetMeta.inventory !== undefined) {
          const newMeta = { ...targetMeta };
          delete newMeta.inventory;
          target.metadata[PLUGIN_METADATA_ID] = newMeta;
        }
      });

      const remainingQty = itemToTransfer.quantity - transferQty;
      if (remainingQty <= 0) {
        deleteTokenArrayItem("inventory", transferringItem);
      } else {
        updateTokenArrayItem("inventory", transferringItem, { quantity: remainingQty });
      }

      setTransferringItem(null);
    } catch (error) {
      console.error("Transfer failed:", error);
      setTransferError("轉移失敗，找不到目標對象。");
    } finally {
      setIsProcessingTransfer(false);
    }
  };

  const executeSell = async () => {
    if (!sellTargetShopId || sellQty <= 0 || !itemToSell || isProcessingSell) return;
    playClickSound();
    setIsProcessingSell(true);

    const shop = shops.find((s: any) => s.id === sellTargetShopId);
    if (!shop) {
        setSellError("找不到目標商店");
        setIsProcessingSell(false);
        return;
    }

    const effectiveMultiplier = Math.min(1, shop.priceMultiplier || 1);
    const unitSellPrice = Number(((itemToSell.cost || 0) * effectiveMultiplier).toFixed(2));

    OBR.broadcast.sendMessage(SHOP_EVENT_CHANNEL, {
        type: "SELL_REQUEST",
        transactionId: Math.random().toString(36).substring(2, 9),
        shopId: shop.id,
        item: itemToSell,
        quantity: sellQty,
        price: unitSellPrice,
        targetTokenId: token.item.id
    }, { destination: "ALL" });

    playSellSound();
    setSellingItem(null);
    setIsProcessingSell(false);
  };

  const handleConsolidateCurrency = () => {
    playClickSound();
    const totalCP =
      (currency.cp || 0) +
      ((currency.sp || 0) * 10) +
      ((currency.ep || 0) * 50) +
      ((currency.gp || 0) * 100) +
      ((currency.pp || 0) * 1000);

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
  const itemsWeight = inventory.reduce((acc, item) => acc + (item.weight * item.quantity), 0);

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

  const totalGP = (currency.cp / 100) + (currency.sp / 10) + (currency.ep / 2) + currency.gp + (currency.pp * 10);

  const renderCurrencyInput = (label: string, subLabel: string, key: keyof Currency, textColorClass: string) => (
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
        className={cn("w-full h-6 text-center text-[13px] font-bold bg-mirage-100/50 dark:bg-mirage-950/50 rounded-full border-none shadow-inner p-0 focus:ring-1 focus:ring-current outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none [-moz-appearance:textfield]", textColorClass)}
      />
    </div>
  );

  return (
    <div className="m-0 flex flex-col gap-4 pb-20 relative overflow-x-hidden">
      <div className="flex items-center justify-between z-20 sticky top-0 bg-mirage-50/95 dark:bg-mirage-950/95 backdrop-blur-md py-2 border-b border-mirage-200 dark:border-mirage-800">
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="w-[120px] h-9 bg-white dark:bg-mirage-900 rounded-full font-bold text-xs shadow-sm border border-mirage-200 dark:border-mirage-800"><SelectValue placeholder="所有物品" /></SelectTrigger>
          <SelectContent position="popper" sideOffset={4} className="z-[9999] rounded-2xl max-h-[160px] overflow-y-auto">
            <SelectItem value="all" className="rounded-xl">所有物品</SelectItem>
            {INVENTORY_CATEGORIES.map(cat => <SelectItem key={cat.id} value={cat.id} className="rounded-xl">{cat.name}</SelectItem>)}
          </SelectContent>
        </Select>

        {!isReadOnly && (
          <div className="flex items-center gap-2">
            <label className="flex items-center justify-center w-8 h-8 bg-white/50 dark:bg-mirage-900/50 hover:bg-mirage-100 dark:hover:bg-mirage-800 text-mirage-600 dark:text-mirage-300 rounded-full cursor-pointer transition-colors shadow-sm outline-none border border-dashed border-mirage-300 dark:border-mirage-700" title="匯入背包 JSON">
              <UploadIcon className="size-4" />
              <input type="file" accept=".json" className="hidden" onChange={handleImportInventory} />
            </label>
            <button onClick={handleExportInventory} className="flex items-center justify-center w-8 h-8 bg-white/50 dark:bg-mirage-900/50 hover:bg-mirage-100 dark:hover:bg-mirage-800 text-mirage-600 dark:text-mirage-300 rounded-full cursor-pointer transition-colors shadow-sm outline-none border border-dashed border-mirage-300 dark:border-mirage-700" title="匯出背包 JSON">
              <DownloadIcon className="size-4" />
            </button>
            <Button variant="outline" className="h-9 rounded-full text-xs font-bold border-dashed border-mirage-300 dark:border-mirage-700 bg-white/50 dark:bg-mirage-900/50 hover:bg-mirage-100" onClick={() => { playClickSound(); setAddingItem(addingItem ? null : "backpack"); }}>
              <PlusIcon className="mr-1 size-3.5" /> 新增物品
            </Button>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3 p-4 rounded-[1.5rem] border shadow-sm bg-white dark:bg-mirage-900/40 border-mirage-200 dark:border-mirage-800">
        <div className="grid grid-cols-3 gap-2">
          {renderCurrencyInput("金幣", "GP", "gp", "text-amber-600 dark:text-amber-400")}
          {renderCurrencyInput("銀幣", "SP", "sp", "text-slate-500 dark:text-slate-400")}
          {renderCurrencyInput("銅幣", "CP", "cp", "text-orange-600 dark:text-orange-400")}
          {renderCurrencyInput("白金幣", "PP", "pp", "text-sky-600 dark:text-sky-400")}
          {renderCurrencyInput("銀金幣", "EP", "ep", "text-indigo-500 dark:text-amber-300")}
          <div className="flex flex-col items-center justify-center p-1.5 rounded-2xl border border-transparent bg-transparent">
            <div className="flex flex-col items-center justify-center p-1.5 rounded-2xl border border-transparent bg-transparent relative group">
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
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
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
        </div>

        <div className="mt-2 pt-3 border-t border-mirage-100 dark:border-mirage-800/50">
          <div className="flex justify-between text-[14px] font-bold mb-1.5 px-1">
            <span className="text-mirage-600 dark:text-mirage-400">
              負重狀況
              {weightWarning && <span className={cn("ml-1", weightColor)}>{weightWarning}</span>}
            </span>
            <span className={cn("transition-colors", weightColor)}>{totalWeight.toFixed(1)} / {maxCapacity} lb</span>
          </div>
          <div className="w-full h-2.5 bg-mirage-100 dark:bg-mirage-950 rounded-full overflow-hidden shadow-inner">
            <div className={cn("h-full transition-all duration-500", barColor)} style={{ width: `${Math.min(100, (totalWeight / maxCapacity) * 100)}%` }} />
          </div>
          <div className="text-[12px] font-bold text-mirage-400 text-right mt-1.5 pr-1">
            硬幣 {coinWeight.toFixed(1)} lb | 內容物 {itemsWeight.toFixed(1)} lb | 容器 {activeContainersWeight} lb
          </div>
        </div>
      </div>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <div className="flex flex-col gap-4 mt-2">
          {INVENTORY_CATEGORIES.map(cat => {
            if (categoryFilter !== "all" && categoryFilter !== cat.id) return null;

            const catItems = inventory.filter(i => i.category === cat.id);

            if (catItems.length === 0 && cat.id !== "equipped" && cat.id !== "backpack" && addingItem !== cat.id) {
              return null;
            }

            const baseWeight = cat.weight || 0;
            const itemsInCatWeight = catItems.reduce((acc, item) => acc + (item.weight * item.quantity), 0);
            const catTotalWeight = (catItems.length > 0 ? baseWeight : 0) + itemsInCatWeight;

            return (
              <div key={cat.id} className="flex flex-col gap-2 group">
                <div className="flex items-center justify-between bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 p-3.5 rounded-2xl cursor-pointer hover:bg-mirage-100 dark:hover:bg-mirage-800 transition-colors select-none shadow-sm" onClick={() => { playClickSound(); setCollapsedTags(p => ({ ...p, [cat.id]: !p[cat.id] })); }}>
                  <div className="flex items-center gap-3">
                    <div className="w-1.5 h-6 rounded-full bg-mirage-400"></div>
                    <h4 className="text-[15px] font-bold text-mirage-900 dark:text-mirage-50">{cat.name}</h4>
                    <span className="text-[10px] font-bold text-mirage-400 bg-mirage-50 dark:bg-mirage-950 px-2 py-0.5 rounded-full">{catItems.length}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-mirage-500 dark:text-mirage-400 mr-1">{catTotalWeight.toFixed(1)} lb</span>
                    {!isReadOnly && (
                      <button
                        onClick={(e) => { e.stopPropagation(); playClickSound(); setAddingItem(cat.id); }}
                        className="w-6 h-6 flex items-center justify-center rounded-full bg-mirage-200 dark:bg-mirage-800 text-mirage-700 dark:text-mirage-300 hover:bg-[#bb99ff] hover:text-mirage-950 transition-all shadow-sm outline-none shrink-0"
                        title="新增物品至此分類"
                      >
                        <PlusIcon className="size-4" />
                      </button>
                    )}
                    <ChevronDownIcon className={cn("size-5 text-mirage-400 transition-transform", collapsedTags[cat.id] && "-rotate-90")} />
                  </div>
                </div>

                {!collapsedTags[cat.id] && (
                  <div className="flex flex-col bg-white dark:bg-mirage-900/40 border border-mirage-200/60 dark:border-mirage-800/50 rounded-2xl shadow-sm overflow-hidden">
                    {catItems.length > 0 && (
                      <div className="grid grid-cols-[1fr_30px_40px_40px] gap-2 items-center text-[10px] font-black text-mirage-500 dark:text-mirage-400 bg-mirage-50/50 dark:bg-mirage-950/50 border-b border-mirage-200 dark:border-mirage-800 py-1.5 px-3 pl-8">
                        <div>物品名稱</div>
                        <div className="text-center">數量</div>
                        <div className="text-center">單重</div>
                        <div className="text-center">總重</div>
                      </div>
                    )}
                    <SortableContext items={catItems.map((i: any) => i.id)} strategy={verticalListSortingStrategy}>
                      {catItems.map((item: any) => (
                        <SortableInventoryItem 
                          key={item.id} 
                          item={item} 
                          isReadOnly={isReadOnly} 
                          onEdit={(id: string) => setEditingId(prev => prev === id ? null : id)} 
                          onDelete={handleDeleteItem} 
                          onTransfer={(id: string) => setTransferringItem(id)} 
                          onSell={(id: string) => { setSellingItem(id); setSellQty(1); setSellError(null); setSellTargetShopId(""); }} 
                        />
                      ))}
                    </SortableContext>
                    {catItems.length === 0 && <div className="text-center text-xs font-bold text-mirage-400 py-4">此分類沒有物品</div>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </DndContext>

      {(!isReadOnly && (addingItem !== null || editingId !== null)) && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-mirage-950/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-[420px] max-h-[90vh] overflow-y-auto no-scrollbar shadow-2xl rounded-[1.5rem] animate-in zoom-in-95">
            {addingItem !== null && (
              <ItemForm defaultCategory={addingItem} onSave={handleSaveItem} onCancel={() => setAddingItem(null)} />
            )}
            {editingId !== null && (
              <ItemForm initialData={inventory.find(i => i.id === editingId)} onSave={handleSaveItem} onCancel={() => setEditingId(null)} />
            )}
          </div>
        </div>
      )}

      {(!isReadOnly && transferringItem !== null) && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-mirage-950/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-[320px] bg-white dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 p-5 rounded-[1.5rem] shadow-2xl animate-in zoom-in-95 flex flex-col gap-4">
            <h3 className="text-lg font-black text-mirage-900 dark:text-mirage-50">轉移物品給...</h3>

            <div className="flex flex-col items-center justify-center my-1">
              <span className={cn("text-2xl font-black truncate w-full text-center drop-shadow-sm", itemToTransfer?.rarity ? RARITY_COLORS[itemToTransfer.rarity] : RARITY_COLORS.none)}>
                {itemToTransfer?.name}
              </span>
              <div className="flex items-center justify-center gap-3 mt-4">
                <div className="flex items-center gap-1.5 bg-mirage-100/50 dark:bg-mirage-800/80 px-3 py-1.5 rounded-full border border-mirage-200 dark:border-mirage-700 shadow-sm min-w-[90px] justify-center">
                  <span className="text-[10px] font-bold text-mirage-500">總重</span>
                  <span className="text-xs font-black text-mirage-700 dark:text-mirage-200">{((itemToTransfer?.weight || 0) * transferQty).toFixed(1)} lb</span>
                </div>
                <div className="flex items-center gap-1.5 bg-mirage-100/50 dark:bg-mirage-800/80 px-3 py-1.5 rounded-full border border-mirage-200 dark:border-mirage-700 shadow-sm min-w-[90px] justify-center">
                  <span className="text-[10px] font-bold text-mirage-500">價值</span>
                  <span className="text-xs font-black text-mirage-700 dark:text-mirage-200">{((itemToTransfer?.cost || 0) * transferQty).toFixed(2)} GP</span>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2 mt-2">
              <label className="text-xs font-bold text-mirage-500 ml-1">選擇轉移目標</label>
              <Select value={transferTarget} onValueChange={(val) => { setTransferTarget(val); setTransferError(null); }}>
                <SelectTrigger className="w-full h-12 bg-mirage-50 dark:bg-mirage-900 rounded-2xl font-bold text-sm border-mirage-200 dark:border-mirage-800 shadow-inner px-4">
                  <SelectValue placeholder="請選擇同隊伍的角色" />
                </SelectTrigger>
                <SelectContent position="popper" sideOffset={4} className="z-[9999] rounded-2xl max-h-[160px] overflow-y-auto">
                  {availableTokens.length === 0 ? (
                    <div className="p-3 text-xs text-center text-mirage-400 font-bold">附近沒有其他隊伍成員</div>
                  ) : (
                    availableTokens.map(t => (
                      <SelectItem key={t.id} value={t.id} className="rounded-xl">
                        <div className="flex items-center gap-2">
                          {t.image && <img src={t.image} alt={t.name} className="w-5 h-5 rounded-full object-cover border border-mirage-200 dark:border-mirage-700" />}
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
                <button className="w-9 h-9 flex items-center justify-center text-mirage-500 hover:text-mirage-900 dark:hover:text-mirage-50 font-bold outline-none text-xl bg-white dark:bg-mirage-950 rounded-full shadow-sm transition-transform hover:scale-105" onClick={() => { setTransferQty(Math.max(1, transferQty - 1)); setTransferError(null); }}>-</button>
                <input type="number" value={transferQty} className="w-16 text-center text-lg font-black bg-transparent border-none p-0 outline-none [-moz-appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none text-mirage-900 dark:text-mirage-50" onChange={e => {
                  const val = Number(e.target.value);
                  const max = itemToTransfer?.quantity || 1;
                  setTransferQty(Math.min(Math.max(1, val), max));
                  setTransferError(null);
                }} />
                <button className="w-9 h-9 flex items-center justify-center text-mirage-500 hover:text-mirage-900 dark:hover:text-mirage-50 font-bold outline-none text-xl bg-white dark:bg-mirage-950 rounded-full shadow-sm transition-transform hover:scale-105" onClick={() => {
                  const max = itemToTransfer?.quantity || 1;
                  setTransferQty(Math.min(max, transferQty + 1));
                  setTransferError(null);
                }}>+</button>
              </div>
            </div>

            {transferError && (
              <div className="text-xs font-bold text-red-500 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 p-2.5 rounded-xl text-center leading-relaxed">
                {transferError}
              </div>
            )}

            <div className="flex justify-end gap-2 mt-2 pt-3 border-t border-mirage-100 dark:border-mirage-800/50">
              <Button variant="ghost" className="rounded-full font-bold text-xs h-9 px-4 text-mirage-500 hover:text-mirage-900 dark:hover:text-mirage-50" onClick={() => { playClickSound(); setTransferringItem(null); setTransferError(null); }}>取消</Button>
              <Button style={{ backgroundColor: "#bb99ff", color: "#0f172a" }} className="rounded-full font-bold text-xs h-9 px-6 transition-opacity hover:opacity-80 shadow-sm border-none" onClick={executeTransfer} disabled={!transferTarget || transferQty <= 0 || isProcessingTransfer}>
                {isProcessingTransfer ? "處理中..." : "確認轉移"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 販售物品彈出視窗 */}
      {(!isReadOnly && sellingItem !== null) && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-mirage-950/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-[320px] bg-white dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 p-5 rounded-[1.5rem] shadow-2xl animate-in zoom-in-95 flex flex-col gap-4">
            <h3 className="text-lg font-black text-mirage-900 dark:text-mirage-50">販賣物品給...</h3>

            <div className="flex flex-col items-center justify-center my-1">
              <span className={cn("text-2xl font-black truncate w-full text-center drop-shadow-sm", itemToSell?.rarity ? RARITY_COLORS[itemToSell.rarity] : RARITY_COLORS.none)}>
                {itemToSell?.name}
              </span>
              <div className="flex items-center justify-center gap-3 mt-4">
                <div className="flex items-center gap-1.5 bg-mirage-100/50 dark:bg-mirage-800/80 px-3 py-1.5 rounded-full border border-mirage-200 dark:border-mirage-700 shadow-sm min-w-[90px] justify-center">
                  <span className="text-[10px] font-bold text-mirage-500">預計獲得</span>
                  <span className="text-xs font-black text-amber-500">
                    {selectedShop && itemToSell
                      ? (
                          Number(
                            ((itemToSell.cost || 0) * Math.min(1, selectedShop.priceMultiplier || 1)).toFixed(2)
                          ) * sellQty
                        ).toFixed(2)
                      : "0.00"}{" "}
                    GP
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2 mt-2">
              <label className="text-xs font-bold text-mirage-500 ml-1">選擇目標商店</label>
              <Select value={sellTargetShopId} onValueChange={(val) => { setSellTargetShopId(val); setSellError(null); }}>
                <SelectTrigger className="w-full h-12 bg-mirage-50 dark:bg-mirage-900 rounded-2xl font-bold text-sm border-mirage-200 dark:border-mirage-800 shadow-inner px-4">
                  <SelectValue placeholder="請選擇目前可見的商店" />
                </SelectTrigger>
                <SelectContent position="popper" sideOffset={4} className="z-[9999] rounded-2xl max-h-[160px] overflow-y-auto">
                  {visibleShops.length === 0 ? (
                    <div className="p-3 text-xs text-center text-mirage-400 font-bold">附近沒有營業中的商店</div>
                  ) : (
                    visibleShops.map((s: any) => (
                      <SelectItem key={s.id} value={s.id} className="rounded-xl">
                        <span className="font-bold">{s.name}</span>
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-2">
              <label className="text-xs font-bold text-mirage-500 ml-1">販售數量</label>
              <div className="flex items-center justify-between bg-mirage-50 dark:bg-mirage-900 rounded-full h-12 px-2 border border-mirage-200 dark:border-mirage-800 shadow-inner">
                <button className="w-9 h-9 flex items-center justify-center text-mirage-500 hover:text-mirage-900 dark:hover:text-mirage-50 font-bold outline-none text-xl bg-white dark:bg-mirage-950 rounded-full shadow-sm transition-transform hover:scale-105" onClick={() => { setSellQty(Math.max(1, sellQty - 1)); setSellError(null); }}>-</button>
                <input type="number" value={sellQty} className="w-16 text-center text-lg font-black bg-transparent border-none p-0 outline-none [-moz-appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none text-mirage-900 dark:text-mirage-50" onChange={e => {
                  const val = Number(e.target.value);
                  const max = itemToSell?.quantity || 1;
                  setSellQty(Math.min(Math.max(1, val), max));
                  setSellError(null);
                }} />
                <button className="w-9 h-9 flex items-center justify-center text-mirage-500 hover:text-mirage-900 dark:hover:text-mirage-50 font-bold outline-none text-xl bg-white dark:bg-mirage-950 rounded-full shadow-sm transition-transform hover:scale-105" onClick={() => {
                  const max = itemToSell?.quantity || 1;
                  setSellQty(Math.min(max, sellQty + 1));
                  setSellError(null);
                }}>+</button>
              </div>
            </div>

            {sellError && (
              <div className="text-xs font-bold text-red-500 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 p-2.5 rounded-xl text-center leading-relaxed">
                {sellError}
              </div>
            )}

            <div className="flex justify-end gap-2 mt-2 pt-3 border-t border-mirage-100 dark:border-mirage-800/50">
              <Button variant="ghost" className="rounded-full font-bold text-xs h-9 px-4 text-mirage-500 hover:text-mirage-900 dark:hover:text-mirage-50" onClick={() => { playClickSound(); setSellingItem(null); setSellError(null); }}>取消</Button>
              <Button style={isProcessingSell ? { backgroundColor: "#4b5563", color: "#9ca3af" } : { backgroundColor: "#bb99ff", color: "#0f172a" }} className={cn("w-24 rounded-full font-bold text-xs h-9 transition-opacity shadow-sm border-none", isProcessingSell ? "cursor-wait" : "hover:opacity-80")} onClick={executeSell} disabled={!sellTargetShopId || sellQty <= 0 || isProcessingSell}>
                {isProcessingSell ? "處理中" : "確認出售"}
              </Button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

function ItemForm({ initialData, defaultCategory, onSave, onCancel }: any) {
  const [form, setForm] = useState<any>({
    name: "", quantity: 1, weight: 1, cost: 0, category: defaultCategory || "backpack", rarity: "none", isAttuned: false, description: "",
    ...initialData
  });

  return (
    <div className="border border-primary/20 bg-white dark:bg-mirage-950 p-4 rounded-[1.5rem] shadow-inner animate-in fade-in">
      <div className="flex w-full items-center bg-mirage-50 dark:bg-mirage-900 rounded-2xl border border-mirage-200 dark:border-mirage-800/60 shadow-sm overflow-hidden h-11 divide-x divide-mirage-200 dark:divide-mirage-800 transition-colors focus-within:bg-mirage-100/50 dark:focus-within:bg-mirage-800/30 mb-3">
        <div className="flex-1 h-full">
          <input type="text" placeholder="物品名稱" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className={cn("w-full h-full bg-transparent px-4 text-sm font-bold outline-none placeholder:text-mirage-400", form.rarity ? RARITY_COLORS[form.rarity] : RARITY_COLORS.none)} />
        </div>
        <div className="w-[80px] h-full bg-transparent shrink-0">
          <Select value={form.rarity || "none"} onValueChange={v => setForm({ ...form, rarity: v })}>
            <SelectTrigger className="w-full h-full border-none bg-transparent shadow-none focus:ring-0 text-[11px] font-bold rounded-none outline-none px-2"><SelectValue placeholder="稀有度" /></SelectTrigger>
            <SelectContent position="popper" sideOffset={4} className="z-[9999] max-h-[160px] overflow-y-auto rounded-2xl">
              {Object.keys(RARITY_LABELS).map(k => <SelectItem key={k} value={k} className={cn("rounded-xl text-[11px] font-bold", RARITY_COLORS[k])}>{RARITY_LABELS[k]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="w-[80px] h-full bg-transparent shrink-0">
          <Select value={form.category} onValueChange={v => setForm({ ...form, category: v })}>
            <SelectTrigger className="w-full h-full border-none bg-transparent shadow-none focus:ring-0 text-[11px] font-bold rounded-none outline-none px-2"><SelectValue /></SelectTrigger>
            <SelectContent position="popper" sideOffset={4} className="z-[9999] max-h-[160px] overflow-y-auto rounded-2xl">
              {INVENTORY_CATEGORIES.map(cat => <SelectItem key={cat.id} value={cat.id} className="rounded-xl text-[11px] font-bold">{cat.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex w-full items-center bg-mirage-50 dark:bg-mirage-900 rounded-2xl border border-mirage-200 dark:border-mirage-800/60 shadow-sm overflow-hidden mb-3 h-11 divide-x divide-mirage-200 dark:divide-mirage-800 transition-colors">
        <div className="flex-[1.2] flex items-center justify-between px-2 h-full min-w-0 bg-transparent focus-within:bg-mirage-100/50 dark:focus-within:bg-mirage-800/30">
          <div className="flex items-center gap-1 text-mirage-500 shrink-0 pointer-events-none">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="12 2 2 7 12 12 22 7 12 2" />
              <polyline points="2 17 12 22 22 17" />
              <polyline points="2 12 17 22 12" />
            </svg>
            <span className="text-[10px] font-bold">數量</span>
          </div>
          <div className="flex items-center shrink-0 gap-0.5">
            <button className="w-6 h-6 rounded-full flex items-center justify-center text-mirage-400 hover:text-mirage-900 dark:hover:text-mirage-50 hover:bg-white dark:hover:bg-mirage-950 font-bold outline-none text-sm transition-colors" onClick={() => setForm({ ...form, quantity: Math.max(1, form.quantity - 1) })}>-</button>
            <input type="number" value={form.quantity} className="w-8 text-center text-xs font-bold bg-transparent border-none p-0 outline-none [-moz-appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none text-mirage-900 dark:text-mirage-50" onChange={e => setForm({ ...form, quantity: Number(e.target.value) })} />
            <button className="w-6 h-6 rounded-full flex items-center justify-center text-mirage-400 hover:text-mirage-900 dark:hover:text-mirage-50 hover:bg-white dark:hover:bg-mirage-950 font-bold outline-none text-sm transition-colors" onClick={() => setForm({ ...form, quantity: form.quantity + 1 })}>+</button>
          </div>
        </div>

        <div className="flex-1 flex items-center justify-between px-2.5 h-full min-w-0 bg-transparent focus-within:bg-mirage-100/50 dark:focus-within:bg-mirage-800/30">
          <div className="flex items-center gap-1.5 text-mirage-500 shrink-0 pointer-events-none">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 5v14" />
              <path d="M5 12l7 7 7-7" />
            </svg>
            <span className="text-[10px] font-bold">重(lb)</span>
          </div>
          <input type="number" step="0.1" value={form.weight} className="w-10 text-right text-xs font-bold bg-transparent border-none p-0 outline-none [-moz-appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none text-mirage-900 dark:text-mirage-50" onChange={e => setForm({ ...form, weight: Number(e.target.value) })} />
        </div>

        <div className="flex-[1.2] flex items-center justify-between px-2.5 h-full min-w-0 bg-transparent focus-within:bg-mirage-100/50 dark:focus-within:bg-mirage-800/30">
          <div className="flex items-center gap-1.5 text-mirage-500 shrink-0 pointer-events-none">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="8" />
              <line x1="12" y1="18" x2="12" y2="6" />
              <line x1="9" y1="15" x2="15" y2="15" />
              <line x1="9" y1="9" x2="15" y2="9" />
            </svg>
            <span className="text-[10px] font-bold">價(gp)</span>
          </div>
          <input type="number" step="0.1" value={form.cost} className="w-10 text-right text-xs font-bold bg-transparent border-none p-0 outline-none [-moz-appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none text-mirage-900 dark:text-mirage-50" onChange={e => setForm({ ...form, cost: Number(e.target.value) })} />
        </div>
      </div>

      {form.category === "magic" && (
        <label className="flex items-center justify-center gap-2 cursor-pointer bg-mirage-50 dark:bg-mirage-900 px-4 py-2 rounded-xl border border-mirage-200 dark:border-mirage-800/60 shadow-sm w-full mb-3 hover:bg-mirage-100 dark:hover:bg-mirage-800 transition-colors">
          <Checkbox checked={form.isAttuned} onCheckedChange={(chk) => { playClickSound(); setForm({ ...form, isAttuned: !!chk }); }} className="w-4 h-4 rounded-full border-mirage-300 dark:border-mirage-700 data-[state=checked]:bg-[#bb99ff] data-[state=checked]:border-[#bb99ff] data-[state=checked]:text-[#0f172a]" />
          <span className="text-xs font-bold text-mirage-700 dark:text-mirage-300">此物品需要同調</span>
        </label>
      )}

      <textarea className="flex min-h-[90px] w-full rounded-2xl border border-mirage-200 dark:border-mirage-800/60 bg-mirage-50 dark:bg-mirage-900 px-4 py-3 text-sm font-normal text-mirage-800 dark:text-mirage-200 shadow-sm resize-none leading-relaxed focus:bg-mirage-100/50 dark:focus:bg-mirage-800/30 transition-colors outline-none [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:bg-mirage-300 dark:[&::-webkit-scrollbar-thumb]:bg-mirage-700 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-track]:bg-transparent" placeholder="物品描述..." value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
      <div className="flex justify-end gap-2 mt-4 pt-3 border-t border-mirage-100 dark:border-mirage-800/50">
        <Button variant="ghost" className="rounded-full font-bold text-xs h-8 px-4 text-mirage-500 hover:text-mirage-900 dark:hover:text-mirage-50" onClick={() => { playClickSound(); onCancel(); }}>取消</Button>
        <Button style={{ backgroundColor: "#bb99ff", color: "#0f172a" }} className="rounded-full font-bold text-xs h-8 px-6 transition-opacity hover:opacity-80 shadow-sm border-none" onClick={() => { playClickSound(); onSave(form); }} disabled={!form.name}>儲存</Button>
      </div>
    </div>
  );
}