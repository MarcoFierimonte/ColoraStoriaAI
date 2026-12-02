import { ArrowLeftRight, X } from 'lucide-react';
import type { AdminServiceTab } from '../../config/adminRoutes';
import { LEGAL_ROUTES, type LegalRouteSlug } from '../../config/legalRoutes';
import type { ExampleTrioSlot } from '../../config/siteTemplate';
import type { AccessSessionResponse, BetaInviteQuota } from '../../modules/beta-access';
import type { AdminTelemetry } from '../../modules/coloring-api';
import { FreeBooksSection } from '../sections/FreeBooksSection';
import { UiCard } from '../ui';
import { PreviewHeroStudio } from './PreviewHeroStudio';
import { PreviewNavbar } from './PreviewNavbar';
import { PREVIEW_COPY } from './previewCopy';
import '../../styles/preview.css';

export interface PreviewPageProps {
  isAdmin: boolean;
  userEmail: string | null;
  authNotice: string | null;
  inviteBanner: { tone: 'mint' | 'danger'; text: string } | null;
  accessSession: AccessSessionResponse | null;
  examplesItems: readonly ExampleTrioSlot[];
  onDismissInviteBanner: () => void;
  onDismissAuthNotice: () => void;
  onAccessSessionChange: (session: AccessSessionResponse) => void;
  onInviteQuotaUpdate: (quota: BetaInviteQuota) => void;
  onTelemetryGenerated: (telemetry: AdminTelemetry | null) => void;
  onSwitchToCurrent: () => void;
  onNavigateAdmin: (tab?: AdminServiceTab) => void;
  onNavigateLegal: (slug: LegalRouteSlug) => void;
  onSignOut: () => void;
}

export function PreviewPage({
  isAdmin,
  userEmail,
  authNotice,
  inviteBanner,
  accessSession,
  examplesItems,
  onDismissInviteBanner,
  onDismissAuthNotice,
  onAccessSessionChange,
  onInviteQuotaUpdate,
  onTelemetryGenerated,
  onSwitchToCurrent,
  onNavigateAdmin,
  onNavigateLegal,
  onSignOut,
}: PreviewPageProps) {
  return (
    <div className="cs-preview-scope">
      {/* Slim non-sticky preview notice bar */}
      <div className="cs-p-top-notice">
        <div className="cs-p-wrap flex flex-wrap items-center justify-between gap-2 py-1.5 text-xs font-bold">
          <div className="flex items-center gap-2">
            <span className="rounded-[6px] border-2 border-[var(--cs-p-border)] bg-[var(--cs-p-lavender)] px-2 py-0.5">
              {PREVIEW_COPY.bannerBadge}
            </span>
            <span className="font-mono-num text-[var(--cs-p-muted)]">
              {PREVIEW_COPY.bannerPath}
            </span>
          </div>
          <button
            type="button"
            onClick={onSwitchToCurrent}
            className="inline-flex items-center gap-1.5 rounded-[8px] border-2 border-[var(--cs-p-border)] bg-[var(--cs-p-yellow)] px-2.5 py-1 text-xs font-bold text-[var(--cs-p-ink)] hover:bg-[var(--cs-p-mint)] cursor-pointer"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{PREVIEW_COPY.switchToCurrentLabel}</span>
          </button>
        </div>
      </div>

      <div className="cs-p-page-shell">
        <PreviewNavbar
          isAdmin={isAdmin}
          userEmail={userEmail}
          accessSession={accessSession}
          onSwitchToCurrent={onSwitchToCurrent}
          onNavigateAdmin={onNavigateAdmin}
          onNavigateLegal={onNavigateLegal}
          onSignOut={onSignOut}
        />

        {inviteBanner ? (
          <div className="cs-p-wrap pt-2" role="status">
            <UiCard
              tone={inviteBanner.tone}
              className="flex items-center justify-between gap-3 !py-2.5 !px-3.5 text-sm font-bold"
            >
              <span>{inviteBanner.text}</span>
              <button
                type="button"
                onClick={onDismissInviteBanner}
                aria-label="Chiudi avviso invito"
                className="rounded-[8px] border-2 border-[var(--cs-p-border)] bg-white p-1 hover:bg-[var(--cs-p-bg)] cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </UiCard>
          </div>
        ) : null}

        {authNotice ? (
          <div className="cs-p-wrap pt-2" role="status">
            <UiCard
              tone="yellow"
              className="flex items-center justify-between gap-3 !py-2.5 !px-3.5 text-sm font-bold"
            >
              <span>{authNotice}</span>
              <button
                type="button"
                onClick={onDismissAuthNotice}
                aria-label="Chiudi avviso"
                className="rounded-[8px] border-2 border-[var(--cs-p-border)] bg-white p-1 hover:bg-[var(--cs-p-bg)] cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </UiCard>
          </div>
        ) : null}

        {/* Exactly 2 focused sections: (1) Hero + Studio + Showcase, (2) Free Books */}
        <main className="flex-1">
          <PreviewHeroStudio
            accessSession={accessSession}
            examplesItems={examplesItems}
            onAccessSessionChange={onAccessSessionChange}
            onInviteQuotaUpdate={onInviteQuotaUpdate}
            onTelemetryGenerated={onTelemetryGenerated}
          />
          <FreeBooksSection compact />
        </main>

        <footer className="cs-p-footer">
          <div className="cs-p-wrap flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <a
                href="/preview"
                onClick={(event) => {
                  event.preventDefault();
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="cs-p-logo !text-sm"
              >
                {PREVIEW_COPY.brandName}
              </a>
              <p className="text-xs sm:text-sm font-medium text-[var(--cs-p-muted)]">
                {PREVIEW_COPY.footer.privacyNote}
              </p>
            </div>

            <nav
              aria-label="Informazioni legali e area riservata"
              className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-bold"
            >
              {(
                Object.entries(LEGAL_ROUTES) as Array<
                  [LegalRouteSlug, (typeof LEGAL_ROUTES)[LegalRouteSlug]]
                >
              ).map(([slug, legalRoute]) => (
                <a
                  key={slug}
                  href={legalRoute.path}
                  onClick={(event) => {
                    event.preventDefault();
                    onNavigateLegal(slug);
                  }}
                  className="underline decoration-2 underline-offset-4 hover:text-[var(--cs-p-focus)]"
                >
                  {legalRoute.label}
                </a>
              ))}

              {isAdmin ? (
                <a
                  href="/admin"
                  onClick={(event) => {
                    event.preventDefault();
                    onNavigateAdmin('prompt-lab');
                  }}
                  className="rounded-[8px] border-2 border-[var(--cs-p-border)] bg-[var(--cs-p-mint)] px-2.5 py-1 text-xs font-bold hover:bg-[var(--cs-p-yellow)]"
                >
                  Console Admin
                </a>
              ) : (
                <a
                  href="/admin"
                  onClick={(event) => {
                    event.preventDefault();
                    onNavigateAdmin('prompt-lab');
                  }}
                  className="text-xs font-bold text-[var(--cs-p-muted)] underline decoration-2 underline-offset-4 hover:text-[var(--cs-p-ink)]"
                >
                  Area riservata
                </a>
              )}
            </nav>
          </div>
        </footer>
      </div>
    </div>
  );
}
