import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { resolveCanonicalWwwRedirectUrl } from '../backend/src/modules/config/index.ts';
import {
  ALLOWED_AGE_GROUPS,
  ALLOWED_COLORING_MODES,
  ALLOWED_THEME_IDS,
  CREDIT_PACKAGES,
  SUPPORTED_PROVIDER_IDS,
} from '../shared/config/index.ts';
import {
  ADMIN_TABS,
  getVisibleAdminTabs,
  parseAdminTabFromSearch,
} from '../web-app/src/config/adminRoutes.ts';
import { LEGAL_ROUTES } from '../web-app/src/config/legalRoutes.ts';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');

test('ALLOWED_THEME_IDS matches every prompts/v*/themes.json', () => {
  const promptConfigRaw = fs.readFileSync(
    path.join(ROOT_DIR, 'prompts', 'config.json'),
    'utf8'
  );
  const promptConfig = JSON.parse(promptConfigRaw) as {
    activeVersion: string;
    versions: string[];
  };

  assert.ok(
    Array.isArray(promptConfig.versions) && promptConfig.versions.length > 0,
    'prompts/config.json must list at least one version'
  );

  const expectedThemes = ALLOWED_THEME_IDS.toSorted();

  for (const version of promptConfig.versions) {
    const themesPath = path.join(ROOT_DIR, 'prompts', version, 'themes.json');
    assert.ok(fs.existsSync(themesPath), `Missing ${themesPath}`);
    const themesObj = JSON.parse(fs.readFileSync(themesPath, 'utf8')) as Record<
      string,
      string
    >;
    const promptThemes = Object.keys(themesObj).sort();
    assert.deepEqual(
      promptThemes,
      expectedThemes,
      `Theme keys mismatch in prompts/${version}/themes.json`
    );
  }
});

test('ALLOWED_THEME_IDS and SUPPORTED_PROVIDER_IDS match firestore.rules', () => {
  const rules = fs.readFileSync(path.join(ROOT_DIR, 'firestore.rules'), 'utf8');

  const themeMatch = rules.match(/data\.themeId\s+in\s+\[([^\]]+)\]/);
  assert.ok(themeMatch, 'firestore.rules must validate data.themeId in [...]');
  const ruleThemes = themeMatch[1]
    .split(',')
    .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
    .filter(Boolean)
    .sort();

  assert.deepEqual(
    ruleThemes,
    ['fedele', ...ALLOWED_THEME_IDS].sort(),
    'firestore.rules themeId whitelist is out of sync with shared/config'
  );

  const providerMatch = rules.match(/data\.provider\s+in\s+\[([^\]]+)\]/);
  assert.ok(
    providerMatch,
    'firestore.rules must validate data.provider in [...]'
  );
  const ruleProviders = providerMatch[1]
    .split(',')
    .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
    .filter(Boolean)
    .sort();

  assert.deepEqual(
    ruleProviders,
    SUPPORTED_PROVIDER_IDS.toSorted(),
    'firestore.rules provider whitelist is out of sync with shared/config'
  );
});

test('prompts/v2, v3, and v4 modes.json and ages.json match shared/config constants', () => {
  for (const version of ['v2', 'v3', 'v4'] as const) {
    const modesPath = path.join(ROOT_DIR, 'prompts', version, 'modes.json');
    const modesObj = JSON.parse(fs.readFileSync(modesPath, 'utf8')) as Record<
      string,
      string
    >;
    assert.deepEqual(
      Object.keys(modesObj).sort(),
      ALLOWED_COLORING_MODES.toSorted(),
      `prompts/${version}/modes.json keys must match ALLOWED_COLORING_MODES`
    );

    const agesPath = path.join(ROOT_DIR, 'prompts', version, 'ages.json');
    const agesObj = JSON.parse(fs.readFileSync(agesPath, 'utf8')) as Record<
      string,
      string
    >;
    assert.deepEqual(
      Object.keys(agesObj).sort(),
      ALLOWED_AGE_GROUPS.toSorted(),
      `prompts/${version}/ages.json keys must match ALLOWED_AGE_GROUPS`
    );
  }
});

test('prompts/v4 themes have >=4 distinct variants and gate secondaryDetails to 5-7 and 8+ only', async () => {
  const { FilesystemPromptRepository } = await import(
    '../backend/src/modules/prompts/implementations/filesystemPromptRepository.ts'
  );
  const repo = new FilesystemPromptRepository();
  assert.equal(repo.getActiveVersion(), 'v4');

  const themesRaw = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, 'prompts', 'v4', 'themes.json'), 'utf8')
  ) as Record<
    string,
    { setting: string; variants: string[]; secondaryDetails?: string }
  >;

  for (const themeId of ALLOWED_THEME_IDS) {
    const entry = themesRaw[themeId];
    assert.ok(entry && Array.isArray(entry.variants) && entry.variants.length >= 4);
    assert.ok(entry.secondaryDetails && entry.secondaryDetails.length > 0);

    const p0 = repo.buildRasterPrompt({
      mode: 'creativa',
      themeId,
      ageGroup: '3-4',
      versionOverride: 'v4',
      variationIndex: 0,
    }).prompt;
    const p1 = repo.buildRasterPrompt({
      mode: 'creativa',
      themeId,
      ageGroup: '3-4',
      versionOverride: 'v4',
      variationIndex: 1,
    }).prompt;
    assert.notEqual(p0, p1, `v4 ${themeId} variationIndex 0 and 1 must differ`);
    assert.equal(
      p0.includes(entry.secondaryDetails),
      false,
      `v4 ${themeId} age 3-4 must omit secondaryDetails`
    );

    const pOlder = repo.buildRasterPrompt({
      mode: 'creativa',
      themeId,
      ageGroup: '5-7',
      versionOverride: 'v4',
      variationIndex: 0,
    }).prompt;
    assert.equal(
      pOlder.includes(entry.secondaryDetails),
      true,
      `v4 ${themeId} age 5-7 must include secondaryDetails`
    );
  }
});

