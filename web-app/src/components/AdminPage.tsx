import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  ArrowLeft,
  BarChart3,
  BookMarked,
  BookOpen,
  FlaskConical,
  LogIn,
  LogOut,
  MessageSquareText,
  Share2,
  ShieldCheck,
  Ticket,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';
import {
  ADMIN_BASE_PATH,
  ADMIN_TABS,
  buildAdminUrl,
  getVisibleAdminTabs,
  isAdminPath,
  parseAdminRunIdFromSearch,
  parseAdminTabFromSearch,
  type AdminServiceTab,
} from '../config/adminRoutes';
import { SITE_TEMPLATE } from '../config/siteTemplate';
import { useAuth } from '../modules/auth';
import type { AdminTelemetry } from '../modules/coloring-api';
import {
  promptEvalApiClient,
  PromptEvalWorkbench,
  type PromptEvalQuickSampleOption,
} from '../modules/prompt-eval';
import { AdminFakeDoorPanel } from './AdminFakeDoorPanel';
import { AdminFeedbackPanel } from './AdminFeedbackPanel';
import { AdminFreeBooksPanel } from './AdminFreeBooksPanel';
import { AdminInvitesPanel } from './AdminInvitesPanel';
import { AdminPinterestGuidePanel } from './AdminPinterestGuidePanel';
import { AdminSocialPanel } from './AdminSocialPanel';
import { AdminTelemetryPanel } from './AdminTelemetryPanel';
import { UiBadge, UiButton, UiCard, UiIcon, UiTabs, type UiTabItem } from './ui';

export {
  ADMIN_BASE_PATH,
  ADMIN_TABS,
  buildAdminUrl,
  isAdminPath,
  parseAdminRunIdFromSearch,
  parseAdminTabFromSearch,
  type AdminServiceTab,
};

const ADMIN_TAB_ICONS: Record<AdminServiceTab, LucideIcon> = {
  'prompt-lab': FlaskConical,
  'free-books': BookOpen,
  social: Share2,
  'pinterest-guide': BookMarked,
  invites: Ticket,
  'fake-door': TrendingUp,
  feedback: MessageSquareText,
  telemetry: BarChart3,
};

export interface AdminPageProps {
  activeTab: AdminServiceTab;
  selectedRunId: string | null;
  latestTelemetry: AdminTelemetry | null;
  onSelectTab: (tab: AdminServiceTab) => void;
  onSelectRunId: (runId: string | null) => void;
  onNavigateHome: () => void;
}

