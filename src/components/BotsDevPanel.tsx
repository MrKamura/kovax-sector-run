import { useCallback, useEffect, useState } from "react";
import styles from "@/page.module.css";

type BotsStatus = {
  running: boolean;
  count: number;
  baseUrl: string;
  autoStart: boolean;
};

type BotsDevPanelProps = {
  onClose: () => void;
};

const request = async <T,>(path: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(path, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers as Record<string, string> | undefined),
    },
    ...init,
  });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    throw new Error(data.error ?? `Request failed with status ${response.status}`);
  }
  return data;
};

export function BotsDevPanel({ onClose }: BotsDevPanelProps) {
  const [status, setStatus] = useState<BotsStatus | null>(null);
  const [count, setCount] = useState(3);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await request<{ bots: BotsStatus }>("/api/dev/bots");
      setStatus(data.bots);
      setCount(data.bots.count);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load bots status.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const run = async (action: "start" | "stop" | "restart") => {
    setLoading(true);
    setError(null);
    try {
      const data = await request<{ bots: BotsStatus }>(`/api/dev/bots/${action}`, {
        method: "POST",
        body: JSON.stringify({ count }),
      });
      setStatus(data.bots);
    } catch (e) {
      setError(e instanceof Error ? e.message : `Failed to ${action} bots.`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.menuOverlay} onClick={onClose} role="presentation">
      <div className={styles.menuCard} onClick={(e) => e.stopPropagation()}>
        <div className={styles.menuHeader}>
          <div className={styles.menuTitleBlock}>
            <h2 className={styles.menuTitle}>Панель управления ботами</h2>
            <div className={styles.menuMeta}>
              {status
                ? status.running
                  ? `Запущено: ${status.count} · ${status.baseUrl}`
                  : `Остановлено · автозапуск: ${status.autoStart ? "вкл" : "выкл"}`
                : "Загрузка статуса..."}
            </div>
          </div>
          <button type="button" className={styles.menuClose} onClick={onClose}>
            ✕
          </button>
        </div>

        <div className={styles.menuBody}>
          <p className={styles.menuHint}>
            Боты подключаются как обычные игроки через REST и WebSocket. Панель доступна только администраторам в режиме разработчика.
          </p>

          <div className={styles.menuRow}>
            <span className={styles.menuLabel}>Количество ботов</span>
            <input
              className={styles.menuSlider}
              type="number"
              min={1}
              max={10}
              value={count}
              onChange={(e) => setCount(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
            />
          </div>

          <div className={styles.buttonGroup}>
            <button
              type="button"
              className={styles.primaryButton}
              onClick={() => void run("start")}
              disabled={loading || status?.running === true}
            >
              Запустить
            </button>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => void run("stop")}
              disabled={loading || status?.running !== true}
            >
              Остановить
            </button>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => void run("restart")}
              disabled={loading}
            >
              Перезапустить
            </button>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => void refresh()}
              disabled={loading}
            >
              Обновить
            </button>
          </div>

          {error && <div className={styles.menuHint}>Ошибка: {error}</div>}
        </div>

        <div className={styles.menuActions}>
          <button type="button" className={styles.secondaryButton} onClick={onClose}>
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
}