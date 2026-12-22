// Pre-boot watchdog only. All post-boot service-worker/cache management
// lives in src/shared/lib/pwaRecovery.ts — keep it that way.
(function () {
  var recoveryKey = 'tiryani-startup-recovery-v4';
  window.__TIRYANI_APP_BOOTED__ = false;
  // Set by App.tsx once React mounts — proves the bundle executed even if
  // auth/network are still settling.
  window.__TIRYANI_REACT_MOUNTED__ = false;

  function appBooted() {
    return Boolean(window.__TIRYANI_APP_BOOTED__ || window.__TIRYANI_REACT_MOUNTED__);
  }

  function safeSessionGet(key) {
    try { return sessionStorage.getItem(key); } catch (error) { return null; }
  }

  function safeSessionSet(key, value) {
    try { sessionStorage.setItem(key, value); } catch (error) {}
  }

  function clearAppBuildMetadata() {
    try { localStorage.removeItem('tiryani-app-build-version'); } catch (error) {}
    try {
      sessionStorage.removeItem('tiryani-startup-recovery-v1');
      sessionStorage.removeItem('tiryani-startup-recovery-v2');
      sessionStorage.removeItem('tiryani-startup-recovery-v3');
      sessionStorage.removeItem(recoveryKey);
      sessionStorage.removeItem('tiryani-pwa-recovery-attempted-at');
    } catch (error) {}
  }

  function clearCachesOnly() {
    if (!('caches' in window)) return Promise.resolve();
    return caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) { return caches.delete(key); }));
    });
  }

  function unregisterServiceWorkers() {
    if (!('serviceWorker' in navigator)) return Promise.resolve();
    return navigator.serviceWorker.getRegistrations().then(function (registrations) {
      return Promise.all(registrations.map(function (registration) { return registration.unregister(); }));
    }).catch(function () {});
  }

  function hardRefresh(reason) {
    var finished = false;
    var finish = function () {
      if (finished) return;
      finished = true;
      try {
        var currentPath = window.location.pathname;
        var isPublicRoute = currentPath.startsWith('/officer-toolkit/') || currentPath === '/officer-toolkit';
        var targetPath = isPublicRoute ? currentPath : '/';
        var url = new URL(targetPath, window.location.origin);
        url.searchParams.set('refresh', String(Date.now()));
        window.location.replace(url.toString());
      } catch (error) {
        window.location.reload();
      }
    };
    window.setTimeout(finish, 3000);
    Promise.resolve()
      .then(clearAppBuildMetadata)
      .then(unregisterServiceWorkers)
      .then(clearCachesOnly)
      .then(finish, finish);
  }

  function dismissRecoveryAndContinue() {
    safeSessionSet('tiryani-skip-watchdog', '1');
    clearAppBuildMetadata();
    var loader = document.getElementById('startup-loader');
    if (loader) {
      loader.innerHTML = '<img src="/images/agronix-logo-original.webp" alt="Agronix" width="96" height="96" style="height:96px;width:96px;border-radius:50%;object-fit:cover;background:white;box-shadow:0 18px 40px rgba(15,23,42,.16)" /><div style="font-size:14px;font-weight:700">Loading Agronix...</div>';
    }
    if (!appBooted()) {
      window.location.href = window.location.pathname;
    }
  }

  function showRecoveryOptions() {
    if (appBooted() || safeSessionGet('tiryani-skip-watchdog') === '1') return;
    var loader = document.getElementById('startup-loader');
    if (!loader) return;
    loader.innerHTML = '<img src="/images/agronix-logo-original.webp" alt="Agronix" width="96" height="96" style="height:96px;width:96px;border-radius:50%;object-fit:cover;background:white;box-shadow:0 18px 40px rgba(15,23,42,.16)" /><div style="font-size:16px;font-weight:900">New Update Available</div><div style="max-width:380px;text-align:center;font-size:13px;font-weight:600;color:#475569">A new version of Agronix is ready to install.</div><div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:16px"><button type="button" id="btn-update-agronix" style="border:0;border-radius:12px;background:#047857;color:white;padding:10px 16px;font-weight:800;cursor:pointer">Update</button><button type="button" id="btn-later-agronix" style="border:1px solid #a7f3d0;border-radius:12px;background:white;color:#047857;padding:10px 16px;font-weight:800;cursor:pointer">Later</button></div>';

    var btnUpdate = document.getElementById('btn-update-agronix');
    var btnLater = document.getElementById('btn-later-agronix');
    if (btnUpdate) {
      btnUpdate.onclick = function () {
        hardRefresh('manual');
      };
    }
    if (btnLater) {
      btnLater.onclick = function () {
        dismissRecoveryAndContinue();
      };
    }
  }

  function recoverFromStartupFailure(reason) {
    if (appBooted() || safeSessionGet('tiryani-skip-watchdog') === '1') return;
    var attempts = Number(safeSessionGet(recoveryKey) || 0);
    if (attempts >= 2) {
      showRecoveryOptions();
      return;
    }
    safeSessionSet(recoveryKey, String(attempts + 1));
    hardRefresh(reason || 'startup');
  }

  // Dev server: never allow a SW — it serves stale Vite modules. Must run
  // before main.tsx because a controlled page can be served stale bundles.
  var isDevHost = /^(localhost|127\.0\.0\.1|\[::1\]|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)$/.test(window.location.hostname) || window.location.port === '5173';
  if (isDevHost) unregisterServiceWorkers();

  window.__TIRYANI_FORCE_REFRESH__ = hardRefresh;

  // 12s timeout if bundle completely failed to boot on mobile connections
  window.setTimeout(function () {
    if (!appBooted() && safeSessionGet('tiryani-skip-watchdog') !== '1') {
      recoverFromStartupFailure('timeout');
    }
  }, 12000);

  // Only listen for fatal script tag load failures before React mounts.
  window.addEventListener('error', function (event) {
    if (appBooted() || safeSessionGet('tiryani-skip-watchdog') === '1') return;
    var target = event && event.target;
    if (target && target.tagName === 'SCRIPT') {
      recoverFromStartupFailure('script-load-error');
    }
  }, true);
})();
