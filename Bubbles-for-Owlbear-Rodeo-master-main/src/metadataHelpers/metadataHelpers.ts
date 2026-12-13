// File: src/metadataHelpers/metadataHelpers.ts

import { getPluginId, PLUGIN_METADATA_ID } from "@/getPluginId";
import OBR, { Item, Metadata } from "@owlbear-rodeo/sdk";

const MAX_SAFE_METADATA_BYTES = 11000;
const MAX_SAFE_COMPENDIUM_CHUNK_BYTES = 10500;
const utf8Encoder = new TextEncoder();

interface ChunkedMarker {
  __chunked: true;
  count: number;
  id?: string;
}

function getUtf8ByteLength(str: string): number {
  return utf8Encoder.encode(str).length;
}

function isChunkedMarker(value: unknown): value is ChunkedMarker {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as Record<string, unknown>).__chunked === true &&
    typeof (value as Record<string, unknown>).count === "number"
  );
}

// Split a serialized string into UTF-8 byte-safe chunks without breaking surrogate pairs
function splitStringByUtf8Bytes(str: string, maxBytes: number): string[] {
  if (getUtf8ByteLength(str) <= maxBytes) return [str];
  const chunks: string[] = [];
  let offset = 0;
  const approxChars = Math.max(256, Math.floor(maxBytes / 3));

  while (offset < str.length) {
    let end = Math.min(str.length, offset + approxChars);
    if (end < str.length) {
      const code = str.charCodeAt(end - 1);
      if (code >= 0xd800 && code <= 0xdbff) end -= 1;
    }

    let slice = str.slice(offset, end);
    while (getUtf8ByteLength(slice) > maxBytes && end > offset + 1) {
      end = offset + Math.max(1, Math.floor((end - offset) * 0.75));
      if (end < str.length) {
        const code = str.charCodeAt(end - 1);
        if (code >= 0xd800 && code <= 0xdbff) end -= 1;
      }
      slice = str.slice(offset, end);
    }

    chunks.push(slice);
    offset = end;
  }

  return chunks;
}

function clearChunkParts(metadata: Record<string, any>, baseKey: string): void {
  const partPrefix = `${baseKey}_p`;
  for (const key of Object.keys(metadata)) {
    if (key.startsWith(partPrefix) && /^\d+$/.test(key.slice(partPrefix.length))) {
      delete metadata[key];
    }
  }
}

// Read a value that may be stored directly or split across _p0, _p1 sub-keys
export function readChunkedMetadataValue<T = any>(
  metadata: Record<string, any> | undefined,
  baseKey: string
): T | undefined {
  if (!metadata || typeof metadata !== "object") return undefined;
  const raw = metadata[baseKey];
  if (raw === undefined) return undefined;

  if (!isChunkedMarker(raw)) {
    return raw as T;
  }

  const parts: string[] = [];
  for (let i = 0; i < raw.count; i++) {
    const part = metadata[`${baseKey}_p${i}`];
    if (typeof part !== "string") return undefined;
    parts.push(part);
  }

  try {
    return JSON.parse(parts.join("")) as T;
  } catch {
    return undefined;
  }
}

// Write a value directly if under 11KB, otherwise transparently split into _p0, _p1 sub-keys
export function writeChunkedMetadataValue(
  metadata: Record<string, any>,
  baseKey: string,
  value: unknown,
  maxBytes = MAX_SAFE_METADATA_BYTES
): void {
  clearChunkParts(metadata, baseKey);

  if (value === undefined) {
    delete metadata[baseKey];
    return;
  }

  const serialized = JSON.stringify(value);
  if (serialized === undefined) {
    delete metadata[baseKey];
    return;
  }

  if (getUtf8ByteLength(serialized) <= maxBytes) {
    metadata[baseKey] = value;
    return;
  }

  const chunks = splitStringByUtf8Bytes(serialized, maxBytes);
  const marker: ChunkedMarker = {
    __chunked: true,
    count: chunks.length,
    ...(typeof value === "object" && value !== null && typeof (value as any).id === "string"
      ? { id: (value as any).id }
      : {})
  };
  metadata[baseKey] = marker;
  chunks.forEach((chunk, idx) => {
    metadata[`${baseKey}_p${idx}`] = chunk;
  });
}

