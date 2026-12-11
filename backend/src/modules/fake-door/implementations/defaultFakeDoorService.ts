import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import {
  FAKE_DOOR_ADMIN_DEFAULT_LIMIT,
  FAKE_DOOR_ADMIN_MAX_LIMIT,
  FAKE_DOOR_CONSENT_VERSION,
  FAKE_DOOR_PACKAGE_IDS,
  FAKE_DOOR_TRIAL_MAX_GENERATIONS,
  isAllowedThemeId,
  isColoringAgeGroup,
  isColoringStyleMode,
  isFakeDoorPackageId,
  isFakeDoorWaitlistSource,
} from '../../../../../shared/config/index.ts';
import type {
  AccessSessionResponse,
  AdminFakeDoorIntentItem,
  AdminFakeDoorSummaryResponse,
  AdminWaitlistEntry,
  ColoringAgeGroup,
  ColoringStyleMode,
  FakeDoorPackageId,
  FakeDoorTrialQuota,
  RecordFakeDoorIntentRequest,
  RecordFakeDoorIntentResponse,
  SubscribeWaitlistRequest,
  SubscribeWaitlistResponse,
  ThemeId,
} from '../../../../../shared/types/index.ts';
import { getServerConfig, type ServerConfig } from '../../config/index.ts';
import {
  FakeDoorError,
  type FakeDoorHttpRequest,
  type FakeDoorIntentRecord,
  type FakeDoorService,
  type FakeDoorStore,
  type FakeDoorTrialRecord,
  type FakeDoorTrialReservation,
  type WaitlistEmailRecord,
} from '../fakeDoor.interface.ts';

const TRIAL_COOKIE_NAME = 'cs_trial';
const DAY_MS = 24 * 60 * 60 * 1000;
const VALID_DOC_ID = /^[a-zA-Z0-9_-]{1,128}$/;
const STRICT_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const emailSchema = z.string().email().max(254);

interface SignedTrialCookiePayload {
  t: string;
  exp: number;
}

function parseCookies(
  headerValue: string | string[] | undefined
): Map<string, string> {
  const result = new Map<string, string>();
  const raw = Array.isArray(headerValue) ? headerValue.join('; ') : headerValue;
  if (!raw) return result;

  for (const part of raw.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const val = part.slice(eqIndex + 1).trim();
    if (key) {
      result.set(key, val);
    }
  }
  return result;
}

function sanitizeOptionalTag(raw: unknown, maxLen = 80): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
  return cleaned || null;
}

function sanitizeReferrerHost(raw: unknown): string | null {
  const cleaned = sanitizeOptionalTag(raw, 120);
  if (!cleaned) return null;
  if (cleaned.includes('://')) {
    try {
      return new URL(cleaned).hostname.toLowerCase().slice(0, 80) || null;
    } catch {
      return null;
    }
  }
  return cleaned.toLowerCase().replace(/[^a-z0-9.-]/g, '').slice(0, 80) || null;
}

function normalizeClientIp(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase().replace(/^::ffff:/, '');
  return cleaned || null;
}

function toTrialQuota(
  record: FakeDoorTrialRecord,
  nowMs: number
): FakeDoorTrialQuota {
  const remaining = Math.max(0, record.maxGenerations - record.usedGenerations);
  const expired = record.expiresAtMs <= nowMs;
  return {
    trialId: record.trialId,
    status: !expired && remaining > 0 ? 'granted' : 'exhausted',
    maxGenerations: record.maxGenerations,
    usedGenerations: record.usedGenerations,
    remainingGenerations: expired ? 0 : remaining,
    selectedPackageId: record.selectedPackageId,
    expiresAtMs: record.expiresAtMs,
  };
}

function toAdminIntentItem(
  record: FakeDoorIntentRecord
): AdminFakeDoorIntentItem {
  return {
    id: record.id,
    packageId: record.packageId,
    mode: record.mode,
    themeId: record.themeId,
    ageGroup: record.ageGroup,
    utmSource: record.utmSource,
    utmMedium: record.utmMedium,
    utmCampaign: record.utmCampaign,
    referrerHost: record.referrerHost,
    trialGranted: record.trialGranted,
    createdAtMs: record.createdAtMs,
  };
}

