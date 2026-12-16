// File: src/characterSheet/sheetExport.ts
import Token from "@/metadataHelpers/TokenType";
import { getPluginId, PLUGIN_METADATA_ID } from "@/getPluginId";
import {
  getMergedArray,
  readChunkedMetadataValue,
} from "@/metadataHelpers/metadataHelpers";
import { getName } from "@/metadataHelpers/nameHelpers";
import { getUnifiedSpells } from "./SheetComponents";

export function sanitizeExportFileName(raw: string): string {
  const cleaned = (raw || "Character")
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1f]+/g, "_")
    .replace(/\s+/g, " ")
    .slice(0, 64);
  return cleaned || "Character";
}

export function buildCharacterSheetExportData(token: Token): Record<string, any> {
  const rawMetadata = (token.item.metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};
  const trackers = getMergedArray<any>(token.item, getPluginId("trackers"), "trackers");
  const journalCards = getMergedArray<any>(token.item, getPluginId("journalCards"), "journalCards");
  const rawPortraitGallery =
    readChunkedMetadataValue<unknown>(token.item.metadata, getPluginId("portraitGallery")) ??
    rawMetadata.portraitGallery;
  const portraitGallery = Array.isArray(rawPortraitGallery) ? rawPortraitGallery : [];
  const rawPortraitLore =
    readChunkedMetadataValue<unknown>(token.item.metadata, getPluginId("portraitLore")) ??
    rawMetadata.portraitLore;
  const portraitLore = typeof rawPortraitLore === "string" ? rawPortraitLore : "";

  return {
    abilities: token.abilities,
    saves: token.saves,
    skills: token.skills,
    actions: (token.actions || []).map((act) =>
      act.isFormActive ? { ...act, isFormActive: false, activeFormId: "" } : act
    ),
    spells: getUnifiedSpells(token.spells || [], rawMetadata.spellbook || []),
    health: token.health,
    maxHealth: token.maxHealth,
    tempHealth: token.tempHealth,
    armorClass: token.armorClass,
    level: token.level,
    spellcastingAbility: token.spellcastingAbility,
    spellSlots: token.spellSlots,
    characterTraits: rawMetadata.characterTraits || {},

    spellThemeOverride: token.spellThemeOverride,
    spellFrameStyle: rawMetadata.spellFrameStyle || "modern",
    spellPrepLimit: rawMetadata.spellPrepLimit,
    spellLoadouts: rawMetadata.spellLoadouts,
    pactMagic: rawMetadata.pactMagic,
    inventory: token.inventory,
    currency: token.currency,
    extradimensionalCategories: rawMetadata.extradimensionalCategories || [],
    trackers,
    journalCards,

    xp: rawMetadata.xp || 0,
    exhaustion: rawMetadata.exhaustion || 0,
    deathSaves: rawMetadata.deathSaves || { successes: 0, failures: 0 },
    hitDiceType: rawMetadata.hitDiceType || "d8",
    currentHitDice:
      rawMetadata.currentHitDice !== undefined ? rawMetadata.currentHitDice : token.level,
    heroicInspiration: rawMetadata.heroicInspiration || false,
    roleplayAnchors: rawMetadata.roleplayAnchors,
    portraitGallery,
    portraitLore,
    revealedInfo: rawMetadata.revealedInfo || [],
    hiddenTags: rawMetadata.hiddenTags || [],
    sheetCategory: rawMetadata.sheetCategory,
    sheetPermission: rawMetadata.sheetPermission,
    inventoryTheme: rawMetadata.inventoryTheme,
    tempHpSource: rawMetadata.tempHpSource,

    actionOrder: token.actionOrder,
    tagOrder: token.tagOrder,
    deletedDefaults: token.deletedDefaults,
  };
}

export function downloadCharacterSheetJson(token: Token, suffixIndex?: number): string {
  const dataToExport = buildCharacterSheetExportData(token);
  const rawName = getName(token.item, true) || (token.item as any).text?.plainText || token.item.name || "Character";
  const baseName = sanitizeExportFileName(rawName);
  const fileName =
    suffixIndex && suffixIndex > 1 ? `${baseName}_${suffixIndex}_Sheet.json` : `${baseName}_Sheet.json`;

  const blob = new Blob([JSON.stringify(dataToExport, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return fileName;
}
