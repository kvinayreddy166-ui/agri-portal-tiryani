import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { isTurnstileEnabled, loadTurnstileScript, TURNSTILE_SITE_KEY } from '../../../shared/lib/turnstile';

export interface TurnstileWidgetHandle {
  reset: () => void;
}

interface TurnstileWidgetProps {
  onVerify: (token: string) => void;
  onExpire?: () => void;
  onError?: () => void;
  theme?: 'light' | 'dark' | 'auto';
  className?: string;
}

/**
 * Cloudflare Turnstile widget. Renders nothing when VITE_TURNSTILE_SITE_KEY
 * is not configured, so the app keeps working before the key is set up.
 * Tokens are single-use — call ref.reset() after every submit attempt.
 */
export const TurnstileWidget = forwardRef<TurnstileWidgetHandle, TurnstileWidgetProps>(
  function TurnstileWidget({ onVerify, onExpire, onError, theme = 'auto', className }, ref) {
    const containerRef = useRef<HTMLDivElement>(null);
    const widgetIdRef = useRef<string | null>(null);
    const callbacksRef = useRef({ onVerify, onExpire, onError });
    callbacksRef.current = { onVerify, onExpire, onError };
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);

    const handleRetry = useCallback(() => {
      setFailed(false);
      setAttempt((n) => n + 1);
    }, []);

    useImperativeHandle(ref, () => ({
      reset: () => {
        setFailed(false);
        if (widgetIdRef.current && window.turnstile) {
          try {
            window.turnstile.reset(widgetIdRef.current);
          } catch {
            // Widget may already be gone — ignore.
          }
        }
      },
    }));

    useEffect(() => {
      if (!isTurnstileEnabled()) return;
      let cancelled = false;
      let mountTimer: ReturnType<typeof setTimeout> | null = null;

      loadTurnstileScript()
        .then(() => {
          if (cancelled) return;
          // Defer render by one tick so React 18 StrictMode's immediate
          // mount→unmount→remount doesn't race Turnstile's iframe postMessage.
          mountTimer = setTimeout(() => {
            if (cancelled || !containerRef.current || !window.turnstile) return;
            containerRef.current.innerHTML = '';
            setFailed(false);
            widgetIdRef.current = window.turnstile.render(containerRef.current, {
              sitekey: TURNSTILE_SITE_KEY,
              theme,
              callback: (token) => {
                setFailed(false);
                callbacksRef.current.onVerify(token);
              },
              'expired-callback': () => callbacksRef.current.onExpire?.(),
              'timeout-callback': () => {
                setFailed(true);
                callbacksRef.current.onExpire?.();
              },
              'error-callback': () => {
                setFailed(true);
                callbacksRef.current.onError?.();
              },
            });
          }, 0);
        })
        .catch(() => {
          if (!cancelled) {
            setFailed(true);
            callbacksRef.current.onError?.();
          }
        });

      return () => {
        cancelled = true;
        if (mountTimer) clearTimeout(mountTimer);
        if (widgetIdRef.current && window.turnstile) {
          try {
            window.turnstile.remove(widgetIdRef.current);
          } catch {
            // ignore
          }
          widgetIdRef.current = null;
        }
        if (containerRef.current) {
          containerRef.current.innerHTML = '';
        }
      };
    }, [theme, attempt]);

    if (!isTurnstileEnabled()) return null;
    return (
      <div className={className}>
        <div ref={containerRef} />
        {failed && (
          <div className="mt-2 flex items-center justify-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-[11px] font-semibold text-amber-900">
            <span>Verification failed to load.</span>
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-1 rounded bg-amber-200/70 px-2 py-0.5 font-bold text-amber-950 transition hover:bg-amber-300"
            >
              <RefreshCw className="h-3 w-3" />
              Retry
            </button>
          </div>
        )}
      </div>
    );
  }
);
