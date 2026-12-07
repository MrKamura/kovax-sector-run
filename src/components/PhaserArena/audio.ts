/** Музыка по грейду: 1=белый, 2=зелёный, 3=жёлтый, 4=фиолетовый, 5=золотой. */
const MUSIC_BY_GRADE: Record<number, string> = {
  1: "/assets/music/let-the-games-begin-21858.mp3",
  2: "/assets/music/psychronic-fight-for-the-future-336841.mp3",
  3: "/assets/music/psychronic-wacky-fight-317983.mp3",
  4: "/assets/music/psychronic-cosmic-starfighter-314414.mp3",
  5: "/assets/music/inono777-boss-hard-433751.mp3",
};

/** Нормализация громкости по трекам. */
const MUSIC_GRADE_GAIN: Record<number, number> = {
  1: 1,
  2: 0.9,
  3: 0.88,
  4: 0.85,
  5: 0.82,
};

function getNormalizedMusicVolume(baseVol: number, grade: number): number {
  const g = Math.max(1, Math.min(5, grade));
  const gain = MUSIC_GRADE_GAIN[g] ?? 1;
  return Math.min(1, Math.max(0, baseVol * gain));
}

export type AudioManagerState = {
  musicVolume?: number;
  sfxVolume?: number;
  lowHealthActive?: boolean;
};

export type AudioManagerOptions = {
  getState: () => AudioManagerState;
  getCurrentSectorLevel: () => number;
  setCurrentSectorLevel: (level: number) => void;
};

function getMainMusicUrlForGrade(grade: number): string {
  const g = Math.max(1, Math.min(5, grade));
  return MUSIC_BY_GRADE[g] ?? MUSIC_BY_GRADE[1];
}

export type AudioManager = {
  ensureAudioContext(): AudioContext;
  unlockAudio(): void;
  getAudioUnlocked(): boolean;
  startMusic(): void;
  switchMainMusicToSectorLevel(level: number): void;
  stopMusic(): void;
  startLowHealthMusic(): void;
  stopLowHealthMusic(): void;
  updateVolumes(state: AudioManagerState): void;
  playLaserSound(): void;
  startContinuousLaserSound(sfxVol: number): void;
  stopContinuousLaserSound(): void;
  playPickupSound(): void;
  playExplosionSound(): void;
  playEnemyHitSound(): void;
  playEnemyAttackSound(): void;
  playLevelUpFanfare(): void;
  playHeartbeatSound(): void;
  playShipHitSound(): void;
  playLightningCrackSound(): void;
};

