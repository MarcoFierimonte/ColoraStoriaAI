import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getApps, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import {
  FAKE_DOOR_CONSENT_VERSION,
  FAKE_DOOR_TRIAL_MAX_GENERATIONS,
  isAllowedThemeId,
  isColoringAgeGroup,
  isColoringStyleMode,
  isFakeDoorPackageId,
  isFakeDoorWaitlistSource,
} from '../../../../../shared/config/index.ts';
import {
  FakeDoorError,
  type FakeDoorIntentRecord,
  type FakeDoorStore,
  type FakeDoorTrialRecord,
  type WaitlistEmailRecord,
} from '../fakeDoor.interface.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_FIREBASE_CONFIG_PATH = path.resolve(
  __dirname,
  '../../../../../firebase-applet-config.json'
);

const TRIALS_COLLECTION = 'fake_door_trials';
const INTENTS_COLLECTION = 'fake_door_intents';
const WAITLIST_COLLECTION = 'waitlist_emails';

interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

function normalizeTrialRecord(
  id: string,
  raw: FirebaseFirestore.DocumentData
): FakeDoorTrialRecord {
  const pkg =
    typeof raw.selectedPackageId === 'string' &&
    isFakeDoorPackageId(raw.selectedPackageId)
      ? raw.selectedPackageId
      : null;

  return {
    trialId: typeof raw.trialId === 'string' && raw.trialId ? raw.trialId : id,
    ipHash: String(raw.ipHash ?? ''),
    selectedPackageId: pkg,
    maxGenerations: Math.max(
      1,
      Math.trunc(Number(raw.maxGenerations ?? FAKE_DOOR_TRIAL_MAX_GENERATIONS))
    ),
    usedGenerations: Math.max(0, Math.trunc(Number(raw.usedGenerations ?? 0))),
    createdAtMs: Math.trunc(Number(raw.createdAtMs ?? 0)),
    lastUsedAtMs:
      typeof raw.lastUsedAtMs === 'number' && Number.isFinite(raw.lastUsedAtMs)
        ? Math.trunc(raw.lastUsedAtMs)
        : null,
    expiresAtMs: Math.trunc(Number(raw.expiresAtMs ?? 0)),
  };
}

function normalizeIntentRecord(
  id: string,
  raw: FirebaseFirestore.DocumentData
): FakeDoorIntentRecord {
  const rawPkg = typeof raw.packageId === 'string' ? raw.packageId : '';
  const packageId = isFakeDoorPackageId(rawPkg) ? rawPkg : 'standard_6';
  const rawMode = typeof raw.mode === 'string' ? raw.mode : '';
  const mode = isColoringStyleMode(rawMode) ? rawMode : null;
  const rawTheme = typeof raw.themeId === 'string' ? raw.themeId : '';
  const themeId =
    mode === 'creativa' && isAllowedThemeId(rawTheme) ? rawTheme : null;
  const rawAge = typeof raw.ageGroup === 'string' ? raw.ageGroup : '';
  const ageGroup =
    mode === 'creativa' && isColoringAgeGroup(rawAge) ? rawAge : null;

  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : id,
    trialId: String(raw.trialId ?? ''),
    packageId,
    mode,
    themeId,
    ageGroup,
    utmSource: typeof raw.utmSource === 'string' ? raw.utmSource : null,
    utmMedium: typeof raw.utmMedium === 'string' ? raw.utmMedium : null,
    utmCampaign: typeof raw.utmCampaign === 'string' ? raw.utmCampaign : null,
    referrerHost:
      typeof raw.referrerHost === 'string' ? raw.referrerHost : null,
    trialGranted: Boolean(raw.trialGranted),
    createdAtMs: Math.trunc(Number(raw.createdAtMs ?? 0)),
  };
}

function normalizeWaitlistRecord(
  id: string,
  raw: FirebaseFirestore.DocumentData
): WaitlistEmailRecord {
  const rawPkg =
    typeof raw.selectedPackageId === 'string' ? raw.selectedPackageId : '';
  const rawSource = typeof raw.source === 'string' ? raw.source : '';
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : id,
    email: String(raw.email ?? ''),
    emailHash: String(raw.emailHash ?? ''),
    selectedPackageId: isFakeDoorPackageId(rawPkg) ? rawPkg : null,
    source: isFakeDoorWaitlistSource(rawSource) ? rawSource : 'modal',
    utmSource: typeof raw.utmSource === 'string' ? raw.utmSource : null,
    consentAccepted: true,
    consentVersion:
      typeof raw.consentVersion === 'string' && raw.consentVersion
        ? raw.consentVersion
        : FAKE_DOOR_CONSENT_VERSION,
    createdAtMs: Math.trunc(Number(raw.createdAtMs ?? 0)),
  };
}

/**
 * Firestore-backed store for server-only Fake Door trials, purchase intents,
 * and GDPR-consented waitlist emails.
 */
export class FirestoreFakeDoorStore implements FakeDoorStore {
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

  async getTrialById(trialId: string): Promise<FakeDoorTrialRecord | null> {
    const snap = await this.getDb()
      .collection(TRIALS_COLLECTION)
      .doc(trialId)
      .get();
    if (!snap.exists) return null;
    const data = snap.data();
    return data ? normalizeTrialRecord(snap.id, data) : null;
  }

