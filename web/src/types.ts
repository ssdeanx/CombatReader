/**
 * CombatReader web domain contract.
 *
 * Mirrors the backend `AnalysisResult` / `AnalysisFeedback` shapes so the
 * SPA and Cloud Functions agree on the wire format. Keep in sync with
 * functions/src/models/types.ts.
 */

export type FeedbackPriority = 'high' | 'medium' | 'low';

export type AnalysisMetric = 'dps' | 'hps' | 'bossdps' | 'tankhps' | 'playerscore' | 'execution';

export interface AnalysisFeedback {
  id: string;
  priority: FeedbackPriority;
  category: string;
  title: string;
  detail: string;
  evidence?: string;
  expectedGain?: string;
}

export interface MetricBenchmark {
  metric: string;
  playerAmount: number;
  playerPercentile: number;
  totalParses: number;
  topPercent: number;
  medianAmount: number;
  deltaToTop: number;
  deltaPercent: number;
}

export interface RaidbotsUpgrade {
  slot: string;
  item: string;
  score: number;
  gainDps: number;
  source: string;
}

export interface AnalysisResult {
  analysisId: string;
  reportCode: string;
  fightId: number;
  playerName: string;
  spec: string;
  overallPercentile: number;
  benchmarks: MetricBenchmark[];
  upgrades: RaidbotsUpgrade[];
  feedback: AnalysisFeedback[];
  summary: string;
  createdAt: number;
}

export interface AnalysisRequest {
  reportCode: string;
  fightId: number;
  playerName: string;
  metric?: string;
  spec?: string;
  simcString?: string;
  region?: string;
  realm?: string;
}
