import { describe, it, expect } from 'vitest';
import type { AppConfig } from '../../config/secrets';
import type { AnalysisFeedback, MetricBenchmark, RaidbotsUpgrade } from '../../models/types';
import {
  buildPrompt,
  OpenAiAdapter,
  AnthropicAdapter,
  createAiAdapter,
  type FetchImpl,
  type AdapterResponseLike,
} from './adapter';

const sampleBenchmarks: MetricBenchmark[] = [
  {
    metric: 'dps',
    playerAmount: 1000,
    playerPercentile: 50,
    totalParses: 1000,
    topPercent: 1200,
    medianAmount: 1050,
    deltaToTop: 200,
    deltaPercent: 0.1667,
  },
];

const sampleUpgrades: RaidbotsUpgrade[] = [
  {
    slot: 'head',
    item: 'Helm of the Conqueror',
    score: 95,
    gainDps: 150,
    source: 'raidbots',
  },
];

const sampleFeedback: AnalysisFeedback[] = [
  {
    id: 'gear-head',
    priority: 'high',
    category: 'gear',
    title: 'Upgrade your head slot',
    detail:
      'RaidBots sims the Helm of the Conqueror at +150 DPS, closing part of ' +
      'your 200 DPS gap to the top-1% parse.',
    evidence: 'RaidBots upgrade: head +150 DPS',
    expectedGain: '+150 DPS',
  },
  {
    id: 'exec-downtime',
    priority: 'medium',
    category: 'execution',
    title: 'Reduce downtime',
    detail:
      'Your DPS is at the 50th percentile (1000) vs a 1200 top-1% target; ' +
      'tightening rotation gaps should recover a portion of the 16.7% gap.',
    evidence: 'DPS benchmark: 50th pct, deltaToTop 200',
    expectedGain: '+~3% DPS',
  },
];

function openAiBody(feedback: AnalysisFeedback[]): AdapterResponseLike {
  return {
    ok: true,
    status: 200,
    json: async () => ({
      choices: [
        { message: { content: JSON.stringify({ feedback }) } },
      ],
    }),
    text: async () => '',
  };
}

function anthropicBody(feedback: AnalysisFeedback[]): AdapterResponseLike {
  return {
    ok: true,
    status: 200,
    json: async () => ({
      content: [
        { type: 'text', text: JSON.stringify({ feedback }) },
      ],
    }),
    text: async () => '',
  };
}

function captureFetch(
  responder: (input: string, init?: Record<string, unknown>) => AdapterResponseLike,
): { fetchImpl: FetchImpl; calls: Array<{ input: string; init?: Record<string, unknown> }> } {
  const calls: Array<{ input: string; init?: Record<string, unknown> }> = [];
  const fetchImpl: FetchImpl = (input, init) => {
    calls.push({ input, init });
    return Promise.resolve(responder(input, init));
  };
  return { fetchImpl, calls };
}

const openaiConfig: AppConfig = {
  warcraftlogsClientId: '',
  warcraftlogsClientSecret: '',
  raidbotsApiKey: '',
  aiProvider: 'openai',
  openaiApiKey: 'sk-test',
  anthropicApiKey: '',
  aiModel: '',
  appUrl: '',
};

const anthropicConfig: AppConfig = {
  ...openaiConfig,
  aiProvider: 'anthropic',
  openaiApiKey: '',
  anthropicApiKey: 'ant-test',
};

describe('buildPrompt', () => {
  it('includes the benchmarks and upgrades data', () => {
    const prompt = buildPrompt({
      playerName: 'Tester',
      spec: 'Frost Mage',
      benchmarks: sampleBenchmarks,
      upgrades: sampleUpgrades,
    });
    expect(prompt).toContain('Tester');
    expect(prompt).toContain('Frost Mage');
    // Benchmarks serialized into the prompt
    expect(prompt).toContain('"metric": "dps"');
    expect(prompt).toContain('"playerAmount": 1000');
    // Upgrades serialized into the prompt
    expect(prompt).toContain('"slot": "head"');
    expect(prompt).toContain('Helm of the Conqueror');
    expect(prompt).toContain('feedback');
  });
});

