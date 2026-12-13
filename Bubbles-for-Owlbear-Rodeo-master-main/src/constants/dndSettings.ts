export const ABILITY_NAMES = { str: "力量", dex: "敏捷", con: "體質", int: "智力", wis: "感知", cha: "魅力" };
export const ABILITIES_INFO: Record<
  "str" | "dex" | "con" | "int" | "wis" | "cha",
  { measures: string; checkDesc: string; saveDesc: string }
> = {
  str: {
    measures: "肉體力量與爆發力",
    checkDesc: "舉起、推拉、扯斷或強行破壞重物與障礙，以及攀爬、游泳或壓制目標。",
    saveDesc: "以肉體硬抗直接的物理推撞、震退、束縛或衝擊力。"
  },
  dex: {
    measures: "敏捷度、反射神經與平衡感",
    checkDesc: "靈活、迅速或無聲地移動，保持身體平衡，以及精細的手部操作。",
    saveDesc: "在法術爆炸、陷阱噴射或墜物襲來時迅速閃避傷害。"
  },
  con: {
    measures: "健康程度、耐力與生命力",
    checkDesc: "驅使身體突破極限，例如長時間強行軍、屏息潛水或忍耐極端疲勞。",
    saveDesc: "抵抗毒素、疾病、死靈侵蝕、極端氣候，以及受傷時維持法術專注。"
  },
  int: {
    measures: "邏輯推理、記憶力與學識",
    checkDesc: "推導線索、解讀謎題機關，或回憶奧秘、歷史、自然與宗教知識。",
    saveDesc: "識破幻術的破綻，或抵禦直接侵入思維的心靈衝擊。"
  },
  wis: {
    measures: "敏銳直覺、洞察力與心智韌性",
    checkDesc: "察覺環境中的隱藏細節與危機、讀懂他人意圖、野外追蹤與傷勢照護。",
    saveDesc: "抵抗魅惑、恐慌、精神控制或其他動搖意志的心智法術。"
  },
  cha: {
    measures: "自信風采、儀態與人際魅力",
    checkDesc: "說服、威嚇、欺瞞他人，或透過音樂與表演打動觀眾。",
    saveDesc: "在放逐、附身或扭曲本質的效應下穩固自我存在與人格。"
  }
};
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
export const ITEM_TYPE_LABELS: Record<string, string> = {
  gear: "一般物資",
  weapon: "武器",
  armor: "護甲",
  shield: "盾牌",
  consumable: "消耗品",
  magic: "魔法奇物"
};

export const WEAPON_CATEGORY_LABELS: Record<string, string> = {
  simple_melee: "簡易近戰武器",
  simple_ranged: "簡易遠程武器",
  martial_melee: "軍用近戰武器",
  martial_ranged: "軍用遠程武器"
};

export const WEAPON_PROPERTIES_LIST: { id: string; label: string }[] = [
  { id: "light", label: "輕型" },
  { id: "finesse", label: "靈巧" },
  { id: "two_handed", label: "雙手" },
  { id: "versatile", label: "多用" },
  { id: "heavy", label: "重型" },
  { id: "ranged", label: "射程" },
  { id: "loading", label: "裝填" },
  { id: "thrown", label: "投擲" },
  { id: "reach", label: "觸及" },
  { id: "ammunition", label: "彈藥" }
];

export const WEAPON_MASTERIES: Record<string, { name: string; desc: string }> = {
  none: { name: "無專精", desc: "" },
  cleave: {
    name: "順劈",
    desc: "近戰命中一個生物時，可對觸及內且距離目標 5 呎內的第二個生物進行一次近戰攻擊檢定（每回合限一次），命中造成的傷害不加屬性調整值（除非為負值）。"
  },
  graze: {
    name: "擦傷",
    desc: "攻擊檢定未命中一個生物時，仍可對該目標造成等同於你攻擊所用屬性調整值的同類型傷害（最低為 0）。"
  },
  nick: {
    name: "迅擊",
    desc: "發動輕型武器的額外攻擊時，可併入你的攻擊動作中發動，而無須消耗附贈動作（每回合限一次）。"
  },
  push: {
    name: "推離",
    desc: "命中一個體型不超過大型的生物時，可將其直接往遠離你的方向直線推開至多 10 呎。"
  },
  sap: {
    name: "力竭",
    desc: "命中一個生物時，該目標在你的下個回合開始前，其進行的下一次攻擊檢定具有劣勢。"
  },
  slow: {
    name: "減速",
    desc: "命中一個生物並造成傷害時，可使其速度降低 10 呎，持續至你的下個回合開始（多次命中不疊加）。"
  },
  topple: {
    name: "推倒",
    desc: "命中一個生物時，可迫使其進行一次體質豁免（DC 為 8 ＋ 攻擊屬性調整值 ＋ 熟練加值），失敗則陷入倒地狀態。"
  },
  vex: {
    name: "侵擾",
    desc: "命中一個生物並造成傷害時，你在下個回合結束前對該目標進行的下一次攻擊檢定具有優勢。"
  }
};

export const ARMOR_TYPE_LABELS: Record<string, string> = {
  light: "輕甲（敏捷全加）",
  medium: "中甲（敏捷上限+2）",
  heavy: "重甲（無敏捷加值）",
  shield: "盾牌（AC+2）"
};

export const CONTAINER_DEFAULT_LIMITS: Record<
  string,
  { maxWeight: number; maxCount?: number; unitLabel: string }
