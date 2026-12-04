import type { UserFeedbackRecord } from '../../../../../shared/types/index.ts';
import type { FeedbackStore } from '../feedback.interface.ts';

/**
 * In-memory feedback store used in unit tests and local development without GCP credentials.
 */
export class InMemoryFeedbackStore implements FeedbackStore {
  private readonly records = new Map<string, UserFeedbackRecord>();

  async create(record: UserFeedbackRecord): Promise<UserFeedbackRecord> {
    const copy: UserFeedbackRecord = {
      ...record,
      generationContext: record.generationContext
        ? { ...record.generationContext }
        : null,
    };
    this.records.set(record.id, copy);
    return { ...copy };
  }

  async listRecent(limit: number): Promise<UserFeedbackRecord[]> {
    return Array.from(this.records.values())
      .toSorted((a, b) => b.createdAtMs - a.createdAtMs)
      .slice(0, limit)
      .map((item) => ({
        ...item,
        generationContext: item.generationContext
          ? { ...item.generationContext }
          : null,
      }));
  }

  async delete(id: string): Promise<boolean> {
    return this.records.delete(id);
  }
}
