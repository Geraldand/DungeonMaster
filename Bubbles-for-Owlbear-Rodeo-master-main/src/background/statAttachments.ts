import OBR, { Image, Item, isImage, Text, Curve, Label, Shape } from "@owlbear-rodeo/sdk";
import { getPluginId } from "../getPluginId";
import {
  FULL_BAR_HEIGHT,
  SHORT_BAR_HEIGHT,
  createHealthBar,
  createNameTag,
  createStatBubble,
  createShieldBubble,
  hpBackgroundId,
  hpFillId,
  hpTextId,
  acBackgroundId,
  acTextId,
  thpBackgroundId,
  thpTextId,
  getNameTagId,
} from "./compoundItemHelpers";
import { getOriginAndBounds } from "./mathHelpers";
import { getTokenStats } from "../metadataHelpers/itemMetadataHelpers";
import { getName, NAME_METADATA_ID } from "@/metadataHelpers/nameHelpers";
import { Settings } from "@/metadataHelpers/settingMetadataHelpers";
import getGlobalSettings from "./getGlobalSettings";

let itemsLast: Image[] = [];
let settings: Settings = {
  verticalOffset: 0, barAtTop: false, showBars: false, segments: 0, nameTags: false,
};
let callbacksStarted = false;
let userRoleLast: "GM" | "PLAYER";

let cleanupFunctions: Array<() => void> = [];
let itemChangeTimeout: ReturnType<typeof setTimeout> | null = null;

export default async function startBackground() {
  const initScene = async () => {
    settings = (await getGlobalSettings(settings)).settings;

    await refreshAllHealthBars();
    await startCallbacks();
  };

  OBR.scene.isReady().then((isReady) => {
    if (isReady) initScene();
  });

  OBR.scene.onReadyChange(async (isReady) => {
    if (isReady) {
      await initScene();
    } else {
      stopCallbacks();
    }
  });
}

function stopCallbacks() {
  cleanupFunctions.forEach(unsub => unsub());
  cleanupFunctions = [];
  callbacksStarted = false;
}

async function refreshAllHealthBars() {
  const items: Image[] = await OBR.scene.items.getItems(
    (item) => (item.layer === "CHARACTER" || item.layer === "MOUNT") && isImage(item),
  );
  itemsLast = items;
  const role = await OBR.player.getRole();
  const sceneDpi = await OBR.scene.grid.getDpi();
  await syncAttachments(items, role, sceneDpi);
}

async function startCallbacks() {
  if (callbacksStarted) return;
  callbacksStarted = true;

  userRoleLast = await OBR.player.getRole();

  cleanupFunctions.push(
    OBR.player.onChange(async () => {
      const userRole = await OBR.player.getRole();
      if (userRole !== userRoleLast) {
        refreshAllHealthBars();
        userRoleLast = userRole;
      }
    }),
    OBR.scene.onMetadataChange(async (metadata) => {
      const { settings: newSettings, isChanged: doRefresh } = await getGlobalSettings(settings, metadata);
      settings = newSettings;
      if (doRefresh) {
        refreshAllHealthBars();
      }
    }),
    OBR.room.onMetadataChange(async (metadata) => {
      const { settings: newSettings, isChanged: doRefresh } = await getGlobalSettings(settings, undefined, metadata);
      settings = newSettings;
      if (doRefresh) {
        refreshAllHealthBars();
      }
    }),
    OBR.scene.items.onChange((itemsFromCallback) => {
      // Clear previous timeout to debounce the event
      if (itemChangeTimeout) clearTimeout(itemChangeTimeout);

      // Execute logic after 100ms of inactivity to prevent performance drop during dragging
      itemChangeTimeout = setTimeout(async () => {
        const imagesFromCallback: Image[] = [];
        for (const item of itemsFromCallback) {
          if ((item.layer === "CHARACTER" || item.layer === "MOUNT") && isImage(item)) {
            imagesFromCallback.push(item);
          }
        }
        const changedItems: Image[] = getChangedItems(imagesFromCallback);
        itemsLast = imagesFromCallback;

        if (changedItems.length === 0) return;

        const role = await OBR.player.getRole();
        const sceneDpi = await OBR.scene.grid.getDpi();
        await syncAttachments(changedItems, role, sceneDpi);
      }, 100);
    })
  );
}

