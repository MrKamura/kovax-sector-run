/**
 * AI player bots — connect as real accounts via REST + /ws.
 * Farm, quests (mob/PvP), skills, asteroids, scrap, chat, black-hole sector travel.
 *
 * Local `yarn dev` auto-spawns this script after listen (see server/bootstrap.ts).
 * Manual:
 *   yarn bots
 *   yarn bots --base http://localhost:3000 --count 3
 * Opt out of auto-start: AUTO_BOTS=0
 */
import WebSocket from "ws";
import { MUTATION_SKILL_IDS, getSkillLevelCost } from "../server/game/shared/mutation";

type Enemy = {
  id: number;
  x: number;
  y: number;
  health: number;
  maxHealth: number;
  level: number;
  damage: number;
};
type Pickup = { id: number; resource: string; x: number; y: number; amount?: number };
type Asteroid = { id: number; x: number; y: number };
type BlackHole = {
  id: string;
  x: number;
  y: number;
  type?: string;
  targetSectorId?: string;
  targetLevel?: number;
  targetRequiredPlayerLevel?: number;
  appearsAt?: number;
  expiresAt: number;
};
type PresencePlayer = {
  userId: number;
  x: number;
  y: number;
  health?: number;
  isDead?: boolean;
  nickname?: string | null;
};

type BotConfig = {
  email: string;
  password: string;
  nickname: string;
  ship: "keeper19" | "keeper20";
  /** Prefer hunting over pickups */
  aggression: number;
  /** Chance per skill-check to buy/upgrade mutations */
  skillFocus: number;
  /** How eagerly they take black holes (0..1) */
  exploreFocus: number;
};

const DEFAULT_BOTS: BotConfig[] = [
  {
    email: "bot1@kovax.local",
    password: "botpass1234",
    nickname: "BotAlpha",
    ship: "keeper20",
    aggression: 0.9,
    skillFocus: 0.4,
    exploreFocus: 0.75,
  },
  {
    email: "bot2@kovax.local",
    password: "botpass1234",
    nickname: "BotBeta",
    ship: "keeper19",
    aggression: 0.7,
    skillFocus: 0.7,
    exploreFocus: 0.55,
  },
  {
    email: "bot3@kovax.local",
    password: "botpass1234",
    nickname: "BotGamma",
    ship: "keeper20",
    aggression: 0.85,
    skillFocus: 0.55,
    exploreFocus: 0.9,
  },
];

const TICK_MS = 100;
const MOVE_SPEED = 280;
const ATTACK_RANGE = 280;
const CONTACT_RANGE = 70;
const DAMAGE_COOLDOWN_MS = 150;
const HIT_INTERVAL_MS = 120;
const BLACK_HOLE_USE_RANGE = 85;
const SKILL_CHECK_MS = 15_000;
const QUEST_CHECK_MS = 8_000;
const CHAT_CHECK_MS = 45_000;
const TOURNAMENT_CHECK_MS = 90_000;
const SHELTER_CHECK_MS = 60_000;
const RESPAWN_DELAY_MS = 2_000;
const MIN_SECTOR_DWELL_MS = 40_000;
const MIN_PLAYER_LEVEL_FOR_SECTOR_LEVEL: Record<number, number> = {
  1: 1,
  2: 25,
  3: 50,
  4: 75,
  5: 100,
};

function parseArgs(argv: string[]) {
  let base = process.env.BOTS_BASE_URL || "http://localhost:3000";
  let count = 3;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--base" && argv[i + 1]) base = argv[++i];
    if (argv[i] === "--count" && argv[i + 1]) count = Math.max(1, Math.min(10, Number(argv[++i]) || 3));
  }
  return { base: base.replace(/\/$/, ""), count };
}

function extractSessionCookie(setCookie: string | null): string | null {
  if (!setCookie) return null;
  const parts = setCookie.split(/,(?=\s*[^;=]+=)/);
  for (const p of parts) {
    const m = p.match(/session=([^;]+)/);
    if (m) return m[1];
  }
  return null;
}

function dist(ax: number, ay: number, bx: number, by: number) {
  return Math.hypot(ax - bx, ay - by);
}

function playerDamageForLevel(level: number, ship: string) {
  const base = 12 + Math.max(0, level - 1) * 2;
  const mod = ship === "keeper20" ? 1.2 : ship === "keeper19" ? 0.85 : 1;
  return Math.round(base * mod);
}

