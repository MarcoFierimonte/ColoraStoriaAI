export {
  CREDIT_PACKAGES,
  FAKE_DOOR_PACKAGE_IDS,
} from '../../../../shared/config/index.ts';
export type {
  AdminFakeDoorIntentItem,
  AdminFakeDoorSummaryResponse,
  CreditPackageOption,
  FakeDoorPackageId,
  FakeDoorTrialQuota,
  FakeDoorTrialStatus,
  RecordFakeDoorIntentRequest,
  RecordFakeDoorIntentResponse,
  ResetFakeDoorMetricsResponse,
} from '../../../../shared/types/index.ts';
export {
  FakeDoorApiError,
  type FakeDoorApiClient,
} from './fakeDoor.interface.ts';
export { FetchFakeDoorClient } from './implementations/fetchFakeDoorClient.ts';

import { FetchFakeDoorClient } from './implementations/fetchFakeDoorClient.ts';
import type { FakeDoorApiClient } from './fakeDoor.interface.ts';

export const fakeDoorApiClient: FakeDoorApiClient = new FetchFakeDoorClient();
