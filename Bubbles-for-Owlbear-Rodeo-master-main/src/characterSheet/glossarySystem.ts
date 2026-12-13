// File: src/characterSheet/glossarySystem.ts
import { useEffect, useMemo, useState } from "react";
import OBR from "@owlbear-rodeo/sdk";
import { PLUGIN_METADATA_ID } from "@/getPluginId";

export type GlossaryCategory =
  | "condition"
  | "combat"
  | "sense"
  | "action"
  | "spell_item"
  | "custom";

export interface GlossaryEntry {
  id: string;
  term: string;
  aliases?: string[];
  category: GlossaryCategory;
  summary?: string;
  content: string;
  isBuiltin?: boolean;
  isOverride?: boolean;
}

export interface GlossaryStorageStats {
  customCount: number;
  chunkCount: number;
  totalBytes: number;
  maxChunkBytes: number;
}

export const GLOSSARY_CATEGORY_LABELS: Record<GlossaryCategory, string> = {
  condition: "狀態",
  combat: "戰鬥規則",
  sense: "感官光照",
  action: "動作專精",
  spell_item: "法術物品",
  custom: "自訂詞條"
};

const GLOSSARY_META_KEY = `${PLUGIN_METADATA_ID}_glossary_meta`;
const GLOSSARY_CHUNK_PREFIX = `${PLUGIN_METADATA_ID}_glossary_c`;
const MAX_SAFE_CHUNK_BYTES = 10500;
const LOCAL_MIRROR_PREFIX = `${PLUGIN_METADATA_ID}_glossary_mirror_`;

function getUtf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

