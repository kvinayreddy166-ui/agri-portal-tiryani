import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { localTodayDate } from '../../../shared/utils/dateUtils';
import { SearchClearButton } from '../../../shared/components/ui/SearchClearButton';
import {
  AlertTriangle,
  Ban,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FlaskConical,
  Gavel,
  Loader2,
  PackageX,
  RefreshCw,
  Scale,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { ModulePageHeader } from '../../../shared/components/ui/ModulePageHeader';
import { useLanguage } from '../../../shared/context/LanguageContext';
import { useAuth } from '../../../shared/context/AuthContext';
import { ConfirmDialog } from '../../../shared/components/ui/ConfirmDialog';
import { PaginationBar } from '../components/PaginationBar';
import {
  EnforcementTrackerService,
  type EnforcementData,
  type DealerScorecard,
  type SamplePipelineItem,
  type ReplyStatus,
  type OrderRow,
  type SampleRow,
  type InspectionRow,
  getStatutoryNonComplianceInfo,
} from '../services/enforcementTrackerService';
import type { StatutoryCommodity, StatutoryOrderType } from '../../auth/types/officerAuth';
import {
  getMandalsForDivision,
  normalizeDistrictName,
  normalizeMandalName,
  resolveDistrictForMandal,
} from '../../../shared/data/telanganaDistrictMandalData';
import { getOfficerAccessPolicy, resolveDivisionForMandal } from '../services/officerJurisdictionService';
import { DealerProfileDrawer } from '../components/DealerProfileDrawer';

type TrackerTab = 'inspections' | 'scorecards' | 'samples' | 'stop_sale' | 'seizure' | 'scn';

const ORDER_TAB_TYPES: Record<'stop_sale' | 'seizure' | 'scn', StatutoryOrderType[]> = {
  stop_sale: ['stop_sale', 'revocation'],
  seizure: ['seizure'],
  scn: ['show_cause'],
};

const RISK_META: Record<DealerScorecard['riskLevel'], { bar: string; avatar: string; pill: string; dot: string }> = {
  LOW: {
    bar: 'bg-emerald-500',
    avatar: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/60',
    pill: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/60',
    dot: 'bg-emerald-500',
  },
  MEDIUM: {
    bar: 'bg-amber-500',
    avatar: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800/60',
    pill: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800/60',
    dot: 'bg-amber-500',
  },
  HIGH: {
    bar: 'bg-orange-500',
    avatar: 'bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:ring-orange-800/60',
    pill: 'bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:ring-orange-800/60',
    dot: 'bg-orange-500',
  },
  CRITICAL: {
    bar: 'bg-red-500',
    avatar: 'bg-red-50 text-red-700 ring-red-200 dark:bg-red-950/60 dark:text-red-300 dark:ring-red-800/60',
    pill: 'bg-red-50 text-red-700 ring-red-200 dark:bg-red-950/60 dark:text-red-300 dark:ring-red-800/60',
    dot: 'bg-red-500',
  },
};

/** Indian financial year label (April–March) for an ISO date, e.g. "2025-26". */
function financialYearLabel(dateStr?: string | null): string | null {
  if (!dateStr || dateStr.length < 7) return null;
  const y = Number(dateStr.slice(0, 4));
  const m = Number(dateStr.slice(5, 7));
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) return null;
  return m >= 4
    ? `${y}-${String((y + 1) % 100).padStart(2, '0')}`
    : `${y - 1}-${String(y % 100).padStart(2, '0')}`;
}

/** Matches a date against a year filter — "2025" (calendar) or "2025-26" (FY). */
function yearFilterMatches(dateStr: string | null | undefined, filter: string): boolean {
  if (!dateStr) return false;
  if (filter.includes('-')) return financialYearLabel(dateStr) === filter;
  return dateStr.slice(0, 4) === filter;
}

function yearOptionSort(a: string, b: string): number {
  const diff = Number(b.slice(0, 4)) - Number(a.slice(0, 4));
  return diff !== 0 ? diff : b.localeCompare(a);
}

const LAB_STATUS_ORDER = ['DRAFT', 'DISPATCHED', 'RECEIVED_LAB', 'TEST_PASSED', 'TEST_FAILED'] as const;
const LAB_STATUS_LABELS: Record<string, { en: string; te: string }> = {
  DRAFT: { en: 'Draft', te: 'డ్రాఫ్ట్' },
  DISPATCHED: { en: 'Dispatched', te: 'పంపబడింది' },
  RECEIVED_LAB: { en: 'At Lab', te: 'ల్యాబ్‌లో' },
  TEST_PASSED: { en: 'Passed', te: 'పాస్' },
  TEST_FAILED: { en: 'Failed', te: 'ఫెయిల్' },
};

const LAB_STATUS_STYLES: Record<string, { icon: string; text: string; count: string; accent: string }> = {
  DRAFT: {
    icon: 'text-slate-400 dark:text-slate-500',
    text: 'text-slate-600 dark:text-slate-300',
    count: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    accent: 'border-l-slate-300 dark:border-l-slate-600',
  },
  DISPATCHED: {
    icon: 'text-sky-500 dark:text-sky-400',
    text: 'text-sky-700 dark:text-sky-300',
    count: 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300',
    accent: 'border-l-sky-400 dark:border-l-sky-500',
  },
  RECEIVED_LAB: {
    icon: 'text-amber-500 dark:text-amber-400',
    text: 'text-amber-700 dark:text-amber-300',
    count: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
    accent: 'border-l-amber-400 dark:border-l-amber-500',
  },
  TEST_PASSED: {
    icon: 'text-emerald-500 dark:text-emerald-400',
    text: 'text-emerald-700 dark:text-emerald-300',
    count: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
    accent: 'border-l-emerald-400 dark:border-l-emerald-500',
  },
  TEST_FAILED: {
    icon: 'text-red-500 dark:text-red-400',
    text: 'text-red-700 dark:text-red-300',
    count: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
    accent: 'border-l-red-400 dark:border-l-red-500',
  },
};

const COMMODITY_LABELS: Record<StatutoryCommodity | 'mixed', { en: string; te: string }> = {
  fertilizer: { en: 'Fertilizer', te: 'ఎరువు' },
  pesticide: { en: 'Pesticide', te: 'పురుగుమందు' },
  seed: { en: 'Seed', te: 'విత్తనం' },
  mixed: { en: 'Mixed', te: 'మిశ్రమం' },
};

export interface EnforcementExternalFilters {
  district: string;
  division: string;
  mandal: string;
  commodity: 'all' | StatutoryCommodity;
  fy: string;
}

