// File: src/statInputHelpers.ts

import OBR from "@owlbear-rodeo/sdk";
import { getPluginId } from "./getPluginId";
import {
  ARMOR_CLASS_METADATA_ID,
  HEALTH_METADATA_ID,
  HIDE_METADATA_ID,
  MAX_HEALTH_METADATA_ID,
  StatMetadataID,
  TEMP_HEALTH_METADATA_ID,
} from "./metadataHelpers/itemMetadataIds";

export type InputName =
  | "health"
  | "maxHealth"
  | "tempHealth"
  | "armorClass"
  | "hideStats";

const inputNames: InputName[] = [
  "health",
  "maxHealth",
  "tempHealth",
  "armorClass",
  "hideStats",
];

export function isInputName(id: string): id is InputName {
  return inputNames.includes(id as InputName);
}

// Write a specific value to an array of items via OBR SDK
export async function writeTokenValueToItem(
  itemIds: string[],
  name: InputName,
  value: number | boolean,
) {
  const id = convertInputNameToMetadataId(name);
  const pluginId = getPluginId("metadata");

  await OBR.scene.items.updateItems(itemIds, (items) => {
    for (const item of items) {
      const itemMetadata = item.metadata[pluginId];
      item.metadata[pluginId] = {
        ...(typeof itemMetadata === "object" ? itemMetadata : {}),
        [id]: value,
      };
    }
  });
}

// Calculate the new stat value, supporting inline math operations like +5 or -2
export function getNewStatValue(
  name: InputName,
  inputContent: string,
  previousValue: number,
): number {
  return restrictValueRange(
    convertInputNameToMetadataId(name),
    inlineMath(inputContent, previousValue),
  );
}

// Parse string input to calculate relative or absolute values
function inlineMath(inputContent: string, previousValue: number): number {
  const newValue = parseFloat(inputContent);

  if (Number.isNaN(newValue)) return 0;
  if (inputContent.startsWith("+") || inputContent.startsWith("-")) {
    return Math.trunc(previousValue + Math.trunc(newValue));
  }

  return newValue;
}

// Ensure the values stay within acceptable bounds
function restrictValueRange(id: StatMetadataID, value: number): number {
  switch (id) {
    case HEALTH_METADATA_ID:
    case MAX_HEALTH_METADATA_ID:
      if (value > 9999) {
        value = 9999;
      } else if (value < -999) {
        value = -999;
      }
      break;
    case TEMP_HEALTH_METADATA_ID:
    case ARMOR_CLASS_METADATA_ID:
      if (value > 999) {
        value = 999;
      } else if (value < -999) {
        value = -999;
      }
      break;
    default:
      break;
  }
  return value;
}

function convertInputNameToMetadataId(id: InputName): StatMetadataID {
  switch (id) {
    case "health":
      return HEALTH_METADATA_ID;
    case "maxHealth":
      return MAX_HEALTH_METADATA_ID;
    case "tempHealth":
      return TEMP_HEALTH_METADATA_ID;
    case "armorClass":
      return ARMOR_CLASS_METADATA_ID;
    case "hideStats":
      return HIDE_METADATA_ID;
  }
}