> = {
  equipped: { maxWeight: 0, unitLabel: "穿戴中" },
  backpack: { maxWeight: 30, unitLabel: "容量 30 lb" },
  pouch: { maxWeight: 6, unitLabel: "容量 6 lb" },
  sack: { maxWeight: 30, unitLabel: "容量 30 lb" },
  quiver: { maxWeight: 6, maxCount: 20, unitLabel: "容量 20 支" },
  component_pouch: { maxWeight: 6, unitLabel: "容量 6 lb" },
  magic: { maxWeight: 0, unitLabel: "魔法收納" },
  other: { maxWeight: 0, unitLabel: "備用空間" }
};

export const INVENTORY_THEMES: Record<
  string,
  { bg: string; panel: string; text: string; border: string; accent: string; label: string }
> = {
  mirage: {
    bg: "#0f172a",
    panel: "#1e293b",
    text: "#f8fafc",
    border: "rgba(255, 255, 255, 0.1)",
    accent: "#bb99ff",
    label: "預設深色面板"
  },
  parchment: {
    bg: "#f4e4bc",
    panel: "#ebd5a0",
    text: "#3e2723",
    border: "rgba(120, 85, 58, 0.25)",
    accent: "#b45309",
    label: "羊皮紙卷"
  },
  vellum: {
    bg: "#fbf7ec",
    panel: "#f2ead5",
    text: "#2c1e16",
    border: "rgba(120, 85, 58, 0.2)",
    accent: "#9a3412",
    label: "象牙書頁"
  },
  leather: {
    bg: "#3b281e",
    panel: "#4d3529",
    text: "#f5e6cc",
    border: "rgba(245, 158, 11, 0.22)",
    accent: "#fbbf24",
    label: "行旅皮革"
  },
  arcane: {
    bg: "#1e1b4b",
    panel: "#2e2968",
    text: "#e0e7ff",
    border: "rgba(168, 85, 247, 0.25)",
    accent: "#c084fc",
    label: "奧術星輝"
  },
  emerald: {
    bg: "#132a20",
    panel: "#1c3d2f",
    text: "#dcfce7",
    border: "rgba(52, 211, 153, 0.22)",
    accent: "#34d399",
    label: "翠林行囊"
  },
  crimson: {
    bg: "#2a0e11",
    panel: "#3d161b",
    text: "#ffe4e6",
    border: "rgba(244, 63, 94, 0.25)",
    accent: "#fb7185",
    label: "赤紅戰記"
  },
  blueprint: {
    bg: "#13293d",
    panel: "#1b3b58",
    text: "#e0f2fe",
    border: "rgba(56, 189, 248, 0.25)",
    accent: "#38bdf8",
    label: "工匠藍圖"
  }
};
export const WEAPON_CATEGORIES: Record<string, { label: string; attackType: "melee" | "ranged" }> = {
  none: { label: "一般動作或非武器", attackType: "melee" },
  simple_melee: { label: "簡易近戰武器", attackType: "melee" },
  simple_ranged: { label: "簡易遠程武器", attackType: "ranged" },
  martial_melee: { label: "軍用近戰武器", attackType: "melee" },
  martial_ranged: { label: "軍用遠程武器", attackType: "ranged" }
};

export interface CombatMasteryInfo {
  id: string;
  name: string;
  subtitle: string;
  trigger: string;
  summary: string;
  weapons: string[];
  hasToppleSave?: boolean;
}

export const COMBAT_MASTERIES: Record<string, CombatMasteryInfo> = {
  none: {
    id: "none",
    name: "無專精",
    subtitle: "",
    trigger: "",
    summary: "",
    weapons: []
  },
  cleave: {
    id: "cleave",
    name: "順劈",
    subtitle: "近戰武裝專精",
    trigger: "近戰攻擊檢定命中一個生物，每回合限一次",
    summary: "可對位於第一個生物 5 呎內且同樣在攻擊距離內的第二個生物進行一次近戰攻擊檢定。若命中，承受該武器傷害，除非調整值為負否則不加屬性調整值。",
    weapons: ["巨斧", "長柄斧"]
  },
  graze: {
    id: "graze",
    name: "擦傷",
    subtitle: "近戰武裝專精",
    trigger: "攻擊檢定未命中生物",
    summary: "對該目標造成等同於該次攻擊檢定所使用屬性調整值的同類型傷害。",
    weapons: ["長柄刀", "巨劍"]
  },
  nick: {
    id: "nick",
    name: "劃割",
    subtitle: "輕型武器專精",
    trigger: "進行輕型屬性的額外攻擊，每回合限一次",
    summary: "在進行雙持輕型武器作戰時，將額外發動的攻擊次數直接併入主要攻擊動作內，不消耗附贈動作。",
    weapons: ["匕首", "輕型鐵鎚", "鐮刀", "彎刀"]
  },
  push: {
    id: "push",
    name: "推撞",
    subtitle: "衝擊武器專精",
    trigger: "命中大型或更小體型的生物",
    summary: "利用武器衝擊力重擊敵人，強迫目標直接沿直線遠離自己最多 10 呎距離。",
    weapons: ["巨木棒", "長柄長矛", "戰鎚", "重弩"]
  },
  sap: {
    id: "sap",
    name: "損耗",
    subtitle: "壓制武器專精",
    trigger: "命中生物",
    summary: "干擾對手的架勢，該目標在你下個回合開始前的下一次攻擊檢定具有劣勢。",
    weapons: ["硬頭槌", "短矛", "連枷", "長劍", "晨曦之星", "戰鎬"]
  },
  slow: {
    id: "slow",
    name: "緩速",
    subtitle: "牽制武器專精",
    trigger: "命中生物並造成傷害",
    summary: "削弱敵人的移動步伐，使其速度降低 10 呎，持續至你下個回合開始，多次命中不疊加。",
    weapons: ["木棒", "標槍", "輕弩", "投石索", "長鞭", "長弓", "滑膛槍"]
  },
  topple: {
    id: "topple",
    name: "摔絆",
    subtitle: "擊倒武器專精",
    trigger: "命中生物",
    summary: "強迫目標進行體質豁免，若失敗則該生物直接陷入倒地狀態。",
    weapons: ["長棍", "戰斧", "騎槍", "重錘", "三叉戟"],
    hasToppleSave: true
  },
  vex: {
    id: "vex",
    name: "干擾",
    subtitle: "連段武器專精",
    trigger: "命中生物並造成傷害",
    summary: "使你在下個回合結束前對該生物進行的下一次攻擊檢定具有優勢。",
    weapons: ["手斧", "飛鏢", "短弓", "刺劍", "短劍", "吹箭", "手弩", "手槍"]
  }
};