export const BUILTIN_GLOSSARY_ENTRIES: GlossaryEntry[] = [
  // Conditions
  {
    id: "builtin_blinded",
    term: "目盲",
    aliases: ["致盲"],
    category: "condition",
    summary: "無法視物，攻擊檢定劣勢，受擊具有優勢",
    content: "無法看見周遭事物，所有依賴視覺的屬性檢定自動失敗。\n對你的攻擊檢定具有[[優勢]]，你發動的攻擊檢定具有[[劣勢]]。",
    isBuiltin: true
  },
  {
    id: "builtin_charmed",
    term: "魅惑",
    category: "condition",
    summary: "無法攻擊魅惑源，對方社交檢定具有優勢",
    content: "你無法攻擊魅惑你的生物，也不能將其設為有害能力或魔法效果的目標。\n魅惑源對你進行的所有魅力屬性檢定具有[[優勢]]。",
    isBuiltin: true
  },
  {
    id: "builtin_deafened",
    term: "耳聾",
    aliases: ["失聰"],
    category: "condition",
    summary: "無法聽見聲音，聽覺檢定自動失敗",
    content: "無法聽見任何聲音，所有依賴聽覺的屬性檢定自動失敗。",
    isBuiltin: true
  },
  {
    id: "builtin_exhaustion",
    term: "力竭",
    category: "condition",
    summary: "每級使 d20 檢定減 2、速度減 5 呎，達 6 級死亡",
    content: "力竭分為 1 至 6 級，可疊加。每級力竭使你所有 d20 檢定承受 -2 懲罰，並使移動速度減少 5 呎。\n力竭達到 6 級時立即死亡。完成[[長休]]可降低 1 級力竭。",
    isBuiltin: true
  },
  {
    id: "builtin_frightened",
    term: "恐慌",
    aliases: ["恐懼"],
    category: "condition",
    summary: "見恐懼源時檢定與攻擊劣勢，無法主動靠近",
    content: "只要恐懼源仍在你的視線範圍內，你的屬性檢定與攻擊檢定皆具有[[劣勢]]。\n你無法自願移動至更靠近恐懼源的位置。",
    isBuiltin: true
  },
  {
    id: "builtin_grappled",
    term: "擒抱",
    aliases: ["受擒"],
    category: "condition",
    summary: "速度歸零，攻擊擒抱者以外的目標具有劣勢",
    content: "你的移動速度降為 0 且無法受益於任何速度加值。\n你對擒抱者以外的任何目標發動攻擊檢定時具有[[劣勢]]。\n當擒抱者處於[[失能]]或你被移出其觸及範圍時，狀態自動解除。",
    isBuiltin: true
  },
  {
    id: "builtin_incapacitated",
    term: "失能",
    category: "condition",
    summary: "無法執行動作、附贈動作或反應，並中斷專注",
    content: "你無法執行任何動作、[[附贈動作]]或[[反應]]，且無法維持[[專注]]與說話。\n處於此狀態時若擲先攻，檢定具有[[劣勢]]。",
    isBuiltin: true
  },
  {
    id: "builtin_invisible",
    term: "隱形",
    aliases: ["隱身"],
    category: "condition",
    summary: "不受需要視覺的效果指定，攻擊優勢、受擊劣勢",
    content: "不受任何必須看見目標的效果影響，但穿戴與攜帶物以外的聲響與足跡仍可能暴露位置。\n你的攻擊檢定具有[[優勢]]，對你的攻擊檢定具有[[劣勢]]；能看見你的生物忽略此攻防修正。\n以隱形狀態擲先攻時具有[[優勢]]。",
    isBuiltin: true
  },
  {
    id: "builtin_paralyzed",
    term: "麻痺",
    category: "condition",
    summary: "失能、無法移動說話、力敏豁免失敗、近距受擊必重擊",
    content: "你處於[[失能]]狀態，速度降為 0 且無法移動或說話。\n你的力量與敏捷豁免自動失敗。對你的攻擊檢定具有[[優勢]]，且 5 呎內命中你的任何攻擊自動成為[[重擊]]。",
    isBuiltin: true
  },
  {
    id: "builtin_petrified",
    term: "石化",
    category: "condition",
    summary: "化為無生命固體，獲全傷害抗性與毒素免疫",
    content: "你與非魔法裝備化為堅硬固體，重量增為十倍並停止老化。\n你處於[[失能]]、無法移動說話、不知周遭，力敏豁免自動失敗，受擊具有[[優勢]]。\n你獲得所有傷害[[抗性]]，並[[免疫]]毒素傷害與[[中毒]]狀態。",
    isBuiltin: true
  },
  {
    id: "builtin_poisoned",
    term: "中毒",
    category: "condition",
    summary: "所有攻擊檢定與屬性檢定具有劣勢",
    content: "你發動的所有攻擊檢定與屬性檢定皆具有[[劣勢]]。",
    isBuiltin: true
  },
  {
    id: "builtin_prone",
    term: "倒地",
    aliases: ["伏地"],
    category: "condition",
    summary: "僅能爬行，攻擊劣勢，5 呎內受擊優勢、遠距受擊劣勢",
    content: "你只能以每呎消耗額外 1 呎移動的方式爬行，或花費等同於速度一半的移動力起身。\n你的攻擊檢定具有[[劣勢]]。距離 5 呎內的攻擊對你具有[[優勢]]，超出 5 呎的攻擊對你具有[[劣勢]]。",
    isBuiltin: true
  },
  {
    id: "builtin_restrained",
    term: "束縛",
    category: "condition",
    summary: "速度歸零，攻擊與敏捷豁免劣勢，受擊優勢",
    content: "你的移動速度降為 0 且無法受益於速度加值。\n你的攻擊檢定與敏捷豁免具有[[劣勢]]，對你的攻擊檢定具有[[優勢]]。",
    isBuiltin: true
  },
  {
    id: "builtin_stunned",
    term: "震懾",
    aliases: ["昏眩"],
    category: "condition",
    summary: "失能，力敏豁免自動失敗，受擊具有優勢",
    content: "你處於[[失能]]狀態，力量與敏捷豁免自動失敗，且對你的攻擊檢定具有[[優勢]]。",
    isBuiltin: true
  },
  {
    id: "builtin_unconscious",
    term: "昏迷",
    aliases: ["無意識"],
    category: "condition",
    summary: "失能且倒地，鬆開手持物，力敏豁免失敗，近距受擊必重擊",
    content: "你處於[[失能]]與[[倒地]]狀態，失去對周遭的感知並鬆開所有手持物，速度降為 0。\n力敏豁免自動失敗；對你的攻擊具有[[優勢]]，且 5 呎內命中你的攻擊自動成為[[重擊]]。",
    isBuiltin: true
  },

  // Combat & Core Mechanics
  {
    id: "builtin_advantage",
    term: "優勢",
    category: "combat",
    summary: "擲兩顆 d20 取較高值",
    content: "進行 d20 檢定時擲兩顆 d20 並取較高的點數。\n多個優勢來源不會疊加；若同時具有優勢與[[劣勢]]，不論來源多寡皆互相抵銷為普通擲骰。",
    isBuiltin: true
  },
  {
    id: "builtin_disadvantage",
    term: "劣勢",
    category: "combat",
    summary: "擲兩顆 d20 取較低值",
    content: "進行 d20 檢定時擲兩顆 d20 並取較低的點數。\n多個劣勢來源不會疊加；若同時具有[[優勢]]與劣勢，不論來源多寡皆互相抵銷為普通擲骰。",
    isBuiltin: true
  },
  {
    id: "builtin_concentration",
    term: "專注",
    category: "combat",
    summary: "同時僅能維持一個專注效果，受傷時需進行體質豁免",
    content: "同時只能維持一個需要專注的法術或能力；施展新的專注效果將立即中斷原本效果。\n承受傷害時必須通過體質豁免，DC 為 10 或所受傷害的一半取較高者，最高上限為 DC 30。陷入[[失能]]或死亡時專注立即結束。",
    isBuiltin: true
  },
  {
    id: "builtin_opportunity_attack",
    term: "借機攻擊",
    category: "combat",
    summary: "敵人離開觸及範圍時可消耗反應進行一次近戰攻擊",
    content: "當你看得見的敵對生物主動離開你的觸及範圍時，你可以消耗[[反應]]對其發動一次近戰武器攻擊或徒手打擊。\n使用[[撤離]]動作、傳送或被強制位移不會觸發借機攻擊。",
    isBuiltin: true
  },
  {
    id: "builtin_critical_hit",
    term: "重擊",
    aliases: ["暴擊"],
    category: "combat",
    summary: "攻擊骰出天然 20 必定命中，傷害骰數量加倍",
    content: "攻擊檢定骰出天然 20 時無論對方 AC 必定命中，且該次攻擊的所有傷害骰數量加倍後再擲，最後加上固定調整值。",
    isBuiltin: true
  },
  {
    id: "builtin_temp_hp",
    term: "臨時生命值",
    aliases: ["臨時生命"],
    category: "combat",
    summary: "優先吸收傷害的緩衝值，不疊加且無法被治療恢復",
    content: "承受傷害時優先從臨時生命值扣除，剩餘傷害才扣除實際生命值。\n臨時生命值無法疊加，獲得新來源時只能選擇保留舊數值或改用新數值；無法由治療恢復，長休結束時消散。",
    isBuiltin: true
  },
  {
    id: "builtin_resistance",
    term: "抗性",
    aliases: ["傷害抗性"],
    category: "combat",
    summary: "所受對應傷害減半並向下取整",
    content: "對特定傷害類型擁有抗性時，所受該類型傷害減半並向下取整。\n多個相同類型的抗性不疊加。結算順序為：固定加減 -> 抗性減半 -> [[易傷]]加倍。",
    isBuiltin: true
  },
  {
    id: "builtin_vulnerability",
    term: "易傷",
    aliases: ["傷害易傷"],
    category: "combat",
    summary: "所受對應傷害加倍",
    content: "對特定傷害類型擁有易傷時，所受該類型傷害加倍。\n多個相同類型的易傷不疊加。",
    isBuiltin: true
  },
  {
    id: "builtin_immunity",
    term: "免疫",
    category: "combat",
    summary: "完全不受對應傷害或狀態影響",
    content: "對某類傷害免疫時完全不承受該傷害；對某個狀態免疫時完全不受該狀態影響。",
    isBuiltin: true
  },
  {
    id: "builtin_bloodied",
    term: "重傷",
    aliases: ["浴血"],
    category: "combat",
    summary: "當前生命值降至最大生命值一半或以下",
    content: "當生物的當前生命值低於或等於最大生命值的一半時即視為重傷，本身無額外懲罰，但可能觸發特定怪物或職業能力。",
    isBuiltin: true
  },
  {
    id: "builtin_difficult_terrain",
    term: "困難地形",
    category: "combat",
    summary: "每移動 1 呎額外消耗 1 呎移動力",
    content: "在碎石、淺沼、陡坡或敵對生物空間等困難地形中移動時，每移動 1 呎需額外花費 1 呎移動力；多重困難地形不重複累加。",
    isBuiltin: true
  },
  {
    id: "builtin_half_cover",
    term: "半身掩護",
    category: "combat",
    summary: "AC 與敏捷豁免獲得 +2 加值",
    content: "障礙物遮蔽至少一半身軀時獲得半身掩護，對來自另一側的攻擊與效果享有 AC +2 與敏捷豁免 +2。",
    isBuiltin: true
  },
  {
    id: "builtin_three_quarters_cover",
    term: "四分之三掩護",
    category: "combat",
    summary: "AC 與敏捷豁免獲得 +5 加值",
    content: "障礙物遮蔽至少四分之三身軀時獲得四分之三掩護，享有 AC +5 與敏捷豁免 +5。",
    isBuiltin: true
  },
  {
    id: "builtin_total_cover",
    term: "全身掩護",
    category: "combat",
    summary: "完全被遮蔽，無法被攻擊或法術直接指定",
    content: "目標完全被實體障礙物遮蔽時，無法被攻擊或法術直接選為目標，但仍可能受到繞過掩護的範圍效果波及。",
    isBuiltin: true
  },
  {
    id: "builtin_surprise",
    term: "突襲",
    aliases: ["受驚"],
    category: "combat",
    summary: "遭遇開戰時未察覺威脅者，先攻檢定具有劣勢",
    content: "在戰鬥爆發當下未能察覺威脅的生物處於突襲狀態，其先攻檢定具有[[劣勢]]。",
    isBuiltin: true
  },
  {
    id: "builtin_death_save",
    term: "死亡豁免",
    category: "combat",
    summary: "0 HP 回合開始擲 d20，10 以上成功，累積 3 次定生死",
    content: "生命值為 0 且未穩定時，回合開始擲 1d20，10 以上成功、9 以下失敗。累積 3 次成功轉為傷勢穩定，累積 3 次失敗則死亡。\n骰出 1 算兩次失敗；骰出 20 立即恢復 1 點生命並甦醒。",
    isBuiltin: true
  },
  {
    id: "builtin_heroic_inspiration",
    term: "英雄激勵",
    category: "combat",
    summary: "可消耗以立即重擲任意一顆剛擲出的骰子",
    content: "擁有英雄激勵時，可在擲骰後立即消耗它重擲任意一顆骰子並必須採用新結果。同一時間最多持有 1 點，多餘的激勵可轉贈給沒有激勵的隊友。",
    isBuiltin: true
  },
  {
    id: "builtin_short_rest",
    term: "短休",
    category: "combat",
    summary: "持續 1 小時的休息，可消耗生命骰回血並恢復短休能力",
    content: "至少 1 小時的輕度休整。期間可消耗一顆或多顆生命骰，擲骰並加上體質調整值以恢復生命值，同時恢復標記為短休的職業資源。",
    isBuiltin: true
  },
  {
    id: "builtin_long_rest",
    term: "長休",
    category: "combat",
    summary: "持續 8 小時的休息，回復全滿生命、生命骰、法術位與 1 級力竭",
    content: "至少 8 小時的休息。完成後恢復全部生命值、全部已消耗生命骰、全部法術位、長休與短休資源，並降低 1 級[[力竭]]。",
    isBuiltin: true
  },
  {
    id: "builtin_attunement",
    term: "同調",
    aliases: ["需同調"],
    category: "spell_item",
    summary: "短休與魔法物品建立連結，每人最多同時同調 3 件",
    content: "需花費 1 次[[短休]]專注接觸魔法物品以完成同調並解鎖完整能力。一名角色同時最多同調 3 件物品，無法同時同調兩件同名物品。",
    isBuiltin: true
  },
  {
    id: "builtin_ritual",
    term: "儀式",
    aliases: ["儀式施法"],
    category: "spell_item",
    summary: "額外花費 10 分鐘施放，不消耗法術位",
    content: "具備儀式標籤的法術可額外花費 10 分鐘施展而不消耗法術位，但只能以最低環階施放且需已準備該法術。",
    isBuiltin: true
  },

  // Senses & Light
  {
    id: "builtin_darkvision",
    term: "黑暗視覺",
    category: "sense",
    summary: "指定距離內將微光視為明亮，將黑暗視為微光",
    content: "在指定範圍內，你將[[微光光照]]視為[[明亮光照]]，並將[[黑暗]]視為微光光照，但在黑暗中僅能辨識灰階色調。",
    isBuiltin: true
  },
  {
    id: "builtin_blindsight",
    term: "盲視",
    category: "sense",
    summary: "無需依賴視覺即可清晰察覺範圍內未被全身掩護的一切",
    content: "在指定範圍內，不靠眼睛即可精準感知所有未受[[全身掩護]]遮擋的生物與物件，可看破[[黑暗]]與[[隱形]]。",
    isBuiltin: true
  },
  {
    id: "builtin_tremorsense",
    term: "震顫感知",
    category: "sense",
    summary: "透過接觸相同表面精準定位範圍內的震動來源",
    content: "只要你與目標接觸相同的地面或液體表面，即可精準定位指定範圍內移動中的生物或物件位置，無法偵測飛行目標。",
    isBuiltin: true
  },
  {
    id: "builtin_truesight",
    term: "真實視覺",
    category: "sense",
    summary: "看破黑暗、隱形、幻術、變形與乙太位面",
    content: "在指定範圍內無視普通與魔法[[黑暗]]、看見[[隱形]]生物與物件、自動看穿視覺幻術並通過其豁免、辨識變形生物的真實形態，並能望見乙太位面。",
    isBuiltin: true
  },
  {
    id: "builtin_bright_light",
    term: "明亮光照",
    category: "sense",
    summary: "大多數生物可正常看清周遭環境",
    content: "提供清晰視野的照明，大多數生物在明亮光照中視覺不受任何阻礙。",
    isBuiltin: true
  },
  {
    id: "builtin_dim_light",
    term: "微光光照",
    category: "sense",
    summary: "形成輕度遮蔽，依賴視覺的察覺檢定具有劣勢",
    content: "如黃昏、月光或火把外圈的陰影區域，視為[[輕度遮蔽]]；生物在此進行依賴視覺的感知察覺檢定時具有[[劣勢]]。",
    isBuiltin: true
  },
  {
    id: "builtin_darkness",
    term: "黑暗",
    category: "sense",
    summary: "形成重度遮蔽，試圖看清其中事物時視為目盲",
    content: "無光環境視為[[重度遮蔽]]，缺乏[[黑暗視覺]]等特殊感官的生物在試圖看清黑暗中的事物時視為處於[[目盲]]狀態。",
    isBuiltin: true
  },
  {
    id: "builtin_lightly_obscured",
    term: "輕度遮蔽",
    category: "sense",
    summary: "依賴視覺的感知察覺檢定具有劣勢",
    content: "微光、薄霧或稀疏枝葉等區域；生物試圖觀察其中事物時，依賴視覺的察覺檢定具有[[劣勢]]。",
    isBuiltin: true
  },
  {
    id: "builtin_heavily_obscured",
    term: "重度遮蔽",
    category: "sense",
    summary: "視線完全受阻，觀察該區域時視同目盲",
    content: "黑暗、濃霧或茂密叢林等完全遮擋視線的區域；生物試圖觀察其中事物時承受[[目盲]]狀態效果。",
    isBuiltin: true
  },

  // Actions & Masteries
  {
    id: "builtin_bonus_action",
    term: "附贈動作",
    category: "action",
    summary: "每回合最多一次的額外快速動作，須由特定能力授權",
    content: "唯有法術、特性或規則明確允許時才可執行附贈動作，每回合最多只能執行一次；[[失能]]狀態會阻止執行附贈動作。",
    isBuiltin: true
  },
  {
    id: "builtin_reaction",
    term: "反應",
    aliases: ["反應動作"],
    category: "action",
    summary: "針對特定觸發條件的即時回應，每輪限用一次",
    content: "可在自己或他人回合內因特定條件立即觸發的回應動作。使用後須等到你的下一個回合開始才可再次使用反應。",
    isBuiltin: true
  },
  {
    id: "builtin_dash",
    term: "疾走",
    category: "action",
    summary: "消耗主要動作，本回合獲得等同於速度的額外移動力",
    content: "本回合獲得等同於你當前速度的額外移動力，並受任何速度加減效果影響。",
    isBuiltin: true
  },
  {
    id: "builtin_disengage",
    term: "撤離",
    category: "action",
    summary: "消耗主要動作，本回合移動不會觸發借機攻擊",
    content: "本回合剩餘時間內，你的移動不會引發任何敵對生物的[[借機攻擊]]。",
    isBuiltin: true
  },
  {
    id: "builtin_dodge",
    term: "閃避",
    category: "action",
    summary: "下回合開始前受擊劣勢且敏捷豁免優勢",
    content: "直到你下回合開始前，看得見的攻擊者對你發動的攻擊檢定具有[[劣勢]]，且你的敏捷豁免具有[[優勢]]。速度歸零或陷入[[失能]]時失效。",
    isBuiltin: true
  },
  {
    id: "builtin_mastery_cleave",
    term: "順劈",
    category: "action",
    summary: "命中後可對 5 呎內另一名敵人發動額外攻擊，每回合一次",
    content: "武器專精效果。以近戰武器命中生物後，可對該目標 5 呎內且在你觸及範圍內的另一名生物再發動一次近戰攻擊；此額外攻擊的傷害不加屬性調整值除非為負，每回合限一次。",
    isBuiltin: true
  },
  {
    id: "builtin_mastery_graze",
    term: "擦傷",
    category: "action",
    summary: "攻擊失手時仍造成等同攻擊屬性調整值的傷害",
    content: "武器專精效果。若你的攻擊檢定未命中目標，仍可對其造成等同於你該次攻擊所用屬性調整值的武器類型傷害。",
    isBuiltin: true
  },
  {
    id: "builtin_mastery_nick",
    term: "輕擊",
    category: "action",
    summary: "將輕型武器的額外攻擊併入主要攻擊動作，不佔附贈動作",
    content: "武器專精效果。執行輕型武器的雙持額外攻擊時，可改為作為主要攻擊動作的一部分執行而不消耗[[附贈動作]]，每回合限一次。",
    isBuiltin: true
  },
  {
    id: "builtin_mastery_push",
    term: "推撞",
    category: "action",
    summary: "命中大型或更小生物時，可將其推離至多 10 呎",
    content: "武器專精效果。命中體型為大型或更小的生物時，可將該生物沿遠離你的直線推開至多 10 呎。",
    isBuiltin: true
  },
  {
    id: "builtin_mastery_sap",
    term: "削弱",
    category: "action",
    summary: "命中後使目標的下一次攻擊檢定具有劣勢",
    content: "武器專精效果。命中生物時，該目標在你下個回合開始前所發動的下一次攻擊檢定具有[[劣勢]]。",
    isBuiltin: true
  },
  {
    id: "builtin_mastery_slow",
    term: "緩速",
    category: "action",
    summary: "命中並造成傷害時，降低目標速度 10 呎",
    content: "武器專精效果。命中並造成傷害時，目標移動速度減少 10 呎直至你下回合開始，重複命中不疊加超過 10 呎。",
    isBuiltin: true
  },
  {
    id: "builtin_mastery_topple",
    term: "擊倒",
    category: "action",
    summary: "命中時迫使目標體質豁免，失敗則陷入倒地",
    content: "武器專精效果。命中生物時可迫使其進行體質豁免（DC 8 + 熟練加值 + 攻擊屬性調整值），失敗則陷入[[倒地]]狀態。",
    isBuiltin: true
  },
  {
    id: "builtin_mastery_vex",
    term: "干擾",
    aliases: ["侵擾"],
    category: "action",
    summary: "命中並造成傷害時，對該目標的下一次攻擊檢定具有優勢",
    content: "武器專精效果。命中生物並造成傷害時，你在下個回合結束前對該生物進行的下一次攻擊檢定具有[[優勢]]。",
    isBuiltin: true
  },
  {
    id: "builtin_unarmed_strike",
    term: "徒手打擊",
    category: "combat",
    summary: "近戰攻擊可三選一：造成鈍擊傷害、發動擒抱或推撞目標",
    content: "使用拳腳、頭槌或身體部位發動近戰攻擊時，可於以下三項效果擇一：\n傷害：進行攻擊檢定，命中時造成 1 + 力量調整值的鈍擊傷害。\n[[擒抱]]：目標體型不得超過你一級，且你須空出一隻手；目標須通過力量或敏捷豁免，DC 為 8 + 力量調整值 + 熟練加值，失敗則陷入擒抱。\n推撞：目標體型不得超過你一級，須通過上述豁免，失敗則被推離 5 呎或陷入[[倒地]]。",
    isBuiltin: true
  },
  {
    id: "builtin_knocking_out",
    term: "非致命擊倒",
    aliases: ["擊昏"],
    category: "combat",
    summary: "近戰攻擊將目標降至 0 HP 時，可改保留 1 HP 並使其昏迷",
    content: "當你以近戰攻擊將一名生物降至 0 生命值時，可直接宣告改為將其擊昏。目標改為保留 1 點生命值並陷入[[昏迷]]狀態，隨即開始一次[[短休]]，短休結束或獲得任何治療或通過 DC 10 感知醫藥檢定急救時甦醒。",
    isBuiltin: true
  },
  {
    id: "builtin_stable",
    term: "傷勢穩定",
    aliases: ["穩定傷勢"],
    category: "combat",
    summary: "0 HP 但停止死亡豁免，1d4 小時後自動恢復 1 HP",
    content: "處於 0 生命值且傷勢穩定的生物仍為[[昏迷]]狀態，但無須再進行[[死亡豁免]]。若再次承受傷害則解除穩定並重新開始死亡豁免；未受治療時於 1d4 小時後恢復 1 點生命值並甦醒。",
    isBuiltin: true
  },
  {
    id: "builtin_massive_damage",
    term: "巨量傷害",
    aliases: ["即死傷害"],
    category: "combat",
    summary: "降至 0 HP 後溢出的剩餘傷害若達最大生命值則當場死亡",
    content: "當單次傷害使角色降至 0 生命值後，扣除後仍剩餘的溢出傷害若大於或等於該角色的最大生命值，角色將跳過[[死亡豁免]]當場死亡。",
    isBuiltin: true
  },
  {
    id: "builtin_underwater_combat",
    term: "水下戰鬥",
    category: "combat",
    summary: "無游泳速度時非穿刺近戰劣勢，遠程超常規必失手，水下具火焰抗性",
    content: "缺乏游泳速度的生物在水下進行近戰武器攻擊時，除非武器造成穿刺傷害，否則攻擊檢定具有[[劣勢]]。\n水下遠程武器攻擊在常規射程內具有[[劣勢]]，超出常規射程則自動失手。\n完全浸沒於水中的生物與物件皆對火焰傷害具有[[抗性]]。",
    isBuiltin: true
  },
  {
    id: "builtin_mounted_combat",
    term: "騎乘戰鬥",
    category: "combat",
    summary: "上下馬耗一半速度，受控坐騎僅能疾走、撤離或閃避",
    content: "上下 5 呎內的合適坐騎須消耗等同於速度一半的移動力。\n受控坐騎與騎手共享先攻並聽從移動指揮，但每回合只能執行[[疾走]]、[[撤離]]或[[閃避]]動作。\n騎乘時若坐騎被強制移動或自身與坐騎陷入[[倒地]]，須通過 DC 10 敏捷豁免否則墜馬並陷入倒地。",
    isBuiltin: true
  },
  {
    id: "builtin_passive_perception",
    term: "被動察覺",
    category: "sense",
    summary: "不主動擲骰時的環境警戒值，公式為 10 + 感知察覺調整值",
    content: "代表角色未刻意搜索時對周遭異常與潛行目標的日常警覺，計算方式為 10 加上感知察覺檢定調整值。\n若該檢定具有[[優勢]]則加 5，具有[[劣勢]]則減 5。",
    isBuiltin: true
  },
  {
    id: "builtin_falling",
    term: "墜落傷害",
    category: "combat",
    summary: "每墜落 10 呎承受 1d6 鈍擊傷害，上限 20d6，受傷即倒地",
    content: "生物自高處墜落落地時，每墜落 10 呎承受 1d6 鈍擊傷害，最高累計至 20d6。只要因墜落承受至少 1 點傷害，落地後即陷入[[倒地]]狀態。",
    isBuiltin: true
  },
  {
    id: "builtin_suffocation",
    term: "窒息",
    category: "combat",
    summary: "可閉氣 1 + 體質調整值分鐘，氣盡後每回合累積 1 級力竭",
    content: "生物可屏息長達 1 + 體質調整值分鐘，最少 30 秒。耗盡屏息時間或直接陷入窒息時，每回合結束獲得 1 級[[力竭]]，直到恢復呼吸才解除因此獲得的力竭等級。",
    isBuiltin: true
  },
  {
    id: "builtin_burning",
    term: "燃燒",
    category: "combat",
    summary: "著火目標每回合開始受 1d4 火焰傷害，可用動作撲滅",
    content: "處於燃燒狀態的生物或物件在每個回合開始時承受 1d4 火焰傷害。該生物可消耗主要動作，透過翻滾倒地撲滅火焰，或以水與其他合適方式將火勢熄滅。",
    isBuiltin: true
  },
  {
    id: "builtin_dehydration",
    term: "脫水",
    category: "combat",
    summary: "每日飲水不足一半時獲得 1 級力竭，須補水才能消除",
    content: "生物每日攝取水量低於需求量的一半時，於當日結束獲得 1 級[[力竭]]。因脫水導致的力竭無法透過[[長休]]消除，必須補充足量飲水後才能解除。",
    isBuiltin: true
  },
  {
    id: "builtin_malnutrition",
    term: "營養不良",
    category: "combat",
    summary: "連日飲食不足時累積力竭，須進食才能消除",
    content: "生物每日攝取食物低於需求量的一半時須記錄飢餓天數；連續天數超過體質調整值後，每日結束獲得 1 級[[力竭]]。此類力竭須恢復正常進食後才能消除。",
    isBuiltin: true
  },
  {
    id: "builtin_hover",
    term: "懸浮",
    category: "combat",
    summary: "具備懸浮的飛行生物在倒地或速度歸零時不會墜落",
    content: "一般飛行生物若陷入[[倒地]]、速度降為 0 或失去移動能力時會立即墜落；具備懸浮特性的生物則能穩停於空中不會墜落。",
    isBuiltin: true
  },

  // Expanded 2024 Core Actions
  {
    id: "builtin_help",
    term: "協助",
    category: "action",
    summary: "賦予隊友一次屬性檢定優勢，或使 5 呎內敵人下次受擊具優勢",
    content: "消耗主要動作並選擇一項：\n協助檢定：選擇你具備熟練的一項技能或工具，使盟友下一次使用該項目的屬性檢定具有[[優勢]]。\n協助攻擊：干擾你 5 呎內一名敵人，使你下回合開始前盟友對該目標的下一次攻擊檢定具有[[優勢]]。\n急救：進行 DC 10 感知醫藥檢定，使 0 生命值的生物轉為[[傷勢穩定]]。",
    isBuiltin: true
  },
  {
    id: "builtin_hide",
    term: "躲藏",
    category: "action",
    summary: "在遮蔽或掩護後通過 DC 15 敏捷隱匿檢定即可獲得隱形狀態",
    content: "處於[[重度遮蔽]]、[[四分之三掩護]]或[[全身掩護]]且不在敵人視線內時，可進行 DC 15 敏捷隱匿檢定。成功時你獲得[[隱形]]狀態，且檢定總值成為敵人以[[搜索]]動作察覺你的 DC；發動攻擊、施放具聲音成分的法術或發出聲響將解除隱藏。",
    isBuiltin: true
  },
  {
    id: "builtin_ready",
    term: "預備動作",
    aliases: ["準備動作"],
    category: "action",
    summary: "設定可察覺的觸發條件，條件滿足時消耗反應立即執行",
    content: "消耗主要動作宣告具體觸發條件與預備執行的動作或移動，條件滿足時消耗[[反應]]於觸發後立刻執行。\n若預備施放法術，施法時間須為 1 動作，且法術位立即消耗並須維持[[專注]]直到觸發；若下回合開始前未觸發則法術失效且法術位不退還。",
    isBuiltin: true
  },
  {
    id: "builtin_influence",
    term: "影響",
    category: "action",
    summary: "透過社交或馴養檢定說服生物並改變其態度",
    content: "透過簡短交涉或舉動嘗試改變怪物或 NPC 的態度與行動。依互動方式進行魅力欺瞞、威嚇、表演、說服，或感知動物馴養檢定；目標為友善態度時檢定具[[優勢]]，敵對態度時則具[[劣勢]]。",
    isBuiltin: true
  },
  {
    id: "builtin_search",
    term: "搜索",
    category: "action",
    summary: "消耗主要動作以感知檢定搜尋隱藏目標、暗門或線索",
    content: "消耗主要動作進行感知的洞悉、醫藥、察覺或求生檢定，用於找出隱藏生物、暗門、陷阱或解讀人物情緒與傷勢。",
    isBuiltin: true
  },
  {
    id: "builtin_study",
    term: "研究",
    category: "action",
    summary: "消耗主要動作以智力檢定回憶知識或推敲機關細節",
    content: "消耗主要動作進行智力的奧秘、歷史、調查、自然或宗教檢定，用於辨識法術與怪物特性、解讀古籍文獻或推理機關運作方式。",
    isBuiltin: true
  },
  {
    id: "builtin_utilize",
    term: "利用",
    category: "action",
    summary: "使用非魔法物件，或於同回合進行第二次物件互動",
    content: "每回合移動或動作期間可免費與一個物件互動一次；若該物件規定需耗費動作使用，或你同回合欲互動第二個物件，則必須執行利用動作。",
    isBuiltin: true
  },
  {
    id: "builtin_expertise",
    term: "專精",
    category: "action",
    summary: "使指定技能或工具檢定的熟練加值翻倍",
    content: "當你對某項技能或工具擁有專精時，進行該項屬性檢定所加上的熟練加值翻倍。同一項檢定的熟練加值最多只能翻倍一次。",
    isBuiltin: true
  },

  // Expanded 2024 Weapon Properties, Spells & Areas
  {
    id: "builtin_prop_finesse",
    term: "靈巧",
    category: "spell_item",
    summary: "武器屬性：攻擊與傷害檢定可自由選用力量或敏捷調整值",
    content: "使用具備靈巧屬性的武器發動攻擊時，你可以自由選擇以力量或敏捷調整值計算命中與傷害，但同一次攻擊的命中與傷害必須採用相同的屬性調整值。",
    isBuiltin: true
  },
  {
    id: "builtin_prop_light",
    term: "輕型",
    category: "spell_item",
    summary: "武器屬性：主動作攻擊後可用附贈動作以另一把輕型武器追加攻擊",
    content: "當你執行攻擊動作並以輕型武器發動攻擊後，本回合稍後可消耗[[附贈動作]]以另一把輕型武器追加一次攻擊；該次追加攻擊的傷害不加屬性調整值，除非調整值為負數。搭配[[輕擊]]專精可將此攻擊併入主要攻擊動作。",
    isBuiltin: true
  },
  {
    id: "builtin_prop_heavy",
    term: "重型",
    category: "spell_item",
    summary: "武器屬性：近戰需力量 13 以上、遠程需敏捷 13 以上，否則攻擊劣勢",
    content: "若使用重型近戰武器時力量未達 13，或使用重型遠程武器時敏捷未達 13，以該武器發動的攻擊檢定具有[[劣勢]]。",
    isBuiltin: true
  },
  {
    id: "builtin_prop_reach",
    term: "觸及",
    category: "spell_item",
    summary: "武器屬性：攻擊與借機攻擊的觸及距離額外增加 5 呎",
    content: "使用具備觸及屬性的武器發動攻擊或判定[[借機攻擊]]範圍時，你的觸及距離額外增加 5 呎。",
    isBuiltin: true
  },
  {
    id: "builtin_prop_versatile",
    term: "兩用",
    category: "spell_item",
    summary: "武器屬性：可單手或雙手揮舞，雙手攻擊採用較高傷害骰",
    content: "具備兩用屬性的武器可單手或雙手使用；以雙手進行近戰攻擊時，改用武器數值旁括號內標示的較高傷害骰。",
    isBuiltin: true
  },
  {
    id: "builtin_prop_thrown",
    term: "投擲",
    category: "spell_item",
    summary: "武器屬性：可投出作遠程攻擊，拔出武器包含在攻擊內",
    content: "具備投擲屬性的武器可投出進行遠程攻擊，且拔出該武器視為攻擊的一部分。投擲近戰武器時，命中與傷害仍沿用該武器近戰時所用的屬性調整值；超出常規射程時攻擊具[[劣勢]]。",
    isBuiltin: true
  },
  {
    id: "builtin_prop_loading",
    term: "裝填",
    category: "spell_item",
    summary: "武器屬性：每次動作、附贈動作或反應僅能發射一發彈藥",
    content: "因裝填耗時，無論你原本擁有幾次額外攻擊，每次使用主要動作、[[附贈動作]]或[[反應]]操作具備裝填屬性的武器時，最多只能發射一發彈藥。",
    isBuiltin: true
  },
  {
    id: "builtin_prop_two_handed",
    term: "雙手",
    category: "spell_item",
    summary: "武器屬性：發動攻擊時必須以雙手握持",
    content: "具備雙手屬性的武器在發動攻擊時必須雙手握持，平常攜帶或空出單手施法時仍可暫時以單手持握。",
    isBuiltin: true
  },
  {
    id: "builtin_prop_ammunition",
    term: "彈藥",
    category: "spell_item",
    summary: "武器屬性：每發消耗一枚彈藥，戰後花 1 分鐘可回收一半",
    content: "每次攻擊須消耗對應彈藥，裝填單手武器時須空出一隻手。戰鬥結束後可花費 1 分鐘在戰場上回收已使用彈藥的一半並向下取整。",
    isBuiltin: true
  },
  {
    id: "builtin_improvised_weapon",
    term: "臨時武器",
    category: "spell_item",
    summary: "隨手物件充當武器，預設 1d4 傷害、射程 20/60 呎且無熟練加值",
    content: "將桌腳、酒瓶或非正規方式使用的物品當作武器攻擊時，通常不加熟練加值，命中造成 1d4 對應類型傷害，投擲射程為 20/60 呎。",
    isBuiltin: true
  },
  {
    id: "builtin_one_slot_per_turn",
    term: "法術位上限",
    aliases: ["每回合一法術位"],
    category: "spell_item",
    summary: "每回合最多只能消耗一個法術位來施展法術",
    content: "在單一回合內，你最多只能消耗一個法術位來施展法術。例如你無法在同一回合內同時消耗法術位施展主要動作法術與附贈動作法術；但不消耗法術位的戲法、特性或魔法物品免費施法不受此限。",
    isBuiltin: true
  },
  {
    id: "builtin_emanation",
    term: "靈光區域",
    aliases: ["散發區域"],
    category: "spell_item",
    summary: "自生物或物件向外延伸指定距離的球狀影響範圍，隨中心移動",
    content: "自指定生物或物件的每一側向外延伸固定距離的影響範圍，會隨著中心目標一同移動。除非效果另有規定，作為中心點的生物可自由決定自己是否納入該範圍影響。",
    isBuiltin: true
  },
  {
    id: "builtin_spellcasting_focus",
    term: "施法法器",
    category: "spell_item",
    summary: "可取代無標價且不會在施法時消耗的法術材料成分",
    content: "施法者握持符合職業規定的施法法器時，可替代法術說明中未標註金額且不會被消耗的材料成分；該握持法器的手也可同時完成手勢成分。",
    isBuiltin: true
  },
  {
    id: "builtin_damage_threshold",
    term: "傷害閾值",
    category: "combat",
    summary: "物件或載具單次所受傷害低於閾值時完全免疫該次傷害",
    content: "大型物件、城牆或船隻常具傷害閾值。當單次攻擊或效果造成的傷害低於閾值時，該目標完全不受任何傷害；達到或超過閾值時則照常承受全額傷害。",
    isBuiltin: true
  },
  {
    id: "builtin_telepathy",
    term: "心靈感應",
    category: "sense",
    summary: "距離內透過心智直接溝通，無須共通語言但對方須懂至少一種語言",
    content: "在指定距離內可與看得見或指定的生物直接以意念對話，無須雙方精通同一種語言，但接收方必須至少懂得一種語言且處於非[[失能]]狀態才能回應。",
    isBuiltin: true
  }
];

