import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Download,
  Eye,
  FileSpreadsheet,
  RefreshCw,
  Search,
  Upload,
  X,
  MessageSquare,
  Phone,
  PhoneCall,
  Save,
} from 'lucide-react';
import { supabase } from '../../../shared/lib/supabase';
import { addSummarySheet, addTableSheet, createExcelWorkbook, saveStyledWorkbook, type ExcelCellValue } from '../../../shared/utils/styledExcel';
import { LanguageToggle } from '../../../shared/components/ui/LanguageToggle';
import { useAuth } from '../../../shared/context/AuthContext';
import {
  FarmerImportRow,
  farmerIdentityKey,
  farmerTemplateRows,
  normalizeCode,
  normalizeDigits,
  parseFarmerWorkbook,
  searchableText,
} from '../lib/farmerImport';
import { ToastContainer, useToast } from '../../../shared/components/ui/Toast';
import { useConfirmDialog } from '../../../shared/components/ui/useConfirmDialog';
import { SearchClearButton } from '../../../shared/components/ui/SearchClearButton';

type FarmerRow = Partial<FarmerImportRow> & {
  id?: string;
  s_no: number;
  farmer_name_english: string;
  farmer_name_telugu: string;
  father_or_husband_name_english: string;
  father_or_husband_name_telugu: string;
  aadhaar_no: string;
  ppb_no: string;
  survey_no: string;
  extent: number;
  crop: string;
  village_english: string;
  village_telugu: string;
  phone_number: string;
  remarks?: string;
  created_at?: string;
  updated_at?: string;
};

type FarmerGroup = {
  key: string;
  identityKey: string;
  surveyNo: string;
  farmerNameEnglish: string;
  farmerNameTelugu: string;
  fatherEnglish: string;
  fatherTelugu: string;
  villageEnglish: string;
  villageTelugu: string;
  phoneNumber: string;
  aadhaarNo: string;
  aadhaarLast4: string;
  ppbNo: string;
  remarks: string;
  rows: FarmerRow[];
  cropRows: { crop: string; extent: number }[];
  totalExtent: number;
};

const PAGE_SIZE = 50;
const ANALYTICS_BATCH_SIZE = 1000;
const ANALYTICS_MAX_ROWS = 25000;
const UREA_BAG_WEIGHT_MT = 0.045;
const LazySimpleBarChart = lazy(() =>
  import('../../../shared/components/charts/SimpleBarChart').then((module) => ({ default: module.SimpleBarChart }))
);

const emptyStateText = 'No farmer records found. Try name, phone number, PPB or village.';
let localFarmerSeedCache: FarmerRow[] | null = null;
let localFilterOptionsCache: FarmerFilterOptions | null = null;
type IdleWorkId = number | ReturnType<typeof globalThis.setTimeout>;

function scheduleIdleWork(callback: () => void, timeout = 1200): IdleWorkId {
  if (typeof window === 'undefined') return 0;
  if ('requestIdleCallback' in window) {
    return window.requestIdleCallback(callback, { timeout });
  }
  return globalThis.setTimeout(callback, Math.min(timeout, 250));
}

function cancelIdleWork(id: IdleWorkId) {
  if (typeof window === 'undefined' || !id) return;
  if ('cancelIdleCallback' in window && typeof id === 'number') {
    window.cancelIdleCallback(id);
    return;
  }
  globalThis.clearTimeout(id);
}

function WhatsAppIcon({ className = '' }: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={className} fill="currentColor">
      <path d="M16.03 3.2A12.73 12.73 0 0 0 5.11 22.5L3.7 28.8l6.45-1.52a12.74 12.74 0 1 0 5.88-24.08Zm0 2.34a10.4 10.4 0 1 1-5.08 19.47l-.4-.23-3.9.92.86-3.8-.25-.41A10.39 10.39 0 0 1 16.03 5.54Zm-4.3 5.12c-.22 0-.58.08-.88.42-.3.33-1.16 1.13-1.16 2.76 0 1.62 1.18 3.19 1.34 3.41.17.22 2.28 3.65 5.63 4.97 2.78 1.09 3.35.87 3.95.81.6-.05 1.95-.79 2.22-1.56.28-.77.28-1.43.2-1.57-.08-.14-.3-.22-.63-.39-.33-.16-1.95-.96-2.25-1.07-.3-.11-.52-.17-.74.16-.22.33-.85 1.07-1.04 1.29-.19.22-.38.25-.71.08-.33-.16-1.39-.51-2.64-1.63-.98-.87-1.64-1.95-1.83-2.28-.19-.33-.02-.51.14-.67.15-.15.33-.38.49-.57.16-.19.22-.33.33-.55.11-.22.06-.41-.03-.57-.08-.17-.74-1.79-1.02-2.45-.27-.64-.54-.55-.74-.56h-.64Z" />
    </svg>
  );
}