const EXAMPLE_GALLERY_SLUGS = [
  'toy-boy',
  'doll-girl',
  'cute-dog',
  'cute-cat',
  'mountain-landscape',
  'toddler-playing',
] as const;

test('all 6 real example trios exist with valid magic bytes and cover all ALLOWED_THEME_IDS', () => {
  const examplesDir = path.join(
    ROOT_DIR,
    'web-app',
    'src',
    'assets',
    'images',
    'examples'
  );

  for (const slug of EXAMPLE_GALLERY_SLUGS) {
    const photoPath = path.join(examplesDir, `${slug}-photo.jpg`);
    assert.ok(fs.existsSync(photoPath), `Missing ${photoPath}`);
    const photoBuf = fs.readFileSync(photoPath);
    assert.ok(photoBuf.length > 0, `${photoPath} must be non-empty`);
    assert.equal(
      photoBuf[0] === 0xff && photoBuf[1] === 0xd8 && photoBuf[2] === 0xff,
      true,
      `${photoPath} must have JPEG magic bytes`
    );

    for (const suffix of ['faithful', 'creative'] as const) {
      const webpPath = path.join(examplesDir, `${slug}-${suffix}.webp`);
      assert.ok(fs.existsSync(webpPath), `Missing ${webpPath}`);
      const webpBuf = fs.readFileSync(webpPath);
      assert.ok(webpBuf.length >= 12, `${webpPath} must be non-empty`);
      assert.equal(
        webpBuf.subarray(0, 4).toString('ascii') === 'RIFF' &&
          webpBuf.subarray(8, 12).toString('ascii') === 'WEBP',
        true,
        `${webpPath} must have WebP magic bytes`
      );
    }
  }

  const templateSource = fs.readFileSync(
    path.join(ROOT_DIR, 'web-app', 'src', 'config', 'siteTemplate.ts'),
    'utf8'
  );
  const galleryStart = templateSource.indexOf('examplesGallery:');
  assert.ok(galleryStart !== -1, 'siteTemplate.ts must define examplesGallery');
  const gallerySection = templateSource.slice(galleryStart).toLowerCase();

  for (const slug of EXAMPLE_GALLERY_SLUGS) {
    assert.ok(
      gallerySection.includes(`'${slug}'`),
      `examplesGallery must reference example id "${slug}"`
    );
  }

  for (const themeId of ALLOWED_THEME_IDS) {
    assert.ok(
      gallerySection.includes(`'${themeId}'`),
      `examplesGallery must showcase creative theme "${themeId}"`
    );
  }
});

function extractMatchBlockBody(source: string, headerPattern: RegExp): string {
  const withoutComments = source.replace(/\/\/[^\n]*/g, '');
  const match = headerPattern.exec(withoutComments);
  assert.ok(match, `Missing expected rules block matching ${headerPattern}`);
  const openBraceIndex = match.index + match[0].length - 1;
  assert.equal(withoutComments[openBraceIndex], '{');

  let depth = 0;
  for (let i = openBraceIndex; i < withoutComments.length; i++) {
    const ch = withoutComments[i];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return withoutComments.slice(openBraceIndex + 1, i);
      }
    }
  }
  assert.fail(`Unbalanced braces for rules block matching ${headerPattern}`);
}

function extractDirectAllowStatements(blockBody: string): string[] {
  let topLevel = '';
  let depth = 0;
  for (const ch of blockBody) {
    if (ch === '{') {
      depth++;
      continue;
    }
    if (ch === '}') {
      depth--;
      continue;
    }
    if (depth === 0) {
      topLevel += ch;
    }
  }
  return (topLevel.match(/allow\b[^;]*;/g) ?? []).map((stmt) =>
    stmt.replace(/\s+/g, ' ').trim()
  );
}