function getMirrorKey(): string {
  try {
    return `${LOCAL_MIRROR_PREFIX}${OBR.isReady && OBR.room.id ? OBR.room.id : "default"}`;
  } catch {
    return `${LOCAL_MIRROR_PREFIX}default`;
  }
}

export function normalizeGlossaryEntry(raw: any): GlossaryEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const term = String(raw.term || "").trim();
  if (!term) return null;
  const validCats: GlossaryCategory[] = [
    "condition",
    "combat",
    "sense",
    "action",
    "spell_item",
    "custom"
  ];
  const category: GlossaryCategory = validCats.includes(raw.category) ? raw.category : "custom";
  const aliases = Array.isArray(raw.aliases)
    ? raw.aliases.map((a: any) => String(a || "").trim()).filter(Boolean)
    : typeof raw.aliases === "string"
    ? raw.aliases
        .split(/[,，、\n]/)
        .map((a: string) => a.trim())
        .filter(Boolean)
    : [];

  return {
    id: String(raw.id || `g_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`),
    term,
    aliases,
    category,
    summary: raw.summary ? String(raw.summary).trim() : "",
    content: String(raw.content || "").trim(),
    isBuiltin: false
  };
}

// Read all sharded custom glossary chunks from OBR room metadata
export function readRoomGlossaryFromMetadata(meta: Record<string, any> | undefined): GlossaryEntry[] {
  if (!meta || typeof meta !== "object") return [];
  const header = meta[GLOSSARY_META_KEY] as { chunkCount?: number } | undefined;
  const chunkCount = Math.max(0, Number(header?.chunkCount) || 0);
  const items: GlossaryEntry[] = [];
  const seenIds = new Set<string>();

  const keysToRead: string[] = [];
  if (chunkCount > 0) {
    for (let i = 0; i < chunkCount; i++) {
      keysToRead.push(`${GLOSSARY_CHUNK_PREFIX}${i}`);
    }
  } else {
    for (const k of Object.keys(meta)) {
      if (k.startsWith(GLOSSARY_CHUNK_PREFIX)) keysToRead.push(k);
    }
    keysToRead.sort();
  }

  for (const key of keysToRead) {
    const rawChunk = meta[key];
    if (!rawChunk) continue;
    let parsed: any = rawChunk;
    if (typeof rawChunk === "string") {
      try {
        parsed = JSON.parse(rawChunk);
      } catch {
        continue;
      }
    }
    if (!Array.isArray(parsed)) continue;
    for (const entry of parsed) {
      const clean = normalizeGlossaryEntry(entry);
      if (clean && !seenIds.has(clean.id)) {
        seenIds.add(clean.id);
        items.push(clean);
      }
    }
  }

  return items;
}

