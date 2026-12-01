import { getSkillDef } from "../../server/game/shared/skills";
import { getEffectiveEnergyCost } from "../../server/game/shared/mutation";
import { gameStore } from "@/store/gameStore";

/** Bind 1–9 skill hotkeys while in-game (was useSkillHotkeys). */
export function attachSkillHotkeys(isEnabled: () => boolean): () => void {
  const handler = (e: KeyboardEvent) => {
    if (!isEnabled()) return;
    const key = e.key;
    if (key < "1" || key > "9") return;
    const active = document.activeElement;
    const tag = active?.tagName?.toLowerCase();
    if (tag === "input" || tag === "textarea") return;
    const index = key.charCodeAt(0) - "1".charCodeAt(0);
    const state = gameStore.getState();
    const baseSkills = (state.player?.skills ?? []).slice(0, 9);
    const skillId = baseSkills[index];
    const def = skillId ? getSkillDef(skillId) : null;
    const level = state.player?.mutations?.skillLevels?.[skillId ?? ""] ?? 0;
    const energyCost = def ? getEffectiveEnergyCost(def.energyCost, level) : 0;
    const energy = state.player?.resources?.scrap ?? 0;
    const cooldownEndsAt = Number(
      (skillId && state.skillCooldowns?.[skillId]) ?? 0
    );
    if (def && energy < energyCost) return;
    if (def && cooldownEndsAt > Date.now()) return;
    void state.triggerSkillSlot(index);
  };
  window.addEventListener("keydown", handler);
  return () => window.removeEventListener("keydown", handler);
}
