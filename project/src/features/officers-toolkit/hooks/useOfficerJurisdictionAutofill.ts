import { useEffect } from 'react';
import { useAuth } from '../../../shared/context/AuthContext';
import {
  getOfficerJurisdictionDefaults,
  type OfficerJurisdictionDefaults,
} from '../services/officerJurisdictionService';

/**
 * Non-destructively merges non-empty officer/jurisdiction defaults into a form
 * state object, preserving any value already entered or loaded from a draft.
 */
export function patchEmptyOfficerFields<T extends Record<string, unknown>>(
  prev: T,
  defaults: OfficerJurisdictionDefaults,
  keyMap: Partial<Record<keyof OfficerJurisdictionDefaults, keyof T>>
): T {
  let changed = false;
  const next = { ...prev };
  for (const [defKey, formKey] of Object.entries(keyMap) as Array<
    [keyof OfficerJurisdictionDefaults, keyof T]
  >) {
    if (!formKey) continue;
    const defaultVal = defaults[defKey];
    if (!defaultVal) continue;
    const currentVal = String(prev[formKey] ?? '').trim();
    if (!currentVal) {
      (next as Record<string, unknown>)[String(formKey)] = defaultVal;
      changed = true;
    }
  }
  return changed ? next : prev;
}

/**
 * Auto-fills officer profile & jurisdiction defaults whenever the signed-in
 * officer profile becomes available or changes.
 */
export function useOfficerJurisdictionAutofill(
  applyDefaults: (defaults: OfficerJurisdictionDefaults) => void
): OfficerJurisdictionDefaults {
  const { officerProfile } = useAuth();
  const defaults = getOfficerJurisdictionDefaults(officerProfile);

  useEffect(() => {
    if (!officerProfile) return;
    applyDefaults(defaults);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    officerProfile?.id,
    officerProfile?.full_name,
    officerProfile?.designation,
    officerProfile?.qualification,
    officerProfile?.hrms_id,
    officerProfile?.district,
    officerProfile?.division,
    officerProfile?.mandal,
    officerProfile?.phone,
  ]);

  return defaults;
}
