import OBR, { Image, Item, isImage, Text, Curve, Label, Shape, Effect } from "@owlbear-rodeo/sdk";
import { getPluginId } from "../getPluginId";
import {
  FULL_BAR_HEIGHT,
  SHORT_BAR_HEIGHT,
  createHealthBar,
  createNameTag,
  createStatBubble,
  createShieldBubble,
  createGrayscaleEffect,
  hpBackgroundId,
  hpFillId,
  hpTextId,
  acBackgroundId,
  acTextId,
  thpBackgroundId,
  thpTextId,
  getNameTagId,
  grayscaleEffectId,
} from "./compoundItemHelpers";
import { getOriginAndBounds } from "./mathHelpers";
import { getTokenStats } from "../metadataHelpers/itemMetadataHelpers";
import {
  getMergedArray,
  writeChunkedMetadataValue,
} from "../metadataHelpers/metadataHelpers";
import { getName, NAME_METADATA_ID } from "@/metadataHelpers/nameHelpers";
import { Settings } from "@/metadataHelpers/settingMetadataHelpers";
import { CustomAction, CustomSpell, FormSwitchConfig } from "@/metadataHelpers/TokenType";
import getGlobalSettings from "./getGlobalSettings";

const SHOP_EVENT_CHANNEL = "com.yourname.character-sheet-extension/shop-events";
const INITIATIVE_META_KEY = "com.pretty-initiative/metadata";

const isValidCharacterImage = (item: Item): item is Image => {
  if ((item.layer !== "CHARACTER" && item.layer !== "MOUNT") || !isImage(item)) return false;
  if (Object.keys(item.metadata || {}).some((k) => k.startsWith("eu.armindo.embers"))) return false;
  const url = (item.image?.url || "").toLowerCase();
  if (url.includes(".webm") || url.includes(".mp4")) return false;
  return true;
};

let itemsLast: Image[] = [];
let settings: Settings = {
  verticalOffset: 0, barAtTop: false, showBars: false, segments: 0, nameTags: false,
};
let callbacksStarted = false;
let userRoleLast: "GM" | "PLAYER";

let cleanupFunctions: Array<() => void> = [];
let itemChangeTimeout: ReturnType<typeof setTimeout> | null = null;

function getActiveFormFromAction(act: CustomAction): FormSwitchConfig | null {
  if (!act?.hasFormSwitch || !act.isFormActive) return null;
  const forms =
    Array.isArray(act.formConfigs) && act.formConfigs.length > 0
      ? act.formConfigs
      : act.formConfig
      ? [act.formConfig]
      : [];
  if (forms.length === 0) return null;
  if (act.activeFormId) {
    const matched = forms.find((f) => f.id === act.activeFormId);
    if (matched) return matched;
  }
  return forms[0];
}

