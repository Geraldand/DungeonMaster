import { getHpBarColor } from "../colorHelpers";
import {
  AttachmentBehavior,
  Item,
  Vector2,
  buildCurve,
  buildEffect,
  buildLabel,
  buildShape,
  buildText,
} from "@owlbear-rodeo/sdk";
import { createRoundedRectangle, createShieldPoints } from "./mathHelpers";

// Constants used in multiple functions
const FONT_SIZE = 22;
const FONT = "Roboto, sans-serif";
const LOCKED = true;
const DISABLE_HIT = true;
const BACKGROUND_OPACITY = 0.6;
const DISABLE_ATTACHMENT_BEHAVIORS: AttachmentBehavior[] = [
  "ROTATION",
  "VISIBLE",
  "COPY",
  "SCALE",
  // "POSITION",
];
export const TEXT_VERTICAL_OFFSET = -0.3;
const LINE_HEIGHT = 0.95;

// Constants used in createStatBubble()
export const DIAMETER = 30;
const CIRCLE_FONT_SIZE = DIAMETER - 8;
const REDUCED_CIRCLE_FONT_SIZE = DIAMETER - 15;
const CIRCLE_TEXT_HEIGHT = DIAMETER + 0;

/** Creates Stat Bubble component items (專屬臨時生命 - 圓形) */
export function createStatBubble(
  item: Item,
  value: number,
  color: string,
  position: { x: number; y: number },
  backgroundId: string,
  textId: string,
): Item[] {
  const backgroundShape = buildShape()
    .width(DIAMETER)
    .height(DIAMETER)
    .shapeType("CIRCLE")
    .fillColor("#0f172a")   // 深 Slate 質感暗色背景
    .fillOpacity(0.9)
    .strokeColor(color)     // 皇家金外框
    .strokeOpacity(1)
    .strokeWidth(2.5)
    .position({ x: position.x, y: position.y })
    .attachedTo(item.id)
    .layer("ATTACHMENT")
    .locked(LOCKED)
    .id(backgroundId)
    .visible(item.visible)
    .disableAttachmentBehavior(DISABLE_ATTACHMENT_BEHAVIORS)
    .disableHit(DISABLE_HIT)
    .build();

  const valueText = value.toString();

  const bubbleText = buildText()
    .position({
      // 圓形使用 DIAMETER 來計算置中
      x: position.x - DIAMETER / 2,
      y: position.y - DIAMETER / 2 + TEXT_VERTICAL_OFFSET + 0.5,
    })
    .plainText(valueText.length > 3 ? String.fromCharCode(0x2026) : valueText)
    .textAlign("CENTER")
    .textAlignVertical("MIDDLE")
    .fontSize(valueText.length === 3 ? REDUCED_CIRCLE_FONT_SIZE : CIRCLE_FONT_SIZE)
    .fontFamily(FONT)
    .textType("PLAIN")
    .height(CIRCLE_TEXT_HEIGHT)
    .width(DIAMETER)
    .fontWeight(700)
    .attachedTo(item.id)
    .layer("TEXT")
    .locked(LOCKED)
    .lineHeight(LINE_HEIGHT)
    .id(textId)
    .visible(item.visible)
    .disableAttachmentBehavior(DISABLE_ATTACHMENT_BEHAVIORS)
    .disableHit(DISABLE_HIT)
    .build();

  return [backgroundShape, bubbleText];
}

