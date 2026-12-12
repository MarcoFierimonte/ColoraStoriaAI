import type {
  AdminFakeDoorSummaryResponse,
  ColoringAgeGroup,
  ColoringStyleMode,
  FakeDoorPackageId,
  FakeDoorTrialQuota,
  RecordFakeDoorIntentRequest,
  RecordFakeDoorIntentResponse,
  ResetFakeDoorMetricsResponse,
  ThemeId,
} from '../../../../shared/types/index.ts';

export type FakeDoorErrorReason =
  | 'disabled'
  | 'validation'
  | 'trial_missing'
  | 'trial_invalid'
  | 'trial_expired'
  | 'trial_exhausted'
  | 'ip_limit'
  | 'not_found';

export class FakeDoorError extends Error {
  readonly statusCode: number;
  readonly reason: FakeDoorErrorReason;

  constructor(
    message: string,
    statusCode = 400,
    reason: FakeDoorErrorReason = 'validation'
  ) {
    super(message);
    this.name = 'FakeDoorError';
    this.statusCode = statusCode;
    this.reason = reason;
  }
}

export interface FakeDoorHttpRequest {
  headers: {
    cookie?: string | string[] | undefined;
  };
  ip?: string | undefined;
}

export interface FakeDoorTrialRecord {
  trialId: string;
  ipHash: string;
  selectedPackageId: FakeDoorPackageId | null;
  maxGenerations: number;
  usedGenerations: number;
  createdAtMs: number;
  lastUsedAtMs: number | null;
  expiresAtMs: number;
}

export interface FakeDoorIntentRecord {
  id: string;
  trialId: string;
  packageId: FakeDoorPackageId;
  mode: ColoringStyleMode | null;
  themeId: ThemeId | null;
  ageGroup: ColoringAgeGroup | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  referrerHost: string | null;
  trialGranted: boolean;
  createdAtMs: number;
}

export interface FakeDoorTrialReservation {
  trialId: string;
  trialQuota: FakeDoorTrialQuota;
}

export interface FakeDoorStore {
  getTrialById(trialId: string): Promise<FakeDoorTrialRecord | null>;
  countRecentTrialsByIpHash(ipHash: string, sinceMs: number): Promise<number>;
  createTrial(record: FakeDoorTrialRecord): Promise<FakeDoorTrialRecord>;
  consumeTrialGeneration(
    trialId: string,
    nowMs: number
  ): Promise<FakeDoorTrialRecord>;
  refundTrialGeneration(trialId: string): Promise<void>;
  listTrials(limit: number): Promise<FakeDoorTrialRecord[]>;
  createIntent(record: FakeDoorIntentRecord): Promise<FakeDoorIntentRecord>;
  listIntents(limit: number): Promise<FakeDoorIntentRecord[]>;
  deleteIntent(intentId: string): Promise<boolean>;
  clearAll(): Promise<{ deletedIntents: number; deletedTrials: number }>;
}

export interface FakeDoorService {
  isEnabled(): boolean;
  getTrialSession(
    req: FakeDoorHttpRequest
  ): Promise<FakeDoorTrialQuota | null>;
  recordIntentAndGrantTrial(
    req: FakeDoorHttpRequest,
    input: RecordFakeDoorIntentRequest
  ): Promise<{
    response: RecordFakeDoorIntentResponse;
    setCookieHeader: string;
  }>;
  assertCanGenerate(req: FakeDoorHttpRequest): Promise<void>;
  assertCanExportPdf(req: FakeDoorHttpRequest): Promise<void>;
  reserveGeneration(
    req: FakeDoorHttpRequest
  ): Promise<FakeDoorTrialReservation>;
  refundGeneration(
    reservation: FakeDoorTrialReservation | null
  ): Promise<void>;
  getAdminSummary(limit?: number): Promise<AdminFakeDoorSummaryResponse>;
  deleteIntent(intentId: string): Promise<void>;
  resetMetrics(): Promise<ResetFakeDoorMetricsResponse>;
}
