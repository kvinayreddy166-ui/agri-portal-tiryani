import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { SearchClearButton } from '../../../shared/components/ui/SearchClearButton';
import {
  Activity,
  AlertTriangle,
  Ban,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Database,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FlaskConical,
  Gavel,
  Loader2,
  MapPin,
  PackageX,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { EnforcementTracker } from './EnforcementTracker';
import { OfficerRecordDetailModal } from '../components/OfficerRecordDetailModal';
import { PaginationBar } from '../components/PaginationBar';
import { useAuth } from '../../../shared/context/AuthContext';
import { useLanguage } from '../../../shared/context/LanguageContext';
import { BackButton } from '../../../shared/components/ui/BackButton';
import { ConfirmDialog } from '../../../shared/components/ui/ConfirmDialog';
import { ModulePageHeader } from '../../../shared/components/ui/ModulePageHeader';
import { ToastContainer, useToast } from '../../../shared/components/ui/Toast';
import {
  normalizeDistrictName,
  normalizeMandalName,
  resolveDistrictForMandal,
} from '../../../shared/data/telanganaDistrictMandalData';
import { OfficerCloudSyncService, type UnifiedOfficerRecord } from '../services/officerCloudSyncService';
import { OfficerDocumentArchiveService } from '../services/officerDocumentArchiveService';
import { OfficerReportExportService, type ReportExportOptions } from '../services/officerReportExportService';
import type { OfficerDocumentArchiveRecord } from '../types/officerArchiveTypes';
import {
  deriveRecordsFromArchivedDocuments,
  getDocumentCommodity,
  getLocationCandidates,
  getRecordSavedCategory,
  matchesDivisionFilter,
  matchesLocationFilters,
  parseRecordsHubDate,
} from '../components/Downloads';
import { backfillMissingRecordsFromArchive } from '../services/officerArchiveSyncPipeline';
import {
  getOfficerAccessPolicy,
  resolveDivisionForMandal,
} from '../services/officerJurisdictionService';

interface MandalScorecardRow {
  mandal: string;
  division: string;
  district: string;
  samples: number;
  pendingLab: number;
  stopSales: number;
  seizures: number;
  scnMemos: number;
  inspections: number;
  totalRecords: number;
  archivedDocs: number;
}

const normKey = (v: unknown) =>
  normalizeMandalName(String(v ?? ''))
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

function financialYearLabelFromTime(ts: number): string | null {
  if (!ts) return null;
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = d.getMonth() + 1;
  return m >= 4
    ? `${y}-${String((y + 1) % 100).padStart(2, '0')}`
    : `${y - 1}-${String(y % 100).padStart(2, '0')}`;
}

function extractLocationPair(meta: unknown, location?: string | null): { mandal: string; district: string } {
  const { districts, mandals } = getLocationCandidates(meta, location);
  const rawMandal = normalizeMandalName(mandals[0] || '');
  const rawDistrict = districts[0] ? normalizeDistrictName(districts[0]) : '';
  const district = rawDistrict || (rawMandal ? resolveDistrictForMandal(rawMandal) : '');
  return { mandal: rawMandal || 'Unspecified', district: district || 'Unspecified' };
}

export function SupervisorCommandDashboard() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, isAdminUser, isElevatedOfficerUser, isOfficerUser, officerProfile } = useAuth();
  const { t } = useLanguage();
  const toast = useToast();

  const activeView: 'scorecard' | 'records' | 'tracker' =
    searchParams.get('view') === 'tracker' || Boolean(searchParams.get('tab'))
      ? 'tracker'
      : searchParams.get('view') === 'records'
        ? 'records'
        : 'scorecard';

  const openTrackerTab = (tab: string) => {
    setSearchParams({ view: 'tracker', tab });
  };

  const openRecordsTab = () => {
    setSearchParams({ view: 'records' });
  };

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [backfilling, setBackfilling] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [exportingRecordsExcel, setExportingRecordsExcel] = useState(false);
  const [documents, setDocuments] = useState<OfficerDocumentArchiveRecord[]>([]);
  const [rawRecords, setRawRecords] = useState<UnifiedOfficerRecord[]>([]);
  const [recordSearch, setRecordSearch] = useState('');
  const [recordCategoryFilter, setRecordCategoryFilter] = useState<string>('ALL');
  const [selectedRecord, setSelectedRecord] = useState<UnifiedOfficerRecord | null>(null);
  const [deletingRecordId, setDeletingRecordId] = useState<string | null>(null);
  const [recordToDelete, setRecordToDelete] = useState<UnifiedOfficerRecord | null>(null);
  const [selectedRecordIds, setSelectedRecordIds] = useState<Set<string>>(() => new Set());
  const [bulkDeleteConfirmOpen, setBulkDeleteConfirmOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [scorecardSearch, setScorecardSearch] = useState('');
  const [scorecardPage, setScorecardPage] = useState(1);
  const [scorecardPageSize, setScorecardPageSize] = useState(25);
  const [recordsPage, setRecordsPage] = useState(1);
  const [recordsPageSize, setRecordsPageSize] = useState(25);

  const [districtFilter, setDistrictFilter] = useState<string>('all');
  const [divisionFilter, setDivisionFilter] = useState<string>('all');
  const [mandalFilter, setMandalFilter] = useState<string>('all');
  const [commodityFilter, setCommodityFilter] = useState<'all' | 'fertilizer' | 'pesticide' | 'seed'>('all');
  const [fyFilter, setFyFilter] = useState<string>('all');

  // Designation-based jurisdiction access policy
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

  const effectiveDistrictFilter = accessPolicy.isStatewide
    ? districtFilter
    : accessPolicy.assignedDistrict;
  // DAO/ADA/DNO see all mandals within their assigned district (division dropdown
  // is locked/disabled to show their assigned division without hiding other mandals).
  const effectiveDivisionFilter = accessPolicy.isStatewide ? divisionFilter : 'all';
  const effectiveMandalFilter = accessPolicy.isMandalScoped
    ? accessPolicy.assignedMandal
    : mandalFilter;

  const canAccess = accessPolicy.canAccessCommandCenter;

  const loadData = useCallback(async (isRefresh = false) => {
    if (!canAccess) {
      setDocuments([]);
      setRawRecords([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [docs, recs] = await Promise.all([
        OfficerDocumentArchiveService.fetchOfficerDocuments(),
        OfficerCloudSyncService.fetchAllOfficerRecords(),
      ]);
      setDocuments(docs);
      setRawRecords(recs);
    } catch (err) {
      console.error('Supervisor dashboard load failed:', err);
      toast.showError('Load failed', 'Could not fetch records and documents.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canAccess]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    setScorecardPage(1);
    setRecordsPage(1);
  }, [effectiveDistrictFilter, effectiveDivisionFilter, effectiveMandalFilter, commodityFilter, fyFilter]);

  const allRecords = useMemo(
    () => [...rawRecords, ...deriveRecordsFromArchivedDocuments(documents, rawRecords)],
    [documents, rawRecords]
  );

  const availableFys = useMemo(() => {
    const set = new Set<string>();
    allRecords.forEach((r) => {
      const ts = parseRecordsHubDate(r.recordDate) || parseRecordsHubDate(r.createdAt);
      const fy = financialYearLabelFromTime(ts);
      if (fy) set.add(fy);
    });
    documents.forEach((d) => {
      const ts = parseRecordsHubDate(d.document_date) || parseRecordsHubDate(d.created_at);
      const fy = financialYearLabelFromTime(ts);
      if (fy) set.add(fy);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [allRecords, documents]);

  // Locations actually observed in loaded data — dropdown filters only show
  // districts, divisions, and mandals that have records/documents.
  const locationData = useMemo(() => {
    const districtSet = new Map<string, string>();
    const divisionSet = new Map<string, string>();
    const mandalSet = new Map<string, string>();
    const divisionsByDistrict = new Map<string, Map<string, string>>();
    const mandalsByDistrict = new Map<string, Map<string, string>>();
    const mandalsByDivision = new Map<string, Map<string, string>>();
    const mandalsByDistrictDivision = new Map<string, Map<string, string>>();

    const addToNestedMap = (outer: Map<string, Map<string, string>>, outerKey: string, val: string) => {
      const clean = val.trim();
      if (!outerKey || !clean) return;
      if (!outer.has(outerKey)) outer.set(outerKey, new Map());
      outer.get(outerKey)!.set(normKey(clean), clean);
    };

    const processItem = (meta: unknown, location?: string | null) => {
      const { districts, mandals } = getLocationCandidates(meta, location);
      const rawMandal = normalizeMandalName(mandals[0] || '');
      const rawDistrict = districts[0] ? normalizeDistrictName(districts[0]) : '';
      const district = rawDistrict || (rawMandal ? resolveDistrictForMandal(rawMandal) : '');

      const metaObj = meta && typeof meta === 'object' ? (meta as Record<string, unknown>) : null;
      const explicitDivRaw = String(metaObj?.division || metaObj?.manualDivision || '').trim();
      const explicitDiv =
        explicitDivRaw && !/^others?$/i.test(explicitDivRaw) && !/^unspecified$/i.test(explicitDivRaw)
          ? explicitDivRaw
          : '';
      const division =
        explicitDiv ||
        (rawMandal && district ? resolveDivisionForMandal(district, rawMandal) || '' : '');

      if (district && district !== 'Unspecified') {
        const dKey = normKey(district);
        districtSet.set(dKey, district);

        if (division && division !== 'Unspecified') {
          const divKey = normKey(division);
          divisionSet.set(divKey, division);
          addToNestedMap(divisionsByDistrict, dKey, division);
        }

        if (rawMandal && rawMandal !== 'Unspecified') {
          const mKey = normKey(rawMandal);
          mandalSet.set(mKey, rawMandal);
          addToNestedMap(mandalsByDistrict, dKey, rawMandal);
          if (division && division !== 'Unspecified') {
            const divKey = normKey(division);
            addToNestedMap(mandalsByDivision, divKey, rawMandal);
            addToNestedMap(mandalsByDistrictDivision, `${dKey}::${divKey}`, rawMandal);
          }
        }
      }
    };

    allRecords.forEach((rec) => processItem(rec.details, rec.location));
    documents.forEach((doc) => processItem(doc.metadata_json, null));

    const sortMapValues = (m?: Map<string, string>) =>
      m ? Array.from(m.values()).sort((a, b) => a.localeCompare(b)) : [];

    return {
      districts: sortMapValues(districtSet),
      divisions: sortMapValues(divisionSet),
      mandals: sortMapValues(mandalSet),
      divisionsByDistrict,
      mandalsByDistrict,
      mandalsByDivision,
      mandalsByDistrictDivision,
    };
  }, [allRecords, documents]);

  const availableDistricts = useMemo(() => {
    if (accessPolicy.districtDisabled) {
      return accessPolicy.assignedDistrict ? [accessPolicy.assignedDistrict] : [];
    }
    return locationData.districts;
  }, [accessPolicy.districtDisabled, accessPolicy.assignedDistrict, locationData.districts]);

  const divisionOptions = useMemo(() => {
    if (accessPolicy.divisionDisabled) {
      return accessPolicy.assignedDivision ? [accessPolicy.assignedDivision] : [];
    }
    if (effectiveDistrictFilter !== 'all') {
      const m = locationData.divisionsByDistrict.get(normKey(effectiveDistrictFilter));
      return m ? Array.from(m.values()).sort((a, b) => a.localeCompare(b)) : [];
    }
    return locationData.divisions;
  }, [
    accessPolicy.divisionDisabled,
    accessPolicy.assignedDivision,
    effectiveDistrictFilter,
    locationData.divisions,
    locationData.divisionsByDistrict,
  ]);

  const mandalOptions = useMemo(() => {
    if (accessPolicy.mandalDisabled) {
      return accessPolicy.assignedMandal ? [accessPolicy.assignedMandal] : [];
    }
    if (effectiveDivisionFilter !== 'all') {
      const divKey = normKey(effectiveDivisionFilter);
      const scoped =
        effectiveDistrictFilter !== 'all'
          ? locationData.mandalsByDistrictDivision.get(`${normKey(effectiveDistrictFilter)}::${divKey}`)
          : locationData.mandalsByDivision.get(divKey);
      return scoped ? Array.from(scoped.values()).sort((a, b) => a.localeCompare(b)) : [];
    }
    if (effectiveDistrictFilter !== 'all') {
      const m = locationData.mandalsByDistrict.get(normKey(effectiveDistrictFilter));
      return m ? Array.from(m.values()).sort((a, b) => a.localeCompare(b)) : [];
    }
    return locationData.mandals;
  }, [
    accessPolicy.mandalDisabled,
    accessPolicy.assignedMandal,
    effectiveDistrictFilter,
    effectiveDivisionFilter,
    locationData.mandals,
    locationData.mandalsByDistrict,
    locationData.mandalsByDivision,
    locationData.mandalsByDistrictDivision,
  ]);

  const filteredRecords = useMemo(() => {
    return allRecords.filter((rec) => {
      if (!matchesLocationFilters(rec.details, rec.location, effectiveDistrictFilter, effectiveMandalFilter)) return false;
      if (!matchesDivisionFilter(rec.details, rec.location, effectiveDivisionFilter, effectiveDistrictFilter)) return false;
      if (fyFilter !== 'all') {
        const ts = parseRecordsHubDate(rec.recordDate) || parseRecordsHubDate(rec.createdAt);
        if (financialYearLabelFromTime(ts) !== fyFilter) return false;
      }
      if (commodityFilter !== 'all' && rec.commodity !== commodityFilter) return false;
      return true;
    });
  }, [allRecords, effectiveDistrictFilter, effectiveDivisionFilter, effectiveMandalFilter, fyFilter, commodityFilter]);

  const filteredDocs = useMemo(() => {
    return documents.filter((doc) => {
      if (!matchesLocationFilters(doc.metadata_json, null, effectiveDistrictFilter, effectiveMandalFilter)) return false;
      if (!matchesDivisionFilter(doc.metadata_json, null, effectiveDivisionFilter, effectiveDistrictFilter)) return false;
      if (fyFilter !== 'all') {
        const ts = parseRecordsHubDate(doc.document_date) || parseRecordsHubDate(doc.created_at);
        if (financialYearLabelFromTime(ts) !== fyFilter) return false;
      }
      if (commodityFilter !== 'all') {
        if (doc.document_category !== 'sample') return false;
        if (getDocumentCommodity(doc) !== commodityFilter) return false;
      }
      return true;
    });
  }, [documents, effectiveDistrictFilter, effectiveDivisionFilter, effectiveMandalFilter, fyFilter, commodityFilter]);

  const kpis = useMemo(() => {
    let samples = 0;
    let pendingLab = 0;
    let stopSales = 0;
    let seizures = 0;
    let scnMemos = 0;
    let inspections = 0;
    const dealerEnforcementCounts = new Map<string, { severe: number; total: number }>();

    for (const rec of filteredRecords) {
      const cat = getRecordSavedCategory(rec);
      const dealerKey = normKey(rec.entityName);
      if (dealerKey && dealerKey !== 'na' && dealerKey !== 'unknowndealer' && dealerKey !== 'localdraft') {
        const entry = dealerEnforcementCounts.get(dealerKey) || { severe: 0, total: 0 };
        entry.total += 1;
        if (cat === 'seizures' || cat === 'stop_sales') entry.severe += 1;
        dealerEnforcementCounts.set(dealerKey, entry);
      }

      if (cat === 'sample') {
        samples += 1;
        const labStatus = String((rec.details as Record<string, unknown> | undefined)?.labStatus ?? 'PENDING').toUpperCase();
        if (labStatus === 'PENDING' || labStatus === 'DISPATCHED') pendingLab += 1;
      } else if (cat === 'stop_sales') {
        stopSales += 1;
      } else if (cat === 'seizures') {
        seizures += 1;
      } else if (cat === 'scn_memos') {
        scnMemos += 1;
      } else if (cat === 'inspection') {
        inspections += 1;
      }
    }

    let highRiskDealers = 0;
    dealerEnforcementCounts.forEach((v) => {
      if (v.severe > 0 || v.total >= 2) highRiskDealers += 1;
    });

    const total = filteredRecords.length;
    const syncedCount = filteredRecords.filter((r) => !r.id.startsWith('archive-rec-')).length;
    const syncPct = total > 0 ? Math.round((syncedCount / total) * 100) : 100;

    return {
      total,
      samples,
      pendingLab,
      stopSales,
      seizures,
      scnMemos,
      inspections,
      highRiskDealers,
      archivedDocs: filteredDocs.length,
      unsyncedArchiveRecords: total - syncedCount,
      syncPct,
    };
  }, [filteredRecords, filteredDocs]);

  const scorecardRows = useMemo<MandalScorecardRow[]>(() => {
    const map = new Map<string, MandalScorecardRow>();
    const ensureRow = (mandal: string, district: string) => {
      const division = mandal !== 'Unspecified' ? resolveDivisionForMandal(district, mandal) || '—' : '—';
      const key = `${normKey(district)}::${normKey(mandal)}`;
      let row = map.get(key);
      if (!row) {
        row = {
          mandal,
          division,
          district,
          samples: 0,
          pendingLab: 0,
          stopSales: 0,
          seizures: 0,
          scnMemos: 0,
          inspections: 0,
          totalRecords: 0,
          archivedDocs: 0,
        };
        map.set(key, row);
      }
      return row;
    };

    for (const rec of filteredRecords) {
      const { mandal, district } = extractLocationPair(rec.details, rec.location);
      const row = ensureRow(mandal, district);
      row.totalRecords += 1;
      const cat = getRecordSavedCategory(rec);
      if (cat === 'sample') {
        row.samples += 1;
        const labStatus = String((rec.details as Record<string, unknown> | undefined)?.labStatus ?? 'PENDING').toUpperCase();
        if (labStatus === 'PENDING' || labStatus === 'DISPATCHED') row.pendingLab += 1;
      } else if (cat === 'stop_sales') row.stopSales += 1;
      else if (cat === 'seizures') row.seizures += 1;
      else if (cat === 'scn_memos') row.scnMemos += 1;
      else if (cat === 'inspection') row.inspections += 1;
    }

    for (const doc of filteredDocs) {
      const { mandal, district } = extractLocationPair(doc.metadata_json, null);
      const row = ensureRow(mandal, district);
      row.archivedDocs += 1;
    }

    return Array.from(map.values()).sort((a, b) => b.totalRecords - a.totalRecords || a.mandal.localeCompare(b.mandal));
  }, [filteredRecords, filteredDocs]);

  const attentionItems = useMemo(() => {
    return filteredRecords
      .filter((r) => {
        const cat = getRecordSavedCategory(r);
        if (cat === 'stop_sales' || cat === 'scn_memos') return true;
        if (cat === 'sample') {
          const st = String((r.details as Record<string, unknown> | undefined)?.labStatus ?? 'PENDING').toUpperCase();
          return st === 'PENDING' || st === 'DISPATCHED';
        }
        return false;
      })
      .slice(0, 12);
  }, [filteredRecords]);

  const handleBackfillSync = async () => {
    if (backfilling) return;
    setBackfilling(true);
    try {
      const summary = await backfillMissingRecordsFromArchive({
        documents,
        existingRecords: rawRecords,
        dryRun: false,
      });
      const totalInserted = summary.backfilledSamples + summary.backfilledOrders + summary.backfilledInspections;
      if (totalInserted > 0) {
        toast.showSuccess(
          t('Backfill Complete', 'బ్యాక్‌ఫిల్ పూర్తయింది'),
          t(
            `Synced ${totalInserted} missing record(s) (${summary.backfilledSamples} samples, ${summary.backfilledOrders} orders, ${summary.backfilledInspections} inspections).`,
            `${totalInserted} రికార్డులు సింక్ చేయబడ్డాయి.`
          )
        );
      } else if (summary.errors.length > 0) {
        toast.showWarning(t('Partial Sync', 'పాక్షిక సింక్'), summary.errors.slice(0, 3).join('\n'));
      } else {
        toast.showInfo(t('Already Up to Date', 'అన్నీ సింక్ అయి ఉన్నాయి'), t('All non-covering-letter archived documents are already synced.', 'అన్ని పత్రాలు ఇప్పటికే సింక్ అయ్యాయి.'));
      }
      await loadData(true);
    } finally {
      setBackfilling(false);
    }
  };

  const filteredScorecardRows = useMemo(() => {
    const q = scorecardSearch.trim().toLowerCase();
    if (!q) return scorecardRows;
    return scorecardRows.filter(
      (r) =>
        r.district.toLowerCase().includes(q) ||
        r.division.toLowerCase().includes(q) ||
        r.mandal.toLowerCase().includes(q)
    );
  }, [scorecardRows, scorecardSearch]);

  const handleExportExcel = async () => {
    if (exportingExcel || filteredScorecardRows.length === 0) return;
    setExportingExcel(true);
    try {
      const ExcelJS = (await import('exceljs')).default;
      const workbook = new ExcelJS.Workbook();
      workbook.creator = officerProfile?.full_name || 'AGRONIX Supervisor';
      workbook.created = new Date();

      const sheet = workbook.addWorksheet('Supervisor Scorecard', {
        views: [{ state: 'frozen', ySplit: 8 }],
      });

      const thinBorder = {
        top: { style: 'thin' as const, color: { argb: 'CBD5E1' } },
        left: { style: 'thin' as const, color: { argb: 'CBD5E1' } },
        bottom: { style: 'thin' as const, color: { argb: 'CBD5E1' } },
        right: { style: 'thin' as const, color: { argb: 'CBD5E1' } },
      };

      // Row 1: Department Header
      sheet.mergeCells('A1:K1');
      const r1 = sheet.getCell('A1');
      r1.value = 'AGRONIX · DEPARTMENT OF AGRICULTURE';
      r1.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFF' } };
      r1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '065F46' } };
      r1.alignment = { horizontal: 'center', vertical: 'middle' };
      sheet.getRow(1).height = 28;

      // Row 2: Report Title
      sheet.mergeCells('A2:K2');
      const r2 = sheet.getCell('A2');
      r2.value = 'District / Division / Mandal Supervisor Command Scorecard';
      r2.font = { name: 'Calibri', size: 11, bold: true, color: { argb: '064E3B' } };
      r2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'ECFDF5' } };
      r2.alignment = { horizontal: 'center', vertical: 'middle' };
      sheet.getRow(2).height = 22;

      // Row 3: Active Filters & Metadata Banner
      sheet.mergeCells('A3:K3');
      const filterParts = [
        `District: ${!effectiveDistrictFilter || effectiveDistrictFilter === 'all' ? 'All Districts' : effectiveDistrictFilter}`,
        `Division: ${accessPolicy.divisionDisabled ? (accessPolicy.assignedDivision || 'All Divisions') : (effectiveDivisionFilter === 'all' ? 'All Divisions' : effectiveDivisionFilter)}`,
        `Mandal: ${!effectiveMandalFilter || effectiveMandalFilter === 'all' ? 'All Mandals' : effectiveMandalFilter}`,
        `Commodity: ${commodityFilter === 'all' ? 'All Commodities' : commodityFilter.charAt(0).toUpperCase() + commodityFilter.slice(1)}`,
        `Financial Year: ${fyFilter === 'all' ? 'All Years' : `FY ${fyFilter}`}`,
        `Generated: ${new Date().toLocaleString('en-IN')}`,
        officerProfile?.full_name ? `Officer: ${officerProfile.full_name} (${officerProfile.designation || 'Officer'})` : '',
      ].filter(Boolean);
      const r3 = sheet.getCell('A3');
      r3.value = filterParts.join('  |  ');
      r3.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: '334155' } };
      r3.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'F8FAFC' } };
      r3.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      r3.border = thinBorder;
      sheet.getRow(3).height = 22;

      // Row 5-6: Executive KPI Summary
      const kpiLabels = [
        'Total Records',
        'Active Samples',
        'Pending Lab',
        'Inspections',
        'Stop Sales',
        'Seizures',
        'SCN / Memos',
        'High-Risk Dealers',
        'DB Sync %',
        'Mandals',
        'Archived Docs',
      ];
      const kpiValues = [
        kpis.total,
        kpis.samples,
        kpis.pendingLab,
        kpis.inspections,
        kpis.stopSales,
        kpis.seizures,
        kpis.scnMemos,
        kpis.highRiskDealers,
        `${kpis.syncPct}%`,
        scorecardRows.length,
        kpis.archivedDocs,
      ];
      const kpiLabelRow = sheet.getRow(5);
      const kpiValRow = sheet.getRow(6);
      kpiLabelRow.height = 18;
      kpiValRow.height = 22;
      kpiLabels.forEach((lbl, idx) => {
        const lc = kpiLabelRow.getCell(idx + 1);
        lc.value = lbl;
        lc.font = { name: 'Calibri', size: 9, bold: true, color: { argb: '475569' } };
        lc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'F1F5F9' } };
        lc.alignment = { horizontal: 'center', vertical: 'middle' };
        lc.border = thinBorder;

        const vc = kpiValRow.getCell(idx + 1);
        vc.value = kpiValues[idx];
        vc.font = { name: 'Calibri', size: 11, bold: true, color: { argb: '065F46' } };
        vc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF' } };
        vc.alignment = { horizontal: 'center', vertical: 'middle' };
        vc.border = thinBorder;
      });

      // Row 8: Table Headers
      const headers = [
        'District',
        'Division',
        'Mandal',
        'Samples',
        'Pending Lab',
        'Stop Sales',
        'Seizures',
        'SCN / Memos',
        'Inspections',
        'Total Records',
        'Archived Docs',
      ];
      const headerRow = sheet.getRow(8);
      headerRow.height = 24;
      headers.forEach((h, idx) => {
        const cell = headerRow.getCell(idx + 1);
        cell.value = h;
        cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '047857' } };
        cell.alignment = { horizontal: idx < 3 ? 'left' : 'right', vertical: 'middle' };
        cell.border = thinBorder;
      });

      // Data Rows
      const startDataRow = 9;
      filteredScorecardRows.forEach((row, rIdx) => {
        const excelRow = sheet.getRow(startDataRow + rIdx);
        excelRow.height = 20;
        const vals = [
          row.district,
          row.division,
          row.mandal,
          row.samples,
          row.pendingLab,
          row.stopSales,
          row.seizures,
          row.scnMemos,
          row.inspections,
          row.totalRecords,
          row.archivedDocs,
        ];
        const zebra = rIdx % 2 === 1;
        vals.forEach((v, cIdx) => {
          const cell = excelRow.getCell(cIdx + 1);
          cell.value = v;
          cell.font = {
            name: 'Calibri',
            size: 10,
            bold: cIdx === 2 || cIdx === 9,
            color: { argb: cIdx === 4 && row.pendingLab > 0 ? 'B45309' : '0F172A' },
          };
          if (zebra) {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'F8FAFC' } };
          }
          cell.alignment = { horizontal: cIdx < 3 ? 'left' : 'right', vertical: 'middle' };
          if (cIdx >= 3) cell.numFmt = '#,##0';
          cell.border = thinBorder;
        });
      });

      // Totals Row
      const endDataRow = startDataRow + filteredScorecardRows.length - 1;
      const totalRow = sheet.getRow(endDataRow + 1);
      totalRow.height = 22;
      const colLetters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'];
      headers.forEach((_, cIdx) => {
        const cell = totalRow.getCell(cIdx + 1);
        if (cIdx === 0) {
          cell.value = 'TOTAL';
        } else if (cIdx < 3) {
          cell.value = '';
        } else {
          const col = colLetters[cIdx];
          cell.value = { formula: `SUM(${col}${startDataRow}:${col}${endDataRow})` };
          cell.numFmt = '#,##0';
        }
        cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: '064E3B' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'D1FAE5' } };
        cell.alignment = { horizontal: cIdx < 3 ? 'left' : 'right', vertical: 'middle' };
        cell.border = thinBorder;
      });

      // Column widths
      const widths = [22, 18, 20, 12, 13, 12, 12, 13, 13, 14, 14];
      widths.forEach((w, idx) => {
        sheet.getColumn(idx + 1).width = w;
      });

      // Sheet 2: Follow-Up & Pending Lab Queue
      if (attentionItems.length > 0) {
        const qSheet = workbook.addWorksheet('Follow-Up Queue', {
          views: [{ state: 'frozen', ySplit: 5 }],
        });
        qSheet.mergeCells('A1:F1');
        const qr1 = qSheet.getCell('A1');
        qr1.value = 'AGRONIX — Follow-Up & Pending Lab Queue';
        qr1.font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FFFFFF' } };
        qr1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '065F46' } };
        qr1.alignment = { horizontal: 'center', vertical: 'middle' };
        qSheet.getRow(1).height = 26;

        qSheet.mergeCells('A2:F2');
        const qr2 = qSheet.getCell('A2');
        qr2.value = filterParts.join('  |  ');
        qr2.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: '334155' } };
        qr2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'F8FAFC' } };
        qr2.alignment = { horizontal: 'center', vertical: 'middle' };
        qSheet.getRow(2).height = 20;

        const qHeaders = ['Reference No.', 'Type', 'Firm / Dealer', 'Location', 'Date', 'Status'];
        const qHeaderRow = qSheet.getRow(5);
        qHeaderRow.height = 22;
        qHeaders.forEach((h, idx) => {
          const cell = qHeaderRow.getCell(idx + 1);
          cell.value = h;
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFF' } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '047857' } };
          cell.alignment = { horizontal: 'left', vertical: 'middle' };
          cell.border = thinBorder;
        });

        attentionItems.forEach((item, idx) => {
          const r = qSheet.getRow(6 + idx);
          r.height = 20;
          const statusText =
            String((item.details as Record<string, unknown> | undefined)?.labStatus || '') ||
            item.subType.replace(/_/g, ' ').toUpperCase();
          [item.referenceNumber, item.subType.replace(/_/g, ' ').toUpperCase(), item.entityName, item.location || '—', item.recordDate, statusText].forEach(
            (v, cIdx) => {
              const cell = r.getCell(cIdx + 1);
              cell.value = v;
              cell.font = { name: 'Calibri', size: 10, color: { argb: '0F172A' } };
              cell.border = thinBorder;
            }
          );
        });
        [22, 18, 30, 26, 14, 18].forEach((w, idx) => {
          qSheet.getColumn(idx + 1).width = w;
        });
      }

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const slug = [
        !effectiveDistrictFilter || effectiveDistrictFilter === 'all' ? 'All-Districts' : effectiveDistrictFilter,
        effectiveDivisionFilter === 'all' ? '' : effectiveDivisionFilter,
        !effectiveMandalFilter || effectiveMandalFilter === 'all' ? '' : effectiveMandalFilter,
        commodityFilter === 'all' ? '' : commodityFilter,
        fyFilter === 'all' ? '' : `FY${fyFilter}`,
      ]
        .filter(Boolean)
        .join('-')
        .replace(/[^a-zA-Z0-9_-]+/g, '_');
      a.href = url;
      a.download = `Supervisor-Scorecard-${slug}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      toast.showSuccess(t('Excel Exported', 'ఎక్సెల్ ఎగుమతి అయింది'), `Supervisor-Scorecard-${slug}.xlsx`);
    } catch (err) {
      console.error('Excel export failed:', err);
      toast.showError(t('Export Failed', 'ఎగుమతి విఫలమైంది'), t('Could not generate Excel file.', 'ఎక్సెల్ ఫైల్ రూపొందించలేకపోయాము.'));
    } finally {
      setExportingExcel(false);
    }
  };

  if (!canAccess) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-6">
        <BackButton onClick={() => navigate('/officer-toolkit')} />
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <h2 className="text-lg font-bold">
            {accessPolicy.isAeo
              ? t('Access Restricted', 'యాక్సెస్ పరిమితం చేయబడింది')
              : t('Access Required', 'అనుమతి అవసరం')}
          </h2>
          <p className="mt-1 text-sm">
            {accessPolicy.isAeo
              ? t(
                  'AEO accounts do not have permission to access QC Dashboard or view officer-level analytics.',
                  'AEO ఖాతాలకు క్యూసీ డ్యాష్‌బోర్డ్ మరియు అధికారుల డేటా చూసే అనుమతి లేదు.'
                )
              : t(
                  'This command dashboard is available to Administrators, Elevated Officers, and registered Officers.',
                  'ఈ కమాండ్ డ్యాష్‌బోర్డ్ అడ్మిన్, ఉన్నతాధికారులు మరియు నమోదైన అధికారులకు అందుబాటులో ఉంది.'
                )}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-12">
      <ToastContainer toasts={toast.toasts} removeToast={toast.removeToast} />

      <ModulePageHeader
        icon={Building2}
        title={t('QC Dashboard', 'క్యూసీ డ్యాష్‌బోర్డ్')}
        subtitle={t(
          'District → Division → Mandal compliance scorecard, lab pendency, enforcement queue, and archive sync.',
          'జిల్లా → డివిజన్ → మండల స్థాయి నివేదికలు, ల్యాబ్ పెండింగ్‌లు, ఎన్‌ఫోర్స్‌మెంట్ మరియు ఆర్కైవ్ సింక్.'
        )}
        actions={
          <button
            type="button"
            onClick={() => void loadData(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-xs font-bold text-emerald-800 shadow-xs transition hover:bg-emerald-50 disabled:opacity-50 dark:border-emerald-700 dark:bg-slate-900 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{t('Refresh', 'రిఫ్రెష్')}</span>
          </button>
        }
      />

      {/* Command Center View Tabs */}
      <div className="inline-flex w-full sm:w-auto flex-wrap items-center gap-1.5 rounded-2xl border border-slate-300/80 bg-slate-200/75 p-1.5 shadow-inner dark:border-slate-700 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setSearchParams({})}
          className={`inline-flex flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold transition ${
            activeView === 'scorecard'
              ? 'bg-gradient-to-r from-emerald-700 to-teal-700 text-white shadow-md ring-1 ring-emerald-900/20'
              : 'bg-white/80 text-slate-700 shadow-2xs ring-1 ring-slate-200/80 hover:bg-white hover:text-emerald-800 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700 dark:hover:bg-slate-700'
          }`}
        >
          <Building2 className={`h-4 w-4 ${activeView === 'scorecard' ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'}`} />
          <span>{t('Summary', 'సారాంశం')}</span>
        </button>
        <button
          type="button"
          onClick={openRecordsTab}
          className={`inline-flex flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold transition ${
            activeView === 'records'
              ? 'bg-gradient-to-r from-teal-600 to-teal-700 text-white shadow-md ring-1 ring-teal-900/20'
              : 'bg-white/80 text-slate-700 shadow-2xs ring-1 ring-slate-200/80 hover:bg-white hover:text-teal-800 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700 dark:hover:bg-slate-700'
          }`}
        >
          <Database className={`h-4 w-4 ${activeView === 'records' ? 'text-white' : 'text-teal-600 dark:text-teal-400'}`} />
          <span>{t('Records', 'రికార్డులు')}</span>
          <span
            className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${
              activeView === 'records'
                ? 'bg-white/20 text-white'
                : 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
            }`}
          >
            {filteredRecords.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setSearchParams({ view: 'tracker', tab: searchParams.get('tab') || 'scorecards' })}
          className={`inline-flex flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold transition ${
            activeView === 'tracker'
              ? 'bg-gradient-to-r from-[#B47B11] to-[#8F6113] text-white shadow-md ring-1 ring-[#6D4A12]/30'
              : 'bg-white/80 text-slate-700 shadow-2xs ring-1 ring-slate-200/80 hover:bg-white hover:text-[#7A510A] dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700 dark:hover:bg-slate-700'
          }`}
        >
          <Gavel className={`h-4 w-4 ${activeView === 'tracker' ? 'text-white' : 'text-[#9A670E] dark:text-amber-300'}`} />
          <span>{t('Tracking', 'ట్రాకింగ్')}</span>
        </button>
      </div>

      {/* Shared Modern Filter Bar (applies to Jurisdiction Summary, Records & Enforcement Tracker) */}
      {(() => {
        const activeFilterCount = [
          !accessPolicy.districtDisabled && districtFilter !== 'all',
          !accessPolicy.divisionDisabled && divisionFilter !== 'all',
          !accessPolicy.mandalDisabled && mandalFilter !== 'all',
          commodityFilter !== 'all',
          fyFilter !== 'all',
        ].filter(Boolean).length;
        const pillClass = (isActive: boolean, isDisabled = false) =>
          `rounded-full border px-3 py-1.5 text-xs font-bold outline-none transition ${
            isDisabled
              ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-600 opacity-85 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300'
              : isActive
                ? 'border-emerald-500 bg-emerald-50/80 text-emerald-900 ring-1 ring-emerald-500/30 dark:border-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-200'
                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
          }`;

        return (
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/90 bg-white/95 p-3.5 shadow-xs backdrop-blur-xs dark:border-slate-800 dark:bg-slate-900/95">
            <div className="flex items-center gap-1.5 text-xs font-black text-slate-700 dark:text-slate-200">
              <MapPin className="h-4 w-4 text-emerald-600" />
              <span>{t('Filters', 'ఫిల్టర్లు')}</span>
              {activeFilterCount > 0 && (
                <span className="rounded-full bg-emerald-700 px-1.5 py-0.5 text-[10px] font-black text-white">
                  {activeFilterCount}
                </span>
              )}
            </div>

            <select
              value={accessPolicy.districtDisabled ? accessPolicy.assignedDistrict : districtFilter}
              onChange={(e) => {
                if (accessPolicy.districtDisabled) return;
                setDistrictFilter(e.target.value);
                setDivisionFilter('all');
                setMandalFilter('all');
              }}
              aria-label={t('Filter by district', 'జిల్లా ఫిల్టర్')}
              className={pillClass(accessPolicy.districtDisabled || districtFilter !== 'all', accessPolicy.districtDisabled)}
              disabled={accessPolicy.districtDisabled}
            >
              {accessPolicy.districtDisabled ? (
                <option value={accessPolicy.assignedDistrict}>
                  {accessPolicy.assignedDistrict || t('Assigned District', 'కేటాయించిన జిల్లా')}
                </option>
              ) : (
                <>
                  <option value="all">{t('All Districts', 'అన్ని జిల్లాలు')}</option>
                  {availableDistricts.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </>
              )}
            </select>

            <select
              value={accessPolicy.divisionDisabled ? (accessPolicy.assignedDivision || 'all') : divisionFilter}
              onChange={(e) => {
                if (accessPolicy.divisionDisabled) return;
                setDivisionFilter(e.target.value);
                setMandalFilter('all');
              }}
              aria-label={t('Filter by division', 'డివిజన్ ఫిల్టర్')}
              className={pillClass(accessPolicy.divisionDisabled || divisionFilter !== 'all', accessPolicy.divisionDisabled)}
              disabled={accessPolicy.divisionDisabled}
            >
              {accessPolicy.divisionDisabled ? (
                <option value={accessPolicy.assignedDivision || 'all'}>
                  {accessPolicy.assignedDivision || t('All Divisions (District-wide)', 'అన్ని డివిజన్లు (జిల్లా వ్యాప్తంగా)')}
                </option>
              ) : (
                <>
                  <option value="all">{t('All Divisions', 'అన్ని డివిజన్లు')}</option>
                  {divisionOptions.map((div) => (
                    <option key={div} value={div}>{div}</option>
                  ))}
                </>
              )}
            </select>

            <select
              value={accessPolicy.mandalDisabled ? accessPolicy.assignedMandal : mandalFilter}
              onChange={(e) => {
                if (accessPolicy.mandalDisabled) return;
                setMandalFilter(e.target.value);
              }}
              aria-label={t('Filter by mandal', 'మండలం ఫిల్టర్')}
              className={pillClass(accessPolicy.mandalDisabled || mandalFilter !== 'all', accessPolicy.mandalDisabled)}
              disabled={accessPolicy.mandalDisabled}
            >
              {accessPolicy.mandalDisabled ? (
                <option value={accessPolicy.assignedMandal}>
                  {accessPolicy.assignedMandal || t('Assigned Mandal', 'కేటాయించిన మండలం')}
                </option>
              ) : (
                <>
                  <option value="all">{t('All Mandals', 'అన్ని మండలాలు')}</option>
                  {mandalOptions.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </>
              )}
            </select>

            <select
              value={commodityFilter}
              onChange={(e) => setCommodityFilter(e.target.value as 'all' | 'fertilizer' | 'pesticide' | 'seed')}
              aria-label={t('Filter by commodity', 'వస్తువు ఫిల్టర్')}
              className={pillClass(commodityFilter !== 'all')}
            >
              <option value="all">{t('All Commodities', 'అన్ని వస్తువులు')}</option>
              <option value="fertilizer">{t('Fertilizer', 'ఎరువు')}</option>
              <option value="pesticide">{t('Pesticide', 'పురుగుమందు')}</option>
              <option value="seed">{t('Seed', 'విత్తనం')}</option>
            </select>

            <select
              value={fyFilter}
              onChange={(e) => setFyFilter(e.target.value)}
              aria-label={t('Filter by financial year', 'ఆర్థిక సంవత్సరం ఫిల్టర్')}
              className={pillClass(fyFilter !== 'all')}
            >
              <option value="all">{t('All Years', 'అన్ని సంవత్సరాలు')}</option>
              {availableFys.map((fy) => (
                <option key={fy} value={fy}>FY {fy}</option>
              ))}
            </select>

            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (!accessPolicy.districtDisabled) setDistrictFilter('all');
                  if (!accessPolicy.divisionDisabled) setDivisionFilter('all');
                  if (!accessPolicy.mandalDisabled) setMandalFilter('all');
                  setCommodityFilter('all');
                  setFyFilter('all');
                }}
                className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50/70 px-3 py-1.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
              >
                <RotateCcw className="h-3 w-3" />
                <span>{t('Reset', 'రీసెట్')}</span>
              </button>
            )}
          </div>
        );
      })()}

      {activeView === 'tracker' ? (
        <EnforcementTracker
          embedded
          externalFilters={{
            district: effectiveDistrictFilter,
            division: effectiveDivisionFilter,
            mandal: effectiveMandalFilter,
            commodity: commodityFilter,
            fy: fyFilter,
          }}
        />
      ) : activeView === 'records' ? (
        <div className="space-y-4">
          {/* Records Filter Bar */}
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
            <div className="relative w-full">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={recordSearch}
                onChange={(e) => {
                  setRecordSearch(e.target.value);
                  setRecordsPage(1);
                }}
                placeholder={t('Search ref no., firm or location…', 'రిఫరెన్స్, సంస్థ లేదా ప్రాంతం వెతకండి…')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-8 text-xs font-medium text-slate-800 outline-none placeholder:text-ellipsis focus:border-emerald-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              {recordSearch && (
                <SearchClearButton
                  onClick={() => {
                    setRecordSearch('');
                    setRecordsPage(1);
                  }}
                />
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  ['ALL', t('All', 'అన్నీ')],
                  ['sample', t('Samples', 'శాంపిల్స్')],
                  ['inspection', t('Inspections', 'తనిఖీలు')],
                  ['stop_sales', t('Stop Sales', 'స్టాప్ సేల్స్')],
                  ['seizures', t('Seizures', 'సీజర్స్')],
                  ['scn_memos', t('SCN/Memos', 'షో కాజ్')],
                ] as const
              ).map(([catKey, label]) => (
                <button
                  key={catKey}
                  type="button"
                  onClick={() => {
                    setRecordCategoryFilter(catKey);
                    setRecordsPage(1);
                  }}
                  className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
                    recordCategoryFilter === catKey
                      ? 'bg-emerald-700 text-white'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}

              <button
                type="button"
                disabled={exportingRecordsExcel}
                onClick={async () => {
                  const q = recordSearch.trim().toLowerCase();
                  const recordsToExport = filteredRecords.filter((rec) => {
                    if (recordCategoryFilter !== 'ALL' && getRecordSavedCategory(rec) !== recordCategoryFilter) {
                      return false;
                    }
                    if (!q) return true;
                    const haystack = [
                      rec.referenceNumber,
                      rec.entityName,
                      rec.location,
                      rec.subType,
                      rec.commodity,
                      rec.title,
                    ]
                      .filter(Boolean)
                      .join(' ')
                      .toLowerCase();
                    return haystack.includes(q);
                  });

                  try {
                    setExportingRecordsExcel(true);
                    const options: ReportExportOptions = {
                      activeTab: 'forms',
                      categoryFilter: recordCategoryFilter === 'ALL' ? 'all' : recordCategoryFilter,
                      commodityFilter,
                      searchQuery: recordSearch,
                      officerName: officerProfile?.full_name || user?.email || 'Agricultural Officer',
                      designation: officerProfile?.designation || 'Agricultural Officer',
                      qualification: officerProfile?.qualification,
                      location: officerProfile?.mandal || officerProfile?.district || 'Telangana',
                      district: officerProfile?.district,
                    };
                    const rows = OfficerReportExportService.extractRows(filteredDocs, recordsToExport, options);
                    if (rows.length === 0) {
                      toast.showWarning(
                        t('Nothing to export', 'ఎగుమతి చేయడానికి రికార్డులు లేవు'),
                        t('No records match the current filters.', 'ప్రస్తుత ఫిల్టర్లకు సరిపోలే రికార్డులు లేవు.')
                      );
                      return;
                    }
                    await OfficerReportExportService.exportToExcel(rows, options);
                  } catch (err) {
                    console.error('Failed to export records report:', err);
                    toast.showError(
                      t('Export failed', 'ఎగుమతి విఫలమైంది'),
                      t('Failed to export report. Please try again.', 'నివేదిక ఎగుమతి విఫలమైంది. దయచేసి మళ్ళీ ప్రయత్నించండి.')
                    );
                  } finally {
                    setExportingRecordsExcel(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-green-600 px-3 py-1.5 text-[11px] font-bold text-white shadow-xs transition hover:bg-green-700 disabled:opacity-50"
              >
                {exportingRecordsExcel ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                )}
                <span>{t('Export Excel', 'ఎక్సెల్ ఎగుమతి')}</span>
              </button>
            </div>
          </div>

          {/* Records Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
            {(() => {
              const q = recordSearch.trim().toLowerCase();
              const visibleRecords = filteredRecords.filter((rec) => {
                if (recordCategoryFilter !== 'ALL' && getRecordSavedCategory(rec) !== recordCategoryFilter) {
                  return false;
                }
                if (!q) return true;
                const haystack = [
                  rec.referenceNumber,
                  rec.entityName,
                  rec.location,
                  rec.subType,
                  rec.commodity,
                  rec.title,
                ]
                  .filter(Boolean)
                  .join(' ')
                  .toLowerCase();
                return haystack.includes(q);
              });

              if (visibleRecords.length === 0) {
                return (
                  <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    {t('No matching records found for the current filters.', 'ప్రస్తుత ఫిల్టర్‌లకు సరిపోయే రికార్డులు లేవు.')}
                  </div>
                );
              }

              const totalRecordPages = Math.max(1, Math.ceil(visibleRecords.length / recordsPageSize));
              const safeRecordsPage = Math.min(Math.max(1, recordsPage), totalRecordPages);
              const pagedRecords = visibleRecords.slice(
                (safeRecordsPage - 1) * recordsPageSize,
                safeRecordsPage * recordsPageSize
              );

              const deletableIds = pagedRecords
                .filter((r) => isAdminUser || !r.officerId || r.officerId === user?.id)
                .map((r) => r.id);
              const selectedVisibleCount = deletableIds.filter((id) => selectedRecordIds.has(id)).length;
              const allVisibleSelected = deletableIds.length > 0 && selectedVisibleCount === deletableIds.length;

              return (
                <>
                  {selectedRecordIds.size > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-200 bg-rose-50/70 px-4 py-2.5 text-xs dark:border-rose-900/50 dark:bg-rose-950/30">
                      <span className="font-bold text-rose-900 dark:text-rose-200">
                        {selectedRecordIds.size} {t('record(s) selected', 'రికార్డులు ఎంచుకోబడ్డాయి')}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedRecordIds(new Set())}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          {t('Clear', 'క్లియర్')}
                        </button>
                        <button
                          type="button"
                          disabled={bulkDeleting}
                          onClick={() => setBulkDeleteConfirmOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{t('Delete Selected', 'ఎంచుకున్నవి తొలగించండి')}</span>
                        </button>
                      </div>
                    </div>
                  )}
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-left text-xs dark:divide-slate-800">
                      <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:bg-slate-950/60 dark:text-slate-400">
                        <tr>
                          <th className="w-10 px-3 py-3">
                            <input
                              type="checkbox"
                              checked={allVisibleSelected}
                              disabled={deletableIds.length === 0}
                              onChange={() => {
                                setSelectedRecordIds((prev) => {
                                  const next = new Set(prev);
                                  if (allVisibleSelected) {
                                    deletableIds.forEach((id) => next.delete(id));
                                  } else {
                                    deletableIds.forEach((id) => next.add(id));
                                  }
                                  return next;
                                });
                              }}
                              aria-label={t('Select all visible records', 'కనిపిస్తున్న అన్ని రికార్డులను ఎంచుకోండి')}
                              className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 disabled:opacity-40"
                            />
                          </th>
                          <th className="px-4 py-3">{t('Ref No.', 'రిఫరెన్స్ నం.')}</th>
                          <th className="px-4 py-3">{t('Category / Commodity', 'వర్గం / వస్తువు')}</th>
                          <th className="px-4 py-3">{t('Firm / Dealer', 'సంస్థ / డీలర్')}</th>
                          <th className="px-4 py-3">{t('Location', 'ప్రాంతం')}</th>
                          <th className="px-4 py-3">{t('Date', 'తేదీ')}</th>
                          <th className="px-4 py-3 text-right">{t('Actions', 'చర్యలు')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {pagedRecords.map((rec) => {
                          const cat = getRecordSavedCategory(rec);
                          const isChecked = selectedRecordIds.has(rec.id);
                          const canDeleteRow = isAdminUser || !rec.officerId || rec.officerId === user?.id;
                          return (
                            <tr
                              key={rec.id}
                              className={
                                isChecked
                                  ? 'bg-emerald-50/50 dark:bg-emerald-950/20'
                                  : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                              }
                            >
                              <td className="px-3 py-3">
                                {canDeleteRow && (
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => {
                                    setSelectedRecordIds((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(rec.id)) next.delete(rec.id);
                                      else next.add(rec.id);
                                      return next;
                                    });
                                  }}
                                  aria-label={t('Select record', 'రికార్డును ఎంచుకోండి')}
                                  className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                                />
                                )}
                              </td>
                              <td className="px-4 py-3 font-black text-slate-900 dark:text-white whitespace-nowrap">
                              {rec.referenceNumber || '—'}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                                {cat.replace(/_/g, ' ')}
                              </span>
                              {rec.commodity && (
                                <span className="ml-1.5 text-[11px] font-semibold uppercase text-slate-500">
                                  {rec.commodity}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 font-semibold text-slate-700 dark:text-slate-200 max-w-[220px] truncate">
                              {rec.entityName || '—'}
                            </td>
                            <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                              {rec.location || '—'}
                            </td>
                            <td className="px-4 py-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                              {rec.recordDate || '—'}
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setSelectedRecord(rec)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 p-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 sm:px-2.5 sm:py-1.5"
                                  title={t('View details', 'వివరాలు చూడండి')}
                                  aria-label={t('View details', 'వివరాలు చూడండి')}
                                >
                                  <Eye className="h-5 w-5 shrink-0 sm:h-4 sm:w-4" />
                                  <span className="hidden sm:inline">{t('View', 'చూడండి')}</span>
                                </button>
                                {canDeleteRow && (
                                <button
                                  type="button"
                                  disabled={deletingRecordId === rec.id}
                                  onClick={() => setRecordToDelete(rec)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 p-1.5 text-[11px] font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-900/60 dark:text-rose-400 sm:px-2.5 sm:py-1.5"
                                  title={t('Delete record', 'రికార్డును తొలగించండి')}
                                >
                                  {deletingRecordId === rec.id ? (
                                    <Loader2 className="h-5 w-5 shrink-0 animate-spin sm:h-4 sm:w-4" />
                                  ) : (
                                    <Trash2 className="h-5 w-5 shrink-0 sm:h-4 sm:w-4" />
                                  )}
                                </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <PaginationBar
                  totalItems={visibleRecords.length}
                  page={safeRecordsPage}
                  pageSize={recordsPageSize}
                  onPageChange={setRecordsPage}
                  onPageSizeChange={(size) => {
                    setRecordsPageSize(size);
                    setRecordsPage(1);
                  }}
                />
                </>
              );
            })()}
          </div>
        </div>
      ) : (
      <>

      {/* KPI Strip (merged with Enforcement at a Glance cards) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
        <button
          type="button"
          onClick={openRecordsTab}
          className="text-left rounded-2xl border border-slate-200 bg-white p-3.5 transition hover:border-emerald-300 hover:shadow-xs dark:border-slate-800 dark:bg-slate-900 dark:hover:border-emerald-700"
        >
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
            <span>{t('Total Records', 'మొత్తం రికార్డులు')}</span>
            <Activity className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white">{kpis.total}</div>
        </button>

        <button
          type="button"
          onClick={() => openTrackerTab('samples')}
          className="text-left rounded-2xl border border-slate-200 bg-white p-3.5 transition hover:border-sky-300 hover:shadow-xs dark:border-slate-800 dark:bg-slate-900 dark:hover:border-sky-700"
        >
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
            <span>{t('Samples', 'నమూనాలు')}</span>
            <FlaskConical className="h-4 w-4 text-sky-600" />
          </div>
          <div className="mt-2 text-2xl font-black text-sky-700 dark:text-sky-300">{kpis.samples}</div>
          <div className="mt-1 text-[10px] font-semibold text-amber-600">{kpis.pendingLab} {t('pending lab', 'ల్యాబ్ పెండింగ్')}</div>
        </button>

        <button
          type="button"
          onClick={() => openTrackerTab('inspections')}
          className="text-left rounded-2xl border border-slate-200 bg-white p-3.5 transition hover:border-teal-300 hover:shadow-xs dark:border-slate-800 dark:bg-slate-900 dark:hover:border-teal-700"
        >
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
            <span>{t('Inspections', 'తనిఖీలు')}</span>
            <ClipboardCheck className="h-4 w-4 text-teal-600" />
          </div>
          <div className="mt-2 text-2xl font-black text-teal-700 dark:text-teal-300">{kpis.inspections}</div>
        </button>

        <button
          type="button"
          onClick={() => openTrackerTab('stop_sale')}
          className="text-left rounded-2xl border border-slate-200 bg-white p-3.5 transition hover:border-violet-300 hover:shadow-xs dark:border-slate-800 dark:bg-slate-900 dark:hover:border-violet-700"
        >
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
            <span>{t('Stop Sales', 'స్టాప్ సేల్స్')}</span>
            <Ban className="h-4 w-4 text-violet-600" />
          </div>
          <div className="mt-2 text-2xl font-black text-violet-700 dark:text-violet-300">{kpis.stopSales}</div>
        </button>

        <button
          type="button"
          onClick={() => openTrackerTab('seizure')}
          className="text-left rounded-2xl border border-slate-200 bg-white p-3.5 transition hover:border-orange-300 hover:shadow-xs dark:border-slate-800 dark:bg-slate-900 dark:hover:border-orange-700"
        >
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
            <span>{t('Seizures', 'జబ్తులు')}</span>
            <PackageX className="h-4 w-4 text-orange-600" />
          </div>
          <div className="mt-2 text-2xl font-black text-orange-700 dark:text-orange-300">{kpis.seizures}</div>
        </button>

        <button
          type="button"
          onClick={() => openTrackerTab('scn')}
          className="text-left rounded-2xl border border-slate-200 bg-white p-3.5 transition hover:border-rose-300 hover:shadow-xs dark:border-slate-800 dark:bg-slate-900 dark:hover:border-rose-700"
        >
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
            <span>{t('SCN / Memos', 'షోకాజ్ నోటీసులు')}</span>
            <ShieldAlert className="h-4 w-4 text-rose-600" />
          </div>
          <div className="mt-2 text-2xl font-black text-rose-700 dark:text-rose-300">{kpis.scnMemos}</div>
        </button>

        <button
          type="button"
          onClick={() => openTrackerTab('scorecards')}
          className="text-left rounded-2xl border border-slate-200 bg-white p-3.5 transition hover:border-amber-300 hover:shadow-xs dark:border-slate-800 dark:bg-slate-900 dark:hover:border-amber-700"
        >
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
            <span>{t('High-Risk Dealers', 'అధిక ప్రమాద డీలర్లు')}</span>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-black text-amber-700 dark:text-amber-300">{kpis.highRiskDealers}</div>
        </button>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 dark:border-emerald-800/60 dark:bg-emerald-950/30">
          <div className="flex items-center justify-between text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
            <span>{t('DB Sync', 'DB సింక్')}</span>
            <Database className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-black text-emerald-900 dark:text-emerald-200">{kpis.syncPct}%</div>
          <div className="mt-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
            {kpis.unsyncedArchiveRecords > 0
              ? `${kpis.unsyncedArchiveRecords} ${t('to backfill', 'సింక్ కావాలి')}`
              : t('All synced', 'అన్నీ సింక్')}
          </div>
        </div>
      </div>

      {/* Backfill & Auto-Sync Pipeline Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start gap-3">
          {kpis.unsyncedArchiveRecords > 0 ? (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          )}
          <div>
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              {t('Documents ↔ Records Auto-Sync & Backfill Pipeline', 'పత్రాలు ↔ రికార్డుల ఆటో-సింక్ & బ్యాక్‌ఫిల్')}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openRecordsTab}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>{t('Open Records', 'రికార్డులు చూడండి')}</span>
          </button>
          {isAdminUser && (
          <button
            type="button"
            onClick={() => void handleBackfillSync()}
            disabled={backfilling || loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-800 disabled:opacity-50"
          >
            {backfilling ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            <span>{t('Backfill Missing Records', 'మిగిలిన రికార్డులను సింక్ చేయండి')}</span>
          </button>
          )}
        </div>
      </div>

      {/* Mandal Scorecard Table (Compact) */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="space-y-2.5 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-black uppercase tracking-wide text-slate-900 dark:text-white">
              {t('District / Division / Mandal Summary', 'జిల్లా / డివిజన్ / మండల సారాంశం')}
            </h2>
            <div className="flex items-center gap-3">
              <span className="text-[11px] font-bold text-slate-500">{filteredScorecardRows.length} {t('mandals', 'మండలాలు')}</span>
              <button
                type="button"
                onClick={() => void handleExportExcel()}
                disabled={filteredScorecardRows.length === 0 || exportingExcel}
                className="inline-flex items-center gap-1.5 rounded-xl bg-green-600 px-3 py-1.5 text-[11px] font-bold text-white shadow-xs transition hover:bg-green-700 disabled:opacity-40"
              >
                {exportingExcel ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                )}
                <span>{t('Export Excel', 'ఎక్సెల్ ఎగుమతి')}</span>
              </button>
            </div>
          </div>

          <div className="relative w-full">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={scorecardSearch}
              onChange={(e) => {
                setScorecardSearch(e.target.value);
                setScorecardPage(1);
              }}
              placeholder={t('Search district, division, mandal…', 'జిల్లా, డివిజన్, మండలం వెతకండి…')}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-8 text-xs font-medium text-slate-800 outline-none focus:border-emerald-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            {scorecardSearch && (
              <SearchClearButton
                onClick={() => {
                  setScorecardSearch('');
                  setScorecardPage(1);
                }}
              />
            )}
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
            <span>{t('Loading summary...', 'సారాంశం లోడ్ అవుతోంది...')}</span>
          </div>
        ) : filteredScorecardRows.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">
            {t('No records match the selected jurisdiction filters.', 'ఎంచుకున్న పరిధి ఫిల్టర్లకు రికార్డులు లేవు.')}
          </div>
        ) : (
          <>
          <div className="overflow-x-auto">
            <table className="w-full whitespace-nowrap text-left text-[11px]">
              <thead className="bg-slate-50 text-[10px] font-black uppercase tracking-wider text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="px-2.5 py-2">{t('District', 'జిల్లా')}</th>
                  <th className="px-2.5 py-2">{t('Division', 'డివిజన్')}</th>
                  <th className="px-2.5 py-2">{t('Mandal', 'మండలం')}</th>
                  <th className="px-2 py-2 text-right">{t('Samples', 'నమూనాలు')}</th>
                  <th className="px-2 py-2 text-right">{t('Pending', 'పెండింగ్')}</th>
                  <th className="px-2 py-2 text-right">{t('Stop Sale', 'స్టాప్ సేల్')}</th>
                  <th className="px-2 py-2 text-right">{t('Seizures', 'జబ్తులు')}</th>
                  <th className="px-2 py-2 text-right">SCN</th>
                  <th className="px-2 py-2 text-right">{t('Insp.', 'తనిఖీలు')}</th>
                  <th className="px-2 py-2 text-right">{t('Total', 'మొత్తం')}</th>
                  <th className="px-2 py-2 text-right">{t('Docs', 'పత్రాలు')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(() => {
                  const totalScorecardPages = Math.max(1, Math.ceil(filteredScorecardRows.length / scorecardPageSize));
                  const safeScorecardPage = Math.min(Math.max(1, scorecardPage), totalScorecardPages);
                  const pagedScorecardRows = filteredScorecardRows.slice(
                    (safeScorecardPage - 1) * scorecardPageSize,
                    safeScorecardPage * scorecardPageSize
                  );
                  return pagedScorecardRows.map((row) => (
                  <tr
                    key={`${row.district}-${row.mandal}`}
                    onClick={() => {
                      if (!accessPolicy.districtDisabled && row.district !== 'Unspecified') setDistrictFilter(row.district);
                      if (!accessPolicy.divisionDisabled && row.division !== '—') setDivisionFilter(row.division);
                      if (!accessPolicy.mandalDisabled && row.mandal !== 'Unspecified') setMandalFilter(row.mandal);
                      setScorecardPage(1);
                    }}
                    className="cursor-pointer transition hover:bg-emerald-50/50 dark:hover:bg-emerald-950/20"
                  >
                    <td className="px-2.5 py-1.5 text-slate-600 dark:text-slate-300">{row.district}</td>
                    <td className="px-2.5 py-1.5 text-slate-600 dark:text-slate-300">{row.division}</td>
                    <td className="px-2.5 py-1.5 font-bold text-slate-900 dark:text-white">{row.mandal}</td>
                    <td className="px-2.5 py-1.5 text-right tabular-nums font-semibold">{row.samples}</td>
                    <td className="px-2.5 py-1.5 text-right tabular-nums font-semibold text-amber-600">{row.pendingLab}</td>
                    <td className="px-2.5 py-1.5 text-right tabular-nums font-semibold">{row.stopSales}</td>
                    <td className="px-2.5 py-1.5 text-right tabular-nums font-semibold">{row.seizures}</td>
                    <td className="px-2.5 py-1.5 text-right tabular-nums font-semibold">{row.scnMemos}</td>
                    <td className="px-2.5 py-1.5 text-right tabular-nums font-semibold">{row.inspections}</td>
                    <td className="px-2.5 py-1.5 text-right tabular-nums font-black text-emerald-700 dark:text-emerald-400">{row.totalRecords}</td>
                    <td className="px-2.5 py-1.5 text-right tabular-nums text-slate-500">{row.archivedDocs}</td>
                  </tr>
                  ));
                })()}
              </tbody>
              <tfoot className="border-t border-slate-200 bg-emerald-50/60 font-black text-emerald-900 dark:border-slate-700 dark:bg-emerald-950/30 dark:text-emerald-200">
                {(() => {
                  const totals = filteredScorecardRows.reduce(
                    (acc, r) => ({
                      samples: acc.samples + r.samples,
                      pendingLab: acc.pendingLab + r.pendingLab,
                      stopSales: acc.stopSales + r.stopSales,
                      seizures: acc.seizures + r.seizures,
                      scnMemos: acc.scnMemos + r.scnMemos,
                      inspections: acc.inspections + r.inspections,
                      total: acc.total + r.totalRecords,
                      archivedDocs: acc.archivedDocs + r.archivedDocs,
                    }),
                    { samples: 0, pendingLab: 0, stopSales: 0, seizures: 0, scnMemos: 0, inspections: 0, total: 0, archivedDocs: 0 }
                  );
                  return (
                <tr>
                  <td colSpan={3} className="px-2.5 py-1.5 uppercase tracking-wider text-[10px]">
                    {t('Total', 'మొత్తం')}
                  </td>
                  <td className="px-2.5 py-1.5 text-right tabular-nums">{totals.samples}</td>
                  <td className="px-2.5 py-1.5 text-right tabular-nums text-amber-600">{totals.pendingLab}</td>
                  <td className="px-2.5 py-1.5 text-right tabular-nums">{totals.stopSales}</td>
                  <td className="px-2.5 py-1.5 text-right tabular-nums">{totals.seizures}</td>
                  <td className="px-2.5 py-1.5 text-right tabular-nums">{totals.scnMemos}</td>
                  <td className="px-2.5 py-1.5 text-right tabular-nums">{totals.inspections}</td>
                  <td className="px-2.5 py-1.5 text-right tabular-nums">{totals.total}</td>
                  <td className="px-2.5 py-1.5 text-right tabular-nums">{totals.archivedDocs}</td>
                </tr>
                  );
                })()}
              </tfoot>
            </table>
          </div>
          <PaginationBar
            totalItems={filteredScorecardRows.length}
            page={scorecardPage}
            pageSize={scorecardPageSize}
            onPageChange={setScorecardPage}
            onPageSizeChange={(size) => {
              setScorecardPageSize(size);
              setScorecardPage(1);
            }}
          />
          </>
        )}
      </div>

      {/* Attention Queue */}
      {attentionItems.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-black text-slate-900 dark:text-white">
              {t('Follow-Up & Pending Lab Queue', 'ఫాలో-అప్ & ల్యాబ్ పెండింగ్ జాబితా')}
            </h2>
            <button
              type="button"
              onClick={() => openTrackerTab('scorecards')}
              className="text-xs font-bold text-emerald-700 hover:underline dark:text-emerald-400"
            >
              {t('Open Enforcement Tracker', 'ఎన్‌ఫోర్స్‌మెంట్ ట్రాకర్ తెరవండి')} →
            </button>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {attentionItems.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/40"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-black text-slate-900 dark:text-white truncate">{item.referenceNumber}</span>
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                    {item.subType.replace(/_/g, ' ').toUpperCase()}
                  </span>
                </div>
                <div className="mt-1 truncate font-semibold text-slate-700 dark:text-slate-200">{item.entityName}</div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                  <span>{item.location || '—'}</span>
                  <span>{item.recordDate}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      </>
      )}

      <OfficerRecordDetailModal
        record={selectedRecord}
        onClose={() => setSelectedRecord(null)}
      />

      <ConfirmDialog
        open={Boolean(recordToDelete)}
        title={t('Delete Record?', 'రికార్డును తొలగించాలా?')}
        message={t(
          `Are you sure you want to delete ${recordToDelete?.referenceNumber || 'this record'}? This action cannot be undone.`,
          `మీరు ఖచ్చితంగా ${recordToDelete?.referenceNumber || 'ఈ రికార్డును'} తొలగించాలనుకుంటున్నారా? ఈ చర్యను రద్దు చేయలేరు.`
        )}
        confirmLabel={
          deletingRecordId && recordToDelete && deletingRecordId === recordToDelete.id
            ? t('Deleting…', 'తొలగిస్తోంది…')
            : t('Delete Permanently', 'శాశ్వతంగా తొలగించు')
        }
        cancelLabel={t('Cancel', 'రద్దు')}
        onConfirm={async () => {
          if (!recordToDelete || deletingRecordId) return;
          const target = recordToDelete;
          setDeletingRecordId(target.id);
          try {
            if (target.id.startsWith('archive-rec-')) {
              const docId = target.id.replace('archive-rec-', '');
              const archivedDoc = documents.find((d) => d.id === docId);
              if (archivedDoc) {
                await OfficerDocumentArchiveService.deleteDocument(
                  archivedDoc.id,
                  archivedDoc.object_key
                );
              }
            } else {
              await OfficerCloudSyncService.deleteRecord(target);
            }
            setRecordToDelete(null);
            toast.showSuccess(t('Record deleted', 'రికార్డు తొలగించబడింది'));
            await loadData(true);
          } catch (err) {
            toast.showError(
              t('Delete failed', 'తొలగింపు విఫలమైంది'),
              err instanceof Error ? err.message : 'Failed to delete record'
            );
          } finally {
            setDeletingRecordId(null);
          }
        }}
        onCancel={() => {
          if (!deletingRecordId) setRecordToDelete(null);
        }}
      />

      <ConfirmDialog
        open={bulkDeleteConfirmOpen}
        title={t('Delete Selected Records', 'ఎంచుకున్న రికార్డులను తొలగించండి')}
        message={t(
          `${selectedRecordIds.size} item(s) will be permanently deleted, including cloud copies and attachments. This cannot be undone.`,
          `${selectedRecordIds.size} అంశాలు, క్లౌడ్ కాపీలు & అటాచ్‌మెంట్‌లతో శాశ్వతంగా తొలగించబడతాయి. ఈ చర్యను రద్దు చేయలేరు.`
        )}
        confirmLabel={t('Delete All', 'అన్నీ తొలగించండి')}
        cancelLabel={t('Cancel', 'రద్దు')}
        onConfirm={async () => {
          if (bulkDeleting || selectedRecordIds.size === 0) return;
          setBulkDeleting(true);
          const targets = filteredRecords.filter((r) => selectedRecordIds.has(r.id));
          let deleted = 0;
          let failed = 0;
          for (const rec of targets) {
            try {
              if (rec.id.startsWith('archive-rec-')) {
                const docId = rec.id.slice('archive-rec-'.length);
                const archivedDoc = documents.find((d) => d.id === docId);
                if (archivedDoc) {
                  const ok = await OfficerDocumentArchiveService.deleteDocument(
                    archivedDoc.id,
                    archivedDoc.object_key,
                    archivedDoc.original_sha256 || archivedDoc.content_hash
                  );
                  if (ok === false) {
                    failed += 1;
                    continue;
                  }
                }
                deleted += 1;
              } else {
                const ok = await OfficerCloudSyncService.deleteRecord(rec);
                if (ok === false) {
                  failed += 1;
                  continue;
                }
                deleted += 1;
              }
            } catch {
              failed += 1;
            }
          }
          setSelectedRecordIds(new Set());
          setBulkDeleteConfirmOpen(false);
          setBulkDeleting(false);
          if (deleted > 0) {
            toast.showSuccess(
              t('Deleted', 'తొలగించబడింది'),
              t(
                `${deleted} item(s) permanently deleted.${failed > 0 ? ` ${failed} could not be deleted.` : ''}`,
                `${deleted} అంశాలు శాశ్వతంగా తొలగించబడ్డాయి.${failed > 0 ? ` ${failed} తొలగించలేకపోయాము.` : ''}`
              )
            );
            await loadData(true);
          } else if (failed > 0) {
            toast.showError(
              t('Delete failed', 'తొలగింపు విఫలమైంది'),
              t('Could not delete selected records.', 'ఎంచుకున్న రికార్డులను తొలగించలేకపోయాము.')
            );
          }
        }}
        onCancel={() => {
          if (!bulkDeleting) setBulkDeleteConfirmOpen(false);
        }}
      />
    </div>
  );
}

export default SupervisorCommandDashboard;
