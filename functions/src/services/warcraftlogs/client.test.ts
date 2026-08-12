import { describe, it, expect } from 'vitest';
import { WarcraftLogsClient, computeTopPercentile } from './client';
import type { AppConfig } from '../../config/secrets';
import type { RankingEntry } from '../../models/types';

const config: AppConfig = {
  warcraftlogsClientId: 'cid',
  warcraftlogsClientSecret: 'csecret',
  raidbotsApiKey: '',
  aiProvider: 'openai',
  openaiApiKey: '',
  anthropicApiKey: '',
  aiModel: '',
  appUrl: '',
};

function fetchFor(map: Record<string, () => Response>): typeof fetch {
  // Match the most specific (shortest) key first so e.g. 'status' wins over
  // the 'simbot/report' prefix that is also present in status URLs.
  const keys = Object.keys(map).sort((a, b) => a.length - b.length);
  return ((url: string) => {
    const key = keys.find((k) => url.includes(k));
    return Promise.resolve(key ? map[key]() : new Response('{}', { status: 200 }));
  }) as typeof fetch;
}

const tokenRes = () =>
  new Response(JSON.stringify({ access_token: 'tok', token_type: 'bearer', expires_in: 3600 }), {
    status: 200,
  });

const metaRes = () =>
  new Response(
    JSON.stringify({
      data: {
        reportData: {
          report: {
            title: 'Title',
            owner: 'Owner',
            zone: 1,
            startTime: 1,
            endTime: 2,
            fights: [
              {
                id: 12,
                name: 'Boss',
                boss: 3,
                difficulty: 5,
                kill: true,
                percentage: 0,
                startTime: 1,
                endTime: 2,
                fightPercentage: 0,
                averageItemLevel: 600,
                size: 20,
              },
            ],
            masterData: { actors: [{ name: 'Bob', id: 1, subType: 'Warrior', server: 'Area52' }] },
          },
        },
      },
    }),
    { status: 200 },
  );

const rankingsRes = () =>
  new Response(
    JSON.stringify({
      data: {
        reportData: {
          report: {
            rankings: {
              data: [
                { name: 'Bob', class: 'Warrior', spec: 'Arms', rank: 5, percentile: 80, amount: 900, duration: 120, startTime: 0 },
                { name: 'Top', class: 'Warrior', spec: 'Arms', rank: 1, percentile: 99, amount: 1000, duration: 118, startTime: 0 },
              ],
            },
          },
        },
      },
    }),
    { status: 200 },
  );

describe('WarcraftLogsClient', () => {
  it('caches the OAuth token across calls', async () => {
    let tokenCalls = 0;
    const fetchImpl = ((url: string) => {
      if (url.includes('/oauth/token')) {
        tokenCalls++;
        return Promise.resolve(tokenRes());
      }
      if (url.includes('/api/v2/client')) return Promise.resolve(metaRes());
      return Promise.resolve(new Response('{}', { status: 200 }));
    }) as typeof fetch;
    const client = new WarcraftLogsClient(config, fetchImpl);
    await client.getToken();
    await client.getToken();
    expect(tokenCalls).toBe(1);
  });

  it('maps report meta players from masterData actors', async () => {
    const client = new WarcraftLogsClient(config, fetchFor({ '/oauth/token': tokenRes, '/api/v2/client': metaRes }));
    const meta = await client.getReportMeta('AbCd1234');
    expect(meta.players).toHaveLength(1);
    expect(meta.players[0]).toMatchObject({ name: 'Bob', class: 'Warrior', spec: null });
    expect(meta.fights[0].id).toBe(12);
  });

  it('fetches rankings for a fight/metric', async () => {
    const client = new WarcraftLogsClient(config, fetchFor({ '/oauth/token': tokenRes, '/api/v2/client': rankingsRes }));
    const ranks = await client.getRankings({ code: 'AbCd1234', fightId: 12, metric: 'dps' });
    expect(ranks).toHaveLength(2);
    expect(ranks[0].name).toBe('Bob');
  });

  it('derives the top-percentile benchmark', async () => {
    const client = new WarcraftLogsClient(config, fetchFor({ '/oauth/token': tokenRes, '/api/v2/client': rankingsRes }));
    const top = await client.getTopPercentile({ code: 'AbCd1234', fightId: 12, metric: 'dps' });
    expect(top.topPercent).toBe(1000);
    expect(top.totalParses).toBe(2);
  });
});

describe('computeTopPercentile', () => {
  it('returns zeros for empty input', () => {
    expect(computeTopPercentile([])).toEqual({ topPercent: 0, medianAmount: 0, totalParses: 0 });
  });

  it('computes the 99th percentile (top run) and median', () => {
    const ranks: RankingEntry[] = Array.from({ length: 100 }, (_, i) => ({
      name: `p${i}`,
      class: 'x',
      spec: 'y',
      rank: i,
      percentile: i,
      amount: i + 1,
      duration: 1,
      startTime: 0,
    }));
    const r = computeTopPercentile(ranks);
    // amounts sorted ascending [1..100]; 99th percentile index = floor(0.99*100) = 99 -> 100
    expect(r.topPercent).toBe(100);
    expect(r.medianAmount).toBe(51);
    expect(r.totalParses).toBe(100);
  });
});
