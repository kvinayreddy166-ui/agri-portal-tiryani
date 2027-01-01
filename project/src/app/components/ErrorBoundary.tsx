import React, { Component, ReactNode } from 'react';
import { clearAppCacheAndReload, APP_BUILD_LABEL } from '../../shared/lib/appVersion';
import { PortalLogo } from '../../shared/components/ui/PortalLogo';
import { isRecoverableChunkError, recoverFromStaleAssets } from '../../shared/lib/pwaRecovery';
import { logClientError } from '../../shared/lib/errorDrain';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
  recovering: boolean;
  showUpdateScreen: boolean;
}

const RELOAD_ATTEMPT_KEY = 'agronix-update-reload-attempt';
const GENERIC_ERROR_CODE = 'AGRX-ERR-001';

function hasRecentReloadAttempt(): boolean {
  try {
    const lastAttempt = window.sessionStorage.getItem(RELOAD_ATTEMPT_KEY);
    return Boolean(lastAttempt && Date.now() - Number(lastAttempt) < 30000);
  } catch {
    return false;
  }
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, recovering: false, showUpdateScreen: false };

  static getDerivedStateFromError(error: Error): State {
    if (isRecoverableChunkError(error.message)) {
      const alreadyTried = hasRecentReloadAttempt();
      return { error, recovering: !alreadyTried, showUpdateScreen: alreadyTried };
    }
    return { error, recovering: false, showUpdateScreen: false };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    if (import.meta.env.DEV) console.error('App error:', error, info.componentStack);
    logClientError({
      source: 'error-boundary',
      error,
      componentStack: info.componentStack ?? undefined,
    });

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
    if (this.state.error) {
      if (this.state.recovering) {
        return (
          <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#f2f7f3] p-6 text-center dark:bg-slate-950">
            <PortalLogo size="lg" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
              Updating AGRONIX…
            </p>
          </div>
        );
      }

      if (this.state.showUpdateScreen) {
        return (
          <div className="flex min-h-screen flex-col items-center justify-center bg-[#f2f7f3] p-6 text-center dark:bg-slate-950">
            <PortalLogo size="lg" />
            <div className="mt-8 max-w-md">
              <h1 className="text-2xl font-black text-slate-900 dark:text-white">
                AGRONIX
              </h1>
              <p className="mt-4 text-base font-bold text-slate-700 dark:text-slate-200">
                A new version of AGRONIX is available.
              </p>
              <p className="mt-2 text-sm font-semibold text-slate-600 dark:text-slate-400">
                Please refresh the application to continue.
              </p>
            </div>
            <button
              type="button"
              onClick={this.handleRefreshNow}
              className="mt-8 rounded-xl bg-emerald-700 px-8 py-3 text-base font-bold text-white transition-[background-color,transform] duration-150 hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50 focus-visible:ring-offset-2 active:scale-[0.97]"
            >
              Refresh Now
            </button>
          </div>
        );
      }

      // Non-recoverable errors still show the original error page
      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#f2f7f3] p-6 text-center dark:bg-slate-950">
          <PortalLogo size="md" />
          <div>
            <h1 className="text-xl font-black text-slate-900 dark:text-white">
              Something went wrong
            </h1>
            <p className="mt-2 max-w-md text-sm font-semibold text-slate-600 dark:text-slate-300">
              {this.state.error.message}
            </p>
            <p className="mt-2 text-xs font-bold text-slate-500 dark:text-slate-400">
              App Version: {APP_BUILD_LABEL} · Error Code: {GENERIC_ERROR_CODE}
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white transition-[background-color,transform] duration-150 hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50 focus-visible:ring-offset-2 active:scale-[0.97]"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={() => void clearAppCacheAndReload()}
              className="rounded-xl border border-emerald-200 bg-white px-5 py-2.5 text-sm font-bold text-emerald-800 transition-[background-color,transform] duration-150 hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50 focus-visible:ring-offset-2 active:scale-[0.97] dark:border-emerald-800 dark:bg-slate-800 dark:text-emerald-300 dark:hover:bg-slate-700"
            >
              Clear cache
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}