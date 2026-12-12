import type {
  CreditPackageOption,
  FakeDoorPackageId,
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

export interface AdminFakeDoorSummaryResponse {
  kpis: {
    totalUniqueIntents: number;
    totalTrialsGranted: number;
    totalTrialsUsed: number;
    packageCounts: Record<FakeDoorPackageId, number>;
    modeCounts: {
      fedele: number;
      creativa: number;
      unknown: number;
    };
    sourceCounts: Array<{ label: string; count: number }>;
  };
  recentIntents: AdminFakeDoorIntentItem[];
}

export interface ResetFakeDoorMetricsResponse {
  ok: true;
  deletedIntents: number;
  deletedTrials: number;
}