export const BONUS_TARGET_LABELS: Record<string, string> = {
  melee_hit: "近戰攻擊命中",
  ranged_hit: "遠程攻擊命中",
  all_hit: "所有攻擊命中",
  melee_damage: "近戰攻擊傷害",
  ranged_damage: "遠程攻擊傷害",
  all_damage: "所有攻擊傷害",
  ac: "護甲等級",
  initiative: "先攻檢定",
  speed: "移動速度呎數",
  darkvision: "黑暗視覺呎數",
  all_saves: "所有豁免檢定",
  str_save: "力量豁免",
  dex_save: "敏捷豁免",
  con_save: "體質豁免",
  int_save: "智力豁免",
  wis_save: "感知豁免",
  cha_save: "魅力豁免",
  all_skills: "所有技能檢定",
  skill: "指定技能檢定"
};

// Official 15 conditions from 2024 Player's Handbook
export const CONDITIONS_2024: Record<string, string> = {
  blinded: "目盲",
  charmed: "魅惑",
  deafened: "耳聾",
  exhaustion: "力竭",
  frightened: "恐慌",
  grappled: "受擒",
  incapacitated: "失能",
  invisible: "隱形",
  paralyzed: "麻痺",
  petrified: "石化",
  poisoned: "中毒",
  prone: "倒地",
  restrained: "束縛",
  stunned: "震懾",
  unconscious: "昏迷"
};

export interface QuickActionTemplate {
  id: string;
  group: "weapons" | "feats" | "classes";
  name: string;
  subtitle: string;
  preset: Record<string, any>;
}

