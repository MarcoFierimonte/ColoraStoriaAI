import {
  DAILY_QUOTA_EXCEEDED_MESSAGE,
  DailyQuotaError,
  type DailyQuotaRecord,
  type DailyQuotaStore,
} from '../dailyQuota.interface.ts';

/** In-memory daily quota store for local development and isolated tests. */
export class InMemoryDailyQuotaStore implements DailyQuotaStore {
  private readonly records = new Map<string, DailyQuotaRecord>();

  async getByDateKey(dateKey: string): Promise<DailyQuotaRecord | null> {
    const found = this.records.get(dateKey);
    return found ? { ...found } : null;
  }

  async consumeGeneration(
    dateKey: string,
    maxGenerations: number,
    nowMs: number
  ): Promise<DailyQuotaRecord> {
    const existing = this.records.get(dateKey);
    const currentUsed = existing ? Math.max(0, existing.usedGenerations) : 0;

    if (currentUsed >= maxGenerations) {
      throw new DailyQuotaError(
        DAILY_QUOTA_EXCEEDED_MESSAGE,
        429,
        dateKey,
        maxGenerations,
        currentUsed
      );
    }

    const updated: DailyQuotaRecord = {
      dateKey,
      usedGenerations: currentUsed + 1,
      updatedAtMs: nowMs,
    };
    this.records.set(dateKey, updated);
    return { ...updated };
  }

  async refundGeneration(dateKey: string, nowMs: number): Promise<void> {
    const existing = this.records.get(dateKey);
    if (!existing || existing.usedGenerations <= 0) return;

    this.records.set(dateKey, {
      dateKey,
      usedGenerations: Math.max(0, existing.usedGenerations - 1),
      updatedAtMs: nowMs,
    });
  }
}
