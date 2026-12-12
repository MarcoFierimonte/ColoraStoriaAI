import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import test from 'node:test';
import express from 'express';
import sharp from 'sharp';
import type {
  AiProviderRegistry,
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
  BEFORE_AFTER_DRAWING_BOX,
  DEFAULT_SOCIAL_COPY_MODEL,
  DefaultSocialPostsService,
  GeminiSocialCopyGenerator,
  InMemorySocialPostStore,
  SharpSocialPinComposer,
  SocialPostsError,
  buildFallbackSocialCopy,
  escapeSvgXml,
} from '../backend/src/modules/social-posts/index.ts';
import { createAdminSocialPostsRouter } from '../backend/src/routes/socialPostsRoutes.ts';
import {
  PINTEREST_PIN_HEIGHT,
  PINTEREST_PIN_WIDTH,
  PINTEREST_SEO_BOARDS,
  SOCIAL_SEO_DESCRIPTION_MAX_LENGTH,
  SOCIAL_SEO_TITLE_MAX_LENGTH,
} from '../shared/config/index.ts';
import type {
  AdminSocialPostDetailResponse,
  AdminSocialPostsListResponse,
  AdminSocialSourcesResponse,
  GenerateSocialCopyResponse,
} from '../shared/types/index.ts';
import {
  ADMIN_TABS,
  parseAdminTabFromSearch,
} from '../web-app/src/config/adminRoutes.ts';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const EXAMPLES_DIR = path.join(
  ROOT_DIR,
  'web-app',
  'src',
  'assets',
  'images',
  'examples'
);

async function makeSamplePngBuffer(
  width = 600,
  height = 800,
  rgb = { r: 255, g: 255, b: 255 }
): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: rgb,
    },
  })
    .png()
    .toBuffer();
}

async function makeSampleJpegBuffer(
  width = 800,
  height = 600,
  rgb = { r: 190, g: 145, b: 110 }
): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: rgb,
    },
  })
    .jpeg({ quality: 85 })
    .toBuffer();
}

function decodeDataUrlToBuffer(dataUrl: string): Buffer {
  const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
  assert.ok(match, 'Expected valid base64 data URL');
  return Buffer.from(match[2], 'base64');
}

