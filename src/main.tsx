import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { retireRecordPreview } from "./lib/retirePreview";
import { selectProfile } from './lib/profile';
import { App } from "./App";
import { StoreProvider } from "./lib/store";
import "./styles.css";
import "./game-scoreboards.css";
import "./designs.css";
import "./sides.css";
import "./live-scoring.css";
import "./scroll-behavior.css";
import "./mobile.css";
if (import.meta.env.VITE_TOURNAMENT_SANDBOX === 'yes' && new URLSearchParams(location.search).get('demo') === 'three-cups') {
  selectProfile('Josh');
}
retireRecordPreview();
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <StoreProvider>
        <App />
      </StoreProvider>
    </BrowserRouter>
  </StrictMode>,
);
