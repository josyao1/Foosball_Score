import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { retireRecordPreview } from "./lib/retirePreview";
import { App } from "./App";
import { StoreProvider } from "./lib/store";
import { withLeagueAccess } from "./components/LeagueAccess";
import "./styles.css";
import "./game-scoreboards.css";
import "./designs.css";
import "./sides.css";
import "./live-scoring.css";
import "./scroll-behavior.css";
import "./mobile.css";
retireRecordPreview();
const root = createRoot(document.getElementById("root")!);
withLeagueAccess(root, () => root.render(
  <StrictMode>
    <BrowserRouter>
      <StoreProvider>
        <App />
      </StoreProvider>
    </BrowserRouter>
  </StrictMode>,
));
