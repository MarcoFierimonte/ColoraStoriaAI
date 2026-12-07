import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const THEME_CSS_PATH = path.join(ROOT_DIR, 'web-app', 'src', 'styles', 'theme.css');
const MAIN_CSS_PATH = path.join(ROOT_DIR, 'web-app', 'src', 'styles', 'main.css');
const INDEX_HTML_PATH = path.join(ROOT_DIR, 'web-app', 'index.html');
const DESIGN_MD_PATH = path.join(ROOT_DIR, 'DESIGN.md');
const UI_INDEX_PATH = path.join(
  ROOT_DIR,
  'web-app',
  'src',
  'components',
  'ui',
  'index.ts'
);

function parseThemeTokens(css: string): Map<string, string> {
  const tokens = new Map<string, string>();
  const regex = /(--cs-[a-z0-9-]+)\s*:\s*([^;]+);/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(css)) !== null) {
    tokens.set(match[1], match[2].trim());
  }
  return tokens;
}

function relativeLuminance(hex: string): number {
  const normalized = hex.replace('#', '');
  assert.match(normalized, /^[0-9a-f]{6}$/i, `Expected 6-digit hex color, got ${hex}`);
  const channels = normalized.match(/.{2}/g)!;
  const [r, g, b] = channels.map((pair) => {
    const c = parseInt(pair, 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function walkSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkSourceFiles(full));
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

test('theme.css declares required token groups and light-only color-scheme', () => {
  const themeCss = fs.readFileSync(THEME_CSS_PATH, 'utf8');
  assert.match(themeCss, /color-scheme:\s*light\s*;/);

  const tokens = parseThemeTokens(themeCss);
  const requiredTokens = [
    '--cs-bg',
    '--cs-surface',
    '--cs-ink',
    '--cs-ink-muted',
    '--cs-pink-strong',
    '--cs-space-1',
    '--cs-space-4',
    '--cs-space-24',
    '--cs-text-display',
    '--cs-text-h1',
    '--cs-text-h2',
    '--cs-text-body',
    '--cs-icon-xs',
    '--cs-icon-sm',
    '--cs-icon-md',
    '--cs-icon-lg',
    '--cs-duration-fast',
    '--cs-duration-normal',
    '--cs-duration-slow',
    '--cs-duration-book',
    '--cs-easing-standard',
    '--cs-easing-emphasized',
    '--cs-z-base',
    '--cs-z-navbar',
    '--cs-z-popover',
    '--cs-z-toast',
    '--cs-bp-sm',
    '--cs-bp-md',
    '--cs-bp-lg',
    '--cs-container-max',
    '--cs-container-admin-max',
    '--cs-sheet-preview-height',
    '--cs-radius-pill',
    '--cs-border-width-thin',
  ];

  for (const token of requiredTokens) {
    assert.ok(tokens.has(token), `Missing required design token ${token} in theme.css`);
  }
});

test('theme.css color palette satisfies WCAG 2.1 AA/AAA text and 1.4.11 non-text contrast ratios', () => {
  const tokens = parseThemeTokens(fs.readFileSync(THEME_CSS_PATH, 'utf8'));

  const ink = tokens.get('--cs-ink')!;
  const inkMuted = tokens.get('--cs-ink-muted')!;
  const pinkStrong = tokens.get('--cs-pink-strong')!;
  const dangerInk = tokens.get('--cs-danger-ink')!;
  const dangerBg = tokens.get('--cs-danger-bg')!;

  const surfaces = [
    '--cs-bg',
    '--cs-surface',
    '--cs-yellow',
    '--cs-mint',
    '--cs-blue',
    '--cs-pink',
    '--cs-lavender',
    '--cs-sky',
  ] as const;

  for (const surfaceToken of surfaces) {
    const surfaceHex = tokens.get(surfaceToken)!;
    const inkRatio = contrastRatio(ink, surfaceHex);
    assert.ok(
      inkRatio >= 7.0,
      `Expected --cs-ink (${ink}) on ${surfaceToken} (${surfaceHex}) >= 7.0, got ${inkRatio.toFixed(2)}`
    );

    const mutedRatio = contrastRatio(inkMuted, surfaceHex);
    assert.ok(
      mutedRatio >= 4.5,
      `Expected --cs-ink-muted (${inkMuted}) on ${surfaceToken} (${surfaceHex}) >= 4.5, got ${mutedRatio.toFixed(2)}`
    );
  }

  const dangerRatio = contrastRatio(dangerInk, dangerBg);
  assert.ok(
    dangerRatio >= 4.5,
    `Expected --cs-danger-ink on --cs-danger-bg >= 4.5, got ${dangerRatio.toFixed(2)}`
  );

  for (const focusSurface of [
    '--cs-bg',
    '--cs-surface',
    '--cs-yellow',
    '--cs-mint',
    '--cs-blue',
    '--cs-lavender',
    '--cs-sky',
  ] as const) {
    const ratio = contrastRatio(pinkStrong, tokens.get(focusSurface)!);
    assert.ok(
      ratio >= 3.0,
      `Expected --cs-pink-strong (${pinkStrong}) non-text focus contrast on ${focusSurface} >= 3.0, got ${ratio.toFixed(2)}`
    );
  }

  for (const textSurface of ['--cs-bg', '--cs-surface'] as const) {
    const ratio = contrastRatio(pinkStrong, tokens.get(textSurface)!);
    assert.ok(
      ratio >= 4.5,
      `Expected --cs-pink-strong (${pinkStrong}) hover text contrast on ${textSurface} >= 4.5, got ${ratio.toFixed(2)}`
    );
  }
});

test('every --cs-* token in theme.css is documented in root DESIGN.md', () => {
  assert.equal(fs.existsSync(DESIGN_MD_PATH), true, 'Root DESIGN.md must exist');
  const tokens = parseThemeTokens(fs.readFileSync(THEME_CSS_PATH, 'utf8'));
  const designMd = fs.readFileSync(DESIGN_MD_PATH, 'utf8');

  for (const token of tokens.keys()) {
    assert.ok(
      designMd.includes(token),
      `Token ${token} from theme.css is missing from DESIGN.md`
    );
  }
});

test('web-app/src contains zero Tailwind !important utility overrides', () => {
  const files = walkSourceFiles(path.join(ROOT_DIR, 'web-app', 'src'));
  const importantUtilityPattern =
    /(?:^|[\s'"`])!(?:(?:bg|p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|text|shadow|border|rounded|w|h|min-w|min-h|max-w|max-h)-[a-z0-9[\]()-]*|(?:block|inline|flex|grid|hidden)(?=[\s'"`]))|(?:sm|md|lg|xl):![a-z-]+/g;

  const offenders: string[] = [];
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    const matches = src.match(importantUtilityPattern);
    if (matches && matches.length > 0) {
      offenders.push(`${path.relative(ROOT_DIR, file)}: ${matches.join(', ')}`);
    }
  }

  assert.deepEqual(
    offenders,
    [],
    `Found forbidden Tailwind !important utility overrides:\n${offenders.join('\n')}`
  );
});

test('light-only meta tag, forced-colors CSS support, and UI primitive exports exist', () => {
  const indexHtml = fs.readFileSync(INDEX_HTML_PATH, 'utf8');
  assert.match(indexHtml, /<meta\s+name="color-scheme"\s+content="light"/i);

  const mainCss = fs.readFileSync(MAIN_CSS_PATH, 'utf8');
  assert.match(mainCss, /@media\s*\(\s*forced-colors:\s*active\s*\)/);

  const uiIndex = fs.readFileSync(UI_INDEX_PATH, 'utf8');
  for (const symbol of [
    'UiBadge',
    'UiButton',
    'UiFileButton',
    'UiCard',
    'UiChip',
    'UiIcon',
    'UiInput',
    'UiSelect',
    'UiTextarea',
    'UiTabs',
    'ModalDialog',
    'UiToast',
  ]) {
    assert.ok(
      uiIndex.includes(symbol),
      `web-app/src/components/ui/index.ts must export ${symbol}`
    );
  }
});