function MultiSelectFilter({
  allLabel,
  options,
  selected,
  onChange,
  renderLabel,
}: {
  allLabel: string;
  options: string[];
  selected: string[];
  onChange: (values: string[]) => void;
  renderLabel: (value: string) => string;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const toggle = (value: string) => {
    onChange(selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value]);
  };

  const display = selected.length === 0
    ? allLabel
    : selected.length === 1
      ? renderLabel(selected[0])
      : `${selected.length} selected`;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="filter-select flex w-full items-center justify-between gap-2 text-left"
      >
        <span className="truncate">{display}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="absolute z-30 mt-1 max-h-64 w-full min-w-[12rem] overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => onChange([])}
            className={`flex w-full items-center rounded-lg px-2 py-1.5 text-left text-xs font-black ${selected.length === 0 ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800'}`}
          >
            {allLabel}
          </button>
          {options.map((option) => {
            const checked = selected.includes(option);
            return (
              <label
                key={option}
                className={`flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-bold ${checked ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200' : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800'}`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggle(option)}
                  className="h-3.5 w-3.5 shrink-0 accent-emerald-600"
                />
                <span className="truncate">{renderLabel(option)}</span>
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ExportMenu({ onExportExcel, showTelugu }: { onExportExcel: () => void; showTelugu: boolean }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex h-10 items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 text-white shadow-sm transition hover:bg-emerald-800 active:scale-[0.98]"
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <FileSpreadsheet className="h-4 w-4" />
        <span className="text-xs font-black">{uiLabel('Export', showTelugu)}</span>
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-1 w-44 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onExportExcel();
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-xs font-black text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <FileSpreadsheet className="h-4 w-4" />
            {uiLabel('Excel (.xlsx)', showTelugu)}
          </button>
        </div>
      )}
    </div>
  );
}

export function FarmerDatabase() {
  const { isAdminUser, user } = useAuth();
  const toast = useToast();
  const { askConfirm, confirmDialog } = useConfirmDialog();
  const [rows, setRows] = useState<FarmerRow[]>([]);
  const [analyticsRows, setAnalyticsRows] = useState<FarmerRow[]>([]);
  const [filterOptions, setFilterOptions] = useState<FarmerFilterOptions | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [totalRecords, setTotalRecords] = useState(0);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [villageFilters, setVillageFilters] = useState<string[]>([]);
  const [cropFilters, setCropFilters] = useState<string[]>([]);
  const [surveyFilter, setSurveyFilter] = useState('');
  const [showTelugu, setShowTelugu] = useState(false);
  const [selected, setSelected] = useState<FarmerGroup | null>(null);
  const [previewRows, setPreviewRows] = useState<FarmerImportRow[]>([]);
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editRemarks, setEditRemarks] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(searchInput.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let active = true;
    const idleId = scheduleIdleWork(() => {
      loadLocalFilterOptions()
        .then((options) => {
          if (active) setFilterOptions(options);
        })
        .catch(() => {
          if (active) setFilterOptions({ villages: [], crops: [] });
        });
    }, 1800);
    return () => {
      active = false;
      cancelIdleWork(idleId);
    };
  }, []);

  const loadRows = useCallback(async () => {
    setLoading(true);
    try {
      let query = supabase
        .from('farmer_database')
        .select(farmerSelectColumns(true, true), { count: 'exact' })
        .order('village_english')
        .order('farmer_name_english')
        .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);

      query = applyFarmerSearch(query, debouncedSearch);
      if (villageFilters.length) query = query.in('village_english', villageFilters);
      if (cropFilters.length) query = query.in('crop', cropFilters);
      if (surveyFilter.trim()) query = query.ilike('survey_no', `%${normalizeCode(surveyFilter)}%`);

      let { data, error, count } = await query;
      if (error && isMissingColumnError(error)) {
        query = supabase
          .from('farmer_database')
          .select(farmerSelectColumns(true, false), { count: 'exact' })
          .order('village_english')
          .order('farmer_name_english')
          .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
        query = applyFarmerSearch(query, debouncedSearch);
        if (villageFilters.length) query = query.in('village_english', villageFilters);
        if (cropFilters.length) query = query.in('crop', cropFilters);
        if (surveyFilter.trim()) query = query.ilike('survey_no', `%${normalizeCode(surveyFilter)}%`);
        const fallback = await query;
        data = fallback.data;
        error = fallback.error;
        count = fallback.count;
      }
      if (error) throw error;
      let nextRows = (data || []) as unknown as FarmerRow[];
      if (!nextRows.length) {
        const localRows = await loadLocalFarmerSeed();
        const localFiltered = filterLocalFarmerRows(localRows, {
          search: debouncedSearch,
          villages: villageFilters,
          crops: cropFilters,
          survey: surveyFilter,
        });
        nextRows = localFiltered.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);
        setTotalRecords(localFiltered.length);
        setHasMore(localFiltered.length > (page + 1) * PAGE_SIZE);
      } else {
        if (showTelugu) {
          const localRows = await loadLocalFarmerSeed();
          nextRows = enrichRowsWithLocalTelugu(nextRows, localRows);
        }
        const nextTotal = count ?? (page * PAGE_SIZE) + nextRows.length;
        setTotalRecords(nextTotal);
        setHasMore(count == null ? nextRows.length === PAGE_SIZE : nextTotal > (page + 1) * PAGE_SIZE);
      }
      setRows(nextRows);
    } catch (error) {
      console.error('Farmer database search failed:', error);
      const localRows = await loadLocalFarmerSeed();
      const localFiltered = filterLocalFarmerRows(localRows, {
        search: debouncedSearch,
        villages: villageFilters,
        crops: cropFilters,
        survey: surveyFilter,
      });
      setRows(localFiltered.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE));
      setTotalRecords(localFiltered.length);
      setHasMore(localFiltered.length > (page + 1) * PAGE_SIZE);
    } finally {
      setLoading(false);
    }
  }, [cropFilters, debouncedSearch, page, showTelugu, surveyFilter, villageFilters]);

  const loadAnalyticsRows = useCallback(async () => {
    const collected: FarmerRow[] = [];
    for (let from = 0; from < ANALYTICS_MAX_ROWS; from += ANALYTICS_BATCH_SIZE) {
      let query = supabase
        .from('farmer_database')
        .select(farmerSelectColumns(false, true))
        .order('village_english')
        .range(from, from + ANALYTICS_BATCH_SIZE - 1);
      if (villageFilters.length) query = query.in('village_english', villageFilters);
      if (cropFilters.length) query = query.in('crop', cropFilters);
      if (surveyFilter.trim()) query = query.ilike('survey_no', `%${normalizeCode(surveyFilter)}%`);
      let { data, error } = await query;
      if (error && isMissingColumnError(error)) {
        query = supabase
          .from('farmer_database')
          .select(farmerSelectColumns(false, false))
          .order('village_english')
          .range(from, from + ANALYTICS_BATCH_SIZE - 1);
        if (villageFilters.length) query = query.in('village_english', villageFilters);
        if (cropFilters.length) query = query.in('crop', cropFilters);
        if (surveyFilter.trim()) query = query.ilike('survey_no', `%${normalizeCode(surveyFilter)}%`);
        const fallback = await query;
        data = fallback.data;
        error = fallback.error;
      }
      if (error) break;
      const batch = (data || []) as unknown as FarmerRow[];
      collected.push(...batch);
      if (batch.length < ANALYTICS_BATCH_SIZE) break;
    }
    if (!collected.length) {
      const localRows = await loadLocalFarmerSeed();
      setAnalyticsRows(filterLocalFarmerRows(localRows, {
        search: '',
        villages: villageFilters,
        crops: cropFilters,
        survey: surveyFilter,
      }));
      return;
    }
    if (showTelugu) {
      const localRows = await loadLocalFarmerSeed();
      setAnalyticsRows(enrichRowsWithLocalTelugu(collected, localRows));
      return;
    }
    setAnalyticsRows(collected);
  }, [cropFilters, showTelugu, surveyFilter, villageFilters]);

  useEffect(() => {
    void loadRows();
  }, [loadRows]);

  useEffect(() => {
    let active = true;
    const idleId = scheduleIdleWork(() => {
      if (active) void loadAnalyticsRows();
    }, 1400);
    return () => {
      active = false;
      cancelIdleWork(idleId);
    };
  }, [loadAnalyticsRows]);

  useEffect(() => {
    setPage(0);
  }, [cropFilters, debouncedSearch, surveyFilter, villageFilters]);

  const optionRows = analyticsRows.length ? analyticsRows : rows;
  const seedVillages = filterOptions?.villages ?? null;
  const villageOptions = useMemo(() => {
    if (seedVillages) return unique(seedVillages.map((v) => v.village_english).filter(Boolean));
    return unique(optionRows.map((row) => row.village_english).filter(Boolean));
  }, [seedVillages, optionRows]);
  const cropOptions = useMemo(() => {
    if (filterOptions) return unique(filterOptions.crops.filter(Boolean));
    return unique(optionRows.map((row) => row.crop).filter(Boolean));
  }, [filterOptions, optionRows]);
  const villageLabelMap = useMemo(() => {
    if (seedVillages) {
      const labels = new Map<string, string>();
      seedVillages.forEach((v) => {
        if (v.village_english && v.village_telugu && !labels.has(v.village_english)) {
          labels.set(v.village_english, v.village_telugu);
        }
      });
      return labels;
    }
    return optionLabelMap(optionRows, 'village_english', 'village_telugu');
  }, [seedVillages, optionRows]);
  const groups = useMemo(() => groupFarmerRows(rows), [rows]);
  const analytics = useMemo(() => buildAnalytics(analyticsRows), [analyticsRows]);
  const ureaAnalytics = useMemo(() => buildUreaRequirementAnalytics(analyticsRows), [analyticsRows]);
  const farmerSummary = useMemo(() => buildFarmerSummary(analyticsRows), [analyticsRows]);
  const villageFarmerChart = useMemo(
    () => localizeChartRows(analytics.villageFarmers, villageLabelMap, showTelugu),
    [analytics.villageFarmers, showTelugu, villageLabelMap]
  );
  const villageExtentChart = useMemo(
    () => localizeChartRows(analytics.villageExtent, villageLabelMap, showTelugu),
    [analytics.villageExtent, showTelugu, villageLabelMap]
  );
  const cropExtentChart = useMemo(
    () => localizeCropChartRows(analytics.cropExtent.slice(0, 10), showTelugu),
    [analytics.cropExtent, showTelugu]
  );
  const cropFarmerChart = useMemo(
    () => localizeCropChartRows(analytics.cropFarmers.slice(0, 10), showTelugu),
    [analytics.cropFarmers, showTelugu]
  );
  const cropUreaChart = useMemo(
    () => localizeCropChartRows(ureaAnalytics.cropRequirement, showTelugu),
    [ureaAnalytics.cropRequirement, showTelugu]
  );
  const villageUreaChart = useMemo(
    () => localizeChartRows(ureaAnalytics.villageRequirement, villageLabelMap, showTelugu),
    [showTelugu, ureaAnalytics.villageRequirement, villageLabelMap]
  );
  const previewStats = useMemo(() => importStats(previewRows), [previewRows]);
  const totalPages = Math.max(1, Math.ceil(totalRecords / PAGE_SIZE));

  const openDetails = (group: FarmerGroup) => {
    setSelected(group);
    setEditPhone(group.phoneNumber || '');
    setEditRemarks(group.remarks || '');
  };

  const handleImportFile = async (file: File) => {
    setImportMessage('');
    const parsed = await parseFarmerWorkbook(file);
    setPreviewRows(parsed);
  };

  const replaceDatabase = async () => {
    if (!isAdminUser || previewRows.length === 0) return;
    const confirmed = await askConfirm({
      title: `Replace farmer database with ${previewRows.length.toLocaleString('en-IN')} rows?`,
      confirmLabel: 'Replace',
    });
    if (!confirmed) return;
    setImporting(true);
    setImportMessage('Importing farmer database...');
    try {
      
      for (let index = 0; index < previewRows.length; index += 500) {
      const batch = previewRows.slice(index, index + 500).map((row) => ({
          ...farmerInsertRow(row),
          created_by: user?.email || 'admin',
          updated_by: user?.email || 'admin',
        }));
        const { error } = await supabase.from('farmer_database').upsert(batch, { onConflict: 'row_hash' });
        if (error) throw error;
      }
      setImportMessage(`Imported ${previewRows.length.toLocaleString('en-IN')} rows successfully.`);
      setPreviewRows([]);
      setPage(0);
      void loadRows();
      void loadAnalyticsRows();
    } catch (error) {
      console.error('Farmer import failed:', error);
      setImportMessage('Import failed. Please confirm the migration is applied and you are logged in as admin.');
    } finally {
      setImporting(false);
    }
  };

  const saveFarmerNotes = async () => {
    if (!selected || !isAdminUser) return;
    const ids = selected.rows.map((row) => row.id).filter(Boolean) as string[];
    if (!ids.length) return;
    const { error } = await supabase
      .from('farmer_database')
      .update({
        phone_number: normalizeDigits(editPhone),
        remarks: editRemarks.trim(),
        updated_by: user?.email || 'admin',
        updated_at: new Date().toISOString(),
      })
      .in('id', ids);
    if (error) {
      toast.showError('Update failed', 'Could not update phone/remarks.');
      return;
    }
    setSelected(null);
    void loadRows();
    void loadAnalyticsRows();
  };

  const exportFiltered = async () => {
    if (!analyticsRows.length) {
      toast.showWarning('No records', emptyStateText);
      return;
    }
    try {
    const exportRows = analyticsRows.map((row, index) => ({
      'S.No': index + 1,
      'Farmer Name English': row.farmer_name_english,
      'Farmer Name Telugu': row.farmer_name_telugu,
      'Father/Husband English': row.father_or_husband_name_english,
      'Father/Husband Telugu': row.father_or_husband_name_telugu,
      Aadhaar: row.aadhaar_no,
      PPB: row.ppb_no,
      'Survey No': row.survey_no,
      Extent: Number(row.extent || 0),
      Crop: row.crop,
      Village: row.village_english,
      'Village Telugu': row.village_telugu,
      Phone: row.phone_number,
      Remarks: row.remarks,
    }));
    const uniqueFarmers = new Set(analyticsRows.map((row) => row.identity_key || farmerIdentityKey(row))).size;
    const totalExtent = guntasToExtent(analyticsRows.reduce((sum, row) => sum + extentToGuntas(Number(row.extent || 0)), 0));
    const summaryRows: ExcelCellValue[][] = [
      ['Generated By', 'K. Vinay Reddy, MAO, Tiryani'],
      ['Generated On', new Date().toLocaleString('en-IN')],
      ['Website / App', 'AGRONIX'],
      ['Report', 'Farmer Database'],
      [],
      ['Search', debouncedSearch || 'All'],
      ['Village Filter', villageFilters.length ? villageFilters.join(', ') : 'All villages'],
      ['Crop Filter', cropFilters.length ? cropFilters.join(', ') : 'All crops'],
      ['Survey Filter', surveyFilter.trim() || 'All'],
      [],
      ['Total Records', analyticsRows.length],
      ['Unique Farmers', uniqueFarmers],
      ['Total Cultivable Area (Acres)', formatExtent(totalExtent)],
      ['Total Villages', new Set(analyticsRows.map((row) => row.village_english).filter(Boolean)).size],
      ['Total Crops', new Set(analyticsRows.map((row) => row.crop).filter(Boolean)).size],
      [],
      ['Note', 'Data exported from existing app database/farmer workbook records.'],
    ];
    const workbook = await createExcelWorkbook();
    addSummarySheet(workbook, 'AGRONIX — Farmer Database Export', summaryRows);
    const headers = Object.keys(exportRows[0]);
    addTableSheet(workbook, {
      name: 'Farmer Database',
      headers,
      rows: exportRows.map((row) => headers.map((key) => row[key as keyof typeof row])),
    });
    await saveStyledWorkbook(workbook, 'farmer_database_filtered.xlsx');
    } catch (error) {
      console.error('Excel export failed:', error);
      toast.showError('Export failed', 'Excel export failed. Please check your connection and try again.');
    }
  };

  const downloadTemplate = async () => {
    try {
    const workbook = await createExcelWorkbook();
    const template = farmerTemplateRows();
    const templateHeaders = Object.keys(template[0]);
    addTableSheet(workbook, {
      name: 'Farmer_Database_Template',
      headers: templateHeaders,
      rows: template.map((row) => templateHeaders.map((key) => row[key as keyof typeof row])),
    });
    await saveStyledWorkbook(workbook, 'farmer_database_template.xlsx');
    } catch (error) {
      console.error('Template download failed:', error);
      toast.showError('Download failed', 'Template download failed. Please check your connection and try again.');
    }
  };

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-emerald-100 dark:border-emerald-900 bg-white dark:bg-slate-900 p-4 shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-wide text-emerald-700 dark:text-emerald-300">{uiLabel('Farmer Database', showTelugu)}</p>
            <h1 className="text-xl font-black text-slate-950 dark:text-white">{uiLabel('Farmer Search Database', showTelugu)}</h1>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{uiLabel('Search by farmer, family name, phone, PPB, Aadhaar, survey number, or village.', showTelugu)}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <LanguageToggle language={showTelugu ? 'te' : 'en'} onClick={() => setShowTelugu((value) => !value)} accent="emerald" />
            <ExportMenu onExportExcel={() => void exportFiltered()} showTelugu={showTelugu} />
            <button type="button" onClick={loadRows} className="icon-action" aria-label="Refresh"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /></button>
          </div>
        </div>
        <div className="mt-3 grid gap-2 lg:grid-cols-[1.5fr_0.8fr_0.8fr_0.8fr]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 py-2.5 pl-9 pr-8 text-sm font-bold outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
              placeholder={uiLabel('Search name, phone, survey no...', showTelugu)}
            />
            {searchInput && (
              <SearchClearButton
                onClick={() => setSearchInput('')}
                label={uiLabel('Clear search', showTelugu)}
              />
            )}
          </div>
          <MultiSelectFilter
            allLabel={uiLabel('All villages', showTelugu)}
            options={villageOptions}
            selected={villageFilters}
            onChange={setVillageFilters}
            renderLabel={(village) => (showTelugu ? villageLabelMap.get(village) || village : village)}
          />
          <MultiSelectFilter
            allLabel={uiLabel('All crops', showTelugu)}
            options={cropOptions}
            selected={cropFilters}
            onChange={setCropFilters}
            renderLabel={(crop) => cropDisplay(crop, showTelugu)}
          />
          <input value={surveyFilter} onChange={(event) => setSurveyFilter(event.target.value)} className="filter-select" placeholder={uiLabel('Survey Number', showTelugu)} />
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm">
        {loading ? (
          <LoadingSkeleton />
        ) : groups.length ? (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {groups.map((group) => (
              <div key={group.key} className="grid gap-2 px-3 py-2 text-xs sm:grid-cols-[1.3fr_1fr_1.4fr_auto] sm:items-center">
                <button type="button" onClick={() => openDetails(group)} className="min-w-0 text-left">
                  <p className="truncate text-sm font-black text-slate-950 dark:text-white">{farmerDisplay(group.farmerNameEnglish, group.farmerNameTelugu, showTelugu)}</p>
                  <p className="truncate font-bold text-slate-500 dark:text-slate-400">{farmerDisplay(group.fatherEnglish, group.fatherTelugu, showTelugu)}</p>
                </button>
                <div className="min-w-0 font-bold text-slate-700 dark:text-slate-200">
                  <p className="truncate">{farmerDisplay(group.villageEnglish, group.villageTelugu, showTelugu)}</p>
                  <p className="truncate text-slate-500 dark:text-slate-400">{uiLabel('Survey', showTelugu)}: {group.surveyNo || '-'}</p>
                </div>
                <div className="min-w-0 text-slate-600 dark:text-slate-300">
                  <p className="truncate">{uiLabel('Phone', showTelugu)}: {group.phoneNumber || '-'} | {uiLabel('Aadhaar', showTelugu)}: {group.aadhaarNo || '-'}</p>
                  <p className="truncate">{uiLabel('PPB', showTelugu)}: {group.ppbNo || '-'} | {group.cropRows.map((item) => `${cropDisplay(item.crop, showTelugu)}: ${formatExtent(guntasToExtent(item.extent))}`).join(', ')}</p>
                </div>
                <div className="flex items-center justify-between gap-2 sm:justify-end">
                  <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/40 px-2 py-1 font-black text-emerald-700 dark:text-emerald-300">{formatExtent(guntasToExtent(group.totalExtent))} {uiLabel('ac', showTelugu)}</span>
                  <button type="button" onClick={() => openDetails(group)} className="icon-action" aria-label={uiLabel('View details', showTelugu)}><Eye className="h-4 w-4" /></button>
                  {phoneLink(group.phoneNumber) && (
                    <a href={phoneLink(group.phoneNumber)} className="icon-action" aria-label={uiLabel('Call farmer', showTelugu)} title={uiLabel('Call farmer', showTelugu)}>
                      <PhoneCall className="h-4 w-4" />
                    </a>
                  )}
                  {whatsappLink(group.phoneNumber) && (
                    <a href={whatsappLink(group.phoneNumber)} target="_blank" rel="noreferrer" className="icon-action text-emerald-700 dark:text-emerald-300" aria-label={uiLabel('WhatsApp farmer', showTelugu)} title={uiLabel('WhatsApp farmer', showTelugu)}>
                      <WhatsAppIcon className="h-4 w-4" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-10 text-center text-sm font-bold text-slate-500 dark:text-slate-400">{uiLabel(emptyStateText, showTelugu)}</div>
        )}
        <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 px-3 py-2 text-xs font-black">
          <button type="button" onClick={() => setPage((value) => Math.max(0, value - 1))} disabled={page === 0} className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">{uiLabel('Previous', showTelugu)}</button>
          <span className="text-slate-600 dark:text-slate-400">{uiLabel('Page', showTelugu)} {Math.min(page + 1, totalPages)}/{totalPages}</span>
          <button type="button" onClick={() => setPage((value) => value + 1)} disabled={!hasMore} className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">{uiLabel('Next', showTelugu)}</button>
        </div>
      </section>

      {isAdminUser && (
        <section className="rounded-xl border border-amber-200 dark:border-amber-800/50 bg-amber-50 dark:bg-amber-950/40 p-3 shadow-sm">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-sm font-black text-slate-950 dark:text-white">{uiLabel('Admin Import Tools', showTelugu)}</h2>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">{uiLabel('Upload CSV/XLSX, preview, then replace the farmer database.', showTelugu)}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={downloadTemplate} className="action-button"><Download className="h-4 w-4" /> {uiLabel('Template', showTelugu)}</button>
              <label className="action-button cursor-pointer">
                <Upload className="h-4 w-4" />
                {uiLabel('Upload XLSX/CSV', showTelugu)}
                <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(event) => event.target.files?.[0] && void handleImportFile(event.target.files[0])} />
              </label>
              <button type="button" onClick={replaceDatabase} disabled={!previewRows.length || importing} className="action-button bg-emerald-700 text-white disabled:opacity-50">
                <Save className="h-4 w-4" /> {uiLabel('Replace', showTelugu)}
              </button>
            </div>
          </div>
          {previewRows.length > 0 && (
            <div className="mt-3 grid gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 sm:grid-cols-4">
              <PreviewMetric label={uiLabel('Records', showTelugu)} value={previewRows.length} />
              <PreviewMetric label={uiLabel('Villages', showTelugu)} value={previewStats.villages} />
              <PreviewMetric label={uiLabel('Crops', showTelugu)} value={previewStats.crops} />
              <PreviewMetric label={uiLabel('Unique Farmers', showTelugu)} value={previewStats.farmers} />
            </div>
          )}
          {importMessage && <p className="mt-2 text-xs font-bold text-slate-700 dark:text-slate-200">{importMessage}</p>}
        </section>
      )}

      <section className="grid gap-3 sm:grid-cols-2">
        <SummaryCard
          label={uiLabel('Total Farmers', showTelugu)}
          value={farmerSummary.totalFarmers.toLocaleString('en-IN')}
          hint={uiLabel('Unique farmer records', showTelugu)}
        />
        <SummaryCard
          label={uiLabel('Total Acres', showTelugu)}
          value={formatExtent(farmerSummary.totalExtent)}
          hint={uiLabel('Cultivable area from farmer database', showTelugu)}
        />
        <SummaryCard
          label={uiLabel('Urea Requirement', showTelugu)}
          value={`${formatNumber(ureaAnalytics.totalBags)} bags`}
          hint={`${formatNumber(ureaAnalytics.totalMt)} MT`}
        />
      </section>

      <section className="grid gap-3 xl:grid-cols-3">
        <ChartCard title={uiLabel('Village-wise Total Farmers', showTelugu)} tone="emerald">
          <DeferredBarChart data={villageFarmerChart} dataKey="farmers" nameKey="name" />
        </ChartCard>
        <ChartCard title={uiLabel('Crop-wise Total Extent', showTelugu)} tone="sky">
          <DeferredBarChart data={cropExtentChart} dataKey="extent" nameKey="name" />
        </ChartCard>
        <ChartCard title={uiLabel('Crop-wise Farmer Count', showTelugu)} tone="violet">
          <DeferredBarChart data={cropFarmerChart} dataKey="farmers" nameKey="name" />
        </ChartCard>
        <ChartCard title={uiLabel('Village-wise Cultivated Extent', showTelugu)} tone="teal">
          <DeferredBarChart data={villageExtentChart} dataKey="extent" nameKey="name" />
        </ChartCard>
      </section>

      <section className="grid gap-3 xl:grid-cols-2">
        <ChartCard title={uiLabel('Crop-wise Urea Requirement (MT)', showTelugu)} tone="amber">
          <DeferredBarChart data={cropUreaChart} dataKey="mt" nameKey="name" />
          <RequirementTable rows={cropUreaChart} showTelugu={showTelugu} nameLabel={uiLabel('Crop', showTelugu)} />
        </ChartCard>
        <ChartCard title={uiLabel('Village-wise Urea Requirement (MT)', showTelugu)} tone="indigo">
          <DeferredBarChart data={villageUreaChart} dataKey="mt" nameKey="name" />
          <RequirementTable rows={villageUreaChart} showTelugu={showTelugu} nameLabel={uiLabel('Village', showTelugu)} />
        </ChartCard>
      </section>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3">
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-white dark:bg-slate-900 p-4 shadow-2xl">
            <div className="mb-3 flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-black text-slate-950 dark:text-white">{farmerDisplay(selected.farmerNameEnglish, selected.farmerNameTelugu, showTelugu)}</h2>
                <p className="text-sm font-bold text-slate-500 dark:text-slate-400">{showTelugu ? selected.farmerNameEnglish : selected.farmerNameTelugu}</p>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="icon-action"><X className="h-4 w-4" /></button>
            </div>
            <div className="grid gap-2 text-sm sm:grid-cols-2">
              <Detail label={uiLabel('Father/Husband', showTelugu)} value={farmerDisplay(selected.fatherEnglish, selected.fatherTelugu, showTelugu)} />
              <Detail label={uiLabel('Village', showTelugu)} value={farmerDisplay(selected.villageEnglish, selected.villageTelugu, showTelugu)} />
              <Detail label={uiLabel('Phone Number', showTelugu)} value={selected.phoneNumber || '-'} />
              <Detail label={uiLabel('Aadhaar', showTelugu)} value={selected.aadhaarNo || '-'} />
              <Detail label={uiLabel('PPB Number', showTelugu)} value={selected.ppbNo || '-'} />
              <Detail label={uiLabel('Survey Number', showTelugu)} value={selected.surveyNo || '-'} />
            </div>
            <div className="mt-3 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
              <div className="table-scroll">
              <table className="w-full min-w-[360px] text-xs">
                <thead className="bg-slate-900 text-white"><tr><th className="px-3 py-2 text-left">{uiLabel('Crop', showTelugu)}</th><th className="px-3 py-2 text-right">{uiLabel('Extent', showTelugu)}</th></tr></thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {selected.cropRows.map((row) => <tr key={row.crop}><td className="px-3 py-2 font-bold">{cropDisplay(row.crop, showTelugu)}</td><td className="px-3 py-2 text-right font-black">{formatExtent(guntasToExtent(row.extent))} {uiLabel('acres', showTelugu)}</td></tr>)}
                  <tr><td className="px-3 py-2 font-black">{uiLabel('Total', showTelugu)}</td><td className="px-3 py-2 text-right font-black text-emerald-700 dark:text-emerald-300">{formatExtent(guntasToExtent(selected.totalExtent))} {uiLabel('acres', showTelugu)}</td></tr>
                </tbody>
              </table>
              </div>
            </div>
            {isAdminUser && (
              <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1.5fr_auto]">
                <label className="relative">
                  <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                  <input value={editPhone} onChange={(event) => setEditPhone(event.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 py-2 pl-9 pr-3 text-sm font-bold" placeholder={uiLabel('Update phone number', showTelugu)} />
                </label>
                <label className="relative">
                  <MessageSquare className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400 dark:text-slate-500" />
                  <input value={editRemarks} onChange={(event) => setEditRemarks(event.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 py-2 pl-9 pr-3 text-sm font-bold" placeholder={uiLabel('Add remarks', showTelugu)} />
                </label>
                <button type="button" onClick={saveFarmerNotes} className="action-button bg-emerald-700 text-white"><Save className="h-4 w-4" /> {uiLabel('Save', showTelugu)}</button>
              </div>
            )}
          </div>
        </div>
      )}
      {confirmDialog}
      <ToastContainer toasts={toast.toasts} removeToast={toast.removeToast} />
    </div>
  );
}

function groupFarmerRows(rows: FarmerRow[]): FarmerGroup[] {
  const map = new Map<string, FarmerGroup>();
  rows.forEach((row) => {
    const identityKey = row.identity_key || farmerIdentityKey(row);
    const key = `${identityKey}:${row.survey_no}`;
    const current = map.get(key) || {
      key,
      identityKey,
      surveyNo: row.survey_no,
      farmerNameEnglish: row.farmer_name_english,
      farmerNameTelugu: row.farmer_name_telugu,
      fatherEnglish: row.father_or_husband_name_english,
      fatherTelugu: row.father_or_husband_name_telugu,
      villageEnglish: row.village_english,
      villageTelugu: row.village_telugu,
      phoneNumber: row.phone_number,
      aadhaarNo: row.aadhaar_no || '',
      aadhaarLast4: row.aadhaar_last4 || normalizeDigits(row.aadhaar_no).slice(-4),
      ppbNo: row.ppb_no,
      remarks: row.remarks || '',
      rows: [],
      cropRows: [],
      totalExtent: 0,
    };
    current.rows.push(row);
    current.totalExtent += extentToGuntas(Number(row.extent || 0));
    const crop = current.cropRows.find((item) => item.crop === row.crop);
    if (crop) crop.extent += extentToGuntas(Number(row.extent || 0));
    else current.cropRows.push({ crop: row.crop || 'Not specified', extent: extentToGuntas(Number(row.extent || 0)) });
    map.set(key, current);
  });
  return Array.from(map.values());
}

function buildAnalytics(rows: FarmerRow[]) {
  const villageFarmers = new Map<string, Set<string>>();
  const villageExtent = new Map<string, number>();
  const cropExtent = new Map<string, number>();
  const cropFarmers = new Map<string, Set<string>>();
  rows.forEach((row) => {
    const identity = row.identity_key || farmerIdentityKey(row);
    const village = row.village_english || 'Unknown';
    const crop = row.crop || 'Unknown';
    addSet(villageFarmers, village, identity);
    addSet(cropFarmers, crop, identity);
    villageExtent.set(village, (villageExtent.get(village) || 0) + extentToGuntas(Number(row.extent || 0)));
    cropExtent.set(crop, (cropExtent.get(crop) || 0) + extentToGuntas(Number(row.extent || 0)));
  });
  return {
    villageFarmers: setMapRows(villageFarmers, 'farmers'),
    villageExtent: valueMapRows(villageExtent, 'extent'),
    cropExtent: valueMapRows(cropExtent, 'extent'),
    cropFarmers: setMapRows(cropFarmers, 'farmers'),
  };
}

function buildUreaRequirementAnalytics(rows: FarmerRow[]) {
  const cropRequirement = new Map<string, { acres: number; bags: number; mt: number }>();
  const villageRequirement = new Map<string, { acres: number; bags: number; mt: number }>();

  rows.forEach((row) => {
    const crop = row.crop || 'Unknown';
    const village = row.village_english || 'Unknown';
    const acres = extentToGuntas(Number(row.extent || 0)) / 40;
    const bags = acres * ureaBagsPerAcre(crop);
    const mt = bagsToMt(bags);
    addUreaRequirement(cropRequirement, crop, acres, bags, mt);
    addUreaRequirement(villageRequirement, village, acres, bags, mt);
  });

  const cropRows = ureaMapRows(cropRequirement);
  const villageRows = ureaMapRows(villageRequirement);
  const totals = ureaMapRows(new Map([['Total', rows.reduce((sum, row) => {
    const acres = extentToGuntas(Number(row.extent || 0)) / 40;
    const bags = acres * ureaBagsPerAcre(row.crop || '');
    return {
      acres: sum.acres + acres,
      bags: sum.bags + bags,
      mt: sum.mt + bagsToMt(bags),
    };
  }, { acres: 0, bags: 0, mt: 0 })]]))[0] || { acres: 0, bags: 0, mt: 0 };

  return {
    cropRequirement: cropRows,
    villageRequirement: villageRows,
    totalBags: Number(totals.bags || 0),
    totalMt: Number(totals.mt || 0),
  };
}

function buildFarmerSummary(rows: FarmerRow[]) {
  const farmers = new Set<string>();
  const totalExtent = rows.reduce((sum, row) => {
    farmers.add(row.identity_key || farmerIdentityKey(row));
    return sum + extentToGuntas(Number(row.extent || 0));
  }, 0);
  return {
    totalFarmers: farmers.size,
    totalExtent: guntasToExtent(totalExtent),
  };
}

function ureaBagsPerAcre(crop: string) {
  const normalized = crop.toLowerCase();
  if (normalized.includes('cotton')) return 2;
  if (normalized.includes('maize')) return 4;
  if (normalized.includes('paddy') || normalized.includes('rice')) return 3;
  return 1;
}

function bagsToMt(bags: number) {
  return bags * UREA_BAG_WEIGHT_MT;
}

function addUreaRequirement(
  map: Map<string, { acres: number; bags: number; mt: number }>,
  key: string,
  acres: number,
  bags: number,
  mt: number
) {
  const current = map.get(key) || { acres: 0, bags: 0, mt: 0 };
  current.acres += acres;
  current.bags += bags;
  current.mt += mt;
  map.set(key, current);
}

function ureaMapRows(map: Map<string, { acres: number; bags: number; mt: number }>) {
  return Array.from(map.entries())
    .map(([name, value]) => ({
      name,
      acres: roundNumber(value.acres),
      bags: roundNumber(value.bags),
      mt: roundNumber(value.mt),
    }))
    .sort((a, b) => b.mt - a.mt);
}

function phoneLink(value: string) {
  const digits = normalizeDigits(value);
  return digits ? `tel:${digits}` : '';
}

function whatsappLink(value: string) {
  const digits = normalizeDigits(value);
  if (!digits) return '';
  const phone = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${phone}`;
}

function DeferredBarChart({ data, dataKey, nameKey }: { data: Record<string, string | number>[]; dataKey: string; nameKey: string }) {
  const { ref, isVisible } = useNearViewport<HTMLDivElement>();

  return (
    <div ref={ref} className="min-h-60">
      {isVisible ? (
        <Suspense fallback={<div className="h-60 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />}>
          <LazySimpleBarChart data={data} dataKey={dataKey} nameKey={nameKey} />
        </Suspense>
      ) : (
        <div className="h-60 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
      )}
    </div>
  );
}

function useNearViewport<T extends Element>() {
  const ref = useRef<T | null>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node || isVisible) return;
    if (!('IntersectionObserver' in window)) {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setIsVisible(true);
        observer.disconnect();
      },
      { rootMargin: '240px 0px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [isVisible]);

  return { ref, isVisible };
}

const CHART_TONES = {
  emerald: 'border-emerald-200/70 bg-gradient-to-br from-emerald-50/90 via-white to-white dark:border-emerald-900/50 dark:from-emerald-950/30 dark:via-slate-900 dark:to-slate-900',
  sky: 'border-sky-200/70 bg-gradient-to-br from-sky-50/90 via-white to-white dark:border-sky-900/50 dark:from-sky-950/30 dark:via-slate-900 dark:to-slate-900',
  violet: 'border-violet-200/70 bg-gradient-to-br from-violet-50/90 via-white to-white dark:border-violet-900/50 dark:from-violet-950/30 dark:via-slate-900 dark:to-slate-900',
  teal: 'border-teal-200/70 bg-gradient-to-br from-teal-50/90 via-white to-white dark:border-teal-900/50 dark:from-teal-950/30 dark:via-slate-900 dark:to-slate-900',
  amber: 'border-amber-200/70 bg-gradient-to-br from-amber-50/90 via-white to-white dark:border-amber-900/50 dark:from-amber-950/30 dark:via-slate-900 dark:to-slate-900',
  indigo: 'border-indigo-200/70 bg-gradient-to-br from-indigo-50/90 via-white to-white dark:border-indigo-900/50 dark:from-indigo-950/30 dark:via-slate-900 dark:to-slate-900',
} as const;

function ChartCard({ title, children, defaultOpen = false, tone }: { title: string; children: React.ReactNode; defaultOpen?: boolean; tone?: keyof typeof CHART_TONES }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`rounded-xl border shadow-sm ${tone ? CHART_TONES[tone] : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'}`}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-2 p-3 text-left"
        aria-expanded={open}
      >
        <h2 className="text-sm font-black text-slate-950 dark:text-white">{title}</h2>
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="border-t border-slate-100 p-3 pt-2 dark:border-slate-800">{children}</div>}
    </section>
  );
}

function RequirementTable({
  rows,
  showTelugu,
  nameLabel,
}: {
  rows: Record<string, string | number>[];
  showTelugu: boolean;
  nameLabel: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-3 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-black uppercase tracking-wide text-slate-600 transition hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
        aria-expanded={open}
      >
        <span>{uiLabel('Requirement table', showTelugu)}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
      <>
      <div className="table-scroll">
        <table className="w-full min-w-[420px] text-xs">
          <thead className="bg-slate-900 text-white">
            <tr>
              <th className="px-3 py-2 text-left">{nameLabel}</th>
              <th className="px-3 py-2 text-right">{uiLabel('Acres', showTelugu)}</th>
              <th className="px-3 py-2 text-right">{uiLabel('Bags', showTelugu)}</th>
              <th className="px-3 py-2 text-right">MT</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((row) => (
              <tr key={String(row.name)}>
                <td className="px-3 py-2 font-bold text-slate-800 dark:text-slate-100">{row.name}</td>
                <td className="px-3 py-2 text-right font-semibold text-slate-700 dark:text-slate-200">{formatNumber(Number(row.acres || 0))}</td>
                <td className="px-3 py-2 text-right font-semibold text-slate-700 dark:text-slate-200">{formatNumber(Number(row.bags || 0))}</td>
                <td className="px-3 py-2 text-right font-black text-emerald-700 dark:text-emerald-300">{formatNumber(Number(row.mt || 0))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-slate-100 dark:border-slate-800 px-3 py-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
        {uiLabel('Calculation: Cotton 2 bags/ac, Maize 4 bags/ac, Paddy 3 bags/ac, other crops 1 bag/ac. 1 bag = 45 kg.', showTelugu)}
      </p>
      </>
      )}
    </div>
  );
}

function PreviewMetric({ label, value }: { label: string; value: number }) {
  return <div className="rounded-lg bg-white/80 dark:bg-slate-900/80 p-2"><p className="text-[10px] uppercase text-slate-500 dark:text-slate-400">{label}</p><p className="text-lg font-black">{value.toLocaleString('en-IN')}</p></div>;
}

function SummaryCard({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-xl border border-emerald-100 dark:border-emerald-900 bg-white dark:bg-slate-900 p-3 shadow-sm">
      <p className="text-[11px] font-black uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-1 text-2xl font-black text-emerald-700 dark:text-emerald-300">{value}</p>
      <p className="mt-0.5 text-xs font-semibold text-slate-500 dark:text-slate-400">{hint}</p>
    </div>
  );
}

function LoadingSkeleton() {
  return <div className="space-y-2 p-3">{Array.from({ length: 6 }).map((_, index) => <div key={index} className="h-14 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />)}</div>;
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 p-2"><p className="text-[10px] font-black uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p><p className="mt-1 font-bold text-slate-900 dark:text-white">{value}</p></div>;
}

function addSet(map: Map<string, Set<string>>, key: string, value: string) {
  const set = map.get(key) || new Set<string>();
  set.add(value);
  map.set(key, set);
}

function setMapRows(map: Map<string, Set<string>>, key: string) {
  return Array.from(map.entries()).map(([name, set]) => ({ name, [key]: set.size })).sort((a, b) => Number(b[key]) - Number(a[key]));
}

function valueMapRows(map: Map<string, number>, key: string) {
  return Array.from(map.entries()).map(([name, value]) => ({ name, [key]: guntasToExtent(value) })).sort((a, b) => Number(b[key]) - Number(a[key]));
}

function roundNumber(value: number) {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

function formatNumber(value: number) {
  return roundNumber(value).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

function importStats(rows: FarmerImportRow[]) {
  return {
    villages: new Set(rows.map((row) => row.village_english).filter(Boolean)).size,
    crops: new Set(rows.map((row) => row.crop).filter(Boolean)).size,
    farmers: new Set(rows.map((row) => row.identity_key).filter(Boolean)).size,
  };
}

function unique(values: string[]) {
  return Array.from(new Set(values)).sort((a, b) => a.localeCompare(b));
}

function optionLabelMap(rows: FarmerRow[], key: 'village_english', labelKey: 'village_telugu') {
  const labels = new Map<string, string>();
  rows.forEach((row) => {
    const value = row[key];
    const label = row[labelKey];
    if (value && label && !labels.has(value)) labels.set(value, label);
  });
  return labels;
}

function farmerDisplay(english: string, telugu: string, showTelugu: boolean) {
  if (showTelugu) return telugu || english || '-';
  return english || telugu || '-';
}

function cropDisplay(crop: string, showTelugu: boolean) {
  if (!showTelugu) return crop || '-';
  const labels: Record<string, string> = {
    'Anumulu (Hyacinth Bean)': 'అనుములు',
    Banana: 'అరటి',
    'Bhendi/ Benda Kaya': 'బెండకాయ',
    'Brinjal / Vankaya': 'వంకాయ',
    Castor: 'ఆముదం',
    Cotton: 'పత్తి',
    Cowpea: 'అలసంద',
    'Dolichos Bean (Teega Chikkudu)': 'తీగ చిక్కుడు',
    'Fodder Jowar': 'మేత జొన్న',
    'Greenchilli / Pacchi Mirapa': 'పచ్చి మిరప',
    Greengram: 'పెసర',
    'Greengram(Green Manure)': 'పచ్చి ఎరువు పెసర',
    Guava: 'జామ',
    Jowar: 'జొన్న',
    Maize: 'మొక్కజొన్న',
    Mango: 'మామిడి',
    Oilpalm: 'ఆయిల్ పామ్',
    Paddy: 'వరి',
    Redgram: 'కంది',
    'Ridge Gourd (Beera Kaya)': 'బీరకాయ',
    Sandalwood: 'చందనం',
    Sesamum: 'నువ్వులు',
    Subabul: 'సుబబుల్',
    Teak: 'టేకు',
    Tomato: 'టమాట',
    Turmeric: 'పసుపు',
  };
  return labels[crop] || crop || '-';
}

function localizeChartRows(rows: Record<string, string | number>[], labels: Map<string, string>, showTelugu: boolean) {
  if (!showTelugu) return rows;
  return rows.map((row) => ({
    ...row,
    name: labels.get(String(row.name)) || row.name,
  }));
}

function localizeCropChartRows(rows: Record<string, string | number>[], showTelugu: boolean) {
  if (!showTelugu) return rows;
  return rows.map((row) => ({
    ...row,
    name: cropDisplay(String(row.name), true),
  }));
}

function uiLabel(label: string, showTelugu: boolean) {
  if (!showTelugu) return label;
  const labels: Record<string, string> = {
    'Farmer Database': 'రైతుల డేటాబేస్',
    'Farmer Search Database': 'రైతుల శోధన డేటాబేస్',
    'Search by farmer, family name, phone, PPB, Aadhaar, survey number, or village.': 'రైతు పేరు, కుటుంబ పేరు, ఫోన్, పి.పి.బి, ఆధార్, సర్వే నంబర్ లేదా గ్రామం ద్వారా వెతకండి.',
    'Search name, phone, survey no...': 'రైతు పేరు, ఫోన్, పి.పి.బి, ఆధార్, సర్వే నంబర్ లేదా గ్రామం ద్వారా వెతకండి',
    'All villages': 'అన్ని గ్రామాలు',
    'All crops': 'అన్ని పంటలు',
    'Village-wise Total Farmers': 'గ్రామాల వారీ మొత్తం రైతులు',
    'Crop-wise Total Extent': 'పంటల వారీ మొత్తం విస్తీర్ణం',
    'Crop-wise Farmer Count': 'పంటల వారీ రైతుల సంఖ్య',
    'Village-wise Cultivated Extent': 'గ్రామాల వారీ సాగు విస్తీర్ణం',
    'Total Farmers': 'మొత్తం రైతులు',
    'Total Acres': 'మొత్తం ఎకరాలు',
    'Unique farmer records': 'ప్రత్యేక రైతు రికార్డులు',
    'Cultivable area from farmer database': 'రైతుల డేటాబేస్ ప్రకారం సాగు విస్తీర్ణం',
    'Admin Import Tools': 'అడ్మిన్ దిగుమతి సాధనాలు',
    'Upload CSV/XLSX, preview, then replace the farmer database.': 'CSV/XLSX ఫైల్ అప్‌లోడ్ చేసి, ముందుగా చూసి, తరువాత రైతుల డేటాబేస్‌ను మార్చండి.',
    Template: 'నమూనా',
    'Upload XLSX/CSV': 'XLSX/CSV అప్‌లోడ్',
    Replace: 'మార్చండి',
    Records: 'రికార్డులు',
    Villages: 'గ్రామాలు',
    Crops: 'పంటలు',
    'Unique Farmers': 'ప్రత్యేక రైతులు',
    Previous: 'మునుపటి',
    Next: 'తదుపరి',
    Page: 'పేజీ',
    'Call farmer': 'రైతుకు కాల్ చేయండి',
    'WhatsApp farmer': 'రైతుకు వాట్సాప్ చేయండి',
    'View details': 'వివరాలు చూడండి',
    'Update phone number': 'ఫోన్ నంబర్ మార్చండి',
    'Add remarks': 'గమనికలు జోడించండి',
    Save: 'సేవ్ చేయండి',
    [emptyStateText]: 'రైతు రికార్డులు కనబడలేదు. పేరు, ఫోన్ నంబర్, పి.పి.బి లేదా గ్రామంతో ప్రయత్నించండి.',
    Survey: 'సర్వే',
    Phone: 'ఫోన్',
    Aadhaar: 'ఆధార్',
    PPB: 'పి.పి.బి',
    'Father/Husband': 'తండ్రి/భర్త పేరు',
    Village: 'గ్రామం',
    'Phone Number': 'ఫోన్ నంబర్',
    'PPB Number': 'పి.పి.బి నంబర్',
    'Survey Number': 'సర్వే నంబర్',
    Crop: 'పంట',
    Extent: 'విస్తీర్ణం',
    Total: 'మొత్తం',
    ac: 'ఎక.',
    acres: 'ఎకరాలు',
  };
  return labels[label] || label;
}

function enrichRowsWithLocalTelugu(rows: FarmerRow[], localRows: FarmerRow[]) {
  if (!localRows.length) return rows;
  const bySerial = new Map(localRows.map((row) => [String(row.s_no), row]));
  const byComposite = new Map(localRows.map((row) => [farmerLocalKey(row), row]));
  return rows.map((row) => {
    if (row.farmer_name_telugu && row.father_or_husband_name_telugu && row.village_telugu) return row;
    const local = bySerial.get(String(row.s_no)) || byComposite.get(farmerLocalKey(row));
    if (!local) return row;
    return {
      ...row,
      farmer_name_telugu: row.farmer_name_telugu || local.farmer_name_telugu,
      father_or_husband_name_telugu: row.father_or_husband_name_telugu || local.father_or_husband_name_telugu,
      village_telugu: row.village_telugu || local.village_telugu,
    };
  });
}

function farmerLocalKey(row: FarmerRow) {
  return [
    row.ppb_no,
    row.survey_no,
    row.crop,
    row.farmer_name_english,
    row.father_or_husband_name_english,
  ].map(searchableText).join('|');
}

interface FarmerFilterOptions {
  villages: { village_english: string; village_telugu: string }[];
  crops: string[];
}

async function loadLocalFilterOptions(): Promise<FarmerFilterOptions> {
  if (localFilterOptionsCache) return localFilterOptionsCache;
  try {
    const response = await fetch('/farmer_database_filter_options.json', { cache: 'force-cache' });
    if (!response.ok) return { villages: [], crops: [] };
    const data = (await response.json()) as FarmerFilterOptions;
    localFilterOptionsCache = data;
    return data;
  } catch {
    return { villages: [], crops: [] };
  }
}

async function loadLocalFarmerSeed() {
  if (localFarmerSeedCache) return localFarmerSeedCache;
  try {
    const response = await fetch('/farmer_database_seed.json', { cache: 'force-cache' });
    if (!response.ok) return [];
    const rows = (await response.json()) as FarmerRow[];
    localFarmerSeedCache = rows;
    return rows;
  } catch {
    return [];
  }
}

function filterLocalFarmerRows(
  rows: FarmerRow[],
  filters: { search: string; villages: string[]; crops: string[]; survey: string }
) {
  const search = searchableText(filters.search);
  const digits = normalizeDigits(filters.search);
  const code = normalizeCode(filters.search);
  const survey = normalizeCode(filters.survey);
  return rows.filter((row) => {
    if (filters.villages.length && !filters.villages.includes(row.village_english)) return false;
    if (filters.crops.length && !filters.crops.includes(row.crop)) return false;
    if (survey && !normalizeCode(row.survey_no).includes(survey)) return false;
    if (!search && !digits && !code) return true;
    const textHaystack = [
      row.farmer_name_english,
      row.farmer_name_telugu,
      row.father_or_husband_name_english,
      row.father_or_husband_name_telugu,
      row.village_english,
      row.village_telugu,
      row.crop,
      row.survey_no,
      row.ppb_no,
    ].map(searchableText).join(' ');
    const digitHaystack = [
      row.phone_number,
      row.aadhaar_no,
      row.ppb_no,
      row.survey_no,
    ].map(normalizeDigits).join(' ');
    const codeHaystack = [
      row.ppb_no,
      row.survey_no,
    ].map(normalizeCode).join(' ');
    return (
      (search ? textHaystack.includes(search) : false) ||
      (digits ? digitHaystack.includes(digits) : false) ||
      (code ? codeHaystack.includes(code) : false)
    );
  });
}

function applyFarmerSearch(query: any, value: string) {
  const raw = value.trim();
  if (!raw) return query;
  const text = sanitizeFilterValue(searchableText(raw));
  const digits = normalizeDigits(raw);
  const code = sanitizeFilterValue(normalizeCode(raw));
  const textFields = [
    'farmer_name_english',
    'farmer_name_telugu',
    'father_or_husband_name_english',
    'father_or_husband_name_telugu',
    'village_english',
    'village_telugu',
    'crop',
  ];
  const clauses = textFields.map((field) => `${field}.ilike.%${text}%`);
  if (digits) {
    clauses.push(
      `phone_number.ilike.%${digits}%`,
      `aadhaar_no.ilike.%${digits}%`,
      `ppb_no.ilike.%${digits}%`,
      `survey_no.ilike.%${digits}%`
    );
  }
  if (code) {
    clauses.push(`ppb_no.ilike.%${code}%`, `survey_no.ilike.%${code}%`);
  }
  return query.or(clauses.join(','));
}

function sanitizeFilterValue(value: string) {
  return value.replace(/[%*_(),]/g, '').trim();
}

function farmerSelectColumns(includeDates: boolean, includeRemarks: boolean) {
  const columns = [
    'id',
    's_no',
    'farmer_name_english',
    'farmer_name_telugu',
    'father_or_husband_name_english',
    'father_or_husband_name_telugu',
    'aadhaar_no',
    'ppb_no',
    'survey_no',
    'extent',
    'crop',
    'village_english',
    'village_telugu',
    'phone_number',
    ...(includeRemarks ? ['remarks'] : []),
    ...(includeDates ? ['created_at', 'updated_at'] : []),
  ];
  return columns.join(', ');
}

function isMissingColumnError(error: unknown) {
  const message = String((error as { message?: string })?.message || '').toLowerCase();
  const code = String((error as { code?: string })?.code || '');
  return code === '42703' || message.includes('column') || message.includes('could not find');
}

function farmerInsertRow(row: FarmerImportRow) {
  return {
    s_no: row.s_no,
    farmer_name_english: row.farmer_name_english,
    farmer_name_telugu: row.farmer_name_telugu,
    father_or_husband_name_english: row.father_or_husband_name_english,
    father_or_husband_name_telugu: row.father_or_husband_name_telugu,
    aadhaar_no: row.aadhaar_no,
    aadhaar_last4: row.aadhaar_last4,
    ppb_no: row.ppb_no,
    survey_no: row.survey_no,
    extent: row.extent,
    crop: row.crop,
    village_english: row.village_english,
    village_telugu: row.village_telugu,
    phone_number: row.phone_number,
    remarks: row.remarks,
    search_text: row.search_text,
    identity_key: row.identity_key,
    row_hash: row.row_hash,
  };
}

function formatExtent(value: number) {
  const num = Number(value || 0);
  const acrePart = Math.floor(num);
  const guntaPart = Math.round((num - acrePart) * 100);
  return `${acrePart}.${String(guntaPart).padStart(2, '0')}`;
}

function extentToGuntas(value: number): number {
  const num = Number(value || 0);
  const acrePart = Math.floor(num);
  const guntaPart = Math.round((num - acrePart) * 100);
  return acrePart * 40 + guntaPart;
}

function guntasToExtent(totalGuntas: number): number {
  const acres = Math.floor(totalGuntas / 40);
  const guntas = totalGuntas % 40;
  return acres + (guntas / 100);
}
