import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { aiProviderRegistry } from '../ai-providers/index.ts';
import { getServerConfig } from '../config/index.ts';
import { serverMediaValidator } from '../media-validation/index.ts';
import { printPdfGenerator } from '../print-pdf/index.ts';
import {
  generationTelemetryService,
  promptEvalService,
} from '../prompt-eval/index.ts';
import { promptRepository } from '../prompts/index.ts';
import { DefaultFreeBooksService } from './implementations/defaultFreeBooksService.ts';
import { FirestoreFreeBookStore } from './implementations/firestoreFreeBookStore.ts';
import { InMemoryFreeBookStore } from './implementations/inMemoryFreeBookStore.ts';
import type { FreeBooksService, FreeBookStore } from './freeBooks.interface.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../../../..');
const DEFAULT_EXAMPLES_DIR = path.resolve(
  ROOT_DIR,
  'web-app/src/assets/images/examples'
);
const DEFAULT_FIREBASE_CONFIG_PATH = path.resolve(
  ROOT_DIR,
  'firebase-applet-config.json'
);

export {
  FreeBooksError,
  type AdminAddFreeBookPageInput,
  type AdminCreateLandingExampleInput,
  type AdminTransformPhotoInput,
  type AdminUpdateLandingExampleInput,
  type ExportedExampleAssetResult,
  type ExportedFreePagePngResult,
  type FreeBookStore,
  type FreeBooksService,
  type StoredFreeBookRecord,
  type StoredLandingExampleRecord,
} from './freeBooks.interface.ts';
export { DefaultFreeBooksService } from './implementations/defaultFreeBooksService.ts';
export { FirestoreFreeBookStore } from './implementations/firestoreFreeBookStore.ts';
export { InMemoryFreeBookStore } from './implementations/inMemoryFreeBookStore.ts';

const config = getServerConfig();

const defaultStore: FreeBookStore =
  config.promptEvalStoreMode === 'memory'
    ? new InMemoryFreeBookStore()
    : new FirestoreFreeBookStore(DEFAULT_FIREBASE_CONFIG_PATH);

export const freeBooksService: FreeBooksService = new DefaultFreeBooksService({
  store: defaultStore,
  printPdf: printPdfGenerator,
  mediaValidator: serverMediaValidator,
  providers: aiProviderRegistry,
  prompts: promptRepository,
  promptEvalService,
  telemetryService: generationTelemetryService,
  examplesDir: DEFAULT_EXAMPLES_DIR,
});
