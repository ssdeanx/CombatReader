import * as functions from 'firebase-functions/v2/https';
import * as admin from 'firebase-admin';
import { createAnalyzeCombatHandler } from './api/analyzeCombat';

/**
 * CombatReader Cloud Functions entrypoint.
 *
 * This module is deliberately thin: it initialises the Admin SDK and binds
 * transport (callable / HTTP) to handlers. All behaviour lives in
 * `api/` (request lifecycle), `repositories/` (persistence),
 * `bootstrap/` (composition root) and `services/` (integrations).
 */

/**
 * Initialise exactly once. `admin.apps` is inspected first so repeated imports
 * (test suites, emulator reloads) never trigger a duplicate-app error, and the
 * whole call is guarded so importing this module can't crash a test runner
 * that has no credentials available.
 */
function ensureAdminInitialized(): void {
  try {
    if (!admin.apps || admin.apps.length === 0) {
      admin.initializeApp();
    }
  } catch (e) {
    console.warn('admin.initializeApp() skipped:', e instanceof Error ? e.message : String(e));
  }
}

ensureAdminInitialized();

/** Analysis is network-bound (WarcraftLogs + RaidBots + AI), hence the budget. */
export const analyzeCombat = functions.onCall(
  {
    memory: '512MiB',
    timeoutSeconds: 540,
    cors: true,
  },
  createAnalyzeCombatHandler(),
);

/** Public, unauthenticated liveness probe for uptime monitoring. */
export const healthCheck = functions.onRequest(
  { invoker: 'public', cors: true, memory: '256MiB', timeoutSeconds: 10 },
  (_req, res) => {
    res.status(200).json({ ok: true, service: 'combatreader', timestamp: Date.now() });
  },
);
