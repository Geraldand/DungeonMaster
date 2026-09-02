import OBR from "@owlbear-rodeo/sdk";
import { createRoot, Root } from "react-dom/client";
import App from "./App";
import BG3HotbarApp from "./BG3HotbarApp";
import { addThemeToBody } from "@/colorHelpers";
import "@/index.css";

let root: Root | null = null;

OBR.onReady(async () => {
  const theme = await OBR.theme.getTheme();
  addThemeToBody(theme.mode);
  
  OBR.theme.onChange((t) => addThemeToBody(t.mode));

  const urlParams = new URLSearchParams(window.location.search);
  const hotbarTokenId = urlParams.get("hotbarTokenId");

  if (!root) {
    root = createRoot(document.getElementById("app") as HTMLDivElement);
  }
  
  if (hotbarTokenId) {
    root.render(<BG3HotbarApp tokenId={hotbarTokenId} />);
  } else {
    root.render(<App />);
  }
});