// Built-in 2024 rules templates for rapid character setup
export const QUICK_BROWSE_TEMPLATES: QuickActionTemplate[] = [
  // Standard 2024 Weapons
  {
    id: "tpl-longsword",
    group: "weapons",
    name: "長劍",
    subtitle: "軍用近戰 • 1d8 揮砍 • 損耗",
    preset: {
      name: "長劍",
      type: "action",
      tag: "武器攻擊",
      weaponCategory: "martial_melee",
      attackType: "melee",
      weaponStat: "str",
      isProficient: true,
      addModToDamage: true,
      hasHit: true,
      hasDamage: true,
      damageDice: "1d8",
      damageType: "slashing",
      weaponMastery: "sap",
      description: "軍用近戰武器，具備多用 1d10 特性。命中生物時觸發損耗專精，使目標下一次攻擊檢定具有劣勢。"
    }
  },
  {
    id: "tpl-greatsword",
    group: "weapons",
    name: "巨劍",
    subtitle: "軍用近戰 • 2d6 揮砍 • 擦傷",
    preset: {
      name: "巨劍",
      type: "action",
      tag: "武器攻擊",
      weaponCategory: "martial_melee",
      attackType: "melee",
      weaponStat: "str",
      isProficient: true,
      addModToDamage: true,
      hasHit: true,
      hasDamage: true,
      damageDice: "2d6",
      damageType: "slashing",
      weaponMastery: "graze",
      description: "軍用近戰武器，重型、雙手。未命中生物時觸發擦傷專精，仍造成等同於力量調整值的揮砍傷害。"
    }
  },
  {
    id: "tpl-rapier",
    group: "weapons",
    name: "刺劍",
    subtitle: "軍用近戰 • 1d8 穿刺 • 干擾",
    preset: {
      name: "刺劍",
      type: "action",
      tag: "武器攻擊",
      weaponCategory: "martial_melee",
      attackType: "melee",
      weaponStat: "finesse",
      isProficient: true,
      addModToDamage: true,
      hasHit: true,
      hasDamage: true,
      damageDice: "1d8",
      damageType: "piercing",
      weaponMastery: "vex",
      description: "軍用近戰武器，靈巧。命中並造成傷害時觸發干擾專精，下一次對該目標的攻擊檢定具有優勢。"
    }
  },
  {
    id: "tpl-dagger",
    group: "weapons",
    name: "匕首",
    subtitle: "簡易近戰 • 1d4 穿刺 • 劃割",
    preset: {
      name: "匕首",
      type: "action",
      tag: "武器攻擊",
      weaponCategory: "simple_melee",
      attackType: "melee",
      weaponStat: "finesse",
      isProficient: true,
      addModToDamage: true,
      hasHit: true,
      hasDamage: true,
      damageDice: "1d4",
      damageType: "piercing",
      weaponMastery: "nick",
      description: "簡易近戰武器，靈巧、輕型、投擲 20/60 呎。雙持輕型武器時觸發劃割專精，額外攻擊併入主要動作。"
    }
  },
  {
    id: "tpl-longbow",
    group: "weapons",
    name: "長弓",
    subtitle: "軍用遠程 • 1d8 穿刺 • 緩速",
    preset: {
      name: "長弓",
      type: "action",
      tag: "武器攻擊",
      weaponCategory: "martial_ranged",
      attackType: "ranged",
      weaponStat: "dex",
      isProficient: true,
      addModToDamage: true,
      hasHit: true,
      hasDamage: true,
      damageDice: "1d8",
      damageType: "piercing",
      weaponMastery: "slow",
      description: "軍用遠程武器，彈藥射程 150/600 呎、重型、雙手。命中並造成傷害時觸發緩速專精，使目標速度降低 10 呎。"
    }
  },
  {
    id: "tpl-shortbow",
    group: "weapons",
    name: "短弓",
    subtitle: "簡易遠程 • 1d6 穿刺 • 干擾",
    preset: {
      name: "短弓",
      type: "action",
      tag: "武器攻擊",
      weaponCategory: "simple_ranged",
      attackType: "ranged",
      weaponStat: "dex",
      isProficient: true,
      addModToDamage: true,
      hasHit: true,
      hasDamage: true,
      damageDice: "1d6",
      damageType: "piercing",
      weaponMastery: "vex",
      description: "簡易遠程武器，彈藥射程 80/320 呎、雙手。命中並造成傷害時觸發干擾專精，下一次對該目標攻擊具有優勢。"
    }
  },
  {
    id: "tpl-warhammer",
    group: "weapons",
    name: "戰鎚",
    subtitle: "軍用近戰 • 1d8 鈍擊 • 推撞",
    preset: {
      name: "戰鎚",
      type: "action",
      tag: "武器攻擊",
      weaponCategory: "martial_melee",
      attackType: "melee",
      weaponStat: "str",
      isProficient: true,
      addModToDamage: true,
      hasHit: true,
      hasDamage: true,
      damageDice: "1d8",
      damageType: "bludgeoning",
      weaponMastery: "push",
      description: "軍用近戰武器，多用 1d10。命中大型或更小生物時觸發推撞專精，將目標直線推離最多 10 呎。"
    }
  },
  {
    id: "tpl-quarterstaff",
    group: "weapons",
    name: "長棍",
    subtitle: "簡易近戰 • 1d6 鈍擊 • 摔絆",
    preset: {
      name: "長棍",
      type: "action",
      tag: "武器攻擊",
      weaponCategory: "simple_melee",
      attackType: "melee",
      weaponStat: "str",
      isProficient: true,
      addModToDamage: true,
      hasHit: true,
      hasDamage: true,
      damageDice: "1d6",
      damageType: "bludgeoning",
      weaponMastery: "topple",
      description: "簡易近戰武器，多用 1d8。命中生物時觸發摔絆專精，迫使目標進行體質豁免，失敗則陷入倒地狀態。"
    }
  },

  // Fighting Styles & Feats
  {
    id: "tpl-fs-archery",
    group: "feats",
    name: "箭術戰鬥風格",
    subtitle: "常駐特性 • 遠程攻擊命中 +2",
    preset: {
      name: "箭術戰鬥風格",
      type: "feature",
      tag: "專長與特性",
      hasHit: false,
      hasDamage: false,
      isPassiveActive: true,
      passiveBonuses: [{ id: "pb-archery", target: "ranged_hit", value: 2 }],
      description: "你使用遠程武器進行的攻擊檢定獲得 +2 加值。"
    }
  },
  {
    id: "tpl-fs-dueling",
    group: "feats",
    name: "決鬥戰鬥風格",
    subtitle: "常駐特性 • 近戰武器傷害 +2",
    preset: {
      name: "決鬥戰鬥風格",
      type: "feature",
      tag: "專長與特性",
      hasHit: false,
      hasDamage: false,
      isPassiveActive: true,
      passiveBonuses: [{ id: "pb-dueling", target: "melee_damage", value: 2 }],
      description: "當你單手握持一把近戰武器且未持用其他武器時，你以該武器進行的傷害擲骰獲得 +2 加值。"
    }
  },
  {
    id: "tpl-fs-defense",
    group: "feats",
    name: "防禦戰鬥風格",
    subtitle: "常駐特性 • 護甲等級 +1",
    preset: {
      name: "防禦戰鬥風格",
      type: "feature",
      tag: "專長與特性",
      hasHit: false,
      hasDamage: false,
      isPassiveActive: true,
      passiveBonuses: [{ id: "pb-defense", target: "ac", value: 1 }],
      description: "當你穿著輕甲、中甲或重甲時，你的護甲等級獲得 +1 加值。"
    }
  },
  {
    id: "tpl-feat-alert",
    group: "feats",
    name: "警覺專長",
    subtitle: "起源專長 • 先攻檢定獲得熟練加值",
    preset: {
      name: "警覺專長",
      type: "feature",
      tag: "專長與特性",
      hasHit: false,
      hasDamage: false,
      isPassiveActive: true,
      passiveBonuses: [{ id: "pb-alert", target: "initiative", value: 2 }],
      description: "你在先攻檢定中加上熟練加值，且在先攻擲骰後可與一名自願的盟友交換先攻順序。"
    }
  },
  {
    id: "tpl-feat-healer",
    group: "feats",
    name: "戰地醫療包照護",
    subtitle: "起源專長 • 選擇目標恢復生命值",
    preset: {
      name: "戰地醫療包照護",
      type: "action",
      tag: "專長與特性",
      hasHit: false,
      hasDamage: true,
      weaponStat: "none",
      addModToDamage: false,
      damageDice: "1d6",
      flatBonus: 2,
      bonusTarget: "both",
      targetEffect: "heal",
      description: "以一個操作動作消耗醫療包照護 5 呎內的生物，該生物可消耗一枚生命骰並恢復等同於骰值加上你熟練加值的生命值。"
    }
  },

  // Class Features & Universal Form Switches
  {
    id: "tpl-barb-rage",
    group: "classes",
    name: "野蠻人狂暴",
    subtitle: "附贈動作 • 型態切換 • 近戰傷害 +2",
    preset: {
      name: "野蠻人狂暴",
      type: "bonus_action",
      tag: "職業能力",
      hasHit: false,
      hasDamage: false,
      hasRestTracker: true,
      restType: "long",
      hasFormSwitch: true,
      isFormActive: false,
      passiveBonuses: [{ id: "pb-rage", target: "melee_damage", value: 2 }],
      formConfig: {
        formName: "狂暴狀態",
        tempHp: 0,
        acMode: "none",
        acValue: 0
      },
      description: "以附贈動作進入狂暴。啟動期間獲得鈍擊、穿刺與揮砍傷害抗性，力量檢定與力量豁免具有優勢，且力量近戰攻擊獲得狂暴傷害加值。"
    }
  },
  {
    id: "tpl-druid-bear",
    group: "classes",
    name: "荒野形態：棕熊",
    subtitle: "附贈動作 • 變身切換 • AC 11 • 臨時生命 34",
    preset: {
      name: "荒野形態：棕熊",
      type: "bonus_action",
      tag: "職業能力",
      hasHit: true,
      hasDamage: true,
      weaponStat: "str",
      isProficient: true,
      addModToDamage: true,
      damageDice: "2d6",
      damageType: "slashing",
      hasRestTracker: true,
      restType: "short",
      hasFormSwitch: true,
      isFormActive: false,
      formConfig: {
        formName: "棕熊型態",
        tempHp: 34,
        acMode: "override",
        acValue: 11,
        overrideStr: 19,
        overrideDex: 10,
        overrideCon: 16
      },
      description: "變身為大型棕熊，保留智力、感知與魅力，覆蓋力量 19、敏捷 10、體質 16 與 AC 11，並獲得臨時生命值。爪擊造成 2d6 揮砍傷害。"
    }
  },
  {
    id: "tpl-fighter-wind",
    group: "classes",
    name: "戰士回氣",
    subtitle: "附贈動作 • 自我恢復 1d10 生命值",
    preset: {
      name: "戰士回氣",
      type: "bonus_action",
      tag: "職業能力",
      hasHit: false,
      hasDamage: true,
      weaponStat: "none",
      addModToDamage: false,
      damageDice: "1d10",
      flatBonus: 1,
      bonusTarget: "both",
      targetEffect: "heal",
      hasRestTracker: true,
      restType: "short",
      description: "在你的回合中以附贈動作重振精神，恢復等同於 1d10 加上戰士等級的生命值。"
    }
  },
  {
    id: "tpl-paladin-hands",
    group: "classes",
    name: "聖武士聖療",
    subtitle: "附贈動作 • 選擇目標恢復生命值",
    preset: {
      name: "聖武士聖療",
      type: "bonus_action",
      tag: "職業能力",
      hasHit: false,
      hasDamage: true,
      weaponStat: "none",
      addModToDamage: false,
      damageDice: "1d6",
      flatBonus: 0,
      bonusTarget: "both",
      targetEffect: "heal",
      hasRestTracker: true,
      restType: "long",
      description: "你的祝福之觸可治療傷口。從聖療池中消耗點數為觸及內的生物恢復等量生命值，或消耗 5 點解除中毒狀態。"
    }
  },
  {
    id: "tpl-rogue-sneak",
    group: "classes",
    name: "遊蕩者偷襲",
    subtitle: "特性 • 額外精準傷害骰",
    preset: {
      name: "遊蕩者偷襲",
      type: "feature",
      tag: "職業能力",
      hasHit: false,
      hasDamage: true,
      weaponStat: "none",
      addModToDamage: false,
      damageDice: "1d6",
      damageType: "piercing",
      description: "每回合一次，當你使用靈巧或遠程武器命中具有優勢的目標，或目標 5 呎內有未失能的盟友時，可額外造成偷襲傷害。"
    }
  },
  {
    id: "tpl-bard-inspire",
    group: "classes",
    name: "吟遊詩人激勵",
    subtitle: "附贈動作 • 賦予隊友激勵骰",
    preset: {
      name: "吟遊詩人激勵",
      type: "bonus_action",
      tag: "職業能力",
      hasHit: false,
      hasDamage: true,
      weaponStat: "none",
      addModToDamage: false,
      damageDice: "1d6",
      targetEffect: "temp_hp",
      hasRestTracker: true,
      restType: "short",
      description: "以附贈動作激勵 60 呎內能聽到或看到你的生物，使其獲得一枚吟遊激勵骰，可用於屬性檢定、攻擊檢定或豁免檢定。"
    }
  }
];

