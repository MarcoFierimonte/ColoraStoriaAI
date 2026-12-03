import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getApps, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import {
  DAILY_QUOTA_EXCEEDED_MESSAGE,
  DailyQuotaError,
  type DailyQuotaRecord,
  type DailyQuotaStore,
} from '../dailyQuota.interface.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_FIREBASE_CONFIG_PATH = path.resolve(
  __dirname,
  '../../../../../firebase-applet-config.json'
);
const COLLECTION_NAME = 'daily_generation_quotas';

interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

function normalizeRecord(
  dateKey: string,
  raw: FirebaseFirestore.DocumentData
): DailyQuotaRecord {
  return {
    dateKey: String(raw.dateKey ?? dateKey),
    usedGenerations: Math.max(0, Math.trunc(Number(raw.usedGenerations ?? 0))),
    updatedAtMs: Math.trunc(Number(raw.updatedAtMs ?? 0)),
  };
}

/**
 * Firestore-backed atomic store tracking global daily AI generation counts
 * under `daily_generation_quotas/{YYYY-MM-DD}`.
 */
export class FirestoreDailyQuotaStore implements DailyQuotaStore {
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

  async getByDateKey(dateKey: string): Promise<DailyQuotaRecord | null> {
    const doc = await this.getDb().collection(COLLECTION_NAME).doc(dateKey).get();
    if (!doc.exists) return null;
    const data = doc.data();
    return data ? normalizeRecord(dateKey, data) : null;
  }

  async consumeGeneration(
    dateKey: string,
    maxGenerations: number,
    nowMs: number
  ): Promise<DailyQuotaRecord> {
    const db = this.getDb();
    const docRef = db.collection(COLLECTION_NAME).doc(dateKey);

    return db.runTransaction(async (tx) => {
      const snap = await tx.get(docRef);
      const currentUsed = snap.exists
        ? Math.max(0, Math.trunc(Number(snap.data()?.usedGenerations ?? 0)))
        : 0;

      if (currentUsed >= maxGenerations) {
        throw new DailyQuotaError(
          DAILY_QUOTA_EXCEEDED_MESSAGE,
          429,
          dateKey,
          maxGenerations,
          currentUsed
        );
      }

      const updated: DailyQuotaRecord = {
        dateKey,
        usedGenerations: currentUsed + 1,
        updatedAtMs: nowMs,
      };
      tx.set(docRef, updated, { merge: true });
      return updated;
    });
  }

  async refundGeneration(dateKey: string, nowMs: number): Promise<void> {
    const db = this.getDb();
    const docRef = db.collection(COLLECTION_NAME).doc(dateKey);

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(docRef);
      if (!snap.exists) return;
      const currentUsed = Math.max(
        0,
        Math.trunc(Number(snap.data()?.usedGenerations ?? 0))
      );
      if (currentUsed <= 0) return;

      tx.set(
        docRef,
        {
          dateKey,
          usedGenerations: Math.max(0, currentUsed - 1),
          updatedAtMs: nowMs,
        },
        { merge: true }
      );
    });
  }
}
