import { describe, it, expect } from 'vitest';
import { AnalysisOrchestrator } from './orchestrator';
import type { AiAdapter } from '../ai/adapter';
import type { AnalysisRequest, AnalysisResult, RaidbotsSimSummary, SimcProfile } from '../../models/types';

const fakeWl = {
  getReportMeta: async () => ({
    code: 'AbCd1234',
    title: 'T',
    owner: 'O',
    zone: 1,
    startTime: 1,
    endTime: 2,
    fights: [{ id: 12, name: 'Boss', boss: 3, difficulty: 5 }],
    players: [{ name: 'Bob', id: 1, class: 'Warrior', spec: 'Arms', itemLevel: 600 }],
  }),
  getRankings: async () => [
    { name: 'Bob', class: 'Warrior', spec: 'Arms', rank: 5, percentile: 80, amount: 900, duration: 120, startTime: 0 },
  ],
  getTopPercentile: async () => ({ topPercent: 1000, medianAmount: 850, totalParses: 200 }),
};

let rbCalled = false;
const fakeRb = {
  run: async (_profile: SimcProfile): Promise<RaidbotsSimSummary> => {
    rbCalled = true;
    return {
      reportId: 'x',
      dps: 1000,
      upgrades: [{ slot: 'head', item: 'Helm', score: 1, gainDps: 30, source: 's' }],
    };
  },
};

const fakeAi: AiAdapter = {
  analyze: async () => [
    { id: '1', priority: 'high', category: 'rotation', title: 'Improve', detail: 'Do better' },
  ],
};

describe('AnalysisOrchestrator', () => {
  it('produces a complete AnalysisResult with correct deltas', async () => {
    const orch = new AnalysisOrchestrator(fakeWl as never, fakeRb as never, fakeAi);
    const req: AnalysisRequest = {
      reportCode: 'AbCd1234',
      fightId: 12,
      playerName: 'Bob',
      metric: 'dps',
      simcString: 'x',
    };
    const result: AnalysisResult = await orch.run(req, 'aid-1');
    expect(result.analysisId).toBe('aid-1');
    expect(result.benchmarks[0].playerAmount).toBe(900);
    expect(result.benchmarks[0].topPercent).toBe(1000);
    expect(result.benchmarks[0].deltaToTop).toBe(100);
    expect(result.overallPercentile).toBe(80);
    expect(result.upgrades).toHaveLength(1);
    expect(result.feedback).toHaveLength(1);
    expect(result.summary).toContain('80%');
  });

  it('throws when the player is absent from the report', async () => {
    const orch = new AnalysisOrchestrator(fakeWl as never, fakeRb as never, fakeAi);
    await expect(
      orch.run({ reportCode: 'AbCd1234', fightId: 12, playerName: 'Ghost' }, 'aid-2'),
    ).rejects.toThrow(/not found/);
  });

  it('skips the sim when no simcString is provided', async () => {
    rbCalled = false;
    const orch = new AnalysisOrchestrator(fakeWl as never, fakeRb as never, fakeAi);
    const result = await orch.run({ reportCode: 'AbCd1234', fightId: 12, playerName: 'Bob' }, 'aid-3');
    expect(rbCalled).toBe(false);
    expect(result.upgrades).toHaveLength(0);
  });
});