class AiBot {
  private session: string | null = null;
  private ws: WebSocket | null = null;
  private x = 400;
  private y = 400;
  private rotation = 0;
  private health = 100;
  private maxHealth = 100;
  private level = 1;
  private isDead = false;
  private invulnerableUntil = 0;
  private sectorId = "L1-01";
  private sectorLevel = 1;
  private sectorGrade = 1;
  private sectorWidth = 4400;
  private sectorHeight = 3200;
  private pvpAllowed = false;
  private enemies: Enemy[] = [];
  private pickups: Pickup[] = [];
  private asteroids: Asteroid[] = [];
  private blackHoles: BlackHole[] = [];
  private others: PresencePlayer[] = [];
  private questActive = false;
  private questAvailable = true;
  private pvpQuestActive = false;
  private pvpQuestAvailable = false;
  private lastHitAt = 0;
  private lastDamageAt = 0;
  private lastSkillCheck = 0;
  private lastQuestCheck = 0;
  private lastChatCheck = 0;
  private lastTournamentCheck = 0;
  private lastShelterCheck = 0;
  private lastLogAt = 0;
  private tickTimer: NodeJS.Timeout | null = null;
  private connected = false;
  private tokensGuess = 0;
  private scrapGuess = 0;
  private safeZone: { x: number; y: number; radius: number; expiresAt: number } | null = null;
  private furyExpiresAt = 0;
  private immunityCooldownUntil = 0;
  private teleportCooldownUntil = 0;
  private gravityCooldownUntil = 0;
  private deathNotified = false;
  private respawnAt = 0;
  private damageInFlight = false;
  private userId: number | null = null;
  private killedByUserId = 0;
  private sectorEnteredAt = Date.now();
  private warping = false;
  private purchasedSkills = new Set<string>();

  constructor(
    private readonly baseUrl: string,
    private readonly cfg: BotConfig
  ) {}

  async start(): Promise<void> {
    await this.ensureAccount();
    await this.connectWs();
    this.tickTimer = setInterval(() => this.tick(), TICK_MS);
    console.log(`[${this.cfg.nickname}] online as ${this.cfg.email}`);
  }

  stop(): void {
    if (this.tickTimer) clearInterval(this.tickTimer);
    this.tickTimer = null;
    try {
      this.ws?.close();
    } catch {
      /* ignore */
    }
    this.ws = null;
  }

  private async ensureAccount(): Promise<void> {
    await this.api("POST", "/api/auth/register", {
      email: this.cfg.email,
      password: this.cfg.password,
    }).catch(() => null);

    await this.api("POST", "/api/auth/login", {
      email: this.cfg.email,
      password: this.cfg.password,
    });
    if (!this.session) throw new Error(`[${this.cfg.nickname}] login failed: no session cookie`);

    await this.api("POST", "/api/user/nickname", { nickname: this.cfg.nickname });
    await this.api("POST", "/api/user/ship", { ship: this.cfg.ship });
    const me = await this.api("GET", "/api/auth/me");
    if (me?.user?.id) this.userId = Number(me.user.id);

    const player = await this.api("GET", "/api/player");
    const p = player?.player;
    if (p) {
      this.level = Number(p.level) || 1;
      this.health = Number(p.health) || 100;
      this.maxHealth = Number(p.maxHealth) || 100;
      this.tokensGuess = Number(p.resources?.tokens ?? 0) || 0;
      this.scrapGuess = Number(p.resources?.scrap ?? 0) || 0;
      if (typeof p.sectorId === "string") this.sectorId = p.sectorId;
      if (Number.isFinite(Number(p.posX))) this.x = Number(p.posX);
      if (Number.isFinite(Number(p.posY))) this.y = Number(p.posY);
      if (this.health <= 0) {
        this.isDead = true;
        this.respawnAt = Date.now() + RESPAWN_DELAY_MS;
      }
    }
    const mut = await this.api("GET", "/api/mutation");
    for (const id of mut?.mutations?.purchasedSkills ?? []) this.purchasedSkills.add(String(id));
    console.log(
      `[${this.cfg.nickname}] ready lvl=${this.level} tokens≈${this.tokensGuess} sector=${this.sectorId} session=…${this.session.slice(-6)}`
    );
  }

