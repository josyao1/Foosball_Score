import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { retireRecordPreview } from "./lib/retirePreview";
import { App } from "./App";
import { StoreProvider } from "./lib/store";
import "./styles.css";
import "./game-scoreboards.css";
import "./designs.css";
import "./sides.css";
import "./live-scoring.css";
import "./scroll-behavior.css";
import "./mobile.css";
import { seedDunkPreview } from "./dunkPreview";

retireRecordPreview();
seedDunkPreview().then(() => {
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <BrowserRouter>
        <StoreProvider>
          <App />
        </StoreProvider>
      </BrowserRouter>
    </StrictMode>,
  );
}).catch(() => {
  document.getElementById("root")!.textContent = "Could not open the preview. Refresh to try again.";
});
