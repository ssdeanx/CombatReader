/**
 * Pluggable AI analysis adapter.
 *
 * Turns an aggregated AnalysisContext (benchmarks + RaidBots upgrades) into a
 * prioritized list of AnalysisFeedback via an LLM. Two providers ship out of
 * the box — OpenAI and Anthropic — behind a single AiAdapter interface so
 * callers never depend on a concrete vendor.
 *
 * The adapter is transport-only: it builds a strict JSON-only prompt, POSTs to
 * the vendor endpoint, and validates the JSON response with zod. Any malformed
 * or non-conforming response throws Error('AiAdapter: malformed response').
 */

import { z } from 'zod';
import type {
  AnalysisFeedback,
  MetricBenchmark,
  RaidbotsUpgrade,
} from '../../models/types';
import type { AppConfig } from '../../config/secrets';
import { loadConfig } from '../../config/secrets';
import { log } from '../../utils/logger';

/** Minimal subset of the Fetch Response surface the adapters rely on. */
export interface AdapterResponseLike {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
  text(): Promise<string>;
}

/** Injectable fetch for tests / custom runtimes. */
export type FetchImpl = (
  input: string,
  init?: Record<string, unknown>,
) => Promise<AdapterResponseLike>;

/**
 * Everything the model needs to produce actionable, prioritized feedback.
 * Decoupled from AnalysisRequest so the adapter can be exercised without the
 * full orchestration pipeline.
 */
export interface AnalysisContext {
  playerName: string;
  spec: string;
  benchmarks: MetricBenchmark[];
  upgrades: RaidbotsUpgrade[];
  /** Optional seed text (e.g. prior summary) the model should build on. */
  summarySeed?: string;
}

/** A provider that converts an AnalysisContext to feedback. */
export interface AiAdapter {
  analyze(ctx: AnalysisContext): Promise<AnalysisFeedback[]>;
}

const OPENAI_URL = 'https://api.openai.com/v1/chat/completions';
const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';
const ANTHROPIC_VERSION = '2023-06-01';
const DEFAULT_OPENAI_MODEL = 'gpt-4o';
const DEFAULT_ANTHROPIC_MODEL = 'claude-3-5-sonnet-latest';

/** Strict system instructions shared by both providers. */
export const SYSTEM_PROMPT = [
  'You are a World of Warcraft combat performance analyst.',
  'You analyze a player’s raid performance and return ONLY valid JSON.',
  'Do not include markdown, prose, or code fences. The entire response must',
  'be a single JSON object of the exact shape requested.',
  'Prioritize feedback by DPS/throughput impact. Tie every recommendation to',
  'the provided top-1% benchmarks and RaidBots sim upgrades. Be specific and',
  'actionable — never generic. Use concrete numbers from the data.',
].join(' ');

/**
 * Assemble the user portion of the prompt from the analysis context.
 * Contains the benchmarks + upgrades data so the model can ground its
 * feedback, plus the exact JSON response contract it must honor.
 */
export function buildPrompt(ctx: AnalysisContext): string {
  const sections: string[] = [];
  sections.push(`Player: ${ctx.playerName} (${ctx.spec})`);

  sections.push('BENCHMARKS (your actual performance vs the top-1% parse target):');
  sections.push(JSON.stringify(ctx.benchmarks, null, 2));

  sections.push('RAIDBOTS UPGRADES (simulated DPS gains):');
  sections.push(JSON.stringify(ctx.upgrades, null, 2));

  if (ctx.summarySeed && ctx.summarySeed.trim().length > 0) {
    sections.push(`PRIOR SUMMARY (build on this): ${ctx.summarySeed}`);
  }

  sections.push('Return JSON of exactly this shape and nothing else:');
  sections.push(
    JSON.stringify(
      {
        feedback: [
          {
            id: 'stable-unique-slug',
            priority: 'high | medium | low',
            category: 'e.g. rotation | gear | talents | stats | execution',
            title: 'short actionable headline',
            detail: 'specific, data-backed explanation',
            evidence: 'optional: the metric/upgrade this is based on',
            expectedGain: 'optional: e.g. "+2.3% DPS"',
          },
        ],
      },
      null,
      2,
    ),
  );

  sections.push(
    [
      'Rules: sort by impact (highest DPS delta first), prioritize high-impact',
      'benchmark gaps and sim upgrades, keep each item specific and actionable,',
      'and emit the object under the "feedback" key.',
    ].join(' '),
  );

  return sections.join('\n\n');
}

