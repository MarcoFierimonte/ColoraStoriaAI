import crypto from 'node:crypto';
import {
  FEEDBACK_ADMIN_DEFAULT_LIMIT,
  FEEDBACK_ADMIN_MAX_LIMIT,
  FEEDBACK_COMMENT_MAX_LENGTH,
  FEEDBACK_GENERAL_MAX_LENGTH,
  FEEDBACK_MAX_RATING,
  FEEDBACK_MIN_RATING,
  isAllowedThemeId,
  isColoringAgeGroup,
  isColoringStyleMode,
  isFeedbackSource,
} from '../../../../../shared/config/index.ts';
import type {
  AdminFeedbackListResponse,
  FeedbackAnalyticsSummary,
  FeedbackGenerationContext,
  FeedbackRatingDistribution,
  SubmitFeedbackRequest,
  UserFeedbackRecord,
} from '../../../../../shared/types/index.ts';
import {
  FeedbackError,
  type FeedbackService,
  type FeedbackStore,
} from '../feedback.interface.ts';

const VALID_FEEDBACK_ID = /^[a-zA-Z0-9_-]{1,128}$/;

function normalizeOptionalText(
  raw: unknown,
  maxLength: number,
  fieldLabel: string
): string | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'string') {
    throw new FeedbackError(`${fieldLabel} non valido.`, 400);
  }
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.length > maxLength) {
    throw new FeedbackError(
      `${fieldLabel} può contenere al massimo ${maxLength} caratteri.`,
      400
    );
  }
  return trimmed;
}

function normalizePhotoRating(raw: unknown): number | null {
  if (raw === undefined || raw === null || raw === '') return null;
  const parsed = typeof raw === 'number' ? raw : Number(raw);
  if (
    !Number.isInteger(parsed) ||
    parsed < FEEDBACK_MIN_RATING ||
    parsed > FEEDBACK_MAX_RATING
  ) {
    throw new FeedbackError('Seleziona un voto intero da 1 a 5.', 400);
  }
  return parsed;
}

function sanitizeGenerationContext(
  raw: unknown
): FeedbackGenerationContext | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Record<string, unknown>;
  const rawMode =
    typeof candidate.mode === 'string' ? candidate.mode.trim() : '';
  if (!isColoringStyleMode(rawMode)) {
    return null;
  }

  if (rawMode === 'fedele') {
    return { mode: 'fedele' };
  }

  const rawTheme =
    typeof candidate.themeId === 'string' ? candidate.themeId.trim() : '';
  const rawAge =
    typeof candidate.ageGroup === 'string' ? candidate.ageGroup.trim() : '';

  return {
    mode: 'creativa',
    ...(rawTheme && isAllowedThemeId(rawTheme) ? { themeId: rawTheme } : {}),
    ...(rawAge && isColoringAgeGroup(rawAge) ? { ageGroup: rawAge } : {}),
  };
}

/**
 * Computes aggregate analytics across stored anonymous feedback entries.
 */
export function computeFeedbackSummary(
  items: readonly UserFeedbackRecord[]
): FeedbackAnalyticsSummary {
  const distribution: FeedbackRatingDistribution = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
  };

  let postGenerationCount = 0;
  let landingGenericCount = 0;
  let ratedCount = 0;
  let ratingSum = 0;
  let withPhotoCommentCount = 0;
  let withGeneralFeedbackCount = 0;

  for (const item of items) {
    if (item.source === 'post_generation') {
      postGenerationCount += 1;
    } else if (item.source === 'landing_generic') {
      landingGenericCount += 1;
    }

    if (
      typeof item.photoRating === 'number' &&
      Number.isInteger(item.photoRating) &&
      item.photoRating >= 1 &&
      item.photoRating <= 5
    ) {
      ratedCount += 1;
      ratingSum += item.photoRating;
      distribution[item.photoRating as 1 | 2 | 3 | 4 | 5] += 1;
    }

    if (item.photoComment) {
      withPhotoCommentCount += 1;
    }
    if (item.generalFeedback) {
      withGeneralFeedbackCount += 1;
    }
  }

  return {
    totalCount: items.length,
    postGenerationCount,
    landingGenericCount,
    ratedCount,
    averageRating:
      ratedCount > 0 ? Number((ratingSum / ratedCount).toFixed(2)) : null,
    ratingDistribution: distribution,
    withPhotoCommentCount,
    withGeneralFeedbackCount,
  };
}

