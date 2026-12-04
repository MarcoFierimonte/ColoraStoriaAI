import type {
  AdminFeedbackListResponse,
  SubmitFeedbackRequest,
  UserFeedbackRecord,
} from '../../../../shared/types/index.ts';

export class FeedbackError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'FeedbackError';
    this.statusCode = statusCode;
  }
}

export interface FeedbackStore {
  create(record: UserFeedbackRecord): Promise<UserFeedbackRecord>;
  listRecent(limit: number): Promise<UserFeedbackRecord[]>;
  delete(id: string): Promise<boolean>;
}

export interface FeedbackService {
  submitFeedback(input: SubmitFeedbackRequest): Promise<UserFeedbackRecord>;
  listFeedbackForAdmin(limit?: number): Promise<AdminFeedbackListResponse>;
  deleteFeedback(id: string): Promise<void>;
}
