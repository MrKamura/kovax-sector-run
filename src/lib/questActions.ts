/**
 * Quest WebSocket actions
 * Provides functions for sending quest-related messages via WebSocket
 */

import { getCurrentSocket, sendSocketMessage } from "@/lib/globalSocket";

type QuestType = "mob_kills" | "pvp_kills";

/**
 * Start a quest. Resolves true if the start message was sent, false after retries fail.
 */
export async function startQuest(questType: QuestType): Promise<boolean> {
  if (trySendQuest(questType)) {
    return true;
  }

  return new Promise<boolean>((resolve) => {
    let attemptCount = 0;
    const maxAttempts = 5;

    const retryInterval = setInterval(() => {
      attemptCount += 1;
      if (trySendQuest(questType)) {
        clearInterval(retryInterval);
        resolve(true);
        return;
      }

      if (attemptCount >= maxAttempts) {
        clearInterval(retryInterval);
        console.error("Socket still not available after multiple retries");
        alert(
          "Не удалось подключиться к серверу. Пожалуйста, попробуйте еще раз через несколько секунд."
        );
        resolve(false);
      }
    }, 500);
  });
}

function trySendQuest(questType: QuestType): boolean {
  const socket = getCurrentSocket();
  if (!socket || socket.readyState !== WebSocket.OPEN) {
    return false;
  }
  sendSocketMessage({ type: "start_quest", questType });
  return true;
}

/**
 * Cancel an active quest
 */
export function cancelQuest(questType: QuestType): void {
  const socket = getCurrentSocket();
  if (!socket) {
    console.warn("Socket not available for canceling quest");
    return;
  }

  sendSocketMessage({
    type: "cancel_quest",
    questType,
  });
}