  async countRecentTrialsByIpHash(
    ipHash: string,
    sinceMs: number
  ): Promise<number> {
    // Single-field equality query avoids needing a composite Firestore index.
    const snap = await this.getDb()
      .collection(TRIALS_COLLECTION)
      .where('ipHash', '==', ipHash)
      .get();

    let count = 0;
    for (const doc of snap.docs) {
      const record = normalizeTrialRecord(doc.id, doc.data());
      if (record.createdAtMs >= sinceMs) {
        count += 1;
      }
    }
    return count;
  }

  async createTrial(record: FakeDoorTrialRecord): Promise<FakeDoorTrialRecord> {
    await this.getDb()
      .collection(TRIALS_COLLECTION)
      .doc(record.trialId)
      .set({ ...record });
    return { ...record };
  }

  async consumeTrialGeneration(
    trialId: string,
    nowMs: number
  ): Promise<FakeDoorTrialRecord> {
    const db = this.getDb();
    const docRef = db.collection(TRIALS_COLLECTION).doc(trialId);

    return db.runTransaction(async (tx) => {
      const snap = await tx.get(docRef);
      if (!snap.exists) {
        throw new FakeDoorError(
          'Sessione prova gratuita non trovata.',
          403,
          'trial_invalid'
        );
      }

      const record = normalizeTrialRecord(snap.id, snap.data() ?? {});
      if (record.expiresAtMs <= nowMs) {
        throw new FakeDoorError(
          'Questa prova gratuita è scaduta.',
          403,
          'trial_expired'
        );
      }
      if (record.usedGenerations >= record.maxGenerations) {
        throw new FakeDoorError(
          'Hai già utilizzato la tua pagina gratuita della beta.',
          403,
          'trial_exhausted'
        );
      }

      const updated: FakeDoorTrialRecord = {
        ...record,
        usedGenerations: record.usedGenerations + 1,
        lastUsedAtMs: nowMs,
      };
      tx.update(docRef, {
        usedGenerations: updated.usedGenerations,
        lastUsedAtMs: updated.lastUsedAtMs,
      });
      return updated;
    });
  }

  async refundTrialGeneration(trialId: string): Promise<void> {
    const db = this.getDb();
    const docRef = db.collection(TRIALS_COLLECTION).doc(trialId);

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(docRef);
      if (!snap.exists) return;
      const current = normalizeTrialRecord(snap.id, snap.data() ?? {});
      if (current.usedGenerations <= 0) return;
      tx.update(docRef, {
        usedGenerations: Math.max(0, current.usedGenerations - 1),
      });
    });
  }

  async listTrials(limit: number): Promise<FakeDoorTrialRecord[]> {
    const snap = await this.getDb()
      .collection(TRIALS_COLLECTION)
      .orderBy('createdAtMs', 'desc')
      .limit(limit)
      .get();
    return snap.docs.map((doc) => normalizeTrialRecord(doc.id, doc.data()));
  }

  async createIntent(
    record: FakeDoorIntentRecord
  ): Promise<FakeDoorIntentRecord> {
    await this.getDb()
      .collection(INTENTS_COLLECTION)
      .doc(record.id)
      .set({ ...record });
    return { ...record };
  }

  async listIntents(limit: number): Promise<FakeDoorIntentRecord[]> {
    const snap = await this.getDb()
      .collection(INTENTS_COLLECTION)
      .orderBy('createdAtMs', 'desc')
      .limit(limit)
      .get();
    return snap.docs.map((doc) => normalizeIntentRecord(doc.id, doc.data()));
  }

  async deleteIntent(intentId: string): Promise<boolean> {
    const docRef = this.getDb().collection(INTENTS_COLLECTION).doc(intentId);
    const snap = await docRef.get();
    if (!snap.exists) return false;
    await docRef.delete();
    return true;
  }

  async upsertWaitlist(
    record: WaitlistEmailRecord
  ): Promise<{ record: WaitlistEmailRecord; alreadySubscribed: boolean }> {
    const db = this.getDb();
    const docRef = db.collection(WAITLIST_COLLECTION).doc(record.id);

    return db.runTransaction(async (tx) => {
      const snap = await tx.get(docRef);
      if (snap.exists) {
        const existing = normalizeWaitlistRecord(snap.id, snap.data() ?? {});
        return { record: existing, alreadySubscribed: true };
      }
      tx.set(docRef, { ...record });
      return { record: { ...record }, alreadySubscribed: false };
    });
  }

  async listWaitlist(limit: number): Promise<WaitlistEmailRecord[]> {
    const snap = await this.getDb()
      .collection(WAITLIST_COLLECTION)
      .orderBy('createdAtMs', 'desc')
      .limit(limit)
      .get();
    return snap.docs.map((doc) => normalizeWaitlistRecord(doc.id, doc.data()));
  }

  async deleteWaitlist(entryId: string): Promise<boolean> {
    const docRef = this.getDb().collection(WAITLIST_COLLECTION).doc(entryId);
    const snap = await docRef.get();
    if (!snap.exists) return false;
    await docRef.delete();
    return true;
  }
}