export function parseItemToActionSuggestions(name: string, desc: string = "") {
  const combined = `${name} ${desc}`;
  const suggestions: {
    weaponCategory: "none" | "simple_melee" | "simple_ranged" | "martial_melee" | "martial_ranged";
    attackType: "melee" | "ranged";
    weaponStat: "str" | "dex" | "finesse" | "none";
    damageDice: string;
    damageType: string;
    weaponMastery: string;
    weaponRange: string;
    flatBonus: number;
    hasHit: boolean;
    hasDamage: boolean;
    targetEffect: "none" | "heal" | "temp_hp" | "damage";
    notes: string[];
  } = {
    weaponCategory: "none",
    attackType: "melee",
    weaponStat: "str",
    damageDice: "",
    damageType: "none",
    weaponMastery: "none",
    weaponRange: "",
    flatBonus: 0,
    hasHit: false,
    hasDamage: false,
    targetEffect: "none",
    notes: []
  };

  if (combined.includes("軍用遠程")) {
    suggestions.weaponCategory = "martial_ranged";
    suggestions.attackType = "ranged";
    suggestions.weaponStat = "dex";
    suggestions.hasHit = true;
    suggestions.hasDamage = true;
    suggestions.notes.push("自動識別為軍用遠程武器");
  } else if (combined.includes("簡易遠程")) {
    suggestions.weaponCategory = "simple_ranged";
    suggestions.attackType = "ranged";
    suggestions.weaponStat = "dex";
    suggestions.hasHit = true;
    suggestions.hasDamage = true;
    suggestions.notes.push("自動識別為簡易遠程武器");
  } else if (combined.includes("軍用近戰")) {
    suggestions.weaponCategory = "martial_melee";
    suggestions.attackType = "melee";
    suggestions.weaponStat = "str";
    suggestions.hasHit = true;
    suggestions.hasDamage = true;
    suggestions.notes.push("自動識別為軍用近戰武器");
  } else if (combined.includes("簡易近戰")) {
    suggestions.weaponCategory = "simple_melee";
    suggestions.attackType = "melee";
    suggestions.weaponStat = "str";
    suggestions.hasHit = true;
    suggestions.hasDamage = true;
    suggestions.notes.push("自動識別為簡易近戰武器");
  }

  if (combined.includes("靈巧")) {
    suggestions.weaponStat = "finesse";
    suggestions.hasHit = true;
    suggestions.hasDamage = true;
    suggestions.notes.push("偵測到靈巧特性，自動選取力量與敏捷較高者");
  }

  const diceMatch = combined.match(/(\d+d\d+)/i);
  if (diceMatch) {
    suggestions.damageDice = diceMatch[1].toLowerCase();
    suggestions.hasDamage = true;
  }

  const bonusMatch = combined.match(/[＋+](\d+)/);
  if (bonusMatch) {
    suggestions.flatBonus = parseInt(bonusMatch[1], 10) || 0;
  }

  const typeMap: Record<string, string> = {
    穿刺: "piercing",
    揮砍: "slashing",
    劈砍: "slashing",
    鈍擊: "bludgeoning",
    火焰: "fire",
    寒冷: "cold",
    閃電: "lightning",
    強酸: "acid",
    毒素: "poison",
    死靈: "necrotic",
    光耀: "radiant",
    力場: "force",
    心靈: "psychic",
    雷鳴: "thunder"
  };
  for (const [zh, en] of Object.entries(typeMap)) {
    if (combined.includes(zh)) {
      suggestions.damageType = en;
      suggestions.hasHit = true;
      suggestions.hasDamage = true;
      break;
    }
  }

  const rangeMatch = combined.match(/(\d+\s*\/\s*\d+\s*呎|\d+\s*呎)/);
  if (rangeMatch) {
    suggestions.weaponRange = rangeMatch[1];
  }

  for (const [mKey, mInfo] of Object.entries(COMBAT_MASTERIES)) {
    if (mKey === "none") continue;
    if (
      combined.includes(`專精：${mInfo.name}`) ||
      combined.includes(`專精:${mInfo.name}`) ||
      mInfo.weapons.some(w => name.includes(w))
    ) {
      suggestions.weaponMastery = mKey;
      suggestions.hasHit = true;
      suggestions.hasDamage = true;
      suggestions.notes.push(`匹配戰鬥專精：${mInfo.name}`);
      break;
    }
  }

  if (combined.includes("治療") || combined.includes("恢復生命")) {
    suggestions.targetEffect = "heal";
    suggestions.hasHit = false;
    suggestions.hasDamage = true;
    suggestions.weaponStat = "none";
    suggestions.notes.push("自動啟用治療多選目標模式");
  } else if (combined.includes("臨時生命")) {
    suggestions.targetEffect = "temp_hp";
    suggestions.hasHit = false;
    suggestions.hasDamage = true;
    suggestions.weaponStat = "none";
    suggestions.notes.push("自動啟用臨時生命目標模式");
  }

  return suggestions;
}
export const SPELL_SCHOOLS: Record<string, string> = {
  none: "無學派",
  abjuration: "防護",
  conjuration: "咒法",
  divination: "預言",
  enchantment: "附魔",
  evocation: "塑能",
  illusion: "幻術",
  necromancy: "死靈",
  transmutation: "變化"
};

