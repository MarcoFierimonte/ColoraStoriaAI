import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { WifiOff, X } from 'lucide-react';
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
  BUNDLED_EXAMPLE_SLOTS_BY_ID,
  SITE_TEMPLATE,
  type CategoryTagItem,
  type ExampleTrioSlot,
} from './config/siteTemplate';
import {
  CreatorSection,
  FeedbackCtaSection,
  FreeBooksSection,
  HeroSection,
  HowItWorksSection,
  Navbar,
  SiteFooter,
} from './components/sections';
import { UiCard, UiIcon } from './components/ui';
import { useAuth } from './modules/auth';
import {
  fetchAccessSessionApi,
  redeemInviteApi,
  type AccessSessionResponse,
  type BetaInviteQuota,
} from './modules/beta-access';
import type { AdminTelemetry } from './modules/coloring-api';
import type { FakeDoorTrialQuota } from './modules/fake-door';
import {
  freeBooksClient,
  type LandingExampleCategory,
  type LandingExamplePublicDto,
} from './modules/free-books';
import { useOnlineStatus, usePwaInstall } from './modules/pwa';

export interface UtmAttribution {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  referrerHost?: string;
}

const UTM_STORAGE_KEY = 'cs_utm_attribution_v1';

function captureUtmAttribution(): UtmAttribution {
  try {
    const existingRaw =
      typeof sessionStorage !== 'undefined'
        ? sessionStorage.getItem(UTM_STORAGE_KEY)
        : null;
    const stored: UtmAttribution = existingRaw
      ? (JSON.parse(existingRaw) as UtmAttribution)
      : {};

    const params = new URLSearchParams(window.location.search);
    const utmSource =
      params.get('utm_source')?.trim().slice(0, 80) || stored.utmSource;
    const utmMedium =
      params.get('utm_medium')?.trim().slice(0, 80) || stored.utmMedium;
    const utmCampaign =
      params.get('utm_campaign')?.trim().slice(0, 80) || stored.utmCampaign;

    let referrerHost = stored.referrerHost;
    if (!referrerHost && document.referrer) {
      try {
        const refHost = new URL(document.referrer).hostname.toLowerCase();
        if (refHost && refHost !== window.location.hostname.toLowerCase()) {
          referrerHost = refHost.slice(0, 80);
        }
      } catch {
        // Ignore malformed referrer URL
      }
    }

    const next: UtmAttribution = {
      ...(utmSource ? { utmSource } : {}),
      ...(utmMedium ? { utmMedium } : {}),
      ...(utmCampaign ? { utmCampaign } : {}),
      ...(referrerHost ? { referrerHost } : {}),
    };

    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(UTM_STORAGE_KEY, JSON.stringify(next));
    }
    return next;
  } catch {
    return {};
  }
}

const AdminPage = lazy(() =>
  import('./components/AdminPage').then((m) => ({ default: m.AdminPage }))
);
const LegalPage = lazy(() =>
  import('./components/LegalPage').then((m) => ({ default: m.LegalPage }))
);

