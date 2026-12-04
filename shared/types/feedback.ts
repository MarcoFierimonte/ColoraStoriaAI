import {
  FEEDBACK_SOURCES,
  isFeedbackSource,
  type ColoringAgeGroup,
  type ColoringStyleMode,
  type FeedbackSource,
  type ThemeId,
} from '../config/index.ts';

export { FEEDBACK_SOURCES, isFeedbackSource, type FeedbackSource };

export interface FeedbackGenerationContext {
  mode: ColoringStyleMode;
  themeId?: ThemeId;
  ageGroup?: ColoringAgeGroup;
}

export interface SubmitFeedbackRequest {
  source: FeedbackSource;
  photoRating?: number | null;
  photoComment?: string | null;
  generalFeedback?: string | null;
  generationContext?: FeedbackGenerationContext | null;
  website?: string;
}

export interface SubmitFeedbackResponse {
  ok: true;
  id: string;
  createdAtMs: number;
}

export interface UserFeedbackRecord {
  id: string;
  source: FeedbackSource;
  photoRating: number | null;
  photoComment: string | null;
  generalFeedback: string | null;
  generationContext: FeedbackGenerationContext | null;
  createdAtMs: number;
}

export interface FeedbackRatingDistribution {
  1: number;
  2: number;
  3: number;
  4: number;
  5: number;
}

export interface FeedbackAnalyticsSummary {
  totalCount: number;
  postGenerationCount: number;
  landingGenericCount: number;
  ratedCount: number;
  averageRating: number | null;
  ratingDistribution: FeedbackRatingDistribution;
  withPhotoCommentCount: number;
  withGeneralFeedbackCount: number;
}

export interface AdminFeedbackListResponse {
  items: UserFeedbackRecord[];
  summary: FeedbackAnalyticsSummary;
}
