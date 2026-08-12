import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { AnalysisResult } from './models/types';

/**
 * Entrypoint tests.
 *
 * `firebase-admin` and `firebase-functions/v2/https` are fully mocked: the
 * onCall/onRequest shims capture the registered handlers so the request
 * lifecycle can be exercised in-process with no emulator, credentials or
 * network. The orchestrator is stubbed through the composition-root seam.
 */

const h = vi.hoisted(() => {
  class MockHttpsError extends Error {
    constructor(
      public readonly code: string,
      message: string,
      public readonly details?: unknown,
    ) {
      super(message);
      this.name = 'HttpsError';
    }
  }

  const setMock = vi.fn();
  const docMock = vi.fn(() => ({ id: 'generated-analysis-id', set: setMock }));
  const collectionMock = vi.fn(() => ({ doc: docMock }));
  const firestoreMock = vi.fn(() => ({ collection: collectionMock }));
  const initializeApp = vi.fn();
  const runMock = vi.fn();

  const captured: {
    callable?: (req: unknown) => Promise<unknown>;
    http?: (req: unknown, res: unknown) => void;
  } = {};

  return {
    MockHttpsError,
    setMock,
    docMock,
    collectionMock,
    firestoreMock,
    initializeApp,
    runMock,
    captured,
  };
});

vi.mock('firebase-admin', () => ({
  apps: [],
  initializeApp: h.initializeApp,
  firestore: h.firestoreMock,
}));

vi.mock('firebase-functions/v2/https', () => ({
  HttpsError: h.MockHttpsError,
  onCall: (a: unknown, b?: unknown) => {
    h.captured.callable = (b ?? a) as (req: unknown) => Promise<unknown>;
    return { __type: 'callable' };
  },
  onRequest: (a: unknown, b?: unknown) => {
    h.captured.http = (b ?? a) as (req: unknown, res: unknown) => void;
    return { __type: 'http' };
  },
}));

vi.mock('./bootstrap/container', () => ({
  getAnalysisRunner: () => ({ run: h.runMock }),
  setAnalysisRunner: vi.fn(),
}));

// Registers analyzeCombat/healthCheck against the mocks above.
import './index';

const validData = {
  reportCode: 'aBcD1234wxyz',
  fightId: 7,
  playerName: 'Thrallbait',
  metric: 'dps' as const,
};

const fakeResult: AnalysisResult = {
  analysisId: 'generated-analysis-id',
  reportCode: validData.reportCode,
  fightId: validData.fightId,
  playerName: validData.playerName,
  spec: 'Fury',
  overallPercentile: 82,
  benchmarks: [],
  upgrades: [],
  feedback: [],
  summary: 'Solid parse; tighten cooldown usage.',
  createdAt: 1_700_000_000_000,
};

const callHandler = (req: unknown) => {
  if (!h.captured.callable) throw new Error('onCall handler was never registered');
  return h.captured.callable(req);
};

beforeEach(() => {
  vi.clearAllMocks();
  h.setMock.mockResolvedValue(undefined);
  h.docMock.mockReturnValue({ id: 'generated-analysis-id', set: h.setMock });
  h.collectionMock.mockReturnValue({ doc: h.docMock });
  h.firestoreMock.mockReturnValue({ collection: h.collectionMock });
  h.runMock.mockResolvedValue(fakeResult);
});

describe('analyzeCombat', () => {
  it('registers a callable handler', () => {
    expect(h.captured.callable).toBeTypeOf('function');
  });

  it('persists pending then complete and returns the orchestrator result', async () => {
    const result = await callHandler({ auth: { uid: 'user-1' }, data: validData });

    expect(result).toEqual(fakeResult);
    expect(h.collectionMock).toHaveBeenCalledWith('analyses');
    expect(h.runMock).toHaveBeenCalledWith(
      expect.objectContaining({ reportCode: validData.reportCode, fightId: 7 }),
      'generated-analysis-id',
    );

    expect(h.setMock).toHaveBeenCalledTimes(2);

    const [pending] = h.setMock.mock.calls[0];
    expect(pending).toMatchObject({
      reportCode: validData.reportCode,
      fightId: 7,
      playerName: 'Thrallbait',
      uid: 'user-1',
      status: 'pending',
      analysisId: 'generated-analysis-id',
    });
    expect(pending.createdAt).toBeTypeOf('number');

    const [complete, options] = h.setMock.mock.calls[1];
    expect(complete).toMatchObject({
      ...fakeResult,
      uid: 'user-1',
      status: 'complete',
    });
    expect(options).toEqual({ merge: true });
  });

  it('rejects unauthenticated callers without writing', async () => {
    await expect(callHandler({ data: validData })).rejects.toMatchObject({
      code: 'unauthenticated',
      message: 'Login required',
    });
    expect(h.setMock).not.toHaveBeenCalled();
    expect(h.runMock).not.toHaveBeenCalled();
  });

  it('rejects invalid payloads with invalid-argument before persisting', async () => {
    await expect(
      callHandler({ auth: { uid: 'user-1' }, data: { reportCode: 'short', fightId: -1 } }),
    ).rejects.toMatchObject({ code: 'invalid-argument' });
    expect(h.setMock).not.toHaveBeenCalled();
    expect(h.runMock).not.toHaveBeenCalled();
  });

  it('records status error and throws internal when orchestration fails', async () => {
    h.runMock.mockRejectedValue(new Error('warcraftlogs 503'));

    await expect(
      callHandler({ auth: { uid: 'user-1' }, data: validData }),
    ).rejects.toMatchObject({ code: 'internal', message: 'analysis failed' });

    const [errorDoc, options] = h.setMock.mock.calls[1];
    expect(errorDoc).toMatchObject({ status: 'error' });
    expect(String(errorDoc.error)).toContain('warcraftlogs 503');
    expect(options).toEqual({ merge: true });
  });
});

describe('healthCheck', () => {
  it('responds 200 with ok:true', () => {
    const json = vi.fn();
    const status = vi.fn(() => ({ json }));
    if (!h.captured.http) throw new Error('onRequest handler was never registered');

    h.captured.http({}, { status, json });

    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ ok: true }));
  });
});