const HOME_TITLE = 'ColoraRicordi — da foto a pagina da colorare';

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
  kind: 'home' | 'legal' | 'admin';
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
    betaInvitesEnabled,
    idToken,
    authNotice,
    signOutUser,
    clearAuthNotice,
  } = useAuth();

  const [route, setRoute] = useState<RouteState>(() => readCurrentRoute());
  const [utmAttribution] = useState<UtmAttribution>(() =>
    captureUtmAttribution()
  );
  const [latestTelemetry, setLatestTelemetry] = useState<AdminTelemetry | null>(
    null
  );
  const [accessSession, setAccessSession] =
    useState<AccessSessionResponse | null>(null);
  const [inviteBanner, setInviteBanner] = useState<InviteBanner | null>(null);

  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [landingExamples, setLandingExamples] = useState<
    readonly ExampleTrioSlot[] | null
  >(null);
  const [creatorScrollSeq, setCreatorScrollSeq] = useState(0);
  const isOnline = useOnlineStatus();
  const pwaInstall = usePwaInstall();

  const sessionMutationSeqRef = useRef(0);
  const initialInviteHandledRef = useRef(false);
  const creatorSectionRef = useRef<HTMLElement | null>(null);
  const creatorHeadingRef = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => {
    const onPopState = () => {
      setRoute(readCurrentRoute());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (route.kind === 'admin') {
      document.title = 'Console Admin — ColoraRicordi';
    } else if (route.kind === 'legal' && route.legalSlug) {
      document.title = `${LEGAL_ROUTES[route.legalSlug].title} — ColoraRicordi`;
    } else {
      document.title = HOME_TITLE;
    }

    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) {
      const targetPath =
        route.kind === 'admin'
          ? ADMIN_BASE_PATH
          : route.kind === 'legal' && route.legalSlug
            ? LEGAL_ROUTES[route.legalSlug].path
            : '/';
      canonical.setAttribute('href', `${window.location.origin}${targetPath}`);
    }
  }, [route]);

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
    if (route.kind !== 'home' || landingExamples !== null) return;
    let cancelled = false;
    void freeBooksClient
      .listPublicLandingExamples()
      .then((list) => {
        if (cancelled) return;
        setLandingExamples(
          list.length > 0
            ? list.map(mapLandingExampleDtoToSlot)
            : SITE_TEMPLATE.examplesGallery.items
        );
      })
      .catch(() => {
        if (cancelled) return;
        setLandingExamples(
          (prev) => prev ?? SITE_TEMPLATE.examplesGallery.items
        );
      });
    return () => {
      cancelled = true;
    };
  }, [route.kind, landingExamples]);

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
    if (initialInviteHandledRef.current || !accessSession) return;
    initialInviteHandledRef.current = true;

    const params = new URLSearchParams(window.location.search);
    const inviteCode = params.get('invite')?.trim();
    if (!inviteCode) return;

    params.delete('invite');
    const remainingSearch = params.toString();
    const cleanUrl = `${window.location.pathname}${remainingSearch ? `?${remainingSearch}` : ''}${window.location.hash}`;
    window.history.replaceState(null, '', cleanUrl);

    if (!accessSession.betaInvitesEnabled) return;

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
  }, [accessSession]);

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

  const handleAccessSessionChange = (nextSession: AccessSessionResponse) => {
    sessionMutationSeqRef.current += 1;
    setAccessSession(nextSession);
    setInviteBanner(null);
  };

  const handleInviteQuotaUpdate = (nextQuota: BetaInviteQuota) => {
    sessionMutationSeqRef.current += 1;
    setAccessSession((prev) => ({
      inviteRequired: prev?.inviteRequired ?? true,
      betaInvitesEnabled: prev?.betaInvitesEnabled ?? false,
      hasAccess: nextQuota.remainingGenerations > 0,
      accessSource: nextQuota.remainingGenerations > 0 ? 'invite' : 'none',
      invite: nextQuota,
      fakeDoorEnabled: prev?.fakeDoorEnabled ?? false,
      fakeDoorTrial: prev?.fakeDoorTrial ?? null,
    }));
  };

  const handleFakeDoorTrialUpdate = (nextTrial: FakeDoorTrialQuota) => {
    sessionMutationSeqRef.current += 1;
    setAccessSession((prev) => ({
      inviteRequired: prev?.inviteRequired ?? false,
      betaInvitesEnabled: prev?.betaInvitesEnabled ?? false,
      hasAccess: nextTrial.remainingGenerations > 0,
      accessSource:
        nextTrial.remainingGenerations > 0 ? 'fake_door_gift' : 'none',
      invite: null,
      fakeDoorEnabled: prev?.fakeDoorEnabled ?? true,
      fakeDoorTrial: nextTrial,
    }));
  };

  const safeSlideIndex =
    landingExamples && landingExamples.length > 0
      ? Math.max(0, Math.min(landingExamples.length - 1, activeSlideIndex))
      : 0;

  return (
    <div className="min-h-screen flex flex-col bg-[var(--cs-bg)] text-[var(--cs-ink)]">
      <Navbar
        isOnAdminPage={route.kind === 'admin'}
        onLogoClick={() => navigateToPath('/')}
      />

      {!isOnline ? (
        <div className="cs-wrap pt-2" role="status">
          <UiCard
            tone="yellow"
            padding="compact"
            className="flex items-center gap-2.5 text-sm font-bold"
          >
            <UiIcon icon={WifiOff} size="sm" />
            <span>
              Sei offline: serve una connessione internet per creare nuove pagine
              o scaricare i PDF.
            </span>
          </UiCard>
        </div>
      ) : null}

      {inviteBanner ? (
        <div className="cs-wrap pt-2" role="status">
          <UiCard
            tone={inviteBanner.tone}
            padding="compact"
            className="flex items-center justify-between gap-3 text-sm font-bold"
          >
            <span>{inviteBanner.text}</span>
            <button
              type="button"
              onClick={() => setInviteBanner(null)}
              aria-label="Chiudi avviso invito"
              className="rounded-[8px] border-2 border-[var(--cs-border)] bg-white p-1 hover:bg-[var(--cs-bg)] cursor-pointer shrink-0"
            >
              <UiIcon icon={X} size="sm" />
            </button>
          </UiCard>
        </div>
      ) : null}

      {authNotice ? (
        <div className="cs-wrap pt-2" role="status">
          <UiCard
            tone="yellow"
            padding="compact"
            className="flex items-center justify-between gap-3 text-sm font-bold"
          >
            <span>{authNotice}</span>
            <button
              type="button"
              onClick={clearAuthNotice}
              aria-label="Chiudi avviso"
              className="rounded-[8px] border-2 border-[var(--cs-border)] bg-white p-1 hover:bg-[var(--cs-bg)] cursor-pointer shrink-0"
            >
              <UiIcon icon={X} size="sm" />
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
        ) : (
          <>
            {route.kind === 'legal' && route.legalSlug ? (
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
            ) : null}
            <div hidden={route.kind === 'legal'}>
              <HeroSection
                isAdmin={isAdmin}
                accessSession={accessSession}
                examplesItems={landingExamples ?? undefined}
                isExamplesLoading={landingExamples === null}
                activeSlideIndex={safeSlideIndex}
                onActiveSlideChange={setActiveSlideIndex}
              />
              <HowItWorksSection />
              <CreatorSection
                sectionRef={creatorSectionRef}
                headingRef={creatorHeadingRef}
                accessSession={accessSession}
                onAccessSessionChange={handleAccessSessionChange}
                onInviteQuotaUpdate={handleInviteQuotaUpdate}
                onFakeDoorTrialUpdate={handleFakeDoorTrialUpdate}
                utmAttribution={utmAttribution}
                onTelemetryGenerated={setLatestTelemetry}
              />
              <FreeBooksSection
                betaInvitesEnabled={Boolean(accessSession?.betaInvitesEnabled)}
              />
              <FeedbackCtaSection />
            </div>
          </>
        )}
      </main>

      <SiteFooter
        isAdmin={isAdmin}
        showBetaInvites={betaInvitesEnabled}
        isOnAdminPage={route.kind === 'admin'}
        userEmail={user?.email ?? null}
        canInstallApp={pwaInstall.canInstall}
        isInstallingApp={pwaInstall.isInstalling}
        installStatusMessage={pwaInstall.statusMessage}
        onInstallApp={pwaInstall.triggerInstall}
        onNavigateHome={() => navigateToPath('/')}
        onNavigateLegal={(slug) => navigateToPath(LEGAL_ROUTES[slug].path)}
        onNavigateAdmin={(tab) => navigateToAdmin(tab ?? 'prompt-lab')}
        onSignOut={() => void signOutUser()}
      />
    </div>
  );
}
