import { getServerConfig } from '../config/index.ts';
import type { FeedbackService, FeedbackStore } from './feedback.interface.ts';
import {
  DefaultFeedbackService,
  computeFeedbackSummary,
} from './implementations/defaultFeedbackService.ts';
import { FirestoreFeedbackStore } from './implementations/firestoreFeedbackStore.ts';
import { InMemoryFeedbackStore } from './implementations/inMemoryFeedbackStore.ts';

export {
  FeedbackError,
  type FeedbackService,
  type FeedbackStore,
} from './feedback.interface.ts';
export {
  DefaultFeedbackService,
  computeFeedbackSummary,
} from './implementations/defaultFeedbackService.ts';
export { FirestoreFeedbackStore } from './implementations/firestoreFeedbackStore.ts';
export { InMemoryFeedbackStore } from './implementations/inMemoryFeedbackStore.ts';

const serverConfig = getServerConfig();

export const feedbackStore: FeedbackStore =
  serverConfig.feedbackStoreMode === 'memory'
    ? new InMemoryFeedbackStore()
    : new FirestoreFeedbackStore();

export const feedbackService: FeedbackService = new DefaultFeedbackService(
  feedbackStore
);