test('firestore.rules explicitly keeps beta_invites, prompt_eval_runs, and prompt_eval_datasets (+ items subcollections) server-only', () => {
  const rules = fs.readFileSync(path.join(ROOT_DIR, 'firestore.rules'), 'utf8');

  const betaInvitesBody = extractMatchBlockBody(
    rules,
    /match\s+\/beta_invites\/\{[^}]+\}\s*\{/
  );
  assert.deepEqual(
    extractDirectAllowStatements(betaInvitesBody),
    ['allow read, write: if false;'],
    'beta_invites must deny all client read/write access'
  );

  const dailyQuotasBody = extractMatchBlockBody(
    rules,
    /match\s+\/daily_generation_quotas\/\{[^}]+\}\s*\{/
  );
  assert.deepEqual(
    extractDirectAllowStatements(dailyQuotasBody),
    ['allow read, write: if false;'],
    'daily_generation_quotas must deny all client read/write access'
  );

  const blueprint = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, 'firebase-blueprint.json'), 'utf8')
  ) as {
    entities?: Record<string, unknown>;
    firestore?: Record<string, unknown>;
  };
  assert.ok(
    blueprint.entities?.DailyGenerationQuota,
    'firebase-blueprint.json must define DailyGenerationQuota entity'
  );
  assert.ok(
    blueprint.firestore?.['/daily_generation_quotas/{dateKey}'],
    'firebase-blueprint.json must define /daily_generation_quotas/{dateKey} collection'
  );

  const promptEvalRunsBody = extractMatchBlockBody(
    rules,
    /match\s+\/prompt_eval_runs\/\{[^}]+\}\s*\{/
  );
  assert.deepEqual(
    extractDirectAllowStatements(promptEvalRunsBody),
    ['allow read, write: if false;'],
    'prompt_eval_runs must deny all client read/write access'
  );

  const promptEvalItemsBody = extractMatchBlockBody(
    promptEvalRunsBody,
    /match\s+\/items\/\{[^}]+\}\s*\{/
  );
  assert.deepEqual(
    extractDirectAllowStatements(promptEvalItemsBody),
    ['allow read, write: if false;'],
    'prompt_eval_runs/{runId}/items must deny all client read/write access'
  );

  const promptEvalDatasetsBody = extractMatchBlockBody(
    rules,
    /match\s+\/prompt_eval_datasets\/\{[^}]+\}\s*\{/
  );
  assert.deepEqual(
    extractDirectAllowStatements(promptEvalDatasetsBody),
    ['allow read, write: if false;'],
    'prompt_eval_datasets must deny all client read/write access'
  );

  const promptEvalDatasetItemsBody = extractMatchBlockBody(
    promptEvalDatasetsBody,
    /match\s+\/items\/\{[^}]+\}\s*\{/
  );
  assert.deepEqual(
    extractDirectAllowStatements(promptEvalDatasetItemsBody),
    ['allow read, write: if false;'],
    'prompt_eval_datasets/{datasetId}/items must deny all client read/write access'
  );

  const freeBooksBody = extractMatchBlockBody(
    rules,
    /match\s+\/free_books\/\{[^}]+\}\s*\{/
  );
  assert.deepEqual(
    extractDirectAllowStatements(freeBooksBody),
    ['allow read, write: if false;'],
    'free_books must deny all client read/write access'
  );

  const freeBookAssetsBody = extractMatchBlockBody(
    freeBooksBody,
    /match\s+\/page_assets\/\{[^}]+\}\s*\{/
  );
  assert.deepEqual(
    extractDirectAllowStatements(freeBookAssetsBody),
    ['allow read, write: if false;'],
    'free_books/{bookId}/page_assets must deny all client read/write access'
  );

  const freeBooksMetaBody = extractMatchBlockBody(
    rules,
    /match\s+\/free_books_meta\/\{[^}]+\}\s*\{/
  );
  assert.deepEqual(
    extractDirectAllowStatements(freeBooksMetaBody),
    ['allow read, write: if false;'],
    'free_books_meta must deny all client read/write access'
  );

  const landingExamplesBody = extractMatchBlockBody(
    rules,
    /match\s+\/landing_examples\/\{[^}]+\}\s*\{/
  );
  assert.deepEqual(
    extractDirectAllowStatements(landingExamplesBody),
    ['allow read, write: if false;'],
    'landing_examples must deny all client read/write access'
  );

  const landingExampleAssetsBody = extractMatchBlockBody(
    landingExamplesBody,
    /match\s+\/assets\/\{[^}]+\}\s*\{/
  );
  assert.deepEqual(
    extractDirectAllowStatements(landingExampleAssetsBody),
    ['allow read, write: if false;'],
    'landing_examples/{exampleId}/assets must deny all client read/write access'
  );

  const userFeedbackBody = extractMatchBlockBody(
    rules,
    /match\s+\/user_feedback\/\{[^}]+\}\s*\{/
  );
  assert.deepEqual(
    extractDirectAllowStatements(userFeedbackBody),
    ['allow read, write: if false;'],
    'user_feedback must deny all client read/write access'
  );
  assert.ok(
    blueprint.entities?.UserFeedback,
    'firebase-blueprint.json must define UserFeedback entity'
  );
  assert.ok(
    blueprint.firestore?.['/user_feedback/{feedbackId}'],
    'firebase-blueprint.json must define /user_feedback/{feedbackId} collection'
  );
});

test('modernized assets and ES2023 TypeScript baseline stay intact', () => {
  const tsconfig = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, 'tsconfig.json'), 'utf8')
  ) as { compilerOptions?: { target?: string; lib?: string[] } };
  assert.equal(tsconfig.compilerOptions?.target, 'ES2023');
  assert.ok(
    tsconfig.compilerOptions?.lib?.includes('ES2023'),
    'tsconfig.json lib must include ES2023'
  );

  assert.equal(
    fs.existsSync(
      path.join(ROOT_DIR, 'web-app', 'public', 'assets', 'fonts', 'DMMono-Regular.ttf')
    ),
    false,
    'Legacy DMMono-Regular.ttf must stay removed in favor of @fontsource/dm-mono'
  );

  const orderConfigSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'web-app', 'src', 'config', 'orderConfig.ts'),
    'utf8'
  );
  assert.equal(
    orderConfigSrc.includes('VISUAL_PLACEHOLDERS'),
    false,
    'Unused VISUAL_PLACEHOLDERS must stay removed from orderConfig.ts'
  );
});

