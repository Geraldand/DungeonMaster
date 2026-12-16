// File: src/characterSheet/diceLink.ts
import OBR from "@owlbear-rodeo/sdk";
import type { StatusMechanicalEffects } from "@/metadataHelpers/TokenType";

export const DICE_COMMAND_ID = "rodeo.owlbear.dice/external-command";
export const DICE_EXTERNAL_ROLL_CHANNEL = "rodeo.owlbear.dice/external-roll";

export type RollAdvantageMode = "ADVANTAGE" | "DISADVANTAGE" | null;

export interface RollModifierEntry {
  id: string;
  source: string;
  label?: string;
  flatBonus?: number;
  bonusDice?: string;
  advantage?: "ADVANTAGE" | "DISADVANTAGE" | null;
  enabled?: boolean;
}

export interface ActiveContextStatus {
  name: string;
  duration: number;
  unit?: string;
  tone?: string;
  conditionId?: string;
  effects?: StatusMechanicalEffects;
}

export interface RollDiceOptions {
  baseBonus?: number;
  modifiers?: RollModifierEntry[];
  includesStatusFlat?: boolean;
  targetKeys?: string[];
  rollType?:
    | "ATTACK"
    | "SAVE"
    | "SKILL"
    | "CHECK"
    | "INITIATIVE"
    | "DAMAGE"
    | "CONCENTRATION"
    | "DEATH_SAVE";
}

let activeRollContext: {
  tokenId?: string;
  characterName?: string;
  linkedStatuses: ActiveContextStatus[];
} = {
  linkedStatuses: [],
};

// Track the currently open character sheet so every roll inherits its identity & active timed statuses
export function setActiveRollContext(
  tokenId?: string,
  characterName?: string,
  linkedStatuses?: ActiveContextStatus[]
) {
  activeRollContext = {
    tokenId: tokenId || undefined,
    characterName: characterName?.trim() || undefined,
    linkedStatuses: Array.isArray(linkedStatuses) ? linkedStatuses : [],
  };
}

function generateDiceId() {
  return Math.random().toString(36).substring(2, 9);
}

const VALID_DIE_SIDES = new Set(["4", "6", "8", "10", "12", "20", "100"]);

function parseDiceExpression(expr: string): {
  diceList: Array<{ id: string; type: string; sign?: 1 | -1 }>;
  flatOffset: number;
} {
  const cleaned = expr.toLowerCase().replace(/\s+/g, "");
  const diceList: Array<{ id: string; type: string; sign?: 1 | -1 }> = [];
  let flatOffset = 0;

  if (!cleaned) return { diceList, flatOffset };

  const tokenRegex = /([+-]?)(\d*d\d+|\d+)/g;
  let match: RegExpExecArray | null;
  let consumedLen = 0;

  while ((match = tokenRegex.exec(cleaned)) !== null) {
    consumedLen += match[0].length;
    const sign: 1 | -1 = match[1] === "-" ? -1 : 1;
    const body = match[2];

    if (body.includes("d")) {
      const [rawCount, sides] = body.split("d");
      if (!VALID_DIE_SIDES.has(sides)) continue;
      const count = Math.min(30, Math.max(1, rawCount ? parseInt(rawCount, 10) : 1));
      const diceType = `D${sides}`;
      for (let i = 0; i < count; i++) {
        diceList.push({
          id: generateDiceId(),
          type: diceType,
          ...(sign === -1 ? { sign: -1 as const } : {}),
        });
      }
    } else {
      const num = parseInt(body, 10);
      if (!Number.isNaN(num)) {
        flatOffset += sign * num;
      }
    }
  }

  // Fallback for strings containing extra text like "1d8 揮砍"
  if (diceList.length === 0 && consumedLen === 0) {
    const fallbackMatch = cleaned.match(/(\d*)d(\d+)/);
    if (fallbackMatch && VALID_DIE_SIDES.has(fallbackMatch[2])) {
      const count = Math.min(30, Math.max(1, fallbackMatch[1] ? parseInt(fallbackMatch[1], 10) : 1));
      const diceType = `D${fallbackMatch[2]}`;
      for (let i = 0; i < count; i++) {
        diceList.push({ id: generateDiceId(), type: diceType });
      }
    }
  }

  return { diceList, flatOffset };
}