/**
 * Default feedback domain service storing strictly anonymous user ratings and comments.
 */
export class DefaultFeedbackService implements FeedbackService {
  private readonly store: FeedbackStore;
  private readonly nowFn: () => number;
  private readonly idGenerator: () => string;

  constructor(
    store: FeedbackStore,
    nowFn: () => number = () => Date.now(),
    idGenerator: () => string = () => crypto.randomUUID()
  ) {
    this.store = store;
    this.nowFn = nowFn;
    this.idGenerator = idGenerator;
  }

  async submitFeedback(
    input: SubmitFeedbackRequest
  ): Promise<UserFeedbackRecord> {
    const rawSource = typeof input?.source === 'string' ? input.source.trim() : '';
    if (!isFeedbackSource(rawSource)) {
      throw new FeedbackError('Origine feedback non valida.', 400);
    }

    const generalFeedback = normalizeOptionalText(
      input.generalFeedback,
      FEEDBACK_GENERAL_MAX_LENGTH,
      'Il feedback generico'
    );

    if (rawSource === 'landing_generic') {
      if (!generalFeedback) {
        throw new FeedbackError('Scrivi il tuo feedback prima di inviare.', 400);
      }
      const record: UserFeedbackRecord = {
        id: this.idGenerator(),
        source: 'landing_generic',
        photoRating: null,
        photoComment: null,
        generalFeedback,
        generationContext: null,
        createdAtMs: this.nowFn(),
      };
      return this.store.create(record);
    }

    const photoRating = normalizePhotoRating(input.photoRating);
    const photoComment = normalizeOptionalText(
      input.photoComment,
      FEEDBACK_COMMENT_MAX_LENGTH,
      'Il commento sul disegno'
    );

    if (photoComment !== null && photoRating === null) {
      throw new FeedbackError(
        'Seleziona anche un voto da 1 a 5 per il commento sul disegno.',
        400
      );
    }

    if (photoRating === null && generalFeedback === null) {
      throw new FeedbackError(
        'Seleziona un voto da 1 a 5 oppure scrivi un feedback generico prima di inviare.',
        400
      );
    }

    const record: UserFeedbackRecord = {
      id: this.idGenerator(),
      source: 'post_generation',
      photoRating,
      photoComment,
      generalFeedback,
      generationContext: sanitizeGenerationContext(input.generationContext),
      createdAtMs: this.nowFn(),
    };

    return this.store.create(record);
  }

  async listFeedbackForAdmin(
    limit = FEEDBACK_ADMIN_DEFAULT_LIMIT
  ): Promise<AdminFeedbackListResponse> {
    const normalizedLimit = Number.isFinite(limit)
      ? Math.max(1, Math.min(FEEDBACK_ADMIN_MAX_LIMIT, Math.trunc(limit)))
      : FEEDBACK_ADMIN_DEFAULT_LIMIT;

    const items = await this.store.listRecent(normalizedLimit);
    return {
      items,
      summary: computeFeedbackSummary(items),
    };
  }

  async deleteFeedback(id: string): Promise<void> {
    const normalizedId = typeof id === 'string' ? id.trim() : '';
    if (!VALID_FEEDBACK_ID.test(normalizedId)) {
      throw new FeedbackError('ID feedback non valido.', 400);
    }
    const deleted = await this.store.delete(normalizedId);
    if (!deleted) {
      throw new FeedbackError('Feedback non trovato.', 404);
    }
  }
}
