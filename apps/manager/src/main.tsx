import React from "react";
import ReactDOM from "react-dom/client";
import "@munchkin-multilang/ui/fonts.css";
import "./app/styles/global.css";
import { App } from "./app/App";
import { createBackend } from "./platform";

if (import.meta.env.DEV) {
  // StyleX dev CSS + HMR runtime (only in Vite dev; the production build
  // ships compiled CSS extracted by @stylexjs/unplugin).
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = "/virtual:stylex.css";
  document.head.appendChild(link);
  const runtimeModule: string = "/@id/virtual:stylex:runtime";
  void import(/* @vite-ignore */ runtimeModule);
}

const root = document.getElementById("root");
if (!root) throw new Error("Root element not found");

const backend = createBackend();

ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <App backend={backend} />
  </React.StrictMode>,
);
