import { AbilityScores, SaveProficiencies, SkillProficiencies } from "./metadataHelpers/TokenType";

export const SKILL_DEFINITIONS: Record<string, { name: string; ability: keyof AbilityScores }> = {
  acrobatics: { name: "體操 (Acrobatics)", ability: "dex" },
  animalHandling: { name: "動物馴養 (Animal Handling)", ability: "wis" },
  arcana: { name: "奧秘 (Arcana)", ability: "int" },
  athletics: { name: "田徑 (Athletics)", ability: "str" },
  deception: { name: "欺瞞 (Deception)", ability: "cha" },
  history: { name: "歷史 (History)", ability: "int" },
  insight: { name: "洞悉 (Insight)", ability: "wis" },
  intimidation: { name: "威嚇 (Intimidation)", ability: "cha" },
  investigation: { name: "調查 (Investigation)", ability: "int text" },
  medicine: { name: "醫藥 (Medicine)", ability: "wis" },
  nature: { name: "自然 (Nature)", ability: "int" },
  perception: { name: "察覺 (Perception)", ability: "wis" },
  performance: { name: "表演 (Performance)", ability: "cha" },
  persuasion: { name: "說服 (Persuasion)", ability: "cha" },
  religion: { name: "宗教 (Religion)", ability: "int" },
  sleightOfHand: { name: "手法 (Sleight of Hand)", ability: "dex" },
  stealth: { name: "隱匿 (Stealth)", ability: "dex" },
  survival: { name: "求生 (Survival)", ability: "wis" },
};

export function getAbilityModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function getProficiencyBonus(level: number): number {
  return Math.ceil(level / 4) + 1;
}

export function getSaveBonus(
  ability: keyof AbilityScores, scores: AbilityScores, saves: SaveProficiencies, level: number
): number {
  const mod = getAbilityModifier(scores[ability]);
  const prof = saves[ability] ? getProficiencyBonus(level) : 0;
  return mod + prof;
}

/**
 * 計算技能加值
 * profLevel: 0 (未熟練), 1 (熟練 +PB), 2 (專精 +2xPB)
 */
export function getSkillBonus(
  skillKey: string, scores: AbilityScores, skills: SkillProficiencies, level: number
): number {
  const def = SKILL_DEFINITIONS[skillKey];
  if (!def) return 0;
  const mod = getAbilityModifier(scores[def.ability]);
  const profLevel = skills[skillKey] || 0;
  const pb = getProficiencyBonus(level);
  return mod + profLevel * pb;
}

export function getSpellSaveDC(
  spellcastingAbility: "int" | "wis" | "cha" | "none", scores: AbilityScores, level: number
): number {
  if (spellcastingAbility === "none") return 0;
  const mod = getAbilityModifier(scores[spellcastingAbility]);
  return 8 + getProficiencyBonus(level) + mod;
}

export function formatModifier(value: number): string {
  return value >= 0 ? `+${value}` : `${value}`;
}