export function AdminPage({
  activeTab,
  selectedRunId,
  latestTelemetry,
  onSelectTab,
  onSelectRunId,
  onNavigateHome,
}: AdminPageProps) {
  const {
    user,
    authReady,
    isAdmin,
    hasAdminClaim,
    betaInvitesEnabled,
    idToken,
    isSigningIn,
    signInWithGoogle,
    signOutUser,
    refreshIdToken,
  } = useAuth();

  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const idTokenRef = useRef<string | null>(idToken);

  useEffect(() => {
    idTokenRef.current = idToken;
  }, [idToken]);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const visibleTabs = useMemo(
    () => getVisibleAdminTabs({ betaInvitesEnabled }),
    [betaInvitesEnabled]
  );

  const effectiveActiveTab: AdminServiceTab =
    !betaInvitesEnabled && activeTab === 'invites' ? 'prompt-lab' : activeTab;

  useEffect(() => {
    if (authReady && isAdmin && !betaInvitesEnabled && activeTab === 'invites') {
      onSelectTab('prompt-lab');
    }
  }, [authReady, isAdmin, betaInvitesEnabled, activeTab, onSelectTab]);

  const getFreshToken = useCallback(async (): Promise<string | null> => {
    return (await refreshIdToken(false)) ?? idTokenRef.current;
  }, [refreshIdToken]);

  const tabItems = useMemo<UiTabItem<AdminServiceTab>[]>(
    () =>
      visibleTabs.map((tab) => ({
        id: tab.id,
        label: tab.shortLabel,
        icon: ADMIN_TAB_ICONS[tab.id],
      })),
    [visibleTabs]
  );

  const quickSamples = useMemo<PromptEvalQuickSampleOption[]>(() => {
    const items = SITE_TEMPLATE.examplesGallery.items.filter(
      (item) => Boolean(item.photoSrc)
    );
    if (items.length === 0) return [];
    return [
      {
        id: 'real-gallery-6',
        label: `Carica ${items.length} foto esempio app`,
        loadFiles: async () => {
          const loaded: File[] = [];
          for (const item of items) {
            if (!item.photoSrc) continue;
            const resp = await fetch(item.photoSrc);
            if (!resp.ok) {
              throw new Error(
                `Impossibile caricare la foto di esempio "${item.id}" (HTTP ${resp.status}).`
              );
            }
            const blob = await resp.blob();
            loaded.push(
              new File([blob], `${item.id}-photo.jpg`, {
                type: blob.type || 'image/jpeg',
              })
            );
          }
          return loaded;
        },
      },
    ];
  }, []);

  if (!authReady) {
    return (
      <section className="py-12" aria-label="Verifica accesso Admin">
        <div className="cs-wrap max-w-2xl">
          <UiCard className="p-6 text-center space-y-2">
            <p className="text-sm font-bold">
              Verifica sessione amministratore in corso…
            </p>
          </UiCard>
        </div>
      </section>
    );
  }

  if (!isAdmin) {
    return (
      <section
        className="py-12"
        aria-labelledby="admin-restricted-heading"
      >
        <div className="cs-wrap max-w-xl space-y-5">
          <div>
            <button
              type="button"
              onClick={onNavigateHome}
              className="cs-btn cs-btn-secondary cs-btn-compact inline-flex"
            >
              <UiIcon icon={ArrowLeft} size="sm" />
              <span>Torna all’app principale</span>
            </button>
          </div>

          <UiCard className="p-6 sm:p-8 space-y-5">
            <div className="inline-flex items-center gap-2 rounded-[10px] border-2 border-[var(--cs-border)] bg-[var(--cs-yellow)] px-3 py-1 text-xs font-bold">
              <UiIcon icon={ShieldCheck} size="sm" />
              <span>Area Riservata · Solo Amministratori</span>
            </div>

            <div className="space-y-2">
              <h1
                id="admin-restricted-heading"
                ref={headingRef}
                tabIndex={-1}
                className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[var(--cs-ink)] focus:outline-none"
              >
                Console Admin ColoraRicordi
              </h1>
              <p className="text-sm text-[var(--cs-ink-muted)] leading-relaxed">
                Questa pagina ospita gli strumenti amministrativi di ColoraRicordi (Laboratorio Prompt, Libri Free, Social Pinterest, Fake Door, Feedback e Telemetria). Accedi con un account Google autorizzato.
              </p>
            </div>

            {user?.email ? (
              <UiCard tone="danger" padding="compact" className="text-xs font-bold space-y-2">
                <p>
                  L’account connesso ({user.email}) non dispone dei privilegi amministratore.
                </p>
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  className="underline decoration-2 cursor-pointer"
                >
                  Disconnetti e cambia account
                </button>
              </UiCard>
            ) : null}

            <div className="flex flex-wrap items-center gap-3">
              <UiButton
                variant="mint"
                size="compact"
                loading={isSigningIn}
                onClick={() => void signInWithGoogle()}
              >
                {!isSigningIn ? <UiIcon icon={LogIn} size="sm" /> : null}
                <span>
                  {isSigningIn ? 'Accesso in corso…' : 'Accedi con Google (Admin)'}
                </span>
              </UiButton>
            </div>
          </UiCard>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="admin-console-title"
      className="py-6 sm:py-8"
    >
      <div className="cs-wrap-admin space-y-6">
        {/* Admin Console Header */}
        <div className="cs-card flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <UiBadge tone="mint">Console Admin</UiBadge>
              {user?.email ? (
                <UiBadge tone="white" className="font-mono-num">
                  {user.email}
                </UiBadge>
              ) : null}
              <UiBadge tone={hasAdminClaim ? 'blue' : 'yellow'}>
                {hasAdminClaim ? 'Claim Firebase attivo' : 'Modalità ADMIN_EMAILS'}
              </UiBadge>
            </div>
            <h1
              id="admin-console-title"
              ref={headingRef}
              tabIndex={-1}
              className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[var(--cs-ink)] focus:outline-none"
            >
              Strumenti Amministratore
            </h1>
            <p className="text-xs sm:text-sm text-[var(--cs-ink-muted)]">
              {visibleTabs.find((t) => t.id === effectiveActiveTab)?.description}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <UiButton
              variant="secondary"
              size="compact"
              onClick={onNavigateHome}
            >
              <UiIcon icon={ArrowLeft} size="sm" />
              <span>App principale</span>
            </UiButton>
            <UiButton
              variant="yellow"
              size="compact"
              onClick={() => void signOutUser()}
            >
              <UiIcon icon={LogOut} size="sm" />
              <span>Esci</span>
            </UiButton>
          </div>
        </div>

        {/* Multi-Service Admin Navigation Tabs */}
        <UiTabs
          items={tabItems}
          activeId={effectiveActiveTab}
          onChange={onSelectTab}
          ariaLabel="Servizi amministratore"
          idPrefix="admin-tab"
          activationMode="manual"
        />

        {/* Active Admin Service Panel */}
        <div
          id={`admin-panel-${effectiveActiveTab}`}
          role="tabpanel"
          aria-labelledby={`admin-tab-${effectiveActiveTab}`}
        >
          {effectiveActiveTab === 'prompt-lab' ? (
            <PromptEvalWorkbench
              client={promptEvalApiClient}
              getAuthToken={getFreshToken}
              defaultNotifyEmail={user?.email ?? null}
              initialRunId={selectedRunId}
              onSelectRunId={onSelectRunId}
              quickSamples={quickSamples}
            />
          ) : effectiveActiveTab === 'free-books' ? (
            <AdminFreeBooksPanel />
          ) : effectiveActiveTab === 'social' ? (
            <AdminSocialPanel
              onOpenGuide={() => onSelectTab('pinterest-guide')}
            />
          ) : effectiveActiveTab === 'pinterest-guide' ? (
            <AdminPinterestGuidePanel
              onOpenSocial={() => onSelectTab('social')}
            />
          ) : effectiveActiveTab === 'invites' && betaInvitesEnabled ? (
            <AdminInvitesPanel />
          ) : effectiveActiveTab === 'fake-door' ? (
            <AdminFakeDoorPanel />
          ) : effectiveActiveTab === 'feedback' ? (
            <AdminFeedbackPanel />
          ) : (
            <AdminTelemetryPanel latestTelemetry={latestTelemetry} />
          )}
        </div>
      </div>
    </section>
  );
}
