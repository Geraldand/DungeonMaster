import OBR from "@owlbear-rodeo/sdk";
import { createRoot, Root } from "react-dom/client";
import App from "./App";
import BG3HotbarApp from "./BG3HotbarApp";
import ActionWorkshopModal from "@/characterSheet/ActionWorkshopModal";
import SpellWorkshopModal from "@/characterSheet/SpellWorkshopModal";
import SpellbookModal from "@/characterSheet/SpellbookModal";
import JournalModal from "@/characterSheet/JournalModal";
import { addThemeToBody } from "@/colorHelpers";
import "@/index.css";

let root: Root | null = null;

OBR.onReady(async () => {
  const theme = await OBR.theme.getTheme();
  addThemeToBody(theme.mode);

  OBR.theme.onChange((t) => addThemeToBody(t.mode));

  const urlParams = new URLSearchParams(window.location.search);
  const hotbarTokenId = urlParams.get("hotbarTokenId");
  const workshopTokenId = urlParams.get("workshopTokenId");
  const spellWorkshopTokenId = urlParams.get("spellWorkshopTokenId");
  const spellbookTokenId = urlParams.get("spellbookTokenId");
  const journalTokenId = urlParams.get("journalTokenId");

  if (!root) {
    root = createRoot(document.getElementById("app") as HTMLDivElement);
  }

  if (journalTokenId) {
    root.render(
      <JournalModal tokenId={journalTokenId} initialCardId={urlParams.get("cardId")} />
    );
  } else if (spellbookTokenId) {
    root.render(<SpellbookModal tokenId={spellbookTokenId} />);
  } else if (spellWorkshopTokenId) {
    const defLvlParam = urlParams.get("defaultLevel");
    root.render(
      <SpellWorkshopModal
        tokenId={spellWorkshopTokenId}
        spellId={urlParams.get("spellId")}
        defaultLevel={defLvlParam !== null ? Number(defLvlParam) : undefined}
        initialMode={urlParams.get("mode")}
      />
    );
  } else if (workshopTokenId) {
    root.render(
      <ActionWorkshopModal
        tokenId={workshopTokenId}
        actionId={urlParams.get("actionId")}
        defaultTag={urlParams.get("defaultTag")}
        initialMode={urlParams.get("mode")}
      />
    );
  } else if (hotbarTokenId) {
    root.render(<BG3HotbarApp tokenId={hotbarTokenId} />);
  } else {
    root.render(<App />);
  }
});