function toAdminWaitlistEntry(record: WaitlistEmailRecord): AdminWaitlistEntry {
  return {
    id: record.id,
    email: record.email,
    selectedPackageId: record.selectedPackageId,
    source: record.source,
    utmSource: record.utmSource,
    consentAccepted: record.consentAccepted,
    consentVersion: record.consentVersion,
    createdAtMs: record.createdAtMs,
  };
}

/**
 * Default Fake Door beta validation & GDPR waitlist service with signed `cs_trial`
 * cookies, HMAC-anonymized IP caps, intent deduplication, and atomic 1-page gift quota.
 */
export class DefaultFakeDoorService implements FakeDoorService {
  private readonly store: FakeDoorStore;
  private readonly config: ServerConfig;
  private readonly now: () => number;
  private readonly idGenerator: () => string;

  constructor(
    store: FakeDoorStore,
    config: ServerConfig = getServerConfig(),
    now: () => number = () => Date.now(),
    idGenerator: () => string = () => randomUUID()
  ) {
    this.store = store;
    this.config = config;
    this.now = now;
    this.idGenerator = idGenerator;
  }

  isEnabled(): boolean {
    return this.config.fakeDoorEnabled;
  }

  private getSigningSecret(): string {
    return (
      this.config.betaSessionSecret || 'dev-only-fake-door-fallback-secret'
    );
  }

  private computeHmacHash(purpose: string, value: string): string {
    return createHmac('sha256', this.getSigningSecret())
      .update(`${purpose}:${value}`)
      .digest('hex');
  }

  private signTrialToken(payload: SignedTrialCookiePayload): string {
    const body = Buffer.from(JSON.stringify(payload), 'utf8').toString(
      'base64url'
    );
    const sig = createHmac('sha256', this.getSigningSecret())
      .update(body)
      .digest('base64url');
    return `${body}.${sig}`;
  }

