import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import test from 'node:test';
import express from 'express';
import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import type {
  AiProviderRegistry,
  ColoringGenerationOutput,
  ColoringProvider,
} from '../backend/src/modules/ai-providers/index.ts';
import type { AuthTokenVerifier } from '../backend/src/modules/auth/index.ts';
import { parseServerConfig } from '../backend/src/modules/config/index.ts';
import {
  DefaultFreeBooksService,
  InMemoryFreeBookStore,
} from '../backend/src/modules/free-books/index.ts';
import { BufferImageValidator } from '../backend/src/modules/media-validation/index.ts';
import { SharpPdfLibGenerator } from '../backend/src/modules/print-pdf/index.ts';
import { FilesystemPromptRepository } from '../backend/src/modules/prompts/index.ts';
import {
  createAdminFreeBooksRouter,
  createPublicFreeBooksRouter,
} from '../backend/src/routes/freeBooksRoutes.ts';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const EXAMPLES_DIR = path.join(
  ROOT_DIR,
  'web-app',
  'src',
  'assets',
  'images',
  'examples'
);

async function makeValidBwDrawingDataUrl(): Promise<string> {
  const pngBuf = await sharp({
    create: {
      width: 600,
      height: 800,
      channels: 3,
      background: { r: 255, g: 255, b: 255 },
    },
  })
    .png()
    .toBuffer();
  return `data:image/png;base64,${pngBuf.toString('base64')}`;
}

test('SharpPdfLibGenerator.generateBookPdf builds a multi-page 300 DPI A4 PDF', async () => {
  const generator = new SharpPdfLibGenerator();
  const sampleDataUrl = await makeValidBwDrawingDataUrl();
  const result = await generator.generateBookPdf({
    pagesDataUrls: [sampleDataUrl, sampleDataUrl, sampleDataUrl, sampleDataUrl],
    bookTitle: 'Disegni free a tema misto',
    filenameSlug: 'disegni-free-a-tema-misto',
  });

  assert.equal(result.pageCount, 4);
  assert.equal(result.filename, 'coloraricordi-disegni-free-a-tema-misto.pdf');
  assert.equal(result.pdfBuffer.subarray(0, 5).toString('ascii'), '%PDF-');

  const loaded = await PDFDocument.load(result.pdfBuffer);
  assert.equal(loaded.getPageCount(), 4);
});

