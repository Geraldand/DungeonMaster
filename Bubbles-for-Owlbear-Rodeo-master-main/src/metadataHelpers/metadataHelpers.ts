// File: src/metadataHelpers/metadataHelpers.ts

import { getPluginId, PLUGIN_METADATA_ID } from "@/getPluginId";
import OBR, { Item, Metadata } from "@owlbear-rodeo/sdk";

// Retrieve plugin-specific metadata from an item's metadata object
export function getPluginMetadata(itemMetadata: Metadata, pluginId?: string): Record<string, unknown> | undefined {
  const targetId = pluginId ? pluginId : PLUGIN_METADATA_ID;
  return itemMetadata[targetId] as Record<string, unknown> | undefined;
}

export function readFlatMetadata<T>(itemMetadata: Metadata, key: string, fallback: T): T {
  const flatKey = getPluginId(key);
  if (itemMetadata[flatKey] !== undefined) {
    return itemMetadata[flatKey] as T;
  }
  
  const legacyData = itemMetadata[PLUGIN_METADATA_ID] as Record<string, unknown> | undefined;
  if (legacyData && legacyData[key] !== undefined) {
    return legacyData[key] as T;
  }

  return fallback;
}

export function safeObjectRead(object: unknown, key: string): unknown {
  if (typeof object !== "object" || object === null) {
    return undefined;
  }
  return (object as Record<string, unknown>)[key];
}

export function readBooleanFromObject(
  object: unknown,
  key: string,
  fallback: boolean = false,
): boolean {
  const value = safeObjectRead(object, key);
  if (typeof value !== "boolean") return fallback;
  return value;
}

export function readNumberFromObject(
  object: unknown,
  key: string,
  fallback: number = 0,
): number {
  const value = safeObjectRead(object, key);
  if (typeof value === "number" && !Number.isNaN(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return fallback;
}

export function readStringFromObject(
  object: unknown,
  key: string,
  fallback: string = "",
): string {
  const value = safeObjectRead(object, key);
  if (typeof value !== "string") return fallback;
  return value;
}

export async function updatePluginMetadataBatch(
  itemIds: string[],
  metadataUpdates: Record<string, unknown>,
  pluginId?: string
): Promise<void> {
  const targetId = pluginId ? pluginId : PLUGIN_METADATA_ID;

  await OBR.scene.items.updateItems(itemIds, (items: Item[]) => {
    for (const item of items) {
      if (item.metadata[targetId] === undefined) {
        item.metadata[targetId] = {};
      }
      
      const currentMetadata = item.metadata[targetId] as Record<string, unknown>;
      
      item.metadata[targetId] = {
        ...currentMetadata,
        ...metadataUpdates
      };
    }
  });
}
export function getMergedArray<T extends { id: string }>(item: Item, baseKey: string, fallbackKey?: string): T[] {
  const fallbackData = ((fallbackKey ? (item.metadata[PLUGIN_METADATA_ID] as Record<string, unknown>)?.[fallbackKey] : []) as T[]) || [];
  const currentData = (item.metadata[baseKey] as T[]) || [];
  
  const mergedMap = new Map<string, T>();
  
  // First add fallback legacy data
  if (Array.isArray(fallbackData)) {
    fallbackData.forEach(x => { if (x && x.id) mergedMap.set(x.id, x); });
  }
  
  // Then override with current base array data
  if (Array.isArray(currentData)) {
    currentData.forEach(x => { if (x && x.id) mergedMap.set(x.id, { ...(mergedMap.get(x.id) || {}), ...x } as T); });
  }

  // Finally override with isolated flat keys
  for (const key in item.metadata) {
    if (key.startsWith(`${baseKey}_`)) {
      const data = item.metadata[key] as Partial<T>;
      if (data && data.id) {
        mergedMap.set(data.id, { ...(mergedMap.get(data.id) || {}), ...data } as T);
      }
    }
  }
  
  return Array.from(mergedMap.values());
}

export function getMergedObject(item: Item, baseKey: string, fallbackKey?: string): Record<string, any> {
  const baseData = (item.metadata[baseKey] || (fallbackKey ? (item.metadata[PLUGIN_METADATA_ID] as Record<string, unknown>)?.[fallbackKey] : {})) || {};
  const mergedObj = { ...(baseData as Record<string, any>) };

  for (const key in item.metadata) {
    if (key.startsWith(`${baseKey}_`)) {
      const suffix = key.split("_").pop();
      if (suffix) {
        mergedObj[suffix] = { ...mergedObj[suffix], ...(item.metadata[key] as any) };
      }
    }
  }
  return mergedObj;
}