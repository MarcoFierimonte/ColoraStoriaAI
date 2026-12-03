import { getServerConfig, type ServerConfig } from '../../config/index.ts';
import {
  DAILY_QUOTA_EXCEEDED_MESSAGE,
  DailyQuotaError,
  type DailyQuotaReservation,
  type DailyQuotaService,
  type DailyQuotaStore,
} from '../dailyQuota.interface.ts';

const ROME_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Europe/Rome',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Formats an epoch timestamp into a YYYY-MM-DD key anchored to Europe/Rome midnight. */
export function formatRomeDateKey(nowMs: number): string {
  const parts = ROME_DATE_FORMATTER.formatToParts(new Date(nowMs));
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

/**
 * Default daily AI generation cap service resetting at Italian midnight (`Europe/Rome`).
 */
export class DefaultDailyQuotaService implements DailyQuotaService {
  private readonly store: DailyQuotaStore;
  private readonly maxDailyGenerations: number;
  private readonly now: () => number;

  constructor(
    store: DailyQuotaStore,
    config: Pick<ServerConfig, 'maxDailyGenerations'> = getServerConfig(),
    now: () => number = () => Date.now()
  ) {
    this.store = store;
    this.maxDailyGenerations = Math.max(
      0,
      Math.trunc(config.maxDailyGenerations)
    );
    this.now = now;
  }

  getMaxDailyGenerations(): number {
    return this.maxDailyGenerations;
  }

  async assertCanGenerate(): Promise<void> {
    if (this.maxDailyGenerations <= 0) {
      return;
    }

    const dateKey = formatRomeDateKey(this.now());
    const record = await this.store.getByDateKey(dateKey);
    const currentUsed = record?.usedGenerations ?? 0;

    if (currentUsed >= this.maxDailyGenerations) {
      throw new DailyQuotaError(
        DAILY_QUOTA_EXCEEDED_MESSAGE,
        429,
        dateKey,
        this.maxDailyGenerations,
        currentUsed
      );
    }
  }

  async reserveGeneration(): Promise<DailyQuotaReservation | null> {
    if (this.maxDailyGenerations <= 0) {
      return null;
    }

    const nowMs = this.now();
    const dateKey = formatRomeDateKey(nowMs);
    const updated = await this.store.consumeGeneration(
      dateKey,
      this.maxDailyGenerations,
      nowMs
    );

    return {
      dateKey: updated.dateKey,
      usedGenerations: updated.usedGenerations,
      maxGenerations: this.maxDailyGenerations,
    };
  }

  async refundGeneration(
    reservation: DailyQuotaReservation | null
  ): Promise<void> {
    if (!reservation) return;
    await this.store.refundGeneration(reservation.dateKey, this.now());
  }
}
