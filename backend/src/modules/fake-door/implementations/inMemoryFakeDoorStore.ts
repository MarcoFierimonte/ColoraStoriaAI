import {
  FakeDoorError,
  type FakeDoorIntentRecord,
  type FakeDoorStore,
  type FakeDoorTrialRecord,
  type WaitlistEmailRecord,
} from '../fakeDoor.interface.ts';

/**
 * In-memory Fake Door store used in local development and offline test suites.
 */
export class InMemoryFakeDoorStore implements FakeDoorStore {
  private readonly trials = new Map<string, FakeDoorTrialRecord>();
  private readonly intents = new Map<string, FakeDoorIntentRecord>();
  private readonly waitlist = new Map<string, WaitlistEmailRecord>();

  async getTrialById(trialId: string): Promise<FakeDoorTrialRecord | null> {
    const found = this.trials.get(trialId);
    return found ? { ...found } : null;
  }

  async countRecentTrialsByIpHash(
    ipHash: string,
    sinceMs: number
  ): Promise<number> {
    let count = 0;
    for (const record of this.trials.values()) {
      if (record.ipHash === ipHash && record.createdAtMs >= sinceMs) {
        count += 1;
      }
    }
    return count;
  }

  async createTrial(record: FakeDoorTrialRecord): Promise<FakeDoorTrialRecord> {
    const copy = { ...record };
    this.trials.set(copy.trialId, copy);
    return { ...copy };
  }

  async consumeTrialGeneration(
    trialId: string,
    nowMs: number
  ): Promise<FakeDoorTrialRecord> {
    const current = this.trials.get(trialId);
    if (!current) {
      throw new FakeDoorError(
        'Sessione prova gratuita non trovata.',
        403,
        'trial_invalid'
      );
    }
    if (current.expiresAtMs <= nowMs) {
      throw new FakeDoorError(
        'Questa prova gratuita è scaduta.',
        403,
        'trial_expired'
      );
    }
    if (current.usedGenerations >= current.maxGenerations) {
      throw new FakeDoorError(
        'Hai già utilizzato la tua pagina gratuita della beta.',
        403,
        'trial_exhausted'
      );
    }
    const updated: FakeDoorTrialRecord = {
      ...current,
      usedGenerations: current.usedGenerations + 1,
      lastUsedAtMs: nowMs,
    };
    this.trials.set(trialId, updated);
    return { ...updated };
  }

  async refundTrialGeneration(trialId: string): Promise<void> {
    const current = this.trials.get(trialId);
    if (!current || current.usedGenerations <= 0) return;
    this.trials.set(trialId, {
      ...current,
      usedGenerations: Math.max(0, current.usedGenerations - 1),
    });
  }

  async listTrials(limit: number): Promise<FakeDoorTrialRecord[]> {
    return [...this.trials.values()]
      .sort((a, b) => b.createdAtMs - a.createdAtMs)
      .slice(0, limit)
      .map((item) => ({ ...item }));
  }

  async createIntent(
    record: FakeDoorIntentRecord
  ): Promise<FakeDoorIntentRecord> {
    const copy = { ...record };
    this.intents.set(copy.id, copy);
    return { ...copy };
  }

  async listIntents(limit: number): Promise<FakeDoorIntentRecord[]> {
    return [...this.intents.values()]
      .sort((a, b) => b.createdAtMs - a.createdAtMs)
      .slice(0, limit)
      .map((item) => ({ ...item }));
  }

  async deleteIntent(intentId: string): Promise<boolean> {
    return this.intents.delete(intentId);
  }

  async upsertWaitlist(
    record: WaitlistEmailRecord
  ): Promise<{ record: WaitlistEmailRecord; alreadySubscribed: boolean }> {
    const existing = this.waitlist.get(record.id);
    if (existing) {
      return { record: { ...existing }, alreadySubscribed: true };
    }
    const copy = { ...record };
    this.waitlist.set(copy.id, copy);
    return { record: { ...copy }, alreadySubscribed: false };
  }

  async listWaitlist(limit: number): Promise<WaitlistEmailRecord[]> {
    return [...this.waitlist.values()]
      .sort((a, b) => b.createdAtMs - a.createdAtMs)
      .slice(0, limit)
      .map((item) => ({ ...item }));
  }

  async deleteWaitlist(entryId: string): Promise<boolean> {
    return this.waitlist.delete(entryId);
  }
}
