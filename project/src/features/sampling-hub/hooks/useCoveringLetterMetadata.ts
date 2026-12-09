import { useState, useEffect, useRef } from 'react';
import { localTodayDate } from '../../../shared/utils/dateUtils';
import { safeStorage } from '../../../shared/lib/safeStorage';
import { supabase } from '../../../shared/lib/supabase';
import { useAuth } from '../../../shared/context/AuthContext';

export interface BaseCoveringLetterMetadata {
  year: string;
  letterNumber: string;
  letterDate: string;
  authorityType: 'DAO' | 'ADA';
  daoMemoNumber: string;
  daoMemoDate: string;
  cdaMemoNumber: string;
  cdaMemoDate: string;
  division: string;
  officePhone: string;
}

export interface InputCoveringLetterDetails {
  financialYear?: string;
  year?: string;
  letterNumber?: string;
  letterDate?: string;
  authorityType?: 'DAO' | 'ADA';
  memoNumber?: string;
  daoMemoNumber?: string;
  memoDate?: string;
  daoMemoDate?: string;
  cdaMemoNumber?: string;
  cdaMemoDate?: string;
  division?: string;
  officerPhone?: string;
  officePhone?: string;
}

// C&DA memo details are managed per covering letter type (fertilizer, pesticide, seed)
// with sensible defaults so they are never blank in the modal or generated PDFs.
export const COVERING_LETTER_CDA_STORAGE_KEY = 'tiryani-covering-letter-cda-details';
export const COVERING_LETTER_CDA_SETTINGS_KEY = 'covering_letter_cda_memo';

type CdaMemoDetails = { cdaMemoNumber: string; cdaMemoDate: string };

const DEFAULT_CDA_BY_SCOPE: Record<'fertilizer' | 'pesticide' | 'seed', CdaMemoDetails> = {
  fertilizer: {
    cdaMemoNumber: 'e-937125, COMAG-FERT/FQC/3/2026-FERT',
    cdaMemoDate: '2026-06-22',
  },
  pesticide: {
    cdaMemoNumber: 'PP/34/2026-27',
    cdaMemoDate: '2026-05-21',
  },
  seed: {
    cdaMemoNumber: 'COMAG-SRC/SAMP/1/2026-SRC',
    cdaMemoDate: '2026-04-22',
  },
};

function getCdaScope(storageKey: string): 'fertilizer' | 'pesticide' | 'seed' {
  if (storageKey.includes('pesticide')) return 'pesticide';
  if (storageKey.includes('seed')) return 'seed';
  return 'fertilizer';
}

function nonEmpty(value?: string | null): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function readSharedCdaDetails(cdaStorageKey: string): { cdaMemoNumber?: string; cdaMemoDate?: string } | null {
  try {
    const saved = safeStorage.getItem(cdaStorageKey);
    return saved ? JSON.parse(saved) : null;
  } catch {
    return null;
  }
}

export const COVERING_LETTER_FINANCIAL_YEARS = [
  '2025-26',
  '2026-27',
  '2027-28',
  '2028-29',
  '2029-30',
  '2030-31',
] as const;

export type CoveringLetterFinancialYear = (typeof COVERING_LETTER_FINANCIAL_YEARS)[number];

export function getDefaultCoveringLetterFinancialYear(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth(); // 0-indexed: 0 = Jan, 3 = Apr
  const startYear = month >= 3 ? year : year - 1;
  const currentFy = `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`;
  if ((COVERING_LETTER_FINANCIAL_YEARS as readonly string[]).includes(currentFy)) {
    return currentFy;
  }
  if (startYear < 2025) {
    return COVERING_LETTER_FINANCIAL_YEARS[0];
  }
  return COVERING_LETTER_FINANCIAL_YEARS[COVERING_LETTER_FINANCIAL_YEARS.length - 1];
}

export const defaultFinancialYears = [...COVERING_LETTER_FINANCIAL_YEARS];

