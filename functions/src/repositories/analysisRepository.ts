import * as admin from 'firebase-admin';
import type { AnalysisRecord, AnalysisRequest, AnalysisResult } from '../models/types';
import { log } from '../utils/logger';

/**
 * Firestore persistence for analysis runs.
 *
 * All document shaping and collection naming is confined to this repository so
 * handlers stay free of storage details and tests can stub a single seam.
 * `admin.firestore()` is resolved lazily on each call rather than at module
 * load, so importing this file never requires an initialised app.
 */

export const ANALYSES_COLLECTION = 'analyses';

export class AnalysisRepository {
  constructor(private readonly collectionName: string = ANALYSES_COLLECTION) {}

  private collection(): admin.firestore.CollectionReference {
    return admin.firestore().collection(this.collectionName);
  }

  /** Allocates a document id client-side so it can be used as the analysisId. */
  newAnalysisId(): string {
    return this.collection().doc().id;
  }

  doc(analysisId: string): admin.firestore.DocumentReference {
    return this.collection().doc(analysisId);
  }

  /** Writes the initial `pending` record for an accepted request. */
  async createPending(
    analysisId: string,
    request: AnalysisRequest,
    uid: string,
  ): Promise<void> {
    const record: Partial<AnalysisRecord> = {
      ...request,
      analysisId,
      uid,
      status: 'pending',
      createdAt: Date.now(),
    };
    await this.doc(analysisId).set(record);
  }

  /** Merges a finished result over the pending record. */
  async markComplete(analysisId: string, result: AnalysisResult, uid: string): Promise<void> {
    const record: Partial<AnalysisRecord> = { ...result, uid, status: 'complete' };
    await this.doc(analysisId).set(record, { merge: true });
  }

  /** Records a terminal failure without discarding the request fields. */
  async markError(analysisId: string, error: string): Promise<void> {
    const record: Partial<AnalysisRecord> = { status: 'error', error };
    await this.doc(analysisId).set(record, { merge: true });
    log.warn('analysis marked error', { analysisId, error });
  }
}
