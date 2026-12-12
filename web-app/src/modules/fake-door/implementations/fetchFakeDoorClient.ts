import type {
  AdminFakeDoorSummaryResponse,
  RecordFakeDoorIntentRequest,
  RecordFakeDoorIntentResponse,
  ResetFakeDoorMetricsResponse,
} from '../../../../../shared/types/index.ts';
import {
  FakeDoorApiError,
  type FakeDoorApiClient,
} from '../fakeDoor.interface.ts';

interface ApiErrorPayload {
  error?: string;
  reason?: string;
}

async function readErrorPayload(res: Response): Promise<ApiErrorPayload> {
  const raw = await res.text();
  if (!raw) return {};
  try {
    return JSON.parse(raw) as ApiErrorPayload;
  } catch {
    return {};
  }
}

async function throwIfError(res: Response, fallback: string): Promise<void> {
  if (res.ok) return;
  const parsed = await readErrorPayload(res);
  throw new FakeDoorApiError(
    parsed.error || `${fallback} (HTTP ${res.status})`,
    res.status,
    parsed.reason
  );
}

export class FetchFakeDoorClient implements FakeDoorApiClient {
  private readonly baseUrl: string;

  constructor(baseUrl = '/api') {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  async recordIntent(
    payload: RecordFakeDoorIntentRequest
  ): Promise<RecordFakeDoorIntentResponse> {
    const res = await fetch(`${this.baseUrl}/fake-door/intent`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    await throwIfError(
      res,
      'Impossibile attivare la prova gratuita beta in questo momento.'
    );
    return (await res.json()) as RecordFakeDoorIntentResponse;
  }

  async fetchAdminSummary(
    idToken: string,
    limit = 150
  ): Promise<AdminFakeDoorSummaryResponse> {
    const res = await fetch(
      `${this.baseUrl}/admin/fake-door/summary?limit=${encodeURIComponent(String(limit))}`,
      {
        credentials: 'same-origin',
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      }
    );
    await throwIfError(
      res,
      'Impossibile caricare le statistiche fake door.'
    );
    return (await res.json()) as AdminFakeDoorSummaryResponse;
  }

  async deleteIntent(idToken: string, intentId: string): Promise<void> {
    const res = await fetch(
      `${this.baseUrl}/admin/fake-door/intents/${encodeURIComponent(intentId)}`,
      {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      }
    );
    await throwIfError(
      res,
      'Impossibile eliminare l’evento di intento.'
    );
  }

  async resetMetrics(idToken: string): Promise<ResetFakeDoorMetricsResponse> {
    const res = await fetch(`${this.baseUrl}/admin/fake-door/metrics`, {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    await throwIfError(
      res,
      'Impossibile azzerare le metriche fake door.'
    );
    return (await res.json()) as ResetFakeDoorMetricsResponse;
  }
}