// Compute effective AC matching CharacterSheetApp so map shield stays in sync
function computeEffectiveAcForItem(item: Image, baseAc: number): number {
  const actions = getMergedArray<CustomAction>(item, getPluginId("actions"), "actions");
  const spells = getMergedArray<CustomSpell>(item, getPluginId("spells"), "spells");

  let activeForm: FormSwitchConfig | null = null;
  for (const act of actions) {
    const found = getActiveFormFromAction(act);
    if (found) {
      activeForm = found;
      break;
    }
  }

  let effectiveAC = baseAc;
  if (activeForm && activeForm.acMode === "override" && activeForm.acValue !== undefined) {
    effectiveAC = Number(activeForm.acValue) || baseAc;
  } else if (activeForm && activeForm.acMode === "bonus" && activeForm.acValue) {
    effectiveAC += Number(activeForm.acValue) || 0;
  }

  for (const act of actions) {
    const isActive = act.hasFormSwitch ? Boolean(act.isFormActive) : act.isPassiveActive !== false;
    if (!isActive || !Array.isArray(act.passiveBonuses)) continue;
    for (const rule of act.passiveBonuses) {
      if (rule?.target === "ac") effectiveAC += Number(rule.value) || 0;
    }
  }

  for (const sp of spells) {
    const spellActive = sp.isConcentration ? Boolean(sp.isConcentrating) : Boolean(sp.isBuffActive);
    if (!spellActive || !Array.isArray(sp.passiveBonuses)) continue;
    for (const rule of sp.passiveBonuses) {
      if (rule?.target === "ac") effectiveAC += Number(rule.value) || 0;
    }
  }

  // Include timed status AC modifiers from initiative/shop statuses
  const initStatuses = (item.metadata?.[INITIATIVE_META_KEY] as any)?.statuses;
  if (Array.isArray(initStatuses)) {
    for (const st of initStatuses) {
      const acMod = Number(st?.effects?.acMod);
      if (Number.isFinite(acMod) && acMod !== 0) {
        effectiveAC += acMod;
      }
    }
  }

  return effectiveAC;
}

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
  if (itemChangeTimeout) {
    clearTimeout(itemChangeTimeout);
    itemChangeTimeout = null;
  }
  cleanupFunctions.forEach(unsub => unsub());
  cleanupFunctions = [];
  callbacksStarted = false;
}

