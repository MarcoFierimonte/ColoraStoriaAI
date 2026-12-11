import type {
  CreditPackageOption,
  FakeDoorPackageId,
  FakeDoorWaitlistSource,
} from '../config/packages.ts';
import type { AccessSessionResponse } from './access.ts';
import type {
  ColoringAgeGroup,
  ColoringStyleMode,
  ThemeId,
} from './coloring.ts';

export type {
  CreditPackageOption,
  FakeDoorPackageId,
  FakeDoorWaitlistSource,
};

export type FakeDoorTrialStatus = 'eligible' | 'granted' | 'exhausted';

export interface FakeDoorTrialQuota {
  trialId: string;
  status: FakeDoorTrialStatus;
  maxGenerations: number;
  usedGenerations: number;
  remainingGenerations: number;
  selectedPackageId: FakeDoorPackageId | null;
  expiresAtMs: number;
}

export interface RecordFakeDoorIntentRequest {
  packageId: FakeDoorPackageId;
  mode?: ColoringStyleMode;
  themeId?: ThemeId;
  ageGroup?: ColoringAgeGroup;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  referrerHost?: string;
  website?: string;
}

export interface RecordFakeDoorIntentResponse {
  ok: true;
  trialGranted: boolean;
  alreadyClaimed: boolean;
  status: FakeDoorTrialStatus;
  trial: FakeDoorTrialQuota | null;
  session: AccessSessionResponse;
  message: string;
}

export interface SubscribeWaitlistRequest {
  email: string;
  consentAccepted: boolean;
  selectedPackageId?: FakeDoorPackageId;
  source: FakeDoorWaitlistSource;
  utmSource?: string;
  website?: string;
}

export interface SubscribeWaitlistResponse {
  ok: true;
  id: string;
  alreadySubscribed: boolean;
  createdAtMs: number;
}

export interface AdminFakeDoorIntentItem {
  id: string;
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

export interface AdminWaitlistEntry {
  id: string;
  email: string;
  selectedPackageId: FakeDoorPackageId | null;
  source: FakeDoorWaitlistSource;
  utmSource: string | null;
  consentAccepted: true;
  consentVersion: string;
  createdAtMs: number;
}

export interface AdminFakeDoorSummaryResponse {
  kpis: {
    totalUniqueIntents: number;
    totalTrialsGranted: number;
    totalTrialsUsed: number;
    totalWaitlistEntries: number;
    intentToWaitlistRate: number;
    packageCounts: Record<FakeDoorPackageId, number>;
    modeCounts: {
      fedele: number;
      creativa: number;
      unknown: number;
    };
    sourceCounts: Array<{ label: string; count: number }>;
  };
  recentIntents: AdminFakeDoorIntentItem[];
  waitlistEntries: AdminWaitlistEntry[];
}
