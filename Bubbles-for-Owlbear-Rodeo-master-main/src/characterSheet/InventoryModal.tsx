// File: src/characterSheet/InventoryModal.tsx
import { useState, useEffect, useRef } from "react";
import { setActiveRollContext } from "./diceLink";
import OBR from "@owlbear-rodeo/sdk";
import {
  Cross2Icon,
  PlusIcon,
  Pencil1Icon,
  TrashIcon,
  MagnifyingGlassIcon,
  GearIcon,
  QuestionMarkCircledIcon,
  UploadIcon,
  ImageIcon,
  ResetIcon,
  ArrowRightIcon,
  ArrowLeftIcon
} from "@radix-ui/react-icons";
import { cn } from "@/lib/utils";
import { parseItems } from "@/metadataHelpers/itemMetadataHelpers";
import Token, { InventoryItem, Currency } from "@/metadataHelpers/TokenType";
import { getPluginId, PLUGIN_METADATA_ID } from "@/getPluginId";
import { ARMOR_CLASS_METADATA_ID } from "@/metadataHelpers/itemMetadataIds";
import {
  CONTAINER_DEFAULT_LIMITS,
  INVENTORY_THEMES,
  ITEM_TYPE_LABELS
} from "@/constants/dndSettings";
import {
  INVENTORY_CATEGORIES,
  playClickSound,
  saveCompactMetadataArray
} from "./SheetComponents";
import {
  CroppedImage,
  ImageCropper,
  LightboxOverlay,
  DEFAULT_IMAGE_CROP,
  compressImageFile
} from "./ImageCropper";
import {
  RARITY_COLORS,
  ContainerConfig,
  resolveItemType,
  validateEquipmentRules,
  calculateEquippedAC,
  ItemRightBadges,
  ItemInspectModal,
  ItemForm,
  playInspectSound
} from "./InventoryShared";
const CONTAINER_CONFIG_META_ID = getPluginId("container_configs");

// Merge legacy single-key configs with sharded per-container room keys
function readShardedContainerConfigs(roomMeta: Record<string, any>): Record<string, ContainerConfig> {
  const legacy = (roomMeta?.[CONTAINER_CONFIG_META_ID] as Record<string, ContainerConfig>) || {};
  const merged: Record<string, ContainerConfig> = { ...legacy };
  const prefix = `${CONTAINER_CONFIG_META_ID}_`;
  for (const key of Object.keys(roomMeta || {})) {
    if (key.startsWith(prefix)) {
      const catId = key.slice(prefix.length);
      if (catId && roomMeta[key]) {
        merged[catId] = roomMeta[key] as ContainerConfig;
      }
    }
  }
  return merged;
}