export function EnforcementTracker({
  embedded = false,
  externalFilters,
}: {
  embedded?: boolean;
  externalFilters?: EnforcementExternalFilters;
}) {
  const { t } = useLanguage();
  const { isAdminUser, isElevatedOfficerUser, isOfficerUser, officerProfile } = useAuth();
  const accessPolicy = useMemo(
    () =>
      getOfficerAccessPolicy({
        isAdminUser,
        isElevatedOfficerUser,
        isOfficerUser,
        officerProfile,
      }),
    [isAdminUser, isElevatedOfficerUser, isOfficerUser, officerProfile]
  );
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<TrackerTab>(() => {
    const tabParam = searchParams.get('tab') as TrackerTab | null;
    if (tabParam && ['inspections', 'scorecards', 'samples', 'stop_sale', 'seizure', 'scn'].includes(tabParam)) {
      return tabParam;
    }
    return 'scorecards';
  });

  useEffect(() => {
    const tabParam = searchParams.get('tab') as TrackerTab | null;
    if (tabParam && ['inspections', 'scorecards', 'samples', 'stop_sale', 'seizure', 'scn'].includes(tabParam)) {
      setActiveTab(tabParam);
    }
  }, [searchParams]);
  const [data, setData] = useState<EnforcementData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'order'; order: OrderRow }
    | { kind: 'inspection'; insp: { id: string; dealerName: string; commodity: StatutoryCommodity; licenseNumber?: string; date: string; local: boolean; officerId?: string | null; rawId?: string } }
    | { kind: 'sample'; sample: SamplePipelineItem }
    | null
  >(null);
  const [markingSample, setMarkingSample] = useState<{
    sample: SamplePipelineItem;
    finding: ReturnType<typeof getStatutoryNonComplianceInfo>;
  } | null>(null);
  const [reportRefInput, setReportRefInput] = useState('');
  const [reportDateInput, setReportDateInput] = useState(localTodayDate());
  const [reportRemarksInput, setReportRemarksInput] = useState('');
  const [submittingLabReport, setSubmittingLabReport] = useState(false);
  const [dealer360Name, setDealer360Name] = useState<string | null>(null);
  const [inspectionCommodityFilter, setInspectionCommodityFilter] = useState<'all' | StatutoryCommodity>('all');
  const [inspectionYearFilter, setInspectionYearFilter] = useState<string>('all');
  const [sampleCommodityFilter, setSampleCommodityFilter] = useState<'all' | StatutoryCommodity>('all');
  const [sampleYearFilter, setSampleYearFilter] = useState<string>('all');
  const [sampleStatusFilter, setSampleStatusFilter] = useState<'all' | SamplePipelineItem['labStatus']>('all');
  const [sampleOverdueFilter, setSampleOverdueFilter] = useState(false);
  const [scoreRiskFilter, setScoreRiskFilter] = useState<'all' | DealerScorecard['riskLevel']>('all');
  const [scoreCommodityFilter, setScoreCommodityFilter] = useState<'all' | StatutoryCommodity | 'mixed'>('all');
  const [orderCommodityFilter, setOrderCommodityFilter] = useState<'all' | StatutoryCommodity>('all');
  const [orderTypeFilter, setOrderTypeFilter] = useState<string>('all');
  const [orderReplyFilter, setOrderReplyFilter] = useState<'all' | ReplyStatus>('all');
  const [orderYearFilter, setOrderYearFilter] = useState<string>('all');
  const [locationDistrict, setLocationDistrict] = useState<string>('all');
  const [locationDivision, setLocationDivision] = useState<string>('all');
  const [locationMandal, setLocationMandal] = useState<string>('all');
  const [trackerPage, setTrackerPage] = useState(1);
  const [trackerPageSize, setTrackerPageSize] = useState(25);

  useEffect(() => {
    if (!externalFilters) return;
    setLocationDistrict(externalFilters.district);
    setLocationDivision(externalFilters.division);
    setLocationMandal(externalFilters.mandal);
    setOrderCommodityFilter(externalFilters.commodity);
    setInspectionCommodityFilter(externalFilters.commodity);
    setSampleCommodityFilter(externalFilters.commodity);
    setScoreCommodityFilter(externalFilters.commodity);
    setOrderYearFilter(externalFilters.fy);
    setInspectionYearFilter(externalFilters.fy);
    setSampleYearFilter(externalFilters.fy);
  }, [externalFilters]);

  const effectiveDistrict = externalFilters
    ? externalFilters.district
    : accessPolicy.isStatewide
      ? locationDistrict
      : accessPolicy.assignedDistrict;
  const effectiveDivision = externalFilters
    ? externalFilters.division
    : accessPolicy.isStatewide
      ? locationDivision
      : 'all';
  const effectiveMandal = externalFilters
    ? externalFilters.mandal
    : accessPolicy.isMandalScoped
      ? accessPolicy.assignedMandal
      : locationMandal;

  useEffect(() => {
    setTrackerPage(1);
  }, [
    activeTab,
    searchQuery,
    effectiveDistrict,
    effectiveDivision,
    effectiveMandal,
    inspectionCommodityFilter,
    inspectionYearFilter,
    sampleCommodityFilter,
    sampleYearFilter,
    sampleStatusFilter,
    sampleOverdueFilter,
    scoreRiskFilter,
    scoreCommodityFilter,
    orderCommodityFilter,
    orderTypeFilter,
    orderReplyFilter,
    orderYearFilter,
  ]);

  // Deep-link support: ?dealer=<name> lands on Scorecards filtered to that
  // dealer (used by the Dealer 360° drawer's "Open in Enforcement Tracker").
  useEffect(() => {
    const dealerParam = searchParams.get('dealer');
    if (!dealerParam) return;
    setActiveTab('scorecards');
    setSearchQuery(dealerParam);
  }, [searchParams]);

  const handleConfirmNonCompliance = async () => {
    if (!markingSample) return;
    setSubmittingLabReport(true);
    try {
      const { sample, finding } = markingSample;
      const fullRef = reportRefInput.trim()
        ? `${finding.label}: ${reportRefInput.trim()}`
        : finding.label;
      await EnforcementTrackerService.updateSampleLab(sample.id, {
        labStatus: 'TEST_FAILED',
        reportReceivedAt: reportDateInput || new Date().toISOString(),
        labReportRef: fullRef,
        failureFinding: finding.label,
      });
      setMarkingSample(null);
      setReportRefInput('');
      setReportRemarksInput('');
      void load(true);
    } catch (err) {
      console.error('Failed to mark sample non-compliance:', err);
    } finally {
      setSubmittingLabReport(false);
    }
  };

  const load = useCallback(async (isRefresh = false) => {
    if (!accessPolicy.canViewOfficerData) {
      setData({ cases: [], orders: [], inspections: [], samples: [] });
      setLoading(false);
      setRefreshing(false);
      return;
    }
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const result = await EnforcementTrackerService.fetchAll();
      setData(result);
    } catch (err) {
      console.error('Failed to load enforcement data:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [accessPolicy.canViewOfficerData]);

  useEffect(() => {
    void load();
  }, [load]);

  const normLoc = (v?: string | null) =>
    normalizeMandalName(v).toLowerCase();
  const normKey = (v?: string | null) =>
    normalizeMandalName(v).toLowerCase().replace(/[^a-z0-9]/g, '');
  const normDistrict = (v?: string | null) => normalizeDistrictName(v).toLowerCase();
  const resolveTrackerDistrict = useCallback(
    (storedDistrict: string, mandal: string, ...hints: unknown[]) => {
      const byMandal = resolveDistrictForMandal(mandal);
      if (byMandal) return byMandal;
      const hintText = hints.filter((h) => typeof h === 'string').join(' ').toLowerCase();
      if (/\b(madikonda|hanumakonda|hanamkonda|kazipet|khazipet)\b/.test(hintText)) {
        return 'Hanamkonda';
      }
      return normalizeDistrictName(storedDistrict);
    },
    []
  );

  // Orders store district/mandal both as columns and inside payload_json; the
  // 'Others' sentinel means the real value sits in manualDistrict/manualMandal.
  const orderLocation = useCallback((o: OrderRow) => {
    const payload = (o.payload_json ?? {}) as Record<string, unknown>;
    const nested = (payload.form && typeof payload.form === 'object' ? payload.form : {}) as Record<string, unknown>;
    const locVal = (...vals: unknown[]) => {
      for (const v of vals) {
        const s = typeof v === 'string' ? v.trim() : '';
        if (s && s.toLowerCase() !== 'others' && !/^district\s*hq$/i.test(s)) return s;
      }
      return '';
    };
    const mandal = normalizeMandalName(locVal(o.mandal, payload.mandal, payload.manualMandal, nested.mandal, nested.manualMandal));
    const storedDistrict = locVal(o.district, payload.district, payload.manualDistrict, nested.district, nested.manualDistrict);
    const division = locVal(payload.division, payload.manualDivision, nested.division);
    return {
      district: resolveTrackerDistrict(storedDistrict, mandal, o.firm_name, payload.dealerAddress, nested.dealerAddress),
      division,
      mandal,
    };
  }, [resolveTrackerDistrict]);

  // Inspections keep their form payload inside findings_json (optionally nested
  // under `form` for local drafts). Location keys vary by form, so resolve
  // defensively and skip the 'Others' sentinel like orders do.
  const inspectionLocation = useCallback((i: InspectionRow) => {
    const fj = (i.findings_json ?? {}) as Record<string, unknown>;
    const form = (fj.form && typeof fj.form === 'object' ? fj.form : {}) as Record<string, unknown>;
    const src = { ...fj, ...form };
    const locVal = (...vals: unknown[]) => {
      for (const v of vals) {
        const s = typeof v === 'string' ? v.trim() : '';
        if (s && s.toLowerCase() !== 'others' && !/^district\s*hq$/i.test(s)) return s;
      }
      return '';
    };
    const mandal = normalizeMandalName(locVal(
      src.mandal, src.manualMandal,
      src.placeOfCollectionMandal, src.manualPlaceOfCollection,
      src.placeOfCollection, src.collectionPlace
    ));
    const storedDistrict = locVal(src.district, src.manualDistrict);
    const division = locVal(src.division, src.manualDivision);
    return {
      district: resolveTrackerDistrict(storedDistrict, mandal, i.firm_name, src.dealerName, src.dealerAddress, src.address),
      division,
      mandal,
    };
  }, [resolveTrackerDistrict]);

  const sampleLocationDistrict = useCallback(
    (s: SamplePipelineItem) => resolveTrackerDistrict(s.district ?? '', s.mandal ?? '', s.dealerName),
    [resolveTrackerDistrict]
  );

  const sampleRawLocation = useCallback((s: SampleRow) => {
    const cj = (s.covering_letter_json ?? {}) as Record<string, unknown>;
    const payload = (cj.payload && typeof cj.payload === 'object' ? cj.payload : {}) as Record<string, unknown>;
    const pickStr = (...vals: unknown[]) => {
      for (const v of vals) {
        const str = typeof v === 'string' ? v.trim() : '';
        if (str && str.toLowerCase() !== 'others' && !/^district\s*hq$/i.test(str)) return str;
      }
      return '';
    };
    const mandal = normalizeMandalName(pickStr(
      cj.mandal, cj.manualMandal, cj.placeOfCollectionMandal, cj.manualPlaceOfCollection,
      payload.mandal, payload.manualMandal, payload.placeOfCollectionMandal
    ));
    const storedDistrict = pickStr(cj.district, cj.manualDistrict, payload.district, payload.manualDistrict);
    const division = pickStr(cj.division, cj.manualDivision, payload.division);
    return {
      district: resolveTrackerDistrict(storedDistrict, mandal, s.firm_name),
      division,
      mandal,
    };
  }, [resolveTrackerDistrict]);

  // Only offer districts, divisions, and mandals that actually have data
  const observedLocations = useMemo(() => {
    const districts = new Map<string, string>();
    const allDivisions = new Map<string, string>();
    const allMandals = new Map<string, string>();
    const divisionsByDistrict = new Map<string, Map<string, string>>();
    const mandalsByDistrict = new Map<string, Map<string, string>>();
    const mandalsByDivision = new Map<string, Map<string, string>>();
    const mandalsByDistrictDivision = new Map<string, Map<string, string>>();

    const addNested = (outer: Map<string, Map<string, string>>, outerKey: string, key: string, label: string) => {
      if (!outerKey || !key || !label) return;
      if (!outer.has(outerKey)) outer.set(outerKey, new Map());
      outer.get(outerKey)!.set(key, label);
    };

    const ingest = (rawDistrict: string, rawDivision: string, rawMandal: string) => {
      const m = rawMandal.trim();
      const d = rawDistrict ? normalizeDistrictName(rawDistrict) : (m ? resolveDistrictForMandal(m) : '');
      const div = rawDivision.trim() || (m && d ? resolveDivisionForMandal(d, m) : '');
      const dKey = d && d !== 'Unspecified' ? normKey(d) : '';
      const divKey = div && div !== 'Unspecified' ? normKey(div) : '';
      const mKey = m && m !== 'Unspecified' ? normKey(m) : '';

      if (dKey) districts.set(dKey, d);
      if (divKey) {
        allDivisions.set(divKey, div);
        if (dKey) addNested(divisionsByDistrict, dKey, divKey, div);
      }
      if (mKey) {
        allMandals.set(mKey, m);
        if (dKey) addNested(mandalsByDistrict, dKey, mKey, m);
        if (divKey) {
          addNested(mandalsByDivision, divKey, mKey, m);
          if (dKey) addNested(mandalsByDistrictDivision, `${dKey}::${divKey}`, mKey, m);
        }
      }
    };

    if (data) {
      data.orders.forEach((o) => {
        const loc = orderLocation(o);
        ingest(loc.district, loc.division, loc.mandal);
      });
      data.inspections.forEach((i) => {
        const loc = inspectionLocation(i);
        ingest(loc.district, loc.division, loc.mandal);
      });
      data.samples.forEach((s) => {
        const loc = sampleRawLocation(s);
        ingest(loc.district, loc.division, loc.mandal);
      });
    }

    return {
      districts,
      allDivisions,
      allMandals,
      divisionsByDistrict,
      mandalsByDistrict,
      mandalsByDivision,
      mandalsByDistrictDivision,
    };
  }, [data, orderLocation, inspectionLocation, sampleRawLocation]);

  const sortedOptionValues = (m?: Map<string, string>) =>
    m ? Array.from(m.values()).sort((a, b) => a.localeCompare(b)) : [];

  const locationDistricts = useMemo(() => {
    if (accessPolicy.districtDisabled) {
      return accessPolicy.assignedDistrict ? [accessPolicy.assignedDistrict] : [];
    }
    return sortedOptionValues(observedLocations.districts);
  }, [accessPolicy.districtDisabled, accessPolicy.assignedDistrict, observedLocations.districts]);

  const locationDivisions = useMemo(() => {
    if (accessPolicy.divisionDisabled) {
      return accessPolicy.assignedDivision ? [accessPolicy.assignedDivision] : [];
    }
    if (effectiveDistrict && effectiveDistrict !== 'all') {
      return sortedOptionValues(observedLocations.divisionsByDistrict.get(normKey(effectiveDistrict)));
    }
    return sortedOptionValues(observedLocations.allDivisions);
  }, [
    accessPolicy.divisionDisabled,
    accessPolicy.assignedDivision,
    effectiveDistrict,
    observedLocations.allDivisions,
    observedLocations.divisionsByDistrict,
  ]);

  const locationMandals = useMemo(() => {
    if (accessPolicy.mandalDisabled) {
      return accessPolicy.assignedMandal ? [accessPolicy.assignedMandal] : [];
    }
    if (effectiveDivision && effectiveDivision !== 'all') {
      const divKey = normKey(effectiveDivision);
      const scoped =
        effectiveDistrict && effectiveDistrict !== 'all'
          ? observedLocations.mandalsByDistrictDivision.get(`${normKey(effectiveDistrict)}::${divKey}`)
          : observedLocations.mandalsByDivision.get(divKey);
      return sortedOptionValues(scoped);
    }
    if (effectiveDistrict && effectiveDistrict !== 'all') {
      return sortedOptionValues(observedLocations.mandalsByDistrict.get(normKey(effectiveDistrict)));
    }
    return sortedOptionValues(observedLocations.allMandals);
  }, [
    accessPolicy.mandalDisabled,
    accessPolicy.assignedMandal,
    effectiveDistrict,
    effectiveDivision,
    observedLocations.allMandals,
    observedLocations.mandalsByDistrict,
    observedLocations.mandalsByDivision,
    observedLocations.mandalsByDistrictDivision,
  ]);

  const divisionMandalSet = useMemo(() => {
    if (!effectiveDivision || effectiveDivision === 'all') return null;
    return new Set(getMandalsForDivision(effectiveDivision).map(normLoc));
  }, [effectiveDivision]);

  const matchesLocation = useCallback((district?: string | null, mandal?: string | null, division?: string | null) => {
    if (effectiveDistrict && effectiveDistrict !== 'all' && normDistrict(district) !== normDistrict(effectiveDistrict)) {
      return false;
    }
    if (effectiveDivision && effectiveDivision !== 'all') {
      const explicitDiv = (division ?? '').trim();
      if (explicitDiv && explicitDiv.toLowerCase() !== 'others') {
        if (normKey(explicitDiv) !== normKey(effectiveDivision)) return false;
      } else if (mandal && mandal.trim()) {
        const resolvedDiv = resolveDivisionForMandal(district, mandal);
        if (resolvedDiv && normKey(resolvedDiv) === normKey(effectiveDivision)) {
          // matched resolved division
        } else if (!divisionMandalSet?.has(normLoc(mandal))) {
          return false;
        }
      } else {
        return false;
      }
    }
    if (effectiveMandal && effectiveMandal !== 'all' && normLoc(mandal) !== normLoc(effectiveMandal)) {
      return false;
    }
    return true;
  }, [effectiveDistrict, effectiveDivision, effectiveMandal, divisionMandalSet]);

  const activeFyFilter = externalFilters?.fy ?? (
    activeTab === 'inspections'
      ? inspectionYearFilter
      : activeTab === 'samples'
        ? sampleYearFilter
        : activeTab === 'stop_sale' || activeTab === 'seizure' || activeTab === 'scn'
          ? orderYearFilter
          : 'all'
  );
  const activeCommodityFilter = externalFilters?.commodity ?? (
    activeTab === 'inspections'
      ? inspectionCommodityFilter
      : activeTab === 'samples'
        ? sampleCommodityFilter
        : activeTab === 'scorecards'
          ? scoreCommodityFilter
          : orderCommodityFilter
  );

  // Location + FY + commodity scoped dataset so Data Cards & Scorecards always match active filters
  const scopedData = useMemo<EnforcementData | null>(() => {
    if (!data) return null;
    const hasLocFilter = Boolean(
      (effectiveDistrict && effectiveDistrict !== 'all') ||
      (effectiveDivision && effectiveDivision !== 'all') ||
      (effectiveMandal && effectiveMandal !== 'all')
    );

    const orders = data.orders.filter((o) => {
      if (hasLocFilter) {
        const loc = orderLocation(o);
        if (!matchesLocation(loc.district, loc.mandal, loc.division)) return false;
      }
      if (activeFyFilter !== 'all' && !yearFilterMatches(o.order_date, activeFyFilter)) return false;
      if (activeCommodityFilter !== 'all' && activeCommodityFilter !== 'mixed' && o.commodity !== activeCommodityFilter) {
        return false;
      }
      return true;
    });

    const inspections = data.inspections.filter((i) => {
      if (hasLocFilter) {
        const loc = inspectionLocation(i);
        if (!matchesLocation(loc.district, loc.mandal, loc.division)) return false;
      }
      if (activeFyFilter !== 'all' && !yearFilterMatches(i.inspection_date, activeFyFilter)) return false;
      if (activeCommodityFilter !== 'all' && activeCommodityFilter !== 'mixed' && i.inspection_type !== activeCommodityFilter) {
        return false;
      }
      return true;
    });

    const samples = data.samples.filter((s) => {
      if (hasLocFilter) {
        const loc = sampleRawLocation(s);
        if (!matchesLocation(loc.district, loc.mandal, loc.division)) return false;
      }
      if (activeFyFilter !== 'all') {
        const matchesAnyDate = [s.date_of_sampling, s.dispatched_at, s.report_received_at].some((d) =>
          yearFilterMatches(d, activeFyFilter)
        );
        if (!matchesAnyDate) return false;
      }
      if (activeCommodityFilter !== 'all' && activeCommodityFilter !== 'mixed' && s.commodity !== activeCommodityFilter) {
        return false;
      }
      return true;
    });

    return {
      cases: data.cases,
      orders,
      inspections,
      samples,
    };
  }, [
    data,
    effectiveDistrict,
    effectiveDivision,
    effectiveMandal,
    activeFyFilter,
    activeCommodityFilter,
    orderLocation,
    inspectionLocation,
    sampleRawLocation,
    matchesLocation,
  ]);

  const deadlineItems = useMemo(() => (scopedData ? EnforcementTrackerService.buildDeadlineItems(scopedData.orders) : []), [scopedData]);
  const scorecards = useMemo(() => (scopedData ? EnforcementTrackerService.buildDealerScorecards(scopedData) : []), [scopedData]);
  const samplePipeline = useMemo(() => (data ? EnforcementTrackerService.buildSamplePipeline(data.samples) : []), [data]);
  const scopedSamplePipeline = useMemo(() => (scopedData ? EnforcementTrackerService.buildSamplePipeline(scopedData.samples) : []), [scopedData]);

  const sampleDivisionMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of data?.samples ?? []) {
      map.set(s.id, sampleRawLocation(s).division);
    }
    return map;
  }, [data, sampleRawLocation]);

  const inspectionItems = useMemo(() => (data?.inspections ?? []).map((i) => {
    const fj = (i.findings_json ?? {}) as Record<string, unknown>;
    const form = (fj.form && typeof fj.form === 'object' ? fj.form : {}) as Record<string, unknown>;
    const src = { ...fj, ...form };
    const loc = inspectionLocation(i);
    const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : '');
    return {
      id: i.id,
      dealerName: i.firm_name,
      commodity: i.inspection_type,
      licenseNumber: i.license_number,
      date: i.inspection_date,
      local: i.id.startsWith('local-'),
      officerId: i.officer_id ?? null,
      rawId: typeof fj.id === 'string' ? fj.id : undefined,
      district: loc.district,
      division: loc.division,
      mandal: loc.mandal,
      inspectorName: str(src.inspectorName),
      address: str(src.salePointAddress) || str(src.dealerAddress) || str(src.premisesLocation),
    };
  }), [data, inspectionLocation]);

  const filteredScorecards = useMemo(() => {
    let list = scorecards;
    if (scoreRiskFilter !== 'all') list = list.filter((s) => s.riskLevel === scoreRiskFilter);
    if (scoreCommodityFilter !== 'all') list = list.filter((s) => s.commodity === scoreCommodityFilter);
    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase();
    return list.filter((s) => s.dealerName.toLowerCase().includes(q));
  }, [scorecards, searchQuery, scoreRiskFilter, scoreCommodityFilter]);

  const sampleYears = useMemo(() => {
    const years = new Set<string>();
    for (const s of samplePipeline) {
      for (const d of [s.sampledDate, s.dispatchedAt, s.reportReceivedAt]) {
        const fy = financialYearLabel(d);
        if (fy) years.add(fy);
      }
    }
    return Array.from(years).sort(yearOptionSort);
  }, [samplePipeline]);

  const filteredSamples = useMemo(() => {
    let list = samplePipeline;
    if ((effectiveDistrict && effectiveDistrict !== 'all') || (effectiveMandal && effectiveMandal !== 'all') || (effectiveDivision && effectiveDivision !== 'all')) {
      list = list.filter((s) => matchesLocation(sampleLocationDistrict(s), s.mandal, sampleDivisionMap.get(s.id)));
    }
    if (sampleCommodityFilter !== 'all') {
      list = list.filter((s) => s.commodity === sampleCommodityFilter);
    }
    if (sampleStatusFilter !== 'all') {
      list = list.filter((s) => s.labStatus === sampleStatusFilter);
    }
    if (sampleYearFilter !== 'all') {
      list = list.filter((s) =>
        [s.sampledDate, s.dispatchedAt, s.reportReceivedAt].some(
          (d) => yearFilterMatches(d, sampleYearFilter)
        )
      );
    }
    if (sampleOverdueFilter) {
      list = list.filter((s) => s.daysInStage >= 7);
    }
    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase();
    return list.filter((s) =>
      s.dealerName.toLowerCase().includes(q) ||
      s.sampleCode.toLowerCase().includes(q) ||
      s.productLabel.toLowerCase().includes(q)
    );
  }, [samplePipeline, searchQuery, sampleCommodityFilter, sampleYearFilter, sampleStatusFilter, sampleOverdueFilter, effectiveDistrict, effectiveDivision, effectiveMandal, matchesLocation, sampleLocationDistrict, sampleDivisionMap]);

  const orderYears = useMemo(() => {
    const years = new Set<string>();
    for (const o of data?.orders ?? []) {
      const fy = financialYearLabel(o.order_date);
      if (fy) years.add(fy);
    }
    return Array.from(years).sort(yearOptionSort);
  }, [data]);

  const filteredOrders = useMemo(() => {
    const types = activeTab === 'stop_sale' || activeTab === 'seizure' || activeTab === 'scn'
      ? ORDER_TAB_TYPES[activeTab]
      : [];
    let list = (data?.orders ?? []).filter((o) => types.includes(o.order_type));
    if ((effectiveDistrict && effectiveDistrict !== 'all') || (effectiveMandal && effectiveMandal !== 'all') || (effectiveDivision && effectiveDivision !== 'all')) {
      list = list.filter((o) => {
        const loc = orderLocation(o);
        return matchesLocation(loc.district, loc.mandal, loc.division);
      });
    }
    if (orderTypeFilter !== 'all') {
      list = list.filter((o) => o.order_type === orderTypeFilter);
    }
    if (orderCommodityFilter !== 'all') {
      list = list.filter((o) => o.commodity === orderCommodityFilter);
    }
    if (orderReplyFilter !== 'all') {
      list = list.filter((o) => (o.reply_status ?? 'PENDING') === orderReplyFilter);
    }
    if (orderYearFilter !== 'all') {
      list = list.filter((o) => yearFilterMatches(o.order_date, orderYearFilter));
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter((o) =>
        o.firm_name.toLowerCase().includes(q) ||
        o.order_number.toLowerCase().includes(q)
      );
    }
    return list;
  }, [data, activeTab, searchQuery, orderTypeFilter, orderCommodityFilter, orderReplyFilter, orderYearFilter, effectiveDistrict, effectiveDivision, effectiveMandal, matchesLocation, orderLocation]);

  const activeTabOrderTotal = useMemo(() => {
    if (activeTab !== 'stop_sale' && activeTab !== 'seizure' && activeTab !== 'scn') return 0;
    const types = ORDER_TAB_TYPES[activeTab];
    return (scopedData?.orders ?? []).filter((o) => types.includes(o.order_type)).length;
  }, [scopedData, activeTab]);

  const inspectionYears = useMemo(() => {
    const years = new Set<string>();
    for (const i of inspectionItems) {
      const fy = financialYearLabel(i.date);
      if (fy) years.add(fy);
    }
    return Array.from(years).sort(yearOptionSort);
  }, [inspectionItems]);

  const filteredInspections = useMemo(() => {
    let list = inspectionItems;
    if ((effectiveDistrict && effectiveDistrict !== 'all') || (effectiveMandal && effectiveMandal !== 'all') || (effectiveDivision && effectiveDivision !== 'all')) {
      list = list.filter((i) => matchesLocation(i.district, i.mandal, i.division));
    }
    if (inspectionCommodityFilter !== 'all') {
      list = list.filter((i) => i.commodity === inspectionCommodityFilter);
    }
    if (inspectionYearFilter !== 'all') {
      list = list.filter((i) => yearFilterMatches(i.date, inspectionYearFilter));
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter((i) =>
        i.dealerName.toLowerCase().includes(q) ||
        (i.licenseNumber ?? '').toLowerCase().includes(q) ||
        (i.inspectorName ?? '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [inspectionItems, effectiveDistrict, effectiveDivision, effectiveMandal, matchesLocation, inspectionCommodityFilter, inspectionYearFilter, searchQuery]);

  const stats = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matchesDealerQuery = (firmName?: string | null, extra?: string | null) =>
      !q ||
      String(firmName ?? '').toLowerCase().includes(q) ||
      String(extra ?? '').toLowerCase().includes(q);

    const urgentDeadlines = deadlineItems.filter((d) => d.status === 'URGENT' && matchesDealerQuery(d.order.firm_name, d.order.order_number)).length;
    const criticalDealers = filteredScorecards.filter((s) => s.riskLevel === 'CRITICAL' || s.riskLevel === 'HIGH').length;
    const activeSamples = scopedSamplePipeline.filter(
      (s) =>
        s.labStatus !== 'TEST_PASSED' &&
        s.labStatus !== 'TEST_FAILED' &&
        matchesDealerQuery(s.dealerName, `${s.sampleCode} ${s.productLabel}`)
    ).length;
    const orders = (scopedData?.orders ?? []).filter((o) => matchesDealerQuery(o.firm_name, o.order_number));
    const stopSaleOrders = orders.filter((o) => o.order_type === 'stop_sale' || o.order_type === 'revocation').length;
    const seizureOrders = orders.filter((o) => o.order_type === 'seizure').length;
    const scnOrders = orders.filter((o) => o.order_type === 'show_cause').length;
    const inspections = (scopedData?.inspections ?? []).filter((i) => matchesDealerQuery(i.firm_name, i.license_number)).length;
    return { urgentDeadlines, criticalDealers, activeSamples, stopSaleOrders, seizureOrders, scnOrders, inspections };
  }, [scopedData, deadlineItems, filteredScorecards, scopedSamplePipeline, searchQuery]);

  const handleSetDeadline = async (order: OrderRow, deadline: string | null) => {
    await EnforcementTrackerService.updateOrderReply(order, deadline);
    void load(true);
  };

  const handleUpdateReplyStatus = async (order: OrderRow, status: ReplyStatus) => {
    await EnforcementTrackerService.updateOrderReply(order, null, status);
    void load(true);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !isAdminUser) return;
    if (deleteTarget.kind === 'order') {
      await EnforcementTrackerService.deleteOrder(deleteTarget.order);
    } else if (deleteTarget.kind === 'inspection') {
      await EnforcementTrackerService.deleteInspection(deleteTarget.insp);
    } else {
      await EnforcementTrackerService.deleteSample(deleteTarget.sample.id);
    }
    setDeleteTarget(null);
    void load(true);
  };

  const handleUpdateSampleStatus = async (sampleId: string, labStatus: SamplePipelineItem['labStatus'], markDispatched = false, markReport = false) => {
    const now = new Date().toISOString();
    await EnforcementTrackerService.updateSampleLab(sampleId, {
      labStatus,
      ...(markDispatched ? { dispatchedAt: now } : {}),
      ...(markReport ? { reportReceivedAt: now } : {}),
    });
    void load(true);
  };

  const tabs: { id: TrackerTab; label: string; te: string; icon: typeof CalendarClock }[] = [
    { id: 'scorecards', label: 'Dealer Scorecards', te: 'డీలర్ స్కోర్‌కార్డులు', icon: Scale },
    { id: 'inspections', label: 'Inspections', te: 'తనిఖీలు', icon: ClipboardCheck },
    { id: 'samples', label: 'Sample Pipeline', te: 'నమూనా పైప్‌లైన్', icon: FlaskConical },
    { id: 'stop_sale', label: 'Stop Sale', te: 'స్టాప్ సేల్', icon: Ban },
    { id: 'seizure', label: 'Seizures', te: 'సీజర్లు', icon: PackageX },
    { id: 'scn', label: 'SCN / Memos', te: 'షోకాజ్ నోటీసులు', icon: ShieldAlert },
  ];

  if (!accessPolicy.canViewOfficerData) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-6">
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <h2 className="text-lg font-bold">{t('Access Restricted', 'అనుమతి పరిమితం')}</h2>
          <p className="mt-1 text-sm">
            {t('Officer enforcement data is not available for your designation.', 'మీ హోదాకు అధికారి ఎన్‌ఫోర్స్‌మెంట్ డేటా అందుబాటులో లేదు.')}
          </p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
      </div>
    );
  }

  return (
    <div className={embedded ? 'w-full' : 'mx-auto w-full max-w-7xl p-2 sm:p-3'}>
      {!embedded && (
      <ModulePageHeader
        className="mb-4"
        title={t('Enforcement Tracker', 'అమలు ట్రాకర్')}
        subtitle={t('Deadlines, dealer risk & sample pipeline', 'గడువులు, డీలర్ రిస్క్ & నమూనా పైప్‌లైన్')}
        icon={Gavel}
        actions={
          <button
            type="button"
            onClick={() => void load(true)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            aria-label="Refresh"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        }
      />
      )}

      {/* Summary stat cards */}
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 xl:grid-cols-6">
        {[
          { label: t('Inspections', 'తనిఖీలు'), value: stats.inspections, icon: ClipboardCheck, tone: 'text-teal-700 bg-teal-50 ring-teal-200/60 dark:bg-teal-950/50 dark:text-teal-300 dark:ring-teal-800/40', bar: 'bg-teal-600' },
          { label: t('SCN / Memos', 'షోకాజ్ నోటీసులు'), value: stats.scnOrders, icon: ShieldAlert, tone: 'text-rose-700 bg-rose-50 ring-rose-200/60 dark:bg-rose-950/50 dark:text-rose-300 dark:ring-rose-800/40', bar: 'bg-rose-600' },
          { label: t('High-Risk Dealers', 'అధిక రిస్క్ డీలర్లు'), value: stats.criticalDealers, icon: ShieldAlert, tone: 'text-amber-700 bg-amber-50 ring-amber-200/60 dark:bg-amber-950/50 dark:text-amber-300 dark:ring-amber-800/40', bar: 'bg-amber-500' },
          { label: t('Active Samples', 'యాక్టివ్ నమూనాలు'), value: stats.activeSamples, icon: FlaskConical, tone: 'text-sky-700 bg-sky-50 ring-sky-200/60 dark:bg-sky-950/50 dark:text-sky-300 dark:ring-sky-800/40', bar: 'bg-sky-600' },
          { label: t('Stop Sale Orders', 'స్టాప్ సేల్ ఆర్డర్లు'), value: stats.stopSaleOrders, icon: Ban, tone: 'text-violet-700 bg-violet-50 ring-violet-200/60 dark:bg-violet-950/50 dark:text-violet-300 dark:ring-violet-800/40', bar: 'bg-violet-600' },
          { label: t('Seizure Orders', 'జబ్తు ఆర్డర్లు'), value: stats.seizureOrders, icon: PackageX, tone: 'text-orange-700 bg-orange-50 ring-orange-200/60 dark:bg-orange-950/50 dark:text-orange-300 dark:ring-orange-800/40', bar: 'bg-orange-600' },
        ].map((s) => (
          <div key={s.label} className="relative overflow-hidden flex items-center gap-3 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <div className={`pointer-events-none absolute inset-x-0 top-0 h-0.5 ${s.bar}`} />
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ${s.tone} shadow-2xs`}>
              <s.icon className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-xl font-black leading-none text-slate-900 dark:text-white">{s.value}</p>
              <p className="mt-1 truncate text-[11px] font-bold text-slate-500 dark:text-slate-400">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="mb-4 flex w-full flex-wrap items-stretch gap-1 rounded-2xl border border-slate-200/90 bg-white/90 p-1 shadow-2xs backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/90 sm:flex-nowrap sm:overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => { setActiveTab(tab.id); setOrderTypeFilter('all'); }}
            className={`flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-bold transition sm:text-xs ${
              activeTab === tab.id
                ? 'bg-emerald-700 text-white shadow-2xs hover:bg-emerald-600 dark:bg-emerald-600'
                : 'text-slate-600 hover:bg-slate-100 hover:text-emerald-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-emerald-300'
            }`}
          >
            <tab.icon className={`h-3.5 w-3.5 shrink-0 ${activeTab === tab.id ? 'text-gold-300' : ''}`} />
            <span className="truncate">{t(tab.label, tab.te)}</span>
          </button>
        ))}
      </div>

      {/* Search */}
      <div className="relative mb-4">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={t('Search dealer or sample code...', 'డీలర్ లేదా నమూనా కోడ్ వెతకండి...')}
          className="w-full rounded-xl border border-slate-200/90 bg-white py-2.5 pl-10 pr-9 text-xs sm:text-sm text-slate-900 shadow-2xs outline-none focus:border-emerald-500 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
        />
        {searchQuery && <SearchClearButton onClick={() => setSearchQuery('')} />}
      </div>

      {!externalFilters && (
        <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <select
            value={accessPolicy.districtDisabled ? accessPolicy.assignedDistrict : locationDistrict}
            onChange={(e) => {
              if (accessPolicy.districtDisabled) return;
              setLocationDistrict(e.target.value);
              setLocationDivision('all');
              setLocationMandal('all');
            }}
            disabled={accessPolicy.districtDisabled}
            className="w-full rounded-xl border border-slate-200/90 bg-white px-3 py-2.5 text-xs sm:text-sm text-slate-900 shadow-2xs outline-none focus:border-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:opacity-80 dark:border-slate-800 dark:bg-slate-900 dark:text-white dark:disabled:bg-slate-800/80"
            aria-label={t('Filter by district', 'జిల్లా ప్రకారం వడపోత')}
          >
            {accessPolicy.districtDisabled ? (
              <option value={accessPolicy.assignedDistrict}>{accessPolicy.assignedDistrict}</option>
            ) : (
              <>
                <option value="all">{t('All Districts', 'అన్ని జిల్లాలు')}</option>
                {locationDistricts.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </>
            )}
          </select>
          <select
            value={accessPolicy.divisionDisabled ? (accessPolicy.assignedDivision || 'all') : locationDivision}
            onChange={(e) => {
              if (accessPolicy.divisionDisabled) return;
              setLocationDivision(e.target.value);
              setLocationMandal('all');
            }}
            disabled={accessPolicy.divisionDisabled}
            className="w-full rounded-xl border border-slate-200/90 bg-white px-3 py-2.5 text-xs sm:text-sm text-slate-900 shadow-2xs outline-none focus:border-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:opacity-80 dark:border-slate-800 dark:bg-slate-900 dark:text-white dark:disabled:bg-slate-800/80"
            aria-label={t('Filter by division', 'డివిజన్ ప్రకారం వడపోత')}
          >
            {accessPolicy.divisionDisabled ? (
              <option value={accessPolicy.assignedDivision || 'all'}>
                {accessPolicy.assignedDivision || t('All Divisions (District-wide)', 'అన్ని డివిజన్లు (జిల్లా వ్యాప్తంగా)')}
              </option>
            ) : (
              <>
                <option value="all">{t('All Divisions', 'అన్ని డివిజన్లు')}</option>
                {locationDivisions.map((div) => (
                  <option key={div} value={div}>{div}</option>
                ))}
              </>
            )}
          </select>
          <select
            value={accessPolicy.mandalDisabled ? accessPolicy.assignedMandal : locationMandal}
            onChange={(e) => {
              if (accessPolicy.mandalDisabled) return;
              setLocationMandal(e.target.value);
            }}
            disabled={accessPolicy.mandalDisabled}
            className="w-full rounded-xl border border-slate-200/90 bg-white px-3 py-2.5 text-xs sm:text-sm text-slate-900 shadow-2xs outline-none focus:border-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:opacity-80 dark:border-slate-800 dark:bg-slate-900 dark:text-white dark:disabled:bg-slate-800/80"
            aria-label={t('Filter by mandal', 'మండలం ప్రకారం వడపోత')}
          >
            {accessPolicy.mandalDisabled ? (
              <option value={accessPolicy.assignedMandal}>{accessPolicy.assignedMandal}</option>
            ) : (
              <>
                <option value="all">{t('All Mandals', 'అన్ని మండలాలు')}</option>
                {locationMandals.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </>
            )}
          </select>
        </div>
      )}

      {/* ============ ORDER TABS (Stop Sale / Seizures / SCN-Memos) ============ */}
      {(activeTab === 'stop_sale' || activeTab === 'seizure' || activeTab === 'scn') && (
        <div className="space-y-2">
          {/* Order filters */}
          <div className="mb-3 space-y-2">
            {(!externalFilters || activeTab === 'stop_sale') && (
            <div className="flex flex-wrap items-center gap-1.5">
              {!externalFilters && (
              <select
                value={orderCommodityFilter}
                onChange={(e) => setOrderCommodityFilter(e.target.value as 'all' | StatutoryCommodity)}
                className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-black text-slate-700 outline-none transition focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                aria-label={t('Filter orders by commodity', 'వస్తువు ప్రకారం ఆర్డర్లు ఫిల్టర్ చేయండి')}
              >
                <option value="all">{t('All Commodities', 'అన్ని వస్తువులు')}</option>
                {(['fertilizer', 'pesticide', 'seed'] as const).map((commodity) => (
                  <option key={commodity} value={commodity}>{t(COMMODITY_LABELS[commodity].en, COMMODITY_LABELS[commodity].te)}</option>
                ))}
              </select>
              )}
              {activeTab === 'stop_sale' && (
                <select
                  value={orderTypeFilter}
                  onChange={(e) => setOrderTypeFilter(e.target.value)}
                  className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-black text-slate-700 outline-none transition focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  aria-label={t('Filter orders by type', 'రకం ప్రకారం ఆర్డర్లు ఫిల్టర్ చేయండి')}
                >
                  <option value="all">{t('All Types', 'అన్ని రకాలు')}</option>
                  <option value="stop_sale">{t('Stop Sale', 'స్టాప్ సేల్')}</option>
                  <option value="revocation">{t('Revocation', 'రద్దు ఆర్డర్')}</option>
                </select>
              )}
            </div>
            )}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setOrderReplyFilter('all')}
                className={`rounded-full px-3 py-1.5 text-[11px] font-black transition ${
                  orderReplyFilter === 'all'
                    ? 'bg-sky-700 text-white shadow-2xs hover:bg-sky-600 dark:bg-sky-600'
                    : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 hover:text-sky-800 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-800'
                }`}
              >
                {t('All Replies', 'అన్ని సమాధానాలు')}
              </button>
              {(['PENDING', 'REPLIED', 'NO_REPLY', 'EXPIRED', 'WAIVED'] as ReplyStatus[]).map((rs) => (
                <button
                  key={rs}
                  type="button"
                  onClick={() => setOrderReplyFilter(orderReplyFilter === rs ? 'all' : rs)}
                  className={`rounded-full px-3 py-1.5 text-[11px] font-black transition ${
                    orderReplyFilter === rs
                      ? 'bg-sky-700 text-white shadow-2xs hover:bg-sky-600 dark:bg-sky-600'
                      : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 hover:text-sky-800 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-800'
                  }`}
                >
                  {rs.replace('_', ' ')}
                </button>
              ))}
              {!externalFilters && (
              <select
                value={orderYearFilter}
                onChange={(e) => setOrderYearFilter(e.target.value)}
                className="ml-auto rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-black text-slate-700 outline-none transition focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                aria-label={t('Filter orders by year', 'సంవత్సరం ప్రకారం ఆర్డర్లు ఫిల్టర్ చేయండి')}
              >
                <option value="all">{t('All Years', 'అన్ని సంవత్సరాలు')}</option>
                {orderYears.map((year) => (
                  <option key={year} value={year}>{year.includes('-') ? `FY ${year}` : year}</option>
                ))}
              </select>
              )}
              <span className={`${externalFilters ? 'ml-auto ' : ''}rounded-full bg-slate-100 px-3 py-1.5 text-[11px] font-black text-slate-600 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700`}>
                {filteredOrders.length} {t('orders', 'ఆర్డర్లు')}
                {filteredOrders.length !== activeTabOrderTotal && ` / ${activeTabOrderTotal}`}
              </span>
            </div>
          </div>
          {filteredOrders.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-8 text-center dark:border-slate-700 dark:bg-slate-900/60">
              <Gavel className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
              <p className="mt-2 text-sm font-bold text-slate-500">{t('No orders found.', 'ఆర్డర్లు కనుగొనబడలేదు.')}</p>
            </div>
          )}
          {filteredOrders
            .slice((trackerPage - 1) * trackerPageSize, trackerPage * trackerPageSize)
            .map((order) => (
            <div key={order.id} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => setDealer360Name(order.firm_name)}
                    className="block max-w-full truncate text-sm font-black text-slate-900 underline decoration-dotted decoration-slate-300 underline-offset-2 transition hover:text-emerald-700 hover:decoration-emerald-500 dark:text-white dark:hover:text-emerald-300"
                    title={t('View dealer 360° profile', 'డీలర్ 360° ప్రొఫైల్ చూడండి')}
                  >
                    {order.firm_name}
                  </button>
                  <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
                    {order.order_number} · {t(COMMODITY_LABELS[order.commodity].en, COMMODITY_LABELS[order.commodity].te)} · {order.order_date}
                    <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] font-black uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      {order.order_type.replace('_', ' ')}
                    </span>
                    {order._local && (
                      <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] font-black uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                        {t('local', 'లోకల్')}
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 text-right">
                  {(order.reply_status ?? 'PENDING') !== 'PENDING' && order.reply_status && (
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-black text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      {order.reply_status}
                    </span>
                  )}
                  {isAdminUser && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget({ kind: 'order', order })}
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 dark:hover:bg-red-950/40"
                      aria-label={t('Delete order', 'ఉత్తర్వును తొలగించు')}
                      title={t('Delete order', 'ఉత్తర్వును తొలగించు')}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Reply-by controls */}
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <label className="text-[11px] font-bold text-slate-500">{t('Reply by', 'సమాధానం గడువు')}: </label>
                <input
                  type="date"
                  defaultValue={order.reply_deadline ?? ''}
                  onChange={(e) => void handleSetDeadline(order, e.target.value || null)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs text-slate-800 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                />
                <div className="ml-auto flex items-center gap-1">
                  {(['PENDING', 'REPLIED', 'NO_REPLY', 'EXPIRED', 'WAIVED'] as ReplyStatus[]).map((rs) => (
                    <button
                      key={rs}
                      type="button"
                      onClick={() => void handleUpdateReplyStatus(order, rs)}
                      className={`rounded-full px-2 py-1 text-[11px] font-black transition ${
                        (order.reply_status ?? 'PENDING') === rs
                          ? 'bg-emerald-700 text-white'
                          : 'bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {rs.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ))}
          {filteredOrders.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <PaginationBar
                totalItems={filteredOrders.length}
                page={trackerPage}
                pageSize={trackerPageSize}
                onPageChange={setTrackerPage}
                onPageSizeChange={(size) => {
                  setTrackerPageSize(size);
                  setTrackerPage(1);
                }}
              />
            </div>
          )}
        </div>
      )}

      {/* ============ INSPECTIONS TAB ============ */}
      {activeTab === 'inspections' && (
        <div className="space-y-2">
          {/* Inspection filters */}
          <div className="mb-3 flex flex-wrap items-center gap-1.5">
            {!externalFilters && (
            <select
              value={inspectionCommodityFilter}
              onChange={(e) => setInspectionCommodityFilter(e.target.value as 'all' | StatutoryCommodity)}
              className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-black text-slate-700 outline-none transition focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              aria-label={t('Filter inspections by commodity', 'వస్తువు ప్రకారం తనిఖీలు ఫిల్టర్ చేయండి')}
            >
              <option value="all">{t('All Commodities', 'అన్ని వస్తువులు')}</option>
              {(['fertilizer', 'pesticide', 'seed'] as const).map((commodity) => (
                <option key={commodity} value={commodity}>{t(COMMODITY_LABELS[commodity].en, COMMODITY_LABELS[commodity].te)}</option>
              ))}
            </select>
            )}
            {!externalFilters && (
            <select
              value={inspectionYearFilter}
              onChange={(e) => setInspectionYearFilter(e.target.value)}
              className="ml-auto rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-black text-slate-700 outline-none transition focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              aria-label={t('Filter inspections by year', 'సంవత్సరం ప్రకారం తనిఖీలు ఫిల్టర్ చేయండి')}
            >
              <option value="all">{t('All Years', 'అన్ని సంవత్సరాలు')}</option>
              {inspectionYears.map((year) => (
                <option key={year} value={year}>{year.includes('-') ? `FY ${year}` : year}</option>
              ))}
            </select>
            )}
            <span className={`${externalFilters ? 'ml-auto ' : ''}rounded-full bg-slate-100 px-3 py-1.5 text-[11px] font-black text-slate-600 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700`}>
              {filteredInspections.length} {t('inspections', 'తనిఖీలు')}
              {filteredInspections.length !== inspectionItems.length && ` / ${inspectionItems.length}`}
            </span>
          </div>
          {filteredInspections.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-8 text-center dark:border-slate-700 dark:bg-slate-900/60">
              <ClipboardCheck className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
              <p className="mt-2 text-sm font-bold text-slate-500">{t('No inspections found.', 'తనిఖీలు కనుగొనబడలేదు.')}</p>
            </div>
          )}
          {filteredInspections
            .slice((trackerPage - 1) * trackerPageSize, trackerPage * trackerPageSize)
            .map((insp) => (
            <div key={insp.id} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => setDealer360Name(insp.dealerName)}
                    className="block max-w-full truncate text-sm font-black text-slate-900 underline decoration-dotted decoration-slate-300 underline-offset-2 transition hover:text-emerald-700 hover:decoration-emerald-500 dark:text-white dark:hover:text-emerald-300"
                    title={t('View dealer 360° profile', 'డీలర్ 360° ప్రొఫైల్ చూడండి')}
                  >
                    {insp.dealerName}
                  </button>
                  <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
                    {t(COMMODITY_LABELS[insp.commodity].en, COMMODITY_LABELS[insp.commodity].te)} · {insp.date}
                    {insp.local && (
                      <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] font-black uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                        {t('local', 'లోకల్')}
                      </span>
                    )}
                  </p>
                  {(insp.licenseNumber || insp.inspectorName || insp.mandal || insp.district) && (
                    <p className="mt-1 truncate text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                      {[insp.licenseNumber ? `Lic: ${insp.licenseNumber}` : '', insp.inspectorName, [insp.mandal, insp.district].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}
                    </p>
                  )}
                  {insp.address && (
                    <p className="mt-0.5 truncate text-[11px] font-medium text-slate-400 dark:text-slate-500" title={insp.address}>
                      {insp.address}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-600 ring-1 ring-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:ring-teal-800/60">
                    <ClipboardCheck className="h-4 w-4" />
                  </span>
                  {isAdminUser && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget({ kind: 'inspection', insp })}
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 dark:hover:bg-red-950/40"
                      aria-label={t('Delete inspection', 'తనిఖీని తొలగించు')}
                      title={t('Delete inspection', 'తనిఖీని తొలగించు')}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
          {filteredInspections.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <PaginationBar
                totalItems={filteredInspections.length}
                page={trackerPage}
                pageSize={trackerPageSize}
                onPageChange={setTrackerPage}
                onPageSizeChange={(size) => {
                  setTrackerPageSize(size);
                  setTrackerPage(1);
                }}
              />
            </div>
          )}
        </div>
      )}

      {/* ============ SCORECARDS TAB ============ */}
      {activeTab === 'scorecards' && (
        <div className="space-y-2">
          {/* Scorecard filters */}
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <select
              value={scoreRiskFilter}
              onChange={(e) => setScoreRiskFilter(e.target.value as 'all' | DealerScorecard['riskLevel'])}
              className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-black text-slate-700 outline-none transition focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              aria-label={t('Filter by risk level', 'రిస్క్ స్థాయి ప్రకారం ఫిల్టర్ చేయండి')}
            >
              <option value="all">{t('All Risk Levels', 'అన్ని రిస్క్ స్థాయిలు')}</option>
              {(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const).map((level) => (
                <option key={level} value={level}>{level}</option>
              ))}
            </select>
            {!externalFilters && (
            <select
              value={scoreCommodityFilter}
              onChange={(e) => setScoreCommodityFilter(e.target.value as 'all' | StatutoryCommodity | 'mixed')}
              className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-black text-slate-700 outline-none transition focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              aria-label={t('Filter by commodity', 'వస్తువు ప్రకారం ఫిల్టర్ చేయండి')}
            >
              <option value="all">{t('All Commodities', 'అన్ని వస్తువులు')}</option>
              {(['fertilizer', 'pesticide', 'seed', 'mixed'] as const).map((commodity) => (
                <option key={commodity} value={commodity}>{t(COMMODITY_LABELS[commodity].en, COMMODITY_LABELS[commodity].te)}</option>
              ))}
            </select>
            )}
            <span className="ml-auto rounded-full bg-slate-100 px-3 py-1.5 text-[11px] font-black text-slate-600 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700">
              {filteredScorecards.length} {t('scorecards', 'స్కోర్‌కార్డులు')}
              {filteredScorecards.length !== scorecards.length && ` / ${scorecards.length}`}
            </span>
          </div>
          {filteredScorecards.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-8 text-center dark:border-slate-700 dark:bg-slate-900/60">
              <Scale className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
              <p className="mt-2 text-sm font-bold text-slate-500">{t('No dealer activity recorded yet.', 'ఇంకా డీలర్ యాక్టివిటీ రికార్డ్ కాలేదు.')}</p>
            </div>
          )}
          {filteredScorecards
            .slice((trackerPage - 1) * trackerPageSize, trackerPage * trackerPageSize)
            .map((s) => {
            const meta = RISK_META[s.riskLevel];
            const initials = s.dealerName
              .split(/\s+/)
              .filter(Boolean)
              .slice(0, 2)
              .map((w) => w[0])
              .join('')
              .toUpperCase();
            return (
              <div
                key={s.dealerName}
                className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
              >
                <div className={`absolute inset-x-0 top-0 h-1 ${meta.bar}`} aria-hidden />
                <div className="p-4">
                  <div className="flex items-center gap-3">
                    <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-xs font-black ring-1 ${meta.avatar}`}>
                      {initials || '—'}
                    </span>
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => setDealer360Name(s.dealerName)}
                        className="block max-w-full truncate text-sm font-black text-slate-900 underline decoration-dotted decoration-slate-300 underline-offset-2 transition hover:text-emerald-700 hover:decoration-emerald-500 dark:text-white dark:hover:text-emerald-300"
                        title={t('View dealer 360° profile', 'డీలర్ 360° ప్రొఫైల్ చూడండి')}
                      >
                        {s.dealerName}
                      </button>
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        <CalendarClock className="h-3 w-3 shrink-0" />
                        <span className="truncate">
                          {t(COMMODITY_LABELS[s.commodity].en, COMMODITY_LABELS[s.commodity].te)} · {t('last activity', 'చివరి యాక్టివిటీ')} {s.lastActivity || '—'}
                        </span>
                      </p>
                    </div>
                    <span className={`flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-black uppercase ring-1 ${meta.pill}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} aria-hidden />
                      {s.riskLevel} · {s.riskScore}
                    </span>
                  </div>
                  <div className="mt-3.5 flex divide-x divide-slate-100 overflow-hidden rounded-xl bg-slate-50/80 ring-1 ring-slate-100 dark:divide-slate-800 dark:bg-slate-800/40 dark:ring-slate-800">
                    {[
                      { label: t('Inspections', 'తనిఖీలు'), value: s.inspections, cls: 'text-sky-600 dark:text-sky-400' },
                      { label: t('Stop Sale', 'స్టాప్ సేల్'), value: s.stopSale, cls: 'text-orange-600 dark:text-orange-400' },
                      { label: t('Show Cause', 'షో కారణం'), value: s.showCause, cls: 'text-amber-600 dark:text-amber-400' },
                      { label: t('Seizures', 'సీజర్లు'), value: s.seizures, cls: 'text-red-600 dark:text-red-400' },
                      { label: t('Samples', 'నమూనాలు'), value: s.samplesTotal, cls: s.samplesFailed > 0 ? 'text-red-600 dark:text-red-400' : 'text-violet-600 dark:text-violet-400' },
                    ].map((m) => (
                      <div key={m.label} className="min-w-0 flex-1 px-1.5 py-2 text-center">
                        <p className={`text-base font-black leading-none ${m.cls}`}>{m.value}</p>
                        <p className="mt-1 truncate text-[11px] font-black uppercase tracking-wide text-slate-400 dark:text-slate-500">{m.label}</p>
                      </div>
                    ))}
                  </div>
                  {s.samplesFailed > 0 && (
                    <p className="mt-2 flex items-center gap-1 text-[11px] font-bold text-red-600 dark:text-red-400">
                      <AlertTriangle className="h-3 w-3 shrink-0" />
                      {s.samplesFailed} {t('sample(s) failed lab testing', 'నమూనా/లు ల్యాబ్ పరీక్షలో ఫెయిల్')}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
          {filteredScorecards.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <PaginationBar
                totalItems={filteredScorecards.length}
                page={trackerPage}
                pageSize={trackerPageSize}
                onPageChange={setTrackerPage}
                onPageSizeChange={(size) => {
                  setTrackerPageSize(size);
                  setTrackerPage(1);
                }}
              />
            </div>
          )}
        </div>
      )}

      {/* ============ SAMPLES TAB ============ */}
      {activeTab === 'samples' && (
        <div className="space-y-3">
          {/* Commodity filter */}
          {!externalFilters && (
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={sampleCommodityFilter}
              onChange={(e) => setSampleCommodityFilter(e.target.value as 'all' | StatutoryCommodity)}
              className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-black text-slate-700 outline-none transition focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              aria-label={t('Filter samples by commodity', 'వస్తువు ప్రకారం నమూనాలు ఫిల్టర్ చేయండి')}
            >
              <option value="all">{t('All Commodities', 'అన్ని వస్తువులు')}</option>
              {(['fertilizer', 'pesticide', 'seed'] as const).map((commodity) => (
                <option key={commodity} value={commodity}>{t(COMMODITY_LABELS[commodity].en, COMMODITY_LABELS[commodity].te)}</option>
              ))}
            </select>
          </div>
          )}

          {/* Status + Year filters */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSampleStatusFilter('all')}
              className={`rounded-full px-3 py-1.5 text-[11px] font-black transition ${
                sampleStatusFilter === 'all'
                  ? 'bg-sky-700 text-white shadow-2xs hover:bg-sky-600 dark:bg-sky-600'
                  : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 hover:text-sky-800 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-800'
              }`}
            >
              {t('All Status', 'అన్ని స్థితులు')}
            </button>
            {LAB_STATUS_ORDER.map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setSampleStatusFilter(sampleStatusFilter === status ? 'all' : status)}
                className={`rounded-full px-3 py-1.5 text-[11px] font-black transition ${
                  sampleStatusFilter === status
                    ? `${LAB_STATUS_STYLES[status].count} ring-1 ring-current`
                    : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-800'
                }`}
              >
                {t(LAB_STATUS_LABELS[status].en, LAB_STATUS_LABELS[status].te)}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setSampleOverdueFilter((v) => !v)}
              className={`rounded-full px-3 py-1.5 text-[11px] font-black transition ${
                sampleOverdueFilter
                  ? 'bg-red-600 text-white shadow-2xs hover:bg-red-500 dark:bg-red-600'
                  : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 hover:text-red-700 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-800'
              }`}
            >
              {t('Overdue 7d+', 'గడువు దాటిన (7+)')}
            </button>
            {!externalFilters && (
            <select
              value={sampleYearFilter}
              onChange={(e) => setSampleYearFilter(e.target.value)}
              className="ml-auto rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-black text-slate-700 outline-none transition focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              aria-label={t('Filter by year', 'సంవత్సరంలో ఫిల్టర్ చేయండి')}
            >
              <option value="all">{t('All Years', 'అన్ని సంవత్సరాలు')}</option>
              {sampleYears.map((year) => (
                <option key={year} value={year}>{year.includes('-') ? `FY ${year}` : year}</option>
              ))}
            </select>
            )}
            <span className={`${externalFilters ? 'ml-auto ' : ''}rounded-full bg-slate-100 px-3 py-1.5 text-[11px] font-black text-slate-600 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700`}>
              {filteredSamples.length} {t('samples', 'నమూనాలు')}
              {filteredSamples.length !== samplePipeline.length && ` / ${samplePipeline.length}`}
            </span>
          </div>
          {(() => {
            const pagedSamples = filteredSamples.slice(
              (trackerPage - 1) * trackerPageSize,
              trackerPage * trackerPageSize
            );
            return LAB_STATUS_ORDER.map((status) => {
              const items = pagedSamples.filter((s) => s.labStatus === status);
            if (items.length === 0) return null;
            const statusStyle = LAB_STATUS_STYLES[status] ?? LAB_STATUS_STYLES.DRAFT;
            return (
              <div key={status} className={`rounded-2xl border border-slate-200/80 border-l-4 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900 ${statusStyle.accent}`}>
                <p className={`mb-2 flex items-center gap-1.5 text-xs font-black uppercase tracking-wide ${statusStyle.text}`}>
                  <FlaskConical className={`h-3.5 w-3.5 ${statusStyle.icon}`} />
                  {t(LAB_STATUS_LABELS[status].en, LAB_STATUS_LABELS[status].te)}
                  <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-black normal-case ${statusStyle.count}`}>{items.length}</span>
                </p>
                <div className="space-y-1.5">
                  {items.map((s) => (
                    <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => setDealer360Name(s.dealerName)}
                          className="block max-w-full truncate text-xs font-black text-slate-800 underline decoration-dotted decoration-slate-300 underline-offset-2 transition hover:text-emerald-700 dark:text-slate-100 dark:hover:text-emerald-300"
                          title={t('View dealer 360° profile', 'డీలర్ 360° ప్రొఫైల్ చూడండి')}
                        >
                          {s.dealerName}
                        </button>
                        <p className="text-[11px] font-semibold text-slate-500">
                          {s.sampleCode} · {t(COMMODITY_LABELS[s.commodity].en, COMMODITY_LABELS[s.commodity].te)} · {s.sampledDate} · {s.daysInStage}d {t('in stage', 'స్టేజ్‌లో')}
                        </p>
                        {s.productLabel && (
                          <p className="mt-0.5 truncate text-[11px] font-bold text-violet-600 dark:text-violet-300" title={s.productLabel}>
                            {s.productLabel}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {status === 'DRAFT' && (
                          <button type="button" onClick={() => void handleUpdateSampleStatus(s.id, 'DISPATCHED', true)} className="rounded-lg bg-emerald-700 px-2 py-1 text-[11px] font-black text-white hover:bg-emerald-600">
                            {t('Mark Dispatched', 'పంపబడింది మార్క్')}
                          </button>
                        )}
                        {status === 'DISPATCHED' && (
                          <>
                            <button type="button" onClick={() => void handleUpdateSampleStatus(s.id, 'RECEIVED_LAB')} className="rounded-lg bg-sky-600 px-2 py-1 text-[11px] font-black text-white hover:bg-sky-500">
                              {t('Reached Lab', 'ల్యాబ్‌కు చేరింది')}
                            </button>
                            <button type="button" onClick={() => void handleUpdateSampleStatus(s.id, 'TEST_PASSED', false, true)} className="rounded-lg bg-emerald-600 px-2 py-1 text-[11px] font-black text-white hover:bg-emerald-500">
                              {t('Pass', 'పాస్')}
                            </button>
                            {(() => {
                              const finding = getStatutoryNonComplianceInfo(s.commodity);
                              return (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setMarkingSample({ sample: s, finding });
                                    setReportDateInput(localTodayDate());
                                    setReportRefInput('');
                                    setReportRemarksInput('');
                                  }}
                                  className={`rounded-lg px-2.5 py-1 text-[11px] font-black transition shadow-xs ${finding.buttonCls}`}
                                  title={t(`Mark dispatched sample as ${finding.label}`, finding.buttonTelugu)}
                                >
                                  <span className="flex items-center gap-1">
                                    <AlertTriangle className="h-3 w-3" />
                                    {t(finding.buttonText, finding.buttonTelugu)}
                                  </span>
                                </button>
                              );
                            })()}
                            <button
                              type="button"
                              onClick={() => void handleUpdateSampleStatus(s.id, 'DRAFT')}
                              className="rounded-lg border border-slate-200 bg-white dark:bg-slate-800 dark:border-slate-700 px-1.5 py-1 text-[11px] font-bold text-slate-500 hover:text-slate-700"
                              title={t('Revert to Draft', 'డ్రాఫ్ట్‌కు రీవర్ట్ చేయండి')}
                            >
                              {t('Revert', 'రీవర్ట్')}
                            </button>
                          </>
                        )}
                        {status === 'RECEIVED_LAB' && (
                          <>
                            <button type="button" onClick={() => void handleUpdateSampleStatus(s.id, 'TEST_PASSED', false, true)} className="rounded-lg bg-emerald-600 px-2 py-1 text-[11px] font-black text-white hover:bg-emerald-500">
                              {t('Pass', 'పాస్')}
                            </button>
                            {(() => {
                              const finding = getStatutoryNonComplianceInfo(s.commodity);
                              return (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setMarkingSample({ sample: s, finding });
                                    setReportDateInput(localTodayDate());
                                    setReportRefInput('');
                                    setReportRemarksInput('');
                                  }}
                                  className={`rounded-lg px-2.5 py-1 text-[11px] font-black transition shadow-xs ${finding.buttonCls}`}
                                  title={t(`Mark sample as ${finding.label}`, finding.buttonTelugu)}
                                >
                                  <span className="flex items-center gap-1">
                                    <AlertTriangle className="h-3 w-3" />
                                    {t(finding.buttonText, finding.buttonTelugu)}
                                  </span>
                                </button>
                              );
                            })()}
                            <button
                              type="button"
                              onClick={() => void handleUpdateSampleStatus(s.id, 'DISPATCHED')}
                              className="rounded-lg border border-slate-200 bg-white dark:bg-slate-800 dark:border-slate-700 px-1.5 py-1 text-[11px] font-bold text-slate-500 hover:text-slate-700"
                              title={t('Revert to Dispatched', 'డిస్పాచ్డ్‌కు రీవర్ట్ చేయండి')}
                            >
                              {t('Revert', 'రీవర్ట్')}
                            </button>
                          </>
                        )}
                        {status === 'TEST_FAILED' && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {(() => {
                              const finding = getStatutoryNonComplianceInfo(s.commodity);
                              const displayLabel = s.failureFinding || finding.label;
                              return (
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-black uppercase ${finding.badgeCls}`}
                                  title={finding.description}
                                >
                                  <AlertTriangle className="h-2.5 w-2.5" />
                                  {displayLabel}
                                </span>
                              );
                            })()}
                            {s.labReportRef && (
                              <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-mono font-bold text-slate-700 dark:text-slate-300">
                                {s.labReportRef}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => navigate('/officer-toolkit/inspection-compliance')}
                              className="rounded-lg bg-emerald-700 px-2 py-1 text-[11px] font-black text-white hover:bg-emerald-600"
                              title={t('Issue statutory show cause notice', 'షోకాజ్ నోటీస్ జారీ')}
                            >
                              {t('Issue SCN', 'నోటీస్ జారీ')}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleUpdateSampleStatus(s.id, 'DISPATCHED')}
                              className="rounded-lg border border-slate-200 bg-white dark:bg-slate-800 dark:border-slate-700 px-1.5 py-1 text-[11px] font-bold text-slate-500 hover:text-slate-700"
                              title={t('Revert to Dispatched', 'డిస్పాచ్డ్‌కు రీవర్ట్ చేయండి')}
                            >
                              {t('Revert', 'రీవర్ట్')}
                            </button>
                          </div>
                        )}
                        {status === 'TEST_PASSED' && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-100 px-2.5 py-0.5 text-[11px] font-black text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" />
                              {t('Standard / Passed', 'ప్రమాణాల ప్రకారం ఉంది')}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleUpdateSampleStatus(s.id, 'RECEIVED_LAB')}
                              className="rounded-lg border border-slate-200 bg-white dark:bg-slate-800 dark:border-slate-700 px-1.5 py-1 text-[11px] font-bold text-slate-500 hover:text-slate-700"
                              title={t('Revert to Received at Lab', 'ల్యాబ్‌కుrio RECEIVEDకు రీవర్ట్ చేయండి')}
                            >
                              {t('Revert', 'రీవర్ట్')}
                            </button>
                          </div>
                        )}
                        {isAdminUser && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget({ kind: 'sample', sample: s })}
                            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 dark:hover:bg-red-950/40"
                            aria-label={t('Delete sample', 'నమూనాను తొలగించు')}
                            title={t('Delete sample', 'నమూనాను తొలగించు')}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          });
          })()}
          {filteredSamples.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <PaginationBar
                totalItems={filteredSamples.length}
                page={trackerPage}
                pageSize={trackerPageSize}
                onPageChange={setTrackerPage}
                onPageSizeChange={(size) => {
                  setTrackerPageSize(size);
                  setTrackerPage(1);
                }}
              />
            </div>
          )}
          {filteredSamples.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-8 text-center dark:border-slate-700 dark:bg-slate-900/60">
              <FlaskConical className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
              <p className="mt-2 text-sm font-bold text-slate-500">{t('No samples found.', 'నమూనాలు కనుగొనబడలేదు.')}</p>
            </div>
          )}
        </div>
      )}


      {/* ============ MARK STATUTORY NON-COMPLIANCE MODAL ============ */}
      {markingSample && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400">
                  <ShieldAlert className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    {t(`Mark Sample as ${markingSample.finding.label}`, markingSample.finding.buttonTelugu)}
                  </h3>
                  <p className="text-[11px] font-semibold text-slate-500">
                    {markingSample.finding.actRef}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMarkingSample(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Sample summary */}
            <div className="mt-3.5 rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/40">
              <div className="grid grid-cols-2 gap-2 text-slate-600 dark:text-slate-300">
                <div>
                  <span className="text-[11px] font-black uppercase text-slate-400">{t('Sample Code', 'నమూనా కోడ్')}:</span>
                  <p className="font-mono font-bold text-slate-900 dark:text-white">{markingSample.sample.sampleCode}</p>
                </div>
                <div>
                  <span className="text-[11px] font-black uppercase text-slate-400">{t('Commodity', 'వస్తువు')}:</span>
                  <p className="font-bold text-slate-900 dark:text-white capitalize">{markingSample.sample.commodity}</p>
                </div>
                {markingSample.sample.productLabel && (
                  <div className="col-span-2">
                    <span className="text-[11px] font-black uppercase text-slate-400">{t('Product / Crop & Variety', 'ఉత్పత్తి / పంట & రకం')}:</span>
                    <p className="font-bold text-slate-900 dark:text-white truncate">{markingSample.sample.productLabel}</p>
                  </div>
                )}
                <div className="col-span-2">
                  <span className="text-[11px] font-black uppercase text-slate-400">{t('Firm / Dealer', 'డీలర్ / సంస్థ')}:</span>
                  <p className="font-bold text-slate-900 dark:text-white truncate">{markingSample.sample.dealerName}</p>
                </div>
              </div>
              <p className="mt-2 text-[11px] text-slate-500 border-t border-slate-200/60 pt-2 dark:border-slate-700/60">
                {markingSample.finding.description}
              </p>
            </div>

            {/* Form fields */}
            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                  {t('Lab Analysis / Test Report No.', 'ల్యాబ్ రిపోర్ట్ / టెస్ట్ నంబర్')}
                </label>
                <input
                  type="text"
                  value={reportRefInput}
                  onChange={(e) => setReportRefInput(e.target.value)}
                  placeholder="e.g. CTL/RPT/2026/042 or Memorandum No."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                    {t('Report Date', 'రిపోర్ట్ తేదీ')}
                  </label>
                  <input
                    type="date"
                    value={reportDateInput}
                    onChange={(e) => setReportDateInput(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                    {t('Finding Classification', 'చట్టబద్ధ వర్గీకరణ')}
                  </label>
                  <div className={`rounded-xl border px-3 py-2 text-xs font-black ${markingSample.finding.badgeCls}`}>
                    {markingSample.finding.label}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                  {t('Non-compliance Remarks / Test Parameters (Optional)', 'రిమార్కులు / విఫలమైన పారామితులు')}
                </label>
                <input
                  type="text"
                  value={reportRemarksInput}
                  onChange={(e) => setReportRemarksInput(e.target.value)}
                  placeholder="e.g. Active ingredient below tolerance, Germination % below minimum standard"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>

            {/* Modal Footer */}
            <div className="mt-5 flex items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setMarkingSample(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {t('Cancel', 'రద్దు చేయండి')}
              </button>
              <button
                type="button"
                disabled={submittingLabReport}
                onClick={() => void handleConfirmNonCompliance()}
                className={`rounded-xl px-4 py-2 text-xs font-black shadow-md transition disabled:opacity-60 ${markingSample.finding.buttonCls}`}
              >
                {submittingLabReport ? (
                  <span className="flex items-center gap-1.5">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    {t('Saving...', 'సేవ్ అవుతోంది...')}
                  </span>
                ) : (
                  <span>
                    {t(`Confirm as ${markingSample.finding.label}`, markingSample.finding.buttonTelugu)}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={
          deleteTarget?.kind === 'order'
            ? t('Delete this order?', 'ఈ ఉత్తర్వును తొలగించాలా?')
            : deleteTarget?.kind === 'inspection'
              ? t('Delete this inspection?', 'ఈ తనిఖీని తొలగించాలా?')
              : t('Delete this sample?', 'ఈ నమూనా తొలగించాలా?')
        }
        message={
          deleteTarget?.kind === 'order'
            ? `${deleteTarget.order.order_number} — ${deleteTarget.order.firm_name}`
            : deleteTarget?.kind === 'inspection'
              ? `${deleteTarget.insp.dealerName} — ${deleteTarget.insp.date}`
              : deleteTarget?.kind === 'sample'
                ? `${deleteTarget.sample.sampleCode} — ${deleteTarget.sample.dealerName}`
                : ''
        }
        confirmLabel={t('Delete Permanently', 'శాశ్వతంగా తొలగించు')}
        cancelLabel={t('Cancel', 'రద్దు చేయండి')}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      {dealer360Name && data && (
        <DealerProfileDrawer dealerName={dealer360Name} data={data} onClose={() => setDealer360Name(null)} />
      )}
    </div>
  );
}
