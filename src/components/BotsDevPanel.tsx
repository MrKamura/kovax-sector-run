import { useCallback, useEffect, useState } from "react";
import styles from "@/page.module.css";

type BotsStatus = {
  running: boolean;
  count: number;
  baseUrl: string;
  autoStart: boolean;
};

type BotDetail = {
  email: string;
  nickname: string | null;
  level: number;
  sectorId: string | null;
  health: number;
  maxHealth: number;
  tokens: number;
  purchasedSkills: string[];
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
  const [botDetails, setBotDetails] = useState<BotDetail[]>([]);
  const [count, setCount] = useState(3);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [movingBot, setMovingBot] = useState<string | null>(null);
  const [targetSectors, setTargetSectors] = useState<Record<string, string>>({});

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await request<{ bots: BotsStatus; details: BotDetail[] }>("/api/dev/bots");
      setStatus(data.bots);
      setBotDetails(data.details ?? []);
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

  const moveBot = async (email: string, sectorId: string) => {
    setMovingBot(email);
    setError(null);
    try {
      await request<{ ok: boolean; message: string }>("/api/dev/bots/move", {
        method: "POST",
        body: JSON.stringify({ email, sectorId }),
      });
      // Refresh to get updated data
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to move bot.");
    } finally {
      setMovingBot(null);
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

          {/* Bot Details */}
          {botDetails.length > 0 && (
            <div style={{ marginTop: 20 }}>
              <h3 style={{ fontSize: 16, marginBottom: 12, color: '#e7e3d8' }}>Информация о ботах</h3>
              <div style={{ display: 'grid', gap: 12 }}>
                {botDetails.map((bot) => (
                  <div
                    key={bot.email}
                    style={{
                      padding: 12,
                      border: '1px solid #2c3644',
                      borderRadius: 8,
                      background: '#1a1f28',
                    }}
                  >
                    <div style={{ fontWeight: 600, marginBottom: 8, color: '#4ade80' }}>
                      {bot.nickname ?? bot.email}
                    </div>
                    <div style={{ fontSize: 13, color: '#aaa', display: 'grid', gap: 4 }}>
                      <div>Уровень: {bot.level}</div>
                      <div>Сектор: {bot.sectorId ?? 'не определён'}</div>
                      <div>Здоровье: {bot.health} / {bot.maxHealth}</div>
                      <div>Токены: {bot.tokens}</div>
                      <div>Навыки: {bot.purchasedSkills.length > 0 ? bot.purchasedSkills.join(', ') : 'нет'}</div>
                    </div>
                    
                    {/* Move controls */}
                    <div style={{ marginTop: 10, display: 'flex', gap: 8, alignItems: 'center' }}>
                      <input
                        type="text"
                        placeholder="ID сектора (например L1-01)"
                        value={targetSectors[bot.email] ?? ''}
                        onChange={(e) => setTargetSectors(prev => ({ ...prev, [bot.email]: e.target.value }))}
                        style={{
                          flex: 1,
                          padding: '6px 10px',
                          border: '1px solid #2c3644',
                          borderRadius: 6,
                          background: '#232a35',
                          color: '#e7e3d8',
                          fontSize: 12,
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => void moveBot(bot.email, targetSectors[bot.email] ?? '')}
                        disabled={movingBot === bot.email || !(targetSectors[bot.email] ?? '').trim()}
                        style={{
                          padding: '6px 12px',
                          border: '1px solid #2c3644',
                          borderRadius: 6,
                          background: '#232a35',
                          color: '#e7e3d8',
                          fontSize: 12,
                          cursor: movingBot === bot.email ? 'not-allowed' : 'pointer',
                          opacity: movingBot === bot.email ? 0.5 : 1,
                        }}
                      >
                        {movingBot === bot.email ? 'Перемещение...' : 'Переместить'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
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