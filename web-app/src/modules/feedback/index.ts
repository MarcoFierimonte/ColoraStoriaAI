import type {
  AdminFeedbackListResponse,
  FeedbackApiClient,
  SubmitFeedbackRequest,
  SubmitFeedbackResponse,
} from './feedback.interface';
import { FetchFeedbackClient } from './implementations/fetchFeedbackClient';

export {
  FeedbackApiError,
  type AdminFeedbackListResponse,
  type FeedbackAnalyticsSummary,
  type FeedbackApiClient,
  type FeedbackGenerationContext,
  type FeedbackRatingDistribution,
  type FeedbackSource,
  type SubmitFeedbackRequest,
  type SubmitFeedbackResponse,
  type UserFeedbackRecord,
} from './feedback.interface';
export { FetchFeedbackClient } from './implementations/fetchFeedbackClient';

export const feedbackApiClient: FeedbackApiClient = new FetchFeedbackClient('/api');

export function submitFeedbackApi(
  input: SubmitFeedbackRequest
): Promise<SubmitFeedbackResponse> {
  return feedbackApiClient.submitFeedback(input);
}

export function listAdminFeedbackApi(
  idToken: string | null,
  limit?: number
): Promise<AdminFeedbackListResponse> {
  return feedbackApiClient.listAdminFeedback(idToken, limit);
}

export function deleteAdminFeedbackApi(
  feedbackId: string,
  idToken: string | null
): Promise<void> {
  return feedbackApiClient.deleteAdminFeedback(feedbackId, idToken);
}
