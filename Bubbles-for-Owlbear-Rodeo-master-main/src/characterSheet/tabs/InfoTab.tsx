import { useState, useMemo } from "react";
import OBR, { Item } from "@owlbear-rodeo/sdk";
import { useTokenState, useTokenDispatch } from "../TokenContext";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectGroup, SelectLabel, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { PlusIcon, ChevronDownIcon, TokensIcon, DoubleArrowUpIcon, SunIcon, HeartIcon } from "@radix-ui/react-icons";
import { cn } from "@/lib/utils";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, DragEndEvent } from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, rectSortingStrategy } from '@dnd-kit/sortable';
import { playClickSound, playLevelUpSound, SortableJournalCard, HeaderNumericInput, SortableTrackerItem, JOURNAL_TAGS, THEME_COLORS, TRACKER_ICONS, INVENTORY_CATEGORIES } from "../SheetComponents";
import { getPluginId, PLUGIN_METADATA_ID } from "@/getPluginId";
import { LEVEL_METADATA_ID } from "@/metadataHelpers/itemMetadataIds";
import { XP_THRESHOLDS } from "@/constants/dndSettings";
import { rollDice } from "../diceLink";
import { getAbilityModifier } from "@/dndCalculations";
import { getMergedArray } from "@/metadataHelpers/metadataHelpers";

export interface Tracker {
  id: string;
  name: string;
  max: number;
  current: number;
  trackerType: string;
  color?: string;
  icon?: string;
  linkedItemId?: string;
  restType?: "short" | "long" | "none";
  description?: string;
}

export interface JournalCard {
  id: string;
  title: string;
  content: string;
  color: string;
  tag?: string;
  createdAt?: number;
}

const TRACKER_TEMPLATES = [
  { id: "custom", name: "自訂資源", max: 3, trackerType: "dots", color: "amber", icon: "circle", restType: "short", description: "" },
  { id: "sup_dice", name: "卓越骰", max: 4, trackerType: "dots", color: "amber", icon: "sword", restType: "short", description: "短休或長休後恢復所有消耗的卓越骰。" },
  { id: "sorc_points", name: "術法點", max: 2, trackerType: "dots", color: "purple", icon: "star", restType: "long", description: "長休後恢復所有的術法點。" },
  { id: "ki", name: "真氣", max: 2, trackerType: "dots", color: "emerald", icon: "droplet", restType: "short", description: "短休或長休後恢復所有真氣。休息期間必須至少冥想 30 分鐘。" },
  { id: "rage", name: "狂暴", max: 2, trackerType: "dots", color: "red", icon: "flame", restType: "long", description: "長休後恢復所有狂暴次數。" },
  { id: "rations", name: "口糧", max: 10, trackerType: "number", color: "amber", icon: "circle", restType: "none", description: "一天需要消耗一份口糧與水。" },
  { id: "ammo", name: "彈藥", max: 20, trackerType: "number", color: "slate", icon: "bolt", restType: "none", description: "戰鬥結束後可以花費一分鐘尋回消耗掉的彈藥的一半。" },
];

const INSPIRATION_TABLES: Record<string, string[]> = {
  camp: [
    "你正專注保養自己的裝備或手頭的小物件。有位同伴走向你時，你會主動挑起什麼樣的話題，還是靜待對方開口？",
    "今晚的營火讓你想起過去某個溫暖或艱難的夜晚。你會選擇將這段經歷分享給身邊的人，還是默默放在心裡？",
    "你注意到某位隊友今晚顯得特別安靜或心事重重。你會用什麼方式表達關心，或者刻意給予對方獨處的空間？",
    "圍坐在營火旁時，大家聊起了冒險結束後的打算。你的角色內心最渴望的是回歸平靜、追逐更高榮譽，還是別無退路？",
    "烹煮晚餐或分配乾糧時，你展現了什麼樣的飲食偏好或故鄉習慣？這是否引發了隊友之間的好奇與討論？",
    "你在輪流守夜時找了個機會與同班守夜的夥伴交談。在寂靜的深夜裡，你最想向對方確認哪件事？",
    "今天的遭遇讓隊伍產生了些許意見分歧。在放鬆下來的營地中，你打算如何化解這份尷尬，或是堅持自己的立場？",
    "你拿出一件隨身攜帶的小樂器、遊戲牌或雕刻工具。你是在自娛自樂，還是熱情邀請大家一同參與？",
    "望著夜空中的星辰或異象，你向同伴提起了某個古老的傳說或信仰觀點。這反映了你對命運抱持著怎樣的態度？",
    "你在營地附近巡視時發現了微小的自然異樣。回到火堆旁，你如何向大家描述這份隱約的擔憂？",
    "隊伍剛經歷了一場苦戰，大家各自處理傷口。你會主動去遞上一碗熱湯、包紮傷口，還是默默確認防線？",
    "你決定向一位過去互動較少的隊友請教一項技能或知識。促使你邁出這一步的真正原因是什麼？",
    "當大家談論起某個共同的強敵時，你表現出的是冷靜分析、激昂鬥志，還是一絲難以察覺的猶豫？",
    "你在火堆旁整理背包，不小心掉出了一件具有特殊意義的物品。面對隊友好奇的目光，你如何回應？",
    "營地周遭的氣候變得嚴苛，大家都在忍受寒冷或悶熱。你會用抱怨宣洩壓力，還是用幽默來提振隊伍士氣？",
    "聊到彼此的家鄉與出身時，你描述中的故鄉是一個充滿溫暖的回憶之地，還是一個你想極力逃離的牢籠？",
    "你注意到某位隊友身上帶有神秘的施法材料或特殊徽記。你會帶著什麼樣的態度去探詢背後的故事？",
    "大家開始分享各自聽過最荒謬或最驚險的傳奇故事。你所說的故事中，有多少成分是親身經歷？",
    "守夜換班時，你看著剛醒來睡眼惺忪的同伴。你在交接時叮嚀的第一句話展現了怎樣的性格？",
    "隊伍獲得了一筆可觀的報酬或奇特的戰利品。在營地分配時，你最看重的是公平、實用價值，還是紀念意義？",
    "你在火光下默默寫著筆記或繪製地圖。如果有人探頭過來看，你會大方展示還是迅速闔上？",
    "面對即將到來的未知險境，你試圖向一位感到不安的隊友提供建議。你的安慰是基於理性邏輯還是情感共鳴？",
    "你在營火旁無意間哼起了一首老歌。這首旋律背後代表著一段怎樣的關係或別離？",
    "當同伴談及某個道德難題時，你的發言展現出你更傾向於嚴格恪守原則，還是靈活變通以求生存？",
    "臨睡前，你做了一個固定的祈禱、冥想或放鬆儀式。這個舉動能帶給你平靜，還是提醒你背負的責任？"
  ],
  explore: [
    "踏入這片古老遺跡或潮濕洞穴時，空氣中的氣味讓你第一時間聯想到了什麼？這是否激起了你的警覺？",
    "面對一扇刻有未知符文的沉重石門，你的直覺是尋找機關、解讀文字，還是準備強行突破？",
    "走在隊伍的前列或後方時，你更習慣將注意力放在頭頂的陰影、腳下的踏痕，還是空氣中微弱的氣流變化？",
    "發現一條隱密的分岔小徑時，你主張冒險深入探尋未知，還是嚴格按照原本的路線前進？",
    "環顧四周破敗的建築結構，你的專業知識或生存直覺告訴你，這裡曾經發生過什麼樣的災難？",
    "在昏暗的光線下，某個輪廓看似潛伏的怪物，走近卻發現只是形狀奇特的石堆。這場虛驚讓你作何反應？",
    "遇到一處需要高難度攀爬或跳躍的深淵地形時，你展現出的是躍躍欲試的自信，還是謹慎尋求工具輔助？",
    "當隊伍在一處看似安全的大廳停下腳步，你的第一反應是坐下喘息，還是立刻尋找可能的第二出口？",
    "地面上的泥濘或積灰留下了混亂的腳印。你試圖從中分辨出敵人的數量、體型，還是他們離開的時間？",
    "當四周環境突然陷入一片詭異的寂靜，連水滴聲都消失時，你如何向隊友傳遞戒備信號？",
    "發現一具倒在角落的古代冒險者遺骸時，你最先關注的是他身上的裝備、死因，還是為其默哀？",
    "穿過一扇狹窄的縫隙或通道時，受限的空間是否引發了你的緊繃感？你如何調整自己的呼吸？",
    "面對一件雕工精美卻可能暗藏詛咒的古代祭器，你的好奇心與謹慎度哪一方佔了上風？",
    "當地下水源或神秘發光植物映入眼簾，你會急於確認其是否具有毒性，還是單純沉浸在奇景中？",
    "隊伍在錯綜複雜的迷宮中失去了方向感。你如何利用自己的感官或手頭工具協助大家重新定位？",
    "牆壁上剝落的壁畫記錄了這座區域的興衰史。你從中解讀出的訊息，對眼前的任務有何啟示？",
    "踩到鬆動石板的瞬間，你的反射動作是向後跳開、高舉盾牌，還是大聲提醒身後的同伴？",
    "探索途中突然遭遇氣溫急遽驟降或刺鼻濃煙。你判斷這是自然環境所致，還是強大魔法的殘留？",
    "走進一間滿是蛛網與塵封書卷的廢棄研究室，你最想翻找的是地圖、帳本，還是記載禁忌知識的手稿？",
    "隊伍抵達了一處視野開闊的高臺或懸崖邊緣。俯瞰下方的未知區域時，你的內心湧現的是壯志還是敬畏？",
    "隱約聽見石壁另一側傳來節奏怪異的敲擊聲。你主張貼近牆面仔細竊聽，還是加快腳步儘速通過？",
    "面對一座看似年久失修、隨時可能崩塌的吊橋，你打算如何測試它的承重能力？",
    "發現某些人工刻意掩蓋的痕跡，顯示不久前有人在此紮營。你認為對方是友善的同行者還是潛在威脅？",
    "周遭環境中出現了反自然的重力或魔力流動現象。你對這種異象感到興奮著迷，還是深感不安？",
    "當眼前的障礙無法用常規方式通過時，你提出了一個大膽且非常規的提議。這個方案的核心邏輯是什麼？"
  ],
  trait: [
    "當隊伍面臨艱難抉擇時，你最難以割捨的價值觀是公平正義、同伴安危，還是自身利益？",
    "面對權威人士或強大存在的施壓，你的態度通常是據理力爭、陽奉陰違，還是審時度勢地退讓？",
    "在日常生活或冒險行動中，你最無法忍受他人展現出什麼樣的缺點或行為？",
    "當你身處極度混亂的局面時，你是那個能迅速冷靜指揮的人，還是憑藉直覺果斷行動的人？",
    "你看待金錢與物質回報的態度，是將其視為衡量實力的標準，還是僅僅作為實現目標的工具？",
    "在團隊合作中，你習慣扮演提出創新方案的開拓者，還是負責指出潛在風險的把關者？",
    "面對弱小或陷入困境的無辜者，你的同情心會促使你無條件伸出援手，還是會先評估背後的風險與代價？",
    "當你的個人原則與團隊利益發生衝突時，你通常會採取什麼樣的方式來尋求平衡？",
    "遭遇連續的挫折或失敗時，你習慣獨自消化情緒，還是透過與同伴交流來重拾動力？",
    "你如何看待「承諾」的重量？對你而言，這是一旦說出就必須用生命捍衛的枷鎖，還是可以依局勢調整的約定？",
    "在與陌生人打交道時，你通常預設對方懷有善意，還是習慣在心中建立層層防備？",
    "你對力量或魔法的追求，源自於內心深處的保護欲、對未知的渴望，還是為了克服過去的無力感？",
    "當有人質疑你的能力或動機時，你的第一反應是冷靜證明自己，還是感到被冒犯並予以反擊？",
    "你身上最具標誌性的舉止習慣是什麼？這個小動作是在何時、因何原因養成的？",
    "面對不可逆轉的命運或預言，你相信一切早已註定，還是堅信意志能夠扭轉未來？",
    "當團隊中出現意見領袖時，你傾向於給予全力支持，還是會保持獨立思考隨時提出質疑？",
    "你如何定義「勇敢」？是在恐懼中依然前行，還是徹底壓抑所有退縮的念頭？",
    "面對敵人的投降或求饒，你的第一直覺是審慎接受、嚴加看管，還是認為留下活口將後患無窮？",
    "你在隊伍中展現出的幽默感，是為了活躍氣氛的真情流露，還是一種掩飾內心焦慮的防禦機制？",
    "面對不同文化或種族的特殊習俗，你的態度是充滿好奇並樂於尊重，還是保持疏離與戒心？",
    "什麼樣的情境最容易觸碰你的道德底線，讓你瞬間失去往日的沉著冷靜？",
    "你看待榮譽的方式，是建立在外界對你的評價上，還是源自於內心對自我準則的審判？",
    "當你獲得了超出預期的強大力量或資源時，你會傾向於與眾人分享，還是緊緊握在手中？",
    "在面對無法挽回的悲劇時，你傾向於迅速尋找補救措施，還是需要時間沉浸在悲傷之中？",
    "如果必須用一個核心信念來概括你踏上冒險的動機，那會是一句怎樣的話語？"
  ],
  trinket: [
    "你的腰帶上掛著一個看似普通的舊皮囊或小盒子。裡面裝著的不是金幣，而是什麼讓你無比珍惜的小物件？",
    "仔細端詳你的主要武器或施法焦點，上面刻著一道特殊的痕跡或符號。這段印記背後代表著什麼故事？",
    "你隨身攜帶的一件防具或飾品顯然經過多次手工修補。你為何寧可反覆修繕它，也不願換上一件全新的？",
    "當你伸手探入背包深處，指尖觸碰到了那本字跡模糊的日記或手稿。你通常會在什麼時刻翻開它？",
    "你的口袋裡放著一枚磨損嚴重的錢幣、徽章或幸運符。你在做重大決定前是否會習慣性地把玩它？",
    "你攜帶的一件工具組或備用器具看起來比常人的精緻或笨重許多。這項工具如何反映了你的出身或過去的職業？",
    "在你的行囊中，有一件完全不具備戰鬥或生存價值、甚至有些累贅的物品。你始終帶上它的真正原因是什麼？",
    "你身上帶著一小瓶未標籤的液體、乾枯的花草或泥土。這份樣本來自哪裡，對你有何特殊意義？",
    "你的披風、頭巾或斗篷帶著某種特殊的縫線或褪色痕跡。這件衣物是誰送給你的，或者承載了怎樣的離別？",
    "你隨身攜帶的一根羽毛、骨片或金屬碎片，是來自某次讓你死裡逃生的激烈戰鬥嗎？",
    "你的背包側袋總是放著幾件隨手分送給小動物或孩童的小零嘴或小玩具。這項習慣源自於什麼？",
    "你貼身收著一封未寄出或已經破損的信件。信中寫了些什麼，收件人如今又身在何方？",
    "你的水囊或酒壺外觀相當獨特。每次從中飲用時，它總會讓你想起哪位昔日的友人或導師？",
    "你隨身帶著一個小巧的鎖頭、鑰匙或機械零件，但你目前並不知道它能開啟什麼。你是在哪裡得到它的？",
    "你的護身符散發著極其微弱的溫度或光芒。你是否清楚這股微弱力量的來源？",
    "你的行囊裡有一張殘破的地圖碎片，上面標記著一個你尚未抵達的地點。那是你的終極目標嗎？",
    "你隨身攜帶的一套簡單繪畫、雕刻或書寫工具，見證了你冒險沿途記錄下的哪些珍貴片段？",
    "你的靴子裡藏著一件微小的備用防身小工具。這份戒心是在何種慘痛教訓下養成的？",
    "你的腰間繫著一串看似隨意編織的繩結或彩帶。每一段繩結是否代表著一個你立下的誓言或紀念的日子？",
    "你攜帶的某件常用裝備上鑲嵌著一顆毫無魔法波動的廉價寶石。它對你而言為何無比珍貴？",
    "翻找乾糧時，你偶然看見了那件原本屬於某位故人的遺物。這件物品如何在冒險中提醒你的使命？",
    "你隨身帶著一塊質地特殊的磨刀石或布料。你平時是如何透過保養裝備來沉澱自己的心緒？",
    "你包裡放著一件因損壞而無法再使用的魔法道具殘骸。你保留著它是為了尋求修復，還是作為某種警惕？",
    "你的背包上掛著一個小風鈴、骨鈴或金屬墜飾。在寂靜中它發出的細微聲響，帶給你的是安心還是煩躁？",
    "檢視自己當前攜帶的所有物品，如果遭遇危機只能帶走其中一樣，你會毫不猶豫地選擇哪一件？"
  ],
  secret: [
    "你向隊伍隱瞞了自己真正的全名或家族背景。你極力掩蓋這個身分，是為了逃避追捕還是擺脫家族陰影？",
    "你曾立下過一個至今未向任何人透露的私人誓言。這個誓言的內容是否可能在未來與隊伍的利益產生衝突？",
    "你身上隱藏著一道形狀怪異的傷疤、烙印或魔力印記。這道印記究竟是榮譽的象徵，還是某種恥辱與契約？",
    "隊伍目前追查的某個線索或勢力，其實與你的過去有著千絲萬縷的聯繫。你打算何時向同伴坦白這一點？",
    "你加入這支冒險隊伍的初衷，除了明面上的理由外，是否還藏著一個只有你自己知道的個人目的？",
    "你曾經犯下過一個導致他人受害的嚴重錯誤，而這件事至今未被揭發。你踏上旅程是為了贖罪還是逃避？",
    "你暗中與某位立場模糊的NPC或外部勢力保持著書信往來。這份聯繫對隊伍而言是潛在的助力還是威脅？",
    "你深知自己力量的來源並非如表面那般單純。這份力量是否伴隨著某種你極力壓制或隱瞞的代價？",
    "你曾經背叛過某個信任你的人，或是被迫打破過原則。這段回憶如何影響了你現在對同伴的信任度？",
    "你手中掌握著一件可能引來各方勢力爭奪的重要情報或物件。你選擇獨自承擔這份風險的理由是什麼？",
    "你有一位至親或摯友目前正處於敵對陣營或危險之中。如果與其正面相遇，你做好了做出抉擇的準備嗎？",
    "你曾目睹過某個足以顛覆一般人認知的黑暗真相。你隱瞞這件事，是因為害怕無人相信，還是為了保護大家？",
    "你在暗中尋找某個特定的仇人或目標，但你從未向隊友提起過這個名字。當線索出現時，你能保持冷靜嗎？",
    "你的身體或靈魂正承受著某種緩慢惡化的異狀或隱疾。你為何堅持向隊伍隱瞞自己的虛弱？",
    "你曾經擁有過另一個完全不同的人生或社會階層。那段過去是如何在一夕之間崩塌的？",
    "你私下保留了一小筆未公開的緊急資金或逃生手段。這代表你對這支隊伍的信任仍有所保留嗎？",
    "某個強大存在曾向你提出過一項誘人的交易，而你當時並未立刻拒絕。這份誘惑如今是否依然動搖著你的內心？",
    "你在隊伍面前展現出的某些性格特質，其實是你刻意偽裝出來的保護色。真正的你又是什麼模樣？",
    "你曾經歷過一次嚴重的記憶缺失或時間斷層。你暗中追查那段遺失時光的動機是什麼？",
    "隊友對你的某項讚美或感謝，反而讓你的內心深感愧疚。這份違和感源自於哪件不為人知的事實？",
    "你曾私自放走過一個原本應該受到制裁的目標。促使你做出那個決定的真正原因是什麼？",
    "你發現隊伍中的某位同伴可能與你的過去有著未解的恩怨。你打算暗中觀察，還是主動尋找機會試探？",
    "你身上背負著一筆沉重的經濟債務、人情債或魔法契約。這份負擔何時會找上門來？",
    "你曾向某位神祇、精魂或超自然存在許下過代價高昂的願望。現在是否已經到了對方索取回報的時刻？",
    "如果有一天你的秘密不得不公諸於世，你最害怕失去的是同伴的信任、自身的自由，還是現有的生活？"
  ],
  battle_cry: [
    "拔出武器或凝聚法術力量的瞬間，你喊出的話語是在向敵人施加威壓，還是在激勵身旁並肩作戰的隊友？",
    "遭遇伏擊或戰局陷入混亂時，你發出的第一聲號令是用來穩固隊伍陣型，還是提醒大家注意防守薄弱處？",
    "當你決定傾盡全力施展一記關鍵打擊時，你口中呼喊的是信仰神祇的名號、家族格言，還是純粹的意志宣洩？",
    "看見同伴被敵人擊倒或陷入重圍，你衝上前去時發出的怒吼展現了你此刻怎樣的情緒狀態？",
    "面對實力遠超己方的強大對手，你用什麼樣的話語來打破內心的恐懼並重振全隊的鬥志？",
    "當你成功招架或化解了敵人的致命攻勢時，你隨口而出的嘲弄是在打亂對手的節奏，還是讓自己保持亢奮？",
    "你在指揮隊伍進行集火攻擊或戰術轉移時，簡短有力的指令如何體現了你的戰術風格？",
    "當敵人的防線出現破綻時，你發出的進攻信號是帶著冷酷的算計，還是如狂風驟雨般的激情？",
    "施展一道需要長時間專注的強大輔助或防護法術時，你向同伴宣告了怎樣的防守承諾？",
    "面對邪惡死靈、異界魔物或冷酷惡徒，你在交鋒時宣告的審判之詞反映了你怎樣的道德標準？",
    "在狹窄地形或險要關卡前，你自願留下斷後或守住隘口時，向隊友喊出的最後叮囑是什麼？",
    "當隊伍處於全面劣勢、看似毫無勝算時，你的一聲吶喊試圖喚醒大家心中的哪一份信念？",
    "你在釋放標誌性的攻擊技能前，是否有著一句固定且極具個人色彩的戰鬥口號？",
    "當戰鬥節奏變得沉悶膠著時，你如何用宏亮的聲音調動全場的氣氛，改變戰場的動能？",
    "成功引導自然元素、暗影力量或神聖光芒降臨戰場時，你的吟誦或高呼如何展現了你對這股力量的敬畏？",
    "面對那些試圖動搖你心智的言語挑釁，你以怎樣堅定有力的一句話予以正面回擊？",
    "在發起衝鋒或突襲的第一時間，你的戰吼是帶著摧枯拉朽的氣勢，還是極度收斂的冰冷殺意？",
    "當你準備引爆大範圍法術或觸發環境機關時，你向隊友發出的避險警告有多麼急迫？",
    "戰鬥進入白熱化、雙方體力都接近極限時，你如何用簡短的話語提醒自己與同伴堅持到最後一刻？",
    "面對曾經傷害過你或至親的特定宿敵，你在交鋒瞬間脫口而出的話語揭示了怎樣的執念？",
    "當你配合隊友完成了一次精妙的夾擊或連鎖進攻時，你向夥伴給予了怎樣的簡短肯定？",
    "在戰場上保護無辜平民或護送目標時，你向周遭眾人展現出的庇護宣言具有怎樣的感染力？",
    "你的戰吼是否夾雜著某種少見的古老語言或方言？這段詞句對你個人有何特殊淵源？",
    "當你決定採取冒險甚至是自損戰術來打破僵局時，你向隊友傳達的信號是什麼？",
    "在分出勝負的最後一擊落下時，你留給對手的那句話是帶著憐憫、冷漠，還是徹底的釋懷？"
  ],
  social: [
    "走進繁華的酒館、嚴肅的議會或異族的營地時，你習慣先找個角落觀察全局，還是直接走向中心吸引目光？",
    "在與陌生NPC交談時，你的眼神接觸是堅定專注、帶著審視的游移，還是禮貌性地保持距離？",
    "當對話中出現尷尬的沉默時，你傾向於主雄開口打破僵局，還是耐心地等待對方先表態？",
    "面對談判對象明顯的謊言或誇大其詞，你習慣當場尖銳揭穿，還是不動聲色地順著話語套取更多情報？",
    "在正式社交場合中，你的站姿與肢體動作展現出的是受過嚴格禮儀訓練的優雅，還是無拘無束的野性隨性？",
    "當你需要說服一位態度冷淡或懷有敵意的人時，你更傾向於訴諸利益交換、道德共鳴，還是展現實力威懾？",
    "你在表達讚賞或友好時，喜歡透過肢體接觸（如拍肩、握手），還是偏好保持明確的個人身體界線？",
    "面對地位崇高的貴族或領袖，你的應對方式是恪守禮節、不卑不亢，還是帶著一絲刻意的諷刺與不羈？",
    "當談判涉及金錢報酬或利益分配時，你的神情與語氣會變得格外銳利，還是表現得毫不在意？",
    "在市集或商鋪中討價還價時，你的風格是熱情拉近關係、冷靜指出商品瑕疵，還是直接展現堅定底線？",
    "當你感到被冒犯或不悅時，你的微表情（如挑眉、抿嘴、眼神冷淡）會立刻出賣你的情緒嗎？",
    "在多方勢力爭執不休的場面中，你如何透過調整自己的語調與節奏，讓所有人安靜下來聽你說話？",
    "當你試圖安慰一位情緒崩潰或極度恐慌的NPC時，你展現出的是溫柔傾聽，還是務實地提出解決方案？",
    "你說話時是否帶有某種獨特的語調、用詞習慣或特定口頭禪？這如何透露了你的成長環境？",
    "面對明顯不懷好意的奉承與討好，你通常會如何巧妙地轉移話題或反試探對方的動機？",
    "在需要隱藏真實意圖時，你習慣用熱情的笑容作為偽裝，還是用極致的沉默與冷靜讓對方捉摸不透？",
    "當隊友在社交場合說錯話或引發緊張氣氛時，你通常會如何出面打圓場或修正局勢？",
    "你在傾聽他人長篇大論時，展現出的是十足的耐心與專注，還是容易流露出不耐煩的小動作？",
    "面對社會階層較低或處於弱勢的群體，你的言談舉止是否會展現出與面對權貴時截然不同的同理心？",
    "在與他人達成協議時，你重視的是白紙黑字的契約證明，還是一次莊重真誠的握手與對視？",
    "當對話陷入死胡同、常規手段無效時，你是否願意採用出人意料的戲劇化舉動來打破常規？",
    "你在向陌生人介紹自己的冒險隊伍時，習慣如何形容這群性格各異的同伴？",
    "參加盛大的宴會或慶典時，你的注意力是放在精緻的美食佳釀上，還是在暗中收集各方流言？",
    "面對他人的善意贈禮或主動示好，你的第一反應是欣然接受並尋求回報，還是懷疑背後有所圖謀？",
    "離開一場重要的對話時，你留給對方的最後一句話或道別手勢，往往帶著怎樣的個人風格？"
  ],
  memory: [
    "當你聞到某種特殊的煙草味、烘焙香氣或潮濕泥土味時，腦海中會不由自主地浮現起童年的哪座場景？",
    "望著遠方起伏的山脈或遼闊的海岸線，你想起了離家那天，那位目送你遠行的人對你說了什麼？",
    "每當遭遇極端寒冷或飢餓的環境時，你會回想起過去哪段最艱難的求生歲月？那次經歷如何塑造了你？",
    "看見年輕的孩子或學徒笨拙地練習技能時，你想起了自己當年跟隨導師學習時所經歷的嚴格管教嗎？",
    "某個看似平凡的節日或季節轉換，對你而言卻是一段難以忘懷的紀念日。那天究竟發生了什麼大事？",
    "走過熱鬧非凡的集市時，你想起了自己賺到第一筆收入時的雀躍，還是曾經流落街頭的無助？",
    "聽見某首熟悉的民謠旋律，你的思緒是否會飛回多年前那場與故友圍坐在壁爐旁的歡聚時光？",
    "當你握緊手中的武器或法器時，腦海中是否會閃過第一次在實戰中造成傷害時那份震撼與不安？",
    "遇見某位舉止氣質特殊的NPC時，對方的神態是否讓你想起了生命中某個曾經極為重要卻已失聯的人？",
    "當隊伍談論起「家」這個詞時，浮現在你心中的是一座溫暖的避風港，還是一片已經化為廢墟的故土？",
    "你是否曾有過一段刻骨銘心卻無疾而終的情感經歷？這段回憶如何影響了你現在對待親密關係的態度？",
    "在深夜凝視星空時，你想起了長輩曾經在篝火旁講述的古老神話，那則故事對你的世界觀有何啟迪？",
    "當你做出某個冒險的決定時，耳邊是否會響起過去某位同行夥伴在類似情境下留下的最後遺言？",
    "曾經有一次失敗讓你徹底改變了自己的行事風格。那次代價慘痛的教訓究竟是什麼？",
    "回想起你人生中第一次展現出超凡天賦或魔法火花的瞬間，周遭的人給予你的是讚嘆還是恐懼？",
    "某個特定的傷口或舊疾在天氣變化時隱隱作痛，這提醒了你哪場曾經死裡逃生的慘烈遭遇？",
    "你是否曾經屬於過某個榮耀的軍團、公會或學術組織？回憶起那個組織的瓦解，你心中是遺憾還是釋懷？",
    "當你身處華麗的宮殿或宏偉的神殿時，你想起的是自己曾經擁有的尊榮，還是自己出身底層的格格不入？",
    "過去是否有某個陌生旅人的微小善舉拯救了當時絕望的你？這份回憶如何影響了你現在對待弱者的態度？",
    "當面臨原則與誘惑的考驗時，你想起了那位曾經指引你道德方向的啟蒙者，對方會希望你怎麼做？",
    "回憶起你第一次離開熟悉的家鄉城鎮、踏入未知荒野的第一天，當時內心充斥的是恐懼還是興奮？",
    "你是否曾經與某個志同道合的朋友立下過共同的偉大夢想，而如今卻只有你一人孤身前行？",
    "某件看似微不足道的生活習慣（如整理背包的方式），其實是承襲自過去哪位對你影響深遠的人？",
    "當你見證一場正義得到伸張的時刻，你想起了過去自己曾無力阻止的哪場不公？",
    "回顧這條漫長而危險的冒險之路，如果能對當初剛踏上旅程的自己說一句話，你會提醒自己什麼？"
  ],
  fear: [
    "踏入這片區域的瞬間，空氣中某種難以言喻的壓迫感，讓你的後頸不自覺地泛起一陣冰冷的刺痛。",
    "走在隊伍中，你隱約察覺到四周過於安靜，連原本常見的蟲鳴與風聲都戛然而止。這意味著什麼潛伏的危險？",
    "視線掃過周遭的陰影或高處的石壁時，你的第六感告訴你，某個不懷好意的目光正在暗中窺視著你們。",
    "空氣中飄來一絲極其微弱、混雜著金屬鏽蝕與腐敗的奇特氣味。你的生存本能向你發出了怎樣的警訊？",
    "腳下踩踏的地面傳來一陣幾乎無法察覺的細微震顫。你直覺判定這源自於地下深處的結構崩塌還是巨獸的移動？",
    "眼前看似平靜無波的水潭或泥沼，水面下反常的氣泡流動讓你直覺感到下方潛藏著不屬於自然的造物。",
    "當你伸手準備推開眼前的門扉或寶箱時，一股突如其來的強烈心悸讓你硬生生地收回了動作。",
    "昏暗光線下映照在牆上的影子，似乎在某個瞬間與隊伍成員的動作產生了微妙的脫節。這是一時眼花還是魔法異象？",
    "穿過狹窄的隘口或廊道時，你感到空氣的流向與溫度發生了反常的逆轉。你的直覺提醒你預防哪種陷阱？",
    "面對一位態度極度熱情且無懈可擊的NPC，你內心深處的警鈴卻不斷作響。你直覺對方隱瞞了最核心的關鍵。",
    "隊伍剛經歷一場輕鬆的勝利，但四周遺留的戰鬥痕跡與敵人數量，讓你隱約覺得這更像是一個精心佈置的誘餌。",
    "懷中貼身攜帶的護身符或施法媒介突然傳來一陣反常的冰涼感。這是否預示著某種不可見的超自然力量正在逼近？",
    "走在積滿塵土的古老通道中，你注意到地面上某些極為新鮮且不合常理的拖曳痕跡。你直覺前方等待著什麼？",
    "天空中的雲層或地下洞窟的霧氣開始以違反風向的方式緩慢匯聚。這股異象激起了你對哪種災難的預感？",
    "隱約聽見遠處傳來若有似無的細微金屬刮擦聲或低語聲。你直覺判定危險距離隊伍還有多遠？",
    "眼前這座看似荒廢已久的建築，某些門窗的鎖頭卻有著近期被精準潤滑過的跡象。這份違和感讓你作何推斷？",
    "當你凝視著牆上殘留的古老壁畫或雕像時，直覺告訴你這些石雕的眼眸似乎正隨著你們的移動而轉向。",
    "突然掠過鼻尖的微弱硫磺味或燒焦氣味，讓你在毫無徵兆的情況下做好了應對爆炸或烈焰打擊的準備。",
    "隊伍走過一處看似堅固的石橋或木質結構，材料內部傳來極其沉悶的纖維斷裂聲。你的危機直覺如何反應？",
    "在一片看似祥和的林地或花園中，植物過於鮮豔的色彩與甜膩的氣味，讓你直覺懷疑這是一片致命的毒素陷阱。",
    "你注意到同伴的腳步聲節奏中，似乎隱隱夾雜著另一個極力壓低、試圖同步的額外腳步聲。",
    "眼前出現了看似唾手可得的豐厚寶藏或關鍵道具，但周遭完全沒有任何防禦痕跡。這份反常讓你感到極度不安。",
    "空間中微弱的光源開始無規則地閃爍明滅。你的戰鬥本能提醒你，某些能夠操縱光影的實體已經進入戰場。",
    "面對一處看似唯一的逃生通道，你心中的直覺卻強烈警告你，踏入其中將會落入徹底無法挽回的絕境。",
    "當全隊都沉浸在解開謎題的喜悅中時，你敏銳的危機感卻告訴你，機關運作的聲音剛剛驚醒了沉睡在深處的某個存在。"
  ]
};

const SkullIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="12" r="1" /><circle cx="15" cy="12" r="1" /><path d="M8 20v2h8v-2" /><path d="M12.5 17l-.5-1-.5 1h1z" /><path d="M16 20a2 2 0 0 0 1.56-3.25 8 8 0 1 0-11.12 0A2 2 0 0 0 8 20" /></svg>
);

export default function InfoTab() {
  const { token, isReadOnly, viewMode: globalViewMode } = useTokenState();
  const { updateTokenData, updateTokenArrayItem, deleteTokenArrayItem } = useTokenDispatch() as any;

  const [collapsedTags, setCollapsedTags] = useState<Record<string, boolean>>({});
  const [activeModal, setActiveModal] = useState<"none" | "tracker" | "journal">("none");
  const [editingItem, setEditingItem] = useState<any>(null);
  const [journalSort, setJournalSort] = useState<"newest" | "oldest">("newest");
  const [journalFilter, setJournalFilter] = useState<string>("all");
  const [inspirationCategory, setInspirationCategory] = useState<string>("camp");
  const [currentInspiration, setCurrentInspiration] = useState<string>("");
  const [hasRolledHp, setHasRolledHp] = useState<boolean>(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const rawMetadata = (token.item.metadata[PLUGIN_METADATA_ID] as Record<string, unknown>) || {};
  const trackers = getMergedArray<Tracker>(token.item, getPluginId("trackers"), "trackers");
  const journalCards = getMergedArray<JournalCard>(token.item, getPluginId("journalCards"), "journalCards");

  const currentXp = (rawMetadata.xp as number) || 0;
  const currentLevel = token.level || 1;
  const nextLevelXp = XP_THRESHOLDS[currentLevel + 1] || XP_THRESHOLDS[XP_THRESHOLDS.length - 1];
  const prevLevelXp = XP_THRESHOLDS[currentLevel] || 0;
  const isMaxLevel = currentLevel >= 20;
  const canLevelUp = !isMaxLevel && currentXp >= nextLevelXp;
  const progressPercent = isMaxLevel ? 100 : Math.max(0, Math.min(100, ((currentXp - prevLevelXp) / (nextLevelXp - prevLevelXp)) * 100));

  const deathSaves = (rawMetadata.deathSaves as any) || { successes: 0, failures: 0 };
  const heroicInspiration = (rawMetadata.heroicInspiration as boolean) || false;
  const currentHitDice = rawMetadata.currentHitDice !== undefined ? (rawMetadata.currentHitDice as number) : currentLevel;
  const hitDiceType = (rawMetadata.hitDiceType as string) || "d8";

  const handleDragEndTracker = (event: DragEndEvent) => {
    if (isReadOnly) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = trackers.findIndex((t: Tracker) => t.id === active.id);
    const newIndex = trackers.findIndex((t: Tracker) => t.id === over.id);
    if (oldIndex !== -1 && newIndex !== -1) {
      const newTrackers = [...trackers];
      const [moved] = newTrackers.splice(oldIndex, 1);
      newTrackers.splice(newIndex, 0, moved);
      updateTokenData("trackers", newTrackers);
    }
  };

  const handleDragEndJournal = (event: DragEndEvent) => {
    if (isReadOnly) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = journalCards.findIndex((c: JournalCard) => c.id === active.id);
    const newIndex = journalCards.findIndex((c: JournalCard) => c.id === over.id);
    if (oldIndex !== -1 && newIndex !== -1) {
      const newCards = [...journalCards];
      const [moved] = newCards.splice(oldIndex, 1);
      newCards.splice(newIndex, 0, moved);
      updateTokenData("journalCards", newCards);
    }
  };

  const handleLevelUp = () => {
    if (!canLevelUp) return;
    playLevelUpSound();
    updateTokenData(LEVEL_METADATA_ID, currentLevel + 1);
  };

  const generateInspiration = () => {
    playClickSound();
    const list = INSPIRATION_TABLES[inspirationCategory] || INSPIRATION_TABLES.camp;
    const text = list[Math.floor(Math.random() * list.length)];
    setCurrentInspiration(text);
  };

  const saveTracker = async (data: any) => {
    let updated = [...trackers];
    const id = data.id || Date.now().toString();
    const finalData = { ...data, id, current: data.current ?? data.max };
    const idx = updated.findIndex(t => t.id === id);
    if (idx !== -1) updated[idx] = { ...updated[idx], ...finalData };
    else updated.push(finalData);

    await updateTokenData("trackers", updated);

    const flatKey = `${getPluginId("trackers")}_${id}`;
    await OBR.scene.items.updateItems([token.item.id], (items: Item[]) => {
      for (const item of items) {
        item.metadata[flatKey] = finalData;
      }
    });

    setActiveModal("none");
    setEditingItem(null);
  };

  const saveJournal = async (data: any) => {
    let updated = [...journalCards];
    const id = data.id || Date.now().toString();
    const finalData = { ...data, id, createdAt: data.createdAt || Date.now() };
    const idx = updated.findIndex(j => j.id === id);
    if (idx !== -1) updated[idx] = { ...updated[idx], ...finalData };
    else updated.push(finalData);

    await updateTokenData("journalCards", updated);

    const flatKey = `${getPluginId("journalCards")}_${id}`;
    await OBR.scene.items.updateItems([token.item.id], (items: Item[]) => {
      for (const item of items) {
        item.metadata[flatKey] = finalData;
      }
    });

    setActiveModal("none");
    setEditingItem(null);
  };

  const filteredAndSortedJournals = useMemo(() => {
    let filtered = journalCards;
    if (journalFilter !== "all") {
      filtered = filtered.filter(c => c.tag === journalFilter);
    }
    return filtered.sort((a, b) => {
      const timeA = a.createdAt || 0;
      const timeB = b.createdAt || 0;
      return journalSort === "newest" ? timeB - timeA : timeA - timeB;
    });
  }, [journalCards, journalFilter, journalSort]);

  return (
    <div className="m-0 flex flex-col gap-4 mt-2 pb-20 relative">

      {/* XP & Level Up */}
      <div className="flex flex-col gap-3 bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 p-4 rounded-[1.5rem] shadow-sm">
        <div className="flex flex-col gap-2">
          <div className="flex justify-between items-end mb-1">
            <div className="flex flex-col">
              <span className="text-[11px] font-black text-mirage-500 tracking-wider">經驗值</span>
              <div className="flex items-baseline gap-1.5 mt-0.5">
                <HeaderNumericInput
                  isReadOnly={isReadOnly} value={currentXp} onSave={(val: number) => updateTokenData("xp", val)}
                  className="w-16 h-6 text-sm text-center font-black bg-mirage-50 dark:bg-mirage-950 rounded-full border-none p-0 focus:ring-1 focus:ring-primary text-mirage-900 dark:text-mirage-50"
                  title="目前經驗值"
                />
                {!isMaxLevel && <span className="text-[10px] font-bold text-mirage-400" title="升級所需經驗值">/ {nextLevelXp} XP</span>}
              </div>
            </div>

            {canLevelUp && !isReadOnly ? (
              <div className="flex items-center gap-2">
                {!hasRolledHp ? (
                  <Button onClick={() => { playClickSound(); rollDice(`1${hitDiceType}`, getAbilityModifier(token.abilities.con), "升級生命值"); setHasRolledHp(true); }} className="h-7 px-3 rounded-full font-black text-xs bg-emerald-500 hover:bg-emerald-400 text-emerald-950 shadow-[0_0_10px_rgba(16,185,129,0.5)] border-none transition-all">
                    <TokensIcon className="size-3.5 mr-1" /> 總生命提升
                  </Button>
                ) : (
                  <Button onClick={() => { handleLevelUp(); setHasRolledHp(false); }} className="h-7 px-3 rounded-full font-black text-xs bg-amber-400 hover:bg-amber-300 text-amber-950 shadow-[0_0_10px_rgba(251,191,36,0.5)] animate-pulse border-none transition-all">
                    <DoubleArrowUpIcon className="size-3.5 mr-1" /> 升級
                  </Button>
                )}
              </div>
            ) : (
              <div className="text-[10px] font-bold text-mirage-400 text-right w-20 leading-tight">
                {isMaxLevel ? "已達等級上限" : `距離下次升級\n${nextLevelXp - currentXp} XP`}
              </div>
            )}
          </div>
          <div className="w-full h-2 bg-mirage-100 dark:bg-mirage-950 rounded-full overflow-hidden shadow-inner">
            <div className={cn("h-full transition-all duration-700", canLevelUp ? "bg-amber-400" : "bg-[#bb99ff]")} style={{ width: `${progressPercent}%` }} />
          </div>
        </div>
      </div>

      {/* Grid: Death Saves, Hit Dice, Heroic Inspiration */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="flex flex-col gap-2 bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 p-3 rounded-2xl shadow-sm" title="死亡豁免">
          <span className="text-[10px] font-bold text-mirage-500 text-center flex justify-center items-center gap-1"><SkullIcon className="size-3" /> 死亡豁免</span>
          <div className="flex flex-col gap-3 items-center mt-2 w-full">
            <div className="flex items-center justify-between w-full max-w-[110px]">
              <span className="text-[11px] font-black text-emerald-500">成功</span>
              <div className="flex items-center gap-2">
                {[1, 2, 3].map(i => (
                  <button key={`succ-${i}`} disabled={isReadOnly} onClick={() => { playClickSound(); updateTokenData("deathSaves", { ...deathSaves, successes: deathSaves.successes === i ? i - 1 : i }); }} className="outline-none shrink-0 p-0 transition-transform hover:scale-110">
                    <div className={cn("w-3.5 h-3.5 rounded-full border-[1.5px] transition-all", i <= deathSaves.successes ? "border-emerald-500 bg-emerald-500" : "border-mirage-300 dark:border-mirage-700 bg-transparent")} />
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between w-full max-w-[110px]">
              <span className="text-[11px] font-black text-red-500">失敗</span>
              <div className="flex items-center gap-2">
                {[1, 2, 3].map(i => (
                  <button key={`fail-${i}`} disabled={isReadOnly} onClick={() => { playClickSound(); updateTokenData("deathSaves", { ...deathSaves, failures: deathSaves.failures === i ? i - 1 : i }); }} className="outline-none shrink-0 p-0 transition-transform hover:scale-110">
                    <div className={cn("w-3.5 h-3.5 rounded-full border-[1.5px] transition-all", i <= deathSaves.failures ? "border-red-500 bg-red-500" : "border-mirage-300 dark:border-mirage-700 bg-transparent")} />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
        <div className="flex flex-col items-center gap-2 bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 p-3 rounded-2xl shadow-sm" title="生命骰">
          <span className="text-[10px] font-bold text-mirage-500 flex justify-center items-center gap-1"><HeartIcon className="size-3" /> 生命骰</span>
          <div className="flex items-center gap-1.5 mt-2">
            <Select disabled={isReadOnly} value={hitDiceType} onValueChange={v => { playClickSound(); updateTokenData("hitDiceType", v); }}>
              <SelectTrigger className="w-12 h-7 text-[10px] font-bold bg-mirage-50 dark:bg-mirage-950 border border-mirage-200 dark:border-mirage-800 shadow-sm px-1 rounded-full"><SelectValue /></SelectTrigger>
              <SelectContent position="popper" sideOffset={4} className="z-[9999] min-w-[3rem] rounded-xl">
                {["d6", "d8", "d10", "d12"].map(d => <SelectItem key={d} value={d} className="text-[10px] font-bold flex justify-center">{d}</SelectItem>)}
              </SelectContent>
            </Select>
            <div className="flex items-center justify-between bg-mirage-50 dark:bg-mirage-950 rounded-full h-7 px-1 border border-mirage-200 dark:border-mirage-800 w-16 shadow-inner">
              <button disabled={isReadOnly} onClick={() => { playClickSound(); updateTokenData("currentHitDice", Math.max(0, currentHitDice - 1)); }} className="text-mirage-500 hover:text-mirage-900 dark:hover:text-white font-bold px-1 outline-none">-</button>
              <span className="font-mono text-[11px] font-bold text-mirage-700 dark:text-mirage-300">{currentHitDice}/{currentLevel}</span>
              <button disabled={isReadOnly} onClick={() => { playClickSound(); updateTokenData("currentHitDice", Math.min(currentLevel, currentHitDice + 1)); }} className="text-mirage-500 hover:text-mirage-900 dark:hover:text-white font-bold px-1 outline-none">+</button>
            </div>
          </div>
          {!isReadOnly && (
            <button disabled={currentHitDice <= 0} onClick={() => { playClickSound(); updateTokenData("currentHitDice", currentHitDice - 1); rollDice(`1${hitDiceType}`, getAbilityModifier(token.abilities.con), "恢復生命"); }}
              className="px-4 mt-1 h-7 flex items-center justify-center rounded-full bg-[#bb99ff]/20 hover:bg-[#bb99ff]/30 text-[#bb99ff] text-[10px] font-bold transition-colors outline-none disabled:opacity-50 border-none w-full"
            >
              消耗並擲骰
            </button>
          )}
        </div>
        <div className="flex flex-col items-center gap-2 bg-white dark:bg-mirage-900 border border-mirage-200 dark:border-mirage-800 p-3 rounded-2xl shadow-sm justify-center" title="在任何 d20 檢定中獲得優勢">
          <span className="text-[10px] font-bold text-mirage-500 flex justify-center items-center gap-1"><SunIcon className="size-3" /> 英雄激勵</span>
          <button disabled={isReadOnly} onClick={() => { playClickSound(); updateTokenData("heroicInspiration", !heroicInspiration); }} className="outline-none shrink-0 p-1 mt-1 transition-transform hover:scale-110 flex items-center justify-center">
            <div className={cn("w-8 h-8 rounded-full border-[3px] transition-all", heroicInspiration ? "border-amber-400 bg-amber-400 shadow-[0_0_15px_rgba(251,191,36,0.6)]" : "border-mirage-300 dark:border-mirage-700 bg-transparent")} />
          </button>
        </div>
      </div>

      {/* Trackers Section */}
      <div className="flex flex-col gap-3 group/tracker">
        <div className="flex items-center justify-between bg-mirage-100/50 dark:bg-mirage-900/40 p-3 rounded-2xl cursor-pointer hover:bg-mirage-200/50 dark:hover:bg-mirage-800/60 transition-colors select-none shadow-sm" onClick={() => { playClickSound(); setCollapsedTags(p => ({ ...p, ['trackers']: !p['trackers'] })); }}>
          <div className="flex items-center gap-3">
            <div className="w-1.5 h-6 rounded-full bg-amber-500 shadow-sm"></div>
            <h3 className="text-[15px] font-bold text-amber-600 dark:text-amber-400/90">資源與追蹤</h3>
          </div>
          <div className="flex items-center gap-2">
            {!isReadOnly && (
              <div className="flex items-center gap-1.5 opacity-0 group-hover/tracker:opacity-100 transition-opacity">
                <button onClick={(e) => { e.stopPropagation(); playClickSound(); setEditingItem(null); setActiveModal("tracker"); setCollapsedTags(p => ({ ...p, ['trackers']: false })); }} className="p-1.5 text-mirage-400 hover:text-primary bg-white dark:bg-mirage-950 rounded-full shadow-sm outline-none"><PlusIcon className="size-4" /></button>
              </div>
            )}
            <ChevronDownIcon className={cn("size-5 text-mirage-400 transition-transform", collapsedTags['trackers'] && "-rotate-90")} />
          </div>
        </div>

        {!collapsedTags['trackers'] && (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEndTracker}>
            <SortableContext items={trackers.map((t: Tracker) => t.id)} strategy={globalViewMode === "grid" ? rectSortingStrategy : verticalListSortingStrategy}>
              <div className={cn(globalViewMode === "grid" ? "grid grid-cols-1 sm:grid-cols-2 gap-3" : "flex flex-col gap-3")}>
                {trackers.map((t: Tracker) => <SortableTrackerItem key={t.id} t={t} isReadOnly={isReadOnly} updateTokenData={updateTokenData} updateTokenArrayItem={updateTokenArrayItem} inventory={token.inventory} viewMode={globalViewMode} onEdit={(item: any) => { setEditingItem(item); setActiveModal("tracker"); }} onDelete={(id: string) => deleteTokenArrayItem("trackers", id)} />)}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </div>

      {/* Inspiration Generator */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between bg-mirage-100/50 dark:bg-mirage-900/40 p-3 rounded-2xl shadow-sm">
          <div className="flex items-center gap-3">
            {/* 恢復成玫瑰紅 (rose) */}
            <div className="w-1.5 h-6 rounded-full bg-rose-500 shadow-sm"></div>
            <h3 className="text-[15px] font-bold text-rose-600 dark:text-rose-400/90">扮演靈感</h3>
          </div>
          <div className="flex items-center gap-2">
            <Select value={inspirationCategory} onValueChange={v => { playClickSound(); setInspirationCategory(v); }}>
              <SelectTrigger className="h-8 w-[100px] text-[11px] font-bold bg-white dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 shadow-sm rounded-full"><SelectValue /></SelectTrigger>
              <SelectContent className="rounded-xl z-[9999] min-w-[100px] max-h-[250px] overflow-y-auto">
                <SelectItem value="camp" className="text-[11px] font-bold">營地閒聊</SelectItem>
                <SelectItem value="explore" className="text-[11px] font-bold">探索反應</SelectItem>
                <SelectItem value="trait" className="text-[11px] font-bold">角色特質</SelectItem>
                <SelectItem value="trinket" className="text-[11px] font-bold">隨身物品</SelectItem>
                <SelectItem value="secret" className="text-[11px] font-bold">個人秘密</SelectItem>
                <SelectItem value="battle_cry" className="text-[11px] font-bold">戰鬥吶喊</SelectItem>
                <SelectItem value="social" className="text-[11px] font-bold">社交舉止</SelectItem>
                <SelectItem value="memory" className="text-[11px] font-bold">回憶過往</SelectItem>
                <SelectItem value="fear" className="text-[11px] font-bold">恐懼直覺</SelectItem>
              </SelectContent>
            </Select>
            {!isReadOnly && (
              <button onClick={generateInspiration} className="px-5 py-1.5 text-[11px] font-bold text-rose-600 dark:text-rose-400 bg-rose-500/10 rounded-full hover:bg-rose-500/20 transition-colors">
                浮現靈感...
              </button>
            )}
          </div>
        </div>
        {currentInspiration && (
          <div className="bg-white/80 dark:bg-mirage-900/30 border border-rose-200/50 dark:border-rose-900/50 p-4 rounded-2xl shadow-sm text-[13px] text-mirage-800 dark:text-mirage-200 leading-relaxed animate-in fade-in slide-in-from-top-2">
            {currentInspiration}
          </div>
        )}
      </div>

      {/* Journal Section */}
      <div className="flex flex-col gap-3 mb-2 group/journal">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between bg-mirage-100/50 dark:bg-mirage-900/40 p-3 rounded-2xl shadow-sm gap-2">
          <div className="flex items-center gap-3 cursor-pointer select-none" onClick={() => { playClickSound(); setCollapsedTags(p => ({ ...p, ['notes']: !p['notes'] })); }}>
            <div className="w-1.5 h-6 rounded-full bg-blue-500 shadow-sm"></div>
            <h3 className="text-[15px] font-bold text-blue-600 dark:text-blue-400/90">冒險筆記</h3>
            <ChevronDownIcon className={cn("size-5 text-mirage-400 transition-transform", collapsedTags['notes'] && "-rotate-90")} />
          </div>

          <div className="flex items-center gap-2">
            <Select value={journalFilter} onValueChange={v => { playClickSound(); setJournalFilter(v); }}>
              <SelectTrigger className="h-8 w-20 text-[11px] font-bold bg-white dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 shadow-sm rounded-full px-2.5"><SelectValue /></SelectTrigger>
              <SelectContent className="rounded-xl z-[9999] max-h-[150px]">
                <SelectItem value="all" className="text-[11px] font-bold text-mirage-500">所有</SelectItem>
                {JOURNAL_TAGS.map(t => <SelectItem key={t.id} value={t.id} className={cn("text-[11px] font-bold", t.color)}>{t.label}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={journalSort} onValueChange={v => { playClickSound(); setJournalSort(v as any); }}>
              <SelectTrigger className="h-8 w-20 text-[11px] font-bold bg-white dark:bg-mirage-950 border-mirage-200 dark:border-mirage-800 shadow-sm rounded-full px-2.5"><SelectValue /></SelectTrigger>
              <SelectContent className="rounded-xl z-[9999]">
                <SelectItem value="newest" className="text-[11px] font-bold">新到舊</SelectItem>
                <SelectItem value="oldest" className="text-[11px] font-bold">舊到新</SelectItem>
              </SelectContent>
            </Select>
            {!isReadOnly && (
              <button onClick={() => { playClickSound(); setEditingItem(null); setActiveModal("journal"); setCollapsedTags(p => ({ ...p, ['notes']: false })); }} className="p-1.5 text-mirage-400 hover:text-primary bg-white dark:bg-mirage-950 rounded-full shadow-sm outline-none shrink-0"><PlusIcon className="size-4" /></button>
            )}
          </div>
        </div>

        {!collapsedTags['notes'] && (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEndJournal}>
            <SortableContext items={filteredAndSortedJournals.map((c: JournalCard) => c.id)} strategy={globalViewMode === "grid" ? rectSortingStrategy : verticalListSortingStrategy}>
              <div className={cn(globalViewMode === "grid" ? "grid grid-cols-1 sm:grid-cols-2 gap-3" : "flex flex-col gap-3")}>
                {filteredAndSortedJournals.map((card: JournalCard) => <SortableJournalCard key={card.id} card={card} isReadOnly={isReadOnly} viewMode={globalViewMode} onEdit={(c: any) => { setEditingItem(c); setActiveModal("journal"); }} onDelete={(id: string) => deleteTokenArrayItem("journalCards", id)} />)}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </div>

      {/* Global Modals */}
      {activeModal !== "none" && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-mirage-950/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-[420px] max-h-[90vh] overflow-y-auto no-scrollbar shadow-2xl rounded-[1.5rem] animate-in zoom-in-95">
            {activeModal === "tracker" && <TrackerForm initialData={editingItem} onSave={saveTracker} onCancel={() => { playClickSound(); setActiveModal("none"); }} onDelete={editingItem ? () => { playClickSound(); deleteTokenArrayItem("trackers", editingItem.id); setActiveModal("none"); } : undefined} inventory={token.inventory || []} />}
            {activeModal === "journal" && <JournalForm initialData={editingItem} onSave={saveJournal} onCancel={() => { playClickSound(); setActiveModal("none"); }} onDelete={editingItem ? () => { playClickSound(); deleteTokenArrayItem("journalCards", editingItem.id); setActiveModal("none"); } : undefined} />}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------- Modal Forms ----------------

function TrackerForm({ initialData, onSave, onCancel, inventory }: any) {
  const [form, setForm] = useState<any>(
    initialData || { ...TRACKER_TEMPLATES[0], id: undefined }
  );

  const handleTemplateSelect = (val: string) => {
    const tmpl = TRACKER_TEMPLATES.find(t => t.id === val);
    if (tmpl) setForm({ ...tmpl, id: initialData ? form.id : undefined });
  };

  const groupedInventory = inventory?.reduce((acc: any, item: any) => {
    const cat = item.category || "other";
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(item);
    return acc;
  }, {}) || {};

  return (
    <div className="border border-primary/20 bg-white dark:bg-mirage-950 p-4 rounded-[1.5rem] shadow-inner flex flex-col gap-3">
      {!initialData && (
        <Select onValueChange={handleTemplateSelect}>
          <SelectTrigger className="w-full h-9 bg-mirage-50 dark:bg-mirage-900 rounded-xl font-bold text-sm border-mirage-200 dark:border-mirage-800 shadow-sm"><SelectValue placeholder="選擇預設模板..." /></SelectTrigger>
          <SelectContent className="rounded-2xl z-[9999]">
            {TRACKER_TEMPLATES.map(t => <SelectItem key={t.id} value={t.id} className="rounded-xl font-bold">{t.name}</SelectItem>)}
          </SelectContent>
        </Select>
      )}

      <div className="flex w-full items-center bg-mirage-50 dark:bg-mirage-900 rounded-2xl border border-mirage-200 dark:border-mirage-800/60 shadow-sm overflow-hidden h-11 divide-x divide-mirage-200 dark:divide-mirage-800 transition-colors focus-within:bg-mirage-100/50 dark:focus-within:bg-mirage-800/30">
        <div className="flex-1 h-full flex items-center">
          {inventory && inventory.length > 0 && (
            <div className="shrink-0 h-full flex items-center justify-center pl-2">
              <Select value={form.linkedItemId || "none"} onValueChange={v => {
                if (v === "none") {
                  setForm({ ...form, linkedItemId: null });
                  return;
                }
                const item = inventory.find((i: any) => i.id === v);
                if (item) {
                  playClickSound();
                  setForm({
                    ...form,
                    linkedItemId: v,
                    name: item.name,
                    description: item.description || form.description
                  });
                }
              }}>
                <SelectTrigger className="w-11 h-9 p-0 border-none bg-mirage-200/50 dark:bg-mirage-800/50 hover:bg-[#bb99ff]/20 hover:text-[#bb99ff] rounded-xl flex items-center justify-center shadow-none focus:ring-0 outline-none transition-colors" title="綁定背包物品">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 7H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2Z" /><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" /></svg>
                </SelectTrigger>
                <SelectContent position="popper" sideOffset={4} className="z-[9999] max-h-[200px] overflow-y-auto rounded-2xl">
                  <SelectItem value="none" className="rounded-xl text-xs font-bold text-mirage-400">無</SelectItem>
                  {INVENTORY_CATEGORIES.map(cat => {
                    if (!groupedInventory[cat.id] || groupedInventory[cat.id].length === 0) return null;
                    return (
                      <SelectGroup key={cat.id}>
                        <SelectLabel className="text-[10px] text-mirage-500 border-b border-mirage-100 dark:border-mirage-800 mx-2 mt-1">
                          {cat.name}
                        </SelectLabel>
                        {groupedInventory[cat.id].map((i: any) => (
                          <SelectItem key={i.id} value={i.id} className="text-xs pl-6">{i.name}</SelectItem>
                        ))}
                      </SelectGroup>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
          )}
          <input type="text" placeholder="資源名稱" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="w-full h-full bg-transparent px-3 text-sm font-bold outline-none text-mirage-900 dark:text-mirage-50 placeholder:text-mirage-400" />
        </div>
      </div>

      <div className="flex items-center gap-2">
        <div className="flex bg-mirage-50 dark:bg-mirage-900 rounded-full p-1 border border-mirage-200 dark:border-mirage-800/50 shadow-sm">
          {[{ id: "dots", n: "●", t: "圓點" }, { id: "bar", n: "▬", t: "拉桿" }, { id: "number", n: "#", t: "數字" }].map(t => (
            <button key={t.id} title={t.t} onClick={() => setForm({ ...form, trackerType: t.id })} className={cn("w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-black transition-all outline-none", form.trackerType === t.id ? "bg-[#bb99ff] text-mirage-900 shadow-sm" : "text-mirage-400 hover:text-mirage-700")}>
              {t.n}
            </button>
          ))}
        </div>
        <div className="flex flex-1 bg-mirage-50 dark:bg-mirage-900 rounded-full p-1 border border-mirage-200 dark:border-mirage-800/50 shadow-sm">
          {[{ id: "short", n: "短休" }, { id: "long", n: "長休" }, { id: "none", n: "手動" }].map(t => (
            <button key={t.id} onClick={() => setForm({ ...form, restType: t.id })} className={cn("flex-1 h-7 rounded-full text-[10px] font-bold transition-all outline-none", form.restType === t.id ? "bg-[#bb99ff] text-mirage-900 shadow-sm" : "text-mirage-400 hover:text-mirage-700")}>
              {t.n}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5 shrink-0 bg-mirage-50 dark:bg-mirage-900 rounded-full px-2 py-1 border border-mirage-200 dark:border-mirage-800/50 shadow-sm">
          <label className="text-[10px] font-bold text-mirage-500 whitespace-nowrap">最大值</label>
          <Input type="number" value={form.max} onChange={e => setForm({ ...form, max: Number(e.target.value) })} className="w-10 h-7 text-center font-bold bg-white dark:bg-mirage-950 rounded-full border-none shadow-inner p-0" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" className="w-full h-9 flex justify-between items-center bg-mirage-50 dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 rounded-xl px-3 outline-none hover:bg-mirage-100 dark:hover:bg-mirage-800 shadow-sm">
              <div className="flex items-center gap-2">
                <div className={cn("w-4 h-4 rounded-full", THEME_COLORS[form.color]?.bg || "bg-amber-500")} />
                <span className="text-[11px] font-bold text-mirage-600 dark:text-mirage-300">外觀色彩</span>
              </div>
              <ChevronDownIcon className="size-4 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="z-[9999] w-auto p-2.5 rounded-2xl border-mirage-200 dark:border-mirage-800 bg-mirage-50 dark:bg-mirage-950 shadow-lg">
            <div className="grid grid-cols-6 gap-2">
              {Object.keys(THEME_COLORS).map(k => (
                <button key={k} onClick={() => setForm({ ...form, color: k })} className={cn("w-7 h-7 rounded-full flex items-center justify-center border-2 transition-all outline-none", form.color === k ? "border-[#bb99ff] scale-110 shadow-sm" : "border-transparent hover:scale-105 hover:bg-mirage-200 dark:hover:bg-mirage-800")}>
                  <div className={cn("w-4 h-4 rounded-full", THEME_COLORS[k].bg)} />
                </button>
              ))}
            </div>
          </PopoverContent>
        </Popover>

        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" className="w-full h-9 flex justify-between items-center bg-mirage-50 dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 rounded-xl px-3 outline-none hover:bg-mirage-100 dark:hover:bg-mirage-800 shadow-sm">
              <div className="flex items-center gap-2">
                <div className="text-mirage-600 dark:text-mirage-300">{TRACKER_ICONS[form.icon] || TRACKER_ICONS["circle"]}</div>
                <span className="text-[11px] font-bold text-mirage-600 dark:text-mirage-300">顯示圖示</span>
              </div>
              <ChevronDownIcon className="size-4 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="z-[9999] w-auto p-2.5 rounded-2xl border-mirage-200 dark:border-mirage-800 bg-mirage-50 dark:bg-mirage-950 shadow-lg">
            <div className="grid grid-cols-6 gap-2">
              {Object.keys(TRACKER_ICONS).map(k => (
                <button key={k} onClick={() => setForm({ ...form, icon: k })} className={cn("w-7 h-7 rounded-xl flex items-center justify-center border-2 transition-colors outline-none", form.icon === k ? "border-[#bb99ff] text-[#bb99ff] bg-[#bb99ff]/10 shadow-sm" : "border-transparent text-mirage-500 hover:bg-mirage-200 dark:hover:bg-mirage-800")}>
                  {TRACKER_ICONS[k]}
                </button>
              ))}
            </div>
          </PopoverContent>
        </Popover>
      </div>

      <textarea className="flex min-h-[60px] w-full rounded-xl border border-mirage-200 dark:border-mirage-800/60 bg-mirage-50 dark:bg-mirage-900 px-3 py-2 text-[12px] font-normal text-mirage-800 dark:text-mirage-200 shadow-inner resize-none leading-relaxed focus:bg-mirage-100/50 dark:focus:bg-mirage-800/30 transition-colors outline-none [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:bg-mirage-300 dark:[&::-webkit-scrollbar-thumb]:bg-mirage-700 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-track]:bg-transparent" placeholder="資源說明 (選填)..." value={form.description || ""} onChange={e => setForm({ ...form, description: e.target.value })} />

      <div className="flex justify-end items-center mt-1 pt-2 border-t border-mirage-100 dark:border-mirage-800/50">
        <div className="flex gap-2">
          <Button variant="ghost" className="rounded-full font-bold text-xs h-8 px-4 text-mirage-500 hover:text-mirage-900 dark:hover:text-mirage-50" onClick={onCancel}>取消</Button>
          <Button style={{ backgroundColor: "#bb99ff", color: "#0f172a" }} className="rounded-full font-bold text-xs h-8 px-6 transition-opacity hover:opacity-80 shadow-sm border-none" onClick={() => onSave(form)} disabled={!form.name}>儲存</Button>
        </div>
      </div>
    </div>
  );
}

function JournalForm({ initialData, onSave, onCancel }: any) {
  const [form, setForm] = useState<any>(initialData || { title: "", content: "", color: "slate", tag: "none" });

  return (
    <div className="border border-primary/20 bg-white dark:bg-mirage-950 p-4 rounded-[1.5rem] shadow-inner flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <div className="flex-1 bg-mirage-50 dark:bg-mirage-900 rounded-xl border border-mirage-200 dark:border-mirage-800/60 shadow-sm overflow-hidden h-9 px-3">
          <input type="text" placeholder="筆記標題" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} className="w-full h-full bg-transparent text-sm font-bold outline-none text-mirage-900 dark:text-mirage-50" />
        </div>
        <Select value={form.tag || "none"} onValueChange={v => setForm({ ...form, tag: v })}>
          <SelectTrigger className="w-[100px] h-9 bg-mirage-50 dark:bg-mirage-900 rounded-xl font-bold text-xs border-mirage-200 dark:border-mirage-800 shadow-sm"><SelectValue placeholder="分類" /></SelectTrigger>
          <SelectContent className="rounded-xl z-[9999] max-h-[150px]">
            <SelectItem value="none" className="text-xs font-bold text-mirage-400">無標籤</SelectItem>
            {JOURNAL_TAGS.map(t => <SelectItem key={t.id} value={t.id} className={cn("font-bold text-xs", t.color)}>{t.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" className="w-full h-9 flex justify-between items-center bg-mirage-50 dark:bg-mirage-900 border-mirage-200 dark:border-mirage-800 rounded-xl px-3 outline-none hover:bg-mirage-100 dark:hover:bg-mirage-800 shadow-sm">
            <div className="flex items-center gap-2">
              <div className={cn("w-4 h-4 rounded-full", THEME_COLORS[form.color]?.bg || "bg-slate-500")} />
              <span className="text-[11px] font-bold text-mirage-600 dark:text-mirage-300">外觀色彩</span>
            </div>
            <ChevronDownIcon className="size-4 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="z-[9999] w-auto p-2.5 rounded-2xl border-mirage-200 dark:border-mirage-800 bg-mirage-50 dark:bg-mirage-950 shadow-lg">
          <div className="grid grid-cols-6 gap-2">
            {Object.keys(THEME_COLORS).map(k => (
              <button key={k} onClick={() => setForm({ ...form, color: k })} className={cn("w-7 h-7 rounded-full flex items-center justify-center border-2 transition-all outline-none", form.color === k ? "border-[#bb99ff] scale-110 shadow-sm" : "border-transparent hover:scale-105 hover:bg-mirage-200 dark:hover:bg-mirage-800")}>
                <div className={cn("w-4 h-4 rounded-full", THEME_COLORS[k].bg)} />
              </button>
            ))}
          </div>
        </PopoverContent>
      </Popover>

      <textarea className="flex min-h-[120px] w-full rounded-xl border border-mirage-200 dark:border-mirage-800/60 bg-mirage-50 dark:bg-mirage-900 px-3 py-2 text-[12px] font-normal text-mirage-800 dark:text-mirage-200 shadow-inner resize-none leading-relaxed focus:bg-mirage-100/50 dark:focus:bg-mirage-800/30 transition-colors outline-none [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:bg-mirage-300 dark:[&::-webkit-scrollbar-thumb]:bg-mirage-700 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-track]:bg-transparent" placeholder="筆記內容..." value={form.content} onChange={e => setForm({ ...form, content: e.target.value })} />

      <div className="flex justify-end items-center mt-1 pt-2 border-t border-mirage-100 dark:border-mirage-800/50">
        <div className="flex gap-2">
          <Button variant="ghost" className="rounded-full font-bold text-xs h-8 px-4 text-mirage-500 hover:text-mirage-900 dark:hover:text-mirage-50" onClick={onCancel}>取消</Button>
          <Button style={{ backgroundColor: "#bb99ff", color: "#0f172a" }} className="rounded-full font-bold text-xs h-8 px-6 transition-opacity hover:opacity-80 shadow-sm border-none" onClick={() => onSave(form)} disabled={!form.title}>儲存</Button>
        </div>
      </div>
    </div>
  );
}