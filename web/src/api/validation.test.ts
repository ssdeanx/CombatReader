import { describe, it, expect } from 'vitest';
import { analysisFormSchema, analysisMetricSchema } from './validation';

const validInput = {
  reportUrl: 'abc12345xyz',
  playerName: 'Sam',
  metric: 'dps',
} as const;

describe('analysisFormSchema', () => {
  it('passes valid input', () => {
    const result = analysisFormSchema.safeParse(validInput);
    expect(result.success).toBe(true);
  });

  it('passes valid input with optional fields populated', () => {
    const result = analysisFormSchema.safeParse({
      ...validInput,
      fightId: '12',
      spec: 'Frost Mage',
      simcString: '### SimC',
      region: 'US',
      realm: 'Illidan',
    });
    expect(result.success).toBe(true);
  });

  it('fails when playerName is missing (empty)', () => {
    const result = analysisFormSchema.safeParse({ ...validInput, playerName: '' });
    expect(result.success).toBe(false);
  });

  it('fails when reportUrl is empty', () => {
    const result = analysisFormSchema.safeParse({ ...validInput, reportUrl: '' });
    expect(result.success).toBe(false);
  });

  it('fails when metric is not one of the allowed values', () => {
    const result = analysisFormSchema.safeParse({
      ...validInput,
      metric: 'not-a-metric',
    });
    expect(result.success).toBe(false);
  });

  it('fails when fightId is non-numeric', () => {
    const result = analysisFormSchema.safeParse({
      ...validInput,
      fightId: 'abc',
    });
    expect(result.success).toBe(false);
  });
});

describe('analysisMetricSchema', () => {
  it('accepts every documented metric', () => {
    for (const m of ['dps', 'hps', 'bossdps', 'tankhps', 'playerscore', 'execution']) {
      expect(analysisMetricSchema.safeParse(m).success).toBe(true);
    }
  });

  it('rejects an unknown metric', () => {
    expect(analysisMetricSchema.safeParse('nope').success).toBe(false);
  });
});
