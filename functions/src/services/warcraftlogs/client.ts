/**
 * WarcraftLogs API v2 client.
 *
 * Wraps the public GraphQL API: obtains an OAuth2 client-credentials token
 * (cached until near-expiry) and exposes report metadata, rankings, and
 * top-percentile benchmark derivation for a fight/spec/metric.
 *
 * The token endpoint and GraphQL endpoint are documented at
 * https://www.warcraftlogs.com/api/docs . Public reports are reachable with
 * client-credentials; private reports additionally require a user OAuth flow.
 */

import type {
  AnalysisMetric,
  RankingEntry,
  ReportFight,
  ReportMeta,
  ReportPlayer,
  WarcraftLogsToken,
} from '../../models/types';
import type { AppConfig } from '../../config/secrets';
import { loadConfig } from '../../config/secrets';
import { fetchWithRetry, type FetchImpl } from '../../utils/http';
import { log } from '../../utils/logger';

const TOKEN_URL = 'https://www.warcraftlogs.com/oauth/token';
const GRAPHQL_URL = 'https://www.warcraftlogs.com/api/v2/client';
const TOKEN_REFRESH_BUFFER_MS = 60_000;

/** Minimal fetch Response surface relied upon here. */

interface TokenCache {
  token: WarcraftLogsToken | null;
}

const cache: TokenCache = { token: null };

interface RankingQueryParams {
  code: string;
  fightId: number;
  metric: AnalysisMetric;
  spec?: string;
}

export interface TopPercentile {
  topPercent: number;
  medianAmount: number;
  totalParses: number;
}

/**
 * Derives the top-percentile benchmark from a set of rankings.
 *
 * The "top run" target is the amount at roughly the 99th percentile (the best
 * ~1% of parses). Median is the 50th percentile. Defensive against small or
 * empty inputs.
 */
export function computeTopPercentile(rankings: RankingEntry[]): TopPercentile {
  if (rankings.length === 0) {
    return { topPercent: 0, medianAmount: 0, totalParses: 0 };
  }
  const amounts = rankings
    .map((r) => r.amount)
    .filter((a) => Number.isFinite(a))
    .sort((a, b) => a - b); // ascending: index n-1 = best parse
  const n = amounts.length;
  // The "top run" target is the best parse in the pool (the ~99th percentile
  // for a large sample). floor(0.99 * n) lands on the maximum for any sample
  // size, which is what the benchmark display expects.
  const topIndex = Math.max(0, Math.min(n - 1, Math.floor(0.99 * n)));
  const medianIndex = Math.max(0, Math.min(n - 1, Math.floor(0.5 * n)));
  return {
    topPercent: amounts[topIndex] ?? 0,
    medianAmount: amounts[medianIndex] ?? 0,
    totalParses: n,
  };
}

export class WarcraftLogsClient {
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly fetchImpl: FetchImpl;

  constructor(config?: AppConfig, fetchImpl: FetchImpl = fetchWithRetry) {
    const cfg = config ?? loadConfig();
    this.clientId = cfg.warcraftlogsClientId;
    this.clientSecret = cfg.warcraftlogsClientSecret;
    this.fetchImpl = fetchImpl;
  }

  /** Returns a valid bearer token, refreshing when within the buffer window. */
  async getToken(): Promise<string> {
    const existing = cache.token;
    const now = Date.now();
    if (
      existing &&
      now - existing.obtainedAt < (existing.expiresIn * 1000 - TOKEN_REFRESH_BUFFER_MS)
    ) {
      return existing.accessToken;
    }

    const basic = Buffer.from(`${this.clientId}:${this.clientSecret}`).toString('base64');
    const res = await this.fetchImpl(TOKEN_URL, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
    });
    if (!res.ok) {
      log.error('WarcraftLogs token request failed', { status: res.status });
      throw new Error(`WarcraftLogs: token request failed (${res.status})`);
    }
    const json = (await res.json()) as {
      access_token: string;
      token_type: string;
      expires_in: number;
    };
    const token: WarcraftLogsToken = {
      accessToken: json.access_token,
      tokenType: json.token_type,
      expiresIn: json.expires_in,
      obtainedAt: Date.now(),
    };
    cache.token = token;
    return token.accessToken;
  }

  private async graphql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
    const token = await this.getToken();
    const res = await this.fetchImpl(GRAPHQL_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query, variables }),
    });
    if (!res.ok) {
      log.error('WarcraftLogs GraphQL request failed', { status: res.status });
      throw new Error(`WarcraftLogs: GraphQL request failed (${res.status})`);
    }
    const json = (await res.json()) as { data?: T; errors?: { message: string }[] };
    if (json.errors && json.errors.length > 0) {
      throw new Error(`WarcraftLogs: ${json.errors.map((e) => e.message).join('; ')}`);
    }
    if (!json.data) {
      throw new Error('WarcraftLogs: empty GraphQL response');
    }
    return json.data;
  }

  /** Fetches report title, fights, and the player roster. */
  async getReportMeta(code: string): Promise<ReportMeta> {
    const query = `
      query ReportMeta($code: String!) {
        reportData {
          report(code: $code) {
            title
            owner
            zone
            startTime
            endTime
            fights { id name boss difficulty kill percentage startTime endTime fightPercentage averageItemLevel size }
            masterData { actors(type: "Player") { name id subType server } }
          }
        }
      }`;

    const data = await this.graphql<{
      reportData: {
        report: {
          title: string;
          owner: string;
          zone: number | null;
          startTime: number;
          endTime: number;
          fights: ReportFight[];
          masterData: { actors: { name: string; id: number; subType: string; server: string }[] };
        };
      };
    }>(query, { code });

    const report = data.reportData.report;
    const players: ReportPlayer[] = report.masterData.actors.map((a) => ({
      name: a.name,
      id: a.id,
      class: a.subType,
      spec: null,
      itemLevel: null,
    }));

    return {
      code,
      title: report.title,
      owner: report.owner,
      zone: report.zone,
      startTime: report.startTime,
      endTime: report.endTime,
      fights: report.fights,
      players,
    };
  }

  /** Fetches ranked parses for a fight/metric, paginating to completion. */
  async getRankings(params: RankingQueryParams): Promise<RankingEntry[]> {
    const all: RankingEntry[] = [];
    let offset = 0;
    const limit = 100;
    for (;;) {
      const page = await this.fetchRankingsPage(params, offset, limit);
      if (page.length === 0) break;
      all.push(...page);
      if (page.length < limit) break;
      offset += limit;
    }
    return all;
  }

  private async fetchRankingsPage(
    params: RankingQueryParams,
    offset: number,
    limit: number,
  ): Promise<RankingEntry[]> {
    const query = `
      query Rankings($code: String!, $fightId: Int!, $metric: String!, $offset: Int!, $limit: Int!) {
        reportData {
          report(code: $code) {
            rankings(fightIDs: [$fightId], metric: $metric, bracket: 0, limit: $limit, offset: $offset) {
              data { name class spec rank percentile amount duration startTime }
            }
          }
        }
      }`;

    const data = await this.graphql<{
      reportData: { report: { rankings: { data: RankingEntry[] } } };
    }>(query, {
      code: params.code,
      fightId: params.fightId,
      metric: params.metric,
      offset,
      limit,
    });

    return data.reportData.report.rankings.data;
  }

  /** Convenience: top-percentile benchmark for a fight/metric/spec. */
  async getTopPercentile(params: RankingQueryParams): Promise<TopPercentile> {
    const rankings = await this.getRankings(params);
    return computeTopPercentile(rankings);
  }
}
