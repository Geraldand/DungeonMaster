import OBR from "@owlbear-rodeo/sdk";

export const DICE_COMMAND_ID = "rodeo.owlbear.dice/external-command"; 

function generateDiceId() {
  return Math.random().toString(36).substring(2, 9);
}

export async function rollDice(diceString: string, modifier: number = 0, label: string = "Roll", tokenId?: string) {
  const match = diceString.toLowerCase().trim().match(/^(\d*)d(\d+)$/);
  if (!match) {
    console.warn("無法解析骰子格式:", diceString);
    return;
  }

  const count = match[1] ? parseInt(match[1], 10) : 1;
  const sides = match[2];
  
  if (!["4", "6", "8", "10", "12", "20", "100"].includes(sides)) {
    console.warn("不支援的骰子面數:", sides);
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
    label: label,
  };

  const commandPayload = {
    id: generateDiceId(),
    roll: rollPayload,
    tokenId: tokenId // 加上這行
  };
  await OBR.player.setMetadata({
    [DICE_COMMAND_ID]: commandPayload
  });
}