// Split custom glossary entries into chunks safely under the 16KB metadata key ceiling
export function packGlossaryChunks(entries: GlossaryEntry[]): {
  chunks: string[];
  stats: GlossaryStorageStats;
} {
  const chunks: string[] = [];
  let currentBatch: GlossaryEntry[] = [];
  let totalBytes = 0;

  for (const raw of entries) {
    const clean = normalizeGlossaryEntry(raw);
    if (!clean) continue;
    const compact: GlossaryEntry = {
      id: clean.id,
      term: clean.term,
      ...(clean.aliases && clean.aliases.length > 0 ? { aliases: clean.aliases } : {}),
      category: clean.category,
      ...(clean.summary ? { summary: clean.summary } : {}),
      content: clean.content
    };

    const candidate = [...currentBatch, compact];
    const serialized = JSON.stringify(candidate);
    const bytes = getUtf8ByteLength(serialized);

    if (bytes > MAX_SAFE_CHUNK_BYTES && currentBatch.length > 0) {
      const flushed = JSON.stringify(currentBatch);
      chunks.push(flushed);
      totalBytes += getUtf8ByteLength(flushed);
      currentBatch = [compact];
    } else {
      currentBatch = candidate;
    }
  }

  if (currentBatch.length > 0) {
    const flushed = JSON.stringify(currentBatch);
    chunks.push(flushed);
    totalBytes += getUtf8ByteLength(flushed);
  }

  return {
    chunks,
    stats: {
      customCount: entries.length,
      chunkCount: chunks.length,
      totalBytes,
      maxChunkBytes: MAX_SAFE_CHUNK_BYTES
    }
  };
}

