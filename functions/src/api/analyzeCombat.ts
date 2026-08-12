import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https';
import type { AnalysisResult } from '../models/types';
import { AnalysisRepository } from '../repositories/analysisRepository';
import { getAnalysisRunner, type AnalysisRunner } from '../bootstrap/container';
import { validateRequest } from './validation';
import { log } from '../utils/logger';

/**
 * `analyzeCombat` handler logic, isolated from function registration.
 *
 * Registration (onCall/region/secrets) belongs to index.ts; the request
 * lifecycle — authorise, validate, persist pending, orchestrate, persist
 * outcome — lives here so it is unit-testable with plain objects.
 */

export interface AnalyzeCombatDeps {
  repository?: AnalysisRepository;
  /** Resolver for the orchestrator; defaults to the lazy composition root. */
  runner?: () => AnalysisRunner;
}

export type AnalyzeCombatHandler = (
  request: CallableRequest<unknown>,
) => Promise<AnalysisResult>;

export function createAnalyzeCombatHandler(deps: AnalyzeCombatDeps = {}): AnalyzeCombatHandler {
  const repository = deps.repository ?? new AnalysisRepository();
  const resolveRunner = deps.runner ?? getAnalysisRunner;

  return async function analyzeCombatHandler(
    request: CallableRequest<unknown>,
  ): Promise<AnalysisResult> {
    const authUid = request.auth?.uid;
    if (!authUid) {
      throw new HttpsError('unauthenticated', 'Login required');
    }

    // Throws invalid-argument before anything is written.
    const req = validateRequest(request.data);

    const analysisId = repository.newAnalysisId();
    await repository.createPending(analysisId, req, authUid);

    try {
      const result = await resolveRunner().run(req, analysisId);
      await repository.markComplete(analysisId, result, authUid);
      log.info('analysis complete', { analysisId, reportCode: req.reportCode, player: req.playerName });
      return result;
    } catch (e) {
      const detail = e instanceof Error ? e.message : String(e);
      await repository.markError(analysisId, detail);
      log.error('analysis failed', { analysisId, error: detail });
      if (e instanceof HttpsError) throw e;
      throw new HttpsError('internal', 'analysis failed', detail);
    }
  };
}
