import { registerSW } from "virtual:pwa-register";

// Register service worker for PWA
const updateSW = registerSW({
  onNeedRefresh() {
    // Auto-update: just reload
    updateSW(true);
  },
  onOfflineReady() {
    console.log("App ready to work offline");
  },
});

import { createRoot } from "react-dom/client";
import "./globals.css";

// Канонический UI — React. Native-ветка (nativeX / src/native/) заморожена, см. docs/MIGRATION.md
import App from "./App";

// Создать React root
const rootElement = document.getElementById("root");
if (rootElement) {
  createRoot(rootElement).render(<App />);
} else {
  console.error("Root element not found");
}