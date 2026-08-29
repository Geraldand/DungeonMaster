export const ABILITY_NAMES = { str: "力量", dex: "敏捷", con: "體質", int: "智力", wis: "感知", cha: "魅力" };
export const ACTION_TYPE_LABELS: Record<string, string> = { action: "主要動作", bonus_action: "附贈動作", reaction: "反應動作", feature: "特性", free_action: "物品" };
export const NOTE_TYPE_LABELS: Record<string, string> = { note: "個人筆記" };
export const ALL_ACTION_TYPES = { ...ACTION_TYPE_LABELS, ...NOTE_TYPE_LABELS };
export const MAX_SPELL_SLOTS: Record<number, number> = { 1: 4, 2: 3, 3: 3, 4: 3, 5: 3, 6: 2, 7: 2, 8: 1, 9: 1 };

export const DAMAGE_TYPES: Record<string, string> = {
  none: "無", slashing: "揮砍", piercing: "穿刺", bludgeoning: "鈍擊",
  acid: "強酸", cold: "寒冷", fire: "火焰", force: "力場", lightning: "閃電",
  necrotic: "死靈", poison: "毒素", psychic: "心靈", radiant: "光耀", thunder: "雷鳴"
};

export const SKILL_GROUPS = [
  { ability: "str", label: "力量", color: "border-red-200 dark:border-red-900 bg-red-50/50 dark:bg-red-950/30 text-red-700 dark:text-red-400", skills: ["athletics"] },
  { ability: "dex", label: "敏捷", color: "border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400", skills: ["acrobatics", "sleightOfHand", "stealth"] },
  { ability: "int", label: "智力", color: "border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-400", skills: ["arcana", "history", "investigation", "nature", "religion"] },
  { ability: "wis", label: "感知", color: "border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400", skills: ["animalHandling", "insight", "medicine", "perception", "survival"] },
  { ability: "cha", label: "魅力", color: "border-purple-200 dark:border-purple-900 bg-purple-50/50 dark:bg-purple-950/30 text-purple-700 dark:text-purple-400", skills: ["deception", "intimidation", "performance", "persuasion"] },
];

export const SKILLS_INFO: Record<string, { name: string; desc: string }> = {
  athletics: { name: "運動", desc: "攀爬陡峭懸崖、在湍急河流中游泳、長途跳躍，或在摔角中壓制對手。" },
  acrobatics: { name: "體操", desc: "在走鋼絲、窄牆上保持平衡，或在空中翻滾、從高處安全著陸。" },
  sleightOfHand: { name: "巧手", desc: "在神不知鬼不覺的情況下扒竊、藏匿小物件，或表演近景魔術。" },
  stealth: { name: "隱匿", desc: "不發出聲音地移動、利用陰影躲避敵人的視線，進行潛行或伏擊。" },
  arcana: { name: "奧秘", desc: "研究法術、魔法物品、異界位面構造以及魔法生物的知識。" },
  history: { name: "歷史", desc: "回憶歷史事件、古老傳說、過去的統治者及王國興衰的背景。" },
  investigation: { name: "調查", desc: "尋找隱藏的線索、比對證詞、推導過程或從文獻中找出特定資訊。" },
  nature: { name: "自然", desc: "辨識動植物、理解天氣變化、地形地貌以及自然界生物的習性。" },
  religion: { name: "宗教", desc: "了解神祇教義、祭祀儀式、聖徽意義、密教組織及不死生物的特徵。" },
  animalHandling: { name: "馴獸", desc: "安撫受驚的野獸、理解動物的意圖，或駕馭馱獸與坐騎。" },
  insight: { name: "洞悉", desc: "看穿他人的身體語言與說話語調，以判斷對方是否在說謊或推測其真實動機。" },
  medicine: { name: "醫療", desc: "診斷病情、穩定垂死同伴的傷勢、處理毒素或判斷死者的死因。" },
  perception: { name: "察覺", desc: "使用五感來注意到周圍隱蔽的危險、偷聽對話或發現隱藏目標。" },
  survival: { name: "生存", desc: "在野外追蹤足跡、打獵覓食、避開自然陷阱以及生火紮營。" },
  deception: { name: "欺瞞", desc: "隱瞞真相、編造謊言、偽裝意圖或誤導他人。" },
  intimidation: { name: "威嚇", desc: "透過言語威脅、肢體動作或氣勢，強迫他人屈服或透露情報。" },
  performance: { name: "表演", desc: "透過歌唱、樂器、舞蹈、演講或演戲來娛樂大眾並打動人心。" },
  persuasion: { name: "說服", desc: "以誠懇且得體的言詞，建立他人對你的信任或改變其立場。" }
};
// XP requirements for levels 1 to 20 based on 2024 rules
export const XP_THRESHOLDS = [
  0,        // Level 0 (Placeholder)
  0,        // Level 1
  300,      // Level 2
  900,      // Level 3
  2700,     // Level 4
  6500,     // Level 5
  14000,    // Level 6
  23000,    // Level 7
  34000,    // Level 8
  48000,    // Level 9
  64000,    // Level 10
  85000,    // Level 11
  100000,   // Level 12
  120000,   // Level 13
  140000,   // Level 14
  165000,   // Level 15
  195000,   // Level 16
  225000,   // Level 17
  265000,   // Level 18
  305000,   // Level 19
  355000    // Level 20
];