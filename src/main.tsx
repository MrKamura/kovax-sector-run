import { registerSW } from "virtual:pwa-register";
import { createRoot } from "react-dom/client";
import "./globals.css";

// PWA auto-update only in production. In yarn dev the SW was triggering
// onNeedRefresh → full page reload right after launch (and fighting HMR).
if (import.meta.env.PROD) {
  const updateSW = registerSW({
    onNeedRefresh() {
      updateSW(true);
    },
    onOfflineReady() {
      console.log("App ready to work offline");
    },
  });
}

// Канонический UI — React. Native-ветка (nativeX / src/native/) заморожена, см. docs/MIGRATION.md
import App from "./App";

const rootElement = document.getElementById("root");
if (rootElement) {
  createRoot(rootElement).render(<App />);
} else {
  console.error("Root element not found");
}