export function useCoveringLetterMetadata<T extends BaseCoveringLetterMetadata = BaseCoveringLetterMetadata>(
  storageKey: string,
  initialPropsDetails?: InputCoveringLetterDetails,
  isOpen: boolean = false,
  onMetadataChange?: (metadata: T) => void
) {
  const { isAdminUser } = useAuth();
  const cdaScope = getCdaScope(storageKey);
  const cdaStorageKey = `${COVERING_LETTER_CDA_STORAGE_KEY}-${cdaScope}`;
  const cdaSettingsKey = `${COVERING_LETTER_CDA_SETTINGS_KEY}_${cdaScope}`;
  const defaultCda = DEFAULT_CDA_BY_SCOPE[cdaScope];

  const [metadata, setMetadata] = useState<T>(() => {
    let storageData: any = null;
    try {
      const saved = safeStorage.getItem(storageKey);
      if (saved) storageData = JSON.parse(saved);
    } catch {}
    const sharedCda = readSharedCdaDetails(cdaStorageKey);

    const resolved: BaseCoveringLetterMetadata = {
      year: initialPropsDetails?.financialYear || initialPropsDetails?.year || storageData?.financialYear || storageData?.year || getDefaultCoveringLetterFinancialYear(),
      letterNumber: initialPropsDetails?.letterNumber ?? storageData?.letterNumber ?? '',
      letterDate: initialPropsDetails?.letterDate || storageData?.letterDate || localTodayDate(),
      authorityType: initialPropsDetails?.authorityType || storageData?.authorityType || 'DAO',
      daoMemoNumber: initialPropsDetails?.memoNumber ?? initialPropsDetails?.daoMemoNumber ?? storageData?.memoNumber ?? storageData?.daoMemoNumber ?? '',
      daoMemoDate: initialPropsDetails?.memoDate ?? initialPropsDetails?.daoMemoDate ?? storageData?.memoDate ?? storageData?.daoMemoDate ?? '',
      cdaMemoNumber: nonEmpty(sharedCda?.cdaMemoNumber) ?? nonEmpty(initialPropsDetails?.cdaMemoNumber) ?? nonEmpty(storageData?.cdaMemoNumber) ?? defaultCda.cdaMemoNumber,
      cdaMemoDate: nonEmpty(sharedCda?.cdaMemoDate) ?? nonEmpty(initialPropsDetails?.cdaMemoDate) ?? nonEmpty(storageData?.cdaMemoDate) ?? defaultCda.cdaMemoDate,
      division: initialPropsDetails?.division ?? storageData?.division ?? '',
      officePhone: initialPropsDetails?.officerPhone ?? initialPropsDetails?.officePhone ?? storageData?.officerPhone ?? storageData?.officePhone ?? '',
    };
    return resolved as T;
  });

  const lastPropagatedMetadata = useRef<T | null>(null);
  const prevIsOpenRef = useRef(isOpen);
  const lastCdaSyncRef = useRef<{ n: string; d: string } | null>(null);
  const remoteCdaLoadedRef = useRef(false);

  // Auto-save to localStorage only when modal is open
  useEffect(() => {
    if (isOpen) {
      safeStorage.setItem(storageKey, JSON.stringify(metadata));
      safeStorage.setItem(
        cdaStorageKey,
        JSON.stringify({
          cdaMemoNumber: (metadata as BaseCoveringLetterMetadata).cdaMemoNumber ?? '',
          cdaMemoDate: (metadata as BaseCoveringLetterMetadata).cdaMemoDate ?? '',
        })
      );
    }
  }, [metadata, isOpen, storageKey, cdaStorageKey]);

  // Load admin-managed C&DA memo details from Supabase when the modal opens.
  // Remote values win over localStorage so officers on any device see the
  // latest admin entries; localStorage and per-letter defaults remain fallbacks.
  useEffect(() => {
    if (!isOpen) {
      remoteCdaLoadedRef.current = false;
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await supabase
          .from('settings')
          .select('setting_value')
          .eq('setting_key', cdaSettingsKey)
          .maybeSingle();
        if (cancelled) return;
        if (error || !data?.setting_value) {
          remoteCdaLoadedRef.current = true;
          return;
        }
        const remote = JSON.parse(data.setting_value) as { cdaMemoNumber?: string; cdaMemoDate?: string };
        const n = nonEmpty(remote?.cdaMemoNumber) ?? defaultCda.cdaMemoNumber;
        const d = nonEmpty(remote?.cdaMemoDate) ?? defaultCda.cdaMemoDate;
        lastCdaSyncRef.current = { n, d };
        remoteCdaLoadedRef.current = true;
        safeStorage.setItem(
          cdaStorageKey,
          JSON.stringify({ cdaMemoNumber: n, cdaMemoDate: d })
        );
        setMetadata(prev => {
          const p = prev as BaseCoveringLetterMetadata;
          if (p.cdaMemoNumber === n && p.cdaMemoDate === d) return prev;
          return { ...prev, cdaMemoNumber: n, cdaMemoDate: d } as T;
        });
      } catch {
        if (!cancelled) remoteCdaLoadedRef.current = true;
      }
    })();
    return () => { cancelled = true; };
  }, [isOpen, cdaSettingsKey, cdaStorageKey, defaultCda.cdaMemoNumber, defaultCda.cdaMemoDate]);

  // Explicit admin-only save/delete actions for C&DA memo details (called after
  // user confirmation so existing values are never overwritten accidentally).
  const saveCdaMemo = async (nextNumber: string, nextDate: string) => {
    if (!isAdminUser) return;
    const n = nextNumber.trim();
    const d = nextDate.trim();
    const { error } = await supabase
      .from('settings')
      .upsert(
        {
          setting_key: cdaSettingsKey,
          setting_value: JSON.stringify({ cdaMemoNumber: n, cdaMemoDate: d }),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'setting_key' }
      );
    if (error) {
      console.error('Failed to save C&DA memo details:', error);
      throw error;
    }
    lastCdaSyncRef.current = { n, d };
    safeStorage.setItem(cdaStorageKey, JSON.stringify({ cdaMemoNumber: n, cdaMemoDate: d }));
    setMetadata(prev => ({ ...prev, cdaMemoNumber: n, cdaMemoDate: d } as T));
  };

  const deleteCdaMemo = async () => {
    if (!isAdminUser) return;
    const { error } = await supabase
      .from('settings')
      .delete()
      .eq('setting_key', cdaSettingsKey);
    if (error) {
      console.error('Failed to delete C&DA memo details:', error);
      throw error;
    }
    lastCdaSyncRef.current = { n: '', d: '' };
    safeStorage.removeItem(cdaStorageKey);
    setMetadata(prev => ({ ...prev, cdaMemoNumber: '', cdaMemoDate: '' } as T));
  };

  // Propagate to parent when modal is open and values changed
  useEffect(() => {
    if (onMetadataChange && isOpen) {
      const last = lastPropagatedMetadata.current;
      const hasChanged = !last ||
        last.year !== metadata.year ||
        last.letterNumber !== metadata.letterNumber ||
        last.letterDate !== metadata.letterDate ||
        last.authorityType !== metadata.authorityType ||
        last.daoMemoNumber !== metadata.daoMemoNumber ||
        last.daoMemoDate !== metadata.daoMemoDate ||
        (last as BaseCoveringLetterMetadata).cdaMemoNumber !== (metadata as BaseCoveringLetterMetadata).cdaMemoNumber ||
        (last as BaseCoveringLetterMetadata).cdaMemoDate !== (metadata as BaseCoveringLetterMetadata).cdaMemoDate ||
        last.division !== metadata.division ||
        last.officePhone !== metadata.officePhone;

      if (hasChanged) {
        lastPropagatedMetadata.current = metadata;
        onMetadataChange(metadata);
      }
    }
  }, [metadata, onMetadataChange, isOpen]);

  // Sync on transition to open
  useEffect(() => {
    if (isOpen) {
      if (!prevIsOpenRef.current) {
        let storageData: any = null;
        try {
          const saved = safeStorage.getItem(storageKey);
          if (saved) storageData = JSON.parse(saved);
        } catch {}
        const sharedCda = readSharedCdaDetails(cdaStorageKey);

        setMetadata(prev => {
          const resolved: BaseCoveringLetterMetadata = {
            year: initialPropsDetails?.financialYear || initialPropsDetails?.year || storageData?.financialYear || storageData?.year || prev.year || getDefaultCoveringLetterFinancialYear(),
            letterNumber: initialPropsDetails?.letterNumber ?? storageData?.letterNumber ?? prev.letterNumber ?? '',
            letterDate: initialPropsDetails?.letterDate || storageData?.letterDate || prev.letterDate || localTodayDate(),
            authorityType: initialPropsDetails?.authorityType || storageData?.authorityType || prev.authorityType || 'DAO',
            daoMemoNumber: initialPropsDetails?.memoNumber ?? initialPropsDetails?.daoMemoNumber ?? storageData?.memoNumber ?? storageData?.daoMemoNumber ?? prev.daoMemoNumber ?? '',
            daoMemoDate: initialPropsDetails?.memoDate ?? initialPropsDetails?.daoMemoDate ?? storageData?.memoDate ?? storageData?.daoMemoDate ?? prev.daoMemoDate ?? '',
            cdaMemoNumber: nonEmpty(sharedCda?.cdaMemoNumber) ?? nonEmpty(initialPropsDetails?.cdaMemoNumber) ?? nonEmpty(storageData?.cdaMemoNumber) ?? nonEmpty((prev as BaseCoveringLetterMetadata).cdaMemoNumber) ?? defaultCda.cdaMemoNumber,
            cdaMemoDate: nonEmpty(sharedCda?.cdaMemoDate) ?? nonEmpty(initialPropsDetails?.cdaMemoDate) ?? nonEmpty(storageData?.cdaMemoDate) ?? nonEmpty((prev as BaseCoveringLetterMetadata).cdaMemoDate) ?? defaultCda.cdaMemoDate,
            division: initialPropsDetails?.division ?? storageData?.division ?? prev.division ?? '',
            officePhone: initialPropsDetails?.officerPhone ?? initialPropsDetails?.officePhone ?? storageData?.officerPhone ?? storageData?.officePhone ?? prev.officePhone ?? '',
          };
          return resolved as T;
        });
      }
    }
    prevIsOpenRef.current = isOpen;
  }, [isOpen, storageKey, initialPropsDetails, cdaStorageKey, defaultCda.cdaMemoNumber, defaultCda.cdaMemoDate]);

  return [metadata, setMetadata, { saveCdaMemo, deleteCdaMemo }] as const;
}