test('landing layout simplifies header, integrates categories in Hero, compacts HowItWorks, and moves Admin menu to footer', () => {
  assert.equal(
    fs.existsSync(path.join(ROOT_DIR, 'web-app', 'src', 'components', 'v2')),
    false,
    'Parallel web-app/src/components/v2 directory must stay removed after promotion'
  );
  assert.equal(
    fs.existsSync(
      path.join(ROOT_DIR, 'web-app', 'src', 'config', 'designRoutes.ts')
    ),
    false,
    'Parallel web-app/src/config/designRoutes.ts must stay removed after promotion'
  );
  assert.equal(
    fs.existsSync(
      path.join(ROOT_DIR, 'web-app', 'src', 'components', 'sections', 'BottomCtaSection.tsx')
    ),
    false,
    'BottomCtaSection.tsx must be removed'
  );
  assert.equal(
    fs.existsSync(
      path.join(ROOT_DIR, 'web-app', 'src', 'components', 'sections', 'CategoriesSection.tsx')
    ),
    false,
    'CategoriesSection.tsx must be removed'
  );

  const templateSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'web-app', 'src', 'config', 'siteTemplate.ts'),
    'utf8'
  );
  for (const preservedCopy of [
    "'Una foto, una pagina '",
    "'da colorare'",
    "'Se lo vedi, lo puoi colorare.'",
    "'Come funziona'",
    "'Crea la tua pagina'",
  ]) {
    assert.ok(
      templateSrc.includes(preservedCopy),
      `siteTemplate.ts must preserve copy ${preservedCopy}`
    );
  }
  assert.equal(
    templateSrc.includes('Pronto a provare?'),
    false,
    'siteTemplate.ts must not contain "Pronto a provare?"'
  );
  assert.equal(
    templateSrc.includes('Inizia ora'),
    false,
    'siteTemplate.ts must not contain "Inizia ora"'
  );
  assert.equal(
    templateSrc.includes('Tocca una categoria'),
    false,
    'siteTemplate.ts must not contain "Tocca una categoria"'
  );
  assert.equal(
    templateSrc.includes('chiedi sempre il permesso'),
    false,
    'siteTemplate.ts must not contain "chiedi sempre il permesso"'
  );

  const heroSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'web-app', 'src', 'components', 'sections', 'HeroSection.tsx'),
    'utf8'
  );
  assert.equal(
    heroSrc.includes('onSelectCategory'),
    false,
    'HeroSection.tsx must not attach onSelectCategory handlers'
  );
  assert.equal(
    heroSrc.includes('aria-pressed'),
    false,
    'HeroSection.tsx must render static category pills instead of interactive toggle buttons'
  );

  const navbarSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'web-app', 'src', 'components', 'sections', 'Navbar.tsx'),
    'utf8'
  );
  assert.equal(
    navbarSrc.includes('justify-center'),
    true,
    'Navbar.tsx must center the site logo'
  );
  assert.equal(
    navbarSrc.includes('popoverTarget'),
    false,
    'Navbar.tsx must not render a burger popover menu'
  );

  const footerSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'web-app', 'src', 'components', 'sections', 'SiteFooter.tsx'),
    'utf8'
  );
  const adminBranchIdx = footerSrc.indexOf('{isAdmin ?');
  const popoverIdx = footerSrc.indexOf('popoverTarget');
  assert.ok(
    adminBranchIdx !== -1 && popoverIdx > adminBranchIdx,
    'SiteFooter.tsx must gate its popoverTarget admin menu behind isAdmin'
  );

  const creatorSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'web-app', 'src', 'components', 'sections', 'CreatorSection.tsx'),
    'utf8'
  );
  assert.equal(
    creatorSrc.includes('acceptedExtensionsLabel'),
    false,
    'CreatorSection.tsx must not display technical acceptedExtensionsLabel text'
  );
  assert.equal(
    creatorSrc.includes('maxFileSizeMb'),
    false,
    'CreatorSection.tsx must not display technical maxFileSizeMb text'
  );
});

test('inline landing sections follow ordered flow without BottomCta, CategoriesSection, or mobile dock', () => {
  assert.equal(
    fs.existsSync(path.join(ROOT_DIR, 'web-app', 'src', 'config', 'sampleScenes.ts')),
    false,
    'web-app/src/config/sampleScenes.ts must stay removed'
  );
  assert.equal(
    fs.existsSync(path.join(ROOT_DIR, 'web-app', 'src', 'components', 'CreatorDialog.tsx')),
    false,
    'web-app/src/components/CreatorDialog.tsx must stay removed'
  );
  assert.equal(
    fs.existsSync(
      path.join(ROOT_DIR, 'web-app', 'src', 'components', 'sections', 'CreatorSection.tsx')
    ),
    true,
    'web-app/src/components/sections/CreatorSection.tsx must exist'
  );

  const templateSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'web-app', 'src', 'config', 'siteTemplate.ts'),
    'utf8'
  );
  assert.equal(
    templateSrc.includes('Oppure prova un esempio'),
    false,
    'siteTemplate.ts must not contain "Oppure prova un esempio"'
  );

  const appSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'web-app', 'src', 'App.tsx'),
    'utf8'
  );
  const heroPos = appSrc.indexOf('<HeroSection');
  const howPos = appSrc.indexOf('<HowItWorksSection');
  const creatorPos = appSrc.indexOf('<CreatorSection');
  const booksPos = appSrc.indexOf('<FreeBooksSection');
  const feedbackPos = appSrc.indexOf('<FeedbackCtaSection');
  assert.ok(
    heroPos !== -1 &&
      howPos > heroPos &&
      creatorPos > howPos &&
      booksPos > creatorPos &&
      feedbackPos > booksPos,
    'web-app/src/App.tsx must render HeroSection -> HowItWorksSection -> CreatorSection -> FreeBooksSection -> FeedbackCtaSection in order'
  );
  const creatorSrcForFeedback = fs.readFileSync(
    path.join(ROOT_DIR, 'web-app', 'src', 'components', 'sections', 'CreatorSection.tsx'),
    'utf8'
  );
  assert.ok(
    creatorSrcForFeedback.includes('<FeedbackForm'),
    'CreatorSection.tsx must include the inline post-generation FeedbackForm'
  );
  for (const forbidden of [
    'CreatorDialog',
    'BottomCtaSection',
    'CategoriesSection',
    'cs-mobile-dock',
    'handleSelectCategory',
    'scrollRequest',
  ]) {
    assert.equal(
      appSrc.includes(forbidden),
      false,
      `web-app/src/App.tsx must not reference ${forbidden}`
    );
  }
});