export const AOE_SHAPES: Record<string, string> = {
  none: "單體或無範圍",
  sphere: "球體",
  cone: "錐形",
  line: "直線",
  cube: "立方體",
  cylinder: "柱體",
  emanation: "靈光擴散"
};

export const SPELL_CASTING_TIME_LABELS: Record<string, string> = {
  action: "主要動作",
  bonus_action: "附贈動作",
  reaction: "反應動作",
  "1 minute": "1 分鐘",
  "10 minutes": "10 分鐘",
  "1 hour": "1 小時"
};

// Parse scroll or magic item description into suggested spell fields
export function parseItemToSpellSuggestions(name: string, desc: string = "") {
  const combined = `${name} ${desc}`;
  const notes: string[] = [];
  const result: {
    level: number;
    castingTime: string;
    range: string;
    damageDice: string;
    damageType: string;
    hasHit: boolean;
    hasDamage: boolean;
    isHealing: boolean;
    hasSaveDc: boolean;
    saveAbility: "str" | "dex" | "con" | "int" | "wis" | "cha";
    isConcentration: boolean;
    isRitual: boolean;
    notes: string[];
  } = {
    level: 1,
    castingTime: "action",
    range: "",
    damageDice: "",
    damageType: "none",
    hasHit: false,
    hasDamage: false,
    isHealing: false,
    hasSaveDc: false,
    saveAbility: "dex",
    isConcentration: false,
    isRitual: false,
    notes
  };

  if (combined.includes("戲法")) {
    result.level = 0;
  } else {
    const lvlMatch = combined.match(/([1-9])\s*環/);
    if (lvlMatch) result.level = parseInt(lvlMatch[1], 10);
  }

  if (combined.includes("附贈動作")) result.castingTime = "bonus_action";
  else if (combined.includes("反應")) result.castingTime = "reaction";
  else if (combined.includes("10 分鐘") || combined.includes("10分鐘")) result.castingTime = "10 minutes";
  else if (combined.includes("1 分鐘") || combined.includes("1分鐘")) result.castingTime = "1 minute";
  else if (combined.includes("1 小時") || combined.includes("1小時")) result.castingTime = "1 hour";

  if (combined.includes("專注")) {
    result.isConcentration = true;
    notes.push("偵測為專注法術");
  }
  if (combined.includes("儀式")) {
    result.isRitual = true;
    notes.push("偵測支援儀式施法");
  }

  const rangeMatch = combined.match(/(\d+\s*呎|觸及|自身)/);
  if (rangeMatch) result.range = rangeMatch[1];

  const diceMatch = combined.match(/(\d+d\d+)/i);
  if (diceMatch) {
    result.damageDice = diceMatch[1].toLowerCase();
    result.hasDamage = true;
  }

  if (combined.includes("法術攻擊") || combined.includes("遠程攻擊") || combined.includes("近戰攻擊")) {
    result.hasHit = true;
  }

  if (combined.includes("治療") || combined.includes("恢復生命")) {
    result.isHealing = true;
    result.hasDamage = true;
    notes.push("偵測為治療類法術");
  }

  const saveMap: Record<string, "str" | "dex" | "con" | "int" | "wis" | "cha"> = {
    力量豁免: "str",
    敏捷豁免: "dex",
    體質豁免: "con",
    智力豁免: "int",
    感知豁免: "wis",
    魅力豁免: "cha"
  };
  for (const [zh, ab] of Object.entries(saveMap)) {
    if (combined.includes(zh)) {
      result.hasSaveDc = true;
      result.saveAbility = ab;
      notes.push(`偵測目標需進行${zh}`);
      break;
    }
  }

  const typeMap: Record<string, string> = {
    火焰: "fire",
    寒冷: "cold",
    閃電: "lightning",
    強酸: "acid",
    毒素: "poison",
    死靈: "necrotic",
    光耀: "radiant",
    力場: "force",
    心靈: "psychic",
    雷鳴: "thunder",
    穿刺: "piercing",
    揮砍: "slashing",
    鈍擊: "bludgeoning"
  };
  for (const [zh, en] of Object.entries(typeMap)) {
    if (combined.includes(zh)) {
      result.damageType = en;
      break;
    }
  }

  return result;
}
export const CREATURE_SIZE_LABELS: Record<string, string> = {
  tiny: "微型",
  small: "小型",
  medium: "中型",
  large: "大型",
  huge: "巨型",
  gargantuan: "超巨型"
};

