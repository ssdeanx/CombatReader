/**
 * RaidBots (SimulationCraft) client.
 *
 * Submits a SimulationCraft profile, polls until the simulation completes, and
 * retrieves the resulting DPS plus top-gear upgrade suggestions.
 *
 * Endpoints (from https://www.raidbots.com/developers and the public API):
 *   - Submit:   POST https://www.raidbots.com/simbot/report
 *   - Status:   GET  https://www.raidbots.com/simbot/report/<id>/status
 *   - Data:     GET  https://www.raidbots.com/reports/api/<id>/data.json
 */

import type {
  RaidbotsSimSummary,
  RaidbotsSubmitResult,
  RaidbotsUpgrade,
  SimcProfile,
} from '../../models/types';
import type { AppConfig } from '../../config/secrets';
import { loadConfig } from '../../config/secrets';
import { fetchWithRetry, type FetchImpl } from '../../utils/http';
import { log } from '../../utils/logger';

const SUBMIT_URL = 'https://www.raidbots.com/simbot/report';
const STATUS_URL = (id: string) => `https://www.raidbots.com/simbot/report/${id}/status`;
const DATA_URL = (id: string) => `https://www.raidbots.com/reports/api/${id}/data.json`;

const DEFAULT_POLL_MS = 5_000;
const DEFAULT_TIMEOUT_MS = 9 * 60_000;

interface StatusResponse {
  progress?: number;
  stage?: string;
  done?: boolean;
  error?: string | null;
}

export class RaidbotsClient {
  private readonly apiKey: string;
  private readonly fetchImpl: FetchImpl;

  constructor(config?: AppConfig, fetchImpl: FetchImpl = fetchWithRetry) {
    const cfg = config ?? loadConfig();
    this.apiKey = cfg.raidbotsApiKey;
    this.fetchImpl = fetchImpl;
  }

  /** Submits an advanced sim and returns the report id + public URL. */
  async submit(profile: SimcProfile): Promise<RaidbotsSubmitResult> {
    const body = new URLSearchParams({
      apikey: this.apiKey,
      type: 'advanced',
      simc: profile.simcString,
    });
    const res = await this.fetchImpl(SUBMIT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    if (!res.ok) {
      log.error('RaidBots submit failed', { status: res.status });
      throw new Error(`RaidBots: submit failed (${res.status})`);
    }
    const json = (await res.json()) as { reportID: string; url?: string };
    if (!json.reportID) {
      throw new Error('RaidBots: submit response missing reportID');
    }
    return {
      reportId: json.reportID,
      url: json.url ?? `https://www.raidbots.com/simbot/report/${json.reportID}`,
    };
  }

  /** Polls the status endpoint until done or timeout. */
  async waitForCompletion(reportId: string, opts?: { timeoutMs?: number; pollMs?: number }): Promise<void> {
    const timeoutMs = opts?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const pollMs = opts?.pollMs ?? DEFAULT_POLL_MS;
    const deadline = Date.now() + timeoutMs;

    for (;;) {
      const res = await this.fetchImpl(STATUS_URL(reportId));
      if (!res.ok) {
        throw new Error(`RaidBots: status request failed (${res.status})`);
      }
      const status = (await res.json()) as StatusResponse;
      if (status.error) {
        log.error('RaidBots simulation error', { reportId, error: status.error });
        throw new Error(`RaidBots: simulation error: ${status.error}`);
      }
      if (status.done) return;
      if (Date.now() > deadline) {
        throw new Error(`RaidBots: simulation timed out after ${timeoutMs}ms`);
      }
      await new Promise((r) => setTimeout(r, pollMs));
    }
  }

  /** Retrieves the finished report and extracts DPS + top-gear upgrades. */
  async getSummary(reportId: string): Promise<RaidbotsSimSummary> {
    const res = await this.fetchImpl(DATA_URL(reportId));
    if (!res.ok) {
      throw new Error(`RaidBots: data request failed (${res.status})`);
    }
    const json = (await res.json()) as Record<string, unknown>;
    const player = extractFirstPlayer(json);
    if (!player) {
      throw new Error('RaidBots: no player data in report');
    }

    const dps = extractDps(player);
    const upgrades = extractUpgrades(player);

    return { reportId, dps, upgrades };
  }

  /** Full pipeline: submit -> wait -> retrieve. */
  async run(
    profile: SimcProfile,
    opts?: { timeoutMs?: number; pollMs?: number },
  ): Promise<RaidbotsSimSummary> {
    const { reportId } = await this.submit(profile);
    await this.waitForCompletion(reportId, opts);
    return this.getSummary(reportId);
  }
}

/** Defensive extraction of the first player object from RaidBots data.json. */
function extractFirstPlayer(data: Record<string, unknown>): Record<string, unknown> | null {
  const sim = (data.sim ?? data) as Record<string, unknown>;
  const players = sim.players;
  if (Array.isArray(players) && players.length > 0 && typeof players[0] === 'object') {
    return players[0] as Record<string, unknown>;
  }
  const collected = sim.collecteddata as Record<string, unknown> | undefined;
  if (collected) return collected;
  return null;
}

function extractDps(player: Record<string, unknown>): number {
  const collected = (player.collecteddata ?? player) as Record<string, unknown>;
  const metricDps = collected.metricDps as Record<string, unknown> | undefined;
  if (metricDps) {
    const actual = metricDps.actual;
    if (typeof actual === 'number') return actual;
  }
  const mainDps = (player.sim as Record<string, unknown> | undefined)?.main_dps;
  if (typeof mainDps === 'number') return mainDps;
  if (typeof player.dps === 'number') return player.dps;
  return 0;
}

/** Best-effort extraction of top-gear upgrade suggestions. */
function extractUpgrades(player: Record<string, unknown>): RaidbotsUpgrade[] {
  const collected = (player.collecteddata ?? player) as Record<string, unknown>;
  const gear = collected.gear as Record<string, unknown> | undefined;
  if (!gear) return [];
  const items = gear.items as unknown[] | undefined;
  if (!Array.isArray(items)) return [];
  try {
    return items.slice(0, 10).map((raw, i) => {
      const it = raw as Record<string, unknown>;
      return {
        slot: String(it.slot ?? it.id ?? `slot-${i}`),
        item: String(it.item ?? it.name ?? 'unknown'),
        score: typeof it.score === 'number' ? it.score : 0,
        gainDps: typeof it.gainDps === 'number' ? it.gainDps : 0,
        source: String(it.source ?? 'raidbots'),
      };
    });
  } catch {
    log.warn('RaidBots: upgrade parse failed, returning empty');
    return [];
  }
}
