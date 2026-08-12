/**
 * Analysis orchestration service.
 *
 * Coordinates the three integrations — WarcraftLogs (actual performance +
 * top-1% benchmarks), RaidBots (simulated upgrades), and the AI adapter
 * (prioritized feedback) — into a single AnalysisResult consumable by the
 * callable handler and the frontend.
 *
 * All collaborators are constructor-injected so the service is unit-testable
 * with fakes and the composition root (bootstrap/container) owns concrete
 * wiring.
 */

import type {
  AnalysisFeedback,
  AnalysisMetric,
  AnalysisRequest,
  AnalysisResult,
  MetricBenchmark,
  RaidbotsSimSummary,
  RankingEntry,
  SimcProfile,
} from '../../models/types';
import type { AiAdapter } from '../ai/adapter';

export interface WarcraftLogsLike {
  getReportMeta(code: string): Promise<{
    code: string;
    title: string;
    owner: string;
    zone: number | null;
    startTime: number;
    endTime: number;
    fights: { id: number; name: string; boss: number; difficulty: number | null }[];
    players: { name: string; id: number; class: string; spec: string | null; itemLevel: number | null }[];
  }>;
  getRankings(p: { code: string; fightId: number; metric: AnalysisMetric; spec?: string }): Promise<RankingEntry[]>;
  getTopPercentile(p: { code: string; fightId: number; metric: AnalysisMetric; spec?: string }): Promise<{
    topPercent: number;
    medianAmount: number;
    totalParses: number;
  }>;
}

export interface RaidbotsLike {
  run(profile: SimcProfile): Promise<RaidbotsSimSummary>;
}

/** Default metric used when the requester does not specify one. */
const DEFAULT_METRIC: AnalysisMetric = 'dps';

export class AnalysisOrchestrator {
  constructor(
    private readonly wl: WarcraftLogsLike,
    private readonly rb: RaidbotsLike,
    private readonly ai: AiAdapter,
  ) {}

  async run(req: AnalysisRequest, analysisId: string): Promise<AnalysisResult> {
    const meta = await this.wl.getReportMeta(req.reportCode);
    const player = meta.players.find(
      (p) => p.name.toLowerCase() === req.playerName.toLowerCase(),
    );
    if (!player) {
      throw new Error(`Player "${req.playerName}" not found in report ${req.reportCode}`);
    }

    const spec = req.spec ?? player.spec ?? 'unknown';
    const metric: AnalysisMetric = req.metric ?? DEFAULT_METRIC;

    const rankings = await this.wl.getRankings({
      code: req.reportCode,
      fightId: req.fightId,
      metric,
      spec,
    });
    const playerRank = rankings.find((r) => r.name.toLowerCase() === req.playerName.toLowerCase());
    const top = await this.wl.getTopPercentile({
      code: req.reportCode,
      fightId: req.fightId,
      metric,
      spec,
    });

    const playerAmount = playerRank?.amount ?? 0;
    const deltaToTop = top.topPercent - playerAmount;
    const benchmarks: MetricBenchmark[] = [
      {
        metric,
        playerAmount,
        playerPercentile: playerRank?.percentile ?? 0,
        totalParses: top.totalParses,
        topPercent: top.topPercent,
        medianAmount: top.medianAmount,
        deltaToTop,
        deltaPercent: deltaToTop / Math.max(top.topPercent, 1),
      },
    ];

    const upgrades = req.simcString
      ? (
          await this.rb.run({
            characterName: req.playerName,
            realm: req.realm ?? '',
            region: req.region ?? '',
            class: player.class,
            spec,
            simcString: req.simcString,
          })
        ).upgrades
      : [];

    const feedback: AnalysisFeedback[] = await this.ai.analyze({
      playerName: req.playerName,
      spec,
      benchmarks,
      upgrades,
    });

    const overallPercentile = playerRank?.percentile ?? 0;
    const deltaPercent = Math.round((deltaToTop / Math.max(top.topPercent, 1)) * 100);
    const summary =
      `You parsed at ${overallPercentile}% on ${spec.toUpperCase()} ${metric.toUpperCase()}; ` +
      `${upgrades.length} sim upgrade(s) available, top run is ${deltaPercent >= 0 ? '+' : ''}${deltaPercent}% higher.`;

    return {
      analysisId,
      reportCode: req.reportCode,
      fightId: req.fightId,
      playerName: req.playerName,
      spec,
      overallPercentile,
      benchmarks,
      upgrades,
      feedback,
      summary,
      createdAt: Date.now(),
    };
  }
}
