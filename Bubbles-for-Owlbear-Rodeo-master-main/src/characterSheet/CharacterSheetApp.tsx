// 檔案路徑: src/characterSheet/CharacterSheetApp.tsx

import { rollDice } from "./diceLink";
import { useEffect, useState, useRef } from "react";
import OBR from "@owlbear-rodeo/sdk";
import { parseItems } from "@/metadataHelpers/itemMetadataHelpers";
import Token, { Compendium, CustomAction, CustomSpell } from "@/metadataHelpers/TokenType";
import { getPluginId, PLUGIN_METADATA_ID } from "@/getPluginId";
import {
  HEALTH_METADATA_ID, MAX_HEALTH_METADATA_ID, TEMP_HEALTH_METADATA_ID, ARMOR_CLASS_METADATA_ID, LEVEL_METADATA_ID
} from "@/metadataHelpers/itemMetadataIds";
import { getAbilityModifier, getProficiencyBonus, formatModifier } from "@/dndCalculations";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { LockClosedIcon, EyeOpenIcon, EyeClosedIcon, Pencil1Icon, ChevronLeftIcon, ChevronRightIcon, GridIcon, ListBulletIcon, TextIcon, Cross2Icon } from "@radix-ui/react-icons";
import { cn } from "@/lib/utils";
// ▼ 從 SheetComponents 匯入 HeaderNumericInput ▼
import { playClickSound, HeaderNumericInput, computeActivePassiveBonuses, EyeVisionIcon } from "./SheetComponents";
import { TokenProvider } from "./TokenContext";
import StatsTab from "./tabs/StatsTab";
import ActionsTab from "./tabs/ActionsTab";
import SpellsTab from "./tabs/SpellsTab";
import InfoTab from "./tabs/InfoTab";
import InventoryTab from "./tabs/InventoryTab"; // 引入背包面板

const getStorageKey = (key: string) => {
  if (["actions", "spells", "spellSlots", "trackers", "notes", "journalCards", "inventory", "currency"].includes(key)) return getPluginId(key);
  return PLUGIN_METADATA_ID;
};

const getMetadataHash = (item: any) => {
  if (!item || !item.metadata) return "";
  const relevantKeys = [
    PLUGIN_METADATA_ID,
    getPluginId("actions"),
    getPluginId("spells"),
    getPluginId("trackers"),
    getPluginId("notes"),
    getPluginId("inventory"),
    getPluginId("currency")
  ];
  const extracted: Record<string, any> = {};
  
  // Include dynamically generated flat keys in the hash calculation
  for (const key of Object.keys(item.metadata)) {
    if (relevantKeys.some(rk => key.startsWith(rk))) {
      extracted[key] = item.metadata[key];
    }
  }
  return JSON.stringify(extracted);
};

const getHealthStatus = (health: number, maxHealth: number) => {
  if (maxHealth <= 0) return { text: "狀態未知", color: "text-mirage-500 dark:text-mirage-400" };
  const ratio = health / maxHealth;
  if (ratio >= 1) return { text: "毫髮無傷", color: "text-emerald-500" };
  if (ratio >= 0.75) return { text: "輕微擦傷", color: "text-lime-500" };
  if (ratio >= 0.5) return { text: "受傷流血", color: "text-yellow-500" };
  if (ratio >= 0.25) return { text: "傷痕累累", color: "text-orange-500" };
  if (ratio > 0) return { text: "垂死邊緣", color: "text-red-500" };
  return { text: "失去意識", color: "text-mirage-400 dark:text-mirage-600" };
};