test('DefaultFreeBooksService seeds mixed book once, allows public downloads without invite, and supports Admin curation & AI transformation', async () => {
  const store = new InMemoryFreeBookStore();
  const printPdf = new SharpPdfLibGenerator();
  const sampleDrawingUrl = await makeValidBwDrawingDataUrl();

  const mockProvider: ColoringProvider = {
    id: 'gemini',
    label: 'Mock Gemini',
    isConfigured: () => true,
    getStatus: (isDefault) => ({
      id: 'gemini',
      label: 'Mock Gemini',
      model: 'gemini-nano-banana-2.1',
      configured: true,
      isDefault,
      tierLabel: 'Mock',
    }),
    async generateColoringPage(input): Promise<ColoringGenerationOutput> {
      return {
        provider: 'gemini',
        model: 'gemini-nano-banana-2.1',
        promptVersion: input.promptVersionOverride ?? 'v4',
        outputFormat: 'raster',
        imageDataUrl: sampleDrawingUrl,
        sceneSummary: `Generated ${input.mode} ${input.themeId ?? ''}`.trim(),
        latencyMs: 25,
        usage: {
          inputTokens: 120,
          cachedInputTokens: 0,
          textOutputTokens: 0,
          imageOutputTokens: 1120,
          estimatedCostUsd: 0.0338,
          projectedBook16CostUsd: 0.5408,
          isFreeTier: false,
        },
      };
    },
  };

  const mockRegistry: AiProviderRegistry = {
    getProvider: () => mockProvider,
    listStatuses: () => [mockProvider.getStatus(true)],
  };

  const service = new DefaultFreeBooksService({
    store,
    printPdf,
    mediaValidator: new BufferImageValidator(),
    providers: mockRegistry,
    prompts: new FilesystemPromptRepository(parseServerConfig({}, [])),
    examplesDir: EXAMPLES_DIR,
    now: () => 1_795_800_000_000,
  });

  const mockAuth: AuthTokenVerifier = {
    async verifyOptionalRequest(req) {
      const auth = req.headers.authorization ?? '';
      if (auth === 'Bearer admin-token') {
        return {
          authenticated: true,
          isAdmin: true,
          hasAdminClaim: true,
          uid: 'admin-1',
          email: 'admin@coloraricordi.it',
        };
      }
      return {
        authenticated: false,
        isAdmin: false,
        hasAdminClaim: false,
      };
    },
  };

  const app = express();
  app.use(express.json({ limit: '12mb' }));
  app.use(
    '/api/free-books',
    createPublicFreeBooksRouter({ freeBooks: service })
  );
  app.use(
    '/api/admin/free-books',
    createAdminFreeBooksRouter({ freeBooks: service, auth: mockAuth })
  );

  const server = app.listen(0);
  const port = (server.address() as AddressInfo).port;
  const base = `http://127.0.0.1:${port}/api`;

  try {
    // 1. Public list auto-seeds "Disegni free a tema misto" with 4 pages & zero beta cookies
    const pubListRes = await fetch(`${base}/free-books`);
    assert.equal(pubListRes.status, 200);
    const pubList = (await pubListRes.json()) as {
      books: Array<{
        id: string;
        title: string;
        pages: Array<{ id: string; title: string }>;
      }>;
    };
    assert.equal(pubList.books.length, 1);
    const seededBook = pubList.books[0];
    assert.equal(seededBook.title, 'Disegni free a tema misto');
    assert.equal(seededBook.pages.length, 4);

    // 2. Public downloads: full 4-page book PDF, single page 2-up PDF, single page PNG
    const bookPdfRes = await fetch(`${base}/free-books/${seededBook.id}/pdf`);
    assert.equal(bookPdfRes.status, 200);
    assert.equal(bookPdfRes.headers.get('content-type'), 'application/pdf');
    const bookPdfBuf = Buffer.from(await bookPdfRes.arrayBuffer());
    const parsedPdf = await PDFDocument.load(bookPdfBuf);
    assert.equal(parsedPdf.getPageCount(), 4);

    const firstPageId = seededBook.pages[0].id;
    const pagePdfRes = await fetch(
      `${base}/free-books/${seededBook.id}/pages/${firstPageId}/pdf?layout=2-up`
    );
    assert.equal(pagePdfRes.status, 200);
    const pagePngRes = await fetch(
      `${base}/free-books/${seededBook.id}/pages/${firstPageId}/png`
    );
    assert.equal(pagePngRes.status, 200);
    const pngBuf = Buffer.from(await pagePngRes.arrayBuffer());
    assert.deepEqual(
      pngBuf.subarray(0, 4),
      Buffer.from([0x89, 0x50, 0x4e, 0x47])
    );

    // 3. Admin routes block non-admins with 403
    const deniedRes = await fetch(`${base}/admin/free-books`);
    assert.equal(deniedRes.status, 403);

    // 4. Admin creates a draft book, transforms an example photo via AI, and adds pages
    const createRes = await fetch(`${base}/admin/free-books`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer admin-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: 'Dinosauri gratis',
        description: '4 dinosauri amichevoli',
        accentTone: 'mint',
        published: false,
      }),
    });
    assert.equal(createRes.status, 201);
    const createdJson = (await createRes.json()) as {
      book: { id: string; published: boolean };
    };
    const dinoBookId = createdJson.book.id;
    assert.equal(createdJson.book.published, false);

    // Unpublished book is not visible in public list or book PDF endpoint
    const stillHiddenPdf = await fetch(`${base}/free-books/${dinoBookId}/pdf`);
    assert.equal(stillHiddenPdf.status, 404);

    // Transform bundled example photo via mock AI provider
    const transformRes = await fetch(`${base}/admin/free-books/transform`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer admin-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sourceId: 'example_photo::cute-cat-photo.jpg',
        mode: 'creativa',
        themeId: 'dinosauri',
        ageGroup: '3-4',
      }),
    });
    assert.equal(transformRes.status, 200);
    const transformed = (await transformRes.json()) as {
      drawingDataUrl: string;
      mode: string;
      themeId: string;
    };
    assert.equal(transformed.mode, 'creativa');
    assert.equal(transformed.themeId, 'dinosauri');

    // Add transformed drawing + ready example drawing, then publish
    const addPage1Res = await fetch(`${base}/admin/free-books/${dinoBookId}/pages`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer admin-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: 'Gattino tra i dinosauri',
        drawingDataUrl: transformed.drawingDataUrl,
        mode: 'creativa',
        themeId: 'dinosauri',
        ageGroup: '3-4',
        setAsCover: true,
      }),
    });
    assert.equal(addPage1Res.status, 201);

    const addPage2Res = await fetch(`${base}/admin/free-books/${dinoBookId}/pages`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer admin-token',
        'Content-Type': 'application/json',
      },
      // Title is optional: the simplified Admin UI sends none.
      body: JSON.stringify({
        sourceId: 'example_drawing::toddler-playing-creative.webp',
      }),
    });
    assert.equal(addPage2Res.status, 201);
    const addPage2Json = (await addPage2Res.json()) as {
      book: { pages: Array<{ title: string }> };
    };
    assert.equal(addPage2Json.book.pages[1].title, 'Disegno da colorare');

    const publishRes = await fetch(`${base}/admin/free-books/${dinoBookId}`, {
      method: 'PATCH',
      headers: {
        Authorization: 'Bearer admin-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ published: true }),
    });
    assert.equal(publishRes.status, 200);

    const pubList2Res = await fetch(`${base}/free-books`);
    const pubList2 = (await pubList2Res.json()) as {
      books: Array<{ id: string; title: string; pages: unknown[] }>;
    };
    assert.equal(pubList2.books.length, 2);
    assert.equal(pubList2.books[1].title, 'Dinosauri gratis');
    assert.equal(pubList2.books[1].pages.length, 2);

    // 5. Deleting a book does NOT trigger re-seeding
    const delSeedRes = await fetch(`${base}/admin/free-books/${seededBook.id}`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer admin-token' },
    });
    assert.equal(delSeedRes.status, 200);
    const afterDelList = (await (
      await fetch(`${base}/free-books`)
    ).json()) as { books: Array<{ id: string }> };
    assert.equal(afterDelList.books.length, 1);
    assert.equal(afterDelList.books[0].id, dinoBookId);

    // 6. Landing Examples: auto-seeds 6 examples, serves WebP assets, supports Admin CRUD & single-drawing updates
    const pubExRes = await fetch(`${base}/free-books/examples`);
    assert.equal(pubExRes.status, 200);
    const pubExJson = (await pubExRes.json()) as {
      examples: Array<{
        id: string;
        slug: string;
        title: string;
        hasFaithful: boolean;
        hasCreative: boolean;
      }>;
    };
    assert.equal(pubExJson.examples.length, 6);
    assert.equal(pubExJson.examples[0].slug, 'cute-cat');
    assert.equal(pubExJson.examples[0].hasFaithful, true);
    assert.equal(pubExJson.examples[0].hasCreative, true);

    const photoAssetRes = await fetch(
      `${base}/free-books/examples/${pubExJson.examples[0].id}/assets/photo?v=1`
    );
    assert.equal(photoAssetRes.status, 200);
    assert.equal(photoAssetRes.headers.get('content-type'), 'image/webp');
    const photoAssetBuf = Buffer.from(await photoAssetRes.arrayBuffer());
    assert.equal(
      photoAssetBuf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        photoAssetBuf.subarray(8, 12).toString('ascii') === 'WEBP',
      true
    );

    // Admin sources returns pairedPhotoSourceId and suggestedCategory on bundled examples
    const sourcesRes = await fetch(`${base}/admin/free-books/sources`, {
      headers: { Authorization: 'Bearer admin-token' },
    });
    assert.equal(sourcesRes.status, 200);
    const sourcesJson = (await sourcesRes.json()) as {
      readyDrawings: Array<{
        sourceId: string;
        pairedPhotoSourceId?: string;
        suggestedCategory?: string;
      }>;
    };
    const catExampleDrawing = sourcesJson.readyDrawings.find(
      (item) => item.sourceId === 'example_drawing::cute-cat-creative.webp'
    );
    assert.ok(catExampleDrawing);
    assert.equal(
      catExampleDrawing.pairedPhotoSourceId,
      'example_photo::cute-cat-photo.jpg'
    );
    assert.equal(catExampleDrawing.suggestedCategory, 'Animali');

    // Create a new single-drawing landing example (requires original photo)
    const missingPhotoEx = await fetch(`${base}/admin/free-books/examples`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer admin-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: 'Senza foto',
        categoryLabel: 'Animali',
        creativeSourceId: 'example_drawing::cute-cat-creative.webp',
      }),
    });
    assert.equal(missingPhotoEx.status, 400);

    const createExRes = await fetch(`${base}/admin/free-books/examples`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer admin-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: 'Gattino personalizzato',
        categoryLabel: 'Animali',
        creativeThemeId: 'dinosauri',
        photoSourceId: 'example_photo::cute-cat-photo.jpg',
        creativeDataUrl: transformed.drawingDataUrl,
        published: true,
      }),
    });
    assert.equal(createExRes.status, 201);
    const createdExJson = (await createExRes.json()) as {
      example: {
        id: string;
        hasFaithful: boolean;
        hasCreative: boolean;
        bundledPhotoSlug: string | null;
      };
    };
    assert.equal(createdExJson.example.hasFaithful, false);
    assert.equal(createdExJson.example.hasCreative, true);
    assert.equal(createdExJson.example.bundledPhotoSlug, null);

    // Title and category are optional (tagless 1-click publish from Admin)
    const taglessExRes = await fetch(`${base}/admin/free-books/examples`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer admin-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        photoSourceId: 'example_photo::cute-cat-photo.jpg',
        faithfulSourceId: 'example_drawing::cute-cat-faithful.webp',
      }),
    });
    assert.equal(taglessExRes.status, 201);
    const taglessExJson = (await taglessExRes.json()) as {
      example: { id: string; title: string; categoryLabel: string };
    };
    assert.equal(taglessExJson.example.title, 'Esempio');
    assert.equal(taglessExJson.example.categoryLabel, 'Animali');

    // Public list now includes the 2 custom examples
    const pubEx2Json = (await (
      await fetch(`${base}/free-books/examples`)
    ).json()) as { examples: Array<{ id: string }> };
    assert.equal(pubEx2Json.examples.length, 8);

    // Removing the only drawing slot is rejected
    const clearOnlyDrawing = await fetch(
      `${base}/admin/free-books/examples/${createdExJson.example.id}`,
      {
        method: 'PATCH',
        headers: {
          Authorization: 'Bearer admin-token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ clearCreative: true }),
      }
    );
    assert.equal(clearOnlyDrawing.status, 400);

    // Deleting seeded examples works without re-seeding
    const delExRes = await fetch(
      `${base}/admin/free-books/examples/${pubExJson.examples[0].id}`,
      {
        method: 'DELETE',
        headers: { Authorization: 'Bearer admin-token' },
      }
    );
    assert.equal(delExRes.status, 200);
    const pubEx3Json = (await (
      await fetch(`${base}/free-books/examples`)
    ).json()) as { examples: Array<{ id: string }> };
    assert.equal(pubEx3Json.examples.length, 7);
    assert.equal(
      pubEx3Json.examples.some((e) => e.id === pubExJson.examples[0].id),
      false
    );
  } finally {
    server.close();
  }
});