// Helper function to check if relevant metadata for attachments changed
function hasAttachmentMetadataChanged(lastMeta: any, currentMeta: any): boolean {
  if (!lastMeta && !currentMeta) return false;
  if (!lastMeta || !currentMeta) return true;

  const keysToCheck = [
    "health",
    "max health",
    "temporary health",
    "armor class",
    "hide",
    "sheetPermission"
  ];

  for (const key of keysToCheck) {
    if (lastMeta[key] !== currentMeta[key]) return true;
  }
  return false;
}

function getChangedItems(imagesFromCallback: Image[]) {
  const changedItems: Image[] = [];
  const lastMap = new Map(itemsLast.map(i => [i.id, i]));
  const pluginId = getPluginId("metadata");
  const namePluginId = getPluginId(NAME_METADATA_ID);

  for (const current of imagesFromCallback) {
    const last = lastMap.get(current.id);
    if (!last) {
      changedItems.push(current);
      continue;
    }

    // Strict shallow comparison to prevent false positive updates and avoid JSON.stringify overhead
    if (
      last.scale.x !== current.scale.x ||
      last.scale.y !== current.scale.y ||
      (settings.nameTags && last.name !== current.name) ||
      last.position.x !== current.position.x ||
      last.position.y !== current.position.y ||
      last.grid.offset.x !== current.grid.offset.x ||
      last.grid.offset.y !== current.grid.offset.y ||
      last.grid.dpi !== current.grid.dpi ||
      last.visible !== current.visible ||
      last.metadata[namePluginId] !== current.metadata[namePluginId] ||
      hasAttachmentMetadataChanged(last.metadata[pluginId], current.metadata[pluginId])
    ) {
      changedItems.push(current);
    }
  }
  return changedItems;
}

function generateIdealItems(item: Image, role: "PLAYER" | "GM", dpi: number): Item[] {
  const meta = (item.metadata[getPluginId("metadata")] as any) || {};
  const sheetPerm = meta.sheetPermission || "edit";

  // Player hidden check
  if (role === "PLAYER" && sheetPerm === "hidden") {
    return [];
  }

  const idealItems: Item[] = [];
  const { origin, bounds } = getOriginAndBounds(settings, item, dpi);
  const [health, maxHealth, tempHealth, armorClass, statsVisible] = getTokenStats(item);

  const isReadonlyPlayer = role === "PLAYER" && sheetPerm === "readonly";
  const isNameOnlyPlayer = role === "PLAYER" && sheetPerm === "name_only";
  const showExactStats = role === "GM" || (sheetPerm === "edit" && statsVisible);

  // Health bar generation
  if (maxHealth > 0 && !isNameOnlyPlayer) {
    if (isReadonlyPlayer) {
      idealItems.push(...createHealthBar(item, bounds, health, maxHealth, true, origin, "full", 0, health, false));
    } else if (showExactStats) {
      idealItems.push(...createHealthBar(item, bounds, health, maxHealth, true, origin, "full", 0, health, true));
    } else if (settings.showBars) {
      idealItems.push(...createHealthBar(item, bounds, health, maxHealth, false, origin, "short", settings.segments, health, false));
    }
  }

  // Armor class is hidden for readonly and name_only players
  if (showExactStats && !isNameOnlyPlayer) {
    if (armorClass > 0) {
      const radius = bounds.width / 2; const distanceFromCenter = radius + 12;
      const armorPosition = { x: origin.x + (distanceFromCenter * 0.707), y: origin.y - (distanceFromCenter * 0.707) };
      idealItems.push(...createShieldBubble(item, armorClass, "#38bdf8", armorPosition, acBackgroundId(item.id), acTextId(item.id)));
    }
  }

  // Temporary health is shown normally for readonly players, but hidden for name_only
  if ((showExactStats || isReadonlyPlayer) && !isNameOnlyPlayer) {
    if (tempHealth > 0) {
      const radius = bounds.width / 2; const distanceFromCenter = radius + 12;
      const tempHealthPosition = { x: origin.x - (distanceFromCenter * 0.707), y: origin.y - (distanceFromCenter * 0.707) };
      idealItems.push(...createStatBubble(item, tempHealth, "#fbbf24", tempHealthPosition, thpBackgroundId(item.id), thpTextId(item.id)));
    }
  }

  // Name tag generation
  const plainText = getName(item);
  const isHidden = sheetPerm === "hidden";

  // Force render name tag for GM if token is hidden
  if ((settings.nameTags || isHidden) && plainText !== "") {
    const radius = bounds.height / 2;
    const nameTagPosition = { x: origin.x, y: origin.y };
    let hasBar = false;
    let isShort = false;

    // Check if bar is rendered to adjust vertical position
    if (maxHealth > 0 && !isHidden && !isNameOnlyPlayer) {
      if (isReadonlyPlayer || showExactStats) hasBar = true;
      else if (settings.showBars) { hasBar = true; isShort = true; }
    }

    // 取得全域設定中的垂直偏移量
    const vOffset = settings.verticalOffset || 0;

    if (settings.barAtTop) {
      // Calculate top position above the token and health bar
      nameTagPosition.y = origin.y - radius - 4 + vOffset;
      if (hasBar) {
        nameTagPosition.y -= (isShort ? SHORT_BAR_HEIGHT : FULL_BAR_HEIGHT) + 12;
      }
    } else {
      // Calculate bottom position below the token
      // 當處於隱藏狀態時，由於沒有原生標籤卡位，將標籤往上移約 16 像素使其更貼近 Token
      const hiddenAdjust = isHidden ? -16 : 4;
      nameTagPosition.y = origin.y + radius + hiddenAdjust + vOffset;
    }
    idealItems.push(...createNameTag(item, dpi, plainText, nameTagPosition, settings.barAtTop ? "DOWN" : "UP"));
  }

  return idealItems;
}

