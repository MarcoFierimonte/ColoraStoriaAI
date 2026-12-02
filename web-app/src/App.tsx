import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  ADMIN_BASE_PATH,
  buildAdminUrl,
  isAdminPath,
  parseAdminRunIdFromSearch,
  parseAdminTabFromSearch,
  type AdminServiceTab,
} from './config/adminRoutes';
import {
  LEGAL_ROUTES,
  parseLegalSlugFromPathname,
  type LegalRouteSlug,
} from './config/legalRoutes';
import {
  PREVIEW_DESIGN_PATH,
  isPreviewDesignPath,
} from './config/previewRoute';
import {
  BUNDLED_EXAMPLE_SLOTS_BY_ID,
  SITE_TEMPLATE,
  type CategoryTagItem,
  type ExampleTrioSlot,
} from './config/siteTemplate';
import {
  BottomCtaSection,
  CategoriesSection,
  CreatorSection,
  FreeBooksSection,
  HeroSection,
  HowItWorksSection,
  Navbar,
  SiteFooter,
} from './components/sections';
import { UiButton, UiCard } from './components/ui';
import { useAuth } from './modules/auth';
import {
  fetchAccessSessionApi,
  redeemInviteApi,
  type AccessSessionResponse,
  type BetaInviteQuota,
} from './modules/beta-access';
import type { AdminTelemetry } from './modules/coloring-api';
import {
  freeBooksClient,
  type LandingExampleCategory,
  type LandingExamplePublicDto,
} from './modules/free-books';

const AdminPage = lazy(() =>
  import('./components/AdminPage').then((m) => ({ default: m.AdminPage }))
);
const LegalPage = lazy(() =>
  import('./components/LegalPage').then((m) => ({ default: m.LegalPage }))
);
const PreviewPage = lazy(() =>
  import('./components/preview').then((m) => ({ default: m.PreviewPage }))
);

const HOME_TITLE = 'ColoraStoria — da foto a pagina da colorare';

const CATEGORY_TONES: Record<LandingExampleCategory, CategoryTagItem['tone']> = {
  Animali: 'yellow',
  Giocattoli: 'pink',
  Paesaggi: 'mint',
  Persone: 'lavender',
};

const CREATIVE_THEME_LABELS: Record<string, string> = {
  pirati: 'Pirati',
  unicorni: 'Unicorni',
  draghi: 'Draghi',
  spazio: 'Spazio',
  dinosauri: 'Dinosauri',
  principessa: 'Principessa',
};

function mapLandingExampleDtoToSlot(
  dto: LandingExamplePublicDto
): ExampleTrioSlot {
  const photoBundled = dto.bundledPhotoSlug
    ? BUNDLED_EXAMPLE_SLOTS_BY_ID[dto.bundledPhotoSlug]
    : undefined;
  const faithfulBundled = dto.bundledFaithfulSlug
    ? BUNDLED_EXAMPLE_SLOTS_BY_ID[dto.bundledFaithfulSlug]
    : undefined;
  const creativeBundled = dto.bundledCreativeSlug
    ? BUNDLED_EXAMPLE_SLOTS_BY_ID[dto.bundledCreativeSlug]
    : undefined;

  const themeLabel = dto.creativeThemeId
    ? CREATIVE_THEME_LABELS[dto.creativeThemeId] ?? dto.creativeThemeId
    : undefined;
  const creativeLabel = themeLabel ? `Creativa · ${themeLabel}` : 'Creativa';

  return {
    id: dto.id,
    title: dto.title,
    categoryLabel: dto.categoryLabel,
    categoryTone: CATEGORY_TONES[dto.categoryLabel] ?? 'yellow',
    ...(themeLabel ? { creativeThemeLabel: themeLabel } : {}),
    ariaLabel: `Esempio ${dto.title}: foto originale con pagina da colorare`,
    photoLabel: 'Foto',
    faithfulLabel: 'Fedele',
    creativeLabel,
    photoSrc:
      photoBundled?.photoSrc ??
      freeBooksClient.getLandingExampleAssetUrl(dto.id, 'photo', dto.updatedAtMs),
    photoAlt: photoBundled?.photoAlt ?? `Foto originale: ${dto.title}`,
    ...(dto.hasFaithful
      ? {
          faithfulSrc:
            faithfulBundled?.faithfulSrc ??
            freeBooksClient.getLandingExampleAssetUrl(
              dto.id,
              'faithful',
              dto.updatedAtMs
            ),
          faithfulAlt:
            faithfulBundled?.faithfulAlt ??
            `Disegno da colorare fedele: ${dto.title}`,
        }
      : {}),
    ...(dto.hasCreative
      ? {
          creativeSrc:
            creativeBundled?.creativeSrc ??
            freeBooksClient.getLandingExampleAssetUrl(
              dto.id,
              'creative',
              dto.updatedAtMs
            ),
          creativeAlt:
            creativeBundled?.creativeAlt ??
            `Disegno da colorare creativo: ${dto.title}`,
        }
      : {}),
    photoWidth: 960,
    photoHeight: 720,
    drawingWidth: 720,
    drawingHeight: 960,
  };
}

