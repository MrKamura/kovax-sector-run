import { spawn, type ChildProcess } from "child_process";
import { existsSync } from "fs";
import path from "path";

const DEFAULT_BOTS_COUNT = 3;
const MAX_BOTS_COUNT = 10;

export type DevAiBotsStatus = {
  running: boolean;
  count: number;
  baseUrl: string;
  autoStart: boolean;
};

function clampBotsCount(value: unknown): number {
  const count = Number(value);
  if (!Number.isFinite(count)) return DEFAULT_BOTS_COUNT;
  return Math.max(1, Math.min(MAX_BOTS_COUNT, Math.floor(count)));
}

function normalizeBaseUrl(value: string | undefined, port: number): string {
  return (value || `http://localhost:${port}`).replace(/\/$/, "");
}

/**
 * Dev-only AI bots process manager.
 *
 * The bots themselves are real clients (REST + WS), so the server only owns
 * their child process and exposes admin-only lifecycle controls.
 */
export class DevAiBotsManager {
  private child: ChildProcess | null = null;
  private childCount: number | null = null;
  private startedAt: number | null = null;
  private readonly projectRoot: string;
  private readonly baseUrl: string;
  private readonly autoStart: boolean;

  constructor(private readonly port: number) {
    this.projectRoot = path.resolve(__dirname, "..", "..");
    this.baseUrl = normalizeBaseUrl(process.env.BOTS_BASE_URL, port);
    this.autoStart = this.shouldAutoStart();
  }

  getStatus(): DevAiBotsStatus {
    return {
      running: this.child !== null,
      count: this.child ? this.childCount ?? clampBotsCount(process.env.BOTS_COUNT) : clampBotsCount(process.env.BOTS_COUNT),
      baseUrl: this.baseUrl,
      autoStart: this.autoStart,
    };
  }

  shouldAutoStart(): boolean {
    if (process.env.NODE_ENV === "production") return false;
    const flag = (process.env.AUTO_BOTS ?? "1").trim().toLowerCase();
    return flag !== "0" && flag !== "false" && flag !== "off" && flag !== "no";
  }

  start(count?: number): DevAiBotsStatus {
    if (this.child) {
      throw new Error("AI bots are already running.");
    }

    const script = path.join(this.projectRoot, "scripts", "ai-bots.ts");
    const tsxCli = path.join(this.projectRoot, "node_modules", "tsx", "dist", "cli.mjs");
    if (!existsSync(script) || !existsSync(tsxCli)) {
      throw new Error("AI bots script or tsx CLI is missing. Run yarn install first.");
    }

    const botsCount = clampBotsCount(count ?? process.env.BOTS_COUNT);
    console.log(`Dev AI bots: starting ${botsCount} bots → ${this.baseUrl}`);

    const child = spawn(
      process.execPath,
      [tsxCli, script, "--base", this.baseUrl, "--count", String(botsCount)],
      {
        cwd: this.projectRoot,
        stdio: "inherit",
        env: { ...process.env, BOTS_BASE_URL: this.baseUrl, BOTS_COUNT: String(botsCount) },
        windowsHide: true,
      }
    );

    child.on("exit", (code, signal) => {
      if (this.child === child) {
        this.child = null;
        this.childCount = null;
        this.startedAt = null;
      }
      if (signal) {
        console.log(`Dev AI bots: exited (${signal})`);
      } else if (code && code !== 0) {
        console.warn(`Dev AI bots: exited with code ${code}`);
      }
    });

    this.child = child;
    this.childCount = botsCount;
    this.startedAt = Date.now();
    return this.getStatus();
  }

  stop(): DevAiBotsStatus {
    if (!this.child) {
      return this.getStatus();
    }

    console.log("Dev AI bots: stopping...");
    try {
      this.child.kill("SIGTERM");
    } catch {
      /* ignore */
    }
    this.child = null;
    this.childCount = null;
    this.startedAt = null;
    return this.getStatus();
  }

  restart(count?: number): DevAiBotsStatus {
    this.stop();
    return this.start(count);
  }

  getStartedAt(): number | null {
    return this.startedAt;
  }
}