const feedbackItemSchema = z.object({
  id: z.string(),
  priority: z.enum(['high', 'medium', 'low']),
  category: z.string(),
  title: z.string(),
  detail: z.string(),
  evidence: z.string().optional(),
  expectedGain: z.string().optional(),
});

const feedbackArraySchema = z.array(feedbackItemSchema);

/**
 * Parse model output (a JSON string) into a validated feedback array.
 * Accepts either { "feedback": [...] } or a bare [...] array.
 * Throws on any shape/type mismatch.
 */
function parseFeedback(raw: string): AnalysisFeedback[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('AiAdapter: malformed response');
  }

  const candidate: unknown =
    parsed && typeof parsed === 'object' && 'feedback' in parsed
      ? (parsed as { feedback?: unknown }).feedback
      : parsed;

  const result = feedbackArraySchema.safeParse(candidate);
  if (!result.success) {
    log.warn('AiAdapter: malformed response from model', { issues: result.error.issues });
    throw new Error('AiAdapter: malformed response');
  }
  return result.data as AnalysisFeedback[];
}

function resolveModel(provider: 'openai' | 'anthropic', model: string): string {
  if (model && model.trim().length > 0) return model;
  return provider === 'openai' ? DEFAULT_OPENAI_MODEL : DEFAULT_ANTHROPIC_MODEL;
}

function requireKey(provider: string, key: string | undefined): string {
  if (!key || key.trim().length === 0) {
    throw new Error(`AiAdapter: missing API key for provider "${provider}"`);
  }
  return key;
}

/** OpenAI Chat Completions implementation. */
export class OpenAiAdapter implements AiAdapter {
  private readonly model: string;
  private readonly apiKey: string;
  private readonly fetchImpl: FetchImpl;

  constructor(config: AppConfig, fetchImpl?: FetchImpl) {
    this.model = resolveModel('openai', config.aiModel);
    this.apiKey = requireKey('openai', config.openaiApiKey);
    this.fetchImpl = fetchImpl ?? (globalThis.fetch as unknown as FetchImpl);
  }

  async analyze(ctx: AnalysisContext): Promise<AnalysisFeedback[]> {
    const res = await this.fetchImpl(OPENAI_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: buildPrompt(ctx) },
        ],
        response_format: { type: 'json_object' },
      }),
    });

    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = data.choices?.[0]?.message?.content;
    if (typeof content !== 'string') {
      log.warn('AiAdapter: OpenAI response missing content');
      throw new Error('AiAdapter: malformed response');
    }
    return parseFeedback(content);
  }
}

/** Anthropic Messages implementation. */
export class AnthropicAdapter implements AiAdapter {
  private readonly model: string;
  private readonly apiKey: string;
  private readonly fetchImpl: FetchImpl;

  constructor(config: AppConfig, fetchImpl?: FetchImpl) {
    this.model = resolveModel('anthropic', config.aiModel);
    this.apiKey = requireKey('anthropic', config.anthropicApiKey);
    this.fetchImpl = fetchImpl ?? (globalThis.fetch as unknown as FetchImpl);
  }

  async analyze(ctx: AnalysisContext): Promise<AnalysisFeedback[]> {
    const res = await this.fetchImpl(ANTHROPIC_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': ANTHROPIC_VERSION,
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: 2048,
        system: SYSTEM_PROMPT,
        messages: [{ role: 'user', content: buildPrompt(ctx) }],
      }),
    });

    const data = (await res.json()) as {
      content?: { type?: string; text?: string }[];
    };
    const text = data.content?.find((c) => c.type === 'text')?.text;
    if (typeof text !== 'string') {
      throw new Error('AiAdapter: malformed response');
    }
    return parseFeedback(text);
  }
}

/**
 * Build the adapter for the configured provider.
 * @param config Optional config; defaults to loadConfig().
 * @param fetchImpl Optional fetch injection for tests/custom runtimes.
 */
export function createAiAdapter(config?: AppConfig, fetchImpl?: FetchImpl): AiAdapter {
  const cfg = config ?? loadConfig();
  if (cfg.aiProvider === 'anthropic') {
    return new AnthropicAdapter(cfg, fetchImpl);
  }
  return new OpenAiAdapter(cfg, fetchImpl);
}
