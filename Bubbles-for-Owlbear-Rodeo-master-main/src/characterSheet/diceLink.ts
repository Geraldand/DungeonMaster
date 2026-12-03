// File: src/characterSheet/diceLink.ts
import OBR from "@owlbear-rodeo/sdk";

export const DICE_COMMAND_ID = "rodeo.owlbear.dice/external-command";

export type RollAdvantageMode = "ADVANTAGE" | "DISADVANTAGE" | null;

function generateDiceId() {
  return Math.random().toString(36).substring(2, 9);
}

export async function rollDice(
  diceString: string,
  modifier: number = 0,
  label: string = "Roll",
  tokenId?: string,
  advantage: RollAdvantageMode = null,
  characterName?: string
) {
  const match = diceString.toLowerCase().trim().match(/^(\d*)d(\d+)$/);
  if (!match) {
    console.warn("Unable to parse dice format:", diceString);
    return;
  }

  const count = match[1] ? parseInt(match[1], 10) : 1;
  const sides = match[2];

  if (!["4", "6", "8", "10", "12", "20", "100"].includes(sides)) {
    console.warn("Unsupported die sides:", sides);
    return;
  }

  const diceType = `D${sides}`;
  const diceList = [];

  for (let i = 0; i < count; i++) {
    diceList.push({
      id: generateDiceId(),
      type: diceType,
    });
  }

  const rollPayload = {
    dice: diceList,
    bonus: modifier,
    label,
    advantage,
  };

  const commandPayload = {
    id: generateDiceId(),
    roll: rollPayload,
    tokenId,
    characterName,
  };

  await OBR.player.setMetadata({
    [DICE_COMMAND_ID]: commandPayload,
  });
}