export default function CharacterSheetApp({ 
  tokenId, role = "GM", onClose, onNext, onPrev,
  sheetTab, setSheetTab, viewMode, setViewMode
}: { 
  tokenId: string; role?: "GM" | "PLAYER"; onClose?: () => void; onNext?: () => void; onPrev?: () => void;
  sheetTab: string; setSheetTab: (tab: string) => void;
  viewMode: "list" | "grid"; setViewMode: React.Dispatch<React.SetStateAction<"list" | "grid">>;
}) {
  const [token, setToken] = useState<Token | null>(null);
  const [name, setName] = useState("");
  const [compendium, setCompendium] = useState<Compendium>({ actions: {}, spells: {} });
  
  // Add state for image preview modal
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const compendiumRef = useRef<Compendium>({ actions: {}, spells: {} });
  useEffect(() => {
    compendiumRef.current = compendium;
  }, [compendium]);
  const lastMetadataRef = useRef<string>("");
  const lastNameRef = useRef<string>("");

  useEffect(() => {
    let isMounted = true;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    const COMPENDIUM_META_ID = getPluginId("global_compendium");

    const load = async () => {
      const roomMeta = await OBR.room.getMetadata();
      const currentCompendium = (roomMeta[COMPENDIUM_META_ID] as Compendium) || { actions: {}, spells: {} };
      if (isMounted) setCompendium(currentCompendium);

      const items = await OBR.scene.items.getItems([tokenId]);
      if (items.length > 0 && isMounted && !(items[0].metadata && items[0].metadata["eu.armindo.embers/is-effect-token"])) {
        setToken(parseItems(items, currentCompendium)[0]);
        const currentName = (items[0] as any).text?.plainText || items[0].name || "未命名";
        setName(currentName);

        lastMetadataRef.current = getMetadataHash(items[0]);
        lastNameRef.current = currentName;
      }
    };
    load();

    const unsubRoom = OBR.room.onMetadataChange((meta) => {
      if (meta[COMPENDIUM_META_ID] && isMounted) {
        const newCompendium = meta[COMPENDIUM_META_ID] as Compendium;
        setCompendium(newCompendium);
        // 修改這裡：使用 prev.item 確保拿取最新的 Token 狀態，而非被閉包綁架的舊狀態
        setToken(prev => prev ? parseItems([prev.item], newCompendium)[0] : null);
      }
    });

    const unsubScene = OBR.scene.items.onChange((items) => {
      if (timeoutId) clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        const updated = items.find((i) => i.id === tokenId);
        if (updated && isMounted && !(updated.metadata && updated.metadata["eu.armindo.embers/is-effect-token"])) {
          const currentName = (updated as any).text?.plainText || updated.name || "";
          const newMetadataHash = getMetadataHash(updated);
          if (newMetadataHash !== lastMetadataRef.current || currentName !== lastNameRef.current) {
            lastMetadataRef.current = newMetadataHash;
            lastNameRef.current = currentName;
            // 修改這裡：使用 compendiumRef.current 確保總是拿取最新的圖鑑資料
            setToken(prev => prev ? parseItems([updated], compendiumRef.current)[0] : null);
            setName(currentName);
          }
        }
      }, 150);
    });

    return () => {
      isMounted = false;
      if (timeoutId) clearTimeout(timeoutId);
      unsubRoom();
      unsubScene();
    };
  }, [tokenId]);

  const updateTokenData = async (key: string, value: any) => {
    const rawMeta = (token?.item.metadata[PLUGIN_METADATA_ID] as any) || {};
    if (role === "PLAYER" && rawMeta.sheetPermission === "readonly") return;

    const storageKey = getStorageKey(key);

    setToken((prev) => {
      if (!prev) return prev;
      const newMetadata = { ...prev.item.metadata };
      if (storageKey === PLUGIN_METADATA_ID) {
        const pluginMeta = { ...((newMetadata[PLUGIN_METADATA_ID] as any) || {}) };
        pluginMeta[key] = value;
        newMetadata[PLUGIN_METADATA_ID] = pluginMeta;
      } else {
        newMetadata[storageKey] = value;
        if (newMetadata[PLUGIN_METADATA_ID] && (newMetadata[PLUGIN_METADATA_ID] as any)[key] !== undefined) {
          const pluginMeta = { ...(newMetadata[PLUGIN_METADATA_ID] as any) };
          delete pluginMeta[key];
          newMetadata[PLUGIN_METADATA_ID] = pluginMeta;
        }
      }
      const newItem = { ...prev.item, metadata: newMetadata };
      return parseItems([newItem], compendiumRef.current)[0];
    });

    await OBR.scene.items.updateItems([tokenId], (items) => {
      for (const item of items) {
        if (storageKey === PLUGIN_METADATA_ID) {
          const metadata = (item.metadata[PLUGIN_METADATA_ID] as any) || {};
          metadata[key] = value;
          item.metadata[PLUGIN_METADATA_ID] = metadata;
        } else {
          item.metadata[storageKey] = value;
          if (item.metadata[PLUGIN_METADATA_ID] && (item.metadata[PLUGIN_METADATA_ID] as any)[key] !== undefined) {
            delete (item.metadata[PLUGIN_METADATA_ID] as any)[key];
          }
        }
      }
    });
  };

  const updateMultipleTokenData = async (updates: Record<string, any>) => {
    const rawMeta = (token?.item.metadata[PLUGIN_METADATA_ID] as any) || {};
    if (role === "PLAYER" && rawMeta.sheetPermission === "readonly") return;

    setToken((prev) => {
      if (!prev) return prev;
      const newMetadata = { ...prev.item.metadata };
      const legacyMetadata = { ...((newMetadata[PLUGIN_METADATA_ID] as any) || {}) };

      for (const [k, v] of Object.entries(updates)) {
        const storageKey = getStorageKey(k);
        if (storageKey === PLUGIN_METADATA_ID) {
          legacyMetadata[k] = v;
        } else {
          newMetadata[storageKey] = v;
          if (legacyMetadata[k] !== undefined) delete legacyMetadata[k];
        }
      }
      newMetadata[PLUGIN_METADATA_ID] = legacyMetadata;
      const newItem = { ...prev.item, metadata: newMetadata };
      return parseItems([newItem], compendiumRef.current)[0];
    });

    await OBR.scene.items.updateItems([tokenId], (items) => {
      for (const item of items) {
        const legacyMetadata = (item.metadata[PLUGIN_METADATA_ID] as any) || {};
        for (const [k, v] of Object.entries(updates)) {
          const storageKey = getStorageKey(k);
          if (storageKey === PLUGIN_METADATA_ID) {
            legacyMetadata[k] = v;
          } else {
            item.metadata[storageKey] = v;
            if (legacyMetadata[k] !== undefined) delete legacyMetadata[k];
          }
        }
        item.metadata[PLUGIN_METADATA_ID] = legacyMetadata;
      }
    });
  };

  // Ensure your original updateCompendiumData is fully preserved here
  const updateCompendiumData = async (type: "actions" | "spells", data: CustomAction | CustomSpell) => {
    const COMPENDIUM_META_ID = getPluginId("global_compendium");
    
    setCompendium(prev => ({
       ...prev,
       [type]: {
          ...prev[type],
          [data.id]: data
       }
    }));
    
    const roomMeta = await OBR.room.getMetadata();
    const currentCompendium = (roomMeta[COMPENDIUM_META_ID] as Compendium) || { actions: {}, spells: {} };
    
    const newCompendium = {
       ...currentCompendium,
       [type]: {
          ...currentCompendium[type],
          [data.id]: data
       }
    };
    await OBR.room.setMetadata({ [COMPENDIUM_META_ID]: newCompendium });
  };

  const updateTokenArrayItem = async (key: string, itemId: string, updates: Record<string, unknown>) => {
    const rawMeta = (token?.item.metadata[PLUGIN_METADATA_ID] as any) || {};
    if (role === "PLAYER" && rawMeta.sheetPermission === "readonly") return;
    
    const storageKey = getStorageKey(key);
    const flatKey = `${storageKey}_${itemId}`;

    // Optimistic UI update
    setToken((prev) => {
      if (!prev) return prev;
      const newMetadata = { ...prev.item.metadata };
      const currentArray = [...((newMetadata[storageKey] as any[]) || [])];
      const targetIndex = currentArray.findIndex(x => x.id === itemId);
      
      if (targetIndex !== -1) {
        // Merge using flatKey data first to ensure no properties are lost
        const existingLocal = (newMetadata[flatKey] as object) || currentArray[targetIndex] || {};
        const updatedItem = { ...existingLocal, ...updates };
        currentArray[targetIndex] = updatedItem;
        newMetadata[storageKey] = currentArray;
        newMetadata[flatKey] = updatedItem;
      } else {
        // 【修復點】處理新增項目：當陣列中找不到該項目時，直接將其 push 新增
        const newItem = { ...updates, id: itemId };
        currentArray.push(newItem);
        newMetadata[storageKey] = currentArray;
        newMetadata[flatKey] = newItem;
      }
      
      const newItem = { ...prev.item, metadata: newMetadata };
      return parseItems([newItem], compendiumRef.current)[0];
    });

    // Write only the isolated flat key to OBR SDK
    await OBR.scene.items.updateItems([tokenId], (items) => {
      for (const item of items) {
        let existingData = item.metadata[flatKey];
        if (!existingData) {
          const legacyArray = (item.metadata[storageKey] as any[]) || [];
          existingData = legacyArray.find(x => x.id === itemId) || {};
        }
        item.metadata[flatKey] = { ...(existingData as object), ...updates, id: itemId };

        // 【修復點】同步將 ID 寫入基礎陣列，避免 OBR 讀取時遺漏該 ID
        const baseArray = (item.metadata[storageKey] as any[]) || [];
        if (!baseArray.some(x => x.id === itemId)) {
          item.metadata[storageKey] = [...baseArray, { id: itemId }];
        }
      }
    });
  };

  const updateTokenObjectKey = async (key: string, objectKey: string | number, value: unknown) => {
    const rawMeta = (token?.item.metadata[PLUGIN_METADATA_ID] as any) || {};
    if (role === "PLAYER" && rawMeta.sheetPermission === "readonly") return;
    
    const storageKey = getStorageKey(key);
    const flatKey = `${storageKey}_${objectKey}`;

    // Optimistic UI update
    setToken((prev) => {
      if (!prev) return prev;
      const newMetadata = { ...prev.item.metadata };
      const currentObj = { ...((newMetadata[storageKey] as Record<string, any>) || {}) };
      currentObj[objectKey] = value;
      newMetadata[storageKey] = currentObj;
      newMetadata[flatKey] = value;
      const newItem = { ...prev.item, metadata: newMetadata };
      return parseItems([newItem], compendiumRef.current)[0];
    });

    // Write only the isolated flat key to OBR SDK
    await OBR.scene.items.updateItems([tokenId], (items) => {
      for (const item of items) {
        item.metadata[flatKey] = value;
      }
    });
  };
  const deleteTokenArrayItem = async (key: string, itemId: string) => {
    const rawMeta = (token?.item.metadata[PLUGIN_METADATA_ID] as any) || {};
    if (role === "PLAYER" && rawMeta.sheetPermission === "readonly") return;
    
    const storageKey = getStorageKey(key);
    const flatKey = `${storageKey}_${itemId}`;

    // Optimistic UI update
    setToken((prev) => {
      if (!prev) return prev;
      const newMetadata = { ...prev.item.metadata };
      
      // Remove from new isolated array
      const currentArray = [...((newMetadata[storageKey] as any[]) || [])];
      const targetIndex = currentArray.findIndex(x => x.id === itemId);
      if (targetIndex !== -1) {
        currentArray.splice(targetIndex, 1);
        newMetadata[storageKey] = currentArray;
      }
      newMetadata[flatKey] = undefined; 

      // Remove from legacy array to ensure old items are fully deleted
      if (newMetadata[PLUGIN_METADATA_ID]) {
        const pluginMeta = { ...(newMetadata[PLUGIN_METADATA_ID] as any) };
        if (pluginMeta[key]) {
          const legacyArray = [...pluginMeta[key]];
          const legacyIdx = legacyArray.findIndex(x => x.id === itemId);
          if (legacyIdx !== -1) {
            legacyArray.splice(legacyIdx, 1);
            pluginMeta[key] = legacyArray;
            newMetadata[PLUGIN_METADATA_ID] = pluginMeta;
          }
        }
      }
      
      const newItem = { ...prev.item, metadata: newMetadata };
      return parseItems([newItem], compendiumRef.current)[0];
    });

    // Write to OBR SDK
    await OBR.scene.items.updateItems([tokenId], (items) => {
      for (const item of items) {
        // Remove from new isolated array
        const currentArray = [...((item.metadata[storageKey] as any[]) || [])];
        const targetIndex = currentArray.findIndex(x => x.id === itemId);
        if (targetIndex !== -1) {
          currentArray.splice(targetIndex, 1);
          item.metadata[storageKey] = currentArray;
        }
        item.metadata[flatKey] = undefined;

        // Remove from legacy array
        const legacyMetadata = (item.metadata[PLUGIN_METADATA_ID] as any) || {};
        if (legacyMetadata[key]) {
          const legacyArray = [...legacyMetadata[key]];
          const legacyTargetIndex = legacyArray.findIndex(x => x.id === itemId);
          if (legacyTargetIndex !== -1) {
            legacyArray.splice(legacyTargetIndex, 1);
            legacyMetadata[key] = legacyArray;
            item.metadata[PLUGIN_METADATA_ID] = legacyMetadata;
          }
        }
      }
    });
  };

  if (!token) return <div className="p-4 flex items-center justify-center text-sm font-bold text-mirage-400">載入中...</div>;

  const rawMetadata = (token.item.metadata[PLUGIN_METADATA_ID] as any) || {};
  const sheetPermission = rawMetadata.sheetPermission || "edit";
  const isReadOnly = role === "PLAYER" && sheetPermission === "readonly";
  const profBonus = getProficiencyBonus(token.level);
  const imageUrl = (token.item as any).image?.url;
  const passiveTotals = computeActivePassiveBonuses(token.actions || []);
  const initiativeTotal = getAbilityModifier(token.abilities.dex) + passiveTotals.initiative;

  if (role === "PLAYER" && (sheetPermission === "hidden" || sheetPermission === "name_only")) {
    return (
      <div className="flex flex-col items-center justify-center h-full w-full bg-mirage-50 dark:bg-mirage-950 p-6 text-center animate-in fade-in min-h-screen">
        <LockClosedIcon className="size-16 text-mirage-300 dark:text-mirage-700 mb-4" />
        <h2 className="text-xl font-black text-mirage-500">未公開角色卡</h2>
        <p className="text-sm font-medium text-mirage-400 mt-2">DM 隱藏了這張角色卡的詳細資訊</p>
        {onClose && (
          <Button variant="secondary" onClick={() => { playClickSound(); onClose(); }} className="mt-8 rounded-full h-10 px-8 shadow-sm font-bold text-sm">返回列表</Button>
        )}
      </div>
    );
  }

  const stateValue = {
    token,
    name,
    role,
    sheetPermission,
    isReadOnly,
    profBonus,
    viewMode,
  };

  const dispatchValue = {
    setViewMode,
    updateTokenData,
    updateMultipleTokenData,
    updateCompendiumData,
    updateTokenArrayItem,
    updateTokenObjectKey,
    // 記得加進來：
    deleteTokenArrayItem, 
  };

  return (
    <TokenProvider stateValue={stateValue} dispatchValue={dispatchValue}>
      <div className="w-full flex flex-col bg-mirage-50 text-mirage-900 dark:bg-mirage-950 dark:text-mirage-50 font-sans pb-10">
        <div className="p-3.5 border-b border-mirage-200 dark:border-mirage-800 bg-white dark:bg-mirage-900 shadow-sm rounded-b-3xl z-10 relative">
          <div className="flex justify-between items-center mb-3">
            <div className="flex items-center gap-3">
              {imageUrl ? (
                <img 
                  src={imageUrl} 
                  onClick={() => { playClickSound(); setIsPreviewOpen(true); }}
                  className="w-11 h-11 rounded-full object-cover border-2 border-mirage-100 dark:border-mirage-800 shadow-sm shrink-0 cursor-pointer hover:opacity-80 transition-opacity" 
                />
              ) : (
                <div className="w-11 h-11 rounded-full bg-mirage-100 dark:bg-mirage-800 flex items-center justify-center shadow-sm shrink-0" />
              )}
              <div className="flex flex-col gap-0.5 min-w-0">
                <h1 className="text-base font-black tracking-tight text-mirage-900 dark:text-mirage-50 truncate">{name}</h1>
                <div className="flex items-center gap-1.5 text-xs font-bold text-mirage-500 dark:text-mirage-400">
                  <span>Lv</span>
                  <HeaderNumericInput isReadOnly={isReadOnly} value={token.level} onSave={(val: number) => updateTokenData(LEVEL_METADATA_ID, val)} className="w-9 h-5 text-center text-xs font-bold bg-mirage-100 dark:bg-mirage-950 rounded-full border-none p-0 focus:ring-1 focus:ring-mirage-300" />
                  
                  {/* ▼ 將遺失的熟練加值補回 ▼ */}
                  <span className="ml-0.5 text-primary dark:text-primary-dark">熟練 +{profBonus}</span>
                  {passiveTotals.darkvision > 0 && (
                    <span
                      title="黑暗視覺距離"
                      className="inline-flex items-center gap-0.5 ml-1 px-1.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-400 text-[10px] font-black"
                    >
                      <EyeVisionIcon className="size-3" />
                      <span>{passiveTotals.darkvision} 呎</span>
                    </span>
                  )}
                  
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 ml-2">
              <Button
                variant="outline"
                onClick={() => {
                  playClickSound();
                  rollDice("1d20", initiativeTotal, "先攻檢定", tokenId);
                }}
                className="h-7 rounded-full px-2.5 font-bold text-xs shadow-sm bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 text-mirage-700 dark:text-mirage-300 hover:bg-mirage-100 dark:hover:bg-mirage-800 transition-colors flex items-center gap-1"
              >
                <span>先攻</span>
                <span
                  className={cn(
                    "font-black",
                    passiveTotals.initiative !== 0
                      ? "text-[#bb99ff]"
                      : "text-primary dark:text-primary-dark"
                  )}
                >
                  {formatModifier(initiativeTotal)}
                </span>
              </Button>
              {role === "GM" && (
                <Button size="icon" variant="ghost" onClick={async () => { 
                    playClickSound(); 
                    const nextPerm = sheetPermission === "edit" ? "readonly" : sheetPermission === "readonly" ? "name_only" : sheetPermission === "name_only" ? "hidden" : "edit"; 
                    
                    // 同步更新權限並處理原生名稱清理
                    await OBR.scene.items.updateItems([tokenId], (items) => {
                      for (const item of items) {
                        const pluginId = getPluginId("metadata");
                        const metadata = (item.metadata[pluginId] as any) || {};
                        const actualCurrentPerm = metadata.sheetPermission || "edit";
                        metadata.sheetPermission = nextPerm;
                        item.metadata[pluginId] = metadata;

                        const namePluginId = getPluginId("name");
                        const savedName = (item.metadata[namePluginId] as string) || "";
                        const currentText = (item as any).text?.plainText || "";
                        
                        // Prioritize visible plainText over internal item.name to prevent reverting
                        const currentItemName = currentText || item.name || "";
                        
                        let realName = savedName;
                        if (actualCurrentPerm !== "hidden") {
                          realName = currentItemName;
                        } else if (currentItemName.trim() !== "") {
                          realName = currentItemName;
                        }
                        
                        if (nextPerm === "hidden") {
                          item.metadata[namePluginId] = realName;
                          item.name = "";
                          if ((item as any).text) (item as any).text.plainText = "";
                        } else {
                          if (realName) {
                            item.metadata[namePluginId] = realName;
                            item.name = realName;
                            if ((item as any).text) (item as any).text.plainText = realName;
                          }
                        }
                      }
                    });
                  }}
                  className="h-7 w-7 rounded-full shadow-sm bg-white dark:bg-mirage-900 text-mirage-600 dark:text-mirage-400 border border-mirage-200 dark:border-mirage-800 hover:bg-mirage-100 dark:hover:bg-mirage-800 transition-colors"
                >
                  {sheetPermission === "edit" && <Pencil1Icon className="size-3.5" />}
                  {sheetPermission === "readonly" && <EyeOpenIcon className="size-3.5" />}
                  {sheetPermission === "name_only" && <TextIcon className="size-3.5" />}
                  {sheetPermission === "hidden" && <EyeClosedIcon className="size-3.5" />}
                </Button>
              )}
              {onClose && (
                <Button variant="secondary" onClick={() => { playClickSound(); onClose(); }} className="h-7 px-3 rounded-full font-bold text-xs shadow-sm bg-mirage-100 dark:bg-mirage-800 text-mirage-700 dark:text-mirage-300 border border-mirage-200 dark:border-mirage-700">返回</Button>
              )}
              {(onPrev || onNext) && (
                <div className="flex items-center gap-0.5 bg-mirage-50 dark:bg-mirage-950 rounded-full p-0.5 border border-mirage-200 dark:border-mirage-800">
                  <Button size="icon" variant="ghost" className="h-6 w-6 rounded-full text-mirage-500 hover:bg-white dark:hover:bg-mirage-800 shadow-sm" onClick={() => { playClickSound(); onPrev && onPrev(); }}><ChevronLeftIcon className="size-3.5" /></Button>
                  <Button size="icon" variant="ghost" className="h-6 w-6 rounded-full text-mirage-500 hover:bg-white dark:hover:bg-mirage-800 shadow-sm" onClick={() => { playClickSound(); onNext && onNext(); }}><ChevronRightIcon className="size-3.5" /></Button>
                </div>
              )}
            </div>
          </div>

          <div className={cn("grid gap-2", isReadOnly ? "grid-cols-2 max-w-[240px] mx-auto" : "grid-cols-3")}>
            <div className="flex flex-col items-center bg-red-50/70 dark:bg-red-950/30 border border-red-100 dark:border-red-900/50 rounded-2xl py-1 px-2">
              <span className="text-[10px] font-bold text-red-500 dark:text-red-400 mb-0.5">生命值 HP</span>
              <div className="flex items-center gap-1 w-full justify-center">
                {isReadOnly ? (
                  <span className={cn("text-[13px] font-black py-1 tracking-widest", getHealthStatus(token.health, token.maxHealth).color)}>
                    {getHealthStatus(token.health, token.maxHealth).text}
                  </span>
                ) : (
                  <>
                    {/* 替換為 HeaderNumericInput */}
                    <HeaderNumericInput isReadOnly={isReadOnly} value={token.health} onSave={(val: number) => updateTokenData(HEALTH_METADATA_ID, val)} className="w-9 h-6 text-center text-xs font-bold bg-white dark:bg-mirage-950 rounded-full border-none shadow-sm p-0 focus:ring-1 focus:ring-red-300" />
                    <span className="text-[10px] font-bold text-red-300">/</span>
                    <HeaderNumericInput isReadOnly={isReadOnly} value={token.maxHealth} onSave={(val: number) => updateTokenData(MAX_HEALTH_METADATA_ID, val)} className="w-9 h-6 text-center text-xs font-bold bg-white dark:bg-mirage-950 rounded-full border-none shadow-sm p-0 focus:ring-1 focus:ring-red-300" />
                  </>
                )}
              </div>
            </div>
            <div className="flex flex-col items-center bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/50 rounded-2xl py-1 px-2">
              <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 mb-0.5">臨時 Temp</span>
              {/* 替換為 HeaderNumericInput */}
              <HeaderNumericInput isReadOnly={isReadOnly} value={token.tempHealth} onSave={(val: number) => updateTokenData(TEMP_HEALTH_METADATA_ID, val)} className={cn("w-10 h-6 text-center text-xs font-bold bg-white dark:bg-mirage-950 rounded-full border-none shadow-sm p-0", isReadOnly ? "focus:ring-0" : "focus:ring-1 focus:ring-emerald-300")} />
            </div>
            {!isReadOnly && (
              <div className="flex flex-col items-center bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/50 rounded-2xl py-1 px-2">
                <span className="text-[10px] font-bold text-blue-600 dark:text-blue-300 mb-0.5">
                  護甲 AC
                  {passiveTotals.ac !== 0 && (
                    <span className="ml-1 text-[#bb99ff] font-black">
                      ({formatModifier(passiveTotals.ac)})
                    </span>
                  )}
                </span>
                <HeaderNumericInput
                  isReadOnly={isReadOnly}
                  value={token.armorClass}
                  onSave={(val: number) => updateTokenData(ARMOR_CLASS_METADATA_ID, val)}
                  className="w-10 h-6 text-center text-xs font-bold bg-white dark:bg-mirage-950 rounded-full border-none shadow-sm p-0 focus:ring-1 focus:ring-blue-300"
                />
              </div>
            )}
          </div>
        </div>

        {/* 狀態綁定 */}
        {isReadOnly ? (
          <div className="w-full flex flex-col mt-3 px-3">
            <div className="flex items-center justify-between w-full mb-3">
              <div className="text-sm font-black text-mirage-700 dark:text-mirage-300 pl-2">角色動作與特性</div>
              <div className="ml-2 flex items-center gap-0.5 bg-white dark:bg-mirage-900 rounded-full p-1 h-10 shrink-0 border border-mirage-200 dark:border-mirage-800 shadow-sm">
                <button onClick={() => { playClickSound(); setViewMode("list"); }} className={cn("p-1.5 rounded-full transition-all outline-none", viewMode === "list" ? "bg-mirage-100 dark:bg-mirage-800 text-primary" : "text-mirage-400 hover:text-mirage-600")} title="條列檢視"><ListBulletIcon className="size-4" /></button>
                <button onClick={() => { playClickSound(); setViewMode("grid"); }} className={cn("p-1.5 rounded-full transition-all outline-none", viewMode === "grid" ? "bg-mirage-100 dark:bg-mirage-800 text-primary" : "text-mirage-400 hover:text-mirage-600")} title="網格檢視"><GridIcon className="size-4" /></button>
              </div>
            </div>
            <ActionsTab />
          </div>
        ) : (
          <Tabs value={sheetTab} onValueChange={setSheetTab} className="w-full flex flex-col mt-3 px-3">
            <div className="flex items-center justify-between w-full mb-3">
              <TabsList className="flex-grow grid grid-cols-5 rounded-full bg-white dark:bg-mirage-900 p-1 h-10 shadow-sm border border-mirage-200 dark:border-mirage-800">
                <TabsTrigger value="stats" className="text-[11px] sm:text-xs font-bold h-full rounded-full data-[state=active]:bg-[#bb99ff] data-[state=active]:text-mirage-900 shadow-none transition-colors px-1" onClick={playClickSound}>屬性</TabsTrigger>
                <TabsTrigger value="actions" className="text-[11px] sm:text-xs font-bold h-full rounded-full data-[state=active]:bg-[#bb99ff] data-[state=active]:text-mirage-900 shadow-none transition-colors px-1" onClick={playClickSound}>動作</TabsTrigger>
                <TabsTrigger value="spells" className="text-[11px] sm:text-xs font-bold h-full rounded-full data-[state=active]:bg-[#bb99ff] data-[state=active]:text-mirage-900 shadow-none transition-colors px-1" onClick={playClickSound}>法術</TabsTrigger>
                <TabsTrigger value="inventory" className="text-[11px] sm:text-xs font-bold h-full rounded-full data-[state=active]:bg-[#bb99ff] data-[state=active]:text-mirage-900 shadow-none transition-colors px-1" onClick={playClickSound}>背包</TabsTrigger>
                <TabsTrigger value="info" className="text-[11px] sm:text-xs font-bold h-full rounded-full data-[state=active]:bg-[#bb99ff] data-[state=active]:text-mirage-900 shadow-none transition-colors px-1" onClick={playClickSound}>紀錄</TabsTrigger>
              </TabsList>
              <div className="ml-2 flex items-center gap-0.5 bg-white dark:bg-mirage-900 rounded-full p-1 h-10 shrink-0 border border-mirage-200 dark:border-mirage-800 shadow-sm">
                <button onClick={() => { playClickSound(); setViewMode("list"); }} className={cn("p-1.5 rounded-full transition-colors outline-none", viewMode === "list" ? "bg-[#bb99ff] text-mirage-900 shadow-sm" : "text-mirage-400 hover:text-mirage-600")} title="條列檢視"><ListBulletIcon className="size-4" /></button>
                <button onClick={() => { playClickSound(); setViewMode("grid"); }} className={cn("p-1.5 rounded-full transition-colors outline-none", viewMode === "grid" ? "bg-[#bb99ff] text-mirage-900 shadow-sm" : "text-mirage-400 hover:text-mirage-600")} title="網格檢視"><GridIcon className="size-4" /></button>
              </div>
            </div>

            <TabsContent value="stats" className="m-0"><StatsTab /></TabsContent>
            <TabsContent value="actions" className="m-0"><ActionsTab /></TabsContent>
            <TabsContent value="spells" className="m-0"><SpellsTab /></TabsContent>
            <TabsContent value="inventory" className="m-0"><InventoryTab /></TabsContent>
            <TabsContent value="info" className="m-0"><InfoTab /></TabsContent>
          </Tabs>
        )}
        {isPreviewOpen && imageUrl && (
        <div 
          className="fixed inset-0 z-[100] flex items-center justify-center bg-mirage-950/80 backdrop-blur-sm p-4 animate-in fade-in duration-200"
          onClick={() => { playClickSound(); setIsPreviewOpen(false); }}
        >
          <div className="relative max-w-full max-h-full flex items-center justify-center">
            <img 
              src={imageUrl} 
              className="max-w-[90vw] max-h-[90vh] object-contain rounded-lg shadow-2xl animate-in zoom-in-95" 
              alt={name}
              onClick={(e) => e.stopPropagation()}
            />
            <Button 
              variant="ghost" 
              size="icon" 
              className="absolute top-2 right-2 h-8 w-8 rounded-full bg-mirage-900/50 hover:bg-mirage-900/80 text-white"
              onClick={(e) => { e.stopPropagation(); playClickSound(); setIsPreviewOpen(false); }}
            >
              <Cross2Icon className="size-4" />
            </Button>
          </div>
        </div>
      )}

    </div>
  </TokenProvider>
  );
}