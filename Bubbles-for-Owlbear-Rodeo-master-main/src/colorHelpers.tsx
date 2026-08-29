export function addThemeToBody(themeMode?: "DARK" | "LIGHT") {
  if (themeMode === undefined)
    themeMode = new URLSearchParams(document.location.search).get(
      "themeMode",
    ) as "DARK" | "LIGHT";
  if (themeMode === "DARK") document.body.classList.add("dark");
  else document.body.classList.remove("dark");
}

export type InputColor = "RED" | "GREEN" | "BLUE";
// 依據血量百分比回傳對應的動態顏色
export function getHpBarColor(currentHp: number, maxHp: number): string {
  if (maxHp <= 0) return "#22c55e"; // 預防除以零錯誤，預設為健康綠色
  
  const percent = (currentHp / maxHp) * 100;
  
  if (percent >= 100) return "#22c55e"; // 毫髮無傷 (100%): 綠色
  if (percent >= 75)  return "#84cc16"; // 略帶輕傷 (75% ~ 99%): 青檸色
  if (percent >= 50)  return "#eab308"; // 受到擦傷 (50% ~ 74%): 黃色
  if (percent >= 25)  return "#f97316"; // 傷痕累累 (25% ~ 49%): 橘色
  return "#ef4444";                     // 瀕臨崩潰 (低於 25%): 紅色
}