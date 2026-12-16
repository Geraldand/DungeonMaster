import { lazy, Suspense } from "react";
import OBR from "@owlbear-rodeo/sdk";
import { createRoot, Root } from "react-dom/client";
import { addThemeToBody } from "@/colorHelpers";
import "@/index.css";

const initialParams = new URLSearchParams(window.location.search);
const loadApp = () => import("./App");
const loadHotbar = () => import("./BG3HotbarApp");
const loadActionWorkshop = () => import("@/characterSheet/ActionWorkshopModal");
const loadSpellWorkshop = () => import("@/characterSheet/SpellWorkshopModal");
const loadSpellbook = () => import("@/characterSheet/SpellbookModal");
const loadJournal = () => import("@/characterSheet/JournalModal");
const loadGlossary = () => import("@/characterSheet/GlossaryManagerModal");
const loadRichText = () => import("@/characterSheet/RichTextEditorModal");

// Kick off active route chunk immediately in parallel with OBR.onReady()
if (initialParams.get("richTextSession")) loadRichText();
else if (initialParams.get("glossaryModal")) loadGlossary();
else if (initialParams.get("journalTokenId")) loadJournal();
else if (initialParams.get("spellbookTokenId")) loadSpellbook();
else if (initialParams.get("spellWorkshopTokenId")) loadSpellWorkshop();
else if (initialParams.get("workshopTokenId")) loadActionWorkshop();
else if (initialParams.get("hotbarTokenId")) loadHotbar();
else loadApp();

const App = lazy(loadApp);
const BG3HotbarApp = lazy(loadHotbar);
const ActionWorkshopModal = lazy(loadActionWorkshop);
const SpellWorkshopModal = lazy(loadSpellWorkshop);
const SpellbookModal = lazy(loadSpellbook);
const JournalModal = lazy(loadJournal);
const GlossaryManagerModal = lazy(loadGlossary);
const RichTextEditorModal = lazy(loadRichText);

let root: Root | null = null;

function LoadingFallback() {
  return (
    <div className="fixed inset-0 flex items-center justify-center bg-mirage-50 dark:bg-mirage-950 text-mirage-500 dark:text-mirage-400 text-xs font-bold">
      載入中...
    </div>
  );
}

OBR.onReady(() => {
  OBR.theme.getTheme().then((theme) => addThemeToBody(theme.mode));
  OBR.theme.onChange((t) => addThemeToBody(t.mode));

  const urlParams = new URLSearchParams(window.location.search);
  const hotbarTokenId = urlParams.get("hotbarTokenId");
  const workshopTokenId = urlParams.get("workshopTokenId");
  const spellWorkshopTokenId = urlParams.get("spellWorkshopTokenId");
  const spellbookTokenId = urlParams.get("spellbookTokenId");
  const journalTokenId = urlParams.get("journalTokenId");
  const glossaryModal = urlParams.get("glossaryModal");
  const richTextSession = urlParams.get("richTextSession");

  if (!root) {
    root = createRoot(document.getElementById("app") as HTMLDivElement);
  }

  let content: JSX.Element;
  if (richTextSession) {
    content = <RichTextEditorModal standalone={true} sessionId={richTextSession} />;
  } else if (glossaryModal) {
    content = <GlossaryManagerModal standalone={true} />;
  } else if (journalTokenId) {
    content = <JournalModal tokenId={journalTokenId} initialCardId={urlParams.get("cardId")} />;
  } else if (spellbookTokenId) {
    content = <SpellbookModal tokenId={spellbookTokenId} />;
  } else if (spellWorkshopTokenId) {
    const defLvlParam = urlParams.get("defaultLevel");
    content = (
      <SpellWorkshopModal
        tokenId={spellWorkshopTokenId}
        spellId={urlParams.get("spellId")}
        defaultLevel={defLvlParam !== null ? Number(defLvlParam) : undefined}
        initialMode={urlParams.get("mode")}
      />
    );
  } else if (workshopTokenId) {
    content = (
      <ActionWorkshopModal
        tokenId={workshopTokenId}
        actionId={urlParams.get("actionId")}
        defaultTag={urlParams.get("defaultTag")}
        initialMode={urlParams.get("mode")}
      />
    );
  } else if (hotbarTokenId) {
    content = <BG3HotbarApp tokenId={hotbarTokenId} />;
  } else {
    content = <App />;
  }

  root.render(<Suspense fallback={<LoadingFallback />}>{content}</Suspense>);
});