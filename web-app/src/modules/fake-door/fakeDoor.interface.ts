import type {
  AdminFakeDoorSummaryResponse,
  RecordFakeDoorIntentRequest,
  RecordFakeDoorIntentResponse,
  SubscribeWaitlistRequest,
  SubscribeWaitlistResponse,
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
  subscribeWaitlist(
    payload: SubscribeWaitlistRequest
  ): Promise<SubscribeWaitlistResponse>;
  fetchAdminSummary(
    idToken: string,
    limit?: number
  ): Promise<AdminFakeDoorSummaryResponse>;
  deleteWaitlistEntry(idToken: string, entryId: string): Promise<void>;
  deleteIntent(idToken: string, intentId: string): Promise<void>;
}