export default function InventoryModal({ tokenId }: { tokenId: string }) {
  const [token, setToken] = useState<Token | null>(null);
  const [tokenName, setTokenName] = useState<string>("角色行囊");
  const [isGM, setIsGM] = useState<boolean>(false);
  const [activeContainerId, setActiveContainerId] = useState<string>("backpack");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [notice, setNotice] = useState<string | null>(null);

  const [containerConfigs, setContainerConfigs] = useState<Record<string, ContainerConfig>>({});
  const [gmBannerModalOpen, setGmBannerModalOpen] = useState<boolean>(false);
  const [draftConfig, setDraftConfig] = useState<ContainerConfig>({});

  const [themePickerOpen, setThemePickerOpen] = useState<boolean>(false);

  const [inspectingItem, setInspectingItem] = useState<{ item: InventoryItem; label: string } | null>(null);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [addingInCategory, setAddingInCategory] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{ src: string; title?: string } | null>(null);

  const bannerFileInputRef = useRef<HTMLInputElement | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice(prev => (prev === msg ? null : prev));
    }, 3200);
  };

  useEffect(() => {
    let isMounted = true;
    const load = async () => {
      const [role, roomMeta, items] = await Promise.all([
        OBR.player.getRole(),
        OBR.room.getMetadata(),
        OBR.scene.items.getItems([tokenId])
      ]);
      if (!isMounted) return;
      setIsGM(role === "GM");
      setContainerConfigs(readShardedContainerConfigs(roomMeta));

      if (items.length > 0) {
        setToken(parseItems(items)[0]);
        setTokenName((items[0] as any).text?.plainText || items[0].name || "角色行囊");
      }
    };
    load();

    const unsubRoom = OBR.room.onMetadataChange(meta => {
      if (isMounted) {
        setContainerConfigs(readShardedContainerConfigs(meta));
      }
    });

    const unsubScene = OBR.scene.items.onChange(items => {
      const found = items.find(i => i.id === tokenId);
      if (found && isMounted) {
        setToken(parseItems([found])[0]);
        setTokenName((found as any).text?.plainText || found.name || "角色行囊");
      }
    });

    return () => {
      isMounted = false;
      unsubRoom();
      unsubScene();
    };
  }, [tokenId]);
  // Keep diceLink synced when rolling directly inside the inventory modal
  useEffect(() => {
    setActiveRollContext(tokenId, tokenName);
    return () => {
      setActiveRollContext(undefined, undefined);
    };
  }, [tokenId, tokenName]);
  if (!token) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-mirage-950 text-white text-sm font-bold">
        載入行囊資料中...
      </div>
    );
  }

  const rawMeta = (token.item.metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};
  const isReadOnly = !isGM && rawMeta.sheetPermission === "readonly";
  const playerThemeId = (rawMeta.inventoryTheme as string) || "mirage";
  const themeObj = INVENTORY_THEMES[playerThemeId] || INVENTORY_THEMES.mirage;

  const inventory = token.inventory || [];
  const currency: Currency = token.currency || { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };

  const saveInventoryList = async (nextList: InventoryItem[]) => {
    const invKey = getPluginId("inventory");
    await OBR.scene.items.updateItems([tokenId], items => {
      if (items.length === 0) return;
      saveCompactMetadataArray(items[0].metadata, invKey, nextList);
      const legacy = (items[0].metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};
      if (legacy.inventory) {
        delete legacy.inventory;
        items[0].metadata[PLUGIN_METADATA_ID] = legacy;
      }
    });
  };

  const handleSelectPlayerTheme = async (nextThemeId: string) => {
    playClickSound();
    setThemePickerOpen(false);
    await OBR.scene.items.updateItems([tokenId], items => {
      if (items.length === 0) return;
      const meta = (items[0].metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};
      items[0].metadata[PLUGIN_METADATA_ID] = { ...meta, inventoryTheme: nextThemeId };
    });
  };

  const handleSaveGMContainerConfig = async () => {
    if (!isGM) return;
    playClickSound();
    const shardedKey = `${CONTAINER_CONFIG_META_ID}_${activeContainerId}`;
    const nextConfigs = {
      ...containerConfigs,
      [activeContainerId]: draftConfig
    };
    setContainerConfigs(nextConfigs);
    await OBR.room.setMetadata({ [shardedKey]: draftConfig });
    setGmBannerModalOpen(false);
    showNotice("已更新容器橫幅與空間設定");
  };

  const handleEquipOrMoveItem = async (item: InventoryItem, targetCategory: string) => {
    if (isReadOnly) return;
    playClickSound();
    const check = validateEquipmentRules(item, targetCategory, Boolean(item.isAttuned), inventory);
    if (!check.valid) {
      showNotice(check.error || "無法移動此物品");
      return;
    }
    const nextList = inventory.map(i =>
      i.id === item.id ? { ...i, category: targetCategory } : i
    );
    await saveInventoryList(nextList);
  };

  const handleToggleAttune = async (item: InventoryItem) => {
    if (isReadOnly) return;
    playClickSound();
    const nextAttuned = !item.isAttuned;
    const check = validateEquipmentRules(item, item.category, nextAttuned, inventory);
    if (!check.valid) {
      showNotice(check.error || "同調已達上限");
      return;
    }
    const nextList = inventory.map(i =>
      i.id === item.id ? { ...i, isAttuned: nextAttuned, requiresAttunement: true } : i
    );
    await saveInventoryList(nextList);
  };

  const handleConsumeOne = async (item: InventoryItem) => {
    if (isReadOnly) return;
    const rem = (item.quantity || 1) - 1;
    const nextList =
      rem > 0
        ? inventory.map(i => (i.id === item.id ? { ...i, quantity: rem } : i))
        : inventory.filter(i => i.id !== item.id);
    await saveInventoryList(nextList);
    showNotice(`已消耗 1 個「${item.name}」`);
  };

  const handleSaveItemForm = async (savedItem: InventoryItem) => {
    const check = validateEquipmentRules(
      savedItem,
      savedItem.category,
      Boolean(savedItem.isAttuned),
      inventory
    );
    if (!check.valid) {
      showNotice(check.error || "違反裝備規則限制");
      return;
    }
    const exists = inventory.some(i => i.id === savedItem.id);
    const nextList = exists
      ? inventory.map(i => (i.id === savedItem.id ? savedItem : i))
      : [...inventory, { ...savedItem, addedAt: Date.now() }];
    await saveInventoryList(nextList);
    setAddingInCategory(null);
    setEditingItem(null);
  };

  const handleSyncCalculatedAC = async () => {
    if (isReadOnly) return;
    playClickSound();
    const computedAc = calculateEquippedAC(token);
    await OBR.scene.items.updateItems([tokenId], items => {
      if (items.length === 0) return;
      const meta = (items[0].metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};
      items[0].metadata[PLUGIN_METADATA_ID] = { ...meta, [ARMOR_CLASS_METADATA_ID]: computedAc };
    });
    showNotice(`已依據穿戴護甲與盾牌更新 AC 為 ${computedAc}`);
  };

  // Calculate total weight (excluding extradimensional containers' contents)
  const coinWeight = (currency.cp + currency.sp + currency.ep + currency.gp + currency.pp) / 50;
  const totalGP =
    currency.cp / 100 +
    currency.sp / 10 +
    currency.ep / 2 +
    currency.gp +
    currency.pp * 10;

  const carriedItemsWeight = inventory.reduce((acc, item) => {
    const catCfg = containerConfigs[item.category];
    if (catCfg?.isExtradimensional) return acc;
    return acc + (Number(item.weight) || 0) * (Number(item.quantity) || 1);
  }, 0);

  let activeContainersWeight = 0;
  INVENTORY_CATEGORIES.forEach(cat => {
    if (inventory.some(i => i.category === cat.id)) {
      activeContainersWeight += cat.weight || 0;
    }
  });

  const totalWeight = +(coinWeight + carriedItemsWeight + activeContainersWeight).toFixed(1);
  const maxCapacity = (token.abilities?.str || 10) * 15;

  const equippedItems = inventory.filter(i => i.category === "equipped");
  const attunedItems = inventory.filter(i => i.isAttuned);
  const computedAC = calculateEquippedAC(token);

  const storageCategories = INVENTORY_CATEGORIES.filter(c => c.id !== "equipped");
  const activeCatObj =
    storageCategories.find(c => c.id === activeContainerId) || storageCategories[0];
  const activeCatConfig = containerConfigs[activeContainerId] || {};
  const defaultLimit = CONTAINER_DEFAULT_LIMITS[activeContainerId] || {
    maxWeight: 0,
    unitLabel: ""
  };
  const containerMaxWeight =
    activeCatConfig.maxWeightOverride !== undefined
      ? activeCatConfig.maxWeightOverride
      : defaultLimit.maxWeight;

  const containerItems = inventory
    .filter(i => i.category === activeContainerId)
    .filter(i =>
      searchQuery.trim() === ""
        ? true
        : i.name.toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
          (i.description || "").toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
          (i.effectDescription || "").toLowerCase().includes(searchQuery.trim().toLowerCase())
    );

  const containerCurrentWeight = +inventory
    .filter(i => i.category === activeContainerId)
    .reduce((acc, i) => acc + (Number(i.weight) || 0) * (Number(i.quantity) || 1), 0)
    .toFixed(1);

  return (
    <div
      style={{ backgroundColor: themeObj.bg, color: themeObj.text }}
      className="fixed inset-0 w-screen h-screen flex flex-col overflow-hidden font-sans select-none"
    >
      <input
        ref={bannerFileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async e => {
          const file = e.target.files?.[0];
          if (!file) return;
          try {
            const compressed = await compressImageFile(file, 800, 0.82);
            setDraftConfig(prev => ({
              ...prev,
              bannerUrl: compressed,
              bannerCrop: { ...DEFAULT_IMAGE_CROP }
            }));
          } catch (err) {
            console.error(err);
          } finally {
            e.target.value = "";
          }
        }}
      />

      {/* Top Floating Notification Pill */}
      {notice && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[400] px-4 py-1.5 rounded-full bg-slate-200/95 text-slate-900 border border-white shadow-lg text-xs font-black animate-in fade-in slide-in-from-top-2">
          {notice}
        </div>
      )}

      {/* Top Header Bar */}
      <div
        style={{ backgroundColor: themeObj.panel, borderColor: themeObj.border }}
        className="shrink-0 px-5 py-3 border-b flex items-center justify-between gap-3 z-20"
      >
        <div className="flex items-center gap-3 min-w-0">
          <h2 className="text-lg sm:text-xl font-black truncate">{tokenName} 的隨身行囊</h2>
          <span className="text-xs font-black px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30 shrink-0">
            {totalGP.toFixed(2)} GP
          </span>
          <span
            className={cn(
              "text-xs font-black px-2.5 py-1 rounded-full border shrink-0",
              totalWeight > maxCapacity
                ? "bg-rose-500/20 text-rose-400 border-rose-500/40"
                : "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
            )}
          >
            總負重 {totalWeight} / {maxCapacity} lb
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Player Theme Style Picker */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setThemePickerOpen(prev => !prev);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/25 hover:bg-black/40 border border-white/15 text-xs font-bold outline-none"
            >
              <span
                style={{ backgroundColor: themeObj.accent }}
                className="w-3 h-3 rounded-full"
              />
              <span>{themeObj.label}</span>
            </button>

            {themePickerOpen && (
              <div className="absolute right-0 top-9 w-56 p-2 rounded-2xl bg-[#1e2235] text-white border border-white/15 shadow-2xl grid grid-cols-2 gap-1.5 z-50">
                {Object.entries(INVENTORY_THEMES).map(([k, v]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => handleSelectPlayerTheme(k)}
                    className={cn(
                      "flex items-center gap-1.5 p-1.5 rounded-xl border text-left text-[11px] font-bold transition-all outline-none",
                      playerThemeId === k
                        ? "border-[#bb99ff] bg-[#bb99ff]/20"
                        : "border-transparent hover:bg-white/10"
                    )}
                  >
                    <span
                      style={{ backgroundColor: v.bg, color: v.text }}
                      className="w-4 h-4 rounded flex items-center justify-center text-[9px] font-black border border-white/25 shrink-0"
                    >
                      字
                    </span>
                    <span className="truncate">{v.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => OBR.modal.close("com.yourname.character-sheet-extension/inventory-modal")}
            className="p-2 rounded-full bg-black/30 hover:bg-rose-600 text-white transition-colors outline-none"
            title="關閉視窗"
          >
            <Cross2Icon className="size-4" />
          </button>
        </div>
      </div>

      {/* Main Dual-Column Body (Scheme A) */}
      <div
        style={{ borderColor: themeObj.border }}
        className="flex-1 min-h-0 grid grid-cols-12 divide-x overflow-hidden"
      >
        {/* Left Column: Equipped Loadout & Attunement Slots (5 Cols) */}
        <div className="col-span-5 h-full min-h-0 flex flex-col p-4 gap-3 overflow-hidden bg-black/10">
          {/* Attunement & AC Status Card */}
          <div
            style={{ backgroundColor: themeObj.panel, borderColor: themeObj.border }}
            className="p-3.5 rounded-2xl border shadow-sm shrink-0 flex flex-col gap-2.5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-black">穿戴裝備與同調</span>
                <div className="relative group/eqhelp flex items-center">
                  <QuestionMarkCircledIcon className="size-3.5 opacity-60 hover:opacity-100 cursor-help" />
                  <div className="absolute left-0 top-5 w-60 p-2.5 rounded-xl bg-[#1e2235] text-white border border-white/15 text-[11px] font-bold shadow-xl opacity-0 pointer-events-none group-hover/eqhelp:opacity-100 transition-opacity z-40 leading-relaxed">
                    僅武器、護甲、盾牌、魔法奇物與隨身消耗品可放入裝備欄；裝備後將自動同步顯示於動作分頁。
                  </div>
                </div>
              </div>

              {!isReadOnly && (
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setAddingInCategory("equipped");
                  }}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black bg-[#bb99ff] text-slate-900 shadow-sm hover:opacity-90 outline-none"
                >
                  <PlusIcon className="size-3.5" /> 新增裝備
                </button>
              )}
            </div>

            {/* 3 Attunement Slots & AC Sync Row */}
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-current/10 text-xs font-bold">
              <div className="flex items-center gap-2">
                <span className="opacity-75">同調槽位</span>
                <div className="flex items-center gap-1.5">
                  {[0, 1, 2].map(slotIdx => {
                    const active = slotIdx < attunedItems.length;
                    return (
                      <span
                        key={slotIdx}
                        title={
                          active
                            ? `已同調：${attunedItems[slotIdx].name}`
                            : "空置同調槽"
                        }
                        className={cn(
                          "w-3.5 h-3.5 rounded-full border transition-all",
                          active
                            ? "bg-[#bb99ff] border-[#bb99ff] shadow-[0_0_8px_rgba(187,153,255,0.8)]"
                            : "border-current/30 bg-transparent"
                        )}
                      />
                    );
                  })}
                </div>
                <span className="font-mono text-[11px] opacity-75">
                  {attunedItems.length}/3
                </span>
              </div>

              <button
                type="button"
                onClick={handleSyncCalculatedAC}
                title="點擊將穿戴護甲與盾牌計算出的 AC 同步寫入角色卡"
                className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-500/15 hover:bg-sky-500/30 text-sky-400 border border-sky-500/30 text-[11px] font-black outline-none"
              >
                <span>裝備 AC {computedAC}</span>
                <ResetIcon className="size-3" />
              </button>
            </div>
          </div>

          {/* Equipped Items List */}
          <div className="flex-1 min-h-0 overflow-y-auto editor-scrollbar flex flex-col gap-2 pr-1">
            {equippedItems.length === 0 ? (
              <div className="my-auto text-center py-12 opacity-55 text-xs font-bold border border-dashed border-current/15 rounded-2xl">
                目前尚未穿戴任何裝備，可由右側容器點擊箭頭裝備
              </div>
            ) : (
              equippedItems.map(item => {
                const iType = resolveItemType(item);
                const rarityColor = RARITY_COLORS[item.rarity || "none"] || "";

                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      playInspectSound();
                      setInspectingItem({ item, label: "裝備中" });
                    }}
                    style={{ backgroundColor: themeObj.panel, borderColor: themeObj.border }}
                    className="group p-2.5 rounded-2xl border hover:border-current/30 cursor-pointer transition-all flex flex-col gap-1.5 shadow-sm shrink-0"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        {item.imageUrl && (
                          <CroppedImage
                            src={item.imageUrl}
                            alt={item.name}
                            crop={item.imageCrop}
                            containerClassName="w-10 h-10 rounded-xl shrink-0 border border-white/15 bg-black/30"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-black/25 font-bold opacity-80">
                              {ITEM_TYPE_LABELS[iType]}
                            </span>
                            <span className={cn("font-black text-sm truncate", rarityColor)}>
                              {item.name}
                            </span>
                            {item.quantity > 1 && (
                              <span className="text-xs font-mono opacity-75">x{item.quantity}</span>
                            )}
                          </div>
                          <div className="text-[11px] font-bold opacity-70 mt-0.5 flex items-center gap-2">
                            <span>{item.weight || 0} lb</span>
                            {item.requiresAttunement && (
                              <button
                                type="button"
                                onClick={e => {
                                  e.stopPropagation();
                                  handleToggleAttune(item);
                                }}
                                className={cn(
                                  "px-2 py-0.2 rounded-full text-[10px] font-black border outline-none",
                                  item.isAttuned
                                    ? "bg-[#bb99ff]/25 border-[#bb99ff] text-[#bb99ff]"
                                    : "border-current/30 opacity-65 hover:opacity-100"
                                )}
                              >
                                {item.isAttuned ? "已同調" : "點擊同調"}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      <ItemRightBadges
                        item={item}
                        token={token}
                        onConsumeUse={handleConsumeOne}
                      />
                    </div>

                    {!isReadOnly && (
                      <div
                        onClick={e => e.stopPropagation()}
                        className="flex items-center justify-between pt-1.5 border-t border-current/10 text-[11px] font-bold"
                      >
                        <button
                          type="button"
                          onClick={() => handleEquipOrMoveItem(item, activeContainerId)}
                          className="flex items-center gap-1 text-amber-400 hover:underline outline-none"
                        >
                          <span>卸下至{activeCatObj.name}</span>
                          <ArrowRightIcon className="size-3" />
                        </button>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              setEditingItem(item);
                            }}
                            className="p-1 opacity-70 hover:opacity-100 outline-none"
                            title="編輯"
                          >
                            <Pencil1Icon className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              confirmDeleteId === item.id
                                ? saveInventoryList(inventory.filter(i => i.id !== item.id))
                                : setConfirmDeleteId(item.id)
                            }
                            onMouseLeave={() => setConfirmDeleteId(null)}
                            className={cn(
                              "p-1 outline-none",
                              confirmDeleteId === item.id
                                ? "text-rose-500"
                                : "opacity-70 hover:text-rose-400"
                            )}
                            title="刪除"
                          >
                            {confirmDeleteId === item.id ? (
                              <Cross2Icon className="size-3.5" />
                            ) : (
                              <TrashIcon className="size-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Storage Container Tabs, Banner & Items (7 Cols) */}
        <div className="col-span-7 h-full min-h-0 flex flex-col p-4 gap-3 overflow-hidden">
          {/* Container Category Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto editor-scrollbar pb-1 shrink-0">
            {storageCategories.map(cat => {
              const count = inventory.filter(i => i.category === cat.id).length;
              const active = activeContainerId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setActiveContainerId(cat.id);
                  }}
                  style={
                    active
                      ? { backgroundColor: themeObj.accent, color: "#0f172a" }
                      : { backgroundColor: themeObj.panel }
                  }
                  className={cn(
                    "px-3 py-1.5 rounded-full text-xs font-black shrink-0 transition-all outline-none flex items-center gap-1.5 border border-white/10",
                    !active && "opacity-75 hover:opacity-100"
                  )}
                >
                  <span>{cat.name}</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-black/20">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Container Banner & Capacity Header */}
          <div
            style={{ backgroundColor: themeObj.panel, borderColor: themeObj.border }}
            className="relative rounded-2xl border overflow-hidden shrink-0 shadow-sm"
          >
            {activeCatConfig.bannerUrl && (
              <div className="h-24 w-full relative overflow-hidden">
                <CroppedImage
                  src={activeCatConfig.bannerUrl}
                  alt={activeCatObj.name}
                  crop={activeCatConfig.bannerCrop}
                  containerClassName="w-full h-full"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent pointer-events-none" />
              </div>
            )}

            <div className="p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <h3 className="font-black text-base truncate">{activeCatObj.name}</h3>
                {activeCatConfig.isExtradimensional && (
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-purple-500/25 text-purple-300 border border-purple-400/40">
                    次元空間（不計入角色負重）
                  </span>
                )}
                <span className="text-xs font-bold opacity-75">
                  {containerCurrentWeight}
                  {containerMaxWeight > 0 ? ` / ${containerMaxWeight} lb` : " lb"}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <div className="flex items-center bg-black/20 rounded-full px-2.5 py-1 border border-current/10">
                  <MagnifyingGlassIcon className="size-3.5 opacity-60 mr-1" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="搜尋此容器..."
                    className="w-24 bg-transparent text-xs font-bold outline-none placeholder:opacity-50"
                  />
                </div>

                {isGM && (
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setDraftConfig(containerConfigs[activeContainerId] || {});
                      setGmBannerModalOpen(true);
                    }}
                    title="GM 設定此分類橫幅與空間上限"
                    className="p-1.5 rounded-full bg-black/25 hover:bg-black/45 text-amber-400 outline-none border border-white/10"
                  >
                    <GearIcon className="size-3.5" />
                  </button>
                )}

                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setAddingInCategory(activeContainerId);
                    }}
                    className="flex items-center gap-1 px-3 py-1 rounded-full text-xs font-black bg-[#bb99ff] text-slate-900 shadow-sm hover:opacity-90 outline-none"
                  >
                    <PlusIcon className="size-3.5" /> 新增物品
                  </button>
                )}
              </div>
            </div>

            {containerMaxWeight > 0 && (
              <div className="w-full h-1.5 bg-black/30 overflow-hidden">
                <div
                  className={cn(
                    "h-full transition-all duration-300",
                    containerCurrentWeight > containerMaxWeight
                      ? "bg-rose-500"
                      : "bg-emerald-500"
                  )}
                  style={{
                    width: `${Math.min(100, (containerCurrentWeight / containerMaxWeight) * 100)}%`
                  }}
                />
              </div>
            )}
          </div>

          {/* Container Items List */}
          <div className="flex-1 min-h-0 overflow-y-auto editor-scrollbar flex flex-col gap-2 pr-1">
            {containerItems.length === 0 ? (
              <div className="my-auto text-center py-12 opacity-55 text-xs font-bold border border-dashed border-current/15 rounded-2xl">
                此容器內目前沒有物品
              </div>
            ) : (
              containerItems.map(item => {
                const iType = resolveItemType(item);
                const canEquip = iType !== "gear";
                const rarityColor = RARITY_COLORS[item.rarity || "none"] || "";

                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      playInspectSound();
                      setInspectingItem({ item, label: activeCatObj.name });
                    }}
                    style={{ backgroundColor: themeObj.panel, borderColor: themeObj.border }}
                    className="p-2.5 rounded-2xl border hover:border-current/30 cursor-pointer transition-all flex items-center justify-between gap-2.5 shadow-sm shrink-0"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      {!isReadOnly && canEquip && (
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            handleEquipOrMoveItem(item, "equipped");
                          }}
                          title="移入裝備中"
                          className="p-1.5 rounded-xl bg-[#bb99ff]/20 hover:bg-[#bb99ff] text-[#bb99ff] hover:text-slate-900 transition-colors outline-none shrink-0"
                        >
                          <ArrowLeftIcon className="size-3.5" />
                        </button>
                      )}

                      {item.imageUrl && (
                        <CroppedImage
                          src={item.imageUrl}
                          alt={item.name}
                          crop={item.imageCrop}
                          containerClassName="w-10 h-10 rounded-xl shrink-0 border border-white/15 bg-black/30"
                        />
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-black/25 font-bold opacity-75">
                            {ITEM_TYPE_LABELS[iType]}
                          </span>
                          <span className={cn("font-black text-sm truncate", rarityColor)}>
                            {item.name}
                          </span>
                          <span className="text-xs font-mono font-bold opacity-80">
                            x{item.quantity}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] font-bold opacity-75 mt-0.5">
                          <span className="text-amber-400">{Number(item.cost || 0).toFixed(2)} GP</span>
                          <span>•</span>
                          <span>{((item.weight || 0) * (item.quantity || 1)).toFixed(1)} lb</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0" onClick={e => e.stopPropagation()}>
                      <ItemRightBadges
                        item={item}
                        token={token}
                        onConsumeUse={handleConsumeOne}
                      />

                      {!isReadOnly && (
                        <div className="flex items-center gap-0.5 bg-black/25 rounded-full px-1.5 py-1 border border-white/10">
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              setEditingItem(item);
                            }}
                            className="p-1 opacity-75 hover:opacity-100 outline-none"
                            title="編輯"
                          >
                            <Pencil1Icon className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              confirmDeleteId === item.id
                                ? saveInventoryList(inventory.filter(i => i.id !== item.id))
                                : setConfirmDeleteId(item.id)
                            }
                            onMouseLeave={() => setConfirmDeleteId(null)}
                            className={cn(
                              "p-1 outline-none",
                              confirmDeleteId === item.id
                                ? "text-rose-500"
                                : "opacity-75 hover:text-rose-400"
                            )}
                            title="刪除"
                          >
                            {confirmDeleteId === item.id ? (
                              <Cross2Icon className="size-3.5" />
                            ) : (
                              <TrashIcon className="size-3.5" />
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* GM Container Banner & Capacity Config Modal */}
      {isGM && gmBannerModalOpen && (
        <div
          onClick={() => setGmBannerModalOpen(false)}
          className="fixed inset-0 z-[330] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full max-w-[380px] rounded-2xl bg-[#1e2235] text-white p-5 border border-white/15 shadow-2xl flex flex-col gap-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-black text-sm">
                GM 設定「{activeCatObj.name}」橫幅與容量
              </h3>
              <button
                onClick={() => setGmBannerModalOpen(false)}
                className="text-gray-400 hover:text-white outline-none"
              >
                <Cross2Icon className="size-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    const assets = await OBR.assets.downloadImages(false);
                    if (assets && assets.length > 0 && (assets[0] as any).image?.url) {
                      setDraftConfig(prev => ({
                        ...prev,
                        bannerUrl: (assets[0] as any).image.url,
                        bannerCrop: { ...DEFAULT_IMAGE_CROP }
                      }));
                    }
                  } catch (e) {}
                }}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-black/35 hover:bg-black/50 text-xs font-bold border border-white/10 outline-none"
              >
                <UploadIcon className="size-3.5 text-[#bb99ff]" /> 圖庫選圖
              </button>
              <button
                type="button"
                onClick={() => bannerFileInputRef.current?.click()}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-black/35 hover:bg-black/50 text-xs font-bold border border-white/10 outline-none"
              >
                <ImageIcon className="size-3.5 text-amber-400" /> 本機上傳
              </button>
              {draftConfig.bannerUrl && (
                <button
                  type="button"
                  onClick={() =>
                    setDraftConfig(prev => ({
                      ...prev,
                      bannerUrl: "",
                      bannerCrop: { ...DEFAULT_IMAGE_CROP }
                    }))
                  }
                  className="px-3 py-2 rounded-xl bg-black/35 text-xs font-bold text-rose-400 border border-white/10 outline-none"
                >
                  移除
                </button>
              )}
            </div>

            {draftConfig.bannerUrl && (
              <ImageCropper
                src={draftConfig.bannerUrl}
                crop={draftConfig.bannerCrop}
                aspectClassName="h-32"
                onChange={nextCrop => setDraftConfig(prev => ({ ...prev, bannerCrop: nextCrop }))}
              />
            )}

            <div className="flex items-center justify-between bg-black/30 px-3 py-2 rounded-xl border border-white/10">
              <span className="text-xs font-bold text-gray-300">容器容量上限 lb (0 為不限)</span>
              <input
                type="number"
                value={draftConfig.maxWeightOverride ?? defaultLimit.maxWeight}
                onChange={e =>
                  setDraftConfig(prev => ({
                    ...prev,
                    maxWeightOverride: Math.max(0, Number(e.target.value))
                  }))
                }
                className="w-16 text-right text-xs font-black bg-transparent outline-none text-amber-300"
              />
            </div>

            <label className="flex items-center gap-2 cursor-pointer bg-black/30 px-3 py-2 rounded-xl border border-white/10 text-xs font-bold">
              <input
                type="checkbox"
                checked={Boolean(draftConfig.isExtradimensional)}
                onChange={e =>
                  setDraftConfig(prev => ({
                    ...prev,
                    isExtradimensional: e.target.checked
                  }))
                }
                className="accent-[#bb99ff]"
              />
              <span>設為次元空間（內容物重量不計入角色負重）</span>
            </label>

            <div className="flex justify-end gap-2 mt-1">
              <button
                onClick={() => setGmBannerModalOpen(false)}
                className="px-4 py-1.5 rounded-full text-xs font-bold text-gray-400 hover:text-white outline-none"
              >
                取消
              </button>
              <button
                onClick={handleSaveGMContainerConfig}
                className="px-5 py-1.5 rounded-full text-xs font-black bg-[#bb99ff] text-slate-900 outline-none"
              >
                套用至全房間
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Item Modal */}
      {(addingInCategory !== null || editingItem !== null) && (
        <div className="fixed inset-0 z-[340] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-[440px]">
            <ItemForm
              initialData={editingItem || undefined}
              defaultCategory={addingInCategory || editingItem?.category || "backpack"}
              onSave={handleSaveItemForm}
              onCancel={() => {
                setAddingInCategory(null);
                setEditingItem(null);
              }}
            />
          </div>
        </div>
      )}

      {/* Item Compendium Detail Card */}
      <ItemInspectModal
        item={inspectingItem?.item || null}
        token={token}
        categoryLabel={inspectingItem?.label || "行囊"}
        onClose={() => setInspectingItem(null)}
        onOpenLightbox={(src, title) => setLightboxImage({ src, title })}
        onConsumeUse={handleConsumeOne}
      />

      {/* Full Artwork Lightbox */}
      <LightboxOverlay
        src={lightboxImage?.src || null}
        title={lightboxImage?.title}
        onClose={() => setLightboxImage(null)}
      />
    </div>
  );
}