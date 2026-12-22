import React, { createContext, useContext, useEffect, useMemo, useRef, useState, ReactNode, useCallback } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase, isAdmin, isTestUser, isDealerUser, isOfficerUser, isElevatedOfficerUser, getDealerIdFromUser, clearPersistedSupabaseAuth } from '../lib/supabase';
import { safeStorage, setStorageActiveUser } from '../lib/safeStorage';
import {
  DEALER_DEFAULT_PASSWORD,
  dealerEmailFromPhone,
  isValidDealerPassword,
  normalizePhone,
} from '../../features/auth/lib/dealerAuth';
import {
  dealerLoginNotConfiguredError,
  isDealerRpcMissing,
} from '../../features/auth/lib/dealerLoginMessages';
import type { OfficerProfile, OfficerRegistrationData } from '../../features/auth/types/officerAuth';
import { checkLoginThrottle, logSecurityEvent, recordLoginAttempt } from '../lib/securityAudit';

const AUTH_STARTUP_TIMEOUT_MS = 3000;

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  authChecked: boolean;
  appReady: boolean;
  isAdminUser: boolean;
  isElevatedOfficerUser: boolean;
  isTestUser: boolean;
  isDealerUser: boolean;
  isOfficerUser: boolean;
  officerProfile: OfficerProfile | null;
  dealerId: string | null;
  dealerName: string | null;
  signIn: (email: string, password: string, captchaToken?: string) => Promise<{ error: Error | null }>;
  signInOfficerOtp: (email: string, captchaToken?: string) => Promise<{ error: Error | null }>;
  verifyOfficerOtp: (email: string, token: string) => Promise<{ error: Error | null }>;
  registerOfficer: (data: OfficerRegistrationData, captchaToken?: string) => Promise<{ error: Error | null }>;
  refreshOfficerProfile: () => Promise<void>;
  signInDealer: (phone: string, password: string, captchaToken?: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function applySession(
  session: Session | null,
  setSession: (s: Session | null) => void,
  setUser: (u: User | null) => void,
  setIsAdminUser: (v: boolean) => void,
  setIsElevatedOfficerUserFlag: (v: boolean) => void,
  setIsTestUser: (v: boolean) => void,
  setIsDealer: (v: boolean) => void,
  setDealerId: (v: string | null) => void,
  setDealerName: (v: string | null) => void
) {
  const newSession = session;
  const newUser = newSession?.user ?? null;
  setStorageActiveUser(newUser?.id ?? null);
  setSession(newSession);
  setUser(newUser);
  setIsAdminUser(isAdmin(newUser?.email));
  setIsElevatedOfficerUserFlag(isElevatedOfficerUser(newUser?.email));
  setIsTestUser(isTestUser(newUser?.email));
  const dealer = isDealerUser(newUser);
  setIsDealer(dealer);
  setDealerId(dealer ? getDealerIdFromUser(newUser) : null);
  setDealerName(dealer ? (newUser?.user_metadata?.dealer_name as string) || null : null);
}

async function recordDealerLogin(dealerId: string | null) {
  if (!dealerId) return;
  const { error } = await supabase.rpc('record_dealer_login', { p_dealer_id: dealerId });
  if (error && !error.message?.toLowerCase().includes('function')) {
    console.warn('Dealer login timestamp was not recorded:', error.message);
  }
}

function getInitialPersistedSession(): { session: Session | null; user: User | null } {
  if (typeof window === 'undefined') return { session: null, user: null };
  try {
    for (let i = 0; i < safeStorage.length; i++) {
      const key = safeStorage.key(i);
      if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) {
        const raw = safeStorage.getItem(key);
        if (raw) {
          const parsed = JSON.parse(raw);
          const sess = (parsed?.currentSession || parsed) as Session;
          if (sess?.user) {
            setStorageActiveUser(sess.user.id);
            return { session: sess, user: sess.user };
          }
        }
      }
    }
  } catch (err) {
    console.warn('Could not read cached session:', err);
  }
  return { session: null, user: null };
}