export const CREATURE_SIZE_ORDER = [
  "tiny",
  "small",
  "medium",
  "large",
  "huge",
  "gargantuan"
] as const;

export const CREATURE_SIZE_CARRY_MULT: Record<string, number> = {
  tiny: 0.5,
  small: 1,
  medium: 1,
  large: 2,
  huge: 4,
  gargantuan: 8
};

export interface SpeciesPreset {
  id: string;
  name: string;
  size: "small" | "medium";
  walkSpeed: number;
  darkvision: number;
  powerfulBuild?: boolean;
  languages: string;
  resistances?: string[];
}

export const SPECIES_PRESETS: SpeciesPreset[] = [
  { id: "human", name: "人類", size: "medium", walkSpeed: 30, darkvision: 0, languages: "通用語" },
  { id: "elf", name: "精靈", size: "medium", walkSpeed: 30, darkvision: 60, languages: "通用語、精靈語" },
  { id: "dwarf", name: "矮人", size: "medium", walkSpeed: 30, darkvision: 120, languages: "通用語、矮人語", resistances: ["poison"] },
  { id: "halfling", name: "半身人", size: "small", walkSpeed: 30, darkvision: 0, languages: "通用語、半身人語" },
  { id: "dragonborn", name: "龍裔", size: "medium", walkSpeed: 30, darkvision: 60, languages: "通用語、龍語" },
  { id: "gnome", name: "侏儒", size: "small", walkSpeed: 30, darkvision: 60, languages: "通用語、侏儒語" },
  { id: "goliath", name: "歌利亞", size: "medium", walkSpeed: 35, darkvision: 0, powerfulBuild: true, languages: "通用語、巨人語" },
  { id: "orc", name: "獸人", size: "medium", walkSpeed: 30, darkvision: 120, languages: "通用語、獸人語" },
  { id: "tiefling", name: "提夫林", size: "medium", walkSpeed: 30, darkvision: 60, languages: "通用語、煉獄語", resistances: ["fire"] },
  { id: "aasimar", name: "阿斯莫", size: "medium", walkSpeed: 30, darkvision: 60, languages: "通用語、天界語", resistances: ["necrotic", "radiant"] }
];

export const WEAPON_PROF_OPTIONS = [
  { id: "simple_melee", label: "簡易近戰" },
  { id: "simple_ranged", label: "簡易遠程" },
  { id: "martial_melee", label: "軍用近戰" },
  { id: "martial_ranged", label: "軍用遠程" }
];

export const ARMOR_PROF_OPTIONS = [
  { id: "light", label: "輕甲" },
  { id: "medium", label: "中甲" },
  { id: "heavy", label: "重甲" },
  { id: "shield", label: "盾牌" }
];

export interface ToolProficiencyOption {
  id: string;
  label: string;
  ability: "str" | "dex" | "con" | "int" | "wis" | "cha";
  linkedSkills: string[];
}

export const TOOL_PROF_OPTIONS: ToolProficiencyOption[] = [
  { id: "thieves_tools", label: "盜賊工具", ability: "dex", linkedSkills: ["sleightOfHand", "investigation"] },
  { id: "herbalism_kit", label: "草藥工具", ability: "int", linkedSkills: ["medicine", "nature"] },
  { id: "alchemist_supplies", label: "煉金工具", ability: "int", linkedSkills: ["arcana", "investigation"] },
  { id: "smith_tools", label: "鐵匠工具", ability: "str", linkedSkills: ["athletics", "history"] },
  { id: "disguise_kit", label: "易容工具", ability: "cha", linkedSkills: ["deception", "performance"] },
  { id: "poisoner_kit", label: "毒藥工具", ability: "int", linkedSkills: ["nature", "medicine"] },
  { id: "tinker_tools", label: "修補工具", ability: "dex", linkedSkills: ["investigation"] },
  { id: "navigator_tools", label: "航海工具", ability: "wis", linkedSkills: ["survival"] },
  { id: "musical_instrument", label: "樂器", ability: "cha", linkedSkills: ["performance"] },
  { id: "gaming_set", label: "博弈組", ability: "wis", linkedSkills: ["insight"] },
  { id: "calligrapher_supplies", label: "書法工具", ability: "dex", linkedSkills: ["arcana", "history"] },
  { id: "woodcarver_tools", label: "木雕工具", ability: "dex", linkedSkills: ["nature"] }
];

// Calculate carrying capacity multiplier from creature size and powerful build
export function getCarryCapacityMultiplier(size?: string, powerfulBuild?: boolean): number {
  const baseIdx = Math.max(
    0,
    CREATURE_SIZE_ORDER.indexOf((size || "medium") as (typeof CREATURE_SIZE_ORDER)[number])
  );
  const effectiveIdx = powerfulBuild
    ? Math.min(CREATURE_SIZE_ORDER.length - 1, baseIdx + 1)
    : baseIdx;
  const effectiveSize = CREATURE_SIZE_ORDER[effectiveIdx] || "medium";
  return CREATURE_SIZE_CARRY_MULT[effectiveSize] ?? 1;
}

// Determine whether a character is proficient with a given weapon category or specific weapon name
export function checkWeaponProficiency(
  traits: {
    proficienciesConfigured?: boolean;
    weaponProficiencies?: string[];
    customWeaponProficiencies?: string;
    proficiencies?: string;
  } | undefined,
  weaponCategory?: string,
  weaponName?: string
): boolean | null {
  if (!traits) return null;
  const hasStructured =
    Boolean(traits.proficienciesConfigured) ||
    (Array.isArray(traits.weaponProficiencies) && traits.weaponProficiencies.length > 0) ||
    Boolean((traits.customWeaponProficiencies || "").trim());

  if (!hasStructured) return null;

  const list = traits.weaponProficiencies || [];
  if (weaponCategory && weaponCategory !== "none" && list.includes(weaponCategory)) {
    return true;
  }

  const customTokens = (traits.customWeaponProficiencies || "")
    .split(/[、,，\n]+/)
    .map(s => s.trim().toLowerCase())
    .filter(Boolean);
  const lowerName = (weaponName || "").trim().toLowerCase();
  if (lowerName && customTokens.some(tok => lowerName.includes(tok) || tok.includes(lowerName))) {
    return true;
  }

  if (weaponCategory && weaponCategory !== "none") {
    return false;
  }
  return null;
}

// Inspect equipped armor and shields for proficiency, strength requirement, and stealth penalties
export function evaluateEquippedArmorStatus(
  inventory: Array<{
    category?: string;
    itemType?: string;
    armorType?: string;
    baseAc?: number;
    strRequirement?: number;
    stealthDisadvantage?: boolean;
    name?: string;
  }> = [],
  traits: {
    proficienciesConfigured?: boolean;
    armorProficiencies?: string[];
  } | undefined,
  effectiveStr: number
): {
  unproficientItems: string[];
  underStrItems: string[];
  stealthDisadvantage: boolean;
  speedPenalty: number;
} {
  const equipped = inventory.filter(i => i.category === "equipped");
  const unproficientItems: string[] = [];
  const underStrItems: string[] = [];
  let stealthDisadvantage = false;
  let speedPenalty = 0;

  const checkArmorProf = Boolean(traits?.proficienciesConfigured);
  const armorProfs = traits?.armorProficiencies || [];

  for (const item of equipped) {
    const isShield = item.itemType === "shield" || item.armorType === "shield";
    const isArmor =
      item.itemType === "armor" || (!isShield && Boolean(item.baseAc) && Boolean(item.armorType));
    if (!isArmor && !isShield) continue;

    if (item.stealthDisadvantage) {
      stealthDisadvantage = true;
    }

    if (Number(item.strRequirement) > 0 && effectiveStr < Number(item.strRequirement)) {
      underStrItems.push(item.name || "重甲");
      speedPenalty = Math.max(speedPenalty, 10);
    }

    if (checkArmorProf) {
      const needed = isShield ? "shield" : item.armorType || "light";
      if (!armorProfs.includes(needed)) {
        unproficientItems.push(item.name || (isShield ? "盾牌" : "護甲"));
      }
    }
  }

  return {
    unproficientItems,
    underStrItems,
    stealthDisadvantage,
    speedPenalty
  };
}