export function createAudioManager(
  options: AudioManagerOptions
): AudioManager {
  const { getState, getCurrentSectorLevel, setCurrentSectorLevel } = options;
  let audioContext: AudioContext | undefined;
  let audioUnlocked = false;
  let musicTrack: HTMLAudioElement | undefined;
  /** Bumps on every main-track replace so stale `play()` cannot overlap. */
  let musicGeneration = 0;
  let lowHealthMusicTrack: HTMLAudioElement | undefined;
  let continuousLaserSound: HTMLAudioElement | undefined;
  let continuousLaserSynthetic: { oscillator: OscillatorNode; gain: GainNode } | undefined;

  function disposeHtmlAudio(track: HTMLAudioElement | undefined): void {
    if (!track) return;
    try {
      track.pause();
      track.removeAttribute("src");
      track.load();
    } catch {
      // ignore
    }
  }

  function ensureAudioContext(): AudioContext {
    if (audioContext?.state === "closed") {
      audioContext = undefined;
    }
    if (!audioContext) {
      const AudioCtx =
        typeof window !== "undefined"
          ? (window.AudioContext ||
              (window as Window & { webkitAudioContext?: typeof AudioContext })
                .webkitAudioContext)
          : null;
      if (AudioCtx) {
        audioContext = new AudioCtx();
      }
    }
    if (!audioContext) throw new Error("AudioContext not available");
    return audioContext;
  }

  function unlockAudio(): void {
    try {
      const context = ensureAudioContext();
      if (context.state === "suspended") {
        void context.resume().then(() => {
          audioUnlocked = context.state === "running";
          startMusic();
        }).catch(() => {
          audioUnlocked = false;
        });
        return;
      }
      audioUnlocked = context.state === "running";
      startMusic();
    } catch {
      audioUnlocked = false;
    }
  }

  function startMusic(): void {
    if (musicTrack || !audioUnlocked) return;
    try {
      const context = ensureAudioContext();
      if (context.state !== "running") return;
      const raw = getCurrentSectorLevel();
      const grade = Number.isFinite(raw) && raw >= 1 && raw <= 5 ? raw : 1;
      const url = getMainMusicUrlForGrade(grade);
      const gen = ++musicGeneration;
      const track = new Audio(url);
      track.loop = true;
      const musicVol = getState().musicVolume ?? 0.45;
      track.volume = getNormalizedMusicVolume(musicVol, grade);
      musicTrack = track;
      void track.play().then(() => {
        if (gen !== musicGeneration) disposeHtmlAudio(track);
      }).catch(() => {});
    } catch {
      // ignore
    }
  }

  function switchMainMusicToSectorLevel(grade: number): void {
    const safeGrade = Math.max(1, Math.min(5, Number(grade) || 1));
    const current = getCurrentSectorLevel();
    if (current === safeGrade && musicTrack) return;
    setCurrentSectorLevel(safeGrade);
    if (!audioUnlocked) return;
    if (!musicTrack) {
      startMusic();
      return;
    }
    const url = getMainMusicUrlForGrade(safeGrade);
    const musicVol = getState().musicVolume ?? 0.45;
    const baseVol = Math.max(0, Math.min(1, musicVol));
    const vol = getNormalizedMusicVolume(baseVol, safeGrade);
    const gen = ++musicGeneration;
    disposeHtmlAudio(musicTrack);
    musicTrack = undefined;
    const next = new Audio(url);
    next.loop = true;
    next.volume = vol;
    musicTrack = next;
    void next.play().then(() => {
      if (gen !== musicGeneration) {
        disposeHtmlAudio(next);
        return;
      }
    }).catch(() => {});
  }

  function stopMusic(): void {
    musicGeneration += 1;
    disposeHtmlAudio(musicTrack);
    musicTrack = undefined;
    stopLowHealthMusic();
  }

  /** Low-HP tension BGM is disabled; kept as no-op for call-site compatibility. */
  function startLowHealthMusic(): void {
    stopLowHealthMusic();
  }

  function stopLowHealthMusic(): void {
    disposeHtmlAudio(lowHealthMusicTrack);
    lowHealthMusicTrack = undefined;
  }

  function updateVolumes(state: AudioManagerState): void {
    const base = Math.max(0, Math.min(1, state.musicVolume ?? 0.45));
    const grade = getCurrentSectorLevel();
    if (musicTrack) musicTrack.volume = getNormalizedMusicVolume(base, grade);
  }

  function playLaserSound(): void {
    if (!audioUnlocked) return;
    const sfx = Math.max(0, Math.min(1, getState().sfxVolume ?? 0.55));
    const context = ensureAudioContext();
    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.08);
    gain.gain.setValueAtTime(0.05 * sfx, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(now);
    osc.stop(now + 0.12);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  }

  function startContinuousLaserSyntheticSound(sfxVol: number): void {
    if (!audioUnlocked) return;
    const context = ensureAudioContext();
    const osc = context.createOscillator();
    const gain = context.createGain();
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 800;
    filter.Q.value = 0.5;
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(220, context.currentTime);
    gain.gain.setValueAtTime(
      0.06 * Math.max(0, Math.min(1, sfxVol)),
      context.currentTime
    );
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(context.destination);
    osc.start(0);
    continuousLaserSynthetic = { oscillator: osc, gain };
  }

  function startContinuousLaserSound(sfxVol: number): void {
    if (typeof window === "undefined") return;
    const vol = Math.max(0, Math.min(1, sfxVol * 0.7));
    const sound = new Audio("/assets/sfx/continuous_laser.ogg");
    sound.loop = true;
    sound.volume = vol;
    sound
      .play()
      .then(() => {
        continuousLaserSound = sound;
      })
      .catch(() => {
        startContinuousLaserSyntheticSound(vol);
      });
  }

  function stopContinuousLaserSound(): void {
    if (continuousLaserSound) {
      continuousLaserSound.pause();
      continuousLaserSound.currentTime = 0;
      continuousLaserSound = undefined;
    }
    if (continuousLaserSynthetic) {
      try {
        continuousLaserSynthetic.oscillator.stop();
        continuousLaserSynthetic.oscillator.disconnect();
        continuousLaserSynthetic.gain.disconnect();
      } catch {
        // already stopped
      }
      continuousLaserSynthetic = undefined;
    }
  }

  function playPickupSound(): void {
    if (!audioUnlocked) return;
    const sfx = Math.max(0, Math.min(1, getState().sfxVolume ?? 0.55));
    const context = ensureAudioContext();
    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);
    gain.gain.setValueAtTime(0.05 * sfx, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(now);
    osc.stop(now + 0.14);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  }

  function playExplosionSound(): void {
    if (!audioUnlocked) return;
    const sfx = Math.max(0, Math.min(1, getState().sfxVolume ?? 0.55));
    const context = ensureAudioContext();
    const now = context.currentTime;
    const buffer = context.createBuffer(
      1,
      context.sampleRate * 0.25,
      context.sampleRate
    );
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1200;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.12 * sfx, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(context.destination);
    source.start(now);
    source.stop(now + 0.24);
  }

  function playEnemyHitSound(): void {
    if (!audioUnlocked) return;
    const sfx = Math.max(0, Math.min(1, getState().sfxVolume ?? 0.55));
    const context = ensureAudioContext();
    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    const minGain = 0.0001;
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.12);
    gain.gain.setValueAtTime(minGain, now);
    gain.gain.exponentialRampToValueAtTime(
      Math.max(minGain, 0.06 * sfx),
      now + 0.01
    );
    gain.gain.exponentialRampToValueAtTime(minGain, now + 0.14);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(now);
    osc.stop(now + 0.16);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  }

  function playEnemyAttackSound(): void {
    if (!audioUnlocked) return;
    const sfx = Math.max(0, Math.min(1, getState().sfxVolume ?? 0.55));
    const context = ensureAudioContext();
    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    const minGain = 0.0001;
    osc.type = "square";
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(70, now + 0.18);
    gain.gain.setValueAtTime(minGain, now);
    gain.gain.exponentialRampToValueAtTime(
      Math.max(minGain, 0.04 * sfx),
      now + 0.01
    );
    gain.gain.exponentialRampToValueAtTime(minGain, now + 0.2);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(now);
    osc.stop(now + 0.22);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  }

  function playLevelUpFanfare(): void {
    if (typeof window === "undefined") return;
    if (!audioUnlocked) return;
    const sfx = Math.max(0, Math.min(1, getState().sfxVolume ?? 0.55));
    const context = ensureAudioContext();
    const now = context.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + i * 0.12);
      gain.gain.setValueAtTime(0, now + i * 0.12);
      gain.gain.linearRampToValueAtTime(0.12 * sfx, now + i * 0.12 + 0.02);
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        now + i * 0.12 + 0.25
      );
      osc.connect(gain);
      gain.connect(context.destination);
      osc.start(now + i * 0.12);
      osc.stop(now + i * 0.12 + 0.26);
    });
  }

  function playHeartbeatSound(): void {
    if (!audioUnlocked) return;
    const vol =
      Math.max(0, Math.min(1, getState().sfxVolume ?? 0.55)) * 0.2;
    const context = ensureAudioContext();
    const now = context.currentTime;
    const playThump = (t: number) => {
      const osc = context.createOscillator();
      const gainNode = context.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(55, t);
      osc.frequency.exponentialRampToValueAtTime(35, t + 0.08);
      gainNode.gain.setValueAtTime(0, t);
      gainNode.gain.linearRampToValueAtTime(vol, t + 0.02);
      gainNode.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gainNode);
      gainNode.connect(context.destination);
      osc.start(t);
      osc.stop(t + 0.14);
    };
    playThump(now);
    playThump(now + 0.15);
  }

  function playShipHitSound(): void {
    if (!audioUnlocked) return;
    const sfx = Math.max(0, Math.min(1, getState().sfxVolume ?? 0.55));
    const context = ensureAudioContext();
    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.16);
    gain.gain.setValueAtTime(0.08 * sfx, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(now);
    osc.stop(now + 0.2);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  }

  /** Lightning crack sound — sharp, electric zap. */
  function playLightningCrackSound(): void {
    if (!audioUnlocked) return;
    const sfx = Math.max(0, Math.min(1, getState().sfxVolume ?? 0.55));
    const context = ensureAudioContext();
    const now = context.currentTime;
    
    // High-frequency buzz for electric crack
    const osc1 = context.createOscillator();
    const gain1 = context.createGain();
    osc1.type = "sawtooth";
    osc1.frequency.setValueAtTime(2000, now);
    osc1.frequency.exponentialRampToValueAtTime(100, now + 0.05);
    gain1.gain.setValueAtTime(0.15 * sfx, now);
    gain1.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    osc1.connect(gain1);
    gain1.connect(context.destination);
    osc1.start(now);
    osc1.stop(now + 0.1);
    
    // Low rumble for thunder
    const osc2 = context.createOscillator();
    const gain2 = context.createGain();
    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(80, now);
    osc2.frequency.exponentialRampToValueAtTime(30, now + 0.15);
    gain2.gain.setValueAtTime(0.1 * sfx, now);
    gain2.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
    osc2.connect(gain2);
    gain2.connect(context.destination);
    osc2.start(now);
    osc2.stop(now + 0.22);
    
    // Cleanup
    setTimeout(() => {
      osc1.disconnect();
      gain1.disconnect();
      osc2.disconnect();
      gain2.disconnect();
    }, 250);
  }

  return {
    ensureAudioContext,
    unlockAudio,
    getAudioUnlocked: () => audioUnlocked,
    startMusic,
    switchMainMusicToSectorLevel,
    stopMusic,
    startLowHealthMusic,
    stopLowHealthMusic,
    updateVolumes,
    playLaserSound,
    startContinuousLaserSound,
    stopContinuousLaserSound,
    playPickupSound,
    playExplosionSound,
    playEnemyHitSound,
    playEnemyAttackSound,
    playLevelUpFanfare,
    playHeartbeatSound,
    playShipHitSound,
    playLightningCrackSound,
  };
}