function getInitialCachedProfile(): OfficerProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = safeStorage.getItem('tiryani_officer_profile');
    if (raw) {
      const parsed = JSON.parse(raw) as OfficerProfile;
      if (parsed?.status && parsed.status !== 'active') return null;
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [initial] = useState(getInitialPersistedSession);
  const initialRef = useRef(initial);
  const [user, setUser] = useState<User | null>(() => initial.user);
  const [session, setSession] = useState<Session | null>(() => initial.session);
  const [loading, setLoading] = useState(() => !initial.user);
  const [authChecked, setAuthChecked] = useState(() => Boolean(initial.user));
  const [appReady, setAppReady] = useState(() => Boolean(initial.user));
  const [isAdminUser, setIsAdminUser] = useState(() => isAdmin(initial.user?.email));
  const [isElevatedOfficerUserFlag, setIsElevatedOfficerUserFlag] = useState(() => isElevatedOfficerUser(initial.user?.email));
  const [isTestUserFlag, setIsTestUserFlag] = useState(() => isTestUser(initial.user?.email));
  const [isDealerUserFlag, setIsDealerUserFlag] = useState(() => isDealerUser(initial.user));
  const [isOfficerUserFlag, setIsOfficerUserFlag] = useState(() => isOfficerUser(initial.user) || isAdmin(initial.user?.email) || isElevatedOfficerUser(initial.user?.email));
  const [officerProfile, setOfficerProfile] = useState<OfficerProfile | null>(getInitialCachedProfile);
  const [dealerId, setDealerId] = useState<string | null>(() => (isDealerUser(initial.user) ? getDealerIdFromUser(initial.user) : null));
  const [dealerName, setDealerName] = useState<string | null>(() => (isDealerUser(initial.user) ? ((initial.user?.user_metadata?.dealer_name as string) || null) : null));
  const authCheckedRef = useRef(Boolean(initial.user));
  const explicitSignOutRef = useRef(false);
  const pendingSignInCheckRef = useRef(false);

  const SUSPENDED_MESSAGE = 'Your account has been suspended. Please contact the Administrator.';
  const PENDING_MESSAGE = 'Your account is awaiting approval from the Administrator. You will be able to access AGRONIX once your registration is approved.';
  const REJECTED_MESSAGE = 'Your registration has been rejected. Please contact the Administrator for further information.';
  const INACTIVE_MESSAGE = 'Your officer posting is currently marked inactive. Please contact the Administrator.';

  const getStatusMessage = useCallback((status: string) => (
    status === 'pending'
      ? PENDING_MESSAGE
      : status === 'rejected'
        ? REJECTED_MESSAGE
        : status === 'inactive'
          ? INACTIVE_MESSAGE
          : SUSPENDED_MESSAGE
  ), []);

  const getOfficerStatus = useCallback(async (targetUser: User | null): Promise<string | null> => {
    if (!targetUser || isAdmin(targetUser.email) || isDealerUser(targetUser)) return null;
    try {
      const { data } = await supabase
        .from('officer_profiles')
        .select('status')
        .eq('id', targetUser.id)
        .maybeSingle();
      // If no profile found, treat as suspended (fail-closed for security)
      if (!data) return 'suspended';
      return data.status;
    } catch {
      // On any error, treat as suspended (fail-closed for security)
      return 'suspended';
    }
  }, []);

  const fetchOfficerProfile = useCallback(async (targetUser: User | null) => {
    if (!targetUser || explicitSignOutRef.current) {
      setOfficerProfile(null);
      setIsOfficerUserFlag(false);
      return;
    }

    const isCurrentAdmin = isAdmin(targetUser.email);
    const isExplicitOfficer = isOfficerUser(targetUser) || isElevatedOfficerUser(targetUser.email);
    let profileQueryFailed = false;

    try {
      const { data, error } = await supabase
        .from('officer_profiles')
        .select('*')
        .eq('id', targetUser.id)
        .maybeSingle();

      if (explicitSignOutRef.current) return;

      if (error) {
        profileQueryFailed = true;
      } else if (data) {
        const profile = data as OfficerProfile;
        if (profile.status !== 'active' && !isCurrentAdmin) {
          const { data: liveData } = await supabase.auth.getSession();
          if (explicitSignOutRef.current || liveData?.session?.user?.id !== targetUser.id) return;
          console.warn('Non-active officer account blocked:', targetUser.email, profile.status);
          const notice =
            profile.status === 'pending'
              ? PENDING_MESSAGE
              : profile.status === 'rejected'
                ? REJECTED_MESSAGE
                : profile.status === 'inactive'
                  ? INACTIVE_MESSAGE
                  : SUSPENDED_MESSAGE;
          safeStorage.setItem('agri_auth_notice', notice);
          void supabase.auth.signOut();
          return;
        }
        setOfficerProfile(profile);
        setIsOfficerUserFlag(true);
        try {
          safeStorage.setItem('tiryani_officer_profile', JSON.stringify(profile));
        } catch {
          // ignore quota errors
        }
        return;
      }
    } catch (err) {
      profileQueryFailed = true;
      console.warn('Could not query officer_profiles table:', err);
    }

    if (explicitSignOutRef.current || profileQueryFailed) {
      return;
    }

    // Fallback: Only for admin users, NOT for regular officers
    // Regular officers without a database profile are treated as a security risk
    if (isCurrentAdmin) {
      const fallbackProfile: OfficerProfile = {
        id: targetUser.id,
        full_name: (targetUser.user_metadata?.full_name as string) || 'K. Vinay Reddy',
        designation: (targetUser.user_metadata?.designation as string) || 'MAO',
        hrms_id: (targetUser.user_metadata?.hrms_id as string) || '',
        qualification: (targetUser.user_metadata?.qualification as string) || '',
        district: (targetUser.user_metadata?.district as string) || 'Kumurambheem Asifabad',
        mandal: (targetUser.user_metadata?.mandal as string) || 'Tiryani',
        division: (targetUser.user_metadata?.division as string) || '',
        phone: (targetUser.user_metadata?.phone as string) || '',
        email: targetUser.email || '',
        role: 'admin',
        status: 'active',
      };
      setOfficerProfile(fallbackProfile);
      setIsOfficerUserFlag(true);
    } else if (isExplicitOfficer) {
      // Only block if the session is still live for this exact user (never during manual logout)
      const { data: liveData } = await supabase.auth.getSession();
      if (explicitSignOutRef.current || liveData?.session?.user?.id !== targetUser.id) {
        return;
      }
      console.warn('Officer user without database profile:', targetUser.email);
      safeStorage.setItem('agri_auth_notice', 'Your profile could not be verified. Please contact the AGRONIX Administrator.');
      void supabase.auth.signOut();
      return;
    } else {
      setOfficerProfile(null);
      setIsOfficerUserFlag(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    let subscription: { unsubscribe: () => void } | null = null;
    let completed = false;
    let startupTimer = 0;

    const acceptSessionIfActive = async (sess: Session) => {
      const targetUser = sess.user;
      if (isAdmin(targetUser?.email) || isDealerUser(targetUser)) {
        if (!mounted) return;
        applySession(sess, setSession, setUser, setIsAdminUser, setIsElevatedOfficerUserFlag, setIsTestUserFlag, setIsDealerUserFlag, setDealerId, setDealerName);
        void fetchOfficerProfile(targetUser);
        return;
      }
      const officerStatus = await getOfficerStatus(targetUser);
      if (!mounted || explicitSignOutRef.current) return;
      if (officerStatus && officerStatus !== 'active') {
        safeStorage.setItem('agri_auth_notice', getStatusMessage(officerStatus));
        safeStorage.removeItem('tiryani_officer_profile');
        applySession(null, setSession, setUser, setIsAdminUser, setIsElevatedOfficerUserFlag, setIsTestUserFlag, setIsDealerUserFlag, setDealerId, setDealerName);
        setOfficerProfile(null);
        setIsOfficerUserFlag(false);
        void supabase.auth.signOut();
        return;
      }
      applySession(sess, setSession, setUser, setIsAdminUser, setIsElevatedOfficerUserFlag, setIsTestUserFlag, setIsDealerUserFlag, setDealerId, setDealerName);
      void fetchOfficerProfile(targetUser);
    };

    const finishLoading = async (sess: Session | null) => {
      if (!mounted || completed) return;
      completed = true;
      window.clearTimeout(startupTimer);
      if (sess) {
        await acceptSessionIfActive(sess);
      } else if (!initialRef.current.session) {
        applySession(null, setSession, setUser, setIsAdminUser, setIsElevatedOfficerUserFlag, setIsTestUserFlag, setIsDealerUserFlag, setDealerId, setDealerName);
        void fetchOfficerProfile(null);
      }
      if (!mounted) return;
      setLoading(false);
      setAuthChecked(true);
      authCheckedRef.current = true;
      setAppReady(true);
    };

    try {
      startupTimer = window.setTimeout(() => {
        console.warn('Auth session check timed out. Continuing to app shell.');
        void finishLoading(null);
      }, AUTH_STARTUP_TIMEOUT_MS);

      supabase.auth
        .getSession()
        .then(({ data: { session: sess } }) => {
          void finishLoading(sess);
        })
        .catch((err) => {
          console.error('Auth session error:', err);
          if (err?.message?.includes('fetch') || err?.message?.includes('network') || err?.message?.includes('Failed to fetch')) {
            console.warn('Network connectivity issue detected. App will continue in offline mode.');
          }
          void finishLoading(null);
        });

      const authState = supabase.auth.onAuthStateChange((event, sess) => {
        if (event === 'SIGNED_OUT') {
          applySession(null, setSession, setUser, setIsAdminUser, setIsElevatedOfficerUserFlag, setIsTestUserFlag, setIsDealerUserFlag, setDealerId, setDealerName);
          setOfficerProfile(null);
          setIsOfficerUserFlag(false);
          safeStorage.removeItem('tiryani_officer_profile');
          if (explicitSignOutRef.current) {
            safeStorage.removeItem('agri_auth_notice');
          }
        } else if (sess) {
          // Skip applying session while signIn / verifyOfficerOtp is verifying approval status.
          if (pendingSignInCheckRef.current) {
            return;
          }
          if (event === 'SIGNED_IN') {
            explicitSignOutRef.current = false;
            safeStorage.removeItem('agri_auth_notice');
          }
          void acceptSessionIfActive(sess);
        }
        if (!authCheckedRef.current) {
          void finishLoading(sess);
          return;
        }
        setLoading(false);
      });
      subscription = authState.data.subscription;
    } catch (err) {
      console.error('Auth startup error:', err);
      void finishLoading(null);
    }

    return () => {
      mounted = false;
      window.clearTimeout(startupTimer);
      subscription?.unsubscribe();
    };
  }, [fetchOfficerProfile, getOfficerStatus, getStatusMessage]);

  // Re-validate the officer profile when the user returns to the tab so a
  // mid-session suspension signs them out instead of waiting for next login.
  useEffect(() => {
    if (!user) return;
    const recheck = () => {
      if (document.visibilityState === 'visible') void fetchOfficerProfile(user);
    };
    document.addEventListener('visibilitychange', recheck);
    window.addEventListener('focus', recheck);
    return () => {
      document.removeEventListener('visibilitychange', recheck);
      window.removeEventListener('focus', recheck);
    };
  }, [user, fetchOfficerProfile]);

  const signIn = useCallback(async (email: string, password: string, captchaToken?: string) => {
    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedEmail || !password) {
      return { error: new Error('Email and password are required') };
    }

    const throttle = await checkLoginThrottle(normalizedEmail);
    if (!throttle.allowed) {
      const mins = Math.max(1, Math.ceil(throttle.retryAfterSeconds / 60));
      return { error: new Error(`Too many failed sign-in attempts. Please try again in ${mins} minute${mins === 1 ? '' : 's'}.`) };
    }

    explicitSignOutRef.current = false;
    pendingSignInCheckRef.current = true;
    safeStorage.removeItem('agri_auth_notice');

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
        options: captchaToken ? { captchaToken } : undefined,
      });

      await recordLoginAttempt(normalizedEmail, !error);
      if (error) {
        void logSecurityEvent({ module: 'auth', action: 'LOGIN_FAILED', actorEmail: normalizedEmail, details: { reason: error.message } });
        console.error('Supabase signIn error:', error.message);
        if (error.message === 'Email not confirmed') {
          return { error: new Error('Email not confirmed. Please check your email or contact the administrator.') };
        }
        if (error.message === 'Invalid login credentials') {
          return { error: new Error('Invalid email or password.') };
        }
        if (/user is banned/i.test(error.message)) {
          return {
            error: new Error(
              'Your account is awaiting approval from the Administrator (or has been rejected/suspended). You will be able to sign in once approved.'
            ),
          };
        }
        return { error };
      }

      const officerStatus = await getOfficerStatus(data.session?.user ?? null);
      if (officerStatus && officerStatus !== 'active') {
        const statusMessage = getStatusMessage(officerStatus);
        safeStorage.setItem('agri_auth_notice', statusMessage);
        safeStorage.removeItem('tiryani_officer_profile');
        await supabase.auth.signOut();
        return { error: new Error(statusMessage) };
      }

      applySession(
        data.session ?? null,
        setSession,
        setUser,
        setIsAdminUser,setIsElevatedOfficerUserFlag,setIsTestUserFlag,
        setIsDealerUserFlag,
        setDealerId,
        setDealerName
      );
      void fetchOfficerProfile(data.session?.user ?? null);
      void logSecurityEvent({
        module: 'auth',
        action: 'LOGIN',
        recordId: data.session?.user?.id ?? null,
        actorEmail: normalizedEmail,
      });

      return { error: null };
    } catch (error) {
      console.error('Auth signIn exception:', error);
      return { error: error as Error };
    } finally {
      pendingSignInCheckRef.current = false;
    }
  }, [fetchOfficerProfile, getOfficerStatus, getStatusMessage]);

  const signInOfficerOtp = useCallback(async (email: string, captchaToken?: string) => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      return { error: new Error('Please enter a valid official email address.') };
    }

    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: normalizedEmail,
        options: {
          // Do not allow creating unapproved accounts via OTP sign-in
          shouldCreateUser: false,
          emailRedirectTo: `${window.location.origin}/login`,
          ...(captchaToken ? { captchaToken } : {}),
        },
      });

      if (error) {
        if (error.message.toLowerCase().includes('signups not allowed') || error.message.toLowerCase().includes('user not found')) {
          return { error: new Error('Officer email not registered. Please register first using the Register tab.') };
        }
        return { error };
      }
      return { error: null };
    } catch (err) {
      return { error: err as Error };
    }
  }, []);

  const verifyOfficerOtp = useCallback(async (email: string, token: string) => {
    const normalizedEmail = email.trim().toLowerCase();
    const cleanedToken = token.trim();
    if (!normalizedEmail || !cleanedToken) {
      return { error: new Error('Email and OTP code are required.') };
    }

    explicitSignOutRef.current = false;
    pendingSignInCheckRef.current = true;
    safeStorage.removeItem('agri_auth_notice');

    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email: normalizedEmail,
        token: cleanedToken,
        type: 'email',
      });

      if (error) {
        return { error: new Error('Invalid or expired OTP code. Please try again.') };
      }

      if (data.session) {
        const officerStatus = await getOfficerStatus(data.session.user);
        if (officerStatus && officerStatus !== 'active') {
          const statusMessage = getStatusMessage(officerStatus);
          safeStorage.setItem('agri_auth_notice', statusMessage);
          safeStorage.removeItem('tiryani_officer_profile');
          await supabase.auth.signOut();
          return { error: new Error(statusMessage) };
        }
        applySession(
          data.session,
          setSession,
          setUser,
          setIsAdminUser,setIsElevatedOfficerUserFlag,setIsTestUserFlag,
          setIsDealerUserFlag,
          setDealerId,
          setDealerName
        );
        void fetchOfficerProfile(data.session.user);
        void logSecurityEvent({
          module: 'auth',
          action: 'OTP_LOGIN',
          recordId: data.session.user.id,
          actorEmail: normalizedEmail,
        });
      }
      return { error: null };
    } catch (err) {
      return { error: err as Error };
    } finally {
      pendingSignInCheckRef.current = false;
    }
  }, [fetchOfficerProfile, getOfficerStatus, getStatusMessage]);

  const registerOfficer = useCallback(async (data: OfficerRegistrationData, captchaToken?: string) => {
    const normalizedEmail = data.email.trim().toLowerCase();
    if (!normalizedEmail || !data.full_name || !data.designation || !data.district || !data.mandal || !data.phone) {
      return { error: new Error('Please fill in all mandatory officer registration fields.') };
    }

    try {
      // Use Edge Function to create user with email already confirmed (OTP verified via Resend)
      const { data: fnData, error: fnError } = await supabase.functions.invoke('register-officer', {
        body: {
          email: normalizedEmail,
          password: data.password?.trim() || `Agri@${data.phone.slice(-4)}#2026`,
          full_name: data.full_name.trim(),
          designation: data.designation.trim(),
          hrms_id: data.hrms_id?.trim() || '',
          qualification: data.qualification?.trim() || '',
          district: data.district.trim(),
          mandal: data.mandal.trim(),
          division: data.division?.trim() || '',
          assigned_cluster: data.assigned_cluster?.trim() || '',
          phone: data.phone.trim(),
          otp: data.otp?.trim() || '',
          captchaToken,
        },
      });

      if (fnError) {
        let serverErrorMsg = fnError.message;
        try {
          if ('context' in fnError && (fnError as any).context) {
            const errJson = await (fnError as any).context.json();
            if (errJson?.error) serverErrorMsg = errJson.error;
          }
        } catch {
          // ignore
        }
        return { error: new Error(serverErrorMsg || 'Failed to create officer account.') };
      }

      if (!fnData?.success) {
        return { error: new Error(fnData?.error || 'Failed to create officer account.') };
      }

      // Officer profile was created by Edge Function
      // User can now sign in with email + password
      return { error: null };
    } catch (err) {
      return { error: err as Error };
    }
  }, []);

  const refreshOfficerProfile = useCallback(async () => {
    if (user) {
      await fetchOfficerProfile(user);
    }
  }, [user, fetchOfficerProfile]);

  const signInDealer = useCallback(async (phone: string, password: string, captchaToken?: string) => {
    const digits = normalizePhone(phone);
    if (!digits || digits.length < 10) {
      return { error: new Error('Enter a valid 10-digit phone number registered in Dealers Directory.') };
    }

    const dealerPassword = password.trim() || DEALER_DEFAULT_PASSWORD;
    if (!isValidDealerPassword(dealerPassword)) {
      return {
        error: new Error(`Invalid dealer password. Use password: ${DEALER_DEFAULT_PASSWORD}`),
      };
    }

    const throttle = await checkLoginThrottle(`dealer:${digits}`);
    if (!throttle.allowed) {
      const mins = Math.max(1, Math.ceil(throttle.retryAfterSeconds / 60));
      return { error: new Error(`Too many failed sign-in attempts. Please try again in ${mins} minute${mins === 1 ? '' : 's'}.`) };
    }

    try {
      let portalEmail = dealerEmailFromPhone(phone);
      let targetDealerId: string | null = null;
      let dealerDisplayName = '';

      const { data: loginInfo, error: rpcError } = await supabase.rpc('get_dealer_login_info', {
        p_phone: digits,
      });

      if (rpcError && isDealerRpcMissing(rpcError.message)) {
        return { error: dealerLoginNotConfiguredError() };
      }

      if (!rpcError && loginInfo?.[0]) {
        const row = loginInfo[0] as { dealer_id: string; portal_email: string; dealer_name: string };
        portalEmail = row.portal_email || portalEmail;
        targetDealerId = row.dealer_id;
        dealerDisplayName = row.dealer_name || '';
      }

      const finishSignIn = async () => {
        explicitSignOutRef.current = false;
        safeStorage.removeItem('agri_auth_notice');
        const { data, error } = await supabase.auth.signInWithPassword({
          email: portalEmail.toLowerCase(),
          password: dealerPassword,
          options: captchaToken ? { captchaToken } : undefined,
        });
        if (error) {
          await recordLoginAttempt(`dealer:${digits}`, false);
          void logSecurityEvent({ module: 'auth', action: 'LOGIN_FAILED', actorEmail: portalEmail, details: { role: 'dealer', reason: error.message } });
          return { error };
        }
        await recordLoginAttempt(`dealer:${digits}`, true);
        const signedDealerId = targetDealerId || getDealerIdFromUser(data.session?.user);
        applySession(
          data.session ?? null,
          setSession,
          setUser,
          setIsAdminUser,setIsElevatedOfficerUserFlag,setIsTestUserFlag,
          setIsDealerUserFlag,
          setDealerId,
          setDealerName
        );
        void recordDealerLogin(signedDealerId);
        void logSecurityEvent({
          module: 'auth',
          action: 'DEALER_LOGIN',
          recordId: data.session?.user?.id ?? null,
          recordLabel: dealerDisplayName || digits,
          actorEmail: portalEmail,
          details: { dealer_id: signedDealerId },
        });
        return { error: null };
      };

      let result = await finishSignIn();
      if (!result.error) return { error: null };

      if (result.error.message?.toLowerCase().includes('database error querying schema')) {
        return {
          error: new Error(
            `Dealer login account needs repair. Admin: open Dealers Directory → Setup dealer login → select this dealer → Setup selected (password ${DEALER_DEFAULT_PASSWORD}).`
          ),
        };
      }

      const invalidCreds =
        result.error.message?.toLowerCase().includes('invalid login') ||
        result.error.message?.toLowerCase().includes('invalid credentials');

      if (invalidCreds) {
        const { error: signUpError } = await supabase.auth.signUp({
          email: portalEmail.toLowerCase(),
          password: dealerPassword,
          options: {
            data: {
              role: 'dealer',
              dealer_id: targetDealerId || '',
              dealer_name: dealerDisplayName,
              phone: digits,
            },
            ...(captchaToken ? { captchaToken } : {}),
          },
        });

        if (
          signUpError &&
          !signUpError.message.toLowerCase().includes('already registered') &&
          !signUpError.message.toLowerCase().includes('already been registered')
        ) {
          return {
            error: dealerLoginNotConfiguredError(),
          };
        }

        result = await finishSignIn();
        if (!result.error) return { error: null };
      }

      if (!loginInfo?.length) {
        if (rpcError) {
          return { error: dealerLoginNotConfiguredError() };
        }
        return {
          error: new Error(
            'Phone not found in Dealers Directory. Add the dealer with this phone number first.'
          ),
        };
      }

      return {
        error: new Error(
          result.error?.message ||
            `Dealer login failed. Confirm phone is in Dealers Directory and password is ${DEALER_DEFAULT_PASSWORD}.`
        ),
      };
    } catch (err) {
      return { error: err as Error };
    }
  }, []);

  const signOut = useCallback(async () => {
    explicitSignOutRef.current = true;
    safeStorage.removeItem('agri_auth_notice');
    safeStorage.removeItem('tiryani_officer_profile');
    void logSecurityEvent({
      module: 'auth',
      action: 'LOGOUT',
      recordId: user?.id ?? null,
      actorEmail: user?.email ?? null,
    });
    clearPersistedSupabaseAuth();
    setStorageActiveUser(null);
    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(new CustomEvent('agronix:officer_user_logout'));
      } catch {
        // ignore
      }
    }
    setSession(null);
    setUser(null);
    setIsAdminUser(false);
    setIsElevatedOfficerUserFlag(false);
    setIsDealerUserFlag(false);
    setIsOfficerUserFlag(false);
    setOfficerProfile(null);
    setDealerId(null);
    setDealerName(null);

    try {
      await Promise.race([
        supabase.auth.signOut({ scope: 'local' }),
        new Promise((resolve) => window.setTimeout(resolve, 1500)),
      ]);
    } catch (error) {
      console.error('Sign out error:', error);
    } finally {
      clearPersistedSupabaseAuth();
      safeStorage.removeItem('agri_auth_notice');
    }
  }, [user]);

  const contextValue = useMemo<AuthContextType>(
    () => ({
      user,
      session,
      loading,
      authChecked,
      appReady,
      isAdminUser,
      isElevatedOfficerUser: isElevatedOfficerUserFlag,
      isTestUser: isTestUserFlag,
      isDealerUser: isDealerUserFlag,
      isOfficerUser: isOfficerUserFlag,
      officerProfile,
      dealerId,
      dealerName,
      signIn,
      signInOfficerOtp,
      verifyOfficerOtp,
      registerOfficer,
      refreshOfficerProfile,
      signInDealer,
      signOut,
    }),
    [
      user,
      session,
      loading,
      authChecked,
      appReady,
      isAdminUser,
      isElevatedOfficerUserFlag,
      isTestUserFlag,
      isDealerUserFlag,
      isOfficerUserFlag,
      officerProfile,
      dealerId,
      dealerName,
      signIn,
      signInOfficerOtp,
      verifyOfficerOtp,
      registerOfficer,
      refreshOfficerProfile,
      signInDealer,
      signOut,
    ]
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
}

// Context modules intentionally export both the provider and hook.
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
