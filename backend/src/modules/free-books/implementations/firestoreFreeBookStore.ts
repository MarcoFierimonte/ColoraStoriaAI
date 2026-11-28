import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getApps, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import {
  DEFAULT_FREE_BOOK_TARGET_PAGES,
  isAllowedThemeId,
  isColoringAgeGroup,
  isColoringStyleMode,
  isFreeBookAccentTone,
  isLandingExampleCategory,
} from '../../../../../shared/config/index.ts';
import type {
  FreeBookPageSummary,
  LandingExampleSlot,
} from '../../../../../shared/types/index.ts';
import type {
  FreeBookStore,
  StoredFreeBookRecord,
  StoredLandingExampleRecord,
} from '../freeBooks.interface.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_FIREBASE_CONFIG_PATH = path.resolve(
  __dirname,
  '../../../../../firebase-applet-config.json'
);

const BOOKS_COLLECTION = 'free_books';
const PAGE_ASSETS_SUBCOLLECTION = 'page_assets';
const EXAMPLES_COLLECTION = 'landing_examples';
const EXAMPLE_ASSETS_SUBCOLLECTION = 'assets';
const META_COLLECTION = 'free_books_meta';
const SEED_META_DOC_ID = 'seed_v1';
const EXAMPLES_SEED_META_DOC_ID = 'seed_examples_v1';
const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const ALLOWED_EXAMPLE_SLOTS = new Set<LandingExampleSlot>([
  'photo',
  'faithful',
  'creative',
]);

interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((entry) => entry !== undefined)
      .map((entry) => stripUndefined(entry)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val !== undefined) {
        out[key] = stripUndefined(val);
      }
    }
    return out as T;
  }
  return value;
}

function normalizePage(raw: unknown, idx: number): FreeBookPageSummary | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = String(obj.id ?? '').trim();
  const previewDataUrl = String(obj.previewDataUrl ?? '').trim();
  if (!id || !previewDataUrl) return null;

  const rawMode = String(obj.mode ?? 'fedele');
  const mode = isColoringStyleMode(rawMode) ? rawMode : 'fedele';
  const rawTheme = typeof obj.themeId === 'string' ? obj.themeId : '';
  const rawAge = typeof obj.ageGroup === 'string' ? obj.ageGroup : '';

  return {
    id,
    title: String(obj.title ?? `Pagina ${idx + 1}`),
    sortOrder:
      typeof obj.sortOrder === 'number' && Number.isFinite(obj.sortOrder)
        ? obj.sortOrder
        : idx,
    mode,
    ...(mode === 'creativa' && isAllowedThemeId(rawTheme)
      ? { themeId: rawTheme }
      : {}),
    ...(mode === 'creativa' && isColoringAgeGroup(rawAge)
      ? { ageGroup: rawAge }
      : {}),
    previewDataUrl,
  };
}

function normalizeBookRecord(
  docId: string,
  raw: FirebaseFirestore.DocumentData
): StoredFreeBookRecord {
  const rawTone = String(raw.accentTone ?? 'yellow');
  const accentTone = isFreeBookAccentTone(rawTone) ? rawTone : 'yellow';
  const rawPages = Array.isArray(raw.pages) ? raw.pages : [];
  const pages = rawPages
    .map((entry, idx) => normalizePage(entry, idx))
    .filter((entry): entry is FreeBookPageSummary => entry !== null)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  return {
    id: String(raw.id ?? docId),
    slug: String(raw.slug ?? docId),
    title: String(raw.title ?? 'Libro da colorare'),
    description: String(raw.description ?? ''),
    accentTone,
    targetPages:
      typeof raw.targetPages === 'number' && raw.targetPages > 0
        ? raw.targetPages
        : DEFAULT_FREE_BOOK_TARGET_PAGES,
    published: Boolean(raw.published),
    sortOrder:
      typeof raw.sortOrder === 'number' && Number.isFinite(raw.sortOrder)
        ? raw.sortOrder
        : 0,
    coverPageId:
      typeof raw.coverPageId === 'string' && raw.coverPageId.trim()
        ? raw.coverPageId
        : null,
    pages,
    createdAtMs: Number(raw.createdAtMs ?? 0),
    updatedAtMs: Number(raw.updatedAtMs ?? 0),
    createdByEmail: String(raw.createdByEmail ?? ''),
  };
}

