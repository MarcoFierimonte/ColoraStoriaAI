import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  FlaskConical,
  Home,
  LogOut,
  Menu,
  ShieldCheck,
  Sparkles,
  Ticket,
  X,
} from 'lucide-react';
import type { AdminServiceTab } from '../../config/adminRoutes';
import { LEGAL_ROUTES, type LegalRouteSlug } from '../../config/legalRoutes';
import { SITE_TEMPLATE } from '../../config/siteTemplate';

export interface NavbarProps {
  isAdmin?: boolean;
  userEmail?: string | null;
  isOnAdminPage?: boolean;
  isOnHomePage?: boolean;
  onLogoClick: () => void;
  onStartClick: () => void;
  onOpenPreview?: () => void;
  onNavigateAdmin?: (tab?: AdminServiceTab) => void;
  onNavigateLegal?: (slug: LegalRouteSlug) => void;
  onSignOut?: () => void;
}

export function Navbar({
  isAdmin = false,
  userEmail = null,
  isOnAdminPage = false,
  isOnHomePage = false,
  onLogoClick,
  onStartClick,
  onOpenPreview,
  onNavigateAdmin,
  onNavigateLegal,
  onSignOut,
}: NavbarProps) {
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
    <header
      style={
        {
          '--cs-header-max': isOnAdminPage ? '1220px' : '1120px',
        } as CSSProperties
      }
      className="sticky top-0 z-30 border-b-2 border-[var(--cs-border)]/15 bg-[var(--cs-bg)]/95 backdrop-blur-sm"
    >
      <div
        className={isOnAdminPage ? 'mx-auto max-w-[1220px] px-4' : 'cs-wrap'}
      >
        <nav
          className="flex items-center justify-between gap-4 py-3"
          aria-label="Principale"
        >
          <a
            href="/"
            className="cs-logo"
            onClick={(event) => {
              event.preventDefault();
              closeAndRun(onLogoClick);
            }}
          >
            {SITE_TEMPLATE.brand.name}
          </a>

          <div
            className="relative flex items-center gap-2 sm:gap-3"
            ref={menuGroupRef}
          >
            {isOnHomePage ? (
              <div className="hidden md:flex items-center gap-1">
                <a
                  href={`#${SITE_TEMPLATE.examplesGallery.id}`}
                  className="rounded-[8px] px-2.5 py-1.5 text-sm font-bold text-[var(--cs-ink-muted)] hover:bg-[var(--cs-surface)] hover:text-[var(--cs-ink)] transition-colors"
                >
                  {SITE_TEMPLATE.examplesGallery.title}
                </a>
                <a
                  href={`#${SITE_TEMPLATE.creator.id}`}
                  className="rounded-[8px] px-2.5 py-1.5 text-sm font-bold text-[var(--cs-ink-muted)] hover:bg-[var(--cs-surface)] hover:text-[var(--cs-ink)] transition-colors"
                >
                  Crea pagina
                </a>
                <a
                  href="#libri-gratuiti"
                  className="rounded-[8px] px-2.5 py-1.5 text-sm font-bold text-[var(--cs-ink-muted)] hover:bg-[var(--cs-surface)] hover:text-[var(--cs-ink)] transition-colors"
                >
                  Libri gratuiti
                </a>
                <a
                  href="#come-funziona"
                  className="rounded-[8px] px-2.5 py-1.5 text-sm font-bold text-[var(--cs-ink-muted)] hover:bg-[var(--cs-surface)] hover:text-[var(--cs-ink)] transition-colors"
                >
                  {SITE_TEMPLATE.howItWorks.title}
                </a>
              </div>
            ) : null}

            <button
              type="button"
              popoverTarget={menuPanelId}
              aria-label={
                menuOpen
                  ? 'Chiudi menu di navigazione'
                  : 'Apri menu di navigazione'
              }
              aria-expanded={menuOpen}
              aria-controls={menuPanelId}
              onClick={() => {
                if (!supportsPopover) {
                  setMenuOpen((prev) => !prev);
                }
              }}
              className={`cs-nav-menu-trigger inline-flex items-center justify-center gap-2 h-[42px] min-w-[42px] px-2.5 sm:px-3.5 rounded-[10px] border-[3px] border-[var(--cs-border)] text-[var(--cs-ink)] shadow-[3px_3px_0_var(--cs-border)] cursor-pointer transition-[translate,box-shadow,background-color] active:[translate:3px_3px] active:shadow-none ${
                menuOpen || isOnAdminPage
                  ? 'bg-[var(--cs-mint)]'
                  : 'bg-[var(--cs-surface)] hover:bg-[var(--cs-yellow)]'
              }`}
            >
              {menuOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline text-sm font-bold">
                {menuOpen ? 'Chiudi' : 'Menu'}
              </span>
            </button>

            <div
              ref={popoverRef}
              id={menuPanelId}
              popover="auto"
              hidden={!supportsPopover && !menuOpen}
              aria-label="Navigazione e servizi Admin"
              onToggle={(event) => {
                setMenuOpen(event.newState === 'open');
              }}
              className="cs-nav-popover space-y-3"
            >
              <div className="space-y-1.5">
                <p className="px-2 text-[11px] font-bold uppercase tracking-wider text-[var(--cs-ink-muted)]">
                  App
                </p>
                <button
                  type="button"
                  onClick={() => closeAndRun(onLogoClick)}
                  className="w-full flex items-center gap-2.5 rounded-[8px] border-2 border-transparent px-2.5 py-2 text-left text-sm font-bold hover:border-[var(--cs-border)] hover:bg-[var(--cs-bg)] cursor-pointer"
                >
                  <Home className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Home</span>
                </button>
                <button
                  type="button"
                  onClick={() => closeAndRun(onStartClick)}
                  className="w-full flex items-center gap-2.5 rounded-[8px] border-2 border-transparent px-2.5 py-2 text-left text-sm font-bold hover:border-[var(--cs-border)] hover:bg-[var(--cs-bg)] cursor-pointer"
                >
                  <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Crea pagina da colorare</span>
                </button>
                {isOnHomePage ? (
                  <a
                    href="#libri-gratuiti"
                    onClick={() => closeAndRun(() => {})}
                    className="w-full flex items-center gap-2.5 rounded-[8px] border-2 border-transparent px-2.5 py-2 text-left text-sm font-bold text-[var(--cs-ink)] hover:border-[var(--cs-border)] hover:bg-[var(--cs-bg)]"
                  >
                    <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Libri da colorare gratuiti</span>
                  </a>
                ) : null}
                {onOpenPreview ? (
                  <button
                    type="button"
                    onClick={() => closeAndRun(onOpenPreview)}
                    className="w-full flex items-center gap-2.5 rounded-[8px] border-2 border-[var(--cs-border)] bg-[var(--cs-lavender)]/45 px-2.5 py-2 text-left text-sm font-bold hover:bg-[var(--cs-yellow)] cursor-pointer"
                  >
                    <ArrowLeftRight
                      className="h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>Anteprima nuovo UX (/preview)</span>
                  </button>
                ) : null}
              </div>

              {onNavigateAdmin ? (
                <div className="border-t-2 border-[var(--cs-border)]/25 pt-3 space-y-1.5">
                  <div className="flex items-center justify-between px-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--cs-ink-muted)]">
                      Console Admin
                    </p>
                    {isAdmin ? (
                      <span className="rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-mint)] px-1.5 py-0.5 text-[10px] font-bold">
                        Attivo
                      </span>
                    ) : null}
                  </div>

                  {isAdmin ? (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          closeAndRun(() => onNavigateAdmin('prompt-lab'))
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
                          closeAndRun(() => onNavigateAdmin('free-books'))
                        }
                        className="w-full flex items-center gap-2.5 rounded-[8px] border-2 border-transparent px-2.5 py-2 text-left text-sm font-bold hover:border-[var(--cs-border)] hover:bg-[var(--cs-bg)] cursor-pointer"
                      >
                        <BookOpen
                          className="h-4 w-4 shrink-0"
                          aria-hidden="true"
                        />
                        <span>Libri Free &amp; Esempi</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          closeAndRun(() => onNavigateAdmin('invites'))
                        }
                        className="w-full flex items-center gap-2.5 rounded-[8px] border-2 border-transparent px-2.5 py-2 text-left text-sm font-bold hover:border-[var(--cs-border)] hover:bg-[var(--cs-bg)] cursor-pointer"
                      >
                        <Ticket
                          className="h-4 w-4 shrink-0"
                          aria-hidden="true"
                        />
                        <span>Gestione Inviti Beta</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          closeAndRun(() => onNavigateAdmin('telemetry'))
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
                      {onSignOut ? (
                        <button
                          type="button"
                          onClick={() => closeAndRun(onSignOut)}
                          className="w-full flex items-center gap-2.5 rounded-[8px] border-2 border-transparent px-2.5 py-1.5 text-left text-xs font-bold text-[var(--cs-danger-ink)] hover:border-[var(--cs-border)] hover:bg-[var(--cs-danger-bg)] cursor-pointer"
                        >
                          <LogOut
                            className="h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>Disconnetti Admin</span>
                        </button>
                      ) : null}
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        closeAndRun(() => onNavigateAdmin('prompt-lab'))
                      }
                      className="w-full flex items-center gap-2.5 rounded-[8px] border-2 border-[var(--cs-border)] bg-[var(--cs-yellow)] px-2.5 py-2 text-left text-sm font-bold hover:bg-[var(--cs-mint)] cursor-pointer"
                    >
                      <ShieldCheck
                        className="h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span>Area Admin (Riservata)</span>
                    </button>
                  )}
                </div>
              ) : null}

              {onNavigateLegal ? (
                <div className="border-t-2 border-[var(--cs-border)]/25 pt-2.5 flex flex-wrap gap-x-3 gap-y-1 px-2 text-xs font-bold text-[var(--cs-ink-muted)]">
                  {(
                    Object.entries(LEGAL_ROUTES) as Array<
                      [LegalRouteSlug, (typeof LEGAL_ROUTES)[LegalRouteSlug]]
                    >
                  ).map(([slug, route]) => (
                    <button
                      key={slug}
                      type="button"
                      onClick={() => closeAndRun(() => onNavigateLegal(slug))}
                      className="underline decoration-2 underline-offset-2 hover:text-[var(--cs-ink)] cursor-pointer"
                    >
                      {route.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </nav>
      </div>
    </header>
  );
}
