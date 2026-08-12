import { describe, it, expect } from 'vitest';
import { RaidbotsClient } from './client';
import type { AppConfig } from '../../config/secrets';
import type { SimcProfile } from '../../models/types';

const config: AppConfig = {
  warcraftlogsClientId: '',
  warcraftlogsClientSecret: '',
  raidbotsApiKey: 'key',
  aiProvider: 'openai',
  openaiApiKey: '',
  anthropicApiKey: '',
  aiModel: '',
  appUrl: '',
};

const submitRes = () =>
  new Response(JSON.stringify({ reportID: 'rpt1', url: 'https://raidbots.com/simbot/report/rpt1' }), {
    status: 200,
  });
const doneRes = () => new Response(JSON.stringify({ done: true, progress: 100 }), { status: 200 });
const dataRes = () =>
  new Response(
    JSON.stringify({
      sim: {
        players: [
          {
            collecteddata: {
              metricDps: { actual: 1234 },
              gear: { items: [{ slot: 'head', item: 'Helm of X', score: 5, gainDps: 42, source: 'dummy' }] },
            },
          },
        ],
      },
    }),
    { status: 200 },
  );
const noGearData = () =>
  new Response(JSON.stringify({ sim: { players: [{ collecteddata: { metricDps: { actual: 500 } } }] } }), {
    status: 200,
  });

function fetchFor(map: Record<string, () => Response>): typeof fetch {
  // Match the most specific (shortest) key first so e.g. 'status' wins over
  // the 'simbot/report' prefix that is also present in status URLs.
  const keys = Object.keys(map).sort((a, b) => a.length - b.length);
  return ((url: string) => {
    const key = keys.find((k) => url.includes(k));
    return Promise.resolve(key ? map[key]() : new Response('{}', { status: 200 }));
  }) as typeof fetch;
}

const profile: SimcProfile = {
  characterName: 'Bob',
  realm: 'Area52',
  region: 'US',
  class: 'Warrior',
  spec: 'Arms',
  simcString: 'x',
};

describe('RaidbotsClient', () => {
  it('runs submit -> wait -> retrieve into a summary', async () => {
    const client = new RaidbotsClient(config, fetchFor({ 'simbot/report': submitRes, 'status': doneRes, 'data.json': dataRes }));
    const summary = await client.run(profile);
    expect(summary.reportId).toBe('rpt1');
    expect(summary.dps).toBe(1234);
    expect(summary.upgrades).toHaveLength(1);
    expect(summary.upgrades[0].gainDps).toBe(42);
  });

  it('times out when the sim never completes', async () => {
    const neverDone = () => new Response(JSON.stringify({ done: false, progress: 10 }), { status: 200 });
    const client = new RaidbotsClient(config, fetchFor({ 'simbot/report': submitRes, 'status': neverDone, 'data.json': dataRes }));
    await expect(client.run(profile, { timeoutMs: 60, pollMs: 10 })).rejects.toThrow(/timed out/);
  });

  it('returns empty upgrades when the report has no gear', async () => {
    const client = new RaidbotsClient(config, fetchFor({ 'simbot/report': submitRes, 'status': doneRes, 'data.json': noGearData }));
    const summary = await client.getSummary('rpt1');
    expect(summary.dps).toBe(500);
    expect(summary.upgrades).toHaveLength(0);
  });
});