/** 專屬 AC 護盾泡泡 (盾牌形狀) */
export function createShieldBubble(
  item: Item,
  value: number,
  color: string,
  position: { x: number; y: number },
  backgroundId: string,
  textId: string,
): Item[] {
  // 盾牌專屬的變數
  const shieldWidth = DIAMETER;
  const shieldHeight = DIAMETER + 4;

  const backgroundShape = buildCurve()
    .fillColor("#0f172a")   // 深 Slate 質感暗色背景
    .fillOpacity(0.9)
    .strokeColor(color)     // 霓虹藍邊框
    .strokeOpacity(1)
    .strokeWidth(2.5)
    .position({ x: position.x - shieldWidth / 2, y: position.y - shieldHeight / 2 })
    .zIndex(10000)
    .attachedTo(item.id)
    .layer("ATTACHMENT")
    .locked(LOCKED)
    .id(backgroundId)
    .visible(item.visible)
    .disableAttachmentBehavior(DISABLE_ATTACHMENT_BEHAVIORS)
    .disableHit(DISABLE_HIT)
    .tension(0)
    .closed(true)
    .points(createShieldPoints(shieldWidth, shieldHeight))
    .build();

  const valueText = value.toString();

  const bubbleText = buildText()
    .position({
      // 盾牌使用 shieldWidth 和 shieldHeight 來計算置中
      x: position.x - shieldWidth / 2,
      y: position.y - shieldHeight / 2 + TEXT_VERTICAL_OFFSET - 1.5, // 向上微調置中
    })
    .plainText(valueText.length > 3 ? String.fromCharCode(0x2026) : valueText)
    .textAlign("CENTER")
    .textAlignVertical("MIDDLE")
    .fontSize(valueText.length === 3 ? REDUCED_CIRCLE_FONT_SIZE : CIRCLE_FONT_SIZE)
    .fontFamily(FONT)
    .textType("PLAIN")
    .height(shieldHeight)
    .width(shieldWidth)
    .fontWeight(700)
    .attachedTo(item.id)
    .layer("TEXT")
    .locked(LOCKED)
    .lineHeight(LINE_HEIGHT)
    .id(textId)
    .visible(item.visible)
    .disableAttachmentBehavior(DISABLE_ATTACHMENT_BEHAVIORS)
    .disableHit(DISABLE_HIT)
    .build();

  return [backgroundShape, bubbleText];
}
// Constants used in createHealthBar()
const BAR_PADDING = 2;
export const FULL_BAR_HEIGHT = 20;
export const SHORT_BAR_HEIGHT = 12;
const BAR_CORNER_RADIUS = FULL_BAR_HEIGHT / 2;

export function createHealthBar(
  item: Item,
  bounds: { width: number; height: number },
  health: number,
  maxHealth: number,
  statsVisible: boolean,
  origin: { x: number; y: number },
  variant: "full" | "short" = "full",
  _segments = 0,
  textHealth?: number,
  showText: boolean = true
): Item[] {
  const barHeight = variant === "short" ? SHORT_BAR_HEIGHT : FULL_BAR_HEIGHT;
  const radius = bounds.height / 2;
  const position = {
    x: origin.x - bounds.width / 2 + BAR_PADDING,
    y: origin.y - radius - barHeight - 12,
  };
  const barWidth = bounds.width - BAR_PADDING * 2;
  const barTextHeight = barHeight + 0;
  const setVisibilityProperty = item.visible;

  let healthBackgroundColor = "#18181b";
  if (!statsVisible) {
    healthBackgroundColor = "black";
  }

  const backgroundShape = buildCurve()
    .fillColor(healthBackgroundColor)
    .fillOpacity(0.85)
    .strokeColor("black")
    .strokeWidth(2)
    .strokeOpacity(0.8)
    .position({ x: position.x, y: position.y })
    .zIndex(10000)
    .attachedTo(item.id)
    .layer("ATTACHMENT")
    .locked(LOCKED)
    .id(hpBackgroundId(item.id))
    .visible(setVisibilityProperty)
    .disableAttachmentBehavior(DISABLE_ATTACHMENT_BEHAVIORS)
    .disableHit(DISABLE_HIT)
    .tension(0)
    .closed(true)
    .points(createRoundedRectangle(barWidth, barHeight, BAR_CORNER_RADIUS))
    .build();

  const innerPadding = 1.5;
  const maxFillWidth = Math.max(barWidth - innerPadding * 2, 0);
  const fillHeight = Math.max(barHeight - innerPadding * 2, 0);
  const fillRadius = Math.max(BAR_CORNER_RADIUS - innerPadding, 1);

  const hasPositiveHp = health > 0 && maxHealth > 0;
  const healthRatio = hasPositiveHp
    ? Math.max(Math.min(health / maxHealth, 1), 0)
    : 0;

  let targetFillWidth = maxFillWidth * healthRatio;
  const minFillWidth = fillRadius * 2;
  if (targetFillWidth < minFillWidth) {
    targetFillWidth = minFillWidth;
  }

  const hpColor = getHpBarColor(Math.max(health, 0), maxHealth);

  // Keep the fill item attached and toggle visibility so healing from 0 HP never loses layer order
  const fillShape = buildCurve()
    .fillColor(hpColor)
    .fillOpacity(hasPositiveHp ? 0.65 : 0)
    .zIndex(20000)
    .position({
      x: position.x + innerPadding,
      y: position.y + innerPadding,
    })
    .strokeWidth(0)
    .strokeOpacity(0)
    .attachedTo(item.id)
    .layer("ATTACHMENT")
    .locked(LOCKED)
    .id(hpFillId(item.id))
    .visible(setVisibilityProperty && hasPositiveHp)
    .disableAttachmentBehavior(DISABLE_ATTACHMENT_BEHAVIORS)
    .disableHit(DISABLE_HIT)
    .tension(0)
    .closed(true)
    .points(createRoundedRectangle(targetFillWidth, fillHeight, fillRadius))
    .build();

  const resultItems: Item[] = [backgroundShape, fillShape];

  if (variant === "short") {
    return resultItems;
  }

  // Render text only when showText is true
  if (showText) {
    const displayHp = textHealth !== undefined ? textHealth : health;
    const healthText = buildText()
      .position({ x: position.x, y: position.y + TEXT_VERTICAL_OFFSET })
      .plainText(`${Math.round(displayHp)}/${maxHealth}`)
      .textAlign("CENTER")
      .textAlignVertical("MIDDLE")
      .fontSize(FONT_SIZE)
      .fontFamily(FONT)
      .textType("PLAIN")
      .height(barTextHeight)
      .width(barWidth)
      .fontWeight(600)
      .attachedTo(item.id)
      .fillOpacity(1)
      .layer("TEXT")
      .lineHeight(LINE_HEIGHT)
      .locked(LOCKED)
      .id(hpTextId(item.id))
      .visible(setVisibilityProperty)
      .disableAttachmentBehavior(DISABLE_ATTACHMENT_BEHAVIORS)
      .disableHit(DISABLE_HIT)
      .build();

    resultItems.push(healthText);
  }

  return resultItems;
}

