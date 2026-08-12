import { z } from 'zod';
import { HttpsError } from 'firebase-functions/v2/https';
import type { AnalysisRequest } from '../models/types';

/**
 * Request validation for the callable API surface.
 *
 * Callable payloads arrive as untyped JSON from the client, so every field is
 * parsed and normalised here before it reaches any service. Validation lives
 * apart from the handler so it can be unit-tested and reused by future
 * endpoints without dragging in Firestore or orchestration concerns.
 */

const REPORT_CODE_RE = /^[a-zA-Z0-9]{8,32}$/;

export const analysisMetricSchema = z.enum([
  'dps',
  'hps',
  'bossdps',
  'tankhps',
  'playerscore',
  'execution',
]);

export const analysisRequestSchema = z.object({
  reportCode: z
    .string()
    .trim()
    .regex(REPORT_CODE_RE, 'reportCode must be an 8-32 character alphanumeric WarcraftLogs code'),
  fightId: z.number().int().positive('fightId must be a positive integer'),
  playerName: z.string().trim().min(1, 'playerName is required').max(64),
  metric: analysisMetricSchema.optional(),
  spec: z.string().trim().min(1).max(64).optional(),
  simcString: z.string().max(200_000).optional(),
  region: z.string().trim().min(2).max(8).optional(),
  realm: z.string().trim().min(1).max(64).optional(),
});

/**
 * Validates a raw callable payload.
 *
 * Optional keys are only copied when present so Firestore never receives an
 * `undefined` value (which it rejects).
 *
 * @throws HttpsError('invalid-argument') with a flattened field report.
 */
export function validateRequest(data: unknown): AnalysisRequest {
  const parsed = analysisRequestSchema.safeParse(data);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
      .join('; ');
    throw new HttpsError('invalid-argument', `Invalid analysis request: ${issues}`);
  }

  const v = parsed.data;
  const request: AnalysisRequest = {
    reportCode: v.reportCode,
    fightId: v.fightId,
    playerName: v.playerName,
  };
  if (v.metric !== undefined) request.metric = v.metric;
  if (v.spec !== undefined) request.spec = v.spec;
  if (v.simcString !== undefined) request.simcString = v.simcString;
  if (v.region !== undefined) request.region = v.region;
  if (v.realm !== undefined) request.realm = v.realm;
  return request;
}
