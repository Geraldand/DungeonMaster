import React from "react";
import { getMergedArray } from "@/metadataHelpers/metadataHelpers";
import { getPluginId, PLUGIN_METADATA_ID } from "@/getPluginId";
import { useTokenState, useTokenDispatch } from "../TokenContext";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { UploadIcon } from "@radix-ui/react-icons";
import { cn } from "@/lib/utils";
import { rollDice } from "../diceLink";
import { playClickSound, handleNumberWheel, computeActivePassiveBonuses } from "../SheetComponents";
import { ABILITY_NAMES, SKILL_GROUPS, SKILLS_INFO } from "@/constants/dndSettings";
import {
  ABILITIES_METADATA_ID,
  SAVES_METADATA_ID,
  SKILLS_METADATA_ID,
  ACTIONS_METADATA_ID,
  SPELLS_METADATA_ID,
  HEALTH_METADATA_ID,
  MAX_HEALTH_METADATA_ID,
  TEMP_HEALTH_METADATA_ID,
  ARMOR_CLASS_METADATA_ID,
  LEVEL_METADATA_ID,
  SPELLCASTING_ABILITY_METADATA_ID,
  SPELL_SLOTS_METADATA_ID,
} from "@/metadataHelpers/itemMetadataIds";
import {
  getAbilityModifier,
  getProficiencyBonus,
  getSaveBonus,
  formatModifier,
} from "@/dndCalculations";

