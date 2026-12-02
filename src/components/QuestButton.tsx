import { useState, useEffect } from "react";
import { useGameStore, gameStore } from "@/store/gameStore";
import {
  useBuildQuestList,
  useCanTakeAnyQuest,
} from "@/lib/questAvailability";
import { startQuest, cancelQuest } from "@/lib/questActions";
import { getCurrentSocket, setGlobalSocket } from "@/lib/globalSocket";
import styles from "@/page.module.css";

interface QuestInfo {
  sectorId: string;
  sectorName: string;
  questType: "mob_kills" | "pvp_kills";
  available: boolean;
  completedAt: number | null;
  timeUntilReset: number | null;
  isActive: boolean;
}

export function QuestButton() {
  const activeQuests = useGameStore((s) => s.activeQuests);
  const currentSectorQuestInfo = useGameStore((s) => s.currentSectorQuestInfo);
  const currentSectorPvpAllowed = useGameStore((s) => s.currentSectorPvpAllowed);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedQuest, setSelectedQuest] = useState<QuestInfo | null>(null);
  const [currentTime, setCurrentTime] = useState(() => Date.now());

  // Обновляем время каждую секунду (для таймеров и определения истёкших квестов)
  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const socket = getCurrentSocket();
    if (!socket) {
      return;
    }

    const onClose = () => {
      setGlobalSocket(null);
    };

    socket.addEventListener("close", onClose);
    return () => {
      socket.removeEventListener("close", onClose);
    };
  }, []);

  const quests = useBuildQuestList(
    activeQuests,
    currentSectorQuestInfo,
    currentSectorPvpAllowed,
    currentTime
  );

  const canTakeAnyQuest = useCanTakeAnyQuest(quests);

  const handleStartQuest = async (questType: "mob_kills" | "pvp_kills") => {
    const result = await startQuest(questType);

    if (!result) {
      return;
    }

    const socket = getCurrentSocket();
    if (!socket) {
      return;
    }

    const messageHandler = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === "quest_progress" && data.quest) {
          setIsModalOpen(false);
          setSelectedQuest(null);

          if (data.quest.questType === questType) {
            const currentQuests = gameStore.getState().activeQuests;
            const existingIndex = currentQuests.findIndex(
              (q) => q?.id === data.quest.id
            );
            const updatedQuests = [...currentQuests];
            if (existingIndex >= 0) {
              updatedQuests[existingIndex] = data.quest;
            } else {
              updatedQuests.push(data.quest);
            }
            gameStore.getState().setActiveQuests(updatedQuests);
          }
          socket.removeEventListener("message", messageHandler);
        } else if (data.type === "quest_progress" && data.error) {
          console.error("Quest error:", data.error);
          alert(data.error);
          socket.removeEventListener("message", messageHandler);
        }
      } catch {
        // ignore non-JSON frames
      }
    };

    socket.addEventListener("message", messageHandler);
    setTimeout(() => {
      socket.removeEventListener("message", messageHandler);
    }, 5000);
  };

  const handleCancelQuest = () => {
    if (selectedQuest) {
      cancelQuest(selectedQuest.questType);
      setIsModalOpen(false);
      setSelectedQuest(null);
    } else {
      console.warn("No quest selected for cancellation");
    }
  };

  const formatTimeUntilReset = (ms: number): string => {
    const hours = Math.floor(ms / (1000 * 60 * 60));
    const minutes = Math.floor((ms % (1000 * 60 * 60)) / (1000 * 60));
    return `${hours}:${minutes.toString().padStart(2, "0")}`;
  };

  const getQuestInfo = (questType: "mob_kills" | "pvp_kills") => {
    if (questType === "pvp_kills") {
      return {
        title: "PvP квест",
        description: "Убейте 3 других игроков и не погибните",
        conditions: [
          "Убить 3 игроков в секторе",
          "Не погибнуть во время выполнения квеста",
          "Время на выполнение: 10 минут",
          "Квест можно выполнить один раз в сутки",
        ],
        rewards: {
          exp: 500,
          tokens: 150,
        },
      };
    } else {
      return {
        title: "Квест на убийство мобов",
        description: "Убейте 20 мобов в текущем секторе за ограниченное время",
        conditions: [
          "Убить 20 мобов в секторе",
          "Время на выполнение: 5 минут",
          "Квест можно выполнить один раз в сутки",
        ],
        rewards: {
          exp: 250,
          tokens: 75,
        },
      };
    }
  };

  const isSocketReady = !!getCurrentSocket();
  
  // Добавляем эффект для проверки состояния сокета
  useEffect(() => {
    if (!isSocketReady) {
      const checkSocket = setInterval(() => {
        if (getCurrentSocket()) {
          console.log("Socket became ready!");
          clearInterval(checkSocket);
          // Можно обновлять UI или показывать уведомление
        }
      }, 500);
      
      return () => clearInterval(checkSocket);
    }
  }, [isSocketReady]);

  return (
    <div style={{ position: "relative" }}>
      <button
        type="button"
        className={styles.questButton}
        onClick={() => {
          const socket = getCurrentSocket();
          if (socket && socket.readyState === WebSocket.OPEN) {
            setIsModalOpen(true);
          } else {
            console.log("Cannot open quest panel, socket not ready:", socket?.readyState);
          }
        }}
        title={isSocketReady ? "Ежедневный квест" : "Подключение к серверу..."}
      >
        <span className={styles.questButtonIcon}>📋</span>
        {canTakeAnyQuest && isSocketReady && (
          <span className={styles.questButtonBadge}>!</span>
        )}
      </button>

      {isModalOpen && (
        <>
          <div className={styles.questPanelOverlay} onClick={() => {
            setIsModalOpen(false);
            setSelectedQuest(null);
          }} />
          <div className={styles.questPanel} onClick={(e) => e.stopPropagation()}>
            <div className={styles.questModalHeader}>
              <h2 className={styles.questModalTitle}>Ежедневные квесты</h2>
              <button
                type="button"
                className={styles.questModalClose}
                onClick={() => {
                  setIsModalOpen(false);
                  setSelectedQuest(null);
                }}
              >
                ×
              </button>
            </div>

            {selectedQuest ? (
              // Детали выбранного квеста
              <div className={styles.questModalContent}>
                <button
                  type="button"
                  className={styles.questModalBack}
                  onClick={() => setSelectedQuest(null)}
                >
                  ← Назад к списку
                </button>
                {(() => {
                  const info = getQuestInfo(selectedQuest.questType);
                  return (
                    <>
                      <p className={styles.questModalDescription}>{info.description}</p>

                      <div className={styles.questModalSection}>
                        <h3 className={styles.questModalSectionTitle}>Условия:</h3>
                        <ul className={styles.questModalConditions}>
                          {info.conditions.map((condition, index) => (
                            <li key={index}>{condition}</li>
                          ))}
                        </ul>
                      </div>

                      <div className={styles.questModalSection}>
                        <h3 className={styles.questModalSectionTitle}>Награда:</h3>
                        <div className={styles.questModalRewards}>
                          <div className={styles.questModalReward}>
                            <span className={styles.questModalRewardIcon}>⭐</span>
                            <span>+{info.rewards.exp} опыта</span>
                          </div>
                          <div className={styles.questModalReward}>
                            <span className={styles.questModalRewardIcon}>💰</span>
                            <span>+{info.rewards.tokens} токенов</span>
                          </div>
                        </div>
                      </div>

                      {selectedQuest.isActive ? (
                        <button
                          type="button"
                          className={styles.questModalCancelButton}
                          onClick={handleCancelQuest}
                        >
                          Отказаться
                        </button>
                      ) : selectedQuest.available ? (
                        <button
                          type="button"
                          className={styles.questModalStartButton}
                          onClick={() => handleStartQuest(selectedQuest.questType)}
                        >
                          Приступить
                        </button>
                      ) : null}
                    </>
                  );
                })()}
              </div>
            ) : (
              // Список квестов
              <div className={styles.questModalContent}>
                <div className={styles.questList}>
                  {quests.map((quest) => (
                    <div
                      key={`${quest.sectorId}-${quest.questType}`}
                      className={`${styles.questListItem} ${
                        !quest.available && !quest.isActive ? styles.questListItemCompleted : ""
                      } ${quest.isActive ? styles.questListItemActive : ""} ${
                        quest.available && !quest.isActive ? styles.questListItemClickable : ""
                      }`}
                      onClick={() => {
                        if (quest.available && !quest.isActive) {
                          setSelectedQuest(quest);
                        } else if (quest.isActive) {
                          setSelectedQuest(quest);
                        }
                      }}
                    >
                      <div className={styles.questListItemHeader}>
                        <span className={styles.questListItemTitle}>
                          {quest.questType === "pvp_kills" ? "PvP квест" : "Квест на мобов"}
                        </span>
                        {quest.isActive && (
                          <span className={styles.questListItemBadge}>Активен</span>
                        )}
                        {!quest.available && !quest.isActive && (
                          <span className={styles.questListItemBadgeCompleted}>Выполнен</span>
                        )}
                      </div>
                      {!quest.available && !quest.isActive && quest.timeUntilReset !== null && (
                        <div className={styles.questListItemResetTime}>
                          Обновление через: {formatTimeUntilReset(quest.timeUntilReset)}
                        </div>
                      )}
                      {quest.available && !quest.isActive && (
                        <div className={styles.questListItemHint}>
                          Нажмите, чтобы принять квест
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
