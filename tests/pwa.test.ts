import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'web-app', 'public');
const ICONS_DIR = path.join(PUBLIC_DIR, 'icons');

test('manifest.webmanifest declares stable id, standalone mode, brand colors, and existing PNG icons', () => {
  const manifestPath = path.join(PUBLIC_DIR, 'manifest.webmanifest');
  assert.equal(fs.existsSync(manifestPath), true, 'manifest.webmanifest must exist');

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
    id?: string;
    name?: string;
    short_name?: string;
    start_url?: string;
    scope?: string;
    display?: string;
    background_color?: string;
    theme_color?: string;
    icons?: Array<{
      src?: string;
      sizes?: string;
      type?: string;
      purpose?: string;
    }>;
  };

  assert.equal(manifest.id, '/');
  assert.equal(manifest.name, 'ColoraRicordi');
  assert.equal(manifest.short_name, 'ColoraRicordi');
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.scope, '/');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.background_color, '#FFF8D9');
  assert.equal(manifest.theme_color, '#FFF8D9');

  const icons = manifest.icons ?? [];
  assert.ok(icons.length >= 3, 'manifest must declare 192, 512, and maskable icons');

  const expectedIcons = [
    { src: '/icons/icon-192.png', sizes: '192x192', purpose: 'any' },
    { src: '/icons/icon-512.png', sizes: '512x512', purpose: 'any' },
    { src: '/icons/icon-maskable-512.png', sizes: '512x512', purpose: 'maskable' },
  ];

  for (const expected of expectedIcons) {
    const found = icons.find(
      (entry) =>
        entry.src === expected.src &&
        entry.sizes === expected.sizes &&
        entry.type === 'image/png' &&
        entry.purpose === expected.purpose
    );
    assert.ok(found, `Missing manifest icon entry for ${expected.src} (${expected.purpose})`);
    const diskPath = path.join(PUBLIC_DIR, expected.src.replace(/^\//, ''));
    assert.equal(fs.existsSync(diskPath), true, `Icon file must exist: ${diskPath}`);
  }
});

test('all PWA PNG icons have valid PNG magic bytes, exact dimensions, and opaque corners where required', async () => {
  const iconSpecs = [
    { file: 'icon-192.png', width: 192, height: 192, requireOpaqueCorner: false },
    { file: 'icon-512.png', width: 512, height: 512, requireOpaqueCorner: false },
    { file: 'icon-maskable-512.png', width: 512, height: 512, requireOpaqueCorner: true },
    { file: 'apple-touch-icon.png', width: 180, height: 180, requireOpaqueCorner: true },
  ];

  for (const spec of iconSpecs) {
    const filePath = path.join(ICONS_DIR, spec.file);
    assert.equal(fs.existsSync(filePath), true, `${spec.file} must exist`);

    const buffer = fs.readFileSync(filePath);
    assert.deepEqual(
      [...buffer.subarray(0, 4)],
      [0x89, 0x50, 0x4e, 0x47],
      `${spec.file} must start with PNG magic bytes`
    );

    const metadata = await sharp(buffer).metadata();
    assert.equal(metadata.format, 'png');
    assert.equal(metadata.width, spec.width, `${spec.file} width mismatch`);
    assert.equal(metadata.height, spec.height, `${spec.file} height mismatch`);

    if (spec.requireOpaqueCorner) {
      const { data, info } = await sharp(buffer)
        .ensureAlpha()
        .extract({ left: 0, top: 0, width: 1, height: 1 })
        .raw()
        .toBuffer({ resolveWithObject: true });
      assert.equal(info.channels, 4);
      assert.equal(
        data[3],
        255,
        `${spec.file} corner pixel (0,0) must be fully opaque`
      );
    }
  }
});

test('index.html links manifest, apple-touch-icon, and apple-mobile-web-app-title', () => {
  const indexHtml = fs.readFileSync(
    path.join(ROOT_DIR, 'web-app', 'index.html'),
    'utf8'
  );
  assert.match(indexHtml, /<link\s+rel="manifest"\s+href="\/manifest\.webmanifest"/);
  assert.match(
    indexHtml,
    /<link\s+rel="apple-touch-icon"\s+sizes="180x180"\s+href="\/icons\/apple-touch-icon\.png"/
  );
  assert.match(
    indexHtml,
    /<meta\s+name="apple-mobile-web-app-title"\s+content="ColoraRicordi"/
  );
});

test('offline.html is CSP-safe without inline scripts or event handlers', () => {
  const offlinePath = path.join(PUBLIC_DIR, 'offline.html');
  assert.equal(fs.existsSync(offlinePath), true, 'offline.html must exist');

  const html = fs.readFileSync(offlinePath, 'utf8');
  assert.match(html, /<a\s+href="\/"/);
  assert.equal(/<script/i.test(html), false, 'offline.html must not contain <script tags');
  assert.equal(/onclick=/i.test(html), false, 'offline.html must not contain onclick= attributes');
});

test('sw.js uses build stamp, excludes /api/, /sw.js, /admin, and query-string invites, and falls back to offline.html', () => {
  const swPath = path.join(PUBLIC_DIR, 'sw.js');
  assert.equal(fs.existsSync(swPath), true, 'sw.js must exist');

  const sw = fs.readFileSync(swPath, 'utf8');
  assert.match(sw, /__CS_SW_VERSION__/);
  assert.match(sw, /request\.method\s*!==\s*'GET'/);
  assert.match(sw, /url\.pathname\s*===\s*'\/api'\s*\|\|\s*url\.pathname\.startsWith\('\/api\/'\)/);
  assert.match(sw, /url\.pathname\s*===\s*'\/sw\.js'/);
  assert.match(sw, /url\.pathname\s*===\s*'\/admin'\s*\|\|\s*url\.pathname\.startsWith\('\/admin\/'\)/);
  assert.match(sw, /!url\.search/);
  assert.match(sw, /\/offline\.html/);
});

test('backend/server.ts enables manifestSrc CSP, manifest Content-Type, and no-cache headers for sw.js', () => {
  const serverSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'backend', 'server.ts'),
    'utf8'
  );
  assert.match(serverSrc, /manifestSrc:\s*\["'self'"\]/);
  assert.match(serverSrc, /application\/manifest\+json;\s*charset=utf-8/);
  assert.match(serverSrc, /no-cache,\s*no-store,\s*must-revalidate/);
  assert.match(serverSrc, /Service-Worker-Allowed/);
});

test('PWA install hook and SiteFooter follow progressive Web Install API & accessible fallback rules', () => {
  const hookSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'web-app', 'src', 'modules', 'pwa', 'usePwaInstall.ts'),
    'utf8'
  );
  assert.match(hookSrc, /navigator[\s\S]*\.install\?\.\(\)/);
  assert.match(hookSrc, /beforeinstallprompt/);
  assert.match(hookSrc, /deferredPromptRef\.current\s*=\s*null/);

  const footerSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'web-app', 'src', 'components', 'sections', 'SiteFooter.tsx'),
    'utf8'
  );
  assert.match(footerSrc, /hidden=\{!canInstallApp\}/);
  assert.match(footerSrc, /aria-disabled=\{isInstallingApp\s*\?\s*'true'\s*:\s*undefined\}/);
});