  private verifyTrialCookie(req: FakeDoorHttpRequest): string | null {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies.get(TRIAL_COOKIE_NAME);
    if (!token) return null;

    const dotIdx = token.indexOf('.');
    if (dotIdx <= 0) return null;

    const body = token.slice(0, dotIdx);
    const sig = token.slice(dotIdx + 1);
    const expectedSig = createHmac('sha256', this.getSigningSecret())
      .update(body)
      .digest('base64url');

    const sigBuf = Buffer.from(sig, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (
      sigBuf.length !== expectedBuf.length ||
      !timingSafeEqual(sigBuf, expectedBuf)
    ) {
      return null;
    }

    try {
      const parsed = JSON.parse(
        Buffer.from(body, 'base64url').toString('utf8')
      ) as Partial<SignedTrialCookiePayload>;
      if (
        typeof parsed.t !== 'string' ||
        !VALID_DOC_ID.test(parsed.t) ||
        typeof parsed.exp !== 'number' ||
        parsed.exp <= this.now()
      ) {
        return null;
      }
      return parsed.t;
    } catch {
      return null;
    }
  }

  private buildSetCookieHeader(trial: FakeDoorTrialRecord): string {
    const nowMs = this.now();
    const maxAgeSec = Math.max(1, Math.floor((trial.expiresAtMs - nowMs) / 1000));
    const token = this.signTrialToken({
      t: trial.trialId,
      exp: trial.expiresAtMs,
    });
    const parts = [
      `${TRIAL_COOKIE_NAME}=${token}`,
      'Path=/',
      `Max-Age=${maxAgeSec}`,
      'HttpOnly',
      'SameSite=Lax',
    ];
    if (!this.config.isDevelopment) {
      parts.push('Secure');
    }
    return parts.join('; ');
  }

  private buildSessionPayload(trial: FakeDoorTrialQuota | null): AccessSessionResponse {
    const hasGift = Boolean(trial && trial.remainingGenerations > 0);
    return {
      inviteRequired: this.config.betaInviteRequired || this.isEnabled(),
      hasAccess: hasGift,
      accessSource: hasGift ? 'fake_door_gift' : 'none',
      invite: null,
      fakeDoorEnabled: this.isEnabled(),
      fakeDoorTrial: trial,
    };
  }

  private assertEnabled(): void {
    if (!this.isEnabled()) {
      throw new FakeDoorError(
        'La modalità di test pubblico non è attiva in questo momento.',
        403,
        'disabled'
      );
    }
  }

  async getTrialSession(
    req: FakeDoorHttpRequest
  ): Promise<FakeDoorTrialQuota | null> {
    if (!this.isEnabled()) return null;
    const trialId = this.verifyTrialCookie(req);
    if (!trialId) return null;

    const record = await this.store.getTrialById(trialId);
    const nowMs = this.now();
    if (!record || record.expiresAtMs <= nowMs) {
      return null;
    }
    return toTrialQuota(record, nowMs);
  }

  async recordIntentAndGrantTrial(
    req: FakeDoorHttpRequest,
    input: RecordFakeDoorIntentRequest
  ): Promise<{
    response: RecordFakeDoorIntentResponse;
    setCookieHeader: string;
  }> {
    this.assertEnabled();

    const rawPackageId =
      typeof input?.packageId === 'string' ? input.packageId.trim() : '';
    if (!isFakeDoorPackageId(rawPackageId)) {
      throw new FakeDoorError(
        'Seleziona uno dei pacchetti disponibili per continuare.',
        400,
        'validation'
      );
    }
    const packageId: FakeDoorPackageId = rawPackageId;

    const rawMode = typeof input?.mode === 'string' ? input.mode.trim() : '';
    const mode: ColoringStyleMode | null = isColoringStyleMode(rawMode)
      ? rawMode
      : null;

    let themeId: ThemeId | null = null;
    let ageGroup: ColoringAgeGroup | null = null;
    if (mode === 'creativa') {
      const rawTheme =
        typeof input?.themeId === 'string' ? input.themeId.trim() : '';
      const rawAge =
        typeof input?.ageGroup === 'string' ? input.ageGroup.trim() : '';
      themeId = isAllowedThemeId(rawTheme) ? rawTheme : null;
      ageGroup = isColoringAgeGroup(rawAge) ? rawAge : null;
    }

    const nowMs = this.now();
    const existingTrialId = this.verifyTrialCookie(req);
    if (existingTrialId) {
      const existing = await this.store.getTrialById(existingTrialId);
      if (existing && existing.expiresAtMs > nowMs) {
        const quota = toTrialQuota(existing, nowMs);
        const hasGift = quota.remainingGenerations > 0;
        return {
          response: {
            ok: true,
            trialGranted: hasGift,
            alreadyClaimed: true,
            status: hasGift ? 'granted' : 'exhausted',
            trial: quota,
            session: this.buildSessionPayload(quota),
            message: hasGift
              ? 'Hai già una pagina gratuita pronta da creare su questo dispositivo!'
              : 'Hai già utilizzato la tua pagina omaggio in questa beta.',
          },
          setCookieHeader: '',
        };
      }
    }

    const cooldownMs = this.config.fakeDoorTrialCooldownDays * DAY_MS;
    const normalizedIp = normalizeClientIp(req.ip);
    const trialId = this.idGenerator();
    const ipHash = this.computeHmacHash(
      'ip',
      normalizedIp ?? `anon-${trialId}`
    );

    if (normalizedIp) {
      const recentCount = await this.store.countRecentTrialsByIpHash(
        ipHash,
        nowMs - cooldownMs
      );
      if (recentCount >= this.config.fakeDoorMaxTrialsPerIp) {
        return {
          response: {
            ok: true,
            trialGranted: false,
            alreadyClaimed: true,
            status: 'exhausted',
            trial: null,
            session: this.buildSessionPayload(null),
            message:
              'La prova gratuita della beta è già stata utilizzata da questa connessione negli ultimi giorni.',
          },
          setCookieHeader: '',
        };
      }
    }

    const trialRecord: FakeDoorTrialRecord = {
      trialId,
      ipHash,
      selectedPackageId: packageId,
      maxGenerations: FAKE_DOOR_TRIAL_MAX_GENERATIONS,
      usedGenerations: 0,
      createdAtMs: nowMs,
      lastUsedAtMs: null,
      expiresAtMs: nowMs + cooldownMs,
    };

    await this.store.createTrial(trialRecord);

    const intentRecord: FakeDoorIntentRecord = {
      id: this.idGenerator(),
      trialId,
      packageId,
      mode,
      themeId,
      ageGroup,
      utmSource: sanitizeOptionalTag(input?.utmSource),
      utmMedium: sanitizeOptionalTag(input?.utmMedium),
      utmCampaign: sanitizeOptionalTag(input?.utmCampaign),
      referrerHost: sanitizeReferrerHost(input?.referrerHost),
      trialGranted: true,
      createdAtMs: nowMs,
    };
    await this.store.createIntent(intentRecord);

    const quota = toTrialQuota(trialRecord, nowMs);
    return {
      response: {
        ok: true,
        trialGranted: true,
        alreadyClaimed: false,
        status: 'granted',
        trial: quota,
        session: this.buildSessionPayload(quota),
        message:
          'ColoraRicordi è ancora in beta: ti regaliamo subito 1 pagina gratis senza email né registrazione!',
      },
      setCookieHeader: this.buildSetCookieHeader(trialRecord),
    };
  }

  async assertCanGenerate(req: FakeDoorHttpRequest): Promise<void> {
    this.assertEnabled();

    const trialId = this.verifyTrialCookie(req);
    if (!trialId) {
      throw new FakeDoorError(
        'Seleziona prima un pacchetto per sbloccare la tua prova gratuita.',
        403,
        'trial_missing'
      );
    }

    const record = await this.store.getTrialById(trialId);
    if (!record) {
      throw new FakeDoorError(
        'Sessione prova gratuita non trovata. Riprova dalla sezione crea.',
        403,
        'trial_invalid'
      );
    }
    if (record.expiresAtMs <= this.now()) {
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
  }

  async assertCanExportPdf(req: FakeDoorHttpRequest): Promise<void> {
    this.assertEnabled();

    const trialId = this.verifyTrialCookie(req);
    if (!trialId) {
      throw new FakeDoorError(
        'Sessione non valida per scaricare il PDF.',
        403,
        'trial_missing'
      );
    }

    const record = await this.store.getTrialById(trialId);
    if (!record) {
      throw new FakeDoorError(
        'Sessione prova non trovata per esportare il PDF.',
        403,
        'trial_invalid'
      );
    }
    if (record.expiresAtMs <= this.now()) {
      throw new FakeDoorError(
        'La sessione di prova è scaduta.',
        403,
        'trial_expired'
      );
    }
  }

  async reserveGeneration(
    req: FakeDoorHttpRequest
  ): Promise<FakeDoorTrialReservation> {
    this.assertEnabled();

    const trialId = this.verifyTrialCookie(req);
    if (!trialId) {
      throw new FakeDoorError(
        'Seleziona prima un pacchetto per sbloccare la tua prova gratuita.',
        403,
        'trial_missing'
      );
    }

    const nowMs = this.now();
    const updated = await this.store.consumeTrialGeneration(trialId, nowMs);
    return {
      trialId: updated.trialId,
      trialQuota: toTrialQuota(updated, nowMs),
    };
  }

  async refundGeneration(
    reservation: FakeDoorTrialReservation | null
  ): Promise<void> {
    if (!reservation) return;
    await this.store.refundTrialGeneration(reservation.trialId);
  }

  async subscribeWaitlist(
    input: SubscribeWaitlistRequest
  ): Promise<SubscribeWaitlistResponse> {
    this.assertEnabled();

    if (input?.consentAccepted !== true) {
      throw new FakeDoorError(
        'Conferma il consenso per ricevere l’email quando apriremo i pagamenti.',
        400,
        'consent_required'
      );
    }

    const rawEmail =
      typeof input?.email === 'string' ? input.email.trim().toLowerCase() : '';
    if (
      !rawEmail ||
      !emailSchema.safeParse(rawEmail).success ||
      !STRICT_EMAIL_REGEX.test(rawEmail)
    ) {
      throw new FakeDoorError(
        'Inserisci un indirizzo email valido (es. nome@esempio.it).',
        400,
        'validation'
      );
    }

    const rawSource =
      typeof input?.source === 'string' ? input.source.trim() : '';
    if (!isFakeDoorWaitlistSource(rawSource)) {
      throw new FakeDoorError('Origine iscrizione non valida.', 400, 'validation');
    }

    const rawPkg =
      typeof input?.selectedPackageId === 'string'
        ? input.selectedPackageId.trim()
        : '';
    const selectedPackageId = isFakeDoorPackageId(rawPkg) ? rawPkg : null;

    const emailHash = this.computeHmacHash('email', rawEmail);
    const id = emailHash.slice(0, 32);

    const record: WaitlistEmailRecord = {
      id,
      email: rawEmail,
      emailHash,
      selectedPackageId,
      source: rawSource,
      utmSource: sanitizeOptionalTag(input?.utmSource),
      consentAccepted: true,
      consentVersion: FAKE_DOOR_CONSENT_VERSION,
      createdAtMs: this.now(),
    };

    const result = await this.store.upsertWaitlist(record);
    return {
      ok: true,
      id: result.record.id,
      alreadySubscribed: result.alreadySubscribed,
      createdAtMs: result.record.createdAtMs,
    };
  }

  async getAdminSummary(
    limit = FAKE_DOOR_ADMIN_DEFAULT_LIMIT
  ): Promise<AdminFakeDoorSummaryResponse> {
    const safeLimit = Number.isFinite(limit)
      ? Math.max(1, Math.min(FAKE_DOOR_ADMIN_MAX_LIMIT, Math.trunc(limit)))
      : FAKE_DOOR_ADMIN_DEFAULT_LIMIT;

    const [intents, trials, waitlist] = await Promise.all([
      this.store.listIntents(FAKE_DOOR_ADMIN_MAX_LIMIT),
      this.store.listTrials(FAKE_DOOR_ADMIN_MAX_LIMIT),
      this.store.listWaitlist(FAKE_DOOR_ADMIN_MAX_LIMIT),
    ]);

    const packageCounts: Record<FakeDoorPackageId, number> = {
      mini_3: 0,
      standard_6: 0,
      convenienza_12: 0,
    };
    const modeCounts = { fedele: 0, creativa: 0, unknown: 0 };
    const sourceMap = new Map<string, number>();

    for (const intent of intents) {
      if (FAKE_DOOR_PACKAGE_IDS.includes(intent.packageId)) {
        packageCounts[intent.packageId] += 1;
      }
      if (intent.mode === 'fedele') modeCounts.fedele += 1;
      else if (intent.mode === 'creativa') modeCounts.creativa += 1;
      else modeCounts.unknown += 1;

      const sourceLabel = intent.utmSource || intent.referrerHost || 'Diretto';
      sourceMap.set(sourceLabel, (sourceMap.get(sourceLabel) ?? 0) + 1);
    }

    const totalTrialsUsed = trials.reduce(
      (acc, item) => acc + (item.usedGenerations > 0 ? 1 : 0),
      0
    );
    const totalUniqueIntents = intents.length;
    const totalWaitlistEntries = waitlist.length;
    const intentToWaitlistRate =
      totalUniqueIntents > 0
        ? Number(((totalWaitlistEntries / totalUniqueIntents) * 100).toFixed(1))
        : 0;

    const sourceCounts = [...sourceMap.entries()]
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    return {
      kpis: {
        totalUniqueIntents,
        totalTrialsGranted: trials.length,
        totalTrialsUsed,
        totalWaitlistEntries,
        intentToWaitlistRate,
        packageCounts,
        modeCounts,
        sourceCounts,
      },
      recentIntents: intents.slice(0, safeLimit).map(toAdminIntentItem),
      waitlistEntries: waitlist.slice(0, safeLimit).map(toAdminWaitlistEntry),
    };
  }

  async deleteWaitlistEntry(entryId: string): Promise<void> {
    const trimmed = typeof entryId === 'string' ? entryId.trim() : '';
    if (!VALID_DOC_ID.test(trimmed)) {
      throw new FakeDoorError(
        'Identificativo iscrizione non valido.',
        400,
        'validation'
      );
    }
    const deleted = await this.store.deleteWaitlist(trimmed);
    if (!deleted) {
      throw new FakeDoorError(
        'Iscrizione waitlist non trovata.',
        404,
        'not_found'
      );
    }
  }

  async deleteIntent(intentId: string): Promise<void> {
    const trimmed = typeof intentId === 'string' ? intentId.trim() : '';
    if (!VALID_DOC_ID.test(trimmed)) {
      throw new FakeDoorError(
        'Identificativo intento non valido.',
        400,
        'validation'
      );
    }
    const deleted = await this.store.deleteIntent(trimmed);
    if (!deleted) {
      throw new FakeDoorError('Intento non trovato.', 404, 'not_found');
    }
  }
}