test('R1–R5 beta-readiness consistency: legal routes, invite gate & admin QoL, OG/robots/Firestore, timeouts & Cloud Run infra', () => {
  // R1: Legal routes reflect free closed beta, support.monkeyteam@gmail.com, Marco Fierimonte (Italia), Gemini & cs_invite
  const routeKeys = ['contatti', 'privacy', 'condizioni'] as const;
  for (const key of routeKeys) {
    const route = LEGAL_ROUTES[key];
    assert.ok(route, `LEGAL_ROUTES.${key} must exist`);
    assert.ok(
      route.paragraphs.length > 0,
      `LEGAL_ROUTES.${key} must have paragraphs`
    );
  }

  const allLegalText = routeKeys
    .flatMap((key) => [
      LEGAL_ROUTES[key].title,
      ...LEGAL_ROUTES[key].paragraphs,
    ])
    .join('\n');

  for (const forbiddenPhase2Copy of [
    'codice ordine',
    'al momento dell’ordine',
    'consegna del PDF',
    'consegnato via email',
    'da 10 a 15 fotografie',
    'libro completo',
    'fornite dal cliente',
    'Il cliente',
    'perdita del diritto di recesso',
  ]) {
    assert.equal(
      allLegalText.includes(forbiddenPhase2Copy),
      false,
      `legalRoutes.ts must not contain Phase 2 paid-order copy "${forbiddenPhase2Copy}"`
    );
  }

  assert.match(allLegalText, /support\.monkeyteam@gmail\.com/);
  assert.equal(
    allLegalText.includes('[INSERIRE'),
    false,
    'legalRoutes.ts must not contain unreplaced [INSERIRE placeholders'
  );
  const contattiText = LEGAL_ROUTES.contatti.paragraphs.join('\n');
  assert.match(contattiText, /Titolare del trattamento/);
  assert.match(contattiText, /Marco Fierimonte \(Italia\)/);
  const privacyText = LEGAL_ROUTES.privacy.paragraphs.join('\n');
  assert.match(privacyText, /Titolare del trattamento/);
  assert.match(privacyText, /Marco Fierimonte \(Italia\)/);
  assert.match(privacyText, /Google Gemini API/);
  assert.match(privacyText, /cs_invite/);

  // R2: CreatorSection invite gate actions & AdminInvitesPanel lastUsedAtMs + WhatsApp copy
  const creatorSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'web-app', 'src', 'components', 'sections', 'CreatorSection.tsx'),
    'utf8'
  );
  const inviteGatedIdx = creatorSrc.indexOf('{isInviteGated ? (');
  assert.ok(inviteGatedIdx !== -1, 'CreatorSection.tsx must have isInviteGated branch');
  const inviteGatedSection = creatorSrc.slice(inviteGatedIdx, inviteGatedIdx + 4500);
  assert.match(inviteGatedSection, /href="#libri-gratuiti"/);
  assert.match(inviteGatedSection, /mailto:\$\{ORDER_CONFIG\.supportEmail\}/);

  const adminInvitesSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'web-app', 'src', 'components', 'AdminInvitesPanel.tsx'),
    'utf8'
  );
  assert.match(adminInvitesSrc, /lastUsedAtMs/);
  assert.match(adminInvitesSrc, /Copia WhatsApp/);
  assert.match(adminInvitesSrc, /buildWhatsappInviteMessage/);

  // R3: og-image.jpg < 200 KB (204800 bytes), robots.txt, absolute index.html URLs, scoped testFirestoreConnection
  const ogPath = path.join(ROOT_DIR, 'web-app', 'public', 'og-image.jpg');
  assert.equal(fs.existsSync(ogPath), true, 'web-app/public/og-image.jpg must exist');
  const ogStat = fs.statSync(ogPath);
  assert.ok(
    ogStat.size < 204_800,
    `og-image.jpg must be < 204800 bytes, got ${ogStat.size}`
  );
  const ogHead = fs.readFileSync(ogPath).subarray(0, 3);
  assert.deepEqual([...ogHead], [0xff, 0xd8, 0xff], 'og-image.jpg must start with JPEG magic bytes');

  const robotsPath = path.join(ROOT_DIR, 'web-app', 'public', 'robots.txt');
  assert.equal(fs.existsSync(robotsPath), true, 'web-app/public/robots.txt must exist');
  const robotsTxt = fs.readFileSync(robotsPath, 'utf8');
  assert.match(robotsTxt, /User-agent:\s*\*/);
  assert.match(robotsTxt, /Allow:\s*\//);
  assert.match(robotsTxt, /Disallow:\s*\/admin/);
  assert.match(robotsTxt, /Disallow:\s*\/api/);
  assert.match(robotsTxt, /Sitemap:\s*https:\/\/coloraricordi\.it\/sitemap\.xml/);

  const sitemapPath = path.join(ROOT_DIR, 'web-app', 'public', 'sitemap.xml');
  assert.equal(fs.existsSync(sitemapPath), true, 'web-app/public/sitemap.xml must exist');
  const sitemapXml = fs.readFileSync(sitemapPath, 'utf8');
  assert.match(sitemapXml, /https:\/\/coloraricordi\.it\//);
  assert.match(sitemapXml, /https:\/\/coloraricordi\.it\/privacy/);
  assert.match(sitemapXml, /https:\/\/coloraricordi\.it\/condizioni/);

  const indexHtml = fs.readFileSync(
    path.join(ROOT_DIR, 'web-app', 'index.html'),
    'utf8'
  );
  assert.match(
    indexHtml,
    /<link rel="canonical" href="https:\/\/coloraricordi\.it\/"/
  );
  assert.match(
    indexHtml,
    /<meta property="og:url" content="https:\/\/coloraricordi\.it\/"/
  );
  assert.match(
    indexHtml,
    /<meta property="og:image" content="https:\/\/coloraricordi\.it\/og-image\.jpg"/
  );

  const firebaseAppSrc = fs.readFileSync(
    path.join(
      ROOT_DIR,
      'web-app',
      'src',
      'modules',
      'database',
      'implementations',
      'firebaseAppInstance.ts'
    ),
    'utf8'
  );
  assert.match(firebaseAppSrc, /getDocFromServer\(doc\(db,\s*'test',\s*'connection'\)\)/);
  assert.match(firebaseAppSrc, /if\s*\(!auth\.currentUser\)\s*return;/);
  assert.equal(
    /^void testFirestoreConnection\(\);/m.test(firebaseAppSrc),
    false,
    'firebaseAppInstance.ts must not call testFirestoreConnection() at module top level'
  );

  const authCtxSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'web-app', 'src', 'modules', 'auth', 'AuthContext.tsx'),
    'utf8'
  );
  const adminCheckIdx = authCtxSrc.indexOf('if (session.isAdmin && authUser.email)');
  const callIdx = authCtxSrc.indexOf('testFirestoreConnection()');
  assert.ok(
    adminCheckIdx !== -1 && callIdx > adminCheckIdx,
    'AuthContext.tsx must call testFirestoreConnection() only inside verified admin branch'
  );

  // R4: fetchColoringApiClient.ts omits legacy preview-session copy
  const apiClientSrc = fs.readFileSync(
    path.join(
      ROOT_DIR,
      'web-app',
      'src',
      'modules',
      'coloring-api',
      'implementations',
      'fetchColoringApiClient.ts'
    ),
    'utf8'
  );
  assert.equal(
    apiClientSrc.includes('Sessione di anteprima'),
    false,
    'fetchColoringApiClient.ts must not contain legacy "Sessione di anteprima" copy'
  );
  assert.equal(
    apiClientSrc.includes('cookie/proxy'),
    false,
    'fetchColoringApiClient.ts must not contain legacy "cookie/proxy" copy'
  );

  // R5: infra/cloud_run.tf uses 1Gi memory, declares APP_BASE_URL, and does not pass runtime VITE_TURNSTILE_SITE_KEY
  const cloudRunTf = fs.readFileSync(
    path.join(ROOT_DIR, 'infra', 'cloud_run.tf'),
    'utf8'
  );
  assert.match(cloudRunTf, /memory\s*=\s*"1Gi"/);
  assert.match(cloudRunTf, /name\s*=\s*"APP_BASE_URL"/);
  assert.equal(
    /name\s*=\s*"VITE_TURNSTILE_SITE_KEY"/.test(cloudRunTf),
    false,
    'infra/cloud_run.tf must not declare runtime env VITE_TURNSTILE_SITE_KEY'
  );

  const firebaseTf = fs.readFileSync(
    path.join(ROOT_DIR, 'infra', 'firebase.tf'),
    'utf8'
  );
  assert.match(firebaseTf, /www\.\$\{var\.custom_domain\}/);
});