test('SharpSocialPinComposer composes 1000x1500 Pins for before_after and free_drawing, escapes XML, and fits Firestore cap', async () => {
  const composer = new SharpSocialPinComposer();
  const photoBuf = await makeSampleJpegBuffer();
  const drawingBuf = await makeSamplePngBuffer();

  assert.equal(
    escapeSvgXml('Gatto <Test> & "Amici" \'1\'\n\t'),
    'Gatto &lt;Test&gt; &amp; &quot;Amici&quot; &apos;1&apos;'
  );

  // 1. before_after requires photoBuffer
  await assert.rejects(
    () =>
      composer.composePinterestPin({
        kind: 'before_after',
        overlayHeadline: 'Test senza foto',
        drawingBuffer: drawingBuf,
        brandDomain: 'coloraricordi.it',
      }),
    (err: unknown) => err instanceof SocialPostsError && err.statusCode === 400
  );

  // 2. before_after with XML special characters in headline produces 1000x1500
  const beforeAfter = await composer.composePinterestPin({
    kind: 'before_after',
    overlayHeadline: 'Gattino <Carino> & "Magico" \'A4\'',
    drawingBuffer: drawingBuf,
    photoBuffer: photoBuf,
    brandDomain: 'coloraricordi.it',
  });
  assert.equal(beforeAfter.pinWidth, PINTEREST_PIN_WIDTH);
  assert.equal(beforeAfter.pinHeight, PINTEREST_PIN_HEIGHT);
  assert.ok(
    beforeAfter.pinDataUrl.length < 900_000,
    `Pin dataUrl must fit safely below Firestore 1MB limit, got ${beforeAfter.pinDataUrl.length}`
  );

  const baMeta = await sharp(decodeDataUrlToBuffer(beforeAfter.pinDataUrl)).metadata();
  assert.equal(baMeta.width, 1000);
  assert.equal(baMeta.height, 1500);

  const baPreviewMeta = await sharp(
    decodeDataUrlToBuffer(beforeAfter.previewDataUrl)
  ).metadata();
  assert.equal(baPreviewMeta.format, 'webp');
  assert.equal(baPreviewMeta.width, 500);
  assert.equal(baPreviewMeta.height, 750);

  // 3. free_drawing without photoBuffer produces 1000x1500
  const freeDrawing = await composer.composePinterestPin({
    kind: 'free_drawing',
    overlayHeadline: 'Unicorno gratis da colorare A4',
    drawingBuffer: drawingBuf,
    brandDomain: 'coloraricordi.it',
  });
  assert.equal(freeDrawing.pinWidth, 1000);
  assert.equal(freeDrawing.pinHeight, 1500);
  const fdMeta = await sharp(decodeDataUrlToBuffer(freeDrawing.pinDataUrl)).metadata();
  assert.equal(fdMeta.width, 1000);
  assert.equal(fdMeta.height, 1500);

  // 4. before_after drawing box matches vertical A4 portrait aspect ratio and fills sheet sides
  assert.ok(
    BEFORE_AFTER_DRAWING_BOX.height > BEFORE_AFTER_DRAWING_BOX.width,
    'Expected vertical portrait box for before_after drawing'
  );
  const drawingAspect =
    BEFORE_AFTER_DRAWING_BOX.width / BEFORE_AFTER_DRAWING_BOX.height;
  assert.ok(
    drawingAspect >= 0.68 && drawingAspect <= 0.78,
    `Expected portrait A4 aspect ratio near 0.74, got ${drawingAspect.toFixed(3)}`
  );

  const grayPortraitDrawing = await makeSamplePngBuffer(600, 800, {
    r: 60,
    g: 60,
    b: 60,
  });
  const portraitPin = await composer.composePinterestPin({
    kind: 'before_after',
    overlayHeadline: 'Gattino portrait A4',
    drawingBuffer: grayPortraitDrawing,
    photoBuffer: photoBuf,
    brandDomain: 'coloraricordi.it',
  });
  const { data: rawPixels, info: rawInfo } = await sharp(
    decodeDataUrlToBuffer(portraitPin.pinDataUrl)
  )
    .raw()
    .toBuffer({ resolveWithObject: true });

  const leftEdgeX = BEFORE_AFTER_DRAWING_BOX.left + 20;
  const rightEdgeX =
    BEFORE_AFTER_DRAWING_BOX.left + BEFORE_AFTER_DRAWING_BOX.width - 20;
  const sampleY = 1000;
  const leftRed = rawPixels[(sampleY * rawInfo.width + leftEdgeX) * rawInfo.channels];
  const rightRed =
    rawPixels[(sampleY * rawInfo.width + rightEdgeX) * rawInfo.channels];
  assert.ok(
    leftRed < 180 && rightRed < 180,
    `Expected portrait drawing to fill A4 box without wide white sidebars (leftR=${leftRed}, rightR=${rightRed})`
  );
});