// Constants used in createNameTag()
export const APPROXIMATE_LETTER_WIDTH = 12;
export const NAME_TAG_HEIGHT = 26;

/** Create name tag component items */
export function createNameTag(
  item: Item,
  sceneDpi: number,
  plainText: string,
  position: Vector2,
  pointerDirection: "UP" | "DOWN",
): Item[] {
  const nameTagText = buildLabel()
    .maxViewScale(1)
    .minViewScale(1)
    .position(position)
    .plainText(plainText)
    .fontSize(FONT_SIZE)
    .fontFamily(FONT)
    .fontWeight(400)
    .pointerHeight(0)
    .pointerDirection(pointerDirection)
    .attachedTo(item.id)
    .fillOpacity(0.87)
    .layer("TEXT")
    .cornerRadius(sceneDpi / 12)
    .padding(sceneDpi / 50)
    .backgroundOpacity(BACKGROUND_OPACITY)
    .locked(LOCKED)
    .id(getNameTagId(item.id))
    .visible(item.visible)
    .disableAttachmentBehavior(DISABLE_ATTACHMENT_BEHAVIORS)
    .disableHit(DISABLE_HIT)
    .build();

  return [nameTagText];
}

// Item Ids
export const getNameTagId = (itemId: string) => `${itemId}-name-tag`;

export const hpTextId = (itemId: string) => `${itemId}-health-text`;
export const hpFillId = (itemId: string) => `${itemId}-health-fill`;
export const hpBackgroundId = (itemId: string) => `${itemId}-health-background`;

export const acTextId = (itemId: string) => `${itemId}-ac-text`;
export const acBackgroundId = (itemId: string) => `${itemId}-ac-background`;

export const thpTextId = (itemId: string) => `${itemId}-temp-hp-text`;
export const thpBackgroundId = (itemId: string) =>
  `${itemId}-temp-hp-background`;
