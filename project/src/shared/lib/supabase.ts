import { createClient } from '@supabase/supabase-js';
import type { Database } from '../types/database.generated.ts';

import { safeStorage } from './safeStorage';
const FALLBACK_SUPABASE_URL = 'https://szxtfeiswxugxukztnst.supabase.co';
const FALLBACK_SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN6eHRmZWlzd3h1Z3h1a3p0bnN0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk4MTM0MDcsImV4cCI6MjA5NTM4OTQwN30.tWylZO0WSSLmfWJ8o0R5Rmw16Dh5KRlrWKcshomhL7c';

const cleanEnvValue = (value: unknown) => {
  return String(value ?? '')
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .replace(/\s+/g, '');
};

const normalizeSupabaseUrl = (value: string) => {
  try {
    const url = new URL(value);
    return `${url.protocol}//${url.hostname}`;
  } catch {
    return value.replace(/\/$/, '');
  }
};

const isValidSupabaseUrl = (value: string) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname.endsWith('.supabase.co');
  } catch {
    return false;
  }
};

const isValidAnonKey = (value: string) => {
  return value.split('.').length === 3 && value.startsWith('eyJ');
};

const envSupabaseUrl = normalizeSupabaseUrl(cleanEnvValue(import.meta.env.VITE_SUPABASE_URL));
const envSupabaseAnonKey = cleanEnvValue(import.meta.env.VITE_SUPABASE_ANON_KEY);

export const supabaseUrl = isValidSupabaseUrl(envSupabaseUrl) ? envSupabaseUrl : FALLBACK_SUPABASE_URL;
export const supabaseAnonKey = isValidAnonKey(envSupabaseAnonKey)
  ? envSupabaseAnonKey
  : FALLBACK_SUPABASE_ANON_KEY;

export const clearPersistedSupabaseAuth = () => {
  if (typeof window === 'undefined') return;

  for (let index = safeStorage.length - 1; index >= 0; index -= 1) {
    const key = safeStorage.key(index);
    if (key?.startsWith('sb-') && key.endsWith('-auth-token')) {
      safeStorage.removeItem(key);
    }
  }
};

if (import.meta.env.DEV) {
  console.log('Supabase: Initializing client with URL:', supabaseUrl);
  console.log('Supabase: Anon key valid:', isValidAnonKey(supabaseAnonKey));
}

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: {
    autoRefreshToken: true,
    detectSessionInUrl: false,
    persistSession: true,
    flowType: 'pkce',
  },
  global: {
    headers: {
      'X-Client-Info': 'tiryani-portal',
    },
    fetch: (url, options) => {
      return fetch(url, {
        ...options,
        signal: options?.signal || AbortSignal.timeout(300000), // 5 minutes default, allow override
      });
    },
  },
  db: {
    schema: 'public',
  },
});

if (import.meta.env.DEV) {
  console.log('Supabase: Client initialized successfully');
}

export const isAdmin = (email: string | undefined) => {
  return email?.trim().toLowerCase() === 'k.vinayreddy166@gmail.com';
};

export const isTestUser = (email: string | undefined) => {
  return email?.trim().toLowerCase() === 'test@gmail.com';
};

// Officer who can VIEW all modules (except Dealer Management & User Management)
// but keeps regular officer privileges — no admin write/upload actions.
export const ELEVATED_OFFICER_EMAIL = 'agofficetiryani@gmail.com';
export const isElevatedOfficerUser = (email: string | undefined) => {
  return email?.trim().toLowerCase() === ELEVATED_OFFICER_EMAIL;
};

// auth.users.id of the portal admin — used to identify admin-created records.
export const ADMIN_USER_ID = '0aa47647-42c0-4000-af00-e10ef4c2a77b';

type AuthUserLike = {
  app_metadata?: Record<string, unknown>;
  user_metadata?: Record<string, unknown>;
} | null | undefined;

// app_metadata is service-role only (non-forgeable); user_metadata is kept as
// a read fallback for sessions issued before the app_metadata migration.
const metaRole = (user: AuthUserLike) =>
  (user?.app_metadata?.role as string | undefined) ??
  (user?.user_metadata?.role as string | undefined);

export const isDealerUser = (user: AuthUserLike) => {
  return metaRole(user) === 'dealer';
};

export const isOfficerUser = (user: AuthUserLike) => {
  return metaRole(user) === 'officer';
};

export const getDealerIdFromUser = (user: AuthUserLike) => {
  const id =
    (user?.app_metadata?.dealer_id as string | undefined) ??
    (user?.user_metadata?.dealer_id as string | undefined);
  return typeof id === 'string' && id.length > 0 ? id : null;
};
