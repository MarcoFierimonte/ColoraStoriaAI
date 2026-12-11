import {
  ColoringApiError,
  type AdminDebugInfo,
  type AdminErrorDetails,
  type AdminSessionResponse,
  type AdminTelemetryLogRecord,
  type AdminTelemetryLogsResponse,
  type ColoringApiClient,
  type ColoringGenerationResponse,
  type ExportPrintPdfRequest,
  type GenerateColoringPageRequest,
} from '../coloringApi.interface.ts';

export interface FetchColoringApiClientOptions {
  generateTimeoutMs?: number;
  healthTimeoutMs?: number;
  pdfTimeoutMs?: number;
}

const DEFAULT_GENERATE_TIMEOUT_MS = 120_000;
const DEFAULT_HEALTH_TIMEOUT_MS = 10_000;
const DEFAULT_PDF_TIMEOUT_MS = 60_000;

function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: unknown }).name === 'AbortError'
  );
}

export class FetchColoringApiClient implements ColoringApiClient {
  private readonly baseUrl: string;
  private readonly generateTimeoutMs: number;
  private readonly healthTimeoutMs: number;
  private readonly pdfTimeoutMs: number;

  constructor(baseUrl = '/api', options: FetchColoringApiClientOptions = {}) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.generateTimeoutMs =
      options.generateTimeoutMs ?? DEFAULT_GENERATE_TIMEOUT_MS;
    this.healthTimeoutMs =
      options.healthTimeoutMs ?? DEFAULT_HEALTH_TIMEOUT_MS;
    this.pdfTimeoutMs = options.pdfTimeoutMs ?? DEFAULT_PDF_TIMEOUT_MS;
  }

  private async fetchWithTimeout<T>(
    url: string,
    init: RequestInit,
    timeoutMs: number,
    readResponse: (response: Response, signal: AbortSignal) => Promise<T>
  ): Promise<T> {
    const controller = new AbortController();
    let timerId: ReturnType<typeof setTimeout> | undefined;
    let activeResponse: Response | null = null;

    const abortPromise = new Promise<never>((_resolve, reject) => {
      timerId = setTimeout(() => {
        controller.abort();
        if (activeResponse && !activeResponse.bodyUsed) {
          void activeResponse.body?.cancel().catch(() => {});
        }
        const abortErr = new Error('The operation was aborted');
        abortErr.name = 'AbortError';
        reject(abortErr);
      }, timeoutMs);
    });
    abortPromise.catch(() => {});

    const workPromise = (async () => {
      const response = await fetch(url, {
        ...init,
        signal: controller.signal,
      });
      activeResponse = response;
      try {
        return await readResponse(response, controller.signal);
      } catch (err) {
        if (controller.signal.aborted && !isAbortError(err)) {
          const abortErr = new Error('The operation was aborted');
          abortErr.name = 'AbortError';
          throw abortErr;
        }
        throw err;
      }
    })();
    workPromise.catch(() => {});

    try {
      return await Promise.race([workPromise, abortPromise]);
    } finally {
      clearTimeout(timerId);
    }
  }

  async fetchAdminSession(
    idToken?: string | null
  ): Promise<AdminSessionResponse> {
    const headers: Record<string, string> = {};
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }
    const fallbackSession: AdminSessionResponse = {
      authenticated: false,
      isAdmin: false,
      hasAdminClaim: false,
      betaInvitesEnabled: false,
      email: null,
      uid: null,
      promptVersions: [],
      activePromptVersion: null,
      providers: [],
    };

    try {
      const response = await fetch(`${this.baseUrl}/admin/session`, {
        headers,
        credentials: 'include',
      });
      const contentType = response.headers.get('content-type') ?? '';
      if (
        !response.ok ||
        !contentType.toLowerCase().includes('application/json')
      ) {
        return fallbackSession;
      }
      return (await response.json()) as AdminSessionResponse;
    } catch {
      return fallbackSession;
    }
  }

  async fetchAdminTelemetryLogs(
    idToken?: string | null,
    limit = 100
  ): Promise<AdminTelemetryLogRecord[]> {
    const headers: Record<string, string> = {};
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }

    const response = await fetch(
      `${this.baseUrl}/admin/telemetry/logs?limit=${encodeURIComponent(String(limit))}`,
      {
        method: 'GET',
        headers,
        credentials: 'same-origin',
      }
    );

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;
      throw new ColoringApiError(
        body?.error ??
          `Impossibile caricare i log di telemetria (HTTP ${response.status}).`
      );
    }

    const payload = (await response.json()) as AdminTelemetryLogsResponse;
    return Array.isArray(payload.logs) ? payload.logs : [];
  }

  async deleteAdminTelemetryLog(
    logId: string,
    idToken?: string | null
  ): Promise<void> {
    const headers: Record<string, string> = {};
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }

    const response = await fetch(
      `${this.baseUrl}/admin/telemetry/logs/${encodeURIComponent(logId)}`,
      {
        method: 'DELETE',
        headers,
        credentials: 'same-origin',
      }
    );

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;
      throw new ColoringApiError(
        body?.error ??
          `Impossibile eliminare il log selezionato (HTTP ${response.status}).`
      );
    }
  }

  async generateColoringPage(
    params: GenerateColoringPageRequest
  ): Promise<ColoringGenerationResponse> {
    const effectiveMode = params.mode ?? 'fedele';
    const formData = new FormData();
    formData.append('photo', params.file);
    formData.append('mode', effectiveMode);
    if (effectiveMode === 'creativa' && params.themeId) {
      formData.append('theme', params.themeId);
    }
    if (effectiveMode === 'creativa' && params.ageGroup) {
      formData.append('ageGroup', params.ageGroup);
    }
    if (params.providerId) {
      formData.append('provider', params.providerId);
    }
    if (params.promptVersion) {
      formData.append('promptVersion', params.promptVersion);
    }

    const headers: Record<string, string> = {};
    if (params.idToken) {
      headers.Authorization = `Bearer ${params.idToken}`;
    }
    if (params.turnstileToken) {
      headers['X-Turnstile-Token'] = params.turnstileToken;
    }
    if (params.appCheckToken) {
      headers['X-Firebase-AppCheck'] = params.appCheckToken;
    }

    // Warm the session before sending multipart POST and detect unexpected redirect/HTML responses cleanly.
    try {
      const { response: healthResponse, contentType: healthCt } =
        await this.fetchWithTimeout(
          `${this.baseUrl}/health`,
          {
            method: 'GET',
            credentials: 'include',
            redirect: 'manual',
          },
          this.healthTimeoutMs,
          async (res, signal) => {
            const ct = res.headers.get('content-type') ?? '';
            if (
              res.type === 'opaqueredirect' ||
              ct.toLowerCase().includes('text/html')
            ) {
              void res.body?.cancel().catch(() => {});
              return { response: res, contentType: ct };
            }
            await res.text().catch((err) => {
              if (isAbortError(err) || signal.aborted) {
                throw err;
              }
              return '';
            });
            return { response: res, contentType: ct };
          }
        );
      if (
        healthResponse.type === 'opaqueredirect' ||
        healthCt.toLowerCase().includes('text/html')
      ) {
        console.error('[ColoringApiClient] Health pre-check intercepted:', {
          status: healthResponse.status,
          type: healthResponse.type,
          contentType: healthCt,
        });
        throw new ColoringApiError(
          'La sessione è scaduta o non è più valida. Ricarica la pagina e riprova.',
          {
            statusCode: healthResponse.status,
            statusText:
              healthResponse.type === 'opaqueredirect'
                ? 'opaqueredirect'
                : healthResponse.statusText,
            contentType: healthCt || null,
            isProxyCookieCheck: true,
            rawBodySnippet:
              'Pre-check GET /api/health intercepted by redirect/HTML.',
          }
        );
      }
    } catch (preErr) {
      if (preErr instanceof ColoringApiError) {
        throw preErr;
      }
      if (isAbortError(preErr)) {
        throw new ColoringApiError(
          'Il server sta impiegando troppo tempo a rispondere. Controlla la connessione e riprova.',
          {
            rawBodySnippet: `Health pre-check timed out after ${this.healthTimeoutMs}ms.`,
          }
        );
      }
      const rawPreMsg =
        preErr instanceof Error ? preErr.message : String(preErr);
      console.error('[ColoringApiClient] Health pre-check network error:', rawPreMsg);
      throw new ColoringApiError(
        'Impossibile raggiungere il server per la generazione. Riprova.',
        {
          rawBodySnippet: `Network/Fetch pre-check error: ${rawPreMsg}`,
        }
      );
    }

    let response: Response;
    let rawText = '';
    try {
      const result = await this.fetchWithTimeout(
        `${this.baseUrl}/coloring/generate`,
        {
          method: 'POST',
          headers,
          credentials: 'include',
          redirect: 'manual',
          body: formData,
        },
        this.generateTimeoutMs,
        async (res, signal) => {
          const text =
            res.type === 'opaqueredirect'
              ? ''
              : await res.text().catch((err) => {
                  if (isAbortError(err) || signal.aborted) {
                    throw err;
                  }
                  return '';
                });
          return { response: res, rawText: text };
        }
      );
      response = result.response;
      rawText = result.rawText;
    } catch (networkErr) {
      if (isAbortError(networkErr)) {
        throw new ColoringApiError(
          'La generazione sta richiedendo troppo tempo (timeout). Controlla la connessione e riprova.',
          {
            rawBodySnippet: `Generate request timed out after ${this.generateTimeoutMs}ms.`,
          }
        );
      }
      const rawMsg =
        networkErr instanceof Error ? networkErr.message : String(networkErr);
      console.error('[ColoringApiClient] Network error:', rawMsg);
      throw new ColoringApiError(
        'Impossibile raggiungere il server per la generazione. Riprova.',
        {
          rawBodySnippet: `Network/Fetch error: ${rawMsg}`,
        }
      );
    }

    const isOpaqueRedirect = response.type === 'opaqueredirect';
    const contentType = response.headers.get('content-type') ?? '';
    const isHtmlResponse = contentType.toLowerCase().includes('text/html');
    const isProxyCookieCheck =
      isOpaqueRedirect ||
      isHtmlResponse ||
      rawText.includes('<title>Cookie check</title>') ||
      rawText.includes('applet-auth-bridge') ||
      (response.redirected &&
        !contentType.toLowerCase().includes('application/json'));

    let payload:
      | ColoringGenerationResponse
      | { error?: string; adminErrorDetails?: AdminErrorDetails }
      | null = null;
    let parseErrorMessage: string | null = null;

    if (rawText && !isHtmlResponse) {
      try {
        payload = JSON.parse(rawText) as
          | ColoringGenerationResponse
          | { error?: string; adminErrorDetails?: AdminErrorDetails };
      } catch (parseErr) {
        parseErrorMessage =
          parseErr instanceof Error ? parseErr.message : String(parseErr);
      }
    }

    const debugInfo: AdminDebugInfo = {
      statusCode: response.status,
      statusText: isOpaqueRedirect ? 'opaqueredirect' : response.statusText,
      contentType: contentType || null,
      isProxyCookieCheck,
      backendDetails:
        payload && 'adminErrorDetails' in payload
          ? payload.adminErrorDetails
          : undefined,
      rawBodySnippet:
        isOpaqueRedirect || parseErrorMessage || !payload || !response.ok
          ? [
              isOpaqueRedirect
                ? 'HTTP 3xx redirect intercepted on POST /api/coloring/generate.'
                : null,
              parseErrorMessage ? `JSON parse error: ${parseErrorMessage}` : null,
              rawText ? rawText.slice(0, 1200) : '<empty response body>',
            ]
              .filter(Boolean)
              .join('\n')
          : undefined,
    };

    if (isProxyCookieCheck) {
      console.error('[ColoringApiClient] Proxy/HTML interception:', {
        status: response.status,
        type: response.type,
        redirected: response.redirected,
        contentType,
        snippet: rawText.slice(0, 200),
      });
      throw new ColoringApiError(
        'La sessione è scaduta o non è più valida. Ricarica la pagina e riprova.',
        debugInfo
      );
    }

    if (!response.ok) {
      const message =
        payload && 'error' in payload && payload.error
          ? payload.error
          : `Si è verificato un errore durante la generazione (HTTP ${response.status}). Riprova.`;
      if (!payload || !('error' in payload) || !payload.error) {
        console.error('[ColoringApiClient] Non-JSON error response:', {
          status: response.status,
          contentType,
          snippet: rawText.slice(0, 200),
        });
      }
      throw new ColoringApiError(message, debugInfo);
    }

    if (!payload || !('imageDataUrl' in payload)) {
      console.error('[ColoringApiClient] Invalid JSON response from server:', {
        status: response.status,
        contentType,
        parseErrorMessage,
        snippet: rawText.slice(0, 200),
      });
      throw new ColoringApiError(
        `Risposta non valida ricevuta dal server (HTTP ${response.status}, ${contentType ?? 'formato sconosciuto'}).`,
        debugInfo
      );
    }

    return payload;
  }

  async exportPrintPdf(
    params: ExportPrintPdfRequest,
    idToken?: string | null
  ): Promise<Blob> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }

    let response: Response;
    let pdfBlob: Blob | null = null;
    let errorText = '';
    try {
      const result = await this.fetchWithTimeout(
        `${this.baseUrl}/coloring/export-pdf`,
        {
          method: 'POST',
          headers,
          credentials: 'same-origin',
          redirect: 'manual',
          body: JSON.stringify(params),
        },
        this.pdfTimeoutMs,
        async (res, signal) => {
          const ct = res.headers.get('content-type') ?? '';
          const lowerCt = ct.toLowerCase();
          if (res.type === 'opaqueredirect' || lowerCt.includes('text/html')) {
            void res.body?.cancel().catch(() => {});
            return { response: res, pdfBlob: null, errorText: '' };
          }
          if (!res.ok) {
            const text = await res.text().catch((err) => {
              if (isAbortError(err) || signal.aborted) {
                throw err;
              }
              return '';
            });
            return { response: res, pdfBlob: null, errorText: text };
          }
          if (!lowerCt.includes('application/pdf')) {
            void res.body?.cancel().catch(() => {});
            return { response: res, pdfBlob: null, errorText: '' };
          }
          const blob = await res.blob();
          return { response: res, pdfBlob: blob, errorText: '' };
        }
      );
      response = result.response;
      pdfBlob = result.pdfBlob;
      errorText = result.errorText;
    } catch (err) {
      if (isAbortError(err)) {
        throw new ColoringApiError(
          'La preparazione del PDF ha impiegato troppo tempo (timeout). Controlla la connessione e riprova.'
        );
      }
      throw new ColoringApiError(
        'Impossibile contattare il server per preparare il PDF da stampa. Riprova.'
      );
    }

    const contentType = response.headers.get('content-type') ?? '';
    if (
      response.type === 'opaqueredirect' ||
      contentType.toLowerCase().includes('text/html')
    ) {
      throw new ColoringApiError(
        'La sessione è scaduta. Ricarica la pagina e riprova.'
      );
    }

    if (!response.ok) {
      let errJson: { error?: string } | null = null;
      if (errorText) {
        try {
          errJson = JSON.parse(errorText) as { error?: string } | null;
        } catch {
          errJson = null;
        }
      }
      throw new ColoringApiError(
        errJson?.error ??
          `Errore durante la generazione del PDF (HTTP ${response.status}). Riprova.`
      );
    }

    if (!contentType.toLowerCase().includes('application/pdf') || !pdfBlob) {
      throw new ColoringApiError(
        'Il server non ha restituito un file PDF valido. Riprova.'
      );
    }

    return pdfBlob;
  }
}