interface InviteBanner {
  tone: 'mint' | 'danger';
  text: string;
}

interface RouteState {
  kind: 'home' | 'preview' | 'legal' | 'admin';
  legalSlug: LegalRouteSlug | null;
  adminTab: AdminServiceTab;
  adminRunId: string | null;
}

function readCurrentRoute(): RouteState {
  if (typeof window === 'undefined') {
    return {
      kind: 'home',
      legalSlug: null,
      adminTab: 'prompt-lab',
      adminRunId: null,
    };
  }
  const { pathname, search } = window.location;
  if (isAdminPath(pathname)) {
    return {
      kind: 'admin',
      legalSlug: null,
      adminTab: parseAdminTabFromSearch(search),
      adminRunId: parseAdminRunIdFromSearch(search),
    };
  }
  if (isPreviewDesignPath(pathname)) {
    return {
      kind: 'preview',
      legalSlug: null,
      adminTab: 'prompt-lab',
      adminRunId: null,
    };
  }
  const legalSlug = parseLegalSlugFromPathname(pathname);
  if (legalSlug) {
    return {
      kind: 'legal',
      legalSlug,
      adminTab: 'prompt-lab',
      adminRunId: null,
    };
  }
  return {
    kind: 'home',
    legalSlug: null,
    adminTab: 'prompt-lab',
    adminRunId: null,
  };
}