async function syncAttachments(tokens: Image[], role: "PLAYER" | "GM", dpi: number) {
  if (tokens.length === 0) return;

  const allPossibleIds = tokens.flatMap(token => [
    hpBackgroundId(token.id), hpFillId(token.id), hpTextId(token.id), `${token.id}health-label`, acBackgroundId(token.id), acTextId(token.id), thpBackgroundId(token.id), thpTextId(token.id), getNameTagId(token.id)
  ]);

  const existingAttachments = await OBR.scene.local.getItems(allPossibleIds);
  const existingMap = new Map(existingAttachments.map(i => [i.id, i]));
  const itemsToAdd: Item[] = [];
  const itemsToUpdate = new Map<string, Item>();
  const itemsToDelete: string[] = [];

  for (const token of tokens) {
    const idealItems = generateIdealItems(token, role, dpi);
    const idealMap = new Map(idealItems.map(i => [i.id, i]));
    const tokenPossibleIds = [
      hpBackgroundId(token.id), hpFillId(token.id), hpTextId(token.id), `${token.id}health-label`, acBackgroundId(token.id), acTextId(token.id), thpBackgroundId(token.id), thpTextId(token.id), getNameTagId(token.id)
    ];

    for (const id of tokenPossibleIds) {
      const ideal = idealMap.get(id);
      const existing = existingMap.get(id);
      if (ideal && !existing) itemsToAdd.push(ideal);
      else if (ideal && existing) itemsToUpdate.set(id, ideal);
      else if (!ideal && existing) itemsToDelete.push(id);
    }
  }

  if (itemsToDelete.length > 0) await OBR.scene.local.deleteItems(itemsToDelete);
  if (itemsToAdd.length > 0) await OBR.scene.local.addItems(itemsToAdd);
  if (itemsToUpdate.size > 0) {
    await OBR.scene.local.updateItems(Array.from(itemsToUpdate.keys()), (items) => {
      for (const item of items) {
        const ideal = itemsToUpdate.get(item.id);
        if (ideal) {
          // 透過明確的型別轉換與整包替換，完美觸發 OBR 畫面更新並消除 TS 與 SDK 驗證錯誤
          if (item.type === "TEXT" && ideal.type === "TEXT") {
            const i = item as Text;
            const idl = ideal as Text;
            i.text = idl.text;
            i.position = idl.position;
            i.visible = idl.visible;
          } else if (item.type === "CURVE" && ideal.type === "CURVE") {
            const i = item as Curve;
            const idl = ideal as Curve;
            i.points = idl.points;
            i.style = idl.style;
            i.position = idl.position;
            i.visible = idl.visible;
          } else if (item.type === "LABEL" && ideal.type === "LABEL") {
            const i = item as Label;
            const idl = ideal as Label;
            i.text = idl.text;
            i.position = idl.position;
            i.style = idl.style; // 將 pointerDirection 替換為完整的 style 覆寫
            i.visible = idl.visible;
          } else if (item.type === "SHAPE" && ideal.type === "SHAPE") {
            const i = item as Shape;
            const idl = ideal as Shape;
            i.width = idl.width;
            i.height = idl.height;
            i.style = idl.style;
            i.position = idl.position;
            i.visible = idl.visible;
          }
        }
      }
    });
  }
}