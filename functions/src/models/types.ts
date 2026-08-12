/**
 * CombatReader backend domain contract.
 *
 * This module is the single source of truth for shared types across the
 * Cloud Functions backend. Every subagent module (WarcraftLogs client,
 * RaidBots client, AI adapter, orchestration service, callable functions)
 * imports from here so the request/response shapes never drift.
 */

export type WlDifficulty = 1 | 2 | 3 | 4 | 5;

/** OAuth2 client-credentials token issued by WarcraftLogs. */
export interface WarcraftLogsToken {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  obtainedAt: number;
}

export interface ReportFight {
  id: number;
  name: string;
  boss: number;
  difficulty: number | null;
  kill: boolean;
  /** Percent of boss health remaining at fight end (0 = kill). */
  percentage: number | null;
  startTime: number;
  endTime: number;
  fightPercentage: number | null;
  averageItemLevel: number | null;
  size: number | null;
}

export interface ReportPlayer {
  name: string;
  id: number;
  class: string;
  spec: string | null;
  itemLevel: number | null;
}

export interface ReportMeta {
  code: string;
  title: string;
  owner: string;
  zone: number | null;
  startTime: number;
  endTime: number;
  fights: ReportFight[];
  players: ReportPlayer[];
}

export type AnalysisMetric =
  | 'dps'
  | 'hps'
  | 'bossdps'
  | 'tankhps'
  | 'playerscore'
  | 'execution';

export interface RankingEntry {
  name: string;
  class: string;
  spec: string;
  rank: number;
  percentile: number;
  amount: number;
  duration: number;
  startTime: number;
}

/**
 * A single metric's actual performance alongside the benchmark derived from
 * the top percentile of WarcraftLogs parses for the same fight/spec/metric.
 */
export interface MetricBenchmark {
  metric: AnalysisMetric;
  playerAmount: number;
  playerPercentile: number;
  totalParses: number;
  /** Amount at roughly the 99th percentile (the "top run" target). */
  topPercent: number;
  medianAmount: number;
  /** topPercent - playerAmount. */
  deltaToTop: number;
  /** deltaToTop / topPercent, as a fraction (0.12 = 12% behind). */
  deltaPercent: number;
}

export interface SimcProfile {
  characterName: string;
  realm: string;
  region: string;
  class: string;
  spec: string;
  simcString: string;
}

export interface RaidbotsSubmitResult {
  reportId: string;
  url: string;
}

export interface RaidbotsUpgrade {
  slot: string;
  item: string;
  score: number;
  gainDps: number;
  source: string;
}

export interface RaidbotsSimSummary {
  reportId: string;
  dps: number;
  upgrades: RaidbotsUpgrade[];
  topGearDps?: number;
}

export type FeedbackPriority = 'high' | 'medium' | 'low';

export interface AnalysisFeedback {
  id: string;
  priority: FeedbackPriority;
  category: string;
  title: string;
  detail: string;
  evidence?: string;
  /** Human-readable expected performance gain, e.g. "+2.3% DPS". */
  expectedGain?: string;
}

export type AnalysisStatus = 'pending' | 'complete' | 'error';

export interface AnalysisRequest {
  reportCode: string;
  fightId: number;
  playerName: string;
  metric?: AnalysisMetric;
  spec?: string;
  /** Optional SimulationCraft profile string for RaidBots upgrades. */
  simcString?: string;
  region?: string;
  realm?: string;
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

export interface AnalysisRecord extends AnalysisResult {
  uid?: string;
  status: AnalysisStatus;
  error?: string;
}
