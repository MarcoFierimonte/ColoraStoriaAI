import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  canSharePdfFiles,
  isShareAbortError,
  isShareGestureError,
  sharePdfFile,
  type ShareNavigatorLike,
} from '../web-app/src/config/pdfShare.ts';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');

function makeSamplePdfBlob(): Blob {
  return new Blob(['%PDF-1.4\n%test\n'], { type: 'application/pdf' });
}

test('canSharePdfFiles detects PDF file sharing support accurately', () => {
  assert.equal(canSharePdfFiles({}), false);
  assert.equal(canSharePdfFiles({ share: async () => {} }), false);
  assert.equal(
    canSharePdfFiles({
      share: async () => {},
      canShare: () => false,
    }),
    false
  );
  assert.equal(
    canSharePdfFiles({
      share: async () => {},
      canShare: () => {
        throw new TypeError('Unsupported');
      },
    }),
    false
  );

  let inspectedFile: File | undefined;
  const supported = canSharePdfFiles({
    share: async () => {},
    canShare: (data) => {
      inspectedFile = data?.files?.[0];
      return Boolean(
        inspectedFile &&
          inspectedFile.type === 'application/pdf' &&
          inspectedFile.size > 0
      );
    },
  });
  assert.equal(supported, true);
  assert.ok(inspectedFile);
});

test('sharePdfFile invokes navigator.share synchronously when PDF blob is cached', async () => {
  const cachedBlob = makeSamplePdfBlob();
  let shareInvokedSynchronously = false;
  let loadCalled = false;

  const nav: ShareNavigatorLike = {
    canShare: (data) => Boolean(data?.files?.length),
    share: async () => {
      shareInvokedSynchronously = true;
    },
  };

  const promise = sharePdfFile({
    cachedBlob,
    loadBlob: async () => {
      loadCalled = true;
      return cachedBlob;
    },
    filename: 'coloraricordi-stampa-a4.pdf',
    title: 'ColoraRicordi',
    nav,
  });

  // Must have entered nav.share() before yielding to any microtask.
  assert.equal(shareInvokedSynchronously, true);
  const result = await promise;
  assert.equal(result.outcome, 'shared');
  assert.equal(result.blob, cachedBlob);
  assert.equal(loadCalled, false);
});

test('sharePdfFile returns needs_retry_gesture without calling share when userActivation expired during fetch', async () => {
  const loadedBlob = makeSamplePdfBlob();
  let shareCalled = false;

  const nav: ShareNavigatorLike = {
    userActivation: { isActive: false },
    canShare: () => true,
    share: async () => {
      shareCalled = true;
    },
  };

  const result = await sharePdfFile({
    cachedBlob: null,
    loadBlob: async () => loadedBlob,
    filename: 'coloraricordi-stampa-a4.pdf',
    title: 'ColoraRicordi',
    nav,
  });

  assert.equal(shareCalled, false);
  assert.equal(result.outcome, 'needs_retry_gesture');
  assert.equal(result.blob, loadedBlob);
});

test('sharePdfFile catches NotAllowedError user gesture failure on uncached path and returns needs_retry_gesture', async () => {
  const loadedBlob = makeSamplePdfBlob();

  const nav: ShareNavigatorLike = {
    canShare: () => true,
    share: async () => {
      throw new DOMException(
        "Failed to execute 'share' on 'Navigator': Must be handling a user gesture to perform a share request.",
        'NotAllowedError'
      );
    },
  };

  const result = await sharePdfFile({
    cachedBlob: null,
    loadBlob: async () => loadedBlob,
    filename: 'coloraricordi-stampa-a4.pdf',
    title: 'ColoraRicordi',
    nav,
  });

  assert.equal(result.outcome, 'needs_retry_gesture');
  assert.equal(result.blob, loadedBlob);
});

test('sharePdfFile falls back to download if cached synchronous share still hits NotAllowedError', async () => {
  const cachedBlob = makeSamplePdfBlob();

  const nav: ShareNavigatorLike = {
    canShare: () => true,
    share: async () => {
      throw new DOMException('Share blocked by host policy', 'NotAllowedError');
    },
  };

  const result = await sharePdfFile({
    cachedBlob,
    loadBlob: async () => cachedBlob,
    filename: 'coloraricordi-stampa-a4.pdf',
    title: 'ColoraRicordi',
    nav,
  });

  assert.equal(result.outcome, 'fallback_download');
  assert.equal(result.blob, cachedBlob);
});

test('sharePdfFile returns cancelled on AbortError and rethrows loadBlob errors', async () => {
  const cachedBlob = makeSamplePdfBlob();

  const cancelled = await sharePdfFile({
    cachedBlob,
    loadBlob: async () => cachedBlob,
    filename: 'coloraricordi-stampa-a4.pdf',
    title: 'ColoraRicordi',
    nav: {
      canShare: () => true,
      share: async () => {
        throw new DOMException('Share cancelled by user', 'AbortError');
      },
    },
  });

  assert.equal(cancelled.outcome, 'cancelled');
  assert.equal(isShareAbortError(new DOMException('x', 'AbortError')), true);
  assert.equal(
    isShareGestureError(new Error('Must be handling a user gesture')),
    true
  );

  await assert.rejects(
    () =>
      sharePdfFile({
        cachedBlob: null,
        loadBlob: async () => {
          throw new Error('Server PDF non disponibile');
        },
        filename: 'coloraricordi-stampa-a4.pdf',
        title: 'ColoraRicordi',
        nav: {
          canShare: () => true,
          share: async () => {},
        },
      }),
    /Server PDF non disponibile/
  );
});

test('PDF split layout selector (1-up/2-up/4-up) is hidden non-destructively via showPdfLayoutSelector', () => {
  const siteTemplateSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'web-app', 'src', 'config', 'siteTemplate.ts'),
    'utf8'
  );
  assert.match(siteTemplateSrc, /showPdfLayoutSelector:\s*false/);
  for (const layoutId of ["'1-up'", "'2-up'", "'4-up'"]) {
    assert.ok(
      siteTemplateSrc.includes(layoutId),
      `siteTemplate.ts must preserve layout option ${layoutId}`
    );
  }

  const creatorSrc = fs.readFileSync(
    path.join(
      ROOT_DIR,
      'web-app',
      'src',
      'components',
      'sections',
      'CreatorSection.tsx'
    ),
    'utf8'
  );
  assert.match(creatorSrc, /creator\.showPdfLayoutSelector\s*\?/);
  assert.match(creatorSrc, /function PdfLayoutGraphic/);
  assert.match(creatorSrc, /useState<PrintPdfLayout>\('1-up'\)/);

  const freeBooksSrc = fs.readFileSync(
    path.join(
      ROOT_DIR,
      'web-app',
      'src',
      'components',
      'sections',
      'FreeBooksSection.tsx'
    ),
    'utf8'
  );
  assert.match(
    freeBooksSrc,
    /SITE_TEMPLATE\.creator\.showPdfLayoutSelector\s*\?/
  );
  assert.match(freeBooksSrc, /useState<PrintPdfLayout>\('1-up'\)/);
});
