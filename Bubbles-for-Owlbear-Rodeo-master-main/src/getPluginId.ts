export const PLUGIN_ID = "com.yourname.character-sheet-extension";
export const PLUGIN_METADATA_ID = `${PLUGIN_ID}/metadata`;

export function getPluginId(path: string) {
  return `${PLUGIN_ID}/${path}`;
}