  private async api(method: string, path: string, body?: unknown): Promise<any> {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (this.session) headers.Cookie = `session=${this.session}`;
    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const setCookie = res.headers.get("set-cookie");
    const tok = extractSessionCookie(setCookie);
    if (tok) this.session = tok;
    const text = await res.text();
    let json: any = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = { raw: text };
    }
    if (!res.ok && res.status !== 409) {
      if (!(method === "POST" && path === "/api/auth/register" && res.status === 409)) {
        if (path === "/api/mutation" && res.status === 400) return json;
        if (path === "/api/upgrade-shelter" && res.status === 400) return json;
        console.warn(`[${this.cfg.nickname}] ${method} ${path} → ${res.status}`, json?.error || text.slice(0, 120));
      }
    }
    return json;
  }

  private connectWs(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.session) {
        reject(new Error("no session"));
        return;
      }
      const wsUrl = this.baseUrl.replace(/^http/, "ws") + "/ws";
      const ws = new WebSocket(wsUrl, {
        headers: { Cookie: `session=${this.session}` },
      });
      this.ws = ws;
      const timeout = setTimeout(() => reject(new Error("ws connect timeout")), 10_000);
      ws.on("open", () => {
        this.connected = true;
        clearTimeout(timeout);
        this.send({ type: "tutorial_complete", durationMs: 5000 });
        resolve();
      });
      ws.on("message", (data) => this.onMessage(String(data)));
      ws.on("close", (code, reason) => {
        this.connected = false;
        console.warn(`[${this.cfg.nickname}] ws closed ${code} ${reason}`);
        setTimeout(() => {
          void this.connectWs().catch((e) => console.error(`[${this.cfg.nickname}] reconnect`, e));
        }, 3000);
      });
      ws.on("error", (err) => {
        console.error(`[${this.cfg.nickname}] ws error`, err.message);
      });
    });
  }

  private send(msg: Record<string, unknown>): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify(msg));
  }

  private onMessage(raw: string): void {
    let msg: any;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    const t = msg.type;
    if (t === "world" && msg.world) {
      const w = msg.world;
      this.enemies = Array.isArray(w.enemies) ? w.enemies : [];
      this.pickups = Array.isArray(w.pickups) ? w.pickups : [];
      this.asteroids = Array.isArray(w.asteroids)
        ? w.asteroids.map((a: any) => ({ id: Number(a.id), x: Number(a.x), y: Number(a.y) }))
        : [];
      this.blackHoles = Array.isArray(w.blackHoles) ? w.blackHoles : [];
      if (w.sector) {
        const nextId = String(w.sector.id || this.sectorId);
        if (nextId !== this.sectorId) {
          this.sectorId = nextId;
          this.sectorEnteredAt = Date.now();
          this.warping = false;
          this.questActive = false;
          this.pvpQuestActive = false;
          console.log(
            `[${this.cfg.nickname}] entered ${this.sectorId} (L${w.sector.level ?? "?"}-G${w.sector.grade ?? "?"})`
          );
        }
        this.sectorLevel = Number(w.sector.level) || this.sectorLevel;
        this.sectorGrade = Number(w.sector.grade) || this.sectorGrade;
        this.sectorWidth = Number(w.sector.width) || this.sectorWidth;
        this.sectorHeight = Number(w.sector.height) || this.sectorHeight;
        this.pvpAllowed = Boolean(w.sector.pvpAllowed);
      }
      if (w.safeZone && typeof w.safeZone.expiresAt === "number") {
        this.safeZone = {
          x: Number(w.safeZone.x),
          y: Number(w.safeZone.y),
          radius: Number(w.safeZone.radius),
          expiresAt: Number(w.safeZone.expiresAt),
        };
      } else {
        this.safeZone = null;
      }
    } else if (t === "presence" && Array.isArray(msg.players)) {
      this.others = msg.players.filter((p: PresencePlayer) => p.userId != null);
      if (this.userId != null) {
        const self = this.others.find((p) => p.userId === this.userId);
        if (self) {
          if (typeof self.health === "number") this.health = self.health;
          if (self.isDead) this.markDead("presence");
        }
      }
    } else if (t === "self") {
      if (typeof msg.posX === "number") this.x = msg.posX;
      if (typeof msg.posY === "number") this.y = msg.posY;
      if (typeof msg.invulnerableUntil === "number") this.invulnerableUntil = msg.invulnerableUntil;
      if (msg.vengeance?.targetUserId) {
        // tracked via killedBy on death; presence of vengeance is fine
      }
    } else if (t === "force_move" && typeof msg.sectorId === "string") {
      // Admin forced move to a different sector
      const newSectorId = msg.sectorId;
      if (newSectorId !== this.sectorId) {
        console.log(`[${this.cfg.nickname}] FORCE MOVE to ${newSectorId} (was ${this.sectorId})`);
        this.sectorId = newSectorId;
        this.sectorEnteredAt = Date.now();
        this.warping = false;
        this.questActive = false;
        this.pvpQuestActive = false;
      }
    } else if (t === "teleport_complete") {
      if (typeof msg.x === "number") this.x = msg.x;
      if (typeof msg.y === "number") this.y = msg.y;
      console.log(`[${this.cfg.nickname}] teleport → (${Math.round(this.x)}, ${Math.round(this.y)})`);
    } else if (t === "player_update" && msg.player) {
      const p = msg.player;
      if (msg.userId != null && this.userId != null && Number(msg.userId) !== this.userId) return;
      if (typeof p.level === "number") this.level = p.level;
      if (typeof p.health === "number") {
        this.health = p.health;
        if (p.health <= 0) this.markDead("player_update");
      }
      if (typeof p.maxHealth === "number") this.maxHealth = p.maxHealth;
      if (p.resources && typeof p.resources.tokens === "number") this.tokensGuess = p.resources.tokens;
      if (p.resources && typeof p.resources.scrap === "number") this.scrapGuess = p.resources.scrap;
      if (typeof p.previousLevel === "number" && p.level > p.previousLevel) {
        console.log(`[${this.cfg.nickname}] LEVEL UP → ${p.level}`);
      }
    } else if (t === "death") {
      this.killedByUserId = Number(msg.death?.killedByUserId ?? 0) || 0;
      this.markDead("death");
      if (msg.death?.lostTokens != null || msg.death?.lostExp != null) {
        console.log(
          `[${this.cfg.nickname}] died by=${msg.death?.killedBy ?? "?"} (penalty tokens=${msg.death.lostTokens ?? "?"} exp=${msg.death.lostExp ?? "?"})`
        );
      }
    } else if (t === "quest_progress") {
      this.applyQuestProgress(msg);
    }
  }

  private applyQuestProgress(msg: any): void {
    const q = msg.quest;
    if (q?.questType === "mob_kills") {
      this.questActive = !q.completedAt && !q.expired;
      this.questAvailable = true;
      if (q.completedAt) {
        this.questActive = false;
        console.log(`[${this.cfg.nickname}] mob quest completed`);
      }
    } else if (q?.questType === "pvp_kills") {
      this.pvpQuestActive = !q.completedAt && !q.expired;
      this.pvpQuestAvailable = true;
      if (q.completedAt) {
        this.pvpQuestActive = false;
        console.log(`[${this.cfg.nickname}] PvP quest completed`);
      }
    }
    if (msg.questInfo?.mob_kills) {
      const info = msg.questInfo.mob_kills;
      this.questAvailable = Boolean(info.available);
      this.questActive = Boolean(info.active || info.quest);
    }
    if (msg.questInfo?.pvp_kills) {
      const info = msg.questInfo.pvp_kills;
      this.pvpQuestAvailable = Boolean(info.available);
      this.pvpQuestActive = Boolean(info.active || info.quest);
    }
    if (msg.available === false && !msg.quest) {
      if (msg.questType === "pvp_kills") {
        this.pvpQuestAvailable = false;
        this.pvpQuestActive = false;
      } else {
        this.questAvailable = false;
        this.questActive = false;
      }
    } else if (msg.available === true && !msg.quest) {
      if (msg.questType === "pvp_kills") this.pvpQuestAvailable = true;
      else this.questAvailable = true;
    }
  }

  private isInvulnerable(now = Date.now()): boolean {
    return this.invulnerableUntil > now;
  }

  private inSafeZone(now = Date.now()): boolean {
    const z = this.safeZone;
    if (!z || z.expiresAt <= now) return false;
    return dist(this.x, this.y, z.x, z.y) <= z.radius;
  }

  private markDead(_reason: string): void {
    if (this.isDead && this.deathNotified) return;
    this.isDead = true;
    this.health = 0;
    if (!this.deathNotified) {
      this.deathNotified = true;
      this.send({ type: "player_dead" });
      this.respawnAt = Date.now() + RESPAWN_DELAY_MS;
      console.log(`[${this.cfg.nickname}] DEAD (${_reason}) → respawn in ${RESPAWN_DELAY_MS}ms`);
    }
  }

  private async applyMobContactDamage(amount: number): Promise<void> {
    const now = Date.now();
    if (this.isDead || this.health <= 0) return;
    if (this.isInvulnerable(now) || this.inSafeZone(now)) return;
    if (now - this.lastDamageAt < DAMAGE_COOLDOWN_MS) return;
    if (this.damageInFlight) return;
    this.lastDamageAt = now;

    const furyActive = this.furyExpiresAt > now;
    const minHealth = furyActive ? 1 : 0;
    const localNext = Math.max(minHealth, this.health - amount);
    const actual = this.health - localNext;
    if (actual <= 0) return;
    this.health = localNext;

    this.damageInFlight = true;
    try {
      const res = await this.api("POST", "/api/damage-player", { amount: actual });
      if (res?.player) {
        this.health = Number(res.player.health ?? this.health);
        this.maxHealth = Number(res.player.maxHealth ?? this.maxHealth);
        if (res.player.resources?.tokens != null) {
          this.tokensGuess = Number(res.player.resources.tokens) || 0;
        }
        if (res.player.resources?.scrap != null) {
          this.scrapGuess = Number(res.player.resources.scrap) || 0;
        }
        if (res.death || this.health <= 0) {
          this.killedByUserId = 0;
          this.markDead("mob");
          if (res.death) {
            console.log(
              `[${this.cfg.nickname}] PvE death penalty tokens=-${res.death.lostTokens} exp=-${res.death.lostExp}`
            );
          }
        }
      }
    } catch (e) {
      console.warn(`[${this.cfg.nickname}] damage-player failed`, e);
    } finally {
      this.damageInFlight = false;
    }
  }

  private usableBlackHoles(now: number): BlackHole[] {
    return this.blackHoles.filter((h) => {
      if (h.expiresAt <= now) return false;
      if ((h.appearsAt ?? 0) > now) return false;
      const req =
        h.targetRequiredPlayerLevel ??
        MIN_PLAYER_LEVEL_FOR_SECTOR_LEVEL[Number(h.targetLevel) || 1] ??
        1;
      return this.level >= req;
    });
  }

  private wantExplore(now: number): boolean {
    if (this.warping) return true;
    if (this.health < this.maxHealth * 0.4) return false;
    const dwell = now - this.sectorEnteredAt;
    if (dwell < MIN_SECTOR_DWELL_MS) return false;
    const questsSettled = (!this.questAvailable || !this.questActive) && (!this.pvpAllowed || !this.pvpQuestActive);
    const urge = this.cfg.exploreFocus * (questsSettled ? 1.2 : 0.55) * Math.min(1, dwell / 120_000);
    return Math.random() < urge * 0.08; // evaluated each tick while holes exist — keep low
  }

  private pickExploreHole(now: number): BlackHole | null {
    const holes = this.usableBlackHoles(now);
    if (!holes.length) return null;
    // Prefer higher target level / unknown new sector when level allows
    const scored = holes
      .map((h) => {
        const tl = Number(h.targetLevel) || this.sectorLevel;
        const novelty = h.targetSectorId && h.targetSectorId !== this.sectorId ? 2 : 0;
        const upward = tl > this.sectorLevel ? 3 : tl === this.sectorLevel ? 1 : 0;
        return { h, score: novelty + upward + Math.random() };
      })
      .sort((a, b) => b.score - a.score);
    return scored[0]?.h ?? null;
  }

  private tick(): void {
    if (!this.connected) return;
    const now = Date.now();

    if (this.isDead || this.health <= 0) {
      if (!this.deathNotified) this.markDead("tick");
      this.send({
        type: "update",
        x: this.x,
        y: this.y,
        rotation: this.rotation,
        health: 0,
        maxHealth: this.maxHealth,
        level: this.level,
        shipChoice: this.cfg.ship,
        firingAt: null,
      });
      if (now >= this.respawnAt) {
        if (this.killedByUserId > 0 && Math.random() < 0.7) {
          this.send({ type: "respawn_vengeance", killedByUserId: this.killedByUserId });
          console.log(`[${this.cfg.nickname}] respawn VENGEANCE → hunt ${this.killedByUserId}`);
        } else {
          this.send({ type: "respawn" });
          console.log(`[${this.cfg.nickname}] respawned`);
        }
        this.isDead = false;
        this.deathNotified = false;
        this.killedByUserId = 0;
        this.health = this.maxHealth;
        this.invulnerableUntil = now + 5000;
      }
      return;
    }

    if (now - this.lastQuestCheck > QUEST_CHECK_MS) {
      this.lastQuestCheck = now;
      if (!this.questActive && this.questAvailable) {
        this.send({ type: "start_quest", questType: "mob_kills" });
      }
      if (this.pvpAllowed && !this.pvpQuestActive && this.pvpQuestAvailable !== false) {
        this.send({ type: "start_quest", questType: "pvp_kills" });
      }
    }

    if (now - this.lastSkillCheck > SKILL_CHECK_MS) {
      this.lastSkillCheck = now;
      if (Math.random() < this.cfg.skillFocus || this.tokensGuess >= 250) {
        void this.tryBuySkills();
      }
    }

    if (now - this.lastChatCheck > CHAT_CHECK_MS) {
      this.lastChatCheck = now;
      if (Math.random() < 0.35) {
        const lines = [
          `farming ${this.sectorId}`,
          "gg",
          "looking for BH",
          `lvl ${this.level} here`,
          "anyone PvP?",
        ];
        this.send({
          type: "chat_message",
          scope: Math.random() < 0.4 ? "global" : "sector",
          text: lines[Math.floor(Math.random() * lines.length)],
        });
      }
    }

    if (now - this.lastTournamentCheck > TOURNAMENT_CHECK_MS) {
      this.lastTournamentCheck = now;
      this.send({ type: "tournament_leaderboard" });
    }

    if (now - this.lastShelterCheck > SHELTER_CHECK_MS) {
      this.lastShelterCheck = now;
      if (this.scrapGuess >= 12) {
        void this.api("POST", "/api/upgrade-shelter", {}).then((r) => {
          if (r && !r.error) {
            console.log(`[${this.cfg.nickname}] upgraded shelter`);
            if (r.player?.resources?.scrap != null) this.scrapGuess = Number(r.player.resources.scrap);
          }
        });
      }
    }

    // Combat skills under pressure
    if (this.health < this.maxHealth * 0.5 && !this.isInvulnerable(now) && now > this.immunityCooldownUntil) {
      if (this.purchasedSkills.has("immunity_5s") || this.purchasedSkills.size === 0) {
        this.send({ type: "skill_immunity", durationMs: 5000 });
        this.invulnerableUntil = now + 5000;
        this.immunityCooldownUntil = now + 20_000;
      }
    }
    if (this.health < this.maxHealth * 0.45 && !this.isInvulnerable(now)) {
      this.send({ type: "skill_healing", durationMs: 5000 });
    }
    if (this.health < this.maxHealth * 0.3 && this.furyExpiresAt < now) {
      this.send({ type: "skill_fury", durationMs: 7000, furyDamageMult: 1.5 });
      this.furyExpiresAt = now + 7000;
    }
    if (
      this.pvpAllowed &&
      this.others.some((p) => p.userId !== this.userId && !p.isDead && dist(this.x, this.y, p.x, p.y) < 350) &&
      now > this.gravityCooldownUntil
    ) {
      this.send({ type: "skill_gravity_pit", x: this.x, y: this.y, radius: 180, durationMs: 5000 });
      this.gravityCooldownUntil = now + 25_000;
    }
    if (this.health < this.maxHealth * 0.25 && now > this.teleportCooldownUntil) {
      this.send({ type: "skill_teleport", durationMs: 1000 });
      this.teleportCooldownUntil = now + 30_000;
    }

    const aliveEnemies = this.enemies.filter((e) => e.health > 0);
    const lootPickups = this.pickups.filter((p) => p.resource === "tokens" || p.resource === "scrap");

    for (const e of aliveEnemies) {
      if (dist(this.x, this.y, e.x, e.y) <= CONTACT_RANGE) {
        const enemyDmg = Math.max(1, Number(e.damage) || 8);
        void this.applyMobContactDamage(enemyDmg);
        break;
      }
    }

    let targetX = this.x;
    let targetY = this.y;
    let mode = "idle";
    let firing = false;

    const nearestEnemy = aliveEnemies
      .map((e) => ({ e, d: dist(this.x, this.y, e.x, e.y) }))
      .sort((a, b) => a.d - b.d)[0];
    const nearestLoot = lootPickups
      .map((p) => ({ p, d: dist(this.x, this.y, p.x, p.y) }))
      .sort((a, b) => a.d - b.d)[0];
    const nearestAsteroid = this.asteroids
      .map((a) => ({ a, d: dist(this.x, this.y, a.x, a.y) }))
      .sort((a, b) => a.d - b.d)[0];

    const exploreHole =
      this.warping || this.wantExplore(now) || (now - this.sectorEnteredAt > MIN_SECTOR_DWELL_MS && Math.random() < this.cfg.exploreFocus * 0.02)
        ? this.pickExploreHole(now)
        : null;
    if (exploreHole) this.warping = true;

    const flee = this.health < this.maxHealth * 0.35 && this.safeZone && this.safeZone.expiresAt > now;

    if (flee && this.safeZone) {
      targetX = this.safeZone.x;
      targetY = this.safeZone.y;
      mode = "flee";
      this.warping = false;
    } else if (this.warping && exploreHole) {
      targetX = exploreHole.x;
      targetY = exploreHole.y;
      mode = "warp";
      if (dist(this.x, this.y, exploreHole.x, exploreHole.y) <= BLACK_HOLE_USE_RANGE) {
        this.send({ type: "use_black_hole", blackHoleId: exploreHole.id });
        console.log(
          `[${this.cfg.nickname}] use_black_hole ${exploreHole.id} → ${exploreHole.targetSectorId ?? "?"} (L${exploreHole.targetLevel ?? "?"})`
        );
        this.warping = false;
        this.blackHoles = this.blackHoles.filter((h) => h.id !== exploreHole.id);
      }
    } else {
      const preferCombat = Math.random() < this.cfg.aggression;

      if (nearestLoot && nearestLoot.d < 90) {
        this.send({ type: "pickup_collect", pickupId: nearestLoot.p.id });
        if (nearestLoot.p.resource === "tokens") {
          this.tokensGuess += Number(nearestLoot.p.amount ?? 1) || 1;
        } else {
          this.scrapGuess += Number(nearestLoot.p.amount ?? 1) || 1;
        }
      }

      // Break nearby asteroids for scrap pressure / pathing
      if (nearestAsteroid && nearestAsteroid.d <= ATTACK_RANGE && Math.random() < 0.25) {
        this.send({ type: "asteroid_destroy", asteroidId: nearestAsteroid.a.id });
        this.asteroids = this.asteroids.filter((a) => a.id !== nearestAsteroid.a.id);
        mode = "asteroid";
        firing = true;
      }

      if (preferCombat && nearestEnemy) {
        targetX = nearestEnemy.e.x;
        targetY = nearestEnemy.e.y;
        mode = "hunt";
        if (nearestEnemy.d <= ATTACK_RANGE && now - this.lastHitAt >= HIT_INTERVAL_MS) {
          this.lastHitAt = now;
          const dmg = playerDamageForLevel(this.level, this.cfg.ship);
          this.send({
            type: "enemy_hit",
            enemyId: nearestEnemy.e.id,
            damage: dmg,
            continuousLaser: true,
          });
          this.rotation = Math.atan2(nearestEnemy.e.y - this.y, nearestEnemy.e.x - this.x) + Math.PI / 2;
          nearestEnemy.e.health = Math.max(0, nearestEnemy.e.health - dmg);
          firing = true;
        }
      } else if (nearestLoot && nearestLoot.d < 900) {
        targetX = nearestLoot.p.x;
        targetY = nearestLoot.p.y;
        mode = "loot";
      } else if (nearestAsteroid && nearestAsteroid.d < 700 && Math.random() < 0.4) {
        targetX = nearestAsteroid.a.x;
        targetY = nearestAsteroid.a.y;
        mode = "asteroid";
      } else if (nearestEnemy) {
        targetX = nearestEnemy.e.x;
        targetY = nearestEnemy.e.y;
        mode = "hunt";
      } else if (this.usableBlackHoles(now).length && Math.random() < this.cfg.exploreFocus) {
        const h = this.pickExploreHole(now);
        if (h) {
          this.warping = true;
          targetX = h.x;
          targetY = h.y;
          mode = "warp";
        }
      } else {
        if (Math.random() < 0.02) {
          targetX = 200 + Math.random() * (this.sectorWidth - 400);
          targetY = 200 + Math.random() * (this.sectorHeight - 400);
        }
        mode = "roam";
      }
    }

    // PvP (and PvP quest) — higher priority when quest active
    const pvpChance = this.pvpQuestActive ? 0.55 : 0.15;
    if (this.pvpAllowed && !flee && mode !== "warp" && Math.random() < pvpChance) {
      const foe = this.others
        .filter((p) => !p.isDead && p.userId && p.userId !== this.userId)
        .map((p) => ({ p, d: dist(this.x, this.y, p.x, p.y) }))
        .sort((a, b) => a.d - b.d)[0];
      if (foe && foe.d < ATTACK_RANGE * 1.4) {
        targetX = foe.p.x;
        targetY = foe.p.y;
        if (foe.d < ATTACK_RANGE) {
          const dmg = playerDamageForLevel(this.level, this.cfg.ship);
          this.send({
            type: "player_hit",
            targetUserId: foe.p.userId,
            damage: dmg,
            continuousLaser: true,
          });
          firing = true;
        }
        mode = "pvp";
      }
    }

    const dt = TICK_MS / 1000;
    const dx = targetX - this.x;
    const dy = targetY - this.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > 8) {
      const step = Math.min(d, MOVE_SPEED * dt);
      this.x += (dx / d) * step;
      this.y += (dy / d) * step;
      this.rotation = Math.atan2(dy, dx) + Math.PI / 2;
    }
    this.x = Math.min(this.sectorWidth - 80, Math.max(80, this.x));
    this.y = Math.min(this.sectorHeight - 80, Math.max(80, this.y));

    this.send({
      type: "update",
      x: this.x,
      y: this.y,
      rotation: this.rotation,
      health: this.health,
      maxHealth: this.maxHealth,
      level: this.level,
      shipChoice: this.cfg.ship,
      firingAt: firing || mode === "hunt" || mode === "pvp" ? Date.now() : null,
    });

    if (now - this.lastLogAt > 20_000) {
      this.lastLogAt = now;
      console.log(
        `[${this.cfg.nickname}] ${mode} ${this.sectorId} lvl=${this.level} hp=${Math.round(this.health)}/${this.maxHealth} ` +
          `bh=${this.usableBlackHoles(now).length} enemies=${aliveEnemies.length} tok≈${this.tokensGuess} ` +
          `quest=${this.questActive ? "mob" : this.pvpQuestActive ? "pvp" : this.questAvailable ? "avail" : "done"}`
      );
    }
  }

  private async tryBuySkills(): Promise<void> {
    try {
      const mut = await this.api("GET", "/api/mutation");
      const tokens = Number(mut?.tokens ?? this.tokensGuess) || 0;
      this.tokensGuess = tokens;
      const purchased: string[] = mut?.mutations?.purchasedSkills ?? [];
      for (const id of purchased) this.purchasedSkills.add(id);
      const levels: Record<string, number> = mut?.mutations?.skillLevels ?? {};
      const upgrading = mut?.mutations?.upgradeInProgress;

      const candidates = MUTATION_SKILL_IDS.map((id) => {
        const lvl = levels[id] ?? 0;
        const next = lvl < 1 ? 1 : lvl + 1;
        const cost = getSkillLevelCost(id, next);
        return { id, lvl, next, cost };
      })
        .filter((c) => c.cost && c.lvl < 5 && !(c.lvl >= 1 && upgrading))
        .filter((c) => (c.lvl < 1 ? true : !upgrading))
        .sort((a, b) => (a.cost!.tokens || 0) - (b.cost!.tokens || 0));

      for (const c of candidates) {
        if (!c.cost || tokens < c.cost.tokens) continue;
        if (c.lvl < 1) {
          const r = await this.api("POST", "/api/mutation", { action: "purchase", skillId: c.id });
          if (r && !r.error) {
            console.log(`[${this.cfg.nickname}] bought skill ${c.id} (-${c.cost.tokens} tok)`);
            this.purchasedSkills.add(c.id);
            await this.api("POST", "/api/skills", { skill: c.id });
            this.tokensGuess = Number(r.tokens ?? tokens - c.cost.tokens);
          }
          break;
        }
        if (c.lvl >= 1 && c.next <= 5 && !upgrading) {
          const r = await this.api("POST", "/api/mutation", { action: "upgrade", skillId: c.id });
          if (r && !r.error) {
            console.log(`[${this.cfg.nickname}] upgrading ${c.id} → ${c.next}`);
            this.tokensGuess = Number(r.tokens ?? tokens - c.cost.tokens);
          }
          break;
        }
      }
    } catch (e) {
      console.warn(`[${this.cfg.nickname}] skill check failed`, e);
    }
  }
}

async function main() {
  const { base, count } = parseArgs(process.argv.slice(2));
  const botsCfg = DEFAULT_BOTS.slice(0, count);
  console.log(`Starting ${botsCfg.length} AI bots → ${base}`);

  try {
    await fetch(`${base}/api/auth/me`);
  } catch (e) {
    console.error(`Server not reachable at ${base}. Start yarn dev first.`, e);
    process.exit(1);
  }

  const bots: AiBot[] = [];
  for (const cfg of botsCfg) {
    const bot = new AiBot(base, cfg);
    try {
      await bot.start();
      bots.push(bot);
      await new Promise((r) => setTimeout(r, 800));
    } catch (e) {
      console.error(`Failed to start ${cfg.nickname}`, e);
    }
  }

  const shutdown = () => {
    console.log("Stopping bots…");
    for (const b of bots) b.stop();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
