import { getServerConfig } from '../config/index.ts';
import type { DailyQuotaService, DailyQuotaStore } from './dailyQuota.interface.ts';
import { DefaultDailyQuotaService } from './implementations/defaultDailyQuotaService.ts';
import { FirestoreDailyQuotaStore } from './implementations/firestoreDailyQuotaStore.ts';
import { InMemoryDailyQuotaStore } from './implementations/inMemoryDailyQuotaStore.ts';

export {
  DAILY_QUOTA_EXCEEDED_MESSAGE,
  DailyQuotaError,
  type DailyQuotaRecord,
  type DailyQuotaReservation,
  type DailyQuotaService,
  type DailyQuotaStore,
} from './dailyQuota.interface.ts';
export {
  DefaultDailyQuotaService,
  formatRomeDateKey,
} from './implementations/defaultDailyQuotaService.ts';
export { FirestoreDailyQuotaStore } from './implementations/firestoreDailyQuotaStore.ts';
export { InMemoryDailyQuotaStore } from './implementations/inMemoryDailyQuotaStore.ts';

const serverConfig = getServerConfig();

export const dailyQuotaStore: DailyQuotaStore =
  serverConfig.dailyQuotaStoreMode === 'memory'
    ? new InMemoryDailyQuotaStore()
    : new FirestoreDailyQuotaStore();

export const dailyQuotaService: DailyQuotaService =
  new DefaultDailyQuotaService(dailyQuotaStore, serverConfig);
