// File: src/metadataHelpers/roomBackupHelper.ts
import OBR from "@owlbear-rodeo/sdk";
import { getPluginId, PLUGIN_METADATA_ID } from "@/getPluginId";
import {
  buildRoomCompendiumPatch,
  readRoomCompendium,
} from "./metadataHelpers";
import {
  GlossaryEntry,
  readRoomGlossaryFromMetadata,
  saveRoomGlossary,
} from "@/characterSheet/glossarySystem";
import {
  getAutoGlossaryEnabled,
  setAutoGlossaryEnabled,
} from "@/characterSheet/RichTextSystem";

const CATEGORIES_META_ID = getPluginId("global_categories");

export interface SheetRoomBackupPayload {
  schemaVersion: number;
  project: "character-sheet-room-backup";
  exportedAt: string;
  roomSettings?: Record<string, unknown>;
  sceneSettings?: Record<string, unknown>;
  sceneCategories?: any[];
  customGlossary?: GlossaryEntry[];
  compendium?: {
    actions: Record<string, any>;
    spells: Record<string, any>;
  };
  localPrefs?: {
    autoGlossary: boolean;
  };
}

export interface SheetBackupSelection {
  includeSettings: boolean;
  includeCategories: boolean;
  includeGlossary: boolean;
  includeCompendium: boolean;
}

export async function collectCharacterSheetRoomBackup(
  selection: SheetBackupSelection
): Promise<SheetRoomBackupPayload> {
  const [roomMeta, sceneMeta] = await Promise.all([
    OBR.room.getMetadata(),
    OBR.scene.getMetadata().catch(() => ({} as Record<string, any>)),
  ]);

  const payload: SheetRoomBackupPayload = {
    schemaVersion: 1,
    project: "character-sheet-room-backup",
    exportedAt: new Date().toISOString(),
  };

  if (selection.includeSettings) {
    payload.roomSettings = {
      ...((roomMeta[PLUGIN_METADATA_ID] as Record<string, unknown>) || {}),
    };
    payload.sceneSettings = {
      ...((sceneMeta[PLUGIN_METADATA_ID] as Record<string, unknown>) || {}),
    };
    payload.localPrefs = {
      autoGlossary: getAutoGlossaryEnabled(),
    };
  }

  if (selection.includeCategories && Array.isArray(sceneMeta[CATEGORIES_META_ID])) {
    payload.sceneCategories = sceneMeta[CATEGORIES_META_ID] as any[];
  }

  if (selection.includeGlossary) {
    payload.customGlossary = readRoomGlossaryFromMetadata(roomMeta);
  }

  if (selection.includeCompendium) {
    payload.compendium = readRoomCompendium(roomMeta);
  }

  return payload;
}

export async function restoreCharacterSheetRoomBackup(
  raw: unknown,
  selection: SheetBackupSelection,
  mode: "merge" | "overwrite"
): Promise<string[]> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("無效的備份檔格式");
  }

  const obj = raw as Record<string, any>;
  const restored: string[] = [];
  const [roomMeta, sceneMeta] = await Promise.all([
    OBR.room.getMetadata(),
    OBR.scene.getMetadata().catch(() => ({} as Record<string, any>)),
  ]);

  const roomPatch: Record<string, any> = {};
  const scenePatch: Record<string, any> = {};

  if (selection.includeSettings) {
    if (obj.roomSettings && typeof obj.roomSettings === "object") {
      const existing = (roomMeta[PLUGIN_METADATA_ID] as Record<string, unknown>) || {};
      roomPatch[PLUGIN_METADATA_ID] =
        mode === "overwrite"
          ? { ...obj.roomSettings }
          : { ...existing, ...obj.roomSettings };
      restored.push("房間規則與顯示設定");
    }
    if (obj.sceneSettings && typeof obj.sceneSettings === "object") {
      const existingScene = (sceneMeta[PLUGIN_METADATA_ID] as Record<string, unknown>) || {};
      scenePatch[PLUGIN_METADATA_ID] =
        mode === "overwrite"
          ? { ...obj.sceneSettings }
          : { ...existingScene, ...obj.sceneSettings };
    }
    if (obj.localPrefs && typeof obj.localPrefs.autoGlossary === "boolean") {
      setAutoGlossaryEnabled(obj.localPrefs.autoGlossary);
    }
  }

  if (selection.includeCategories && Array.isArray(obj.sceneCategories)) {
    if (mode === "overwrite") {
      scenePatch[CATEGORIES_META_ID] = obj.sceneCategories;
    } else {
      const existingCats = Array.isArray(sceneMeta[CATEGORIES_META_ID])
        ? (sceneMeta[CATEGORIES_META_ID] as any[])
        : [];
      const byId = new Map(existingCats.map((c) => [c.id, c]));
      for (const c of obj.sceneCategories) {
        if (c && c.id) byId.set(c.id, c);
      }
      scenePatch[CATEGORIES_META_ID] = Array.from(byId.values());
    }
    restored.push("角色分類標籤");
  }

  if (selection.includeCompendium && obj.compendium && typeof obj.compendium === "object") {
    const existingComp = readRoomCompendium(roomMeta);
    const nextComp =
      mode === "overwrite"
        ? {
            actions: obj.compendium.actions || {},
            spells: obj.compendium.spells || {},
          }
        : {
            actions: { ...existingComp.actions, ...(obj.compendium.actions || {}) },
            spells: { ...existingComp.spells, ...(obj.compendium.spells || {}) },
          };
    Object.assign(roomPatch, buildRoomCompendiumPatch(roomMeta, nextComp));
    restored.push("共用動作與法術詞典");
  }

  if (Object.keys(roomPatch).length > 0) {
    await OBR.room.setMetadata(roomPatch);
  }
  if (Object.keys(scenePatch).length > 0) {
    await OBR.scene.setMetadata(scenePatch);
  }

  // Support both unified room backups and legacy glossary-only JSON files
  const incomingGlossary: GlossaryEntry[] | null = Array.isArray(obj.customGlossary)
    ? obj.customGlossary
    : Array.isArray(obj.entries)
    ? obj.entries
    : null;

  if (selection.includeGlossary && incomingGlossary) {
    if (mode === "overwrite") {
      await saveRoomGlossary(incomingGlossary);
    } else {
      const existingGlossary = readRoomGlossaryFromMetadata(roomMeta);
      const byTerm = new Map(existingGlossary.map((g) => [g.term.toLowerCase(), g]));
      for (const entry of incomingGlossary) {
        if (entry && entry.term) byTerm.set(entry.term.toLowerCase(), entry);
      }
      await saveRoomGlossary(Array.from(byTerm.values()));
    }
    restored.push("自訂規則詞庫");
  }

  return restored;
}