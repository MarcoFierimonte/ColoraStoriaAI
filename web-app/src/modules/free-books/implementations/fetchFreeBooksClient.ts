import {
  FreeBooksApiError,
  type AddFreeBookPageClientInput,
  type AdminFreeBookSourcesResponse,
  type AdminFreeBooksListResponse,
  type AdminLandingExamplesListResponse,
  type AdminTransformPhotoPreviewResponse,
  type CreateFreeBookRequest,
  type CreateLandingExampleClientInput,
  type FreeBookAdminDto,
  type FreeBookPublicDto,
  type FreeBooksApiClient,
  type LandingExampleAdminDto,
  type LandingExamplePublicDto,
  type LandingExampleSlot,
  type PrintPdfLayout,
  type PublicFreeBooksListResponse,
  type PublicLandingExamplesListResponse,
  type TransformFreeBookPhotoClientInput,
  type UpdateFreeBookPageRequest,
  type UpdateFreeBookRequest,
  type UpdateLandingExampleClientInput,
} from '../freeBooks.interface';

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
    throw new FreeBooksApiError(message, response.status);
  }

  if (!body) {
    throw new FreeBooksApiError(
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

export class FetchFreeBooksClient implements FreeBooksApiClient {
  private readonly baseUrl: string;

  constructor(baseUrl = '/api') {
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  async listPublicBooks(): Promise<FreeBookPublicDto[]> {
    const response = await fetch(`${this.baseUrl}/free-books`, {
      method: 'GET',
      credentials: 'same-origin',
    });
    const data = await readJsonOrThrow<PublicFreeBooksListResponse>(response);
    return data.books;
  }

  getBookPdfUrl(bookId: string): string {
    return `${this.baseUrl}/free-books/${encodeURIComponent(bookId)}/pdf`;
  }

  getPagePdfUrl(
    bookId: string,
    pageId: string,
    layout: PrintPdfLayout = '1-up'
  ): string {
    return `${this.baseUrl}/free-books/${encodeURIComponent(bookId)}/pages/${encodeURIComponent(pageId)}/pdf?layout=${encodeURIComponent(layout)}`;
  }

  getPagePngUrl(bookId: string, pageId: string): string {
    return `${this.baseUrl}/free-books/${encodeURIComponent(bookId)}/pages/${encodeURIComponent(pageId)}/png`;
  }

  async downloadFile(url: string, fallbackFilename: string): Promise<void> {
    const response = await fetch(url, {
      method: 'GET',
      credentials: 'same-origin',
    });

    if (!response.ok) {
      const contentType = response.headers.get('content-type') ?? '';
      let message = `Impossibile scaricare il file (HTTP ${response.status}).`;
      if (contentType.toLowerCase().includes('application/json')) {
        const body = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        if (body?.error) message = body.error;
      }
      throw new FreeBooksApiError(message, response.status);
    }

    const blob = await response.blob();
    const filename = extractFilenameFromDisposition(
      response.headers.get('content-disposition'),
      fallbackFilename
    );
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
  }

  async listAdminBooks(idToken: string | null): Promise<FreeBookAdminDto[]> {
    const response = await fetch(`${this.baseUrl}/admin/free-books`, {
      method: 'GET',
      headers: buildAuthHeaders(idToken),
      credentials: 'same-origin',
    });
    const data = await readJsonOrThrow<AdminFreeBooksListResponse>(response);
    return data.books;
  }

  async listAdminSources(
    idToken: string | null
  ): Promise<AdminFreeBookSourcesResponse> {
    const response = await fetch(`${this.baseUrl}/admin/free-books/sources`, {
      method: 'GET',
      headers: buildAuthHeaders(idToken),
      credentials: 'same-origin',
    });
    return readJsonOrThrow<AdminFreeBookSourcesResponse>(response);
  }

  async createBook(
    input: CreateFreeBookRequest,
    idToken: string | null
  ): Promise<FreeBookAdminDto> {
    const response = await fetch(`${this.baseUrl}/admin/free-books`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...buildAuthHeaders(idToken),
      },
      credentials: 'same-origin',
      body: JSON.stringify(input),
    });
    const data = await readJsonOrThrow<{ book: FreeBookAdminDto }>(response);
    return data.book;
  }

  async updateBook(
    bookId: string,
    patch: UpdateFreeBookRequest,
    idToken: string | null
  ): Promise<FreeBookAdminDto> {
    const response = await fetch(
      `${this.baseUrl}/admin/free-books/${encodeURIComponent(bookId)}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...buildAuthHeaders(idToken),
        },
        credentials: 'same-origin',
        body: JSON.stringify(patch),
      }
    );
    const data = await readJsonOrThrow<{ book: FreeBookAdminDto }>(response);
    return data.book;
  }

  async deleteBook(bookId: string, idToken: string | null): Promise<void> {
    const response = await fetch(
      `${this.baseUrl}/admin/free-books/${encodeURIComponent(bookId)}`,
      {
        method: 'DELETE',
        headers: buildAuthHeaders(idToken),
        credentials: 'same-origin',
      }
    );
    await readJsonOrThrow<{ ok: boolean }>(response);
  }

  async transformPhoto(
    input: TransformFreeBookPhotoClientInput,
    idToken: string | null
  ): Promise<AdminTransformPhotoPreviewResponse> {
    let body: BodyInit;
    const headers: Record<string, string> = buildAuthHeaders(idToken);

    if (input.file) {
      const formData = new FormData();
      formData.append('photo', input.file);
      formData.append('mode', input.mode);
      if (input.themeId) formData.append('themeId', input.themeId);
      if (input.ageGroup) formData.append('ageGroup', input.ageGroup);
      if (input.providerId) formData.append('providerId', input.providerId);
      if (input.promptVersion) {
        formData.append('promptVersion', input.promptVersion);
      }
      body = formData;
    } else {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify({
        sourceId: input.sourceId,
        mode: input.mode,
        themeId: input.themeId,
        ageGroup: input.ageGroup,
        providerId: input.providerId,
        promptVersion: input.promptVersion,
      });
    }

    const response = await fetch(
      `${this.baseUrl}/admin/free-books/transform`,
      {
        method: 'POST',
        headers,
        credentials: 'same-origin',
        body,
      }
    );
    return readJsonOrThrow<AdminTransformPhotoPreviewResponse>(response);
  }

  async addPageToBook(
    bookId: string,
    input: AddFreeBookPageClientInput,
    idToken: string | null
  ): Promise<FreeBookAdminDto> {
    let body: BodyInit;
    const headers: Record<string, string> = buildAuthHeaders(idToken);

    if (input.drawingFile) {
      const formData = new FormData();
      formData.append('drawing', input.drawingFile);
      if (input.title) formData.append('title', input.title);
      if (input.mode) formData.append('mode', input.mode);
      if (input.themeId) formData.append('themeId', input.themeId);
      if (input.ageGroup) formData.append('ageGroup', input.ageGroup);
      if (input.setAsCover !== undefined) {
        formData.append('setAsCover', String(input.setAsCover));
      }
      body = formData;
    } else {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify({
        title: input.title,
        sourceId: input.sourceId,
        drawingDataUrl: input.drawingDataUrl,
        mode: input.mode,
        themeId: input.themeId,
        ageGroup: input.ageGroup,
        setAsCover: input.setAsCover,
      });
    }

    const response = await fetch(
      `${this.baseUrl}/admin/free-books/${encodeURIComponent(bookId)}/pages`,
      {
        method: 'POST',
        headers,
        credentials: 'same-origin',
        body,
      }
    );
    const data = await readJsonOrThrow<{ book: FreeBookAdminDto }>(response);
    return data.book;
  }

  async updatePage(
    bookId: string,
    pageId: string,
    patch: UpdateFreeBookPageRequest,
    idToken: string | null
  ): Promise<FreeBookAdminDto> {
    const response = await fetch(
      `${this.baseUrl}/admin/free-books/${encodeURIComponent(bookId)}/pages/${encodeURIComponent(pageId)}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...buildAuthHeaders(idToken),
        },
        credentials: 'same-origin',
        body: JSON.stringify(patch),
      }
    );
    const data = await readJsonOrThrow<{ book: FreeBookAdminDto }>(response);
    return data.book;
  }

  async deletePage(
    bookId: string,
    pageId: string,
    idToken: string | null
  ): Promise<FreeBookAdminDto> {
    const response = await fetch(
      `${this.baseUrl}/admin/free-books/${encodeURIComponent(bookId)}/pages/${encodeURIComponent(pageId)}`,
      {
        method: 'DELETE',
        headers: buildAuthHeaders(idToken),
        credentials: 'same-origin',
      }
    );
    const data = await readJsonOrThrow<{ book: FreeBookAdminDto }>(response);
    return data.book;
  }

  async listPublicLandingExamples(): Promise<LandingExamplePublicDto[]> {
    const response = await fetch(`${this.baseUrl}/free-books/examples`, {
      method: 'GET',
      credentials: 'same-origin',
    });
    const data =
      await readJsonOrThrow<PublicLandingExamplesListResponse>(response);
    return data.examples;
  }

  getLandingExampleAssetUrl(
    exampleId: string,
    slot: LandingExampleSlot,
    version?: number
  ): string {
    const base = `${this.baseUrl}/free-books/examples/${encodeURIComponent(exampleId)}/assets/${encodeURIComponent(slot)}`;
    return version ? `${base}?v=${encodeURIComponent(String(version))}` : base;
  }

  async listAdminLandingExamples(
    idToken: string | null
  ): Promise<LandingExampleAdminDto[]> {
    const response = await fetch(`${this.baseUrl}/admin/free-books/examples`, {
      method: 'GET',
      headers: buildAuthHeaders(idToken),
      credentials: 'same-origin',
    });
    const data =
      await readJsonOrThrow<AdminLandingExamplesListResponse>(response);
    return data.examples;
  }

  async createLandingExample(
    input: CreateLandingExampleClientInput,
    idToken: string | null
  ): Promise<LandingExampleAdminDto> {
    const headers: Record<string, string> = buildAuthHeaders(idToken);
    let body: BodyInit;

    if (input.photoFile || input.faithfulFile || input.creativeFile) {
      const formData = new FormData();
      if (input.title) formData.append('title', input.title);
      if (input.categoryLabel) {
        formData.append('categoryLabel', input.categoryLabel);
      }
      if (input.published !== undefined) {
        formData.append('published', String(input.published));
      }
      if (input.creativeThemeId) {
        formData.append('creativeThemeId', input.creativeThemeId);
      }
      if (input.photoFile) formData.append('photo', input.photoFile);
      else if (input.photoSourceId) {
        formData.append('photoSourceId', input.photoSourceId);
      } else if (input.photoDataUrl) {
        formData.append('photoDataUrl', input.photoDataUrl);
      }

      if (input.faithfulFile) formData.append('faithful', input.faithfulFile);
      else if (input.faithfulSourceId) {
        formData.append('faithfulSourceId', input.faithfulSourceId);
      } else if (input.faithfulDataUrl) {
        formData.append('faithfulDataUrl', input.faithfulDataUrl);
      }

      if (input.creativeFile) formData.append('creative', input.creativeFile);
      else if (input.creativeSourceId) {
        formData.append('creativeSourceId', input.creativeSourceId);
      } else if (input.creativeDataUrl) {
        formData.append('creativeDataUrl', input.creativeDataUrl);
      }

      body = formData;
    } else {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify({
        title: input.title,
        categoryLabel: input.categoryLabel,
        published: input.published,
        creativeThemeId: input.creativeThemeId,
        photoSourceId: input.photoSourceId,
        photoDataUrl: input.photoDataUrl,
        faithfulSourceId: input.faithfulSourceId,
        faithfulDataUrl: input.faithfulDataUrl,
        creativeSourceId: input.creativeSourceId,
        creativeDataUrl: input.creativeDataUrl,
      });
    }

    const response = await fetch(`${this.baseUrl}/admin/free-books/examples`, {
      method: 'POST',
      headers,
      credentials: 'same-origin',
      body,
    });
    const data = await readJsonOrThrow<{ example: LandingExampleAdminDto }>(
      response
    );
    return data.example;
  }

  async updateLandingExample(
    exampleId: string,
    patch: UpdateLandingExampleClientInput,
    idToken: string | null
  ): Promise<LandingExampleAdminDto> {
    const headers: Record<string, string> = buildAuthHeaders(idToken);
    let body: BodyInit;

    if (patch.photoFile || patch.faithfulFile || patch.creativeFile) {
      const formData = new FormData();
      if (patch.title !== undefined) formData.append('title', patch.title);
      if (patch.categoryLabel !== undefined) {
        formData.append('categoryLabel', patch.categoryLabel);
      }
      if (patch.published !== undefined) {
        formData.append('published', String(patch.published));
      }
      if (patch.sortOrder !== undefined) {
        formData.append('sortOrder', String(patch.sortOrder));
      }
      if (patch.creativeThemeId !== undefined) {
        formData.append(
          'creativeThemeId',
          patch.creativeThemeId === null ? 'null' : patch.creativeThemeId
        );
      }
      if (patch.photoFile) formData.append('photo', patch.photoFile);
      else if (patch.photoSourceId) {
        formData.append('photoSourceId', patch.photoSourceId);
      } else if (patch.photoDataUrl) {
        formData.append('photoDataUrl', patch.photoDataUrl);
      }

      if (patch.faithfulFile) formData.append('faithful', patch.faithfulFile);
      else if (patch.faithfulSourceId) {
        formData.append('faithfulSourceId', patch.faithfulSourceId);
      } else if (patch.faithfulDataUrl) {
        formData.append('faithfulDataUrl', patch.faithfulDataUrl);
      } else if (patch.clearFaithful !== undefined) {
        formData.append('clearFaithful', String(patch.clearFaithful));
      }

      if (patch.creativeFile) formData.append('creative', patch.creativeFile);
      else if (patch.creativeSourceId) {
        formData.append('creativeSourceId', patch.creativeSourceId);
      } else if (patch.creativeDataUrl) {
        formData.append('creativeDataUrl', patch.creativeDataUrl);
      } else if (patch.clearCreative !== undefined) {
        formData.append('clearCreative', String(patch.clearCreative));
      }

      body = formData;
    } else {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify({
        title: patch.title,
        categoryLabel: patch.categoryLabel,
        published: patch.published,
        sortOrder: patch.sortOrder,
        creativeThemeId: patch.creativeThemeId,
        photoSourceId: patch.photoSourceId,
        photoDataUrl: patch.photoDataUrl,
        faithfulSourceId: patch.faithfulSourceId,
        faithfulDataUrl: patch.faithfulDataUrl,
        clearFaithful: patch.clearFaithful,
        creativeSourceId: patch.creativeSourceId,
        creativeDataUrl: patch.creativeDataUrl,
        clearCreative: patch.clearCreative,
      });
    }

    const response = await fetch(
      `${this.baseUrl}/admin/free-books/examples/${encodeURIComponent(exampleId)}`,
      {
        method: 'PATCH',
        headers,
        credentials: 'same-origin',
        body,
      }
    );
    const data = await readJsonOrThrow<{ example: LandingExampleAdminDto }>(
      response
    );
    return data.example;
  }

  async deleteLandingExample(
    exampleId: string,
    idToken: string | null
  ): Promise<void> {
    const response = await fetch(
      `${this.baseUrl}/admin/free-books/examples/${encodeURIComponent(exampleId)}`,
      {
        method: 'DELETE',
        headers: buildAuthHeaders(idToken),
        credentials: 'same-origin',
      }
    );
    await readJsonOrThrow<{ ok: boolean }>(response);
  }
}
