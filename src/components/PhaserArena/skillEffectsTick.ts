import * as Phaser from "phaser";
import { gameStore } from "../../store/gameStore";
import { SPAWN_IMMUNITY_UNTIL_FIRST_ACTION } from "./constants";

/**
 * Context for skill buff HUD ticks + hotkeys.
 */
export interface SkillEffectsTickContext {
  invulnerableUntil: number;
  invulnerableText?: Phaser.GameObjects.Text;
  speedBuffText?: Phaser.GameObjects.Text;
  healingBuffText?: Phaser.GameObjects.Text;
  furyBuffText?: Phaser.GameObjects.Text;
  teleportCastText?: Phaser.GameObjects.Text;
  teleportChannelGraphics?: Phaser.GameObjects.Graphics;
  setTeleportChannelGraphics: (
    g: Phaser.GameObjects.Graphics | undefined
  ) => void;
  furyFlameEmitter?: Phaser.GameObjects.Particles.ParticleEmitter;
  skillKeys?: Phaser.Input.Keyboard.Key[];
  isChatInputFocused: () => boolean;
  isInvulnerable: () => boolean;
  player: Phaser.Physics.Arcade.Sprite;
  add: Phaser.GameObjects.GameObjectFactory;
}

/**
 * Buff text timers, fury flame, skill hotkeys, expire activeSkillEffect.
 */
export function handleSkillEffectsTick(context: SkillEffectsTickContext): void {
  const {
    invulnerableUntil,
    invulnerableText,
    speedBuffText,
    healingBuffText,
    furyBuffText,
    teleportCastText,
    furyFlameEmitter,
    skillKeys,
    isChatInputFocused,
    isInvulnerable,
    player,
    add,
  } = context;

  if (invulnerableText) {
    const remaining = invulnerableUntil - Date.now();
    if (remaining > 0) {
      const label =
        remaining >= SPAWN_IMMUNITY_UNTIL_FIRST_ACTION / 2
          ? "Невосприимчивость: до первого действия"
          : `Невосприимчивость: ${(remaining / 1000).toFixed(1)} сек.`;
      invulnerableText.setText(label);
      invulnerableText.setPosition(player.x, player.y - 86);
      invulnerableText.setDepth(player.depth + 5);
    } else {
      invulnerableText.setText("");
    }
  }

  if (speedBuffText) {
    const speedEffect = gameStore.getState().activeSkillEffect;
    const speedActive =
      speedEffect?.skillId === "movement_speed_5s" &&
      (speedEffect?.expiresAt ?? 0) > Date.now();
    if (speedActive && speedEffect?.expiresAt) {
      const remaining = speedEffect.expiresAt - Date.now();
      speedBuffText.setText(`Ускорение: ${(remaining / 1000).toFixed(1)} сек.`);
      speedBuffText.setPosition(player.x, player.y - 100);
      speedBuffText.setDepth(player.depth + 5);
    } else {
      speedBuffText.setText("");
    }
  }

  if (healingBuffText) {
    const healingEffect = gameStore.getState().activeSkillEffect;
    const healingActive =
      healingEffect?.skillId === "healing_5s" &&
      (healingEffect?.expiresAt ?? 0) > Date.now();
    if (healingActive && healingEffect?.expiresAt) {
      const remaining = healingEffect.expiresAt - Date.now();
      healingBuffText.setText(`Лечение: ${(remaining / 1000).toFixed(1)} сек.`);
      healingBuffText.setPosition(player.x, player.y - 114);
      healingBuffText.setDepth(player.depth + 5);
    } else {
      healingBuffText.setText("");
    }
  }

  if (furyBuffText) {
    const furyEffect = gameStore.getState().activeSkillEffect;
    const furyActive =
      furyEffect?.skillId === "fury_7s" &&
      (furyEffect?.expiresAt ?? 0) > Date.now();
    if (furyActive && furyEffect?.expiresAt) {
      const remaining = furyEffect.expiresAt - Date.now();
      furyBuffText.setText(`Ярость: ${(remaining / 1000).toFixed(1)} сек.`);
      furyBuffText.setPosition(player.x, player.y - 128);
      furyBuffText.setDepth(player.depth + 5);
    } else {
      furyBuffText.setText("");
    }
  }

  if (teleportCastText) {
    const teleportEffect = gameStore.getState().activeSkillEffect;
    const teleportCasting =
      teleportEffect?.skillId === "teleport_3s" &&
      (teleportEffect?.expiresAt ?? 0) > Date.now();
    if (teleportCasting && teleportEffect?.expiresAt) {
      const remaining = teleportEffect.expiresAt - Date.now();
      teleportCastText.setText(`Телепорт: ${(remaining / 1000).toFixed(1)} сек.`);
      teleportCastText.setPosition(player.x, player.y - 142);
      teleportCastText.setDepth(player.depth + 5);
      let graphics = context.teleportChannelGraphics;
      if (!graphics) {
        graphics = add.graphics().setDepth((player.depth ?? 0) - 1);
        context.setTeleportChannelGraphics(graphics);
      }
      graphics.clear();
      const pulse = 0.25 + 0.12 * Math.sin(Date.now() / 120);
      graphics.fillStyle(0xb794f6, pulse);
      graphics.fillCircle(player.x, player.y, 36);
    } else {
      teleportCastText.setText("");
      if (context.teleportChannelGraphics) {
        context.teleportChannelGraphics.destroy();
        context.setTeleportChannelGraphics(undefined);
      }
    }
  }

  if (furyFlameEmitter) {
    const furyEffect = gameStore.getState().activeSkillEffect;
    const furyActive =
      furyEffect?.skillId === "fury_7s" &&
      (furyEffect?.expiresAt ?? 0) > Date.now();
    if (furyActive) {
      furyFlameEmitter.setPosition(player.x, player.y);
      furyFlameEmitter.setDepth(player.depth + 1);
      if (!furyFlameEmitter.emitting) furyFlameEmitter.start();
    } else if (furyFlameEmitter.emitting) {
      furyFlameEmitter.stop();
    }
  }

  if (skillKeys && !isChatInputFocused() && !isInvulnerable()) {
    const store = gameStore.getState();
    for (let i = 0; i < skillKeys.length; i++) {
      if (Phaser.Input.Keyboard.JustDown(skillKeys[i])) {
        void store.triggerSkillSlot(i);
        break;
      }
    }
  }

  const activeSkill = gameStore.getState().activeSkillEffect;
  if (activeSkill && Date.now() >= activeSkill.expiresAt) {
    gameStore.getState().setActiveSkillEffect(null);
  }
}