test('landing examples use zero-CLS skeleton before live fetch and per-image backdrop without bundled-to-live flip', () => {
  const appSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'web-app', 'src', 'App.tsx'),
    'utf8'
  );
  assert.match(
    appSrc,
    /useState<\s*readonly\s+ExampleTrioSlot\[\]\s*\|\s*null\s*>\(\s*null\s*\)/,
    'App.tsx must initialize landingExamples to null so bundled examples do not flash before live examples load'
  );
  assert.equal(
    /useState<[^>]*>\(\s*SITE_TEMPLATE\.examplesGallery\.items\s*\)/.test(appSrc),
    false,
    'App.tsx must not initialize landingExamples directly to SITE_TEMPLATE.examplesGallery.items'
  );
  assert.match(
    appSrc,
    /\.catch\(\(\)\s*=>\s*\{[\s\S]*SITE_TEMPLATE\.examplesGallery\.items/,
    'App.tsx must fall back to SITE_TEMPLATE.examplesGallery.items when live fetch fails'
  );
  assert.match(appSrc, /isExamplesLoading=\{landingExamples === null\}/);

  const carouselSrc = fs.readFileSync(
    path.join(
      ROOT_DIR,
      'web-app',
      'src',
      'components',
      'sections',
      'ExamplesCarousel.tsx'
    ),
    'utf8'
  );
  assert.match(carouselSrc, /loading\?:\s*boolean/);
  assert.match(carouselSrc, /aria-busy="true"/);
  assert.match(carouselSrc, /cs-skeleton/);
  assert.match(
    carouselSrc,
    /\[commitSettledSlide,\s*items\.length,\s*loading\]/,
    'ExamplesCarousel.tsx must re-bind scroll listeners when transitioning out of loading state'
  );

  const trioSrc = fs.readFileSync(
    path.join(
      ROOT_DIR,
      'web-app',
      'src',
      'components',
      'sections',
      'ExampleTrio.tsx'
    ),
    'utf8'
  );
  assert.match(trioSrc, /cs-skeleton/);
  assert.match(trioSrc, /img\?\.complete\s*&&\s*img\.naturalWidth\s*>\s*0/);

  const mainCss = fs.readFileSync(
    path.join(ROOT_DIR, 'web-app', 'src', 'styles', 'main.css'),
    'utf8'
  );
  assert.match(mainCss, /\.cs-skeleton\s*\{/);
  assert.match(
    mainCss,
    /@media\s*\(\s*prefers-reduced-motion:\s*no-preference\s*\)\s*\{\s*\.cs-skeleton\s*\{[^}]*animation:\s*cs-skeleton-pulse/,
    'main.css must opt .cs-skeleton animation into prefers-reduced-motion: no-preference'
  );
  assert.match(mainCss, /\.cs-carousel-nav:disabled\s*\{/);
  const forcedColorsIdx = mainCss.indexOf('@media (forced-colors: active)');
  assert.ok(forcedColorsIdx !== -1);
  const forcedColorsBlock = mainCss.slice(forcedColorsIdx);
  assert.match(forcedColorsBlock, /\.cs-skeleton\s*\{/);
  assert.match(forcedColorsBlock, /\.cs-carousel-nav:disabled/);
});

test('CreatorSection rights consent explains 18+, photo rights, consent of depicted people, and non-storage/no-AI-training note', () => {
  const siteTemplateSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'web-app', 'src', 'config', 'siteTemplate.ts'),
    'utf8'
  );
  assert.match(
    siteTemplateSrc,
    /rightsLabel:\s*'Ho almeno 18 anni[^']*diritto di usare[^']*consenso delle persone ritratte\.?'/
  );
  assert.match(
    siteTemplateSrc,
    /rightsPrivacyNote:\s*'[^']*non vengono salvate[^']*addestrare[^']*'/
  );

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
  assert.match(creatorSrc, /aria-describedby="creator-rights-privacy-note"/);
  assert.match(creatorSrc, /id="creator-rights-privacy-note"/);
  assert.match(creatorSrc, /creator\.rightsPrivacyNote/);
});

test('resolveCanonicalWwwRedirectUrl redirects www alias to canonical apex and prevents open redirects', () => {
  assert.equal(
    resolveCanonicalWwwRedirectUrl(
      'www.coloraricordi.it',
      '/privacy?ref=1',
      'https://coloraricordi.it'
    ),
    'https://coloraricordi.it/privacy?ref=1'
  );
  assert.equal(
    resolveCanonicalWwwRedirectUrl(
      'www.coloraricordi.it:443',
      '/',
      'https://coloraricordi.it/'
    ),
    'https://coloraricordi.it/'
  );
  assert.equal(
    resolveCanonicalWwwRedirectUrl(
      'www.coloraricordi.it',
      '//evil.com/phish',
      'https://coloraricordi.it'
    ),
    'https://coloraricordi.it/'
  );
  assert.equal(
    resolveCanonicalWwwRedirectUrl(
      'coloraricordi.it',
      '/privacy',
      'https://coloraricordi.it'
    ),
    null
  );
  assert.equal(
    resolveCanonicalWwwRedirectUrl(
      'colorastoria-ndqkmbrxia-ew.a.run.app',
      '/',
      'https://coloraricordi.it'
    ),
    null
  );
  assert.equal(
    resolveCanonicalWwwRedirectUrl(
      'localhost',
      '/',
      'https://coloraricordi.it'
    ),
    null
  );
  assert.equal(
    resolveCanonicalWwwRedirectUrl('www.coloraricordi.it', '/', ''),
    null
  );
  assert.equal(
    resolveCanonicalWwwRedirectUrl(
      'www.localhost',
      '/',
      'http://localhost:3000'
    ),
    null
  );
});

test('fake-door packages, admin tab, Firestore rules, and blueprint stay aligned', () => {
  assert.deepEqual(
    CREDIT_PACKAGES.map((pkg) => ({
      id: pkg.id,
      credits: pkg.credits,
      priceCents: pkg.priceCents,
    })),
    [
      { id: 'mini_3', credits: 3, priceCents: 190 },
      { id: 'standard_6', credits: 6, priceCents: 290 },
      { id: 'convenienza_12', credits: 12, priceCents: 490 },
    ]
  );

  assert.equal(
    ADMIN_TABS.some((tab) => tab.id === 'fake-door'),
    true,
    'ADMIN_TABS must include fake-door'
  );
  assert.equal(parseAdminTabFromSearch('?tab=fake-door'), 'fake-door');

  const rules = fs.readFileSync(path.join(ROOT_DIR, 'firestore.rules'), 'utf8');
  for (const col of [
    'fake_door_intents',
    'fake_door_trials',
  ]) {
    assert.match(
      rules,
      new RegExp(`match\\s+/${col}/\\{[^}]+\\}\\s*\\{\\s*allow\\s+read,\\s*write:\\s*if\\s+false;`, 's'),
      `firestore.rules must block client access on /${col}`
    );
  }

  const blueprint = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, 'firebase-blueprint.json'), 'utf8')
  ) as {
    entities: Record<string, unknown>;
    firestore: Record<string, unknown>;
  };

  for (const entity of ['FakeDoorIntent', 'FakeDoorTrial']) {
    assert.ok(
      blueprint.entities[entity],
      `firebase-blueprint.json missing entity ${entity}`
    );
  }
  for (const fsPath of [
    '/fake_door_intents/{intentId}',
    '/fake_door_trials/{trialId}',
  ]) {
    assert.ok(
      blueprint.firestore[fsPath],
      `firebase-blueprint.json missing firestore path ${fsPath}`
    );
  }
});

