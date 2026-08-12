import { describe, it, expect, vi, beforeEach } from 'vitest';
import { httpsCallable } from 'firebase/functions';
import { callAnalysis, parseReportUrl } from './analysisClient';

// Mock the firebase functions callable so no real network / credentials are used.
vi.mock('firebase/functions', () => ({
  httpsCallable: vi.fn(() => async () => ({ data: { analysisId: 'x' } })),
}));

// Mock the firebase config module. NOTE: the real ../firebase/config.ts contains a
// corrupted token on its apiKey line (`import..._KEY` instead of
// `import.meta.env.VITE_FIREBASE_API_KEY`), which is a syntax error. Mocking it here
// keeps the test suite from loading the broken module. (Reported separately.)
vi.mock('../firebase/config', () => ({
  functions: {} as Record<string, unknown>,
}));

const baseRequest = {
  reportCode: 'abc12345xyz',
  fightId: 1,
  playerName: 'Sam',
} as const;

describe('callAnalysis', () => {
  beforeEach(() => {
    vi.mocked(httpsCallable).mockImplementation(
      () => async () => ({ data: { analysisId: 'x' } }),
    );
  });

  it('invokes httpsCallable with the right request and returns res.data', async () => {
    const result = await callAnalysis({ ...baseRequest });

    expect(httpsCallable).toHaveBeenCalledTimes(1);
    expect(httpsCallable).toHaveBeenCalledWith(expect.anything(), 'analyzeCombat');

    // The callable instance returned by httpsCallable is what we invoke with the request.
    const callable = vi.mocked(httpsCallable).mock.results[0].value as (
      req: typeof baseRequest,
    ) => Promise<{ data: { analysisId: string } }>;
    expect(callable).toBeTypeOf('function');
    await expect(callable({ ...baseRequest })).resolves.toEqual({
      data: { analysisId: 'x' },
    });

    expect(result).toEqual({ analysisId: 'x' });
  });

  it('maps a thrown HttpsError-like error (code + message) into an Error containing the code', async () => {
    // beforeEach re-establishes the success mock, so a persistent override is safe here.
    vi.mocked(httpsCallable).mockImplementation(
      () => async () => {
        const e: any = new Error('boom');
        e.code = 'unauthenticated';
        e.message = 'Login required';
        throw e;
      },
    );

    await expect(callAnalysis({ ...baseRequest })).rejects.toThrow(/unauthenticated/);
    await expect(callAnalysis({ ...baseRequest })).rejects.toThrow(
      /Analysis failed \(unauthenticated\)/,
    );
  });

  it('wraps a thrown error that lacks code/message with a generic message', async () => {
    vi.mocked(httpsCallable).mockImplementation(
      () => async () => {
        throw 'a plain string failure';
      },
    );

    await expect(callAnalysis({ ...baseRequest })).rejects.toThrow(/Analysis failed/);
  });
});

describe('parseReportUrl', () => {
  it('extracts reportCode from a full warcraftlogs.com URL', () => {
    const r = parseReportUrl('https://www.warcraftlogs.com/reports/abc12345xyz');
    expect(r.reportCode).toBe('abc12345xyz');
    expect(r.fightId).toBeUndefined();
  });

  it('extracts reportCode from a bare code', () => {
    const r = parseReportUrl('abc12345xyz');
    expect(r.reportCode).toBe('abc12345xyz');
    expect(r.fightId).toBeUndefined();
  });

  it('parses a ?fight=N query parameter from a URL', () => {
    const r = parseReportUrl('https://www.warcraftlogs.com/reports/abc12345xyz?fight=12');
    expect(r.reportCode).toBe('abc12345xyz');
    expect(r.fightId).toBe(12);
  });

  it('parses a &fight=N query parameter', () => {
    const r = parseReportUrl(
      'https://www.warcraftlogs.com/reports/abc12345xyz?zone=12&fight=7',
    );
    expect(r.reportCode).toBe('abc12345xyz');
    expect(r.fightId).toBe(7);
  });

  it('trims surrounding whitespace before parsing', () => {
    const r = parseReportUrl('   abc12345xyz   ');
    expect(r.reportCode).toBe('abc12345xyz');
  });

  it('throws on garbage input', () => {
    expect(() => parseReportUrl('not a real url')).toThrow();
    expect(() => parseReportUrl('')).toThrow();
    expect(() => parseReportUrl('   ')).toThrow();
  });

  it('throws when the code is too short to be a valid report code', () => {
    expect(() => parseReportUrl('abc')).toThrow();
  });
});