test('GeminiSocialCopyGenerator uses deterministic offline fallback without API key, uses gemini-3.1-flash-lite when configured, and falls back on error', async () => {
  // 1. Offline fallback
  const offlineGenerator = new GeminiSocialCopyGenerator({ apiKey: '' });
  const baCopy = await offlineGenerator.generatePinterestCopy({
    kind: 'before_after',
    subjectTitle: 'Gattino',
    destinationUrl: 'https://coloraricordi.it/#crea',
    categoryLabel: 'Animali',
    mode: 'creativa',
    themeId: 'unicorni',
  });
  assert.equal(baCopy.copySource, 'fallback');
  assert.equal(baCopy.model, null);
  assert.ok(baCopy.seoTitle.length > 0 && baCopy.seoTitle.length <= SOCIAL_SEO_TITLE_MAX_LENGTH);
  assert.ok(
    baCopy.seoDescription.length > 0 &&
      baCopy.seoDescription.length <= SOCIAL_SEO_DESCRIPTION_MAX_LENGTH
  );
  assert.equal(baCopy.suggestedBoard, PINTEREST_SEO_BOARDS[1]);

  const fdCopy = buildFallbackSocialCopy({
    kind: 'free_drawing',
    subjectTitle: 'Cagnolino',
    destinationUrl: 'https://coloraricordi.it/#libri-gratuiti',
    categoryLabel: 'Animali',
    bookTitle: 'Disegni free a tema misto',
  });
  assert.equal(fdCopy.copySource, 'fallback');
  assert.equal(fdCopy.suggestedBoard, PINTEREST_SEO_BOARDS[2]);
  assert.notEqual(baCopy.seoTitle, fdCopy.seoTitle);

  // 2. Mocked Gemini API with gemini-3.1-flash-lite
  let capturedModel = '';
  const mockGenerator = new GeminiSocialCopyGenerator({
    apiKey: 'test-key',
    createClient: () =>
      ({
        models: {
          generateContent: async (args: { model: string }) => {
            capturedModel = args.model;
            return {
              text: JSON.stringify({
                overlayHeadline: 'Da foto a disegno: Gattino',
                seoTitle: 'Gattino da colorare A4 da foto reale',
                seoDescription:
                  'Trasforma la foto del tuo gatto in una pagina da colorare A4 nitida su ColoraRicordi.',
                suggestedBoard: 'Foto trasformate in disegni da colorare',
                keywords: ['gattino da colorare', 'foto in disegno', 'a4 pdf'],
              }),
            };
          },
        },
      }) as never,
  });

  const geminiResult = await mockGenerator.generatePinterestCopy({
    kind: 'before_after',
    subjectTitle: 'Gattino',
    destinationUrl: 'https://coloraricordi.it/#crea',
  });
  assert.equal(capturedModel, DEFAULT_SOCIAL_COPY_MODEL);
  assert.equal(capturedModel, 'gemini-3.1-flash-lite');
  assert.equal(geminiResult.copySource, 'gemini');
  assert.equal(geminiResult.model, 'gemini-3.1-flash-lite');
  assert.equal(geminiResult.seoTitle, 'Gattino da colorare A4 da foto reale');

  // 3. Runtime error from Gemini gracefully falls back without throwing
  const failingGenerator = new GeminiSocialCopyGenerator({
    apiKey: 'test-key',
    createClient: () =>
      ({
        models: {
          generateContent: async () => {
            throw new Error('Quota exceeded');
          },
        },
      }) as never,
  });

  const rescued = await failingGenerator.generatePinterestCopy({
    kind: 'free_drawing',
    subjectTitle: 'Trenino',
    destinationUrl: 'https://coloraricordi.it/#libri-gratuiti',
  });
  assert.equal(rescued.copySource, 'fallback');
  assert.equal(rescued.model, null);
  assert.ok(rescued.seoTitle.includes('Trenino'));
});

