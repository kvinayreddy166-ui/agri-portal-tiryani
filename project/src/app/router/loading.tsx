import React, { Component, Suspense, useEffect, useState } from 'react';
import { PortalLogo } from '../../shared/components/ui/PortalLogo';
import { Spinner } from '../../shared/components/ui/Spinner';
import { APP_BUILD_LABEL, clearAppCacheAndReload } from '../../shared/lib/appVersion';
import { isRecoverableChunkError, recoverFromStaleAssets } from '../../shared/lib/pwaRecovery';

const BOOT_SLOW_ERROR_CODE = 'AGRX-BOOT-001';

function LoaderHalo({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex items-center justify-center">
      <div
        aria-hidden="true"
        className="absolute -inset-6 rounded-full bg-[radial-gradient(circle,rgba(16,185,129,0.18)_0%,rgba(16,185,129,0)_70%)] dark:bg-[radial-gradient(circle,rgba(52,211,153,0.16)_0%,rgba(52,211,153,0)_70%)]"
      />
      <div
        aria-hidden="true"
        className="absolute -inset-2.5 animate-ping rounded-full border border-emerald-500/20 [animation-duration:2.4s] motion-reduce:animate-none"
      />
      <div className="relative">{children}</div>
    </div>
  );
}

function ShimmerProgressBar() {
  return (
    <div
      aria-hidden="true"
      className="relative h-1.5 w-36 overflow-hidden rounded-full bg-emerald-950/10 dark:bg-white/10"
    >
      <div className="h-full w-1/2 animate-[agronix-slide_1.35s_ease-in-out_infinite] rounded-full bg-gradient-to-r from-emerald-600 via-emerald-400 to-amber-400 motion-reduce:w-full motion-reduce:animate-none" />
      <style>{`@keyframes agronix-slide { 0% { transform: translateX(-100%); } 50% { transform: translateX(65%); } 100% { transform: translateX(220%); } }`}</style>
    </div>
  );
}

export function GlobalAppLoader({ hideLogo = false }: { hideLogo?: boolean }) {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 8000);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center gap-5 bg-[#f2f7f3] p-6 text-center dark:bg-slate-950">
      {!hideLogo ? (
        <LoaderHalo>
          <PortalLogo size="xl" />
        </LoaderHalo>
      ) : (
        <Spinner size="xl" className="text-emerald-700 dark:text-emerald-400" label="Loading AGRONIX" />
      )}
      {!hideLogo && (
        <div className="flex flex-col items-center gap-2.5">
          <ShimmerProgressBar />
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-800/80 dark:text-emerald-300/80">
            Loading AGRONIX
          </p>
        </div>
      )}
      {slow && (
        <div className="max-w-md rounded-2xl border border-amber-200 bg-white/90 p-4 shadow-sm dark:border-amber-900 dark:bg-slate-900">
          <h2 className="text-base font-black text-slate-950 dark:text-white">App is taking longer than expected.</h2>
          <p className="mt-1 text-sm font-semibold text-slate-600 dark:text-slate-300">
            A stale deployment cache or slow connection may be blocking startup.
          </p>
          <button
            type="button"
            onClick={() => void clearAppCacheAndReload()}
            className="mt-3 rounded-xl bg-emerald-700 px-5 py-2 text-sm font-black text-white transition hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
          >
            Clear cache &amp; reload
          </button>
          <p className="mt-2 text-xs font-bold text-slate-500 dark:text-slate-400">
            App Version: {APP_BUILD_LABEL} · Error Code: {BOOT_SLOW_ERROR_CODE}
          </p>
        </div>
      )}
    </div>
  );
}

export function PageLoader({ hideLogo = false }: { hideLogo?: boolean }) {
  const [visible, setVisible] = useState(false);

  // Avoid flashing a full loader on fast or cached route transitions (<150ms)
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), 150);
    return () => window.clearTimeout(timer);
  }, []);

  if (!visible) {
    return <div className="min-h-[60vh] w-full" aria-hidden="true" />;
  }

  return (
    <div className="flex min-h-[60vh] w-full flex-col items-center justify-center gap-4 p-8 text-center">
      {!hideLogo ? (
        <PortalLogo size="md" />
      ) : (
        <Spinner size="lg" className="text-emerald-700 dark:text-emerald-400" label="Loading page" />
      )}
      <div className="flex flex-col items-center gap-2">
        <ShimmerProgressBar />
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
          Loading
        </p>
      </div>
    </div>
  );
}

