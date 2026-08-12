import { httpsCallable, type FunctionsError } from 'firebase/functions';
import { functions } from '../firebase/config';
import type { AnalysisRequest, AnalysisResult } from '../types';

/**
 * Invokes the `analyzeCombat` callable function and returns the structured
 * analysis result. HttpsError is mapped to a thrown Error with a readable
 * message so the UI can surface it directly.
 */
export async function callAnalysis(req: AnalysisRequest): Promise<AnalysisResult> {
  try {
    const callable = httpsCallable<AnalysisRequest, AnalysisResult>(functions, 'analyzeCombat');
    const res = await callable(req);
    return res.data;
  } catch (e) {
    const err = e as FunctionsError;
    if (err?.code && err?.message) {
      throw new Error(`Analysis failed (${err.code}): ${err.message}`);
    }
    throw new Error(`Analysis failed: ${e instanceof Error ? e.message : String(e)}`);
  }
}

/**
 * Extracts a WarcraftLogs report code from a pasted URL or bare code.
 * Supports https://www.warcraftlogs.com/reports/<code> as well as the raw
 * 8-32 character alphanumeric code.
 */
export function parseReportUrl(input: string): { reportCode: string; fightId?: number } {
  const trimmed = input.trim();
  const urlMatch = trimmed.match(/warcraftlogs\.com\/reports\/([a-zA-Z0-9]{8,32})/);
  if (urlMatch) {
    const fightMatch = trimmed.match(/[?&]fight=(\d+)/);
    return {
      reportCode: urlMatch[1],
      fightId: fightMatch ? Number(fightMatch[1]) : undefined,
    };
  }
  const bare = trimmed.match(/^([a-zA-Z0-9]{8,32})$/);
  if (bare) return { reportCode: bare[1] };
  throw new Error('Could not parse a WarcraftLogs report code from that input.');
}
