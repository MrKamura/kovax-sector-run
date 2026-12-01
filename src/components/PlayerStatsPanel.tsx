import { useEffect, useRef } from "react";
import styles from "@/page.module.css";
import { getSkillDef } from "../../server/game/shared/skills";

type PlayerStatsPanelProps = {
  nickname: string | null;
  playerLevel: number;
  exp: number;
  expToNext: number;
  expRatio: number;
  resources: { scrap: number; tokens: number };
  skillSlots: string[];
  skillLevels?: Record<string, number>;
  skillCooldowns: Record<string, number>;
  playerInSafeZone: boolean;
  isDead: boolean;
  draggedSkillSlot: number | null;
  onDragStart: (index: number) => void;
  onDragEnd: () => void;
  onSkillTrigger: (index: number) => void;
  onSetSkillSlots: (slots: string[]) => void;
};

export function PlayerStatsPanel({
  nickname,
  playerLevel,
  exp,
  expToNext,
  expRatio,
  resources,
  skillSlots,
  skillLevels = {},
  skillCooldowns,
  playerInSafeZone,
  isDead,
  draggedSkillSlot,
  onDragStart,
  onDragEnd,
  onSkillTrigger,
  onSetSkillSlots,
}: PlayerStatsPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Simple implementation - will be replaced with native component later
    const panel = panelRef.current;
    if (!panel) return;

    // Clear existing content
    panel.innerHTML = '';

    // Create a simple player stats display
    const statsDiv = document.createElement('div');
    statsDiv.className = styles.playerStatsPanel;

    // Player info
    const header = document.createElement('div');
    header.className = styles.playerHeader;
    header.textContent = nickname || 'Player';
    statsDiv.appendChild(header);

    // Level and XP
    const levelDiv = document.createElement('div');
    levelDiv.className = styles.playerLevel;
    levelDiv.textContent = `Level ${playerLevel}`;
    statsDiv.appendChild(levelDiv);

    const expDiv = document.createElement('div');
    expDiv.className = styles.playerExp;
    expDiv.textContent = `XP: ${exp}/${expToNext}`;
    statsDiv.appendChild(expDiv);

    // Resources
    const resourcesDiv = document.createElement('div');
    resourcesDiv.className = styles.playerResources;
    resourcesDiv.innerHTML = `
      <span>Scrap: ${resources.scrap}</span>
      <span>Tokens: ${resources.tokens}</span>
    `;
    statsDiv.appendChild(resourcesDiv);

    // Skill slots
    const skillsDiv = document.createElement('div');
    skillsDiv.className = styles.playerSkills;

    skillSlots.forEach((skillId, index) => {
      const skillDef = getSkillDef(skillId);
      const slotDiv = document.createElement('div');
      slotDiv.className = `${styles.skillSlot} ${draggedSkillSlot === index ? styles.dragging : ''}`;
      slotDiv.draggable = true;
      slotDiv.dataset.index = String(index);
      
      if (skillDef) {
        slotDiv.title = skillDef.name;
        slotDiv.textContent = skillDef.name.substring(0, 3);
      } else {
        slotDiv.textContent = '—';
      }

      // Drag events
      slotDiv.addEventListener('dragstart', (e) => {
        onDragStart(index);
      });
      slotDiv.addEventListener('dragover', (e) => {
        e.preventDefault();
      });
      slotDiv.addEventListener('drop', (e) => {
        e.preventDefault();
        if (draggedSkillSlot !== null && draggedSkillSlot !== index) {
          const newSlots = [...skillSlots];
          newSlots[draggedSkillSlot] = skillSlots[index];
          newSlots[index] = skillSlots[draggedSkillSlot];
          onSetSkillSlots(newSlots);
        }
        onDragEnd();
      });
      slotDiv.addEventListener('click', () => onSkillTrigger(index));

      skillsDiv.appendChild(slotDiv);
    });

    panel.appendChild(statsDiv);

    return () => {
      panel.innerHTML = '';
    };
  }, [
    nickname,
    playerLevel,
    exp,
    expToNext,
    expRatio,
    resources,
    skillSlots,
    skillLevels,
    skillCooldowns,
    playerInSafeZone,
    isDead,
    draggedSkillSlot,
    onDragStart,
    onDragEnd,
    onSkillTrigger,
    onSetSkillSlots,
  ]);

  return <div ref={panelRef} className={styles.playerStatsPanel} />;
}
