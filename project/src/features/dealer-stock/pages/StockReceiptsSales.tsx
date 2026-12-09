import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FileSpreadsheet, Filter, Search } from 'lucide-react';
import { fetchAllRows } from '../../../shared/lib/pagedFetch';
import {
  FINANCIAL_YEARS,
  StockCategory,
  StockInventoryLine,
  financialYearForDate,
  financialYearRange,
} from '../lib/stockInventory';
import { IconButton } from '../../../shared/components/ui/DesignSystem';
import { SearchClearButton } from '../../../shared/components/ui/SearchClearButton';
import { appendSheetWithTotals, appendSummarySheet, totalValue } from '../lib/excelTotals';
import { createExcelWorkbook, saveStyledWorkbook } from '../../../shared/utils/styledExcel';
import { Spinner } from '../../../shared/components/ui/Spinner';
import { ToastContainer, useToast } from '../../../shared/components/ui/Toast';
import { useLanguage } from '../../../shared/context/LanguageContext';

type DealerProfile = {
  id: string;
  dealer_name: string;
  ifms_id: string;
};

type AdminStockRecord = StockInventoryLine & {
  dealers?: DealerProfile | null;
};

const categoryLabels: Record<StockCategory, string> = {
  fertilizer: 'Fertilizer',
  seed: 'Seed',
  pesticide: 'Pesticide',
};

export default function StockReceiptsSales() {
  const { t } = useLanguage();
  const toast = useToast();
  const [records, setRecords] = useState<AdminStockRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [financialYear, setFinancialYear] = useState(financialYearForDate());
  const [category, setCategory] = useState<'all' | StockCategory>('all');
  const [entryType, setEntryType] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [dataLoaded, setDataLoaded] = useState(false);

  const fetchData = useCallback(async () => {
    const range = financialYearRange(financialYear);
    setLoading(true);
    const { data, error } = await fetchAllRows<AdminStockRecord>({
      table: 'stock_inventory_lines',
      columns: '*, dealers(id, dealer_name, ifms_id)',
      order: [
        { column: 'report_date', ascending: false },
        { column: 'created_at', ascending: false },
      ],
      applyFilters: (q) => q.gte('report_date', range.start).lte('report_date', range.end),
    });

    if (error) {
      console.error(error);
      setRecords([]);
    } else {
      setRecords(data || []);
    }
    setDataLoaded(true);
    setLoading(false);
  }, [financialYear]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const filteredRecords = useMemo(() => {
    const search = searchTerm.trim().toLowerCase();
    return records.filter((record) => {
      const dealerName = record.firm_name || record.dealers?.dealer_name || '';
      const ifms = record.ifms_id || record.dealers?.ifms_id || '';
      const haystack = [
        dealerName,
        ifms,
        record.product_type,
        record.crop,
        record.variety,
        record.company_name,
        record.technical_name,
        record.formulation,
        record.lot_number,
        record.batch_number,
        record.invoice_no,
        record.remarks,
      ].join(' ').toLowerCase();
      return (
        (category === 'all' || record.category === category) &&
        (entryType === 'all' || (record.entry_type || 'daily_stock') === entryType) &&
        (!fromDate || (record.report_date || '') >= fromDate) &&
        (!toDate || (record.report_date || '') <= toDate) &&
        (!search || haystack.includes(search))
      );
    });
  }, [category, entryType, fromDate, records, searchTerm, toDate]);

  const latestClosingRecords = useMemo(() => {
    const latestByKey = new Map<string, AdminStockRecord>();
    for (const row of filteredRecords) {
      const dealerKey = row.dealer_id || row.firm_name || 'unknown';
      const productKey = `${row.category}:${(row.product_type || '').trim().toLowerCase()}`;
      const key = `${dealerKey}::${productKey}`;
      const existing = latestByKey.get(key);
      if (!existing || (row.report_date || '') > (existing.report_date || '')) {
        latestByKey.set(key, row);
      }
    }
    return Array.from(latestByKey.values());
  }, [filteredRecords]);

  const summary = useMemo(() => {
    const earliestByKey = new Map<string, AdminStockRecord>();
    for (const row of filteredRecords) {
      const dealerKey = row.dealer_id || row.firm_name || 'unknown';
      const productKey = `${row.category}:${(row.product_type || '').trim().toLowerCase()}`;
      const key = `${dealerKey}::${productKey}`;
      const existing = earliestByKey.get(key);
      if (!existing || (row.report_date || '') < (existing.report_date || '')) {
        earliestByKey.set(key, row);
      }
    }
    const opening = Array.from(earliestByKey.values()).reduce((sum, row) => sum + Number(row.opening_balance || 0), 0);
    const received = filteredRecords.reduce((sum, row) => sum + Number(row.receipts || 0), 0);
    const sold = filteredRecords.reduce((sum, row) => sum + Number(row.sales || 0), 0);
    const closing = latestClosingRecords.reduce((sum, row) => sum + Number(row.closing_balance || 0), 0);
    const dealerCount = new Set(filteredRecords.map((row) => row.dealer_id).filter(Boolean)).size;
    const productCount = new Set(filteredRecords.map((row) => `${row.category}-${row.product_type}`).filter(Boolean)).size;
    return {
      opening,
      received,
      sold,
      closing,
      entries: filteredRecords.length,
      dealers: dealerCount,
      products: productCount,
    };
  }, [filteredRecords, latestClosingRecords]);

  const categoryChart = useMemo(() => {
    if (!dataLoaded) return [];
    const map = new Map<string, number>();
    latestClosingRecords.forEach((record) => {
      const label = categoryLabels[record.category];
      map.set(label, (map.get(label) || 0) + Number(record.closing_balance || 0));
    });
    return [...map.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  }, [latestClosingRecords, dataLoaded]);

  const movementChart = useMemo(() => {
    if (!dataLoaded) return [];
    return [
      { label: 'Received', value: summary.received },
      { label: 'Sold', value: summary.sold },
      { label: 'Closing', value: summary.closing },
    ];
  }, [summary, dataLoaded]);

  const productChart = useMemo(() => {
    if (!dataLoaded) return [];
    const map = new Map<string, number>();
    filteredRecords.forEach((record) => {
      const key = record.product_type || 'Unknown';
      map.set(key, (map.get(key) || 0) + Number(record.receipts || 0) + Number(record.sales || 0));
    });
    return [...map.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, 8);
  }, [filteredRecords, dataLoaded]);

  const dealerChart = useMemo(() => {
    if (!dataLoaded) return [];
    const map = new Map<string, number>();
    latestClosingRecords.forEach((record) => {
      const key = record.firm_name || record.dealers?.dealer_name || 'Unknown dealer';
      map.set(key, (map.get(key) || 0) + Number(record.closing_balance || 0));
    });
    return [...map.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, 8);
  }, [latestClosingRecords, dataLoaded]);

  const exportToExcel = async () => {
    if (!filteredRecords.length) {
      toast.showWarning('Nothing to export', 'No data to export');
      return;
    }
    const rows = filteredRecords.map((record) => ({
      'Financial Year': record.financial_year || financialYearForDate(record.report_date),
      'Entry Date': record.report_date || '',
      Category: categoryLabels[record.category],
      'Entry Type': record.entry_type || 'daily_stock',
      'Firm Name': record.firm_name || record.dealers?.dealer_name || '',
      'IFMS ID': record.ifms_id || record.dealers?.ifms_id || '',
      'Product Name': record.product_type,
      Crop: record.crop || '',
      'Variety / Hybrid': record.variety || '',
      'Lot Number': record.lot_number || '',
      'Batch Number': record.batch_number || '',
      'Company Name': record.company_name || '',
      'Technical Name': record.technical_name || '',
      Formulation: record.formulation || '',
      'Opening Stock': record.opening_balance,
      'Received Quantity': record.receipts,
      'Sold Quantity': record.sales,
      'Closing Stock': record.closing_balance,
      Unit: record.unit || '',
      'Invoice No': record.invoice_no || '',
      'Invoice Date': record.invoice_date || '',
      Supplier: record.supplier || '',
      Remarks: record.remarks || '',
    }));
    const workbook = await createExcelWorkbook();
    const totalColumns = ['Opening Stock', 'Received Quantity', 'Sold Quantity', 'Closing Stock'];
    appendSheetWithTotals(workbook, 'Stock Receipts Sales', rows, totalColumns);
    appendSummarySheet(workbook, 'Stock Receipts & Sales Summary', [
      ['Financial Year', financialYear],
      ['From Date', fromDate || financialYearRange(financialYear).start],
      ['To Date', toDate || financialYearRange(financialYear).end],
      ['Category', category === 'all' ? 'All categories' : categoryLabels[category]],
      ['Entry Type', entryType === 'all' ? 'All entry types' : entryType],
      ['Search', searchTerm || ''],
      ['Total Entries', rows.length],
      ['Total Opening Stock', totalValue(rows, 'Opening Stock')],
      ['Total Received Quantity', totalValue(rows, 'Received Quantity')],
      ['Total Sold Quantity', totalValue(rows, 'Sold Quantity')],
      ['Total Closing Stock', totalValue(rows, 'Closing Stock')],
      ['Generated On', new Date().toLocaleString('en-IN')],
    ]);
    await saveStyledWorkbook(workbook, `stock-receipts-sales-${financialYear}.xlsx`);
  };

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-wide text-emerald-700 dark:text-emerald-300">{t('Admin stock module', 'అడ్మిన్ స్టాక్ మాడ్యూల్')}</p>
            <h1 className="text-2xl font-black text-slate-950 dark:text-white">{t('Stock Receipts & Sales', 'స్టాక్ రసీదులు & అమ్మకాలు')}</h1>
            <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">{t('All dealers, all categories, date-wise daily stock entries.', 'అన్ని డీలర్లు, అన్ని వర్గాలు, తేదీల వారీగా రోజువారీ స్టాక్ నమోదులు.')}</p>
          </div>
          <IconButton label={t('Export all/filtered data to Excel', 'అన్ని/ఫిల్టర్ చేసిన డేటాను ఎక్సెల్‌కు ఎగుమతి చేయండి')} tone="excel" onClick={exportToExcel}>
            <FileSpreadsheet className="h-4 w-4" />
          </IconButton>
        </div>
      </section>

      <section className="grid gap-3 md:grid-cols-4 lg:grid-cols-7">
        <SummaryCard label={t('Total Opening Stock', 'మొత్తం ప్రారంభ నిల్వ')} value={summary.opening.toFixed(2)} />
        <SummaryCard label={t('Total Received', 'మొత్తం అందుకున్నవి')} value={summary.received.toFixed(2)} />
        <SummaryCard label={t('Total Sold', 'మొత్తం అమ్మినవి')} value={summary.sold.toFixed(2)} />
        <SummaryCard label={t('Current Closing Stock', 'ప్రస్తుత ముగింపు నిల్వ')} value={summary.closing.toFixed(2)} />
        <SummaryCard label={t('Total Entries', 'మొత్తం నమోదులు')} value={String(summary.entries)} />
        <SummaryCard label={t('Dealers', 'డీలర్లు')} value={String(summary.dealers)} />
        <SummaryCard label={t('Products', 'ఉత్పత్తులు')} value={String(summary.products)} />
      </section>

      <section className="grid gap-3 lg:grid-cols-4">
        <AdminChartCard title={t('Category-wise Closing Stock', 'వర్గాల వారీగా ముగింపు నిల్వ')} data={categoryChart} tone="emerald" />
        <AdminChartCard title={t('Stock Movement', 'స్టాక్ కదలికలు')} data={movementChart} tone="slate" />
        <AdminChartCard title={t('Top Products', 'అగ్ర ఉత్పత్తులు')} data={productChart} tone="amber" />
        <AdminChartCard title={t('Dealer Stock Ranking', 'డీలర్ స్టాక్ ర్యాంకింగ్')} data={dealerChart} tone="red" />
      </section>

      <section className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm">
        <div className="mb-3 flex items-center gap-2">
          <Filter className="h-5 w-5 text-emerald-700 dark:text-emerald-300" />
          <h2 className="text-base font-black text-slate-950 dark:text-white">{t('Filters', 'ఫిల్టర్లు')}</h2>
        </div>
        <div className="grid gap-2 md:grid-cols-7">
          <select value={financialYear} onChange={(event) => setFinancialYear(event.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm font-bold">
            {FINANCIAL_YEARS.map((year) => <option key={year} value={year}>{year}</option>)}
          </select>
          <input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm font-bold" aria-label={t('From Date', 'ప్రారంభ తేదీ')} />
          <input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm font-bold" aria-label={t('To Date', 'ముగింపు తేదీ')} />
          <select value={category} onChange={(event) => setCategory(event.target.value as 'all' | StockCategory)} className="rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm font-bold">
            <option value="all">{t('All categories', 'అన్ని వర్గాలు')}</option>
            <option value="fertilizer">{t('Fertilizer', 'ఎరువులు')}</option>
            <option value="seed">{t('Seed', 'విత్తనాలు')}</option>
            <option value="pesticide">{t('Pesticide', 'పురుగుమందులు')}</option>
          </select>
          <select value={entryType} onChange={(event) => setEntryType(event.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm font-bold">
            <option value="all">{t('All entry types', 'అన్ని నమోదు రకాలు')}</option>
            <option value="daily_stock">{t('Daily Stock', 'రోజువారీ నిల్వ')}</option>
            <option value="receipt">{t('Receipt', 'రసీదు')}</option>
            <option value="sale">{t('Sale', 'అమ్మకం')}</option>
          </select>
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <input value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder={t('Search dealer, product, batch', 'డీలర్, ఉత్పత్తి, బ్యాచ్ వెతకండి')} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 py-2 pl-9 pr-8 text-sm font-bold" />
            {searchTerm && <SearchClearButton onClick={() => setSearchTerm('')} />}
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm">
        <div className="border-b border-slate-100 dark:border-slate-800 p-4">
          <h2 className="text-base font-black text-slate-950 dark:text-white">{t('Daily Stock History | Receipts History | Sales History', 'రోజువారీ నిల్వ చరిత్ర | రసీదుల చరిత్ర | అమ్మకాల చరిత్ర')}</h2>
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{t('Sorted by entry date descending.', 'నమోదు తేదీ అవరోహణ క్రమంలో అమర్చబడింది.')}</p>
        </div>
        {loading ? (
          <div className="flex h-48 items-center justify-center">
            <Spinner size="xl" className="text-emerald-600 dark:text-emerald-400" label={t('Loading', 'లోడ్ అవుతోంది')} />
          </div>
        ) : (
          <div className="table-scroll">
            <table className="w-full min-w-[1400px] text-sm">
              <thead className="bg-slate-900 text-white">
                <tr>
                  {[
                    t('Financial Year', 'ఆర్థిక సంవత్సరం'),
                    t('Entry Date', 'నమోదు తేదీ'),
                    t('Category', 'వర్గం'),
                    t('Firm Name', 'సంస్థ పేరు'),
                    t('IFMS ID', 'IFMS ఐడీ'),
                    t('Product/Crop/Variety Name', 'ఉత్పత్తి/పంట/రకం పేరు'),
                    t('Opening Stock', 'ప్రారంభ నిల్వ'),
                    t('Received Quantity', 'అందుకున్న పరిమాణం'),
                    t('Sold Quantity', 'అమ్మిన పరిమాణం'),
                    t('Closing Stock', 'ముగింపు నిల్వ'),
                    t('Unit', 'యూనిట్'),
                    t('Batch/Lot/Invoice', 'బ్యాచ్/లాట్/ఇన్‌వాయిస్'),
                    t('Remarks', 'వ్యాఖ్యలు'),
                  ].map((head) => (
                    <th key={head} className="px-3 py-2 text-left">{head}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredRecords.map((record) => (
                  <tr key={record.id}>
                    <td className="px-3 py-2 font-bold">{record.financial_year || financialYearForDate(record.report_date)}</td>
                    <td className="px-3 py-2">{record.report_date}</td>
                    <td className="px-3 py-2">
                      {record.category === 'fertilizer' ? t('Fertilizer', 'ఎరువులు') : record.category === 'seed' ? t('Seed', 'విత్తనాలు') : record.category === 'pesticide' ? t('Pesticide', 'పురుగుమందులు') : record.category}
                    </td>
                    <td className="px-3 py-2">{record.firm_name || record.dealers?.dealer_name || '-'}</td>
                    <td className="px-3 py-2">{record.ifms_id || record.dealers?.ifms_id || '-'}</td>
                    <td className="px-3 py-2 font-black">{[record.product_type, record.crop, record.variety].filter(Boolean).join(' / ')}</td>
                    <td className="px-3 py-2 text-right">{Number(record.opening_balance || 0).toFixed(2)}</td>
                    <td className="px-3 py-2 text-right">{Number(record.receipts || 0).toFixed(2)}</td>
                    <td className="px-3 py-2 text-right">{Number(record.sales || 0).toFixed(2)}</td>
                    <td className="px-3 py-2 text-right font-black">{Number(record.closing_balance || 0).toFixed(2)}</td>
                    <td className="px-3 py-2">{record.unit || '-'}</td>
                    <td className="px-3 py-2">{record.lot_number || record.batch_number || record.invoice_no || '-'}</td>
                    <td className="px-3 py-2">{record.remarks || '-'}</td>
                  </tr>
                ))}
                {!filteredRecords.length && (
                  <tr>
                    <td colSpan={13} className="px-3 py-10 text-center text-sm font-semibold text-slate-500 dark:text-slate-400">{t('No stock records match the selected filters.', 'ఎంచుకున్న ఫిల్టర్లకు సరిపోలే స్టాక్ రికార్డులు లేవు.')}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <ToastContainer toasts={toast.toasts} removeToast={toast.removeToast} />
    </div>
  );
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-emerald-100 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 p-3 text-emerald-900 dark:text-emerald-200 shadow-sm">
      <p className="text-[10px] font-black uppercase tracking-wide opacity-75">{label}</p>
      <p className="mt-1 text-xl font-black">{value}</p>
    </div>
  );
}

function AdminChartCard({ title, data, tone }: { title: string; data: { label: string; value: number }[]; tone: 'emerald' | 'slate' | 'amber' | 'red' }) {
  const { t } = useLanguage();
  const max = Math.max(...data.map((item) => Math.abs(item.value)), 1);
  const color = tone === 'emerald' ? 'bg-emerald-600' : tone === 'amber' ? 'bg-amber-500' : tone === 'red' ? 'bg-red-600' : 'bg-slate-800';

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-sm">
      <h3 className="mb-2 text-sm font-black text-slate-950 dark:text-white">{title}</h3>
      {data.length ? (
        <div className="space-y-2">
          {data.map((item) => (
            <div key={item.label}>
              <div className="mb-1 flex items-center justify-between gap-2 text-[11px] font-black">
                <span className="truncate text-slate-700 dark:text-slate-200">{item.label}</span>
                <span className="shrink-0 text-slate-500 dark:text-slate-400">{item.value.toFixed(2)}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.max(4, Math.min(100, (Math.abs(item.value) / max) * 100))}%` }} />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 p-3 text-center text-xs font-bold text-slate-500 dark:text-slate-400">{t('No chart data.', 'చార్ట్ డేటా అందుబాటులో లేదు.')}</div>
      )}
    </div>
  );
}