export function LandingPageSkeleton() {
  return (
    <div className="min-h-screen bg-[#f5f7f4] text-white">
      <header className="fixed inset-x-0 top-0 z-50 border-b border-emerald-950/15 bg-white shadow-[0_4px_20px_-8px_rgba(5,46,22,0.22)]">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <PortalLogo size="md" />
            <div className="min-w-0 border-l border-emerald-950/15 pl-3">
              <div className="agronix-wordmark flex items-baseline truncate text-[19px] font-black uppercase tracking-[0.11em] leading-none drop-shadow-[0_1px_0_rgba(255,255,255,0.7)] sm:text-[22px] sm:tracking-[0.13em]">
                <span className="bg-gradient-to-b from-[#042411] via-[#0b4626] to-[#166534] bg-clip-text text-transparent">
                  AGRO
                </span>
                <span className="bg-gradient-to-b from-[#8A5A08] via-[#C99422] to-[#9A6A14] bg-clip-text text-transparent">
                  NIX
                </span>
              </div>
              <div
                aria-hidden="true"
                className="my-0.5 h-[1.5px] w-full max-w-[155px] bg-gradient-to-r from-[#0f4c29]/45 via-[#C99422]/80 to-transparent"
              />
              <p className="truncate text-[8px] font-bold uppercase tracking-[0.12em] text-[#7A5614] sm:text-[9px] sm:tracking-[0.14em]">
                Agriculture Meets Intelligence
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="h-8 w-20 rounded-full bg-emerald-50 animate-pulse" />
            <div className="h-10 w-10 rounded-full bg-[#0f4c29]/85 animate-pulse" />
          </div>
        </div>
      </header>

      <main className="pt-16">
        <section className="relative min-h-[calc(100vh-4rem)] overflow-hidden bg-gradient-to-br from-[#042112] via-[#063b22] to-[#0a4f2d]">
          <div className="relative mx-auto max-w-7xl px-4 pb-20 pt-12 sm:px-6 sm:pb-24 sm:pt-16 lg:px-8 lg:pb-28 lg:pt-20">
            <div className="grid items-start gap-10 lg:grid-cols-12 lg:gap-12">
              <div className="space-y-6 lg:col-span-7">
                <div className="space-y-3">
                  <div className="h-11 sm:h-14 w-4/5 rounded-xl bg-white/15 animate-pulse" />
                  <div className="h-11 sm:h-14 w-3/5 rounded-xl bg-[#F5D27A]/25 animate-pulse" />
                </div>
                <div className="h-20 w-full max-w-2xl rounded-xl bg-white/10 animate-pulse" />
                <div className="flex flex-wrap gap-3 pt-2">
                  <div className="h-12 w-52 rounded-xl bg-[#D89B18]/60 animate-pulse" />
                  <div className="h-12 w-44 rounded-xl border border-white/20 bg-white/10 animate-pulse" />
                </div>
              </div>
              <div className="space-y-5 lg:col-span-5">
                <div className="min-h-[200px] rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur-sm animate-pulse" />
                <div className="min-h-[200px] rounded-xl border border-[#E6D9B8]/60 bg-[#FFFDF7]/95 p-5 shadow-2xl animate-pulse" />
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}


type LazyLoadBoundaryProps = {
  children: React.ReactNode;
  fallback?: React.ReactNode;
  resetKey?: string;
};

type LazyLoadBoundaryState = {
  error: Error | null;
  recovering: boolean;
  showUpdateScreen: boolean;
};

const RELOAD_ATTEMPT_KEY = 'agronix-lazy-reload-attempt';

function hasRecentReloadAttempt(): boolean {
  try {
    const lastAttempt = window.sessionStorage.getItem(RELOAD_ATTEMPT_KEY);
    return Boolean(lastAttempt && Date.now() - Number(lastAttempt) < 30000);
  } catch {
    return false;
  }
}

class LazyLoadBoundary extends Component<LazyLoadBoundaryProps, LazyLoadBoundaryState> {
  state: LazyLoadBoundaryState = { error: null, recovering: false, showUpdateScreen: false };

  static getDerivedStateFromError(error: Error): LazyLoadBoundaryState {
    if (isRecoverableChunkError(error.message)) {
      const alreadyTried = hasRecentReloadAttempt();
      return { error, recovering: !alreadyTried, showUpdateScreen: alreadyTried };
    }
    return { error, recovering: false, showUpdateScreen: false };
  }

  componentDidUpdate(prevProps: LazyLoadBoundaryProps) {
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null, recovering: false, showUpdateScreen: false });
    }
  }

  componentDidCatch(error: Error) {
    console.error('Page failed to load:', error);

    if (isRecoverableChunkError(error.message)) {
      // Try automatic recovery first
      void this.attemptAutomaticRecovery();
    }
  }

  async attemptAutomaticRecovery() {
    try {
      if (hasRecentReloadAttempt()) {
        // Already attempted within last 30 seconds, show update screen
        this.setState({ recovering: false, showUpdateScreen: true });
        return;
      }

      window.sessionStorage.setItem(RELOAD_ATTEMPT_KEY, String(Date.now()));

      // Attempt automatic recovery with cache-busting
      await recoverFromStaleAssets(true);

      // If recovery succeeds, the page will reload automatically
    } catch {
      // If automatic recovery fails, show the update screen
      this.setState({ recovering: false, showUpdateScreen: true });
    }
  }

  handleRefreshNow = async () => {
    try {
      // Clear all caches
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      }

      // Unregister all service workers
      const registrations = await navigator.serviceWorker?.getRegistrations?.();
      await Promise.all((registrations || []).map((registration) => registration.unregister()));

      // Clear the reload attempt flag
      window.sessionStorage.removeItem(RELOAD_ATTEMPT_KEY);

      // Hard reload with cache-busting
      const url = new URL(window.location.href);
      url.searchParams.set('v', String(Date.now()));
      window.location.replace(url.toString());
    } catch {
      // Fallback to simple reload
      window.location.reload();
    }
  };

  render() {
    if (!this.state.error) {
      return this.props.children;
    }

    if (this.state.recovering) {
      return (
        <div
          className="fixed inset-0 z-[9999] flex flex-col items-center justify-center gap-4 bg-[#f2f7f3] p-6 text-center dark:bg-slate-950"
          style={{ position: 'fixed', inset: 0, zIndex: 9999, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, background: '#f2f7f3', padding: 24, textAlign: 'center', fontFamily: 'system-ui, sans-serif' }}
        >
          <PortalLogo size="lg" />
          <Spinner size="lg" className="text-emerald-700 dark:text-emerald-400" label="Updating AGRONIX" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-200" style={{ fontSize: 14, fontWeight: 700, color: '#334155', margin: 0 }}>
            Updating AGRONIX…
          </p>
        </div>
      );
    }

    if (this.state.showUpdateScreen) {
      return (
        <div
          className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-[#f2f7f3] p-6 text-center dark:bg-slate-950"
          style={{ position: 'fixed', inset: 0, zIndex: 9999, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, background: '#f2f7f3', padding: 24, textAlign: 'center', fontFamily: 'system-ui, sans-serif' }}
        >
          <PortalLogo size="lg" />
          <div className="mt-8 max-w-md" style={{ maxWidth: 420 }}>
            <h1 className="text-2xl font-black text-slate-900 dark:text-white" style={{ fontSize: 24, fontWeight: 800, color: '#0f172a', margin: 0 }}>
              AGRONIX
            </h1>
            <p className="mt-4 text-base font-bold text-slate-700 dark:text-slate-200" style={{ fontSize: 16, fontWeight: 700, color: '#334155', margin: '12px 0 0' }}>
              A new version of AGRONIX is available.
            </p>
            <p className="mt-2 text-sm font-semibold text-slate-600 dark:text-slate-400" style={{ fontSize: 14, color: '#475569', margin: '8px 0 0' }}>
              Please refresh the application to continue.
            </p>
          </div>
          <button
            type="button"
            onClick={this.handleRefreshNow}
            className="mt-8 rounded-xl bg-emerald-700 px-8 py-3 text-base font-bold text-white hover:bg-emerald-800 transition-colors dark:bg-emerald-600 dark:hover:bg-emerald-500"
            style={{ marginTop: 16, borderRadius: 12, background: '#047857', color: '#ffffff', padding: '12px 28px', fontSize: 15, fontWeight: 700, border: 'none', cursor: 'pointer' }}
          >
            Refresh Now
          </button>
        </div>
      );
    }

    // Non-recoverable errors show a generic error message without technical details
    return (
      <div
        className="fixed inset-0 z-[9999] flex flex-col items-center justify-center gap-4 bg-[#f2f7f3] p-6 text-center dark:bg-slate-950"
        style={{ position: 'fixed', inset: 0, zIndex: 9999, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, background: '#f2f7f3', padding: 24, textAlign: 'center', fontFamily: 'system-ui, sans-serif' }}
      >
        <PortalLogo size="xl" />
        <div
          className="max-w-md rounded-2xl border border-red-200 bg-white/95 p-5 shadow-sm dark:border-red-900 dark:bg-slate-900"
          style={{ maxWidth: 420, borderRadius: 16, border: '1px solid #fecaca', background: '#ffffff', padding: 20, boxShadow: '0 1px 3px rgba(0,0,0,0.08)' }}
        >
          <h2 className="text-base font-black text-slate-950 dark:text-white" style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', margin: 0 }}>Something went wrong</h2>
          <p className="mt-2 text-sm font-semibold text-slate-600 dark:text-slate-300" style={{ fontSize: 14, color: '#475569', margin: '8px 0 0' }}>
            The page could not load. Please try refreshing.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2" style={{ marginTop: 16, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
            <button type="button" onClick={() => window.location.reload()} className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-black text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500" style={{ borderRadius: 12, background: '#047857', color: '#ffffff', padding: '8px 16px', fontSize: 14, fontWeight: 700, border: 'none', cursor: 'pointer' }}>
              Retry
            </button>
            <button type="button" onClick={() => void clearAppCacheAndReload()} className="rounded-xl border border-emerald-200 bg-white px-4 py-2 text-sm font-black text-emerald-800 hover:bg-emerald-50 dark:border-emerald-800 dark:bg-slate-800 dark:text-emerald-300 dark:hover:bg-slate-700" style={{ borderRadius: 12, border: '1px solid #a7f3d0', background: '#ffffff', color: '#065f46', padding: '8px 16px', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
              Clear cache and reload
            </button>
          </div>
        </div>
      </div>
    );
  }
}

export function SafeSuspense({ children, fallback, resetKey }: LazyLoadBoundaryProps) {
  return (
    <LazyLoadBoundary fallback={fallback} resetKey={resetKey}>
      <Suspense fallback={fallback || <PageLoader />}>{children}</Suspense>
    </LazyLoadBoundary>
  );
}

export function PublicReadOnlyShell({
  title,
  onHome,
  children,
}: {
  title: string;
  onHome: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#f2f7f3] dark:bg-slate-950">
      <header className="sticky top-0 z-40 border-b border-emerald-800/20 bg-gradient-to-r from-emerald-800 via-emerald-700 to-emerald-700 text-white shadow-lg">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <PortalLogo size="sm" />
            <div className="min-w-0">
              <h1 className="truncate text-sm font-black sm:text-base font-[var(--font-stylish)]">AGRONIX</h1>
              <p className="truncate text-xs font-semibold text-emerald-100">{title} - Public view</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onHome}
            className="shrink-0 rounded-lg bg-white/15 px-3 py-2 text-sm font-black transition hover:bg-white/25"
          >
            Login
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-7xl p-4 md:p-6 lg:p-8">
        <SafeSuspense fallback={<PageLoader />}>{children}</SafeSuspense>
      </main>
    </div>
  );
}


