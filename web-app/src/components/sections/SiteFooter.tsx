import { useEffect, useId, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  FlaskConical,
  Home,
  LogOut,
  Menu,
  MessageSquareText,
  Smartphone,
  Ticket,
  X,
} from 'lucide-react';
import type { AdminServiceTab } from '../../config/adminRoutes';
import { LEGAL_ROUTES, type LegalRouteSlug } from '../../config/legalRoutes';
import { SITE_TEMPLATE } from '../../config/siteTemplate';

export interface SiteFooterProps {
  isSigningIn?: boolean;
  isAdmin: boolean;
  isOnAdminPage?: boolean;
  userEmail: string | null;
  canInstallApp?: boolean;
  isInstallingApp?: boolean;
  installStatusMessage?: string | null;
  onInstallApp?: () => void | Promise<void>;
  onNavigateHome: () => void;
  onNavigateLegal: (slug: LegalRouteSlug) => void;
  onNavigateAdmin?: (tab?: AdminServiceTab) => void;
  onSignIn?: () => void;
  onSignOut: () => void;
}

export function SiteFooter({
  isSigningIn = false,
  isAdmin,
  isOnAdminPage = false,
  userEmail,
  canInstallApp = false,
  isInstallingApp = false,
  installStatusMessage = null,
  onInstallApp,
  onNavigateHome,
  onNavigateLegal,
  onNavigateAdmin,
  onSignIn,
  onSignOut,
}: SiteFooterProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuGroupRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const menuPanelId = useId();
  const supportsPopover =
    typeof HTMLElement !== 'undefined' &&
    Object.hasOwn(HTMLElement.prototype, 'popover');

  useEffect(() => {
    if (supportsPopover || !menuOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      if (
        menuGroupRef.current &&
        event.target instanceof Node &&
        !menuGroupRef.current.contains(event.target)
      ) {
        setMenuOpen(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [menuOpen, supportsPopover]);

  const closeAndRun = (action: () => void) => {
    const popoverEl = popoverRef.current as
      | (HTMLDivElement & { hidePopover?: () => void })
      | null;
    if (popoverEl && supportsPopover && popoverEl.matches(':popover-open')) {
      popoverEl.hidePopover?.();
    }
    setMenuOpen(false);
    action();
  };

  return (
    <footer className="border-t-[3px] border-[var(--cs-border)] bg-[var(--cs-surface)] py-7 text-[var(--cs-ink)]">
      <div className="cs-wrap flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <a
            href="/"
            className="cs-logo !text-[1rem]"
            onClick={(event) => {
              event.preventDefault();
              onNavigateHome();
            }}
          >
            {SITE_TEMPLATE.brand.name}
          </a>
          <p className="mt-2.5 text-sm font-medium text-[var(--cs-ink-muted)]">
            {SITE_TEMPLATE.brand.footerTagline}
          </p>
          <div
            className={
              canInstallApp || Boolean(installStatusMessage)
                ? 'mt-3 flex flex-wrap items-center gap-2.5'
                : undefined
            }
          >
            <button
              type="button"
              hidden={!canInstallApp}
              aria-disabled={isInstallingApp ? 'true' : undefined}
              onClick={() => {
                if (!isInstallingApp) {
                  void onInstallApp?.();
                }
              }}
              className="cs-btn cs-btn-compact cs-btn-yellow"
            >
              <Smartphone className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Installa app</span>
            </button>
            <span
              role="status"
              aria-live="polite"
              className={
                installStatusMessage
                  ? 'text-xs font-bold text-[var(--cs-ink-muted)]'
                  : 'sr-only'
              }
            >
              {installStatusMessage ?? ''}
            </span>
          </div>
        </div>

        <nav
          aria-label="Informazioni legali"
          className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-bold"
        >
          {(Object.entries(LEGAL_ROUTES) as Array<
            [LegalRouteSlug, (typeof LEGAL_ROUTES)[LegalRouteSlug]]
          >).map(([slug, route]) => (
            <a
              key={slug}
              href={route.path}
              onClick={(event) => {
                event.preventDefault();
                onNavigateLegal(slug);
              }}
              className="underline decoration-2 underline-offset-4 hover:text-[var(--cs-pink-strong)]"
            >
              {route.label}
            </a>
          ))}

          {isAdmin ? (
            <div className="relative" ref={menuGroupRef}>
              <button
                type="button"
                popoverTarget={menuPanelId}
                aria-label={
                  menuOpen ? 'Chiudi menu Admin' : 'Apri menu Admin'
                }
                aria-expanded={menuOpen}
                aria-controls={menuPanelId}
                onClick={() => {
                  if (!supportsPopover) {
                    setMenuOpen((prev) => !prev);
                  }
                }}
                className={`cs-footer-admin-trigger inline-flex items-center justify-center gap-2 h-[40px] px-3 rounded-[10px] border-[3px] border-[var(--cs-border)] text-[var(--cs-ink)] shadow-[3px_3px_0_var(--cs-border)] cursor-pointer transition-[translate,box-shadow,background-color] active:[translate:3px_3px] active:shadow-none ${
                  menuOpen || isOnAdminPage
                    ? 'bg-[var(--cs-mint)]'
                    : 'bg-[var(--cs-surface)] hover:bg-[var(--cs-yellow)]'
                }`}
              >
                {menuOpen ? (
                  <X className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Menu className="h-4 w-4" aria-hidden="true" />
                )}
                <span className="text-sm font-bold">
                  {menuOpen ? 'Chiudi' : 'Menu Admin'}
                </span>
              </button>

              <div
                ref={popoverRef}
                id={menuPanelId}
                popover="auto"
                hidden={!supportsPopover && !menuOpen}
                aria-label="Menu Admin"
                onToggle={(event) => {
                  setMenuOpen(event.newState === 'open');
                }}
                className="cs-footer-admin-popover space-y-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--cs-ink-muted)]">
                      Console Admin
                    </p>
                    <span className="rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-mint)] px-1.5 py-0.5 text-[10px] font-bold">
                      Attivo
                    </span>
                  </div>

                  {isOnAdminPage ? (
                    <button
                      type="button"
                      onClick={() => closeAndRun(onNavigateHome)}
                      className="w-full flex items-center gap-2.5 rounded-[8px] border-2 border-transparent px-2.5 py-2 text-left text-sm font-bold hover:border-[var(--cs-border)] hover:bg-[var(--cs-bg)] cursor-pointer"
                    >
                      <Home className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Home</span>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() =>
                      closeAndRun(() => onNavigateAdmin?.('prompt-lab'))
                    }
                    className="w-full flex items-center gap-2.5 rounded-[8px] border-2 border-[var(--cs-border)] bg-[var(--cs-mint)]/55 px-2.5 py-2 text-left text-sm font-bold hover:bg-[var(--cs-mint)] cursor-pointer"
                  >
                    <FlaskConical
                      className="h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>Laboratorio Prompt &amp; Batch</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      closeAndRun(() => onNavigateAdmin?.('free-books'))
                    }
                    className="w-full flex items-center gap-2.5 rounded-[8px] border-2 border-transparent px-2.5 py-2 text-left text-sm font-bold hover:border-[var(--cs-border)] hover:bg-[var(--cs-bg)] cursor-pointer"
                  >
                    <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Libri Free &amp; Esempi</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      closeAndRun(() => onNavigateAdmin?.('invites'))
                    }
                    className="w-full flex items-center gap-2.5 rounded-[8px] border-2 border-transparent px-2.5 py-2 text-left text-sm font-bold hover:border-[var(--cs-border)] hover:bg-[var(--cs-bg)] cursor-pointer"
                  >
                    <Ticket className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Gestione Inviti Beta</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      closeAndRun(() => onNavigateAdmin?.('feedback'))
                    }
                    className="w-full flex items-center gap-2.5 rounded-[8px] border-2 border-transparent px-2.5 py-2 text-left text-sm font-bold hover:border-[var(--cs-border)] hover:bg-[var(--cs-bg)] cursor-pointer"
                  >
                    <MessageSquareText
                      className="h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>Feedback Utenti</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      closeAndRun(() => onNavigateAdmin?.('telemetry'))
                    }
                    className="w-full flex items-center gap-2.5 rounded-[8px] border-2 border-transparent px-2.5 py-2 text-left text-sm font-bold hover:border-[var(--cs-border)] hover:bg-[var(--cs-bg)] cursor-pointer"
                  >
                    <BarChart3
                      className="h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>Telemetria &amp; Costi</span>
                  </button>

                  {userEmail ? (
                    <p className="px-2.5 pt-1 text-[11px] font-mono-num text-[var(--cs-ink-muted)] truncate">
                      {userEmail}
                    </p>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => closeAndRun(onSignOut)}
                    className="w-full flex items-center gap-2.5 rounded-[8px] border-2 border-transparent px-2.5 py-1.5 text-left text-xs font-bold text-[var(--cs-danger-ink)] hover:border-[var(--cs-border)] hover:bg-[var(--cs-danger-bg)] cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Disconnetti Admin</span>
                  </button>
                </div>
              </div>
            </div>
          ) : onNavigateAdmin ? (
            <a
              href="/admin"
              onClick={(event) => {
                if (
                  event.metaKey ||
                  event.ctrlKey ||
                  event.shiftKey ||
                  event.altKey ||
                  event.button !== 0
                ) {
                  return;
                }
                event.preventDefault();
                onNavigateAdmin('prompt-lab');
              }}
              className="text-xs font-bold text-[var(--cs-ink-muted)] underline decoration-2 underline-offset-4 hover:text-[var(--cs-ink)]"
            >
              Area riservata
            </a>
          ) : onSignIn ? (
            <button
              type="button"
              disabled={isSigningIn}
              onClick={onSignIn}
              className="text-xs font-bold text-[var(--cs-ink-muted)] underline decoration-2 underline-offset-4 hover:text-[var(--cs-ink)] disabled:opacity-50 cursor-pointer"
            >
              {isSigningIn ? 'Accesso…' : 'Area riservata'}
            </button>
          ) : null}
        </nav>
      </div>
    </footer>
  );
}
