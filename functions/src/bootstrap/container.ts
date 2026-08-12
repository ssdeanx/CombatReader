import type { AnalysisRequest, AnalysisResult } from '../models/types';
import { loadConfig } from '../config/secrets';

/**
 * Composition root.
 *
 * The entrypoint depends on the {@link AnalysisRunner} port, never on a
 * concrete service module. Concrete adapters (WarcraftLogs, RaidBots, AI) are
 * resolved lazily on first invocation, which keeps cold-start import cost off
 * the critical path, keeps module import side-effect free for tests, and lets
 * the callable surface be built and tested independently of the service layer.
 */

/** Port implemented by `services/analysis/orchestrator#AnalysisOrchestrator`. */
export interface AnalysisRunner {
  run(request: AnalysisRequest, analysisId: string): Promise<AnalysisResult>;
}

export class WiringError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WiringError';
  }
}

/** Requires the first module path that resolves; returns null when none do. */
function tryRequire(paths: string[]): Record<string, unknown> | null {
  for (const p of paths) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      return require(p) as Record<string, unknown>;
    } catch (e) {
      const code = (e as { code?: string }).code;
      // A genuine error inside a module that *does* exist must not be masked.
      if (code !== 'MODULE_NOT_FOUND') throw e;
    }
  }
  return null;
}

interface Resolved {
  fn: unknown;
  /** True for `createX` style factories, false for `X` class constructors. */
  factory: boolean;
}

function pick(mod: Record<string, unknown>, names: string[]): Resolved | null {
  const scopes = [mod, mod.default as Record<string, unknown> | undefined];
  for (const scope of scopes) {
    if (!scope) continue;
    for (const n of names) {
      if (typeof scope[n] === 'function') {
        return { fn: scope[n], factory: n.startsWith('create') };
      }
    }
  }
  return null;
}

type Ctor = new (...args: unknown[]) => unknown;
type Factory = (...args: unknown[]) => unknown;

/**
 * Instantiates a resolved export.
 *
 * Naming convention decides the call form (`createX(...)` vs `new X(...)`);
 * the opposite form is attempted as a fallback so a sibling module that
 * diverges from the convention still wires up.
 */
function construct(resolved: Resolved, args: unknown[]): unknown {
  const fn = resolved.fn as Ctor & Factory;
  try {
    return resolved.factory ? fn(...args) : new fn(...args);
  } catch {
    return resolved.factory ? new fn(...args) : fn(...args);
  }
}

function buildRunner(): AnalysisRunner {
  const config = loadConfig();

  const wlMod = tryRequire(['../services/warcraftlogs/client', '../services/warcraftlogs']);
  const rbMod = tryRequire(['../services/raidbots/client', '../services/raidbots']);
  const aiMod = tryRequire(['../services/ai/adapter', '../services/ai']);
  const orchMod = tryRequire(['../services/analysis/orchestrator']);

  if (!orchMod) {
    throw new WiringError(
      'services/analysis/orchestrator could not be resolved; the analysis service layer is not deployed',
    );
  }

  const WlClient = wlMod && pick(wlMod, ['WarcraftLogsClient', 'createWarcraftLogsClient']);
  const RbClient = rbMod && pick(rbMod, ['RaidbotsClient', 'createRaidbotsClient']);
  const aiFactory = aiMod && pick(aiMod, ['createAiAdapter', 'AiAdapter']);
  const Orchestrator = pick(orchMod, ['AnalysisOrchestrator', 'createAnalysisOrchestrator']);

  if (!WlClient || !RbClient || !aiFactory || !Orchestrator) {
    throw new WiringError(
      'incomplete analysis service layer: ' +
        `warcraftlogs=${Boolean(WlClient)} raidbots=${Boolean(RbClient)} ` +
        `ai=${Boolean(aiFactory)} orchestrator=${Boolean(Orchestrator)}`,
    );
  }

  const wl = construct(WlClient, [config]);
  const rb = construct(RbClient, [config]);
  const ai = construct(aiFactory, [config]);
  return construct(Orchestrator, [wl, rb, ai]) as AnalysisRunner;
}

let cached: AnalysisRunner | null = null;

/** Lazily builds (and memoises) the orchestrator for the warm instance. */
export function getAnalysisRunner(): AnalysisRunner {
  if (!cached) cached = buildRunner();
  return cached;
}

/** Test/bootstrap seam: inject a runner, or pass null to reset the cache. */
export function setAnalysisRunner(runner: AnalysisRunner | null): void {
  cached = runner;
}