test('Admin /api/admin/social-posts routes enforce auth & privacy, compose 1000x1500 Pins, update status, and clean up on delete', async () => {
  const freeBookStore = new InMemoryFreeBookStore();
  const dummyProvider: ColoringProvider = {
    id: 'gemini',
    label: 'Mock',
    isConfigured: () => true,
    getStatus: (isDefault) => ({
      id: 'gemini',
      label: 'Mock',
      model: 'gemini-nano-banana-2.1',
      configured: true,
      isDefault,
      tierLabel: 'Mock',
    }),
    async generateColoringPage() {
      throw new Error('Not needed in social tests');
    },
  };
  const dummyRegistry: AiProviderRegistry = {
    getProvider: () => dummyProvider,
    listStatuses: () => [dummyProvider.getStatus(true)],
  };

  const freeBooksService = new DefaultFreeBooksService({
    store: freeBookStore,
    printPdf: new SharpPdfLibGenerator(),
    mediaValidator: new BufferImageValidator(),
    providers: dummyRegistry,
    prompts: new FilesystemPromptRepository(parseServerConfig({}, [])),
    examplesDir: EXAMPLES_DIR,
  });

  let nowMs = 1_796_000_000_000;
  const socialStore = new InMemorySocialPostStore();
  const socialService = new DefaultSocialPostsService({
    store: socialStore,
    composer: new SharpSocialPinComposer(),
    copyGenerator: new GeminiSocialCopyGenerator({ apiKey: '' }),
    freeBooks: freeBooksService,
    mediaValidator: new BufferImageValidator(),
    appBaseUrl: 'https://coloraricordi.it',
    now: () => {
      nowMs += 1000;
      return nowMs;
    },
  });

  let authMode: 'anon' | 'non_admin' | 'admin' = 'anon';
  const mockAuth: AuthTokenVerifier = {
    async verifyOptionalRequest() {
      if (authMode === 'anon') {
        return { authenticated: false, isAdmin: false, hasAdminClaim: false };
      }
      if (authMode === 'non_admin') {
        return {
          authenticated: true,
          isAdmin: false,
          hasAdminClaim: false,
          uid: 'user-1',
          email: 'user@example.com',
        };
      }
      return {
        authenticated: true,
        isAdmin: true,
        hasAdminClaim: true,
        uid: 'admin-1',
        email: 'admin@coloraricordi.it',
      };
    },
  };

  const app = express();
  app.use(express.json({ limit: '12mb' }));
  app.use(
    '/api/admin/social-posts',
    createAdminSocialPostsRouter({ socialPosts: socialService, auth: mockAuth })
  );

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const port = (server.address() as AddressInfo).port;
    const base = `http://127.0.0.1:${port}/api/admin/social-posts`;

    // 1. Auth gates: 401 when unauthenticated, 403 when non-admin
    const unauthRes = await fetch(base);
    assert.equal(unauthRes.status, 401);

    authMode = 'non_admin';
    const nonAdminRes = await fetch(`${base}/sources`);
    assert.equal(nonAdminRes.status, 403);

    // 2. Admin lists sources
    authMode = 'admin';
    const sourcesRes = await fetch(`${base}/sources`);
    assert.equal(sourcesRes.status, 200);
    const sources = (await sourcesRes.json()) as AdminSocialSourcesResponse;
    assert.ok(sources.landingExamples.length > 0);
    assert.ok(sources.freeBookPages.length > 0);
    assert.ok(sources.readyDrawings.length > 0);
    assert.equal(sources.defaultBaseUrl, 'https://coloraricordi.it');

    const catSource = sources.landingExamples.find(
      (item) => item.sourceId === 'landing_example::example_cute_cat::creative'
    );
    assert.ok(catSource, 'Expected bundled cute-cat creative landing example');

    // 3. Missing privacyConfirmed is rejected with 400
    const noPrivacyRes = await fetch(base, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'before_after',
        sourceKind: 'landing_example',
        sourceId: catSource.sourceId,
        privacyConfirmed: false,
      }),
    });
    assert.equal(noPrivacyRes.status, 400);

    // 4. Create before_after Pin from landing example -> /#crea
    const createBaRes = await fetch(base, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'before_after',
        sourceKind: 'landing_example',
        sourceId: catSource.sourceId,
        subjectTitle: 'Gattino e unicorno',
        privacyConfirmed: true,
      }),
    });
    assert.equal(createBaRes.status, 201);
    const createdBa = (
      (await createBaRes.json()) as AdminSocialPostDetailResponse
    ).post;
    assert.equal(createdBa.kind, 'before_after');
    assert.equal(createdBa.status, 'ready');
    assert.equal(
      createdBa.destinationUrl,
      'https://coloraricordi.it/?utm_source=pinterest&utm_medium=social&utm_campaign=prima-dopo#crea'
    );
    assert.equal(createdBa.pinWidth, 1000);
    assert.equal(createdBa.pinHeight, 1500);
    assert.ok(createdBa.previewDataUrl?.startsWith('data:image/webp;base64,'));

    // 5. Downloadable Pin image has exact 1000x1500 dimensions and attachment header
    const pinImgRes = await fetch(`${base}/${createdBa.id}/pin-image`);
    assert.equal(pinImgRes.status, 200);
    assert.match(
      pinImgRes.headers.get('content-disposition') ?? '',
      /^attachment;\s*filename="/
    );
    const pinImgBuf = Buffer.from(await pinImgRes.arrayBuffer());
    const pinImgMeta = await sharp(pinImgBuf).metadata();
    assert.equal(pinImgMeta.width, 1000);
    assert.equal(pinImgMeta.height, 1500);

    // 6. Create free_drawing Pin from free book page -> /#libri-gratuiti
    const firstBookPage = sources.freeBookPages[0];
    const createFdRes = await fetch(base, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'free_drawing',
        sourceKind: 'free_book_page',
        sourceId: firstBookPage.sourceId,
        privacyConfirmed: true,
      }),
    });
    assert.equal(createFdRes.status, 201);
    const createdFd = (
      (await createFdRes.json()) as AdminSocialPostDetailResponse
    ).post;
    assert.equal(createdFd.kind, 'free_drawing');
    assert.equal(
      createdFd.destinationUrl,
      'https://coloraricordi.it/?utm_source=pinterest&utm_medium=social&utm_campaign=disegni-gratis#libri-gratuiti'
    );

    // 7. Create custom_upload via multipart/form-data
    const uploadPhoto = await makeSampleJpegBuffer();
    const uploadDrawing = await makeSamplePngBuffer();
    const formData = new FormData();
    formData.append('kind', 'before_after');
    formData.append('sourceKind', 'custom_upload');
    formData.append('subjectTitle', 'Cane felice');
    formData.append('privacyConfirmed', 'true');
    formData.append(
      'photo',
      new Blob([new Uint8Array(uploadPhoto)], { type: 'image/jpeg' }),
      'dog.jpg'
    );
    formData.append(
      'drawing',
      new Blob([new Uint8Array(uploadDrawing)], { type: 'image/png' }),
      'dog-bw.png'
    );
    const uploadRes = await fetch(base, { method: 'POST', body: formData });
    assert.equal(uploadRes.status, 201);
    const uploadedPost = (
      (await uploadRes.json()) as AdminSocialPostDetailResponse
    ).post;
    assert.equal(uploadedPost.sourceKind, 'custom_upload');
    assert.equal(
      uploadedPost.destinationUrl,
      'https://coloraricordi.it/?utm_source=pinterest&utm_medium=social&utm_campaign=prima-dopo#crea'
    );

    // 8. PATCH updates SEO fields, recomposes Pin when overlayHeadline changes, and marks published
    const patchRes = await fetch(`${base}/${createdBa.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        overlayHeadline: 'Nuovo titolo sul Pin',
        seoTitle: 'Titolo SEO modificato manualmente',
        status: 'published',
        publishedUrl: 'https://www.pinterest.com/pin/123456789/',
      }),
    });
    assert.equal(patchRes.status, 200);
    const patched = (
      (await patchRes.json()) as AdminSocialPostDetailResponse
    ).post;
    assert.equal(patched.status, 'published');
    assert.ok(typeof patched.publishedAtMs === 'number' && patched.publishedAtMs > 0);
    assert.equal(
      patched.publishedUrl,
      'https://www.pinterest.com/pin/123456789/'
    );
    assert.equal(patched.overlayHeadline, 'Nuovo titolo sul Pin');

    // 8b. PATCH with recomposePin: true recomposes without changing overlayHeadline
    const recomposeRes = await fetch(`${base}/${createdBa.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recomposePin: true }),
    });
    assert.equal(recomposeRes.status, 200);
    const recomposed = (
      (await recomposeRes.json()) as AdminSocialPostDetailResponse
    ).post;
    assert.equal(recomposed.overlayHeadline, 'Nuovo titolo sul Pin');
    assert.equal(recomposed.pinWidth, 1000);
    assert.equal(recomposed.pinHeight, 1500);

    // Filter by status=published returns only the published post
    const pubListRes = await fetch(`${base}?status=published`);
    assert.equal(pubListRes.status, 200);
    const pubList = (
      (await pubListRes.json()) as AdminSocialPostsListResponse
    ).posts;
    assert.equal(pubList.length, 1);
    assert.equal(pubList[0].id, createdBa.id);

    // 9. Regenerate SEO copy
    const regenRes = await fetch(`${base}/${createdFd.id}/regenerate-copy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customNotes: 'Speciale Pasqua',
        updateOverlay: true,
      }),
    });
    assert.equal(regenRes.status, 200);
    const regenJson = (await regenRes.json()) as GenerateSocialCopyResponse;
    assert.ok(regenJson.seoDescription.includes('Pasqua'));

    // 10. Delete removes post & assets
    const delRes = await fetch(`${base}/${uploadedPost.id}`, {
      method: 'DELETE',
    });
    assert.equal(delRes.status, 200);
    const getDeletedRes = await fetch(`${base}/${uploadedPost.id}`);
    assert.equal(getDeletedRes.status, 404);
    const imgDeletedRes = await fetch(`${base}/${uploadedPost.id}/pin-image`);
    assert.equal(imgDeletedRes.status, 404);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('SOCIAL_POSTS_STORE env config, adminRoutes ?tab=social, firestore.rules, and blueprint stay aligned', () => {
  const devCfg = parseServerConfig({ NODE_ENV: 'development' }, []);
  assert.equal(devCfg.socialPostsStoreMode, 'memory');

  const prodCfg = parseServerConfig({ NODE_ENV: 'production' }, []);
  assert.equal(prodCfg.socialPostsStoreMode, 'firestore');

  const overrideCfg = parseServerConfig(
    { NODE_ENV: 'production', SOCIAL_POSTS_STORE: 'memory' },
    []
  );
  assert.equal(overrideCfg.socialPostsStoreMode, 'memory');

  assert.equal(parseAdminTabFromSearch('?tab=social'), 'social');
  assert.equal(
    parseAdminTabFromSearch('?tab=pinterest-guide'),
    'pinterest-guide'
  );
  assert.ok(
    ADMIN_TABS.some((tab) => tab.id === 'pinterest-guide'),
    'ADMIN_TABS must include pinterest-guide'
  );

  const rules = fs.readFileSync(path.join(ROOT_DIR, 'firestore.rules'), 'utf8');
  const socialMatch = rules.match(
    /match\s+\/social_posts\/\{postId\}\s*\{[\s\S]*?\n\s{4}\}/
  );
  assert.ok(socialMatch, 'firestore.rules must declare match /social_posts/{postId}');
  assert.match(socialMatch[0], /allow read, write: if false;/);
  assert.match(
    socialMatch[0],
    /match\s+\/assets\/\{assetId\}\s*\{\s*allow read, write: if false;\s*\}/
  );

  const blueprint = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, 'firebase-blueprint.json'), 'utf8')
  ) as {
    entities?: Record<string, unknown>;
    firestore?: Record<string, unknown>;
  };
  assert.ok(blueprint.entities?.SocialPost);
  assert.ok(blueprint.entities?.SocialPostAsset);
  assert.ok(blueprint.firestore?.['/social_posts/{postId}']);
  assert.ok(blueprint.firestore?.['/social_posts/{postId}/assets/{assetId}']);
});
