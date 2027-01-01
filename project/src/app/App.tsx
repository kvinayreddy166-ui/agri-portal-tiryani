import React, { Suspense, lazy, startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth, AuthProvider } from '../shared/context/AuthContext';
import { LanguageProvider } from '../shared/context/LanguageContext';
import { ThemeProvider, useTheme } from '../shared/context/ThemeContext';
import { GlobalMobileDatePickerProvider } from '../shared/components/ui/DateInput';
import { confirmDiscardIfDirty } from '../features/officers-toolkit/inspection/useDirtyGuard';
import { ACTS_AND_ORDERS_BACK_EVENT } from '../shared/lib/breadcrumbTrail';
import { BrowserRouter, Navigate, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { SEO, OrganizationSchema } from './components/SEO';

const OfflineScreen = lazy(() => import('./components/OfflineScreen').then((m) => ({ default: m.OfflineScreen })));
import {
  ALWAYS_LIGHT_PATHS,
  PUBLIC_AUTH_ROUTES,
  PUBLIC_PAGES,
  PUBLIC_VIEW_PAGES,
  SIGNED_OUT_LIGHT_PATHS,
  VALID_PAGES,
  getPageBackFallback,
  pageToPath,
  resolvePageFromLocation,
} from './router/paths';
import {
  useAppBootReady,
  useAppScrollRestoration,
  useInitialBackFallback,
} from './router/navigation';
import { GlobalAppLoader, LandingPageSkeleton, PageLoader, SafeSuspense } from './router/loading';
import { PageSwitch, PublicPageSwitch } from './router/PageSwitch';
import { Layout, Login, LandingPage } from './router/lazyPages';

import { safeStorage } from '../shared/lib/safeStorage';
// Dealer inspection forms run chromeless — they render their own full-page
// header/back inside a min-h-screen gradient shell instead of the app Layout.
const FULL_SCREEN_PAGE_KEYS = new Set([
  'seed-dealer-inspection',
  'fertilizer-dealer-inspection',
  'insecticide-dealer-inspection',
  'tour-diary-new',
  'tour-diary-resume',
]);

function AppContent() {
  const { user, loading, authChecked, appReady, isAdminUser, isElevatedOfficerUser, isTestUser, isDealerUser, isOfficerUser, officerProfile } = useAuth();
  const { isDark, appearance } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  const [isHydrated, setIsHydrated] = useState(true);
  const [forceAppShell, setForceAppShell] = useState(false);
  const currentPathIsPublic = PUBLIC_AUTH_ROUTES.has(location.pathname) || location.pathname === '/' || location.pathname === '/login' || location.pathname === '/disclaimer' || location.pathname === '/privacy-policy' || location.pathname === '/terms-conditions' || location.pathname === '/security-trust';
  const hideCalculatorLogo =
    location.pathname === '/officer-toolkit/fertilizer-calculator' ||
    location.pathname === '/officer-toolkit/acreage-calculator' ||
    location.pathname === '/fertilizer-calculator' ||
    location.pathname === '/acreage-calculator';
  useAppScrollRestoration(location, navigationType);
  useInitialBackFallback(location, loading, Boolean(user));



  // Flush officer records & archived documents created offline once idle
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const runBackgroundSync = () => {
      if (cancelled) return;
      void import('../features/officers-toolkit/services/officerDocumentArchiveService')
        .then((mod) => {
          if (!cancelled && mod?.OfficerDocumentArchiveService) {
            mod.OfficerDocumentArchiveService.initBackgroundSync();
          }
        })
        .catch(() => {
          // Ignore transient chunk errors during background sync warm-up
        });
      void import('../features/officers-toolkit/services/officerCloudSyncService')
        .then((mod) => {
          if (!cancelled && mod?.OfficerCloudSyncService) {
            mod.OfficerCloudSyncService.initOfflineSyncRetry();
          }
        })
        .catch(() => {
          // Ignore transient chunk errors during background sync warm-up
        });
    };

    const requestIdle = window.requestIdleCallback;
    if (requestIdle) {
      const idleId = requestIdle(runBackgroundSync, { timeout: 3500 });
      return () => {
        cancelled = true;
        window.cancelIdleCallback?.(idleId);
      };
    }

    const timerId = window.setTimeout(runBackgroundSync, 2500);
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [user]);

  // Warm up likely next-route JS chunks during browser idle time only on fast connections
  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const conn = (navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string; rtt?: number; downlink?: number };
    }).connection;
    if (
      conn?.saveData ||
      conn?.effectiveType === 'slow-2g' ||
      conn?.effectiveType === '2g' ||
      conn?.effectiveType === '3g' ||
      (typeof conn?.rtt === 'number' && conn.rtt > 300) ||
      (typeof conn?.downlink === 'number' && conn.downlink < 1.5)
    ) {
      return;
    }

    let cancelled = false;
    const prefetchChunks = () => {
      if (cancelled) return;
      if (!user) {
        void import('../features/auth/pages/Login').catch(() => {});
        return;
      }
      void import('../features/sampling-hub/pages/SmartSampling').catch(() => {});
      void import('../features/officers-toolkit/pages/InspectionCompliance').catch(() => {});
    };

    const requestIdle = window.requestIdleCallback;
    if (requestIdle) {
      const idleId = requestIdle(prefetchChunks, { timeout: 4000 });
      return () => {
        cancelled = true;
        window.cancelIdleCallback?.(idleId);
      };
    }

    const timerId = window.setTimeout(prefetchChunks, 2500);
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [user]);

  // Wait for hydration to complete before rendering
  useEffect(() => {
    // Signal the index.html pre-boot watchdog that the bundle executed and React
    // mounted — even if auth/network are still settling. Without this, a slow
    // auth check makes the watchdog fire before the 8s shell fallback and the
    // app reload-loops into the "New Update Available" screen.
    window.__TIRYANI_REACT_MOUNTED__ = true;
    setIsHydrated(true);
  }, []);

  useEffect(() => {
    if (authChecked && appReady && isHydrated) {
      setForceAppShell(false);
      return;
    }

    const timer = window.setTimeout(() => {
      console.warn('App startup took too long. Showing portal shell instead of keeping the full-page loader.');
      setForceAppShell(true);
    }, 5000);

    return () => window.clearTimeout(timer);
  }, [appReady, authChecked, isHydrated]);

  // Hard refresh escape hatch: if stuck loading for 15s, clear caches & force reload
  useEffect(() => {
    const shellReady = isHydrated && (authChecked || currentPathIsPublic || forceAppShell) && (appReady || currentPathIsPublic || forceAppShell);
    if (shellReady) return;

    const hardRefreshTimer = window.setTimeout(() => {
      console.warn('Hard refresh after 15s stuck loader');
      const forceRefresh = (window as unknown as { __TIRYANI_FORCE_REFRESH__?: (reason?: string) => void }).__TIRYANI_FORCE_REFRESH__;
      if (forceRefresh) {
        forceRefresh('stuck-loader');
      } else {
        window.location.reload();
      }
    }, 15000);

    return () => window.clearTimeout(hardRefreshTimer);
  }, [isHydrated, authChecked, appReady, forceAppShell, currentPathIsPublic]);

  const validPages = useMemo(() => VALID_PAGES, []);
  const getPageFromLocation = useCallback(() => resolvePageFromLocation(location), [location]);
  const [currentPage, setCurrentPage] = useState(() => getPageFromLocation());
  const pageRef = useRef(currentPage);

  const navigateToPage = useCallback(
    (page: string, options: { replace?: boolean } = {}) => {
      if (!validPages.has(page)) return;
      if (page !== pageRef.current && !confirmDiscardIfDirty()) return;
      startTransition(() => {
        setCurrentPage(page);
      });
      navigate(pageToPath(page), {
        replace: options.replace,
        state: { tiryaniPage: page, from: pageRef.current },
      });
    },
    [navigate, validPages]
  );

  useEffect(() => {
    pageRef.current = currentPage;
    safeStorage.setItem('tiryani-current-page', currentPage);
  }, [currentPage]);

  const handleBack = useCallback(() => {
    // Chromeless tour diary pages (new editor and draft resume) should always
    // go back to the Tour Diary landing page with replace to avoid history stack
    if (currentPage === 'tour-diary-new' || currentPage === 'tour-diary-resume') {
      // Use replace with state via React Router so history.state.idx stays intact
      navigate(pageToPath('tour-diary'), { replace: true, state: { tiryaniPage: 'tour-diary' } });
      startTransition(() => {
        setCurrentPage('tour-diary');
      });
      return;
    }
    // Acts & Orders keeps FCO card/section/form drill-downs inside the page —
    // let it unwind one level at a time before leaving the module.
    if (currentPage === 'acts-and-orders') {
      const backEvent = new CustomEvent(ACTS_AND_ORDERS_BACK_EVENT, { cancelable: true });
      window.dispatchEvent(backEvent);
      if (backEvent.defaultPrevented) return;
    }
    if (!confirmDiscardIfDirty()) return;
    const state = window.history.state as { idx?: number } | null;
    if (typeof state?.idx === 'number' && state.idx > 0) {
      navigate(-1);
      return;
    }
    const fallbackPage = getPageBackFallback(currentPage, isDealerUser, !!user);
    navigate(pageToPath(fallbackPage), { replace: true });
  }, [currentPage, isDealerUser, user, navigate]);

  useEffect(() => {
    const nextPage = getPageFromLocation();
    startTransition(() => {
      setCurrentPage(nextPage);
    });
  }, [getPageFromLocation]);

  useEffect(() => {
    if ((location.pathname === '/' || location.pathname === '/login') && !location.search && user) {
      const page = isDealerUser ? 'dealer-portal' : 'dashboard';
      navigate(pageToPath(page), { replace: true, state: { tiryaniPage: page } });
    }
  }, [isDealerUser, location.pathname, location.search, navigate, user]);

  useEffect(() => {
    if (user && isDealerUser && currentPage === 'dashboard') {
      navigateToPage('dealer-portal', { replace: true });
    }
  }, [currentPage, isDealerUser, navigateToPage, user]);

  useEffect(() => {
    const isDefaultAuthRoute = location.pathname === '/' || location.pathname === '/login';

    if (user && isDealerUser && isDefaultAuthRoute) {
      navigateToPage('dealer-portal', { replace: true });
      return;
    }

    if (user && !isDealerUser && isDefaultAuthRoute) {
      safeStorage.removeItem('tiryani-post-login-page');
      navigateToPage('dashboard', { replace: true });
    }
  }, [location.pathname, user, isDealerUser, navigateToPage]);

  useEffect(() => {
    if (
      loading ||
      user ||
      currentPage === 'landing' ||
      currentPage === 'dashboard' ||
      PUBLIC_VIEW_PAGES.has(currentPage) ||
      PUBLIC_PAGES.has(currentPage) ||
      PUBLIC_AUTH_ROUTES.has(location.pathname) ||
      location.pathname === '/disclaimer' ||
      location.pathname === '/privacy-policy' ||
      location.pathname === '/terms-conditions' ||
      location.pathname === '/security-trust'
    ) return;
    navigateToPage('landing', { replace: true });
  }, [currentPage, loading, location.pathname, navigateToPage, user]);

  // On sign-out, always land on the login screen — even when the current page
  // is publicly viewable. The ref ensures this only fires for the
  // authenticated → signed-out transition, so visitors who never logged in can
  // keep browsing public pages undisturbed.
    const wasAuthenticatedRef = useRef(Boolean(user));
  useEffect(() => {
    if (user) {
      wasAuthenticatedRef.current = true;
      return;
    }
    // Only redirect if user was authenticated and has now signed out (and auth check is complete)
    if (!wasAuthenticatedRef.current || loading || !authChecked) return;
    wasAuthenticatedRef.current = false;
    if (location.pathname !== '/login' && location.pathname !== '/') {
      navigate('/login', { replace: true });
    }
  }, [authChecked, loading, location.pathname, navigate, user]);

  useEffect(() => {
    if (loading || user) return;
    // This effect is no longer needed since PUBLIC_AUTH_ROUTES handles all officer-toolkit routes
    // Keeping it empty to prevent any unintended redirects
  }, [loading, location.pathname, navigate, user]);

  // Public surfaces always render light — the internal dark mode must never
  // leak onto login/home/auth pages, or onto public directories for visitors.
  const normalizedPath = location.pathname.replace(/\/+$/, '') || '/';
  const isLightOnlyRoute =
    ALWAYS_LIGHT_PATHS.has(normalizedPath) ||
    (!user && SIGNED_OUT_LIGHT_PATHS.has(normalizedPath));
  useEffect(() => {
    const root = document.documentElement;
    const effectiveDark = isDark && !isLightOnlyRoute;
    const effectiveModern = appearance === 'modern' && !isLightOnlyRoute;
    root.classList.toggle('dark', effectiveDark);
    if (effectiveModern) {
      root.setAttribute('data-appearance', 'modern');
    } else {
      root.removeAttribute('data-appearance');
    }
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', effectiveDark ? '#020617' : '#f0fdf4');
  }, [isDark, appearance, isLightOnlyRoute]);

  const shellReady = isHydrated && (authChecked || currentPathIsPublic || forceAppShell) && (appReady || currentPathIsPublic || forceAppShell);
  useAppBootReady(shellReady);

  // Show loader during initial load or hydration (must be after all hooks). Public/officer toolkit routes are allowed to render even if auth is slow.
  if (!shellReady) {
    return <GlobalAppLoader hideLogo={hideCalculatorLogo} />;
  }

  // Wait for auth check on officer-toolkit routes or auth callback URLs so
  // signed-in users don't flash the landing/login screen before auth resolves.
  const officerPathNeedsAuth = location.pathname === '/officer-toolkit' || location.pathname.startsWith('/officer-toolkit/') || location.pathname === '/enforcement-tracker';
  const hasAuthCallbackParams =
    location.hash.includes('access_token=') ||
    location.hash.includes('refresh_token=') ||
    new URLSearchParams(location.search).has('code');
  if (!user && loading && (officerPathNeedsAuth || hasAuthCallbackParams)) {
    return <GlobalAppLoader hideLogo={hideCalculatorLogo} />;
  }

  if (!user) {
    if (location.pathname === '/login') {
      return (
        <SafeSuspense fallback={<PageLoader hideLogo={hideCalculatorLogo} />}>
          <Login />
        </SafeSuspense>
      );
    }

    if (location.pathname === '/' || location.pathname === '/home' || location.pathname === '/landing') {
      return (
        <SafeSuspense fallback={<LandingPageSkeleton />}>
          <LandingPage />
        </SafeSuspense>
      );
    }

    if (location.pathname === '/officer-toolkit' || location.pathname.startsWith('/officer-toolkit/')) {
      return <Navigate to="/login" replace />;
    }

    if (PUBLIC_PAGES.has(currentPage)) {
      return (
        <PublicPageSwitch
          currentPage={currentPage}
          onPublicShellHome={() => navigateToPage('landing')}
        />
      );
    }

    return (
      <SafeSuspense fallback={<PageLoader hideLogo={hideCalculatorLogo} />}>
        <Login />
      </SafeSuspense>
    );
  }

  if (
    location.pathname === '/' ||
    location.pathname === '/home' ||
    location.pathname === '/landing' ||
    location.pathname === '/login'
  ) {
    return <Navigate to={isDealerUser ? '/dealer-portal' : '/dashboard'} replace />;
  }

  const pageSwitch = (
    <PageSwitch currentPage={currentPage} isAdminUser={isAdminUser} isTestUser={isTestUser} isOfficerUser={isOfficerUser} isElevatedOfficerUser={isElevatedOfficerUser} officerDesignation={officerProfile?.designation} onNavigate={navigateToPage} />
  );

  return (
    <SafeSuspense resetKey={currentPage} fallback={<PageLoader hideLogo={hideCalculatorLogo} />}>
      {FULL_SCREEN_PAGE_KEYS.has(currentPage) ? (
        pageSwitch
      ) : (
        <Layout currentPage={currentPage} onNavigate={navigateToPage} onBack={handleBack}>
          {pageSwitch}
        </Layout>
      )}
    </SafeSuspense>
  );
}

function languageSectionFromPath(pathname: string) {
  const normalized = pathname.replace(/^\/+|\/+$/g, '') || 'login';
  return normalized.replace(/\/+ /g, ':').replace(/\/+/g, ':');
}

function LanguageScope({ children }: { children: React.ReactNode }) {
  const { user, dealerId } = useAuth();
  const location = useLocation();
  const userKey = dealerId || user?.id || user?.email || 'public';
  // Signed-in users (admin, officer, dealer) share a single language across
  // every module. Signed-out pages (login, landing/homepage) keep their
  // per-route scopes so their existing behaviour is untouched.
  const sectionKey = user ? 'app' : languageSectionFromPath(location.pathname);

  return (
    <LanguageProvider userKey={userKey} sectionKey={sectionKey}>
      {children}
    </LanguageProvider>
  );
}

function App() {
  return (
    <HelmetProvider>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <LanguageScope>
              <SEO />
              <OrganizationSchema />
              <Suspense fallback={null}>
                <OfflineScreen />
              </Suspense>
              <GlobalMobileDatePickerProvider />
              <AppContent />
            </LanguageScope>
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </HelmetProvider>
  );
}

export default App;