export const grayscaleEffectId = (itemId: string) =>
  `${itemId}-zero-hp-grayscale`;

const GRAYSCALE_SKSL = `
uniform float2 size;
half4 main(float2 coord) {
  float2 safeSize = max(size, float2(1.0, 1.0));
  float2 p = coord / safeSize - float2(0.5, 0.5);
  float d = length(p);
  float mask = 1.0 - smoothstep(0.47, 0.50, d);
  return half4(0.5 * mask, 0.5 * mask, 0.5 * mask, mask);
}
`;

/** Attachment saturation-blend shader turning a 0-HP token grayscale without obscuring name tags or map corners */
export function createGrayscaleEffect(item: Item): Item {
  return buildEffect()
    .id(grayscaleEffectId(item.id))
    .effectType("ATTACHMENT")
    .blendMode("SATURATION")
    .sksl(GRAYSCALE_SKSL)
    .layer("ATTACHMENT")
    .zIndex(500)
    .attachedTo(item.id)
    .locked(LOCKED)
    .disableHit(DISABLE_HIT)
    .visible(item.visible)
    .build();
}

// Item Id utilities
export function addAllExtensionAttachmentsToArray(
  array: any[],
  itemId: string,
) {
  addHealthAttachmentsToArray(array, itemId);
  addArmorAttachmentsToArray(array, itemId);
  addTempHealthAttachmentsToArray(array, itemId);
  addNameTagAttachmentsToArray(array, itemId);
  array.push(grayscaleEffectId(itemId));
}

export function addHealthAttachmentsToArray(array: any[], itemId: string) {
  array.push(hpTextId(itemId), hpFillId(itemId), hpBackgroundId(itemId));
}

export function addArmorAttachmentsToArray(array: any[], itemId: string) {
  array.push(acTextId(itemId), acBackgroundId(itemId));
}

export function addTempHealthAttachmentsToArray(array: any[], itemId: string) {
  array.push(thpTextId(itemId), thpBackgroundId(itemId));
}

export function addNameTagAttachmentsToArray(array: any[], itemId: string) {
  array.push(getNameTagId(itemId));
}
export function createTempHpIndicator(
  item: Item,
  tempHealth: number,
  position: { x: number; y: number },
  backgroundId: string,
  textId: string
): Item[] {
  const dotCount = Math.min(5, Math.max(1, Math.ceil(tempHealth / 5)));
  const dots = "●".repeat(dotCount);

  const bgWidth = 14 + (dotCount * 6);
  const bgHeight = 16;

  const backgroundShape = buildCurve()
    .fillColor("#0f172a")
    .fillOpacity(0.9)
    .strokeColor("#fbbf24")
    .strokeOpacity(1)
    .strokeWidth(2)
    .position({ x: position.x - bgWidth / 2, y: position.y - bgHeight / 2 })
    .zIndex(10000)
    .attachedTo(item.id)
    .layer("ATTACHMENT")
    .locked(LOCKED)
    .id(backgroundId)
    .visible(item.visible)
    .disableAttachmentBehavior(DISABLE_ATTACHMENT_BEHAVIORS)
    .disableHit(DISABLE_HIT)
    .tension(0)
    .closed(true)
    .points(createRoundedRectangle(bgWidth, bgHeight, bgHeight / 2))
    .build();

  const textShape = buildText()
    .position({ x: position.x - bgWidth / 2, y: position.y - bgHeight / 2 + TEXT_VERTICAL_OFFSET - 1.5 })
    .plainText(dots)
    .textAlign("CENTER")
    .textAlignVertical("MIDDLE")
    .fontSize(10)
    .fontFamily(FONT)
    .textType("PLAIN")
    .height(bgHeight)
    .width(bgWidth)
    .fontWeight(900)
    .strokeColor("none") 
    .fillColor("#fbbf24")
    .fillOpacity(1)
    .attachedTo(item.id)
    .layer("TEXT")
    .locked(LOCKED)
    .id(textId)
    .visible(item.visible)
    .disableAttachmentBehavior(DISABLE_ATTACHMENT_BEHAVIORS)
    .disableHit(DISABLE_HIT)
    .build();

  return [backgroundShape, textShape];
}