async function refreshAllHealthBars() {
  const items: Image[] = await OBR.scene.items.getItems(isValidCharacterImage);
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
      if (itemChangeTimeout) clearTimeout(itemChangeTimeout);

      itemChangeTimeout = setTimeout(async () => {
        const imagesFromCallback: Image[] = [];
        for (const item of itemsFromCallback) {
          if (isValidCharacterImage(item)) {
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
    }),
    OBR.broadcast.onMessage(SHOP_EVENT_CHANNEL, async (message) => {
      const data = message.data as any;
      if (!data || !data.success) return;

      const myConnectionId = await OBR.player.getConnectionId();
      if (!data.targetConnectionId || data.targetConnectionId !== myConnectionId) return;

      if (data.type === "PURCHASE_RESPONSE" || data.type === "LOOT_RESPONSE" || data.type === "SELL_RESPONSE") {
        const tokenId = data.targetTokenId;
        if (!tokenId) return;
        let grantedNotice = "";

        await OBR.scene.items.updateItems([tokenId], (items) => {
          if (items.length === 0) return;
          const item = items[0];
          const pluginId = getPluginId("metadata");
          const legacyMetadata = (item.metadata[pluginId] as any) || {};
          const invKey = getPluginId("inventory");
          const currKey = getPluginId("currency");

          const inventory = getMergedArray<any>(item, invKey, "inventory");
          const currency = (item.metadata[currKey] || legacyMetadata.currency || { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }) as any;

          const newInventory = [...inventory];
          const newCurrency = { ...currency };

          if (data.type === "PURCHASE_RESPONSE" || data.type === "LOOT_RESPONSE") {
            if (data.type === "PURCHASE_RESPONSE") {
              const totalCost = data.cost * data.quantity;
              const costInCP = Math.round(totalCost * 100);
              let totalTokenCP = Math.round(
                (newCurrency.cp || 0) +
                (newCurrency.sp || 0) * 10 +
                (newCurrency.ep || 0) * 50 +
                (newCurrency.gp || 0) * 100 +
                (newCurrency.pp || 0) * 1000
              );
              totalTokenCP = Math.max(0, totalTokenCP - costInCP);

              newCurrency.cp = totalTokenCP % 10;
              const rem1 = Math.floor(totalTokenCP / 10);
              newCurrency.sp = rem1 % 10;
              const rem2 = Math.floor(rem1 / 10);
              newCurrency.ep = 0;
              newCurrency.gp = rem2;
              newCurrency.pp = 0;
            }

            if (data.item) {
              const incomingCost = data.type === "PURCHASE_RESPONSE" ? data.cost : data.item.cost;
              const existingIdx = newInventory.findIndex(
                i => i.name === data.item.name && Number(i.cost || 0) === Number(incomingCost || 0)
              );
              if (existingIdx !== -1) {
                newInventory[existingIdx] = {
                  ...newInventory[existingIdx],
                  cost: incomingCost,
                  imageUrl: data.item.imageUrl || newInventory[existingIdx].imageUrl,
                  imageCrop: data.item.imageCrop || newInventory[existingIdx].imageCrop,
                  imageLayout: data.item.imageLayout || newInventory[existingIdx].imageLayout,
                  quantity: newInventory[existingIdx].quantity + data.quantity,
                  addedAt: Date.now()
                };
              } else {
                const newItem = {
                  ...data.item,
                  cost: incomingCost,
                  id: Date.now().toString(36) + Math.random().toString(36).substring(2),
                  quantity: data.quantity,
                  addedAt: Date.now()
                };
                newInventory.push(newItem);
              }
            }

            // Apply optional timed status / buff granted by shop purchase
            const gs = data.type === "PURCHASE_RESPONSE" ? data.grantedStatus : undefined;
            if (gs && typeof gs.name === "string" && gs.name.trim()) {
              const statusName = gs.name.trim();
              const prevInitMeta = ((item.metadata[INITIATIVE_META_KEY] as any) || {});
              const prevStatuses = Array.isArray(prevInitMeta.statuses) ? [...prevInitMeta.statuses] : [];
              const nextStatusEntry: Record<string, any> = {
                name: statusName,
                duration: Math.max(1, Math.round(Number(gs.duration) || 1)),
                unit: gs.unit === "minute" ? "minute" : "round",
                tone: gs.tone === "debuff" ? "debuff" : "buff",
                ...(gs.description ? { description: String(gs.description) } : {}),
                ...(gs.source ? { source: String(gs.source) } : {}),
                ...(gs.effects ? { effects: gs.effects } : {}),
              };
              const idx = prevStatuses.findIndex((s: any) => s && s.name === statusName);
              if (idx >= 0) prevStatuses[idx] = nextStatusEntry;
              else prevStatuses.push(nextStatusEntry);

              item.metadata[INITIATIVE_META_KEY] = {
                ...prevInitMeta,
                statuses: prevStatuses,
              };

              // Apply 5e non-stacking temporary HP immediately when configured
              const grantedTempHp = Number(gs.effects?.tempHp) || 0;
              if (grantedTempHp > 0) {
                const curTempHp = Number(legacyMetadata["temporary health"]) || 0;
                if (grantedTempHp >= curTempHp) {
                  legacyMetadata["temporary health"] = grantedTempHp;
                  legacyMetadata.tempHpSource = statusName;
                }
              }
              const unitLabel = nextStatusEntry.unit === "minute" ? "分" : "輪";
              grantedNotice = `已獲得限時狀態「${statusName}」(${nextStatusEntry.duration}${unitLabel})${grantedTempHp > 0 ? `，臨時生命 +${grantedTempHp}` : ""}`;
            }
          } else if (data.type === "SELL_RESPONSE") {
            const revenueInCP = Math.round(data.revenue * data.quantity * 100);
            let totalTokenCP = Math.round(
              (newCurrency.cp || 0) +
              (newCurrency.sp || 0) * 10 +
              (newCurrency.ep || 0) * 50 +
              (newCurrency.gp || 0) * 100 +
              (newCurrency.pp || 0) * 1000
            );
            totalTokenCP += revenueInCP;

            newCurrency.cp = totalTokenCP % 10;
            const rem1 = Math.floor(totalTokenCP / 10);
            newCurrency.sp = rem1 % 10;
            newCurrency.ep = 0;
            newCurrency.gp = Math.floor(rem1 / 10);
            newCurrency.pp = 0;

            const existingIdx = newInventory.findIndex(i => i.id === data.itemId);
            if (existingIdx !== -1) {
              newInventory[existingIdx].quantity -= data.quantity;
              if (newInventory[existingIdx].quantity <= 0) {
                newInventory.splice(existingIdx, 1);
              }
            }
          }

          const nextIds = new Set(newInventory.map(x => x.id));
          const prefix = `${invKey}_`;
          for (const key of Object.keys(item.metadata)) {
            if (key.startsWith(prefix)) {
              const idPart = key.slice(prefix.length).replace(/_p\d+$/, "");
              if (!nextIds.has(idPart)) delete item.metadata[key];
            }
          }
          const stubs: Array<{ id: string }> = [];
          for (const entry of newInventory) {
            writeChunkedMetadataValue(item.metadata as Record<string, any>, `${invKey}_${entry.id}`, entry);
            stubs.push({ id: entry.id });
          }
          item.metadata[invKey] = stubs;
          item.metadata[currKey] = newCurrency;

          if (legacyMetadata.inventory) delete legacyMetadata.inventory;
          if (legacyMetadata.currency) delete legacyMetadata.currency;
          item.metadata[pluginId] = legacyMetadata;
        });

        if (grantedNotice) {
          OBR.notification.show(grantedNotice, "SUCCESS").catch(() => {});
        }
      }
    })
  );
}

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

    const lastBaseAc = getTokenStats(last)[3];
    const currentBaseAc = getTokenStats(current)[3];
    const lastEffAc = computeEffectiveAcForItem(last, lastBaseAc);
    const currentEffAc = computeEffectiveAcForItem(current, currentBaseAc);

    if (
      last.scale.x !== current.scale.x ||
      last.scale.y !== current.scale.y ||
      last.rotation !== current.rotation ||
      (settings.nameTags && last.name !== current.name) ||
      last.position.x !== current.position.x ||
      last.position.y !== current.position.y ||
      last.grid.offset.x !== current.grid.offset.x ||
      last.grid.offset.y !== current.grid.offset.y ||
      last.grid.dpi !== current.grid.dpi ||
      last.visible !== current.visible ||
      last.metadata[namePluginId] !== current.metadata[namePluginId] ||
      lastEffAc !== currentEffAc ||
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

  const [health, maxHealth, tempHealth, baseArmorClass, statsVisible] = getTokenStats(item);
  const effectiveAc = computeEffectiveAcForItem(item, baseArmorClass);
  const isDowned = maxHealth > 0 && health <= 0;

  if (role === "PLAYER" && sheetPerm === "hidden") {
    return isDowned ? [createGrayscaleEffect(item)] : [];
  }

  const idealItems: Item[] = [];
  const { origin, bounds } = getOriginAndBounds(settings, item, dpi);

  const isReadonlyPlayer = role === "PLAYER" && sheetPerm === "readonly";
  const isNameOnlyPlayer = role === "PLAYER" && sheetPerm === "name_only";
  const showExactStats = role === "GM" || (sheetPerm === "edit" && statsVisible);

  // When HP reaches 0: hide HP bar and AC shield, and desaturate the token itself to grayscale
  if (isDowned) {
    idealItems.push(createGrayscaleEffect(item));
  }

  if (!isDowned && maxHealth > 0 && !isNameOnlyPlayer) {
    if (isReadonlyPlayer) {
      idealItems.push(...createHealthBar(item, bounds, health, maxHealth, true, origin, "full", 0, health, false));
    } else if (showExactStats) {
      idealItems.push(...createHealthBar(item, bounds, health, maxHealth, true, origin, "full", 0, health, true));
    } else if (settings.showBars) {
      idealItems.push(...createHealthBar(item, bounds, health, maxHealth, false, origin, "short", settings.segments, health, false));
    }
  }

  if (!isDowned && showExactStats && !isNameOnlyPlayer) {
    if (effectiveAc > 0) {
      const radius = bounds.width / 2;
      const distanceFromCenter = radius + 12;
      const armorPosition = {
        x: origin.x + distanceFromCenter * 0.707,
        y: origin.y - distanceFromCenter * 0.707
      };
      idealItems.push(
        ...createShieldBubble(
          item,
          effectiveAc,
          "#38bdf8",
          armorPosition,
          acBackgroundId(item.id),
          acTextId(item.id)
        )
      );
    }
  }

  if (!isDowned && (showExactStats || isReadonlyPlayer) && !isNameOnlyPlayer) {
    if (tempHealth > 0) {
      const radius = bounds.width / 2;
      const distanceFromCenter = radius + 12;
      const tempHealthPosition = {
        x: origin.x - distanceFromCenter * 0.707,
        y: origin.y - distanceFromCenter * 0.707
      };
      idealItems.push(
        ...createStatBubble(
          item,
          tempHealth,
          "#fbbf24",
          tempHealthPosition,
          thpBackgroundId(item.id),
          thpTextId(item.id)
        )
      );
    }
  }

  const plainText = getName(item);
  const isHidden = sheetPerm === "hidden";

  if ((settings.nameTags || isHidden) && plainText !== "") {
    const radius = bounds.height / 2;
    const nameTagPosition = { x: origin.x, y: origin.y };
    let hasBar = false;
    let isShort = false;

    if (!isDowned && maxHealth > 0 && !isHidden && !isNameOnlyPlayer) {
      if (isReadonlyPlayer || showExactStats) hasBar = true;
      else if (settings.showBars) { hasBar = true; isShort = true; }
    }

    const vOffset = settings.verticalOffset || 0;

    if (settings.barAtTop) {
      nameTagPosition.y = origin.y - radius - 4 + vOffset;
      if (hasBar) {
        nameTagPosition.y -= (isShort ? SHORT_BAR_HEIGHT : FULL_BAR_HEIGHT) + 12;
      }
    } else {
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
    hpBackgroundId(token.id), hpFillId(token.id), hpTextId(token.id), `${token.id}health-label`, acBackgroundId(token.id), acTextId(token.id), thpBackgroundId(token.id), thpTextId(token.id), getNameTagId(token.id), grayscaleEffectId(token.id)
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
      hpBackgroundId(token.id), hpFillId(token.id), hpTextId(token.id), `${token.id}health-label`, acBackgroundId(token.id), acTextId(token.id), thpBackgroundId(token.id), thpTextId(token.id), getNameTagId(token.id), grayscaleEffectId(token.id)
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
          if (item.type === "TEXT" && ideal.type === "TEXT") {
            const i = item as Text;
            const idl = ideal as Text;
            i.text = idl.text;
            i.position = idl.position;
            i.visible = idl.visible;
            i.zIndex = idl.zIndex;
          } else if (item.type === "CURVE" && ideal.type === "CURVE") {
            const i = item as Curve;
            const idl = ideal as Curve;
            i.points = idl.points;
            i.style = idl.style;
            i.position = idl.position;
            i.visible = idl.visible;
            i.zIndex = idl.zIndex;
          } else if (item.type === "LABEL" && ideal.type === "LABEL") {
            const i = item as Label;
            const idl = ideal as Label;
            i.text = idl.text;
            i.position = idl.position;
            i.style = idl.style;
            i.visible = idl.visible;
            i.zIndex = idl.zIndex;
          } else if (item.type === "SHAPE" && ideal.type === "SHAPE") {
            const i = item as Shape;
            const idl = ideal as Shape;
            i.width = idl.width;
            i.height = idl.height;
            i.style = idl.style;
            i.position = idl.position;
            i.visible = idl.visible;
            i.zIndex = idl.zIndex;
          } else if (item.type === "EFFECT" && ideal.type === "EFFECT") {
            const i = item as Effect;
            const idl = ideal as Effect;
            i.visible = idl.visible;
            i.attachedTo = idl.attachedTo;
            i.sksl = idl.sksl;
            i.blendMode = idl.blendMode;
            i.layer = idl.layer;
            i.zIndex = idl.zIndex;
          }
        }
      }
    });
  }
}