export default function StatsTab() {
  const { token, isReadOnly } = useTokenState();
  const { updateTokenData, updateMultipleTokenData } = useTokenDispatch() as any; // 取得批量更新方法

  const rawMetadata = (token.item.metadata[PLUGIN_METADATA_ID] as Record<string, any>) || {};
  const passiveTotals = computeActivePassiveBonuses(token.actions || []);

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const json = JSON.parse(event.target?.result as string);
        const updates: Record<string, any> = {};
        
        // 原有核心數值
        if (json.abilities) updates[ABILITIES_METADATA_ID] = json.abilities;
        if (json.saves) updates[SAVES_METADATA_ID] = json.saves;
        if (json.skills) updates[SKILLS_METADATA_ID] = json.skills;
        if (json.actions) updates[ACTIONS_METADATA_ID] = json.actions;
        if (json.spells) updates[SPELLS_METADATA_ID] = json.spells;
        if (json.health !== undefined) updates[HEALTH_METADATA_ID] = Number(json.health);
        if (json.maxHealth !== undefined) updates[MAX_HEALTH_METADATA_ID] = Number(json.maxHealth);
        if (json.tempHealth !== undefined) updates[TEMP_HEALTH_METADATA_ID] = Number(json.tempHealth);
        if (json.armorClass !== undefined) updates[ARMOR_CLASS_METADATA_ID] = Number(json.armorClass);
        if (json.level !== undefined) updates[LEVEL_METADATA_ID] = Number(json.level);
        if (json.spellcastingAbility) updates[SPELLCASTING_ABILITY_METADATA_ID] = json.spellcastingAbility;
        if (json.spellSlots) updates[SPELL_SLOTS_METADATA_ID] = json.spellSlots;
        
        // 完整生活、背包與外觀狀態
        if (json.spellThemeOverride) updates["spellThemeOverride"] = json.spellThemeOverride;
        if (json.inventory) updates["inventory"] = json.inventory;
        if (json.currency) updates["currency"] = json.currency;
        if (json.trackers) updates["trackers"] = json.trackers;
        if (json.journalCards) updates["journalCards"] = json.journalCards;

        // 資訊面板細節 (經驗值、生命骰、死亡豁免、英雄激勵)
        if (json.xp !== undefined) updates["xp"] = Number(json.xp);
        if (json.deathSaves !== undefined) updates["deathSaves"] = json.deathSaves;
        if (json.hitDiceType !== undefined) updates["hitDiceType"] = json.hitDiceType;
        if (json.currentHitDice !== undefined) updates["currentHitDice"] = Number(json.currentHitDice);
        if (json.heroicInspiration !== undefined) updates["heroicInspiration"] = Boolean(json.heroicInspiration);

        // 介面排版與預設項目狀態
        if (json.actionOrder) updates["actionOrder"] = json.actionOrder;
        if (json.tagOrder) updates["tagOrder"] = json.tagOrder;
        if (json.deletedDefaults) updates["deletedDefaults"] = json.deletedDefaults;
        
        await updateMultipleTokenData(updates);
        alert("角色所有資料已完整匯入成功！");
      } catch (err) {
        alert("匯入失敗，請確認 JSON 檔案格式是否正確。");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleExport = () => {
    playClickSound();

    // 透過 getMergedArray 將分散儲存的獨立物件提取出來
    const trackers = getMergedArray<any>(token.item, getPluginId("trackers"), "trackers");
    const journalCards = getMergedArray<any>(token.item, getPluginId("journalCards"), "journalCards");

    const dataToExport = {
      // 核心數值
      abilities: token.abilities,
      saves: token.saves,
      skills: token.skills,
      actions: token.actions,
      spells: token.spells,
      health: token.health,
      maxHealth: token.maxHealth,
      tempHealth: token.tempHealth,
      armorClass: token.armorClass,
      level: token.level,
      spellcastingAbility: token.spellcastingAbility,
      spellSlots: token.spellSlots,

      // 完整生活、背包與外觀狀態
      spellThemeOverride: token.spellThemeOverride,
      inventory: token.inventory,
      currency: token.currency,
      trackers: trackers,
      journalCards: journalCards,

      // 資訊面板細節 (經驗值、生命骰、死亡豁免、英雄激勵)
      xp: rawMetadata.xp || 0,
      deathSaves: rawMetadata.deathSaves || { successes: 0, failures: 0 },
      hitDiceType: rawMetadata.hitDiceType || "d8",
      currentHitDice: rawMetadata.currentHitDice !== undefined ? rawMetadata.currentHitDice : token.level,
      heroicInspiration: rawMetadata.heroicInspiration || false,

      // 介面排版與預設項目狀態
      actionOrder: token.actionOrder,
      tagOrder: token.tagOrder,
      deletedDefaults: token.deletedDefaults
    };
    
    const blob = new Blob([JSON.stringify(dataToExport, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(token.item as any).text?.plainText || token.item.name || "Character"}_Sheet.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="m-0 flex flex-col gap-6">
      <div className="grid grid-cols-6 gap-2">
        {(Object.keys(ABILITY_NAMES) as Array<keyof typeof ABILITY_NAMES>).map((ab) => {
          const saveExtra = passiveTotals.all_saves + passiveTotals.saves[ab];
          const totalSave = getSaveBonus(ab, token.abilities, token.saves, token.level) + saveExtra;
          return (
            <div key={ab} className="flex flex-col items-center bg-mirage-100/50 dark:bg-mirage-900/40 rounded-2xl p-2 shadow-sm">
              <span className="text-[10px] font-bold text-mirage-500 mb-0.5">{ABILITY_NAMES[ab]}</span>
              <button onClick={() => { playClickSound(); rollDice("1d20", getAbilityModifier(token.abilities[ab]), `${ABILITY_NAMES[ab]}檢定`); }} className="text-[17px] font-black text-primary dark:text-primary-dark my-0.5 leading-none cursor-pointer hover:scale-125 hover:-translate-y-0.5 transition-transform outline-none hover:text-sky-500" title={`進行${ABILITY_NAMES[ab]}檢定`}>
                {formatModifier(getAbilityModifier(token.abilities[ab]))}
              </button>
              <Input readOnly={isReadOnly} type="number" onWheel={handleNumberWheel} className="w-10 h-6 text-center text-xs font-bold bg-white dark:bg-mirage-950 rounded-full border-none shadow-sm p-0 mt-1 focus:ring-1 focus:ring-primary" value={token.abilities[ab]} onChange={(e) => updateTokenData(ABILITIES_METADATA_ID, { ...token.abilities, [ab]: Number(e.target.value) })} />
              <div className="flex flex-col items-center gap-0.5 text-xs mt-2 border-t border-mirage-200/50 dark:border-mirage-800/50 w-full pt-1.5 justify-center">
                <Checkbox disabled={isReadOnly} checked={token.saves[ab]} onCheckedChange={(checked) => { playClickSound(); updateTokenData(SAVES_METADATA_ID, { ...token.saves, [ab]: !!checked }); }} className="w-3.5 h-3.5 rounded-full border-mirage-300 dark:border-mirage-700 data-[state=checked]:bg-primary data-[state=checked]:border-primary" />
                <button
                  onClick={() => { playClickSound(); rollDice("1d20", totalSave, `${ABILITY_NAMES[ab]}豁免`); }}
                  className={cn(
                    "font-bold text-xs hover:text-sky-500 hover:scale-125 hover:-translate-y-0.5 transition-transform outline-none cursor-pointer",
                    saveExtra !== 0 ? "text-[#bb99ff] font-black" : "text-primary dark:text-primary-dark"
                  )}
                  title={`進行${ABILITY_NAMES[ab]}豁免檢定`}
                >
                  {formatModifier(totalSave)}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-3 gap-3">
        {[
          { key: "perception", label: "被動察覺", ability: "wis" },
          { key: "insight", label: "被動洞悉", ability: "wis" },
          { key: "investigation", label: "被動調查", ability: "int" }
        ].map(passive => {
          const profState = token.skills[passive.key] || 0;
          const mod = getAbilityModifier(token.abilities[passive.ability as keyof typeof token.abilities]);
          const pb = getProficiencyBonus(token.level);
          const extra = passiveTotals.all_skills + (passiveTotals.skills[passive.key] || 0);
          const passiveScore = 10 + mod + profState * pb + extra;

          return (
            <div key={passive.key} className="flex flex-col items-center justify-center bg-mirage-100/50 dark:bg-mirage-900/40 rounded-xl py-2.5 shadow-sm">
              <span className="text-xs sm:text-sm font-black text-mirage-700 dark:text-mirage-300 flex items-center gap-1 mb-0.5 text-center">
                <span>{passive.label}</span>
              </span>
              <span className={cn("text-lg font-bold", extra !== 0 ? "text-[#bb99ff]" : "text-mirage-500 dark:text-mirage-400")}>
                {passiveScore}
              </span>
            </div>
          );
        })}
      </div>

      <div className="flex flex-col gap-4">
        <h3 className="text-sm font-black text-mirage-400 ml-2">技能熟練度</h3>
        {SKILL_GROUPS.map(group => (
          <div key={group.ability} className={cn("rounded-[2rem] p-4 bg-white dark:bg-mirage-900/40 shadow-sm", group.color)}>
            <div className="text-xs font-bold mb-3 opacity-70 border-b border-current/10 pb-2">{group.label}</div>
            <div className="grid grid-cols-2 gap-x-5 gap-y-1">
              {group.skills.map(skillKey => {
                const profState = token.skills[skillKey] || 0;
                const mod = getAbilityModifier(token.abilities[group.ability as keyof typeof token.abilities]);
                const pb = getProficiencyBonus(token.level);
                const skillExtra = passiveTotals.all_skills + (passiveTotals.skills[skillKey] || 0);
                const totalBonus = mod + profState * pb + skillExtra;
                const skillInfo = SKILLS_INFO[skillKey];

                return (
                  <div
                    key={skillKey}
                    title={skillInfo.desc}
                    className="flex items-center justify-between py-1.5 px-2 rounded-xl hover:bg-mirage-800/80 transition-colors cursor-pointer group/skillbox"
                    onClick={() => { if (!isReadOnly) { playClickSound(); updateTokenData(SKILLS_METADATA_ID, { ...token.skills, [skillKey]: (profState + 1) % 3 }); } }}
                  >
                    <div className="flex items-center gap-2.5 overflow-hidden">
                      <span className={cn("w-4 h-4 shrink-0 rounded-full flex items-center justify-center text-[10px] font-black border-2 transition-all", profState === 1 ? "bg-sky-500 border-sky-500 text-white shadow-sm scale-110" : profState === 2 ? "bg-amber-400 border-amber-400 text-amber-950 shadow-sm scale-125" : "border-mirage-300 dark:border-mirage-700 bg-transparent text-transparent group-hover/skillbox:border-mirage-500")}>{profState === 1 ? "●" : profState === 2 ? "★" : ""}</span>
                      <button
                        onClick={(e) => { e.stopPropagation(); playClickSound(); rollDice("1d20", totalBonus, `${skillInfo.name}檢定`); }}
                        className="text-sm font-bold truncate outline-none transition-colors text-left hover:text-[#bb99ff]"
                      >
                        {skillInfo.name}
                      </button>
                    </div>
                    <button
                      onClick={(e) => { e.stopPropagation(); playClickSound(); rollDice("1d20", totalBonus, `${skillInfo.name}檢定`); }}
                      className={cn(
                        "text-sm font-bold font-mono shrink-0 transition-all outline-none hover:scale-125 hover:-translate-y-0.5 hover:text-[#bb99ff]",
                        skillExtra !== 0
                          ? "text-[#bb99ff]"
                          : profState === 2
                          ? "text-amber-600 dark:text-amber-400"
                          : profState === 1
                          ? "text-sky-500"
                          : "opacity-60"
                      )}
                    >
                      {profState === 0 && skillExtra === 0 ? `(${formatModifier(totalBonus)})` : formatModifier(totalBonus)}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {!isReadOnly && (
        <div className="mt-2 pt-2 flex gap-2">
          <label className="flex-1 flex items-center justify-center gap-2 w-full bg-mirage-100/50 dark:bg-mirage-900/50 hover:bg-mirage-200 dark:hover:bg-mirage-800 text-mirage-600 dark:text-mirage-300 font-bold py-3 text-sm rounded-full cursor-pointer transition-colors shadow-sm hover:text-[#bb99ff]">
            <UploadIcon className="size-5" /> <span>匯入 JSON</span>
            <input type="file" accept=".json" className="hidden" onChange={handleImport} />
          </label>
          <button onClick={handleExport} className="flex-1 flex items-center justify-center gap-2 bg-mirage-100/50 dark:bg-mirage-900/50 hover:bg-mirage-200 dark:hover:bg-mirage-800 text-mirage-600 dark:text-mirage-300 font-bold py-3 text-sm rounded-full cursor-pointer transition-colors shadow-sm hover:text-sky-400 outline-none">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            <span>匯出 JSON</span>
          </button>
        </div>
      )}
    </div>
  );
}