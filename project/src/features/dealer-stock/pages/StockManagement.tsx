import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { BarChart3, ChevronDown, ClipboardList, FileSpreadsheet, Package, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react';
import { supabase } from '../../../shared/lib/supabase';
import { useAuth } from '../../../shared/context/AuthContext';
import { Dealer, DealerStockAllocation } from '../../../shared/types/database';
import { FERTILIZER_TYPES } from '../lib/fertilizerConstants';
import { syncFertilizerStockTable } from '../lib/fertilizerStock';
import { upsertDealerStockAllocation } from '../lib/dealerStockAllocation';
import { useVirtualRows } from '../hooks/useVirtualRows';
import { IconButton } from '../../../shared/components/ui/DesignSystem';
import { appendSheetWithTotals, appendSummarySheet, totalValue, type ExcelRow } from '../lib/excelTotals';
import { createExcelWorkbook, saveStyledWorkbook } from '../../../shared/utils/styledExcel';
import { Spinner } from '../../../shared/components/ui/Spinner';
import { PageSkeleton } from '../../../shared/components/ui/PageSkeleton';
import { ToastContainer, useToast } from '../../../shared/components/ui/Toast';
import { useConfirmDialog } from '../../../shared/components/ui/useConfirmDialog';
import { SearchClearButton } from '../../../shared/components/ui/SearchClearButton';

const LazyFertilizerChart = lazy(() => import('../components/LazyFertilizerChart'));

const fertilizers = [...FERTILIZER_TYPES];

const titleCase = (value = '') =>
  value
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

const FINANCIAL_YEAR_OPTIONS = ['2025-26', '2026-27', '2027-28', '2028-29', '2029-30', '2030-31'];
const WHOLESALER_OPTIONS = [
  'M/s. Laxmi Narasimha Traders, Karimnagar',
  'M/s. FR Lahoti & Sons',
  'M/s. Vaibhav Traders, Karimnagar',
  'Jahnavi Agro Agencies',
  'M/s. Sai Rama Trading Company, Karimnagar',
  'M/s. Meher Sai Seeds & Fertilizers',
  'Sri Rajarajeshwari Traders, Mancherial',
  'Markfed',
  'Kanaka Durga Trading Company',
  'M/s. Hanuman Agro Bellampally',
  'Sri Laxmi Fertilizers',
  'Rama Trading Company',
  'Sri Ganesh Pesticides',
  'Maheshwara Fertilizers & Seeds',
  'Others provide description',
];

const currentFinancialYear = () => {
  const now = new Date();
  const year = now.getFullYear();
  const start = now.getMonth() >= 3 ? year : year - 1;
  const value = `${start}-${String(start + 1).slice(-2)}`;
  return FINANCIAL_YEAR_OPTIONS.includes(value) ? value : FINANCIAL_YEAR_OPTIONS[0];
};

const dateInFinancialYear = (value: string | undefined, financialYear: string) => {
  if (!value) return false;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  const start = Number(financialYear.slice(0, 4));
  const from = new Date(start, 3, 1);
  const to = new Date(start + 1, 2, 31, 23, 59, 59, 999);
  return date >= from && date <= to;
};

export function StockManagement() {
  const { isAdminUser, isDealerUser } = useAuth();
  const toast = useToast();
  const { askConfirm, confirmDialog } = useConfirmDialog();
  const [dealers, setDealers] = useState<Dealer[]>([]);
  const [stock, setStock] = useState<DealerStockAllocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [financialYear, setFinancialYear] = useState(currentFinancialYear());
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [dealerFilter, setDealerFilter] = useState('all');
  const [fertilizerFilter, setFertilizerFilter] = useState('all');
  const [wholesalerFilter, setWholesalerFilter] = useState('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [formData, setFormData] = useState({
    dealer_id: '',
    fertilizer_type: 'Urea',
    quantity_mts: 0,
  });
  const [fieldErrors, setFieldErrors] = useState<{ dealer_id?: string; quantity_mts?: string }>({});

  useEffect(() => {
    void fetchData();
  }, []);

  useEffect(() => {
    const channel = supabase
      .channel('fertilizer-tracking-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'dealer_stock_allocation' }, () => {
        void fetchData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stock_inventory_lines' }, () => {
        void fetchData();
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [dealersResult, stockResult] = await Promise.all([
        supabase
          .from('dealers')
          .select('id, dealer_name, ifms_id, phone_number, portal_email, license_number, issue_date, expiry_date, location, dealer_category, created_at, updated_at')
          .order('dealer_name')
          .limit(800),
        supabase
          .from('dealer_stock_allocation')
          .select('id, dealer_id, fertilizer_type, quantity_mts, quantity_unit, quantity_bags, wholesaler_name, invoice_number, invoice_date, last_updated, created_at')
          .order('invoice_date', { ascending: false, nullsFirst: false })
          .order('last_updated', { ascending: false })
          .range(0, 4999),
      ]);

      if (dealersResult.error) throw dealersResult.error;
      if (stockResult.error) throw stockResult.error;

      const dealerRows = dealersResult.data || [];
      const enrichedStock = (stockResult.data || []).map((item) => {
        const dealer = dealerRows.find((row) => row.id === item.dealer_id);
        return {
          ...item,
          dealer_name: dealer?.dealer_name || 'Unknown dealer',
        };
      });

      setDealers(dealerRows);
      setStock(enrichedStock);
    } catch (error) {
      console.error('Error fetching dealer-wise stock:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAdd = async () => {
    const errors: { dealer_id?: string; quantity_mts?: string } = {};
    if (!formData.dealer_id) errors.dealer_id = 'Please select a dealer';
    if (!formData.fertilizer_type) errors.dealer_id = errors.dealer_id || 'Please select a fertilizer';
    if (!(formData.quantity_mts > 0)) errors.quantity_mts = 'Enter a valid quantity greater than 0';
    setFieldErrors(errors);
    if (errors.dealer_id || errors.quantity_mts) return;

    try {
      await upsertDealerStockAllocation({
        dealer_id: formData.dealer_id,
        fertilizer_type: formData.fertilizer_type,
        quantity_mts: formData.quantity_mts,
      });

      try {
        await syncFertilizerStockTable();
      } catch (syncErr) {
        console.warn('fertilizer_stock sync:', syncErr);
      }
      setShowAddForm(false);
      setFormData({ dealer_id: '', fertilizer_type: 'Urea', quantity_mts: 0 });
      setFieldErrors({});
      void fetchData();
    } catch (error) {
      console.error('Error adding dealer-wise stock:', error);
      const message = error instanceof Error ? error.message : 'Unknown error';
      toast.showError(
        'Add failed',
        `Failed to add dealer-wise stock: ${message}\n\nIf this mentions permission or policy, run the latest Supabase migration (stock inventory & dealer login).`
      );
    }
  };

  const handleDelete = async (id: string) => {
    const confirmed = await askConfirm({
      title: 'Delete this fertilizer receipt entry?',
      confirmLabel: 'Delete',
    });
    if (!confirmed) return;

    try {
      const { error } = await supabase
        .from('dealer_stock_allocation')
        .delete()
        .eq('id', id);

      if (error) throw error;
      await syncFertilizerStockTable();
      void fetchData();
    } catch (error) {
      console.error('Error deleting dealer-wise stock:', error);
      toast.showError('Delete failed', 'Failed to delete stock entry.');
    }
  };

  const financialYearStock = useMemo(() => {
    return stock.filter((item) => dateInFinancialYear((item.invoice_date || item.last_updated) || undefined, financialYear));
  }, [financialYear, stock]);

  const dealerOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of financialYearStock) {
      map.set(item.dealer_id, item.dealer_name || 'Unknown dealer');
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [financialYearStock]);

  const filteredStock = useMemo(() => {
    const search = searchTerm.toLowerCase();
    return financialYearStock.filter((item) => (
      (dealerFilter === 'all' || item.dealer_id === dealerFilter) &&
      (fertilizerFilter === 'all' || item.fertilizer_type === fertilizerFilter) &&
      (wholesalerFilter === 'all' || (item.wholesaler_name || '').trim() === wholesalerFilter) &&
      (!fromDate || (item.invoice_date || item.last_updated || '') >= fromDate) &&
      (!toDate || (item.invoice_date || item.last_updated || '') <= toDate) &&
      ((item.dealer_name || '').toLowerCase().includes(search) ||
      item.fertilizer_type.toLowerCase().includes(search) ||
      (item.invoice_number || '').toLowerCase().includes(search) ||
      (item.invoice_date || '').toLowerCase().includes(search) ||
      (item.last_updated || '').toLowerCase().includes(search) ||
      (item.wholesaler_name || '').toLowerCase().includes(search))
    ));
  }, [dealerFilter, fertilizerFilter, financialYearStock, fromDate, searchTerm, toDate, wholesalerFilter]);

  const fertilizerSummary = useMemo(() => fertilizers.map((fertilizer) => {
    const items = filteredStock.filter((item) => item.fertilizer_type === fertilizer);
    return {
      fertilizer,
      receipts: items.reduce((sum, item) => sum + Number(item.quantity_mts || 0), 0),
      dealers: new Set(items.map((item) => item.dealer_id)).size,
      entries: items.length,
    };
  }), [filteredStock]);

  const visibleSummary = fertilizerSummary.filter((item) => item.entries > 0);
  const totalReceipts = visibleSummary.reduce((sum, item) => sum + item.receipts, 0);
  const dealerSummary = useMemo(() => {
    const map = new Map<string, { dealer: string; receipts: number; entries: number; fertilizers: Set<string> }>();
    for (const item of filteredStock) {
      const key = item.dealer_id || item.dealer_name || 'unknown';
      const current = map.get(key) || {
        dealer: item.dealer_name || 'Unknown dealer',
        receipts: 0,
        entries: 0,
        fertilizers: new Set<string>(),
      };
      current.receipts += Number(item.quantity_mts || 0);
      current.entries += 1;
      current.fertilizers.add(item.fertilizer_type);
      map.set(key, current);
    }
    return Array.from(map.values())
      .map((item) => ({ ...item, fertilizerCount: item.fertilizers.size }))
      .sort((a, b) => b.receipts - a.receipts);
  }, [filteredStock]);
  const wholesalerSummary = useMemo(() => {
    const map = new Map<string, { wholesaler: string; receipts: number; entries: number; dealers: Set<string> }>();
    for (const item of filteredStock) {
      const key = (item.wholesaler_name || 'Not specified').trim() || 'Not specified';
      const current = map.get(key) || {
        wholesaler: key,
        receipts: 0,
        entries: 0,
        dealers: new Set<string>(),
      };
      current.receipts += Number(item.quantity_mts || 0);
      current.entries += 1;
      current.dealers.add(item.dealer_id || item.dealer_name || 'unknown');
      map.set(key, current);
    }
    return Array.from(map.values())
      .map((item) => ({ ...item, dealerCount: item.dealers.size }))
      .sort((a, b) => b.receipts - a.receipts);
  }, [filteredStock]);
  const chartRows = visibleSummary.map((item) => ({
    fertilizer: item.fertilizer,
    Receipts: Number(item.receipts.toFixed(2)),
  }));
  const receiptRows = useVirtualRows(filteredStock, { rowHeight: 34, viewportHeight: 480 });
  const receiptColumnCount = isAdminUser ? 9 : 8;

  const formatDate = (value?: string) => {
    if (!value) return '-';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-IN');
  };

  const exportFilteredReceipts = async () => {
    await downloadWorkbook(
      filteredStock.map((item, index) => ({
        'S.No': index + 1,
        Dealer: titleCase(item.dealer_name || 'Unknown dealer'),
        Fertilizer: item.fertilizer_type,
        'Receipts (MT)': Number(item.quantity_mts || 0),
        Wholesaler: item.wholesaler_name || '',
        'Invoice No.': item.invoice_number || '',
        'Invoice Date': item.invoice_date || '',
        Updated: item.last_updated || '',
      })),
      `fertilizer-receipts-${financialYear}.xlsx`,
      'Filtered Receipts',
      ['Receipts (MT)'],
      [
        ['Financial Year', financialYear],
        ['From Date', fromDate || ''],
        ['To Date', toDate || ''],
        ['Dealer Filter', dealerFilter === 'all' ? 'All dealers' : dealerOptions.find(([id]) => id === dealerFilter)?.[1] || dealerFilter],
        ['Fertilizer Filter', fertilizerFilter === 'all' ? 'All fertilizers' : fertilizerFilter],
        ['Wholesaler Filter', wholesalerFilter === 'all' ? 'All wholesalers' : wholesalerFilter],
        ['Total Entries', filteredStock.length],
        ['Total Receipts (MT)', totalReceipts.toFixed(2)],
      ]
    );
  };

  if (loading) {
    return (
      <PageSkeleton />
    );
  }

  return (
    <div className="space-y-3">
      {isDealerUser ? (
        <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center dark:border-slate-600">
          <Package className="mx-auto mb-3 h-10 w-10 text-gray-300" />
          <p className="font-semibold text-slate-600 dark:text-slate-300">
            Receipts and sales are not available here. Please use the "Stock Receipts & Sales" section to view your receipts and sales.
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <h1 className="flex items-center gap-2 text-xl font-black text-slate-950 dark:text-white sm:text-2xl">
                <Package className="h-6 w-6 text-emerald-600" />
                Fertilizer Tracking
              </h1>
              <p className="mt-0.5 text-xs font-semibold text-slate-600 dark:text-slate-400">
                Fertilizer receipts, dealer load entries, and current balance.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={exportFilteredReceipts}
                disabled={filteredStock.length === 0}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-emerald-700 bg-emerald-700 px-3 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-800 disabled:opacity-50"
              >
                <FileSpreadsheet className="h-4 w-4" />
                Export
              </button>
              {isAdminUser && (
                <button
                  onClick={() => setShowAddForm(true)}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-800"
                >
                  <Plus className="h-4 w-4" />
                  Add Manual Receipt
                </button>
              )}
              <IconButton label="Refresh fertilizer tracking" tone="secondary" onClick={fetchData}>
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              </IconButton>
            </div>
          </div>

          <div className="rounded-lg border border-emerald-100 bg-white p-3 shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-black text-slate-950 dark:text-white">Filters</h2>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Showing {filteredStock.length} of {financialYearStock.length} receipt entries</p>
              </div>
              <IconButton label="Filters" tone="secondary" onClick={() => setFiltersOpen((value) => !value)} className="h-9 w-9">
                <ChevronDown className={`h-3.5 w-3.5 transition ${filtersOpen ? 'rotate-180' : ''}`} />
              </IconButton>
            </div>
          <div className={`${filtersOpen ? 'flex' : 'hidden'} mt-3 flex-col gap-3 md:flex-row md:items-center md:justify-between`}>
            <div className="relative w-full md:max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-8 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 dark:border-slate-600 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-400 dark:focus:ring-emerald-900/40"
                placeholder="Search dealer or invoice"
              />
              {searchTerm && (
                <SearchClearButton onClick={() => setSearchTerm('')} />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-black text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                Financial Year
                <select
                  value={financialYear}
                  onChange={(e) => setFinancialYear(e.target.value)}
                  className="bg-transparent text-slate-950 outline-none dark:text-white"
                >
                  {FINANCIAL_YEAR_OPTIONS.map((year) => (
                    <option key={year} value={year}>{year}</option>
                  ))}
                </select>
              </label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                aria-label="From Date"
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-black text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              />
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                aria-label="To Date"
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-black text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              />
              <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-black text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                Dealer
                <select
                  value={dealerFilter}
                  onChange={(e) => setDealerFilter(e.target.value)}
                  className="max-w-44 bg-transparent text-slate-950 outline-none dark:text-white"
                >
                  <option value="all">All dealers</option>
                  {dealerOptions.map(([dealerId, dealerName]) => (
                    <option key={dealerId} value={dealerId}>{titleCase(dealerName)}</option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-black text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                Fertilizer
                <select
                  value={fertilizerFilter}
                  onChange={(e) => setFertilizerFilter(e.target.value)}
                  className="max-w-40 bg-transparent text-slate-950 outline-none dark:text-white"
                >
                  <option value="all">All fertilizers</option>
                  {fertilizers.map((fertilizer) => (
                    <option key={fertilizer} value={fertilizer}>{fertilizer}</option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-black text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                Wholesaler
                <select
                  value={wholesalerFilter}
                  onChange={(e) => setWholesalerFilter(e.target.value)}
                  className="max-w-44 bg-transparent text-slate-950 outline-none dark:text-white"
                >
                  <option value="all">All wholesalers</option>
                  {WHOLESALER_OPTIONS.map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              </label>
            </div>
          </div>
          </div>

          {showAddForm && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
              <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-xl font-black text-slate-950 dark:text-white">Add Fertilizer Receipt</h2>
                  <button onClick={() => setShowAddForm(false)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800">
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">Dealer</label>
                    <select
                      value={formData.dealer_id}
                      onChange={(e) => { setFieldErrors((prev) => ({ ...prev, dealer_id: undefined })); setFormData({ ...formData, dealer_id: e.target.value }); }}
                      className={`w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:ring-4 dark:bg-slate-800 dark:text-white ${fieldErrors.dealer_id ? 'border-red-400 focus:border-red-500 focus:ring-red-100 dark:border-red-500/70' : 'border-slate-300 focus:border-emerald-500 focus:ring-emerald-100 dark:border-slate-600'}`}
                      aria-invalid={Boolean(fieldErrors.dealer_id)}
                    >
                      <option value="">Select dealer</option>
                      {dealers.map((dealer) => (
                        <option key={dealer.id} value={dealer.id}>
                          {titleCase(dealer.dealer_name)}
                        </option>
                      ))}
                    </select>
                    {fieldErrors.dealer_id && <p className="mt-1 text-xs font-semibold text-red-600 dark:text-red-400" role="alert">{fieldErrors.dealer_id}</p>}
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">Fertilizer</label>
                    <select
                      value={formData.fertilizer_type}
                      onChange={(e) => setFormData({ ...formData, fertilizer_type: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
                    >
                      {fertilizers.map((fertilizer) => (
                        <option key={fertilizer} value={fertilizer}>{fertilizer}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">Receipt Quantity (MT)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={formData.quantity_mts}
                      onChange={(e) => { setFieldErrors((prev) => ({ ...prev, quantity_mts: undefined })); setFormData({ ...formData, quantity_mts: parseFloat(e.target.value) || 0 }); }}
                      className={`w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:ring-4 dark:bg-slate-800 dark:text-white ${fieldErrors.quantity_mts ? 'border-red-400 focus:border-red-500 focus:ring-red-100 dark:border-red-500/70' : 'border-slate-300 focus:border-emerald-500 focus:ring-emerald-100 dark:border-slate-600'}`}
                      aria-invalid={Boolean(fieldErrors.quantity_mts)}
                    />
                    {fieldErrors.quantity_mts && <p className="mt-1 text-xs font-semibold text-red-600 dark:text-red-400" role="alert">{fieldErrors.quantity_mts}</p>}
                  </div>
                </div>
                <div className="mt-4 flex gap-2">
                  <button
                    onClick={() => { setShowAddForm(false); setFieldErrors({}); }}
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleAdd}
                    className="flex-1 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-bold text-white hover:bg-emerald-800"
                  >
                    Save
                  </button>
                </div>
              </div>
            </div>
          )}

          {filteredStock.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center dark:border-slate-600">
              <Package className="mx-auto mb-3 h-10 w-10 text-gray-300" />
              <p className="font-semibold text-slate-600 dark:text-slate-300">No fertilizer receipt entries found.</p>
            </div>
          ) : (
            <>
              <section className="grid gap-2 lg:grid-cols-3">
                <div className="rounded-lg border border-amber-200 bg-gradient-to-br from-amber-50 to-amber-100 p-3 shadow-sm dark:border-amber-800/50 dark:from-amber-950/30 dark:to-amber-900/20">
                  <div className="mb-2 w-fit rounded-lg bg-amber-200 p-2 text-amber-700 dark:bg-amber-800/40 dark:text-amber-300">
                    <Package className="h-5 w-5" />
                  </div>
                  <p className="text-xs font-bold uppercase tracking-wide text-amber-600 dark:text-amber-400">Total Receipts</p>
                  <p className="mt-1 text-2xl font-black text-amber-950 dark:text-amber-100">{totalReceipts.toFixed(2)} MT</p>
                  <p className="mt-0.5 text-xs font-semibold text-amber-800/80 dark:text-amber-300/80">{visibleSummary.length} fertilizer types</p>
                </div>
                <div className="rounded-lg border border-sky-200 bg-gradient-to-br from-sky-50 to-sky-100 p-3 shadow-sm dark:border-sky-800/50 dark:from-sky-950/30 dark:to-sky-900/20">
                  <div className="mb-2 w-fit rounded-lg bg-sky-200 p-2 text-sky-700 dark:bg-sky-800/40 dark:text-sky-300">
                    <ClipboardList className="h-5 w-5" />
                  </div>
                  <p className="text-xs font-bold uppercase tracking-wide text-sky-600 dark:text-sky-400">Receipt Entries</p>
                  <p className="mt-1 text-2xl font-black text-sky-950 dark:text-sky-100">{filteredStock.length}</p>
                  <p className="mt-0.5 text-xs font-semibold text-sky-800/80 dark:text-sky-300/80">Filtered records</p>
                </div>
                <div className="rounded-lg border border-emerald-200 bg-gradient-to-br from-emerald-50 to-emerald-100 p-3 shadow-sm dark:border-emerald-800/50 dark:from-emerald-950/30 dark:to-emerald-900/20">
                  <div className="mb-2 w-fit rounded-lg bg-emerald-200 p-2 text-emerald-700 dark:bg-emerald-800/40 dark:text-emerald-300">
                    <BarChart3 className="h-5 w-5" />
                  </div>
                  <p className="text-xs font-bold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">Dealers Covered</p>
                  <p className="mt-1 text-2xl font-black text-emerald-950 dark:text-emerald-100">{dealerSummary.length}</p>
                  <p className="mt-0.5 text-xs font-semibold text-emerald-800/80 dark:text-emerald-300/80">With matching receipts</p>
                </div>
              </section>

              <section className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-700 dark:bg-slate-900">
                  <h2 className="mb-2 flex items-center gap-2 text-sm font-black text-slate-950 dark:text-white">
                    <BarChart3 className="h-5 w-5 text-amber-600" />
                    Fertilizer-wise Receipts Chart
                  </h2>
                  <div className="h-64 md:h-72">
                    <Suspense fallback={<div className="flex h-full items-center justify-center"><Spinner size="md" className="text-amber-600 dark:text-amber-400" label="Loading" /></div>}>
                      <LazyFertilizerChart data={chartRows} />
                    </Suspense>
                  </div>
              </section>

          <section className="grid gap-3 lg:grid-cols-2">
            <GroupedTotalsTable
              title="Dealer-wise Receipts Total"
              firstColumn="Dealer"
              secondColumn="Fertilizers"
              tone="sky"
              rows={dealerSummary.map((item) => ({
                name: titleCase(item.dealer),
                receipts: item.receipts,
                entries: item.entries,
                count: item.fertilizerCount,
              }))}
            />
            <GroupedTotalsTable
              title="Wholesaler-wise Receipts Total"
              firstColumn="Wholesaler"
              secondColumn="Dealers"
              tone="violet"
              rows={wholesalerSummary.map((item) => ({
                name: item.wholesaler,
                receipts: item.receipts,
                entries: item.entries,
                count: item.dealerCount,
              }))}
            />
          </section>

          <section className="overflow-hidden rounded-lg border border-gray-100 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <div className="border-b border-gray-100 px-3 py-2 dark:border-slate-800">
              <h2 className="text-sm font-black text-slate-950 dark:text-white">Fertilizer-wise Receipts Summary</h2>
            </div>
            <div className="table-scroll">
              <table className="w-full min-w-[520px] text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800">
                  <tr>
                    <th className="px-3 py-2 text-left">Fertilizer</th>
                    <th className="px-3 py-2 text-right">Receipts (MT)</th>
                    <th className="px-3 py-2 text-right">Dealers</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {visibleSummary.map((item) => (
                    <tr key={item.fertilizer}>
                      <td className="px-3 py-2 font-black text-slate-950 dark:text-white">{item.fertilizer}</td>
                      <td className="px-3 py-2 text-right font-black text-emerald-700 dark:text-emerald-300">{item.receipts.toFixed(2)}</td>
                      <td className="px-3 py-2 text-right">{item.dealers}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="overflow-hidden rounded-lg border border-gray-100 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <div className="border-b border-gray-100 px-3 py-2 dark:border-slate-800">
              <h2 className="text-sm font-black text-slate-950 dark:text-white">Fertilizer Receipts</h2>
            </div>
            <div className="table-scroll" {...receiptRows.containerProps}>
              <table className="w-full min-w-[980px] text-xs">
                <thead className="bg-slate-900 text-[10px] uppercase tracking-wide text-white">
                  <tr>
                    <th className="px-2.5 py-2 text-left">S.No</th>
                    <th className="px-2.5 py-2 text-left">Dealer</th>
                    <th className="px-2.5 py-2 text-left">Fertilizer</th>
                    <th className="px-2.5 py-2 text-right">Receipts (MT)</th>
                    <th className="px-2.5 py-2 text-left">Wholesaler</th>
                    <th className="px-2.5 py-2 text-left">Invoice No.</th>
                    <th className="px-2.5 py-2 text-left">Invoice Date</th>
                    <th className="px-2.5 py-2 text-left">Updated</th>
                    {isAdminUser && <th className="px-2.5 py-2 text-center">Delete</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {receiptRows.paddingTop > 0 && (
                    <tr aria-hidden="true">
                      <td colSpan={receiptColumnCount} className="p-0" style={{ height: receiptRows.paddingTop }} />
                    </tr>
                  )}
                  {receiptRows.virtualRows.map(({ row: item, index }) => (
                    <tr key={item.id} className="hover:bg-emerald-50/50 dark:hover:bg-slate-800/60">
                      <td className="px-2.5 py-1.5 font-bold">{index + 1}</td>
                      <td className="max-w-[260px] px-2.5 py-1.5 font-black leading-tight text-slate-950 dark:text-white">{titleCase(item.dealer_name || 'Unknown dealer')}</td>
                      <td className="px-2.5 py-1.5 font-semibold">{item.fertilizer_type}</td>
                      <td className="px-2.5 py-1.5 text-right font-black text-emerald-700 dark:text-emerald-300">
                        {Number(item.quantity_mts || 0).toFixed(2)}
                      </td>
                      <td className="max-w-[220px] truncate px-2.5 py-1.5">{item.wholesaler_name || '-'}</td>
                      <td className="px-2.5 py-1.5">{item.invoice_number || '-'}</td>
                      <td className="px-2.5 py-1.5">{formatDate(item.invoice_date || undefined)}</td>
                      <td className="px-2.5 py-1.5">{formatDate(item.last_updated || undefined)}</td>
                      {isAdminUser && (
                        <td className="px-2.5 py-1.5 text-center">
                          <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                            aria-label="Delete fertilizer receipt"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                  {receiptRows.paddingBottom > 0 && (
                    <tr aria-hidden="true">
                      <td colSpan={receiptColumnCount} className="p-0" style={{ height: receiptRows.paddingBottom }} />
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
            </>
          )}
        </>
      )}
      {confirmDialog}
      <ToastContainer toasts={toast.toasts} removeToast={toast.removeToast} />
    </div>
  );
}

function GroupedTotalsTable({
  title,
  firstColumn,
  secondColumn,
  tone = 'slate',
  rows,
}: {
  title: string;
  firstColumn: string;
  secondColumn: string;
  tone?: 'sky' | 'violet' | 'slate';
  rows: { name: string; receipts: number; entries: number; count: number }[];
}) {
  const toneClass = {
    sky: 'border-sky-200 bg-gradient-to-br from-sky-50 to-sky-100 dark:border-sky-900/60 dark:from-sky-950/30 dark:to-slate-900',
    violet: 'border-violet-200 bg-gradient-to-br from-violet-50 to-violet-100 dark:border-violet-900/60 dark:from-violet-950/30 dark:to-slate-900',
    slate: 'border-slate-200 bg-gradient-to-br from-slate-50 to-slate-100 dark:border-slate-700 dark:from-slate-900 dark:to-slate-950',
  }[tone];

  return (
    <section className={`overflow-hidden rounded-lg border shadow-sm ${toneClass}`}>
      <div className="border-b border-white/70 bg-white/80 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/80">
        <h2 className="text-sm font-black text-slate-950 dark:text-white">{title}</h2>
      </div>
      <div className="table-scroll">
        <table className="w-full min-w-[440px] text-sm">
          <thead className="bg-slate-50 text-[11px] uppercase text-slate-500 dark:bg-slate-800">
            <tr>
              <th className="px-3 py-2 text-left">{firstColumn}</th>
              <th className="px-3 py-2 text-right">Receipts (MT)</th>
              <th className="px-3 py-2 text-right">{secondColumn}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.length > 0 ? (
              rows.map((item) => (
                <tr key={item.name}>
                  <td className="px-3 py-2 font-black text-slate-950 dark:text-white">{item.name}</td>
                  <td className="px-3 py-2 text-right font-black text-slate-700 dark:text-slate-200">{item.receipts.toFixed(2)}</td>
                  <td className="px-3 py-2 text-right">{item.count}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={3} className="px-3 py-4 text-center text-sm font-semibold text-slate-500">
                  No matching receipts.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

async function downloadWorkbook(
  rows: ExcelRow[],
  fileName: string,
  sheetName: string,
  totalColumns: string[],
  summaryRows: Array<[string, string | number]>
) {
  if (!rows.length) return;
  const workbook = await createExcelWorkbook();
  appendSheetWithTotals(workbook, sheetName, rows, totalColumns);
  appendSummarySheet(workbook, `${sheetName} Summary`, [
    ...summaryRows,
    ...totalColumns.map((column): [string, number] => [`Total ${column}`, totalValue(rows, column)]),
    ['Generated On', new Date().toLocaleString('en-IN')],
  ]);
  await saveStyledWorkbook(workbook, fileName);
}