export function loadLocalGlossaryMirror(): GlossaryEntry[] {
  try {
    const raw = localStorage.getItem(getMirrorKey());
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizeGlossaryEntry)
      .filter((x): x is GlossaryEntry => x !== null);
  } catch {
    return [];
  }
}

export function saveLocalGlossaryMirror(entries: GlossaryEntry[]) {
  try {
    localStorage.setItem(getMirrorKey(), JSON.stringify(entries));
  } catch {
    // Ignore local storage quota errors
  }
}

// Persist custom entries across sharded room metadata keys and local mirror backup
export async function saveRoomGlossary(entries: GlossaryEntry[]): Promise<GlossaryStorageStats> {
  const cleaned = entries
    .map(normalizeGlossaryEntry)
    .filter((x): x is GlossaryEntry => x !== null);
  const { chunks, stats } = packGlossaryChunks(cleaned);

  saveLocalGlossaryMirror(cleaned);

  const existingMeta = (await OBR.room.getMetadata()) as Record<string, any>;
  const patch: Record<string, any> = {};

  // Clear stale chunks that are no longer needed
  for (const key of Object.keys(existingMeta)) {
    if (key.startsWith(GLOSSARY_CHUNK_PREFIX)) {
      const idx = Number(key.slice(GLOSSARY_CHUNK_PREFIX.length));
      if (Number.isNaN(idx) || idx >= chunks.length) {
        patch[key] = undefined;
      }
    }
  }

  chunks.forEach((chunkStr, i) => {
    patch[`${GLOSSARY_CHUNK_PREFIX}${i}`] = chunkStr;
  });

  patch[GLOSSARY_META_KEY] = {
    version: 1,
    chunkCount: chunks.length,
    entryCount: cleaned.length,
    updatedAt: Date.now()
  };

  await OBR.room.setMetadata(patch);
  return stats;
}

