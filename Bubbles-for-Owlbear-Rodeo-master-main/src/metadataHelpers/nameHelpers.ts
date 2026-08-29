import OBR, { Item } from "@owlbear-rodeo/sdk";
import { getSelectedItems } from "./itemMetadataHelpers";
import { getPluginId } from "@/getPluginId";

// 🚀 補回遺失的常數，讓其他檔案可以成功 import
export const NAME_METADATA_ID = "name";

export async function writeNameToSelectedItem(
  name: string,
  updateName = false,
) {
  const selectedItems = await getSelectedItems();
  if (selectedItems.length !== 1) {
    throw (
      "Selection exceeded max length, expected 1, got: " + selectedItems.length
    );
  }
  await OBR.scene.items.updateItems(selectedItems, (items) => {
    for (let item of items) {
      item.metadata[getPluginId(NAME_METADATA_ID)] = name;
      if (updateName) item.name = name;
    }
  });
}

// 🚀 我們剛剛寫好的強大 getName 邏輯
export function getName(item: any, fallback: boolean = true): string {
  if (!item) return fallback ? "未命名" : "";

  // 1. 優先讀取地圖上的文字標籤 (text.plainText)
  if (item.text && item.text.plainText && item.text.plainText.trim() !== "") {
    return item.text.plainText;
  }
  
  // 2. 其次讀取檔案原名
  if (item.name && item.name.trim() !== "") {
    return item.name;
  }

  // 3. 再次才是舊有的 Metadata 名稱
  const metadataName = item.metadata?.[getPluginId(NAME_METADATA_ID)];
  if (typeof metadataName === "string" && metadataName.trim() !== "") {
    return metadataName;
  }

  return fallback ? "未命名" : "";
}

// 🚀 補回遺失的舊函式
export async function getSelectedItemNameProperty() {
  const selectedItems = await getSelectedItems();
  if (selectedItems.length !== 1) {
    throw (
      "Selection exceeded max length, expected 1, got: " + selectedItems.length
    );
  }
  return selectedItems[0].name;
}