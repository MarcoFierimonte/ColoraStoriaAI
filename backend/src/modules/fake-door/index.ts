import { getServerConfig } from '../config/index.ts';
import type { FakeDoorService, FakeDoorStore } from './fakeDoor.interface.ts';
import { DefaultFakeDoorService } from './implementations/defaultFakeDoorService.ts';
import { FirestoreFakeDoorStore } from './implementations/firestoreFakeDoorStore.ts';
import { InMemoryFakeDoorStore } from './implementations/inMemoryFakeDoorStore.ts';

export {
  FakeDoorError,
  type FakeDoorErrorReason,
  type FakeDoorHttpRequest,
  type FakeDoorIntentRecord,
  type FakeDoorService,
  type FakeDoorStore,
  type FakeDoorTrialRecord,
  type FakeDoorTrialReservation,
  type WaitlistEmailRecord,
} from './fakeDoor.interface.ts';
export { DefaultFakeDoorService } from './implementations/defaultFakeDoorService.ts';
export { FirestoreFakeDoorStore } from './implementations/firestoreFakeDoorStore.ts';
export { InMemoryFakeDoorStore } from './implementations/inMemoryFakeDoorStore.ts';

const serverConfig = getServerConfig();

export const fakeDoorStore: FakeDoorStore =
  serverConfig.fakeDoorStoreMode === 'memory'
    ? new InMemoryFakeDoorStore()
    : new FirestoreFakeDoorStore();

export const fakeDoorService: FakeDoorService = new DefaultFakeDoorService(
  fakeDoorStore,
  serverConfig
);
