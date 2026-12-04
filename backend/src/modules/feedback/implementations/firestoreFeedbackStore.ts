import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getApps, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import {
  isAllowedThemeId,
  isColoringAgeGroup,
  isColoringStyleMode,
  isFeedbackSource,
} from '../../../../../shared/config/index.ts';
import type {
  FeedbackGenerationContext,
  UserFeedbackRecord,
} from '../../../../../shared/types/index.ts';
import type { FeedbackStore } from '../feedback.interface.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_FIREBASE_CONFIG_PATH = path.resolve(
  __dirname,
  '../../../../../firebase-applet-config.json'
);
const COLLECTION_NAME = 'user_feedback';

interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

function normalizeGenerationContext(
  raw: unknown
): FeedbackGenerationContext | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Record<string, unknown>;
  const mode = typeof candidate.mode === 'string' ? candidate.mode : '';
  if (!isColoringStyleMode(mode)) return null;
  if (mode === 'fedele') return { mode: 'fedele' };

  const themeId =
    typeof candidate.themeId === 'string' && isAllowedThemeId(candidate.themeId)
      ? candidate.themeId
      : undefined;
  const ageGroup =
    typeof candidate.ageGroup === 'string' &&
    isColoringAgeGroup(candidate.ageGroup)
      ? candidate.ageGroup
      : undefined;

  return {
    mode: 'creativa',
    ...(themeId ? { themeId } : {}),
    ...(ageGroup ? { ageGroup } : {}),
  };
}

function normalizeRecord(
  id: string,
  raw: FirebaseFirestore.DocumentData
): UserFeedbackRecord {
  const rawSource = typeof raw.source === 'string' ? raw.source : '';
  const source = isFeedbackSource(rawSource) ? rawSource : 'post_generation';
  const rawRating = raw.photoRating;
  const photoRating =
    typeof rawRating === 'number' &&
    Number.isInteger(rawRating) &&
    rawRating >= 1 &&
    rawRating <= 5
      ? rawRating
      : null;

  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : id,
    source,
    photoRating,
    photoComment:
      typeof raw.photoComment === 'string' && raw.photoComment.trim()
        ? raw.photoComment
        : null,
    generalFeedback:
      typeof raw.generalFeedback === 'string' && raw.generalFeedback.trim()
        ? raw.generalFeedback
        : null,
    generationContext: normalizeGenerationContext(raw.generationContext),
    createdAtMs: Math.trunc(Number(raw.createdAtMs ?? 0)),
  };
}

/**
 * Firestore-backed store for strictly anonymous user feedback entries under `user_feedback`.
 */
export class FirestoreFeedbackStore implements FeedbackStore {
  private readonly firebaseConfigPath: string;
  private cachedDb: Firestore | null = null;

  constructor(firebaseConfigPath = DEFAULT_FIREBASE_CONFIG_PATH) {
    this.firebaseConfigPath = firebaseConfigPath;
  }

  private getDb(): Firestore {
    if (this.cachedDb) {
      return this.cachedDb;
    }

    let projectId =
      process.env.GOOGLE_CLOUD_PROJECT || process.env.GCLOUD_PROJECT || '';
    let databaseId = '(default)';

    if (fs.existsSync(this.firebaseConfigPath)) {
      const raw = fs.readFileSync(this.firebaseConfigPath, 'utf8');
      const parsed = JSON.parse(raw) as FirebaseAppletConfig;
      if (parsed.projectId) {
        projectId = parsed.projectId;
      }
      if (parsed.firestoreDatabaseId) {
        databaseId = parsed.firestoreDatabaseId;
      }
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

  async create(record: UserFeedbackRecord): Promise<UserFeedbackRecord> {
    const db = this.getDb();
    await db.collection(COLLECTION_NAME).doc(record.id).set({ ...record });
    return { ...record };
  }

  async listRecent(limit: number): Promise<UserFeedbackRecord[]> {
    const snap = await this.getDb()
      .collection(COLLECTION_NAME)
      .orderBy('createdAtMs', 'desc')
      .limit(limit)
      .get();

    return snap.docs.map((doc) => normalizeRecord(doc.id, doc.data()));
  }

  async delete(id: string): Promise<boolean> {
    const docRef = this.getDb().collection(COLLECTION_NAME).doc(id);
    const snap = await docRef.get();
    if (!snap.exists) {
      return false;
    }
    await docRef.delete();
    return true;
  }
}
