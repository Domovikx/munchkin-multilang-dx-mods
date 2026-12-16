import "@munchkin-multilang/ui/fonts.css";
import "./styles/global.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { setupI18n } from "../shared/i18n/i18n";
import { App } from "./App";

setupI18n();

const container = document.getElementById("root");
if (!container) throw new Error("Root element #root not found");

// Drop the static boot skeleton from index.html once React is ready to paint.
container.replaceChildren();

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
