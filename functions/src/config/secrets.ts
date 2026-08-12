import { z } from 'zod';

/**
 * Centralized configuration loader.
 *
 * Reads from (in priority order) explicit environment variables, then
 * firebase-functions config (set via `firebase functions:config:set`).
 * Secrets should ultimately be stored in Secret Manager and surfaced as
 * function environment variables in production.
 */

const schema = z.object({
  warcraftlogsClientId: z.string().default(''),
  warcraftlogsClientSecret: z.string().default(''),
  raidbotsApiKey: z.string().default(''),
  aiProvider: z.enum(['openai', 'anthropic']).default('openai'),
  openaiApiKey: z.string().default(''),
  anthropicApiKey: z.string().default(''),
  aiModel: z.string().default(''),
  appUrl: z.string().default(''),
});

export type AppConfig = z.infer<typeof schema>;

interface RawConfig {
  warcraftlogsClientId?: string;
  warcraftlogsClientSecret?: string;
  raidbotsApiKey?: string;
  aiProvider?: string;
  openaiApiKey?: string;
  anthropicApiKey?: string;
  aiModel?: string;
  appUrl?: string;
}

function readFirebaseConfig(): Partial<RawConfig> {
  try {
    // firebase-functions is optional outside the Functions runtime.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const functions = require('firebase-functions');
    const c = functions.config();
    return {
      warcraftlogsClientId: c?.warcraftlogs?.client_id,
      warcraftlogsClientSecret: c?.warcraftlogs?.client_secret,
      raidbotsApiKey: c?.raidbots?.api_key,
      aiProvider: c?.ai?.provider,
      openaiApiKey: c?.openai?.api_key,
      anthropicApiKey: c?.anthropic?.api_key,
      aiModel: c?.ai?.model,
      appUrl: c?.app?.url,
    };
  } catch {
    return {};
  }
}

let cached: AppConfig | null = null;

export function loadConfig(): AppConfig {
  if (cached) return cached;
  const fb = readFirebaseConfig();
  const raw: RawConfig = {
    warcraftlogsClientId: process.env.WL_CLIENT_ID ?? fb.warcraftlogsClientId,
    warcraftlogsClientSecret: process.env.WL_CLIENT_SECRET ?? fb.warcraftlogsClientSecret,
    raidbotsApiKey: process.env.RAIDBOTS_API_KEY ?? fb.raidbotsApiKey,
    aiProvider: process.env.AI_PROVIDER ?? fb.aiProvider,
    openaiApiKey: process.env.OPENAI_API_KEY ?? fb.openaiApiKey,
    anthropicApiKey: process.env.ANTHROPIC_API_KEY ?? fb.anthropicApiKey,
    aiModel: process.env.AI_MODEL ?? fb.aiModel,
    appUrl: process.env.APP_URL ?? fb.appUrl,
  };
  cached = schema.parse(raw);
  return cached;
}

/** Test helper: override the cached config. */
export function __setConfigForTest(config: Partial<AppConfig>): void {
  cached = schema.parse({ ...loadConfig(), ...config });
}