function normalizeLandingExampleRecord(
  docId: string,
  raw: FirebaseFirestore.DocumentData
): StoredLandingExampleRecord {
  const rawCategory = String(raw.categoryLabel ?? 'Animali');
  const categoryLabel = isLandingExampleCategory(rawCategory)
    ? rawCategory
    : 'Animali';
  const rawTheme = typeof raw.creativeThemeId === 'string' ? raw.creativeThemeId : '';

  return {
    id: String(raw.id ?? docId),
    slug: String(raw.slug ?? docId),
    title: String(raw.title ?? 'Esempio'),
    categoryLabel,
    ...(isAllowedThemeId(rawTheme) ? { creativeThemeId: rawTheme } : {}),
    hasFaithful: Boolean(raw.hasFaithful),
    hasCreative: Boolean(raw.hasCreative),
    bundledPhotoSlug:
      typeof raw.bundledPhotoSlug === 'string' && raw.bundledPhotoSlug.trim()
        ? raw.bundledPhotoSlug.trim()
        : null,
    bundledFaithfulSlug:
      typeof raw.bundledFaithfulSlug === 'string' &&
      raw.bundledFaithfulSlug.trim()
        ? raw.bundledFaithfulSlug.trim()
        : null,
    bundledCreativeSlug:
      typeof raw.bundledCreativeSlug === 'string' &&
      raw.bundledCreativeSlug.trim()
        ? raw.bundledCreativeSlug.trim()
        : null,
    published: Boolean(raw.published),
    sortOrder:
      typeof raw.sortOrder === 'number' && Number.isFinite(raw.sortOrder)
        ? raw.sortOrder
        : 0,
    photoPreviewDataUrl:
      typeof raw.photoPreviewDataUrl === 'string' &&
      raw.photoPreviewDataUrl.trim()
        ? raw.photoPreviewDataUrl
        : null,
    faithfulPreviewDataUrl:
      typeof raw.faithfulPreviewDataUrl === 'string' &&
      raw.faithfulPreviewDataUrl.trim()
        ? raw.faithfulPreviewDataUrl
        : null,
    creativePreviewDataUrl:
      typeof raw.creativePreviewDataUrl === 'string' &&
      raw.creativePreviewDataUrl.trim()
        ? raw.creativePreviewDataUrl
        : null,
    createdAtMs: Number(raw.createdAtMs ?? 0),
    updatedAtMs: Number(raw.updatedAtMs ?? 0),
    createdByEmail: String(raw.createdByEmail ?? ''),
  };
}

export class FirestoreFreeBookStore implements FreeBookStore {
  private readonly firebaseConfigPath: string;
  private cachedDb: Firestore | null = null;

  constructor(firebaseConfigPath = DEFAULT_FIREBASE_CONFIG_PATH) {
    this.firebaseConfigPath = firebaseConfigPath;
  }

  private getDb(): Firestore {
    if (this.cachedDb) return this.cachedDb;

    let projectId =
      process.env.GOOGLE_CLOUD_PROJECT || process.env.GCLOUD_PROJECT || '';
    let databaseId = '(default)';

    if (fs.existsSync(this.firebaseConfigPath)) {
      const raw = fs.readFileSync(this.firebaseConfigPath, 'utf8');
      const parsed = JSON.parse(raw) as FirebaseAppletConfig;
      if (parsed.projectId) projectId = parsed.projectId;
      if (parsed.firestoreDatabaseId) databaseId = parsed.firestoreDatabaseId;
    }

    const apps = getApps();
    const app: App =
      apps.length > 0
        ? apps[0]
        : initializeApp(projectId ? { projectId } : undefined);

    this.cachedDb =
      databaseId && databaseId !== '(default)'
        ? getFirestore(app, databaseId)
        : getFirestore(app);

    return this.cachedDb;
  }

