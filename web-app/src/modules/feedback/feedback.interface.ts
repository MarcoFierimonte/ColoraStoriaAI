import type {
  AdminFeedbackListResponse,
  FeedbackAnalyticsSummary,
  FeedbackGenerationContext,
  FeedbackRatingDistribution,
  FeedbackSource,
  SubmitFeedbackRequest,
  SubmitFeedbackResponse,
  UserFeedbackRecord,
} from '../../../../shared/types/index.ts';

export type {
  AdminFeedbackListResponse,
  FeedbackAnalyticsSummary,
  FeedbackGenerationContext,
  FeedbackRatingDistribution,
  FeedbackSource,
  SubmitFeedbackRequest,
  SubmitFeedbackResponse,
  UserFeedbackRecord,
};

export class FeedbackApiError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'FeedbackApiError';
    this.statusCode = statusCode;
  }
}

export interface FeedbackApiClient {
  submitFeedback(input: SubmitFeedbackRequest): Promise<SubmitFeedbackResponse>;
  listAdminFeedback(
    idToken: string | null,
    limit?: number
  ): Promise<AdminFeedbackListResponse>;
  deleteAdminFeedback(feedbackId: string, idToken: string | null): Promise<void>;
}
