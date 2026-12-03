export const DAILY_QUOTA_EXCEEDED_MESSAGE =
  'Abbiamo raggiunto il limite giornaliero di pagine della beta privata. Torna domani per continuare a creare!';

/** Domain error raised when the global daily AI generation cap is exhausted. */
export class DailyQuotaError extends Error {
  readonly statusCode: number;
  readonly dateKey: string;
  readonly maxGenerations: number;
  readonly usedGenerations: number;

  constructor(
    message: string,
    statusCode = 429,
    dateKey = '',
    maxGenerations = 0,
    usedGenerations = 0
  ) {
    super(message);
    this.name = 'DailyQuotaError';
    this.statusCode = statusCode;
    this.dateKey = dateKey;
    this.maxGenerations = maxGenerations;
    this.usedGenerations = usedGenerations;
  }
}

export interface DailyQuotaRecord {
  dateKey: string;
  usedGenerations: number;
  updatedAtMs: number;
}

export interface DailyQuotaReservation {
  dateKey: string;
  usedGenerations: number;
  maxGenerations: number;
}

export interface DailyQuotaStore {
  getByDateKey(dateKey: string): Promise<DailyQuotaRecord | null>;
  consumeGeneration(
    dateKey: string,
    maxGenerations: number,
    nowMs: number
  ): Promise<DailyQuotaRecord>;
  refundGeneration(dateKey: string, nowMs: number): Promise<void>;
}

export interface DailyQuotaService {
  getMaxDailyGenerations(): number;
  assertCanGenerate(): Promise<void>;
  reserveGeneration(): Promise<DailyQuotaReservation | null>;
  refundGeneration(reservation: DailyQuotaReservation | null): Promise<void>;
}