  async isSeedMarked(): Promise<boolean> {
    const snap = await this.getDb()
      .collection(META_COLLECTION)
      .doc(SEED_META_DOC_ID)
      .get();
    return snap.exists;
  }

  async markSeedDone(seededAtMs: number): Promise<void> {
    await this.getDb()
      .collection(META_COLLECTION)
      .doc(SEED_META_DOC_ID)
      .set({ seededAtMs });
  }

  async listBooks(): Promise<StoredFreeBookRecord[]> {
    const snap = await this.getDb().collection(BOOKS_COLLECTION).get();
    return snap.docs
      .map((doc) => normalizeBookRecord(doc.id, doc.data()))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAtMs - b.createdAtMs);
  }

  async getBook(bookId: string): Promise<StoredFreeBookRecord | null> {
    if (!SAFE_ID_PATTERN.test(bookId)) return null;
    const snap = await this.getDb().collection(BOOKS_COLLECTION).doc(bookId).get();
    if (!snap.exists || !snap.data()) return null;
    return normalizeBookRecord(snap.id, snap.data()!);
  }

  async saveBook(book: StoredFreeBookRecord): Promise<void> {
    if (!SAFE_ID_PATTERN.test(book.id)) {
      throw new Error(`Invalid bookId: ${book.id}`);
    }
    await this.getDb()
      .collection(BOOKS_COLLECTION)
      .doc(book.id)
      .set(stripUndefined(book));
  }

  async deleteBook(bookId: string): Promise<boolean> {
    if (!SAFE_ID_PATTERN.test(bookId)) return false;
    const db = this.getDb();
    const bookRef = db.collection(BOOKS_COLLECTION).doc(bookId);
    const snap = await bookRef.get();
    if (!snap.exists) return false;

    const assetsSnap = await bookRef.collection(PAGE_ASSETS_SUBCOLLECTION).get();
    if (!assetsSnap.empty) {
      const batch = db.batch();
      for (const assetDoc of assetsSnap.docs) {
        batch.delete(assetDoc.ref);
      }
      await batch.commit();
    }

    await bookRef.delete();
    return true;
  }

  async savePageDrawingDataUrl(
    bookId: string,
    pageId: string,
    drawingDataUrl: string,
    updatedAtMs: number
  ): Promise<void> {
    if (!SAFE_ID_PATTERN.test(bookId) || !SAFE_ID_PATTERN.test(pageId)) {
      throw new Error('Invalid bookId or pageId.');
    }
    await this.getDb()
      .collection(BOOKS_COLLECTION)
      .doc(bookId)
      .collection(PAGE_ASSETS_SUBCOLLECTION)
      .doc(pageId)
      .set({ pageId, drawingDataUrl, updatedAtMs });
  }

  async getPageDrawingDataUrl(
    bookId: string,
    pageId: string
  ): Promise<string | null> {
    if (!SAFE_ID_PATTERN.test(bookId) || !SAFE_ID_PATTERN.test(pageId)) {
      return null;
    }
    const snap = await this.getDb()
      .collection(BOOKS_COLLECTION)
      .doc(bookId)
      .collection(PAGE_ASSETS_SUBCOLLECTION)
      .doc(pageId)
      .get();
    if (!snap.exists) return null;
    const val = snap.data()?.drawingDataUrl;
    return typeof val === 'string' && val ? val : null;
  }

  async deletePageDrawing(bookId: string, pageId: string): Promise<void> {
    if (!SAFE_ID_PATTERN.test(bookId) || !SAFE_ID_PATTERN.test(pageId)) {
      return;
    }
    await this.getDb()
      .collection(BOOKS_COLLECTION)
      .doc(bookId)
      .collection(PAGE_ASSETS_SUBCOLLECTION)
      .doc(pageId)
      .delete();
  }

  async isExamplesSeedMarked(): Promise<boolean> {
    const snap = await this.getDb()
      .collection(META_COLLECTION)
      .doc(EXAMPLES_SEED_META_DOC_ID)
      .get();
    return snap.exists;
  }

  async markExamplesSeedDone(seededAtMs: number): Promise<void> {
    await this.getDb()
      .collection(META_COLLECTION)
      .doc(EXAMPLES_SEED_META_DOC_ID)
      .set({ seededAtMs });
  }

  async listLandingExamples(): Promise<StoredLandingExampleRecord[]> {
    const snap = await this.getDb().collection(EXAMPLES_COLLECTION).get();
    return snap.docs
      .map((doc) => normalizeLandingExampleRecord(doc.id, doc.data()))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAtMs - b.createdAtMs);
  }

  async getLandingExample(
    exampleId: string
  ): Promise<StoredLandingExampleRecord | null> {
    if (!SAFE_ID_PATTERN.test(exampleId)) return null;
    const snap = await this.getDb()
      .collection(EXAMPLES_COLLECTION)
      .doc(exampleId)
      .get();
    if (!snap.exists || !snap.data()) return null;
    return normalizeLandingExampleRecord(snap.id, snap.data()!);
  }

  async saveLandingExample(example: StoredLandingExampleRecord): Promise<void> {
    if (!SAFE_ID_PATTERN.test(example.id)) {
      throw new Error(`Invalid exampleId: ${example.id}`);
    }
    await this.getDb()
      .collection(EXAMPLES_COLLECTION)
      .doc(example.id)
      .set(stripUndefined(example));
  }

  async deleteLandingExample(exampleId: string): Promise<boolean> {
    if (!SAFE_ID_PATTERN.test(exampleId)) return false;
    const db = this.getDb();
    const exampleRef = db.collection(EXAMPLES_COLLECTION).doc(exampleId);
    const snap = await exampleRef.get();
    if (!snap.exists) return false;

    const assetsSnap = await exampleRef
      .collection(EXAMPLE_ASSETS_SUBCOLLECTION)
      .get();
    if (!assetsSnap.empty) {
      const batch = db.batch();
      for (const assetDoc of assetsSnap.docs) {
        batch.delete(assetDoc.ref);
      }
      await batch.commit();
    }

    await exampleRef.delete();
    return true;
  }

  async saveLandingExampleAssetDataUrl(
    exampleId: string,
    slot: LandingExampleSlot,
    assetDataUrl: string,
    updatedAtMs: number
  ): Promise<void> {
    if (!SAFE_ID_PATTERN.test(exampleId) || !ALLOWED_EXAMPLE_SLOTS.has(slot)) {
      throw new Error('Invalid exampleId or slot.');
    }
    await this.getDb()
      .collection(EXAMPLES_COLLECTION)
      .doc(exampleId)
      .collection(EXAMPLE_ASSETS_SUBCOLLECTION)
      .doc(slot)
      .set({ slot, assetDataUrl, updatedAtMs });
  }

  async getLandingExampleAssetDataUrl(
    exampleId: string,
    slot: LandingExampleSlot
  ): Promise<string | null> {
    if (!SAFE_ID_PATTERN.test(exampleId) || !ALLOWED_EXAMPLE_SLOTS.has(slot)) {
      return null;
    }
    const snap = await this.getDb()
      .collection(EXAMPLES_COLLECTION)
      .doc(exampleId)
      .collection(EXAMPLE_ASSETS_SUBCOLLECTION)
      .doc(slot)
      .get();
    if (!snap.exists) return null;
    const val = snap.data()?.assetDataUrl;
    return typeof val === 'string' && val ? val : null;
  }

  async deleteLandingExampleAsset(
    exampleId: string,
    slot: LandingExampleSlot
  ): Promise<void> {
    if (!SAFE_ID_PATTERN.test(exampleId) || !ALLOWED_EXAMPLE_SLOTS.has(slot)) {
      return;
    }
    await this.getDb()
      .collection(EXAMPLES_COLLECTION)
      .doc(exampleId)
      .collection(EXAMPLE_ASSETS_SUBCOLLECTION)
      .doc(slot)
      .delete();
  }
}