// Remove a metadata key along with any of its _p* chunk parts
export function deleteChunkedMetadataValue(
  metadata: Record<string, any>,
  baseKey: string
): void {
  clearChunkParts(metadata, baseKey);
  delete metadata[baseKey];
}

// Retrieve plugin-specific metadata from an item's metadata object
export function getPluginMetadata(
  itemMetadata: Metadata,
  pluginId?: string
): Record<string, unknown> | undefined {
  const targetId = pluginId ? pluginId : PLUGIN_METADATA_ID;
  return itemMetadata[targetId] as Record<string, unknown> | undefined;
}

export function readFlatMetadata<T>(itemMetadata: Metadata, key: string, fallback: T): T {
  const flatKey = getPluginId(key);
  const flatVal = readChunkedMetadataValue<T>(itemMetadata as Record<string, any>, flatKey);
  if (flatVal !== undefined) {
    return flatVal;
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
  fallback: boolean = false
): boolean {
  const value = safeObjectRead(object, key);
  if (typeof value !== "boolean") return fallback;
  return value;
}

export function readNumberFromObject(
  object: unknown,
  key: string,
  fallback: number = 0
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
  fallback: string = ""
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

export function getMergedArray<T extends { id: string }>(
  item: Item,
  baseKey: string,
  fallbackKey?: string
): T[] {
  const rawMeta = item.metadata as Record<string, any>;
  const fallbackData =
    ((fallbackKey ? (rawMeta[PLUGIN_METADATA_ID] as Record<string, unknown>)?.[fallbackKey] : []) as T[]) || [];
  const currentData = (rawMeta[baseKey] as T[]) || [];

  const mergedMap = new Map<string, T>();

  // First add fallback legacy data
  if (Array.isArray(fallbackData)) {
    fallbackData.forEach(x => {
      if (x && x.id) mergedMap.set(x.id, x);
    });
  }

  // Then override with current base array data
  if (Array.isArray(currentData)) {
    currentData.forEach(x => {
      if (x && x.id) mergedMap.set(x.id, { ...(mergedMap.get(x.id) || {}), ...x } as T);
    });
  }

  // Finally override with isolated flat keys, automatically reassembling chunked entries
  const prefix = `${baseKey}_`;
  for (const key of Object.keys(rawMeta)) {
    if (!key.startsWith(prefix)) continue;

    // Skip raw chunk slice keys belonging to a chunked parent entry
    const parentKey = key.replace(/_p\d+$/, "");
    if (parentKey !== key && isChunkedMarker(rawMeta[parentKey])) {
      continue;
    }

    const data = readChunkedMetadataValue<Partial<T>>(rawMeta, key);
    if (data && typeof data === "object" && data.id) {
      mergedMap.set(data.id, { ...(mergedMap.get(data.id) || {}), ...data } as T);
    }
  }

  return Array.from(mergedMap.values());
}

export function getMergedObject(
  item: Item,
  baseKey: string,
  fallbackKey?: string
): Record<string, any> {
  const baseData =
    item.metadata[baseKey] ||
    (fallbackKey ? (item.metadata[PLUGIN_METADATA_ID] as Record<string, unknown>)?.[fallbackKey] : {}) ||
    {};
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

// Sharded storage helpers for room-wide global compendium
const COMPENDIUM_LEGACY_KEY = getPluginId("global_compendium");
const COMPENDIUM_META_KEY = getPluginId("global_compendium_meta");
const COMPENDIUM_CHUNK_PREFIX = getPluginId("global_compendium_c");

export function hasRoomCompendium(roomMeta: Record<string, any> | undefined): boolean {
  if (!roomMeta || typeof roomMeta !== "object") return false;
  if (roomMeta[COMPENDIUM_META_KEY] !== undefined || roomMeta[COMPENDIUM_LEGACY_KEY] !== undefined) {
    return true;
  }
  return Object.keys(roomMeta).some(k => k.startsWith(COMPENDIUM_CHUNK_PREFIX));
}

export function readRoomCompendium(roomMeta: Record<string, any> | undefined): {
  actions: Record<string, any>;
  spells: Record<string, any>;
} {
  const empty = { actions: {}, spells: {} };
  if (!roomMeta || typeof roomMeta !== "object") return empty;

  const header = roomMeta[COMPENDIUM_META_KEY] as { chunkCount?: number } | undefined;
  const chunkCount = Math.max(0, Number(header?.chunkCount) || 0);
  const chunkKeys: string[] = [];

  if (chunkCount > 0) {
    for (let i = 0; i < chunkCount; i++) {
      chunkKeys.push(`${COMPENDIUM_CHUNK_PREFIX}${i}`);
    }
  } else {
    for (const key of Object.keys(roomMeta)) {
      if (key.startsWith(COMPENDIUM_CHUNK_PREFIX)) chunkKeys.push(key);
    }
    chunkKeys.sort((a, b) => {
      const ia = Number(a.slice(COMPENDIUM_CHUNK_PREFIX.length)) || 0;
      const ib = Number(b.slice(COMPENDIUM_CHUNK_PREFIX.length)) || 0;
      return ia - ib;
    });
  }

  if (chunkKeys.length > 0) {
    const parts: string[] = [];
    for (const key of chunkKeys) {
      const part = roomMeta[key];
      if (typeof part === "string") parts.push(part);
    }
    if (parts.length > 0) {
      try {
        const parsed = JSON.parse(parts.join(""));
        return {
          actions: parsed?.actions && typeof parsed.actions === "object" ? parsed.actions : {},
          spells: parsed?.spells && typeof parsed.spells === "object" ? parsed.spells : {}
        };
      } catch {
        // Fall through to legacy key if chunk payload was corrupted
      }
    }
  }

  const legacy = roomMeta[COMPENDIUM_LEGACY_KEY] as any;
  if (legacy && typeof legacy === "object") {
    return {
      actions: legacy.actions && typeof legacy.actions === "object" ? legacy.actions : {},
      spells: legacy.spells && typeof legacy.spells === "object" ? legacy.spells : {}
    };
  }

  return empty;
}

// Build a room metadata patch that shards global_compendium and clears the legacy single key
export function buildRoomCompendiumPatch(
  existingRoomMeta: Record<string, any>,
  nextCompendium: { actions: Record<string, any>; spells: Record<string, any> }
): Record<string, any> {
  const serialized = JSON.stringify({
    actions: nextCompendium.actions || {},
    spells: nextCompendium.spells || {}
  });
  const chunks = splitStringByUtf8Bytes(serialized, MAX_SAFE_COMPENDIUM_CHUNK_BYTES);
  const patch: Record<string, any> = {
    [COMPENDIUM_LEGACY_KEY]: undefined,
    [COMPENDIUM_META_KEY]: {
      version: 1,
      chunkCount: chunks.length,
      updatedAt: Date.now()
    }
  };

  for (const key of Object.keys(existingRoomMeta || {})) {
    if (key.startsWith(COMPENDIUM_CHUNK_PREFIX)) {
      const idx = Number(key.slice(COMPENDIUM_CHUNK_PREFIX.length));
      if (Number.isNaN(idx) || idx >= chunks.length) {
        patch[key] = undefined;
      }
    }
  }

  chunks.forEach((chunk, idx) => {
    patch[`${COMPENDIUM_CHUNK_PREFIX}${idx}`] = chunk;
  });

  return patch;
}