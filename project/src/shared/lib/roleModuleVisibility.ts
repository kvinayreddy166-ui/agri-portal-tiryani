import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { safeStorage } from './safeStorage';
import { normalizeOfficerDesignation } from '../../features/officers-toolkit/services/officerJurisdictionService';

export type OfficerVisibilityRoleKey = 'AEO' | 'MAO' | 'ADA' | 'DAO' | 'DNO';

export interface OfficerVisibilityRole {
  key: OfficerVisibilityRoleKey;
  label: string;
  fullLabel: string;
}

export const OFFICER_VISIBILITY_ROLES: OfficerVisibilityRole[] = [
  { key: 'AEO', label: 'AEO', fullLabel: 'Agricultural Extension Officer' },
  { key: 'MAO', label: 'MAO', fullLabel: 'Mandal Agriculture Officer' },
  { key: 'ADA', label: 'ADA', fullLabel: 'Asst. Director of Agriculture' },
  { key: 'DAO', label: 'DAO', fullLabel: 'District Agriculture Officer' },
  { key: 'DNO', label: 'DNO', fullLabel: 'District Nodal Officer' },
];

export type RoleModuleVisibilityMap = Record<string, string[]>;

export const DEFAULT_ROLE_MODULE_VISIBILITY: RoleModuleVisibilityMap = {
  AEO: ['supervisor-dashboard', 'knowledge'],
  MAO: ['knowledge'],
  ADA: ['knowledge'],
  DAO: ['knowledge'],
  DNO: ['knowledge'],
};

const STORAGE_KEY = 'tiryani_role_module_visibility_v1';
const CHANGE_EVENT = 'agronix:role-module-visibility-changed';

let memoryCache: RoleModuleVisibilityMap | null = null;
let fetchPromise: Promise<RoleModuleVisibilityMap> | null = null;

function readCachedMap(): RoleModuleVisibilityMap {
  if (memoryCache) return memoryCache;
  try {
    const raw = safeStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as RoleModuleVisibilityMap;
      if (parsed && typeof parsed === 'object') {
        memoryCache = parsed;
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_ROLE_MODULE_VISIBILITY;
}

function writeCachedMap(map: RoleModuleVisibilityMap) {
  memoryCache = map;
  try {
    safeStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<RoleModuleVisibilityMap>(CHANGE_EVENT, { detail: map }));
  }
}

export async function fetchRoleModuleVisibility(force = false): Promise<RoleModuleVisibilityMap> {
  if (!force && fetchPromise) return fetchPromise;

  fetchPromise = (async () => {
    try {
      const { data, error } = await (supabase.from as unknown as (tbl: string) => {
        select: (cols: string) => Promise<{
          data: Array<{ role_key: string; hidden_modules: string[] | null }> | null;
          error: { message?: string } | null;
        }>;
      })('role_module_visibility').select('role_key, hidden_modules');

      if (error || !data) {
        return readCachedMap();
      }

      const next: RoleModuleVisibilityMap = { ...DEFAULT_ROLE_MODULE_VISIBILITY };
      for (const row of data) {
        if (!row?.role_key) continue;
        next[row.role_key] = Array.isArray(row.hidden_modules) ? row.hidden_modules : [];
      }
      writeCachedMap(next);
      return next;
    } catch {
      return readCachedMap();
    } finally {
      fetchPromise = null;
    }
  })();

  return fetchPromise;
}

export async function saveRoleModuleVisibility(
  map: RoleModuleVisibilityMap,
  updatedBy?: string | null
): Promise<{ error: Error | null }> {
  const rows = OFFICER_VISIBILITY_ROLES.map((role) => ({
    role_key: role.key,
    hidden_modules: Array.from(new Set(map[role.key] || [])),
    updated_at: new Date().toISOString(),
    updated_by: updatedBy ?? null,
  }));

  try {
    const { error } = await (supabase.from as unknown as (tbl: string) => {
      upsert: (
        values: typeof rows,
        options: { onConflict: string }
      ) => Promise<{ error: { message?: string } | null }>;
    })('role_module_visibility').upsert(rows, { onConflict: 'role_key' });

    if (error) {
      return { error: new Error(error.message || 'Failed to save role module visibility settings.') };
    }

    const normalized: RoleModuleVisibilityMap = {};
    for (const row of rows) {
      normalized[row.role_key] = row.hidden_modules;
    }
    writeCachedMap(normalized);
    return { error: null };
  } catch (err) {
    return { error: err as Error };
  }
}

export function isModuleHiddenForRole(
  hiddenMap: RoleModuleVisibilityMap | null | undefined,
  moduleId: string,
  officerDesignation?: string | null,
  isAdminUser = false,
  isElevatedOfficerUser = false
): boolean {
  if (isAdminUser || isElevatedOfficerUser) return false;
  const roleKey = normalizeOfficerDesignation(officerDesignation);
  if (roleKey === 'UNKNOWN') return false;
  const map = hiddenMap ?? DEFAULT_ROLE_MODULE_VISIBILITY;
  if (Object.prototype.hasOwnProperty.call(map, roleKey)) {
    return (map[roleKey] || []).includes(moduleId);
  }
  return roleKey === 'AEO' && moduleId === 'supervisor-dashboard';
}

export function useRoleModuleVisibility(): RoleModuleVisibilityMap {
  const [map, setMap] = useState<RoleModuleVisibilityMap>(() => readCachedMap());

  useEffect(() => {
    let active = true;
    void fetchRoleModuleVisibility().then((loaded) => {
      if (active) setMap(loaded);
    });

    const handleChange = (event: Event) => {
      const detail = (event as CustomEvent<RoleModuleVisibilityMap>).detail;
      if (detail) setMap(detail);
    };
    window.addEventListener(CHANGE_EVENT, handleChange);
    return () => {
      active = false;
      window.removeEventListener(CHANGE_EVENT, handleChange);
    };
  }, []);

  return map;
}
