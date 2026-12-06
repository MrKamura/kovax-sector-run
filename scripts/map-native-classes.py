#!/usr/bin/env python3
"""Rewrite nativeX className strings to match app.css selectors."""
from __future__ import annotations

import os

ROOT = os.path.join(os.path.dirname(__file__), "..", "src", "components", "nativeX")

MAP = {
    "native-auth-wrapper": "authWrapper",
    "native-auth-card": "authCard",
    "native-auth-game-title": "authGameTitle",
    "native-auth-tabs": "authTabs",
    "native-tab-button": "tabButton",
    "native-tab-active": "tabActive",
    "native-auth-body": "authBody",
    "native-auth-label": "authLabel",
    "native-auth-input": "authInput",
    "native-primary-button": "primaryButton",
    "native-secondary-button": "secondaryButton",
    "native-error": "error",
    "native-nickname-wrapper": "authWrapper",
    "native-nickname-card": "authCard",
    "native-nickname-game-title": "authGameTitle",
    "native-nickname-title": "authTitle",
    "native-nickname-label": "authLabel",
    "native-nickname-input": "authInput",
    "native-ship-wrapper": "authWrapper",
    "native-ship-card": "authCard",
    "native-ship-game-title": "authGameTitle",
    "native-ship-title": "authTitle",
    "native-ship-grid": "shipGrid",
    "native-ship-container": "monsterButton",
    "native-ship-preview": "shipPreview",
    "native-ship-preview-fast": "shipPreviewFast",
    "native-ship-preview-tank": "shipPreviewTank",
    "native-ship-info": "monsterInfo",
    "native-ship-label-row": "monsterLabelRow",
    "native-ship-name": "monsterLabel",
    "native-ship-level": "monsterLevel",
    "native-ship-card-19": "shipChoiceCard19",
    "native-ship-card-20": "shipChoiceCard20",
    "native-splash-overlay": "splashOverlay",
    "native-splash-content": "splashContent",
    "native-splash-studio": "splashStudio",
    "native-splash-title": "splashTitle",
    "native-splash-fade-out": "splashFadeOut",
    "native-intro-story-overlay": "introStoryOverlay",
    "native-intro-story-content": "introStoryContent",
    "native-intro-story-text": "introStoryText",
    "native-intro-story-cursor": "introStoryCursor",
    "native-intro-story-proceed": "introStoryProceed",
    "native-intro-story-skip": "introStorySkip",
    "native-death-overlay": "deathOverlay",
    "native-death-card": "deathCard",
    "native-death-buttons": "deathButtons",
    "native-vengeance-respawn-button": "vengeanceRespawnButton",
    "native-level-up-overlay": "levelUpOverlay",
    "native-level-up-card": "levelUpCard",
    "native-exit-overlay": "exitOverlay",
    "native-quest-complete-overlay": "questCompleteOverlay",
    "native-quest-button": "questButton",
    "native-tournament-button": "tournamentButton",
    "native-tournament-button-icon": "tournamentButtonIcon",
    "native-mutation-button": "mutationButton",
    "native-mutation-button-icon": "mutationButtonIcon",
    "native-player-stats-wrapper": "playerPanel",
    "native-player-stats-card": "playerPanelInner",
    "native-player-stats-header": "playerHeader",
    "native-player-stats-exp-bar": "expBar",
    "native-player-stats-exp-fill": "expFill",
    "native-player-stats-exp-text": "expText",
    "native-player-stats-skill-bar": "skillBar skillBarSingleRow",
    "native-skill-slot": "skillSlot",
    "native-skill-slot-key": "skillSlotKey",
    "native-skill-slot-icon": "skillSlotIcon",
    "native-skill-slot-name": "skillSlotName",
    "native-skill-slot-cooldown": "skillSlotCooldown",
    "native-skill-slot-cost": "skillSlotCost",
    "native-skill-slot-empty": "skillSlotEmpty",
    "native-skill-slot-tooltip": "skillSlotTooltip",
    "native-skill-slot-tooltip-desc": "skillSlotTooltipDesc",
    "native-chat-wrapper": "chatPanel",
    "native-chat-card": "chatPanelInner",
    "native-chat-header": "chatHeader",
    "native-chat-list": "chatList",
    "native-chat-input-container": "chatInputRow",
    "native-chat-input": "chatInput",
    "native-chat-send": "chatSend",
    "native-chat-name": "chatName",
    "native-chat-text": "chatText",
    "native-chat-scope-btn": "chatScopeBtn",
    "native-chat-scope-active": "chatScopeActive",
    "native-quest-wrapper": "questTracker",
    "native-quest-card": "questTrackerCard",
    "native-quest-title": "questTrackerTitle",
    "native-quest-list": "questTrackerList",
    "native-quest-item": "questTrackerItem",
    "native-menu-overlay": "menuOverlay",
    "native-menu-card": "menuCard",
    "native-menu-header": "menuHeader",
    "native-menu-title-block": "menuTitleBlock",
    "native-menu-game-title": "menuGameTitle",
    "native-menu-title": "menuTitle",
    "native-menu-meta": "menuMeta",
    "native-menu-close": "menuClose",
    "native-menu-body": "menuBody",
    "native-menu-row": "menuRow",
    "native-menu-label": "menuLabel",
    "native-menu-value": "menuValue",
    "native-menu-slider": "menuSlider",
    "native-menu-actions": "menuActions",
    "native-monster-button": "monsterButton",
    "native-monster-info": "monsterInfo",
    "native-monster-label-row": "monsterLabelRow",
    "native-monster-label": "monsterLabel",
    "native-monster-level": "monsterLevel",
    "native-monster-stat-rows": "monsterStatRows",
    "native-monster-stat-row": "monsterStatRow",
    "native-monster-stat-name": "monsterStatName",
    "native-monster-stat-bar": "monsterStatBar",
    "native-monster-stat-fill": "monsterStatFill",
    "native-monster-stat-bar-value": "monsterStatBarValue",
    "native-tutorial-overlay": "tutorialOverlay",
    "native-tutorial-card": "tutorialCard",
    "native-tutorial-title": "tutorialTitle",
    "native-tutorial-list": "tutorialList",
    "native-tutorial-description": "tutorialDescription",
    "native-tutorial-ok-button": "tutorialOkButton",
}


def main() -> None:
    keys = sorted(MAP.keys(), key=len, reverse=True)
    updated = 0
    for dirpath, _, files in os.walk(ROOT):
        for name in files:
            if not name.endswith(".ts"):
                continue
            path = os.path.join(dirpath, name)
            raw = open(path, "rb").read()
            try:
                text = raw.decode("utf-8")
            except UnicodeDecodeError:
                text = raw.decode("cp1251", errors="replace")
            orig = text
            for key in keys:
                text = text.replace(key, MAP[key])
            if text != orig:
                open(path, "w", encoding="utf-8", newline="\n").write(text)
                updated += 1
                print("updated", path)
    print("files", updated)


if __name__ == "__main__":
    main()
