import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getServerConfig } from '../config/index.ts';
import { freeBooksService } from '../free-books/index.ts';
import { serverMediaValidator } from '../media-validation/index.ts';
import { DefaultSocialPostsService } from './implementations/defaultSocialPostsService.ts';
import { FirestoreSocialPostStore } from './implementations/firestoreSocialPostStore.ts';
import {
  DEFAULT_SOCIAL_COPY_MODEL,
  GeminiSocialCopyGenerator,
  buildFallbackSocialCopy,
} from './implementations/geminiSocialCopyGenerator.ts';
import { InMemorySocialPostStore } from './implementations/inMemorySocialPostStore.ts';
import {
  BEFORE_AFTER_DRAWING_BOX,
  SharpSocialPinComposer,
  escapeSvgXml,
  wrapSvgTextLines,
} from './implementations/sharpSocialPinComposer.ts';
import type {
  SocialPostStore,
  SocialPostsService,
} from './socialPosts.interface.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../../../..');
const DEFAULT_FIREBASE_CONFIG_PATH = path.resolve(
  ROOT_DIR,
  'firebase-applet-config.json'
);

export {
  SocialPostsError,
  type ComposeSocialPinInput,
  type ComposedSocialPinOutput,
  type CreateSocialPostServiceInput,
  type ExportedSocialPinImageResult,
  type GeneratedSocialCopy,
  type SocialCopyGenerationInput,
  type SocialCopyGenerator,
  type SocialPinComposer,
  type SocialPostAssetId,
  type SocialPostStore,
  type SocialPostsService,
  type StoredSocialPostAsset,
  type StoredSocialPostRecord,
} from './socialPosts.interface.ts';
export { DefaultSocialPostsService } from './implementations/defaultSocialPostsService.ts';
export { FirestoreSocialPostStore } from './implementations/firestoreSocialPostStore.ts';
export {
  DEFAULT_SOCIAL_COPY_MODEL,
  GeminiSocialCopyGenerator,
  buildFallbackSocialCopy,
} from './implementations/geminiSocialCopyGenerator.ts';
export { InMemorySocialPostStore } from './implementations/inMemorySocialPostStore.ts';
export {
  BEFORE_AFTER_DRAWING_BOX,
  SharpSocialPinComposer,
  escapeSvgXml,
  wrapSvgTextLines,
} from './implementations/sharpSocialPinComposer.ts';

const config = getServerConfig();

export const socialPostStore: SocialPostStore =
  config.socialPostsStoreMode === 'memory'
    ? new InMemorySocialPostStore()
    : new FirestoreSocialPostStore(DEFAULT_FIREBASE_CONFIG_PATH);

export const socialPinComposer = new SharpSocialPinComposer();

export const socialCopyGenerator = new GeminiSocialCopyGenerator({
  apiKey: config.geminiApiKey,
  model: DEFAULT_SOCIAL_COPY_MODEL,
});

export const socialPostsService: SocialPostsService =
  new DefaultSocialPostsService({
    store: socialPostStore,
    composer: socialPinComposer,
    copyGenerator: socialCopyGenerator,
    freeBooks: freeBooksService,
    mediaValidator: serverMediaValidator,
    appBaseUrl: config.appBaseUrl,
  });