test('Fake Door launch removes top hero beta banner and gates beta invite UI behind betaInvitesEnabled', () => {
  const hiddenInvitesTabs = getVisibleAdminTabs({ betaInvitesEnabled: false });
  assert.equal(
    hiddenInvitesTabs.some((tab) => tab.id === 'invites'),
    false,
    'getVisibleAdminTabs({ betaInvitesEnabled: false }) must hide invites tab'
  );
  const shownInvitesTabs = getVisibleAdminTabs({ betaInvitesEnabled: true });
  assert.equal(
    shownInvitesTabs.some((tab) => tab.id === 'invites'),
    true,
    'getVisibleAdminTabs({ betaInvitesEnabled: true }) must include invites tab'
  );

  const siteTemplateSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'web-app', 'src', 'config', 'siteTemplate.ts'),
    'utf8'
  );
  assert.equal(
    siteTemplateSrc.includes('Beta aperta · 1 pagina gratis in prova'),
    false,
    'siteTemplate.ts must not contain removed top hero banner copy'
  );
  assert.equal(
    siteTemplateSrc.includes('heroPillLabel'),
    false,
    'siteTemplate.ts must remove heroPillLabel'
  );

  const heroSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'web-app', 'src', 'components', 'sections', 'HeroSection.tsx'),
    'utf8'
  );
  assert.equal(
    heroSrc.includes('heroPillLabel'),
    false,
    'HeroSection.tsx must not reference heroPillLabel'
  );
  assert.match(heroSrc, /betaInvitesEnabled/);

  const footerSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'web-app', 'src', 'components', 'sections', 'SiteFooter.tsx'),
    'utf8'
  );
  assert.match(footerSrc, /showBetaInvites\s*\?\s*\(/);

  const creatorSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'web-app', 'src', 'components', 'sections', 'CreatorSection.tsx'),
    'utf8'
  );
  assert.match(creatorSrc, /betaInvitesEnabled[\s\S]*inviteDiscreetLink/);

  const adminFakeDoorSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'web-app', 'src', 'components', 'AdminFakeDoorPanel.tsx'),
    'utf8'
  );
  assert.match(adminFakeDoorSrc, /Azzera metriche/);
  assert.match(adminFakeDoorSrc, /resetMetrics/);
});