export default function App() {
  const {
    user,
    authReady,
    isAdmin,
    idToken,
    authNotice,
    signOutUser,
    clearAuthNotice,
  } = useAuth();

  const [route, setRoute] = useState<RouteState>(() => readCurrentRoute());
  const [latestTelemetry, setLatestTelemetry] = useState<AdminTelemetry | null>(
    null
  );
  const [accessSession, setAccessSession] =
    useState<AccessSessionResponse | null>(null);
  const [inviteBanner, setInviteBanner] = useState<InviteBanner | null>(null);

  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [landingExamples, setLandingExamples] = useState<
    readonly ExampleTrioSlot[]
  >(SITE_TEMPLATE.examplesGallery.items);
  const [scrollRequest, setScrollRequest] = useState<{
    index: number;
    seq: number;
  } | null>(null);
  const [heroCtaVisible, setHeroCtaVisible] = useState(true);
  const [creatorSectionVisible, setCreatorSectionVisible] = useState(false);
  const [bottomCtaVisible, setBottomCtaVisible] = useState(false);
  const [creatorScrollSeq, setCreatorScrollSeq] = useState(0);

  const sessionMutationSeqRef = useRef(0);
  const initialInviteHandledRef = useRef(false);
  const carouselSectionRef = useRef<HTMLElement | null>(null);
  const heroCtaSentinelRef = useRef<HTMLDivElement | null>(null);
  const creatorSectionRef = useRef<HTMLElement | null>(null);
  const creatorHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const bottomCtaSentinelRef = useRef<HTMLDivElement | null>(null);
  const scrollSeqRef = useRef(0);

  useEffect(() => {
    const onPopState = () => {
      setRoute(readCurrentRoute());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (route.kind === 'admin') {
      document.title = 'Console Admin — ColoraStoria';
    } else if (route.kind === 'preview') {
      document.title = 'Anteprima nuovo design — ColoraStoria';
    } else if (route.kind === 'legal' && route.legalSlug) {
      document.title = `${LEGAL_ROUTES[route.legalSlug].title} — ColoraStoria`;
    } else {
      document.title = HOME_TITLE;
    }

    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) {
      const targetPath =
        route.kind === 'admin'
          ? ADMIN_BASE_PATH
          : route.kind === 'preview'
            ? PREVIEW_DESIGN_PATH
            : route.kind === 'legal' && route.legalSlug
              ? LEGAL_ROUTES[route.legalSlug].path
              : '/';
      canonical.setAttribute('href', `${window.location.origin}${targetPath}`);
    }
  }, [route]);

  useEffect(() => {
    if (route.kind !== 'home') {
      setHeroCtaVisible(true);
      setCreatorSectionVisible(false);
      setBottomCtaVisible(false);
      return;
    }
    if (typeof IntersectionObserver === 'undefined') return;

    const heroTarget = heroCtaSentinelRef.current;
    const creatorTarget = creatorSectionRef.current;
    const bottomTarget = bottomCtaSentinelRef.current;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.target === heroTarget) {
            setHeroCtaVisible(entry.isIntersecting);
          } else if (entry.target === creatorTarget) {
            setCreatorSectionVisible(entry.isIntersecting);
          } else if (entry.target === bottomTarget) {
            setBottomCtaVisible(entry.isIntersecting);
          }
        }
      },
      { threshold: 0.1 }
    );

    if (heroTarget) observer.observe(heroTarget);
    if (creatorTarget) observer.observe(creatorTarget);
    if (bottomTarget) observer.observe(bottomTarget);

    return () => observer.disconnect();
  }, [route.kind]);

  useEffect(() => {
    if (route.kind !== 'home' || creatorScrollSeq === 0) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    creatorSectionRef.current?.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'start',
    });
    creatorHeadingRef.current?.focus({ preventScroll: true });
  }, [route.kind, creatorScrollSeq]);

  useEffect(() => {
    if (route.kind !== 'home' && route.kind !== 'preview') return;
    let cancelled = false;
    void freeBooksClient
      .listPublicLandingExamples()
      .then((list) => {
        if (cancelled || list.length === 0) return;
        setLandingExamples(list.map(mapLandingExampleDtoToSlot));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [route.kind]);

  useEffect(() => {
    if (!authReady) return;

    const seq = ++sessionMutationSeqRef.current;
    void fetchAccessSessionApi(idToken).then((session) => {
      if (sessionMutationSeqRef.current === seq) {
        setAccessSession(session);
      }
    });
  }, [authReady, isAdmin, idToken]);

  useEffect(() => {
    if (initialInviteHandledRef.current) return;
    initialInviteHandledRef.current = true;

    const params = new URLSearchParams(window.location.search);
    const inviteCode = params.get('invite')?.trim();
    if (!inviteCode) return;

    params.delete('invite');
    const remainingSearch = params.toString();
    const cleanUrl = `${window.location.pathname}${remainingSearch ? `?${remainingSearch}` : ''}${window.location.hash}`;
    window.history.replaceState(null, '', cleanUrl);

    void redeemInviteApi(inviteCode)
      .then((session) => {
        sessionMutationSeqRef.current += 1;
        setAccessSession(session);
        setCreatorScrollSeq((seq) => seq + 1);
        if (session.invite) {
          setInviteBanner({
            tone: 'mint',
            text: `Invito «${session.invite.label}» attivo: ${session.invite.remainingGenerations} su ${session.invite.maxGenerations} generazioni disponibili.`,
          });
        }
      })
      .catch((err) => {
        setCreatorScrollSeq((seq) => seq + 1);
        setInviteBanner({
          tone: 'danger',
          text:
            err instanceof Error
              ? err.message
              : 'Codice invito non valido o scaduto.',
        });
      });
  }, []);

  const navigateToPath = useCallback((url: string, replace = false) => {
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (currentUrl !== url) {
      if (replace) {
        window.history.replaceState(null, '', url);
      } else {
        window.history.pushState(null, '', url);
      }
    }
    setRoute(readCurrentRoute());
    if (!replace) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const navigateToAdmin = useCallback(
    (tab: AdminServiceTab = 'prompt-lab', runId?: string | null) => {
      navigateToPath(buildAdminUrl(tab, runId));
    },
    [navigateToPath]
  );

  const handleAdminRunSelected = useCallback(
    (runId: string | null) => {
      navigateToPath(buildAdminUrl('prompt-lab', runId), true);
    },
    [navigateToPath]
  );

  const handleSelectCategory = useCallback(
    (categoryLabel: string) => {
      const items = landingExamples;
      const matchingIndices = items.reduce<number[]>((acc, item, index) => {
        if (item.categoryLabel === categoryLabel) {
          acc.push(index);
        }
        return acc;
      }, []);

      if (items.length === 0) return;

      const currentMatchPos = matchingIndices.indexOf(activeSlideIndex);
      const nextIndex =
        matchingIndices.length === 0
          ? (activeSlideIndex + 1) % items.length
          : currentMatchPos >= 0
            ? matchingIndices[(currentMatchPos + 1) % matchingIndices.length]
            : matchingIndices[0];

      scrollSeqRef.current += 1;
      setScrollRequest({ index: nextIndex, seq: scrollSeqRef.current });

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      carouselSectionRef.current?.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'nearest',
      });
    },
    [activeSlideIndex, landingExamples]
  );

  const scrollToCreator = useCallback(() => {
    if (route.kind !== 'home') {
      navigateToPath('/');
    }
    setCreatorScrollSeq((seq) => seq + 1);
  }, [navigateToPath, route.kind]);

  const handleAccessSessionChange = (nextSession: AccessSessionResponse) => {
    sessionMutationSeqRef.current += 1;
    setAccessSession(nextSession);
    setInviteBanner(null);
  };

  const handleInviteQuotaUpdate = (nextQuota: BetaInviteQuota) => {
    sessionMutationSeqRef.current += 1;
    setAccessSession((prev) => ({
      inviteRequired: prev?.inviteRequired ?? true,
      hasAccess: nextQuota.remainingGenerations > 0,
      accessSource: nextQuota.remainingGenerations > 0 ? 'invite' : 'none',
      invite: nextQuota,
    }));
  };

  const safeSlideIndex = Math.max(
    0,
    Math.min(landingExamples.length - 1, activeSlideIndex)
  );
  const activeCategoryLabel = landingExamples[safeSlideIndex]?.categoryLabel;
  const showMobileDock =
    route.kind === 'home' &&
    !heroCtaVisible &&
    !creatorSectionVisible &&
    !bottomCtaVisible;

  if (route.kind === 'preview') {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#fffbf2] text-[#1c1f3b] cs-wrap py-12">
            <UiCard className="p-6 text-center text-sm font-bold">
              Caricamento…
            </UiCard>
          </div>
        }
      >
        <PreviewPage
          isAdmin={isAdmin}
          userEmail={user?.email ?? null}
          authNotice={authNotice}
          inviteBanner={inviteBanner}
          accessSession={accessSession}
          examplesItems={landingExamples}
          onDismissInviteBanner={() => setInviteBanner(null)}
          onDismissAuthNotice={clearAuthNotice}
          onAccessSessionChange={handleAccessSessionChange}
          onInviteQuotaUpdate={handleInviteQuotaUpdate}
          onTelemetryGenerated={setLatestTelemetry}
          onSwitchToCurrent={() => navigateToPath('/')}
          onNavigateAdmin={(tab) => navigateToAdmin(tab ?? 'prompt-lab')}
          onNavigateLegal={(slug) => navigateToPath(LEGAL_ROUTES[slug].path)}
          onSignOut={() => void signOutUser()}
        />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--cs-bg)] text-[var(--cs-ink)]">
      <Navbar
        isAdmin={isAdmin}
        userEmail={user?.email ?? null}
        isOnAdminPage={route.kind === 'admin'}
        isOnHomePage={route.kind === 'home'}
        onLogoClick={() => navigateToPath('/')}
        onStartClick={scrollToCreator}
        onOpenPreview={() => navigateToPath(PREVIEW_DESIGN_PATH)}
        onNavigateAdmin={(tab) => navigateToAdmin(tab ?? 'prompt-lab')}
        onNavigateLegal={(slug) => navigateToPath(LEGAL_ROUTES[slug].path)}
        onSignOut={() => void signOutUser()}
      />

      {inviteBanner ? (
        <div className="cs-wrap pt-2" role="status">
          <UiCard
            tone={inviteBanner.tone}
            className="flex items-center justify-between gap-3 !py-2.5 !px-3.5 text-sm font-bold"
          >
            <span>{inviteBanner.text}</span>
            <button
              type="button"
              onClick={() => setInviteBanner(null)}
              aria-label="Chiudi avviso invito"
              className="rounded-[8px] border-2 border-[var(--cs-border)] bg-white p-1 hover:bg-[var(--cs-bg)] cursor-pointer shrink-0"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </UiCard>
        </div>
      ) : null}

      {authNotice ? (
        <div className="cs-wrap pt-2" role="status">
          <UiCard
            tone="yellow"
            className="flex items-center justify-between gap-3 !py-2.5 !px-3.5 text-sm font-bold"
          >
            <span>{authNotice}</span>
            <button
              type="button"
              onClick={clearAuthNotice}
              aria-label="Chiudi avviso"
              className="rounded-[8px] border-2 border-[var(--cs-border)] bg-white p-1 hover:bg-[var(--cs-bg)] cursor-pointer shrink-0"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </UiCard>
        </div>
      ) : null}

      <main className="flex-1">
        {route.kind === 'admin' ? (
          <Suspense
            fallback={
              <div className="cs-wrap py-12">
                <UiCard className="p-6 text-center text-sm font-bold">
                  Caricamento…
                </UiCard>
              </div>
            }
          >
            <AdminPage
              activeTab={route.adminTab}
              selectedRunId={route.adminRunId}
              latestTelemetry={latestTelemetry}
              onSelectTab={(tab) => navigateToAdmin(tab)}
              onSelectRunId={handleAdminRunSelected}
              onNavigateHome={() => navigateToPath('/')}
            />
          </Suspense>
        ) : route.kind === 'legal' && route.legalSlug ? (
          <Suspense
            fallback={
              <div className="cs-wrap py-12">
                <UiCard className="p-6 text-center text-sm font-bold">
                  Caricamento…
                </UiCard>
              </div>
            }
          >
            <LegalPage
              slug={route.legalSlug}
              onNavigateHome={() => navigateToPath('/')}
              onNavigateLegal={(slug) => navigateToPath(LEGAL_ROUTES[slug].path)}
            />
          </Suspense>
        ) : (
          <div className={showMobileDock ? 'pb-[84px] md:pb-0' : ''}>
            <HeroSection
              isAdmin={isAdmin}
              accessSession={accessSession}
              examplesItems={landingExamples}
              activeSlideIndex={safeSlideIndex}
              carouselScrollRequest={scrollRequest}
              carouselSectionRef={carouselSectionRef}
              ctaSentinelRef={heroCtaSentinelRef}
              onActiveSlideChange={setActiveSlideIndex}
              onStartClick={scrollToCreator}
            />
            <CreatorSection
              sectionRef={creatorSectionRef}
              headingRef={creatorHeadingRef}
              accessSession={accessSession}
              onAccessSessionChange={handleAccessSessionChange}
              onInviteQuotaUpdate={handleInviteQuotaUpdate}
              onTelemetryGenerated={setLatestTelemetry}
            />
            <CategoriesSection
              activeCategoryLabel={activeCategoryLabel}
              onSelectCategory={handleSelectCategory}
            />
            <FreeBooksSection />
            <HowItWorksSection />
            <div ref={bottomCtaSentinelRef}>
              <BottomCtaSection onStartClick={scrollToCreator} />
            </div>

            {showMobileDock ? (
              <div className="cs-mobile-dock md:hidden">
                <UiButton onClick={scrollToCreator}>
                  {SITE_TEMPLATE.hero.primaryCtaLabel}
                </UiButton>
              </div>
            ) : null}
          </div>
        )}
      </main>

      <SiteFooter
        isAdmin={isAdmin}
        userEmail={user?.email ?? null}
        onNavigateHome={() => navigateToPath('/')}
        onNavigateLegal={(slug) => navigateToPath(LEGAL_ROUTES[slug].path)}
        onNavigateAdmin={() => navigateToAdmin('prompt-lab')}
        onSignOut={() => void signOutUser()}
      />
    </div>
  );
}
