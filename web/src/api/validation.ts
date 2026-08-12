import { z } from 'zod';

/**
 * Client-side form validation for the analysis submission.
 *
 * Mirrors the backend zod schema (functions/src/api/validation.ts) so the SPA
 * can reject obviously invalid input before invoking the callable and burning
 * a WarcraftLogs/RaidBots round-trip. Kept in sync with the backend contract.
 */

export const analysisMetricSchema = z.enum([
  'dps',
  'hps',
  'bossdps',
  'tankhps',
  'playerscore',
  'execution',
]);

export const analysisFormSchema = z.object({
  reportUrl: z.string().min(1, 'Report URL or code is required'),
  fightId: z
    .string()
    .optional()
    .refine((v) => !v || /^\d+$/.test(v.trim()), 'Fight ID must be a number'),
  playerName: z.string().min(1, 'Character name is required').max(64),
  metric: analysisMetricSchema,
  spec: z.string().max(64).optional(),
  simcString: z.string().max(200_000).optional(),
  region: z.string().max(8).optional(),
  realm: z.string().max(64).optional(),
});

export type AnalysisForm = z.infer<typeof analysisFormSchema>;
