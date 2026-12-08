import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getApps, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import {
  PINTEREST_PIN_HEIGHT,
  PINTEREST_PIN_WIDTH,
  isAllowedThemeId,
  isColoringStyleMode,
  isLandingExampleCategory,
  isSocialPostChannel,
  isSocialPostKind,
  isSocialPostSourceKind,
  isSocialPostStatus,
} from '../../../../../shared/config/index.ts';
import type { SocialPostStatus } from '../../../../../shared/types/index.ts';
import type {
  SocialPostAssetId,
  SocialPostStore,
  StoredSocialPostAsset,
  StoredSocialPostRecord,
} from '../socialPosts.interface.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_FIREBASE_CONFIG_PATH = path.resolve(
  __dirname,
  '../../../../../firebase-applet-config.json'
);

const COLLECTION_NAME = 'social_posts';
const ASSETS_SUBCOLLECTION = 'assets';
const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const ALLOWED_ASSET_IDS = new Set<SocialPostAssetId>([
  'pin',
  'preview',
  'source_photo',
  'source_drawing',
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

function normalizePostRecord(
  docId: string,
  raw: FirebaseFirestore.DocumentData
): StoredSocialPostRecord {
  const rawChannel = String(raw.channel ?? 'pinterest');
  const rawKind = String(raw.kind ?? 'before_after');
  const rawStatus = String(raw.status ?? 'ready');
  const rawSourceKind = String(raw.sourceKind ?? 'landing_example');
  const rawCategory =
    typeof raw.categoryLabel === 'string' ? raw.categoryLabel : '';
  const rawTheme = typeof raw.themeId === 'string' ? raw.themeId : '';
  const rawMode = typeof raw.mode === 'string' ? raw.mode : '';

  const keywords = Array.isArray(raw.keywords)
    ? raw.keywords
        .map((entry) => String(entry ?? '').trim())
        .filter(Boolean)
        .slice(0, 10)
    : [];

  return {
    id: String(raw.id ?? docId),
    channel: isSocialPostChannel(rawChannel) ? rawChannel : 'pinterest',
    kind: isSocialPostKind(rawKind) ? rawKind : 'before_after',
    status: isSocialPostStatus(rawStatus) ? rawStatus : 'ready',
    sourceKind: isSocialPostSourceKind(rawSourceKind)
      ? rawSourceKind
      : 'landing_example',
    sourceId:
      typeof raw.sourceId === 'string' && raw.sourceId.trim()
        ? raw.sourceId.trim()
        : null,
    sourceLabel: String(raw.sourceLabel ?? ''),
    subjectTitle: String(raw.subjectTitle ?? raw.sourceLabel ?? 'Disegno'),
    ...(isLandingExampleCategory(rawCategory)
      ? { categoryLabel: rawCategory }
      : {}),
    ...(isAllowedThemeId(rawTheme) ? { themeId: rawTheme } : {}),
    ...(isColoringStyleMode(rawMode) ? { mode: rawMode } : {}),
    ...(typeof raw.bookTitle === 'string' && raw.bookTitle.trim()
      ? { bookTitle: raw.bookTitle.trim() }
      : {}),
    overlayHeadline: String(raw.overlayHeadline ?? ''),
    seoTitle: String(raw.seoTitle ?? ''),
    seoDescription: String(raw.seoDescription ?? ''),
    suggestedBoard: String(raw.suggestedBoard ?? ''),
    keywords,
    destinationUrl: String(raw.destinationUrl ?? ''),
    brandDomain: String(raw.brandDomain ?? 'coloraricordi.it'),
    privacyConfirmed: Boolean(raw.privacyConfirmed),
    copySource: raw.copySource === 'gemini' ? 'gemini' : 'fallback',
    copyModel:
      typeof raw.copyModel === 'string' && raw.copyModel.trim()
        ? raw.copyModel.trim()
        : null,
    pinWidth:
      typeof raw.pinWidth === 'number' && raw.pinWidth > 0
        ? Math.trunc(raw.pinWidth)
        : PINTEREST_PIN_WIDTH,
    pinHeight:
      typeof raw.pinHeight === 'number' && raw.pinHeight > 0
        ? Math.trunc(raw.pinHeight)
        : PINTEREST_PIN_HEIGHT,
    pinMimeType: String(raw.pinMimeType ?? 'image/jpeg'),
    thumbnailDataUrl:
      typeof raw.thumbnailDataUrl === 'string' && raw.thumbnailDataUrl.trim()
        ? raw.thumbnailDataUrl
        : null,
    publishedUrl:
      typeof raw.publishedUrl === 'string' && raw.publishedUrl.trim()
        ? raw.publishedUrl.trim()
        : null,
    publishedAtMs:
      typeof raw.publishedAtMs === 'number' && Number.isFinite(raw.publishedAtMs)
        ? Math.trunc(raw.publishedAtMs)
        : null,
    createdAtMs: Math.trunc(Number(raw.createdAtMs ?? 0)),
    updatedAtMs: Math.trunc(Number(raw.updatedAtMs ?? 0)),
    createdByEmail: String(raw.createdByEmail ?? ''),
  };
}

export class FirestoreSocialPostStore implements SocialPostStore {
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

  async listPosts(status?: SocialPostStatus): Promise<StoredSocialPostRecord[]> {
    const snap = await this.getDb().collection(COLLECTION_NAME).get();
    return snap.docs
      .map((doc) => normalizePostRecord(doc.id, doc.data()))
      .filter((post) => (status ? post.status === status : true))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  }

  async getPost(postId: string): Promise<StoredSocialPostRecord | null> {
    if (!SAFE_ID_PATTERN.test(postId)) return null;
    const snap = await this.getDb().collection(COLLECTION_NAME).doc(postId).get();
    if (!snap.exists || !snap.data()) return null;
    return normalizePostRecord(snap.id, snap.data()!);
  }

  async savePost(post: StoredSocialPostRecord): Promise<void> {
    if (!SAFE_ID_PATTERN.test(post.id)) {
      throw new Error(`Invalid social post ID: ${post.id}`);
    }
    await this.getDb()
      .collection(COLLECTION_NAME)
      .doc(post.id)
      .set(stripUndefined(post));
  }

  async deletePost(postId: string): Promise<boolean> {
    if (!SAFE_ID_PATTERN.test(postId)) return false;
    const db = this.getDb();
    const postRef = db.collection(COLLECTION_NAME).doc(postId);
    const snap = await postRef.get();
    if (!snap.exists) return false;

    const assetsSnap = await postRef.collection(ASSETS_SUBCOLLECTION).get();
    if (!assetsSnap.empty) {
      const batch = db.batch();
      for (const assetDoc of assetsSnap.docs) {
        batch.delete(assetDoc.ref);
      }
      await batch.commit();
    }

    await postRef.delete();
    return true;
  }

  async saveAsset(postId: string, asset: StoredSocialPostAsset): Promise<void> {
    if (!SAFE_ID_PATTERN.test(postId) || !ALLOWED_ASSET_IDS.has(asset.assetId)) {
      throw new Error('Invalid postId or assetId.');
    }
    await this.getDb()
      .collection(COLLECTION_NAME)
      .doc(postId)
      .collection(ASSETS_SUBCOLLECTION)
      .doc(asset.assetId)
      .set(stripUndefined(asset));
  }

  async getAsset(
    postId: string,
    assetId: SocialPostAssetId
  ): Promise<StoredSocialPostAsset | null> {
    if (!SAFE_ID_PATTERN.test(postId) || !ALLOWED_ASSET_IDS.has(assetId)) {
      return null;
    }
    const snap = await this.getDb()
      .collection(COLLECTION_NAME)
      .doc(postId)
      .collection(ASSETS_SUBCOLLECTION)
      .doc(assetId)
      .get();
    if (!snap.exists || !snap.data()) return null;
    const data = snap.data()!;
    const dataUrl = typeof data.dataUrl === 'string' ? data.dataUrl : '';
    if (!dataUrl) return null;
    return {
      assetId,
      mimeType: String(data.mimeType ?? 'image/jpeg'),
      dataUrl,
      ...(typeof data.width === 'number' ? { width: data.width } : {}),
      ...(typeof data.height === 'number' ? { height: data.height } : {}),
      updatedAtMs: Math.trunc(Number(data.updatedAtMs ?? 0)),
    };
  }
}