describe('OpenAiAdapter', () => {
  it('POSTs to chat/completions and parses the feedback array', async () => {
    const { fetchImpl, calls } = captureFetch(() => openAiBody(sampleFeedback));
    const adapter = new OpenAiAdapter(openaiConfig, fetchImpl);

    const result = await adapter.analyze({
      playerName: 'Tester',
      spec: 'Frost Mage',
      benchmarks: sampleBenchmarks,
      upgrades: sampleUpgrades,
    });

    expect(calls).toHaveLength(1);
    expect(calls[0].input).toBe('https://api.openai.com/v1/chat/completions');
    const init = calls[0].init as {
      method: string;
      headers: Record<string, string>;
      body: string;
    };
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer sk-test');
    const sent = JSON.parse(init.body);
    expect(sent.model).toBe('gpt-4o'); // default when aiModel empty
    expect(sent.response_format).toEqual({ type: 'json_object' });
    expect(sent.messages[0].role).toBe('system');
    expect(sent.messages[1].role).toBe('user');

    expect(result).toEqual(sampleFeedback);
    expect(result[0].priority).toBe('high');
  });
});

describe('AnthropicAdapter', () => {
  it('POSTs to /v1/messages and parses content[0].text JSON', async () => {
    const { fetchImpl, calls } = captureFetch(() => anthropicBody(sampleFeedback));
    const adapter = new AnthropicAdapter(anthropicConfig, fetchImpl);

    const result = await adapter.analyze({
      playerName: 'Tester',
      spec: 'Frost Mage',
      benchmarks: sampleBenchmarks,
      upgrades: sampleUpgrades,
    });

    expect(calls).toHaveLength(1);
    expect(calls[0].input).toBe('https://api.anthropic.com/v1/messages');
    const init = calls[0].init as {
      method: string;
      headers: Record<string, string>;
      body: string;
    };
    expect(init.method).toBe('POST');
    expect(init.headers['x-api-key']).toBe('ant-test');
    expect(init.headers['anthropic-version']).toBe('2023-06-01');
    const sent = JSON.parse(init.body);
    expect(sent.model).toBe('claude-3-5-sonnet-latest'); // default
    expect(sent.system).toBeDefined();
    expect(sent.messages[0].role).toBe('user');

    expect(result).toEqual(sampleFeedback);
  });
});

describe('malformed responses', () => {
  it('throws when the JSON cannot be parsed', async () => {
    const { fetchImpl } = captureFetch(() => ({
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: 'not json {{{' } }] }),
      text: async () => '',
    }));
    const adapter = new OpenAiAdapter(openaiConfig, fetchImpl);
    await expect(
      adapter.analyze({
        playerName: 'Tester',
        spec: 'Frost Mage',
        benchmarks: sampleBenchmarks,
        upgrades: sampleUpgrades,
      }),
    ).rejects.toThrow('AiAdapter: malformed response');
  });

  it('throws when the JSON shape does not match AnalysisFeedback', async () => {
    const { fetchImpl } = captureFetch(() => ({
      ok: true,
      status: 200,
      json: async () => ({
        choices: [
          { message: { content: JSON.stringify({ feedback: [{ foo: 'bar' }] }) } },
        ],
      }),
      text: async () => '',
    }));
    const adapter = new OpenAiAdapter(openaiConfig, fetchImpl);
    await expect(
      adapter.analyze({
        playerName: 'Tester',
        spec: 'Frost Mage',
        benchmarks: sampleBenchmarks,
        upgrades: sampleUpgrades,
      }),
    ).rejects.toThrow('AiAdapter: malformed response');
  });
});

describe('createAiAdapter', () => {
  it('defaults to the OpenAI adapter for the openai provider', () => {
    const adapter = createAiAdapter(openaiConfig);
    expect(adapter).toBeInstanceOf(OpenAiAdapter);
  });

  it('selects the Anthropic adapter for the anthropic provider', () => {
    const adapter = createAiAdapter(anthropicConfig);
    expect(adapter).toBeInstanceOf(AnthropicAdapter);
  });
});
