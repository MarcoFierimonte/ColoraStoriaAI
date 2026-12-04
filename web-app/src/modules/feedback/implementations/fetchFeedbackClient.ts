import {
  FeedbackApiError,
  type AdminFeedbackListResponse,
  type FeedbackApiClient,
  type SubmitFeedbackRequest,
  type SubmitFeedbackResponse,
} from '../feedback.interface';

const FEEDBACK_REQUEST_TIMEOUT_MS = 15_000;

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = FEEDBACK_REQUEST_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new FeedbackApiError(
        'La richiesta ha impiegato troppo tempo. Riprova tra poco.',
        504
      );
    }
    throw new FeedbackApiError(
      'Impossibile contattare il server. Verifica la connessione e riprova.',
      0
    );
  } finally {
    window.clearTimeout(timer);
  }
}

async function readJsonOrThrow<T>(response: Response): Promise<T> {
  const contentType = response.headers.get('content-type') ?? '';
  const isJson = contentType.toLowerCase().includes('application/json');
  const body = isJson
    ? ((await response.json().catch(() => null)) as Record<string, unknown> | null)
    : null;

  if (!response.ok) {
    const message =
      body && typeof body.error === 'string'
        ? body.error
        : `Si è verificato un errore (HTTP ${response.status}). Riprova.`;
    throw new FeedbackApiError(message, response.status);
  }

  if (!body) {
    throw new FeedbackApiError(
      'Risposta non valida dal server.',
      response.status
    );
  }

  return body as unknown as T;
}

function buildAuthHeaders(idToken?: string | null): Record<string, string> {
  const headers: Record<string, string> = {};
  if (idToken) {
    headers.Authorization = `Bearer ${idToken}`;
  }
  return headers;
}

export class FetchFeedbackClient implements FeedbackApiClient {
  private readonly baseUrl: string;

  constructor(baseUrl = '/api') {
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  async submitFeedback(
    input: SubmitFeedbackRequest
  ): Promise<SubmitFeedbackResponse> {
    const response = await fetchWithTimeout(`${this.baseUrl}/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(input),
    });
    return readJsonOrThrow<SubmitFeedbackResponse>(response);
  }

  async listAdminFeedback(
    idToken: string | null,
    limit?: number
  ): Promise<AdminFeedbackListResponse> {
    const query =
      typeof limit === 'number' && Number.isFinite(limit)
        ? `?limit=${Math.trunc(limit)}`
        : '';
    const response = await fetchWithTimeout(
      `${this.baseUrl}/admin/feedback${query}`,
      {
        method: 'GET',
        headers: buildAuthHeaders(idToken),
        credentials: 'same-origin',
      }
    );
    return readJsonOrThrow<AdminFeedbackListResponse>(response);
  }

  async deleteAdminFeedback(
    feedbackId: string,
    idToken: string | null
  ): Promise<void> {
    const response = await fetchWithTimeout(
      `${this.baseUrl}/admin/feedback/${encodeURIComponent(feedbackId)}`,
      {
        method: 'DELETE',
        headers: buildAuthHeaders(idToken),
        credentials: 'same-origin',
      }
    );
    await readJsonOrThrow<{ ok: boolean }>(response);
  }
}