test('UX flow continuity fixes: Fake Door deferred commit, generating status panel, 0-credit result guard, modal & feedback protection', () => {
  const betaModalSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'web-app', 'src', 'components', 'FakeDoorBetaModal.tsx'),
    'utf8'
  );
  assert.match(betaModalSrc, /closedByMode="closerequest"/);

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
  assert.match(creatorSrc, /pendingFakeDoorSession/);
  assert.match(creatorSrc, /canGenerateAnother/);
  assert.match(creatorSrc, /canGenerateNow/);
  assert.match(creatorSrc, /creator\.generatingTitle/);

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
  assert.match(freeBooksSrc, /betaInvitesEnabled\s*\?/);
  const zoomModalIdx = freeBooksSrc.indexOf('open={Boolean(zoomPage)}');
  assert.ok(zoomModalIdx !== -1, 'FreeBooksSection.tsx must define zoom ModalDialog');
  const zoomModalBlock = freeBooksSrc.slice(zoomModalIdx);
  assert.match(zoomModalBlock, /downloadError/);

  const feedbackCtaSrc = fs.readFileSync(
    path.join(
      ROOT_DIR,
      'web-app',
      'src',
      'components',
      'sections',
      'FeedbackCtaSection.tsx'
    ),
    'utf8'
  );
  assert.match(feedbackCtaSrc, /closedByMode=\{isFormDirty \? 'none' : 'any'\}/);
  assert.match(feedbackCtaSrc, /onBlockedDismiss/);

  const appSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'web-app', 'src', 'App.tsx'),
    'utf8'
  );
  assert.match(appSrc, /hidden=\{route\.kind === 'legal'\}/);
});

