import {
  SocialPostsApiError,
  type AdminSocialPostDetailResponse,
  type AdminSocialPostsListResponse,
  type AdminSocialSourcesResponse,
  type CreateSocialPostClientInput,
  type GenerateSocialCopyResponse,
  type RegenerateSocialCopyRequest,
  type SocialPostDetailDto,
  type SocialPostStatus,
  type SocialPostSummaryDto,
  type SocialPostsApiClient,
  type UpdateSocialPostRequest,
} from '../socialPosts.interface';

const DEFAULT_TIMEOUT_MS = 20_000;
const COMPOSE_TIMEOUT_MS = 45_000;

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new SocialPostsApiError(
        'La richiesta ha impiegato troppo tempo. Riprova tra poco.',
        504
      );
    }
    throw new SocialPostsApiError(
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
    throw new SocialPostsApiError(message, response.status);
  }

  if (!body) {
    throw new SocialPostsApiError(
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

function extractFilenameFromDisposition(
  headerValue: string | null,
  fallback: string
): string {
  if (!headerValue) return fallback;
  const match = /filename="?([^"]+)"?/i.exec(headerValue);
  return match?.[1]?.trim() || fallback;
}

export class FetchSocialPostsClient implements SocialPostsApiClient {
  private readonly baseUrl: string;

  constructor(baseUrl = '/api') {
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  async listSources(
    idToken: string | null
  ): Promise<AdminSocialSourcesResponse> {
    const response = await fetchWithTimeout(
      `${this.baseUrl}/admin/social-posts/sources`,
      {
        method: 'GET',
        headers: buildAuthHeaders(idToken),
        credentials: 'same-origin',
      }
    );
    return readJsonOrThrow<AdminSocialSourcesResponse>(response);
  }

  async listPosts(
    idToken: string | null,
    status?: SocialPostStatus
  ): Promise<SocialPostSummaryDto[]> {
    const query = status ? `?status=${encodeURIComponent(status)}` : '';
    const response = await fetchWithTimeout(
      `${this.baseUrl}/admin/social-posts${query}`,
      {
        method: 'GET',
        headers: buildAuthHeaders(idToken),
        credentials: 'same-origin',
      }
    );
    const data = await readJsonOrThrow<AdminSocialPostsListResponse>(response);
    return data.posts;
  }

  async getPost(
    postId: string,
    idToken: string | null
  ): Promise<SocialPostDetailDto> {
    const response = await fetchWithTimeout(
      `${this.baseUrl}/admin/social-posts/${encodeURIComponent(postId)}`,
      {
        method: 'GET',
        headers: buildAuthHeaders(idToken),
        credentials: 'same-origin',
      }
    );
    const data = await readJsonOrThrow<AdminSocialPostDetailResponse>(response);
    return data.post;
  }

  async createPost(
    input: CreateSocialPostClientInput,
    idToken: string | null
  ): Promise<SocialPostDetailDto> {
    const headers = buildAuthHeaders(idToken);
    let body: BodyInit;

    if (input.photoFile || input.drawingFile) {
      const formData = new FormData();
      if (input.channel) formData.append('channel', input.channel);
      formData.append('kind', input.kind);
      formData.append('sourceKind', input.sourceKind);
      if (input.sourceId) formData.append('sourceId', input.sourceId);
      if (input.subjectTitle) {
        formData.append('subjectTitle', input.subjectTitle);
      }
      if (input.overlayHeadline) {
        formData.append('overlayHeadline', input.overlayHeadline);
      }
      if (input.customNotes) formData.append('customNotes', input.customNotes);
      formData.append('privacyConfirmed', String(input.privacyConfirmed));
      if (input.photoFile) formData.append('photo', input.photoFile);
      if (input.drawingFile) formData.append('drawing', input.drawingFile);
      body = formData;
    } else {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify({
        channel: input.channel ?? 'pinterest',
        kind: input.kind,
        sourceKind: input.sourceKind,
        sourceId: input.sourceId,
        subjectTitle: input.subjectTitle,
        overlayHeadline: input.overlayHeadline,
        customNotes: input.customNotes,
        privacyConfirmed: input.privacyConfirmed,
      });
    }

    const response = await fetchWithTimeout(
      `${this.baseUrl}/admin/social-posts`,
      {
        method: 'POST',
        headers,
        credentials: 'same-origin',
        body,
      },
      COMPOSE_TIMEOUT_MS
    );
    const data = await readJsonOrThrow<AdminSocialPostDetailResponse>(response);
    return data.post;
  }

  async updatePost(
    postId: string,
    patch: UpdateSocialPostRequest,
    idToken: string | null
  ): Promise<SocialPostDetailDto> {
    const timeout =
      patch.overlayHeadline !== undefined || patch.recomposePin
        ? COMPOSE_TIMEOUT_MS
        : DEFAULT_TIMEOUT_MS;
    const response = await fetchWithTimeout(
      `${this.baseUrl}/admin/social-posts/${encodeURIComponent(postId)}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...buildAuthHeaders(idToken),
        },
        credentials: 'same-origin',
        body: JSON.stringify(patch),
      },
      timeout
    );
    const data = await readJsonOrThrow<AdminSocialPostDetailResponse>(response);
    return data.post;
  }

  async regenerateCopy(
    postId: string,
    input: RegenerateSocialCopyRequest | undefined,
    idToken: string | null
  ): Promise<GenerateSocialCopyResponse> {
    const response = await fetchWithTimeout(
      `${this.baseUrl}/admin/social-posts/${encodeURIComponent(postId)}/regenerate-copy`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildAuthHeaders(idToken),
        },
        credentials: 'same-origin',
        body: JSON.stringify(input ?? {}),
      },
      COMPOSE_TIMEOUT_MS
    );
    return readJsonOrThrow<GenerateSocialCopyResponse>(response);
  }

  async fetchPinImageBlob(
    postId: string,
    idToken: string | null
  ): Promise<{ blob: Blob; filename: string }> {
    const response = await fetchWithTimeout(
      `${this.baseUrl}/admin/social-posts/${encodeURIComponent(postId)}/pin-image`,
      {
        method: 'GET',
        headers: buildAuthHeaders(idToken),
        credentials: 'same-origin',
      },
      COMPOSE_TIMEOUT_MS
    );

    if (!response.ok) {
      const contentType = response.headers.get('content-type') ?? '';
      let message = `Impossibile scaricare l’immagine Pin (HTTP ${response.status}).`;
      if (contentType.toLowerCase().includes('application/json')) {
        const body = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        if (body?.error) message = body.error;
      }
      throw new SocialPostsApiError(message, response.status);
    }

    const blob = await response.blob();
    const filename = extractFilenameFromDisposition(
      response.headers.get('content-disposition'),
      `coloraricordi-pinterest-${postId}.jpg`
    );
    return { blob, filename };
  }

  async downloadPinImage(
    postId: string,
    idToken: string | null,
    fallbackFilename = `coloraricordi-pinterest-${postId}.jpg`
  ): Promise<void> {
    const { blob, filename } = await this.fetchPinImageBlob(postId, idToken);
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename || fallbackFilename;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
  }

  async deletePost(postId: string, idToken: string | null): Promise<void> {
    const response = await fetchWithTimeout(
      `${this.baseUrl}/admin/social-posts/${encodeURIComponent(postId)}`,
      {
        method: 'DELETE',
        headers: buildAuthHeaders(idToken),
        credentials: 'same-origin',
      }
    );
    await readJsonOrThrow<{ ok: boolean }>(response);
  }
}
