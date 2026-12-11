export {
  CREDIT_PACKAGES,
  FAKE_DOOR_PACKAGE_IDS,
  FAKE_DOOR_WAITLIST_SOURCES,
} from '../../../../shared/config/index.ts';
export type {
  AdminFakeDoorIntentItem,
  AdminFakeDoorSummaryResponse,
  AdminWaitlistEntry,
  CreditPackageOption,
  FakeDoorPackageId,
  FakeDoorTrialQuota,
  FakeDoorTrialStatus,
  FakeDoorWaitlistSource,
  RecordFakeDoorIntentRequest,
  RecordFakeDoorIntentResponse,
  SubscribeWaitlistRequest,
  SubscribeWaitlistResponse,
} from '../../../../shared/types/index.ts';
export {
  FakeDoorApiError,
  type FakeDoorApiClient,
} from './fakeDoor.interface.ts';
export { FetchFakeDoorClient } from './implementations/fetchFakeDoorClient.ts';

import { FetchFakeDoorClient } from './implementations/fetchFakeDoorClient.ts';
import type { FakeDoorApiClient } from './fakeDoor.interface.ts';

export const fakeDoorApiClient: FakeDoorApiClient = new FetchFakeDoorClient();