const SAVE_NAME_TO_KEY: Array<[string, string]> = [
  ["力量", "save_str"],
  ["敏捷", "save_dex"],
  ["體質", "save_con"],
  ["智力", "save_int"],
  ["感知", "save_wis"],
  ["魅力", "save_cha"],
];

const CHECK_NAME_TO_KEY: Array<[string, string]> = [
  ["力量", "check_str"],
  ["敏捷", "check_dex"],
  ["體質", "check_con"],
  ["智力", "check_int"],
  ["感知", "check_wis"],
  ["魅力", "check_cha"],
];

const SKILL_NAME_TO_KEY: Array<[string, string]> = [
  ["體操", "skill_acrobatics"],
  ["馴獸", "skill_animalHandling"],
  ["動物馴養", "skill_animalHandling"],
  ["奧秘", "skill_arcana"],
  ["運動", "skill_athletics"],
  ["田徑", "skill_athletics"],
  ["欺瞞", "skill_deception"],
  ["歷史", "skill_history"],
  ["洞悉", "skill_insight"],
  ["威嚇", "skill_intimidation"],
  ["調查", "skill_investigation"],
  ["醫療", "skill_medicine"],
  ["醫藥", "skill_medicine"],
  ["自然", "skill_nature"],
  ["察覺", "skill_perception"],
  ["表演", "skill_performance"],
  ["說服", "skill_persuasion"],
  ["宗教", "skill_religion"],
  ["巧手", "skill_sleightOfHand"],
  ["手法", "skill_sleightOfHand"],
  ["隱匿", "skill_stealth"],
  ["生存", "skill_survival"],
  ["求生", "skill_survival"],
];

function formatDurationTag(st: ActiveContextStatus): string {
  if (st.duration < 0 || st.unit === "permanent") return "";
  if (st.unit === "hour" || st.unit === "hours") return `${st.duration}時`;
  if (st.unit === "minute" || st.unit === "minutes") return `${st.duration}分`;
  return `${st.duration}回`;
}

function inferRollMeta(
  label: string,
  diceString: string,
  explicitRollType?: RollDiceOptions["rollType"]
): {
  rollType?: RollDiceOptions["rollType"];
  targetKeys: string[];
  sheetAlreadyIncludesFlat: boolean;
} {
  const isD20 = diceString.toLowerCase().replace(/\s+/g, "") === "1d20";
  const text = label || "";

  if (explicitRollType === "INITIATIVE" || text.includes("先攻")) {
    return { rollType: "INITIATIVE", targetKeys: ["all_d20", "initiative"], sheetAlreadyIncludesFlat: true };
  }
  if (explicitRollType === "DEATH_SAVE" || text.includes("死亡豁免")) {
    return { rollType: "DEATH_SAVE", targetKeys: ["all_d20", "all_saves", "death_save"], sheetAlreadyIncludesFlat: false };
  }
  if (explicitRollType === "CONCENTRATION" || text.includes("專注")) {
    return { rollType: "CONCENTRATION", targetKeys: ["all_d20", "all_saves", "save_con"], sheetAlreadyIncludesFlat: true };
  }
  if (explicitRollType === "SAVE" || text.includes("豁免")) {
    const keys = ["all_d20", "all_saves"];
    for (const [cn, k] of SAVE_NAME_TO_KEY) {
      if (text.includes(cn)) keys.push(k);
    }
    return { rollType: "SAVE", targetKeys: keys, sheetAlreadyIncludesFlat: true };
  }
  if (explicitRollType === "ATTACK" || text.includes("命中") || text.includes("攻擊")) {
    const isSpell = text.includes("法術");
    const keys = ["all_d20", "all_attacks", isSpell ? "spell_attack" : "melee_attack"];
    if (!isSpell) keys.push("ranged_attack");
    return { rollType: "ATTACK", targetKeys: keys, sheetAlreadyIncludesFlat: !isSpell };
  }
  if (explicitRollType === "SKILL" || (isD20 && text.includes("檢定"))) {
    const keys = ["all_d20"];
    let matchedSkill = false;
    for (const [cn, k] of SKILL_NAME_TO_KEY) {
      if (text.includes(cn)) {
        keys.push("all_skills", k);
        matchedSkill = true;
      }
    }
    if (!matchedSkill) {
      for (const [cn, k] of CHECK_NAME_TO_KEY) {
        if (text.includes(cn)) {
          keys.push(k);
        }
      }
      keys.push("all_skills");
    }
    return {
      rollType: matchedSkill ? "SKILL" : "CHECK",
      targetKeys: Array.from(new Set(keys)),
      sheetAlreadyIncludesFlat: matchedSkill,
    };
  }
  if (explicitRollType === "DAMAGE" || (!isD20 && (text.includes("傷害") || text.includes("重擊")))) {
    return {
      rollType: "DAMAGE",
      targetKeys: ["damage", "melee_damage", "ranged_damage"],
      sheetAlreadyIncludesFlat: true,
    };
  }
  if (isD20) {
    return { rollType: explicitRollType || "CHECK", targetKeys: ["all_d20"], sheetAlreadyIncludesFlat: false };
  }
  return { rollType: explicitRollType, targetKeys: [], sheetAlreadyIncludesFlat: true };
}