// Merge built-in entries with room custom entries (custom entry overrides built-in of same term)
export function mergeGlossaryEntries(customEntries: GlossaryEntry[]): GlossaryEntry[] {
  const customByTerm = new Map<string, GlossaryEntry>();
  for (const c of customEntries) {
    customByTerm.set(c.term.toLowerCase(), c);
  }

  const merged: GlossaryEntry[] = [];
  const usedCustomIds = new Set<string>();

  for (const b of BUILTIN_GLOSSARY_ENTRIES) {
    const override = customByTerm.get(b.term.toLowerCase());
    if (override) {
      usedCustomIds.add(override.id);
      merged.push({ ...override, isBuiltin: false, isOverride: true });
    } else {
      merged.push(b);
    }
  }

  for (const c of customEntries) {
    if (!usedCustomIds.has(c.id)) {
      merged.push({ ...c, isBuiltin: false, isOverride: false });
    }
  }

  return merged;
}

// Shared room glossary subscription hook so all components stay synchronized
export function useRoomGlossary() {
  const [customEntries, setCustomEntries] = useState<GlossaryEntry[]>([]);
  const [loaded, setLoaded] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    const syncMeta = (meta: Record<string, any>) => {
      if (!active) return;
      const list = readRoomGlossaryFromMetadata(meta);
      setCustomEntries(list);
      setLoaded(true);
    };

    if (OBR.isReady) {
      OBR.room.getMetadata().then(syncMeta).catch(() => {
        if (active) setLoaded(true);
      });
      const unsub = OBR.room.onMetadataChange(syncMeta);
      return () => {
        active = false;
        unsub();
      };
    }

    return () => {
      active = false;
    };
  }, []);

  const allEntries = useMemo(() => mergeGlossaryEntries(customEntries), [customEntries]);
  const storageStats = useMemo(() => packGlossaryChunks(customEntries).stats, [customEntries]);

  return {
    customEntries,
    allEntries,
    storageStats,
    loaded
  };
}