import OBR from "@owlbear-rodeo/sdk";
import { getPluginId } from "../getPluginId";
import {
  ALLOW_PLAYER_EMBERS_METADATA_ID,
  AUTO_CONC_PROMPT_METADATA_ID,
  AUTO_SPELLBOOK_REST_METADATA_ID,
  BAR_AT_TOP_METADATA_ID,
  IGNORE_ENCUMBRANCE_METADATA_ID,
  LEVELING_MODE_METADATA_ID,
  NAME_TAGS_METADATA_ID,
  OFFSET_METADATA_ID,
  PARTY_LEVEL_METADATA_ID,
  REQUIRE_PLAYER_CLAIM_METADATA_ID,
  SEGMENTS_METADATA_ID,
  SettingMetadataId,
  SHOW_BARS_METADATA_ID,
} from "./settingMetadataIds";
import {
  readBooleanFromObject,
  readNumberFromObject,
  readStringFromObject,
} from "./metadataHelpers";

export type SaveLocation = "ROOM" | "SCENE";
export type LevelingMode = "xp" | "milestone";

export async function updateSettingMetadata(
  key: SettingMetadataId,
  value: string | number | boolean | undefined,
  saveLocation: SaveLocation,
) {
  const retrievedMetadata =
    saveLocation === "SCENE"
      ? await OBR.scene.getMetadata()
      : await OBR.room.getMetadata();

  const retrievedExtensionMetadata = retrievedMetadata[
    getPluginId("metadata")
  ] as Record<string, unknown> | undefined;

  const combinedMetadata: Record<string, unknown> = {
    ...retrievedExtensionMetadata,
    [key]: value,
  };

  for (const k of Object.keys(combinedMetadata)) {
    if (combinedMetadata[k] === undefined) delete combinedMetadata[k];
  }

  const settingsObject = { [getPluginId("metadata")]: combinedMetadata };

  if (saveLocation === "SCENE") await OBR.scene.setMetadata(settingsObject);
  else await OBR.room.setMetadata(settingsObject);
}

export type Settings = {
  [index: string]: number | boolean | undefined;
  verticalOffset: number;
  barAtTop: boolean;
  nameTags: boolean;
  showBars: boolean;
  segments: number;
};

export function parseSettings(metadata: unknown): Settings {
  return {
    verticalOffset: readNumberFromObject(metadata, OFFSET_METADATA_ID),
    barAtTop: readBooleanFromObject(metadata, BAR_AT_TOP_METADATA_ID),
    nameTags: readBooleanFromObject(metadata, NAME_TAGS_METADATA_ID),
    showBars: readBooleanFromObject(metadata, SHOW_BARS_METADATA_ID),
    segments: readNumberFromObject(metadata, SEGMENTS_METADATA_ID),
  };
}

export interface CampaignSettings {
  levelingMode: LevelingMode;
  partyLevel: number;
  allowPlayerEmbers: boolean;
  requirePlayerClaim: boolean;
  autoConcPrompt: boolean;
  autoSpellbookRest: boolean;
  ignoreEncumbrance: boolean;
}

export const DEFAULT_CAMPAIGN_SETTINGS: CampaignSettings = {
  levelingMode: "milestone",
  partyLevel: 1,
  allowPlayerEmbers: false,
  requirePlayerClaim: true,
  autoConcPrompt: true,
  autoSpellbookRest: true,
  ignoreEncumbrance: false,
};

export function parseCampaignSettings(metadata: unknown): CampaignSettings {
  const rawMode = readStringFromObject(metadata, LEVELING_MODE_METADATA_ID, "milestone");
  const levelingMode: LevelingMode = rawMode === "xp" ? "xp" : "milestone";
  const rawLevel = readNumberFromObject(metadata, PARTY_LEVEL_METADATA_ID, 1);
  const partyLevel = Math.max(1, Math.min(20, Math.round(rawLevel || 1)));

  return {
    levelingMode,
    partyLevel,
    allowPlayerEmbers: readBooleanFromObject(metadata, ALLOW_PLAYER_EMBERS_METADATA_ID, false),
    requirePlayerClaim: readBooleanFromObject(metadata, REQUIRE_PLAYER_CLAIM_METADATA_ID, true),
    autoConcPrompt: readBooleanFromObject(metadata, AUTO_CONC_PROMPT_METADATA_ID, true),
    autoSpellbookRest: readBooleanFromObject(metadata, AUTO_SPELLBOOK_REST_METADATA_ID, true),
    ignoreEncumbrance: readBooleanFromObject(metadata, IGNORE_ENCUMBRANCE_METADATA_ID, false),
  };
}