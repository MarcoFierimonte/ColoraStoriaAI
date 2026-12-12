import type {
  AdminFakeDoorSummaryResponse,
  RecordFakeDoorIntentRequest,
  RecordFakeDoorIntentResponse,
  ResetFakeDoorMetricsResponse,
} from '../../../../shared/types/index.ts';

export class FakeDoorApiError extends Error {
  readonly statusCode: number;
  readonly reason?: string;

  constructor(message: string, statusCode = 400, reason?: string) {
    super(message);
    this.name = 'FakeDoorApiError';
    this.statusCode = statusCode;
    this.reason = reason;
  }
}

export interface FakeDoorApiClient {
  recordIntent(
    payload: RecordFakeDoorIntentRequest
  ): Promise<RecordFakeDoorIntentResponse>;
  fetchAdminSummary(
    idToken: string,
    limit?: number
  ): Promise<AdminFakeDoorSummaryResponse>;
  deleteIntent(idToken: string, intentId: string): Promise<void>;
  resetMetrics(idToken: string): Promise<ResetFakeDoorMetricsResponse>;
}
