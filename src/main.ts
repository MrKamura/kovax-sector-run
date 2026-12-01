/**
 * ⚠️ QUARANTINE (мёртвая native-ветка, заморожена).
 * Не является entry point: `index.html` грузит `src/main.tsx` (React).
 * Этот файл существует только как черновик native-приложения.
 * Подробности: docs/MIGRATION.md
 */
import "./globals.css";
import "./app.css";
import { startNativeApp } from "./native/NativeApp";

console.log("[main.ts] Loading CSS...");
console.log("[main.ts] document.readyState:", document.readyState);
console.log("[main.ts] document.body:", document.body);
console.log("[main.ts] root element:", document.getElementById("root"));

// Wait for DOM to be ready if needed
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => {
    console.log("[main.ts] DOMContentLoaded event fired");
    try {
      console.log("[main.ts] Starting NativeApp...");
      const app = startNativeApp();
      console.log("[main.ts] NativeApp started, app:", app);
    } catch (error) {
      console.error("[main.ts] Error starting NativeApp:", error);
    }
  });
} else {
  try {
    console.log("[main.ts] Starting NativeApp...");
    const app = startNativeApp();
    console.log("[main.ts] NativeApp started, app:", app);
  } catch (error) {
    console.error("[main.ts] Error starting NativeApp:", error);
  }
}