export function collectModifiersForStatusList(
  statuses: ActiveContextStatus[],
  targetKeys: string[]
): { modifiers: RollModifierEntry[]; flatSum: number } {
  if (!statuses.length || !targetKeys.length) {
    return { modifiers: [], flatSum: 0 };
  }
  const keySet = new Set(targetKeys);
  const modifiers: RollModifierEntry[] = [];
  let flatSum = 0;

  for (const st of statuses) {
    const durTag = formatDurationTag(st);
    const rollEffects = st.effects?.rollEffects;
    let matchedExplicit = false;

    if (Array.isArray(rollEffects) && rollEffects.length > 0) {
      rollEffects.forEach((ef, idx) => {
        if (!ef || !ef.target) return;
        const t = ef.target;
        const matches =
          keySet.has(t) ||
          (t === "all_d20" && keySet.has("all_d20")) ||
          (t === "all_attacks" &&
            (keySet.has("all_attacks") ||
              keySet.has("melee_attack") ||
              keySet.has("ranged_attack") ||
              keySet.has("spell_attack"))) ||
          (t === "all_saves" && keySet.has("all_saves")) ||
          (t === "all_skills" && keySet.has("all_skills"));
        if (!matches) return;
        matchedExplicit = true;

        const flat = Number(ef.flatBonus) || 0;
        const dice = (ef.bonusDice || "").trim();
        const adv =
          ef.rollMode === "advantage"
            ? "ADVANTAGE"
            : ef.rollMode === "disadvantage"
            ? "DISADVANTAGE"
            : null;
        if (!flat && !dice && !adv) return;

        flatSum += flat;
        modifiers.push({
          id: `st_${st.name}_${idx}`,
          source: st.name,
          label: durTag || undefined,
          ...(flat ? { flatBonus: flat } : {}),
          ...(dice ? { bonusDice: dice } : {}),
          ...(adv ? { advantage: adv } : {}),
          enabled: true,
        });
      });
    }

    // Built-in 5e mechanical dice defaults when no explicit rollEffects are set on the status
    if (!matchedExplicit) {
      const isAttackOrSave = keySet.has("all_attacks") || keySet.has("all_saves");
      const isSkillOrCheck = keySet.has("all_skills") || (keySet.has("all_d20") && !isAttackOrSave);
      if (st.name === "祝福" && isAttackOrSave) {
        modifiers.push({
          id: `st_bless_${st.name}`,
          source: st.name,
          label: durTag || undefined,
          bonusDice: "1d4",
          enabled: true,
        });
      } else if (st.name === "詛咒" && isAttackOrSave) {
        modifiers.push({
          id: `st_bane_${st.name}`,
          source: st.name,
          label: durTag || undefined,
          bonusDice: "-1d4",
          enabled: true,
        });
      } else if (st.name === "神導術" && isSkillOrCheck) {
        modifiers.push({
          id: `st_guidance_${st.name}`,
          source: st.name,
          label: durTag || undefined,
          bonusDice: "1d4",
          enabled: true,
        });
      }
    }
  }

  return { modifiers, flatSum };
}

export async function rollDice(
  diceString: string,
  modifier: number = 0,
  label: string = "Roll",
  tokenId?: string,
  advantage: RollAdvantageMode = null,
  characterName?: string,
  options?: RollDiceOptions
) {
  const { diceList, flatOffset } = parseDiceExpression(diceString);

  if (diceList.length === 0) {
    console.warn("Unable to parse dice format:", diceString);
    return;
  }

  const resolvedTokenId = tokenId || activeRollContext.tokenId;
  const resolvedCharName =
    characterName?.trim() || activeRollContext.characterName;

  const inferred = inferRollMeta(label, diceString, options?.rollType);
  const resolvedRollType = options?.rollType || inferred.rollType;

  let modifiers: RollModifierEntry[] = [];
  let baseBonus = modifier + flatOffset;
  let totalBonus = modifier + flatOffset;
  let resolvedBaseAdv: RollAdvantageMode = advantage;

  if (Array.isArray(options?.modifiers)) {
    modifiers = options!.modifiers.filter(
      (m) => m && (Boolean(m.flatBonus) || Boolean(m.bonusDice?.trim()) || Boolean(m.advantage))
    );
    const activeFlat = modifiers.reduce(
      (sum, m) => (m.enabled === false ? sum : sum + (Number(m.flatBonus) || 0)),
      0
    );
    baseBonus =
      (options?.baseBonus !== undefined
        ? options.baseBonus
        : options?.includesStatusFlat
        ? modifier - activeFlat
        : modifier) + flatOffset;
    totalBonus = baseBonus + activeFlat;
  } else if (activeRollContext.linkedStatuses.length > 0) {
    const targetKeys = options?.targetKeys?.length ? options.targetKeys : inferred.targetKeys;
    const collected = collectModifiersForStatusList(activeRollContext.linkedStatuses, targetKeys);
    modifiers = collected.modifiers;
    const includesFlat =
      options?.includesStatusFlat !== undefined
        ? options.includesStatusFlat
        : inferred.sheetAlreadyIncludesFlat;
    if (collected.flatSum !== 0) {
      if (includesFlat) {
        baseBonus = modifier - collected.flatSum + flatOffset;
        totalBonus = modifier + flatOffset;
      } else {
        baseBonus = modifier + flatOffset;
        totalBonus = modifier + collected.flatSum + flatOffset;
      }
    }
    // Avoid pinning status-sourced advantage in baseAdv if the modifier itself already provides it
    if (
      resolvedBaseAdv &&
      modifiers.some((m) => m.enabled !== false && m.advantage === resolvedBaseAdv)
    ) {
      resolvedBaseAdv = null;
    }
  }

  const rollPayload = {
    dice: diceList,
    bonus: totalBonus,
    baseBonus,
    label,
    advantage: resolvedBaseAdv,
    ...(modifiers.length > 0 ? { modifiers } : {}),
  };

  const commandPayload = {
    id: generateDiceId(),
    roll: rollPayload,
    tokenId: resolvedTokenId,
    characterName: resolvedCharName,
    ...(resolvedRollType ? { rollType: resolvedRollType } : {}),
  };

  // Send via zero-metadata local broadcast (handled always-on by Dice extension background.ts)
  await OBR.broadcast.sendMessage(DICE_EXTERNAL_ROLL_CHANNEL, commandPayload, {
    destination: "LOCAL",
  });
}
