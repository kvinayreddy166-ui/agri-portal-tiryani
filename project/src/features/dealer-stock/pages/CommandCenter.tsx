import { localTodayDate } from '../../../shared/utils/dateUtils';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ClipboardList, Filter, PackageCheck, RefreshCw } from 'lucide-react';
import { StockManagement } from './StockManagement';
import { StockInventory } from './StockInventory';
import { IconButton } from '../../../shared/components/ui/DesignSystem';
import { DateClearButton } from '../../../shared/components/ui/DateInput';
import { useAuth } from '../../../shared/context/AuthContext';
import { useLanguage } from '../../../shared/context/LanguageContext';
import { supabase } from '../../../shared/lib/supabase';
import { fetchAllRows } from '../../../shared/lib/pagedFetch';
import {
  CATEGORY_UNITS,
  FINANCIAL_YEARS,
  StockCategory,
  StockInventoryLine,
  financialYearForDate,
  financialYearRange,
} from '../lib/stockInventory';

type StockTab = 'fertilizer' | 'inventory';
type SubmissionTab = 'updated' | 'pending';
type CategoryFilter = 'all' | StockCategory;

type DealerRow = {
  id: string;
  dealer_name: string;
  dealer_category?: StockCategory | null;
  expiry_date?: string | null;
  location?: string | null;
  phone_number?: string | null;
  last_login_at?: string | null;
};

type StockRow = StockInventoryLine & {
  created_at?: string;
  updated_at?: string;
};

type AdminFilters = {
  category: CategoryFilter;
  financialYear: string;
  fromDate: string;
  toDate: string;
  product: string;
  dealer: string;
  village: string;
  submissionStatus: 'all' | 'updated' | 'pending';
  idleDays: number;
};


const CATEGORY_LABELS: Record<StockCategory, string> = {
  fertilizer: 'Fertilizer',
  seed: 'Seed',
  pesticide: 'Pesticide',
};

function today() {
  return localTodayDate();
}

export default function StockAnalytics() {
  const { isDealerUser } = useAuth();
  const { t } = useLanguage();
  const [stockTab, setStockTab] = useState<StockTab>('fertilizer');
  const [dealerMonitoringOpen, setDealerMonitoringOpen] = useState(false);
  const [stockToolsOpen, setStockToolsOpen] = useState(false);

  if (isDealerUser) {
    return <StockManagement />;
  }

  return (
    <div className="max-w-full space-y-4 overflow-hidden bg-[#F2F7F3] dark:bg-slate-950">
      <div>
        <h2 className="text-xl font-black text-slate-950 dark:text-white sm:text-2xl">{t('Officer Command Center', 'అధికారుల కమాండ్ సెంటర్')}</h2>
        <p className="mt-0.5 text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Dealer monitoring and stock analytics at a glance.', 'డీలర్ల పర్యవేక్షణ మరియు స్టాక్ విశ్లేషణ ఒక్కచూపులో.')}</p>
      </div>

      <section className="overflow-hidden rounded-xl border border-indigo-200/70 bg-gradient-to-br from-indigo-50 via-indigo-50/60 to-indigo-50/25 shadow-sm shadow-indigo-100/40 dark:border-indigo-900/50 dark:from-indigo-950/30 dark:via-slate-900 dark:to-slate-900">
        <button
          type="button"
          onClick={() => setDealerMonitoringOpen((value) => !value)}
          className={`flex w-full items-center justify-between gap-3 bg-indigo-100/50 px-4 py-3 text-left dark:bg-indigo-950/60 ${dealerMonitoringOpen ? 'border-b border-indigo-100 dark:border-indigo-900/50' : ''}`}
        >
          <div>
            <p className="text-[10px] font-black uppercase tracking-wide text-indigo-600 dark:text-indigo-300">{t('Command Center', 'కమాండ్ సెంటర్')}</p>
            <h3 className="text-base font-black text-slate-950 dark:text-white">{t('Dealer Monitoring', 'డీలర్ల పర్యవేక్షణ')}</h3>
          </div>
          <ChevronDown className={`h-5 w-5 text-indigo-600 transition dark:text-indigo-300 ${dealerMonitoringOpen ? 'rotate-180' : ''}`} />
        </button>

        {dealerMonitoringOpen && (
          <div className="p-2 sm:p-3">
            <CommandCenter />
          </div>
        )}
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70">
        <button
          type="button"
          onClick={() => setStockToolsOpen((value) => !value)}
          className="flex w-full items-center justify-between gap-3 px-3 py-3 text-left"
        >
          <div>
            <p className="text-xs font-black uppercase tracking-wide text-emerald-700 dark:text-emerald-300">{t('Stock Analytics', 'స్టాక్ విశ్లేషణ')}</p>
            <h3 className="text-base font-black text-slate-950 dark:text-white">{t('Fertilizer Tracking & Stock Inventory', 'ఎరువుల ట్రాకింగ్ & స్టాక్ ఇన్వెంటరీ')}</h3>
          </div>
          <ChevronDown className={`h-5 w-5 text-slate-700 dark:text-slate-300 transition ${stockToolsOpen ? 'rotate-180' : ''}`} />
        </button>

        {stockToolsOpen && (
          <div className="space-y-3 border-t border-slate-200 dark:border-slate-700 p-2 sm:p-3">
            <div className="flex gap-2 overflow-x-auto pb-1">
              <StockSwitch
                title={t('Fertilizer Tracking', 'ఎరువుల ట్రాకింగ్')}
                description={t('Track fertilizer stock and movements', 'ఎరువుల నిల్వలు మరియు కదలికలను ట్రాక్ చేయండి')}
                active={stockTab === 'fertilizer'}
                tone="red"
                icon={<PackageCheck className="h-5 w-5" />}
                onClick={() => setStockTab('fertilizer')}
              />
              <StockSwitch
                title={t('Stock Inventory', 'స్టాక్ ఇన్వెంటరీ')}
                description={t('View and manage stock inventory', 'స్టాక్ ఇన్వెంటరీని వీక్షించండి మరియు నిర్వహించండి')}
                active={stockTab === 'inventory'}
                tone="green"
                icon={<ClipboardList className="h-5 w-5" />}
                onClick={() => setStockTab('inventory')}
              />
            </div>
            {stockTab === 'fertilizer' ? <StockManagement /> : <StockInventory />}
          </div>
        )}
      </section>
    </div>
  );
}

function CommandCenter() {
  const { t } = useLanguage();
  const [dealers, setDealers] = useState<DealerRow[]>([]);
  const [stockRows, setStockRows] = useState<StockRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [submissionTab, setSubmissionTab] = useState<SubmissionTab>('updated');
  const [filters, setFilters] = useState<AdminFilters>({
    category: 'all',
    financialYear: financialYearForDate(),
    fromDate: '',
    toDate: '',
    product: 'all',
    dealer: 'all',
    village: 'all',
    submissionStatus: 'all',
    idleDays: 3,
  });

  const loadData = useCallback(async () => {
    const range = financialYearRange(filters.financialYear);
    setLoading(true);
    const [dealersRes, stockRes] = await Promise.all([
      fetchAllRows<DealerRow>({
        table: 'dealers',
        columns: 'id, dealer_name, dealer_category, expiry_date, location, phone_number, last_login_at',
        order: [{ column: 'dealer_name', ascending: true }],
      }),
      fetchAllRows<Record<string, unknown>>({
        table: 'stock_inventory_lines',
        columns: 'id, dealer_id, category, product_type, opening_balance, receipts, total, sales, closing_balance, report_date, report_month, created_at, updated_at',
        order: [{ column: 'report_date', ascending: false }],
        applyFilters: (q) => q.gte('report_date', range.start).lte('report_date', range.end),
      }),
    ]);

    if (dealersRes.error) {
      console.error(dealersRes.error);
      setDealers([]);
    } else {
      setDealers(dealersRes.data || []);
    }

    if (stockRes.error) {
      console.error(stockRes.error);
      setStockRows([]);
    } else {
      setStockRows((stockRes.data || []).map((row) => ({
        ...row,
        category: row.category as StockCategory,
        entry_type: 'daily_stock' as const,
        financial_year: financialYearForDate(String(row.report_date || '')),
        unit: CATEGORY_UNITS[row.category as StockCategory]?.[0],
      })) as unknown as StockRow[]);
    }
    setLoading(false);
  }, [filters.financialYear]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    let reloadTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleReload = () => {
      if (reloadTimer) clearTimeout(reloadTimer);
      reloadTimer = setTimeout(() => {
        reloadTimer = null;
        void loadData();
      }, 500);
    };

    const channel = supabase
      .channel('command-center-stock-inventory')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stock_inventory_lines' }, scheduleReload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'dealers' }, scheduleReload)
      .subscribe();

    return () => {
      if (reloadTimer) clearTimeout(reloadTimer);
      void supabase.removeChannel(channel);
    };
  }, [loadData]);

  const dealerMap = useMemo(() => new Map(dealers.map((dealer) => [dealer.id, dealer])), [dealers]);
  const productOptions = useMemo(() => unique(stockRows.map((row) => row.product_type).filter(Boolean)), [stockRows]);
  const dealerOptions = useMemo(() => dealers.map((dealer) => ({ id: dealer.id, name: dealer.dealer_name })).sort((a, b) => a.name.localeCompare(b.name)), [dealers]);
  const villageOptions = useMemo(() => unique(dealers.map((dealer) => dealer.location || '').filter(Boolean)), [dealers]);
  const submittedToday = useMemo(() => new Set(stockRows.filter((row) => row.report_date === today()).map((row) => row.dealer_id || '')), [stockRows]);
  const loggedInToday = useMemo(() => new Set(dealers.filter((dealer) => dateOnly(dealer.last_login_at) === today()).map((dealer) => dealer.id)), [dealers]);
  const activeToday = useMemo(() => new Set([...submittedToday, ...loggedInToday]), [loggedInToday, submittedToday]);

  const filteredDealers = useMemo(() => dealers.filter((dealer) => (
    (filters.category === 'all' || (dealer.dealer_category || 'fertilizer') === filters.category) &&
    (filters.dealer === 'all' || dealer.id === filters.dealer) &&
    (filters.village === 'all' || dealer.location === filters.village) &&
    (filters.submissionStatus === 'all' ||
      (filters.submissionStatus === 'updated' ? activeToday.has(dealer.id) : !activeToday.has(dealer.id)))
  )), [activeToday, dealers, filters.category, filters.dealer, filters.submissionStatus, filters.village]);

  const filteredRows = useMemo(() => stockRows.filter((row) => {
    const dealer = dealerMap.get(row.dealer_id || '');
    const rowDate = row.report_date || '';
    return (
      (filters.category === 'all' || row.category === filters.category) &&
      (!filters.fromDate || rowDate >= filters.fromDate) &&
      (!filters.toDate || rowDate <= filters.toDate) &&
      (filters.product === 'all' || row.product_type === filters.product) &&
      (filters.dealer === 'all' || row.dealer_id === filters.dealer) &&
      (filters.village === 'all' || dealer?.location === filters.village) &&
      (filters.submissionStatus === 'all' ||
        (filters.submissionStatus === 'updated' ? activeToday.has(row.dealer_id || '') : !activeToday.has(row.dealer_id || '')))
    );
  }), [activeToday, dealerMap, filters, stockRows]);

  const lastByDealer = useMemo(() => buildLastByDealer(stockRows), [stockRows]);
  const licenseRows = useMemo(() => buildLicenseRows(filteredDealers), [filteredDealers]);
  const licenseCounters = useMemo(() => buildLicenseCounters(filteredDealers), [filteredDealers]);
  const expiredLicenses = useMemo(() => licenseRows.filter((row) => row.status === 'Expired'), [licenseRows]);
  const expiringLicenses = useMemo(() => licenseRows.filter((row) => row.status === 'Expiring in 60 days'), [licenseRows]);
  const submissionRows = useMemo(() => buildSubmissionRows(filteredDealers, lastByDealer, activeToday, submittedToday, submissionTab), [activeToday, filteredDealers, lastByDealer, submissionTab, submittedToday]);
  const nilStockRows = useMemo(() => buildNilStockRows(filteredDealers, filteredRows), [filteredDealers, filteredRows]);
  const idleRows = useMemo(() => buildIdleRows(filteredDealers, lastByDealer, filters.idleDays), [filteredDealers, filters.idleDays, lastByDealer]);
  const ureaNoSalesRows = useMemo(() => buildUreaNoSalesRows(filteredDealers, filteredRows, filters.idleDays), [filteredDealers, filteredRows, filters.idleDays]);
  const ureaStockRows = useMemo(() => buildUreaStockRanking(filteredDealers, filteredRows), [filteredDealers, filteredRows]);
  const ureaSalesRows = useMemo(() => buildUreaSalesRanking(filteredDealers, filteredRows), [filteredDealers, filteredRows]);
  const weeklyReceipts = useMemo(() => buildWeeklyReceiptRanking(filteredRows, dealerMap), [dealerMap, filteredRows]);
  const weeklyTopSellers = useMemo(() => buildWeeklyTopSellers(filteredRows, dealerMap), [dealerMap, filteredRows]);

  return (
    <div className="space-y-3">
      <section className="rounded-xl border border-emerald-200/70 bg-gradient-to-br from-emerald-50 via-emerald-50/60 to-emerald-50/25 p-3 shadow-sm shadow-emerald-100/50 dark:border-emerald-900/50 dark:from-emerald-950/30 dark:via-slate-900 dark:to-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-black uppercase tracking-wide text-emerald-700 dark:text-emerald-300">{t('Filters', 'ఫిల్టర్లు')}</p>
            <h1 className="text-base font-black text-slate-950 dark:text-white">{t('Monitoring Filters', 'పర్యవేక్షణ ఫిల్టర్లు')}</h1>
          </div>
          <div className="flex items-center gap-2">
            <IconButton label={t('Refresh command center', 'కమాండ్ సెంటర్‌ను రిఫ్రెష్ చేయండి')} tone="secondary" onClick={loadData} className="h-9 w-9">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </IconButton>
            <IconButton label={t('Filters', 'ఫిల్టర్లు')} tone="secondary" onClick={() => setFiltersOpen((value) => !value)} className="h-9 w-9">
              {filtersOpen ? <ChevronDown className="h-3.5 w-3.5 rotate-180 transition" /> : <Filter className="h-3.5 w-3.5" />}
            </IconButton>
          </div>
        </div>
        <div className={`${filtersOpen ? 'grid' : 'hidden'} mt-3 gap-2 md:grid-cols-4 xl:grid-cols-8`}>
          <Select label={t('Category', 'వర్గం')} value={filters.category} onChange={(value) => setFilters((current) => ({ ...current, category: value as CategoryFilter }))} options={['all', 'fertilizer', 'seed', 'pesticide']} display={(val) => val === 'all' ? t('All', 'అన్నీ') : val === 'fertilizer' ? t('Fertilizer', 'ఎరువులు') : val === 'seed' ? t('Seed', 'విత్తనాలు') : val === 'pesticide' ? t('Pesticide', 'పురుగుమందులు') : val} />
          <Select label={t('Financial Year', 'ఆర్థిక సంవత్సరం')} value={filters.financialYear} onChange={(value) => setFilters((current) => ({ ...current, financialYear: value }))} options={[...FINANCIAL_YEARS]} />
          <Input label={t('From Date', 'ప్రారంభ తేదీ')} type="date" value={filters.fromDate} onChange={(value) => setFilters((current) => ({ ...current, fromDate: value }))} />
          <Input label={t('To Date', 'ముగింపు తేదీ')} type="date" value={filters.toDate} onChange={(value) => setFilters((current) => ({ ...current, toDate: value }))} />
          <Select label={t('Product', 'ఉత్పత్తి')} value={filters.product} onChange={(value) => setFilters((current) => ({ ...current, product: value }))} options={['all', ...productOptions]} display={(val) => val === 'all' ? t('All', 'అన్నీ') : val} />
          <Select label={t('Dealer', 'డీలర్')} value={filters.dealer} onChange={(value) => setFilters((current) => ({ ...current, dealer: value }))} options={['all', ...dealerOptions.map((dealer) => dealer.id)]} display={(value) => value === 'all' ? t('All dealers', 'అన్ని డీలర్లు') : dealerOptions.find((dealer) => dealer.id === value)?.name || value} />
          <Select label={t('Village', 'గ్రామం')} value={filters.village} onChange={(value) => setFilters((current) => ({ ...current, village: value }))} options={['all', ...villageOptions]} display={(val) => val === 'all' ? t('All', 'అన్నీ') : val} />
          <Select label={t('Submission', 'సమర్పణ')} value={filters.submissionStatus} onChange={(value) => setFilters((current) => ({ ...current, submissionStatus: value as AdminFilters['submissionStatus'] }))} options={['all', 'updated', 'pending']} display={(val) => val === 'all' ? t('All', 'అన్నీ') : val === 'updated' ? t('Updated', 'నవీకరించబడింది') : val === 'pending' ? t('Pending', 'పెండింగ్') : val} />
        </div>
      </section>

      {loading && <div className="rounded-xl border border-emerald-100 dark:border-emerald-900 bg-white dark:bg-slate-900 p-4 text-sm font-bold text-slate-500 dark:text-slate-400 shadow-sm">{t('Loading command center...', 'కమాండ్ సెంటర్ లోడ్ అవుతోంది...')}</div>}

      <section className="grid gap-3 xl:grid-cols-2">
        <DealerSubmissionCard rows={submissionRows} submissionTab={submissionTab} setSubmissionTab={setSubmissionTab} />
        <LicenseCounterCard counters={licenseCounters} />
      </section>

      <section className="grid gap-3 xl:grid-cols-2">
        <DashboardListCard
          title={t('Expired Licenses', 'గడువు ముగిసిన లైసెన్సులు')}
          tone="red"
          headers={[t('Dealer', 'డీలర్'), t('Valid Upto', 'చెల్లుబాటు తేదీ')]}
          rows={expiredLicenses.map((row) => [row.name, formatShortDate(row.date)])}
        />
        <DashboardListCard
          title={t('Expiring Soon (60 Days)', 'త్వరలో గడువు ముగిసేవి (60 రోజులు)')}
          tone="amber"
          headers={[t('Dealer', 'డీలర్'), t('Valid Upto', 'చెల్లుబాటు తేదీ')]}
          rows={expiringLicenses.map((row) => [row.name, formatShortDate(row.date)])}
        />
        <DashboardListCard
          title={`${t('Not Logged In >', 'లాగిన్ అవ్వలేదు >')} ${filters.idleDays * 24} ${t('Hrs', 'గంటలు')}`}
          tone="blue"
          rows={idleRows.map((row) => [row.name, row.mobile || '-', <DayPill key={row.name} days={row.daysIdle} tone="blue" />])}
        />
      </section>

      <section className="grid gap-3 xl:grid-cols-2">
        <DashboardListCard
          title={t('Current Nil Stock', 'ప్రస్తుత నిల్వ శూన్యం (Nil Stock)')}
          tone="red"
          rows={nilStockRows.map((row) => [row.name, row.product, <DayPill key={`${row.id}-${row.product}`} days={row.daysIdle} tone="redSoft" />])}
        />
        <DashboardListCard
          title={t('Urea Stock (Ranking)', 'యూరియా నిల్వ (ర్యాంకింగ్)')}
          tone="green"
          rows={ureaStockRows.map((row) => [row.name, <BlueNumber key={row.name} value={row.stock} />])}
        />
      </section>

      <UreaNoSalesCard rows={ureaNoSalesRows} />

      <section className="grid gap-3 xl:grid-cols-2">
        <DashboardListCard
          title={t('Urea Sales Ranking', 'యూరియా అమ్మకాల ర్యాంకింగ్')}
          tone="green"
          headers={[t('Dealer', 'డీలర్'), t('Sales', 'అమ్మకాలు')]}
          rows={ureaSalesRows.map((row) => [row.name, <BlueNumber key={row.name} value={row.sales} />])}
        />
      </section>

      <section className="grid gap-3 xl:grid-cols-2">
        <DashboardListCard
          title={t('Highest Stock Received (7 Days)', 'అత్యధిక స్టాక్ అందుకున్నవి (7 రోజులు)')}
          tone="blue"
          headers={[t('Dealer', 'డీలర్'), t('Quantity', 'పరిమాణం')]}
          rows={weeklyReceipts.map((row) => [row.name, <BlueNumber key={`${row.name}-${row.product}`} value={row.receipts} />])}
        />
        <WeeklyTopSellersCard rows={weeklyTopSellers} />
      </section>
    </div>
  );
}

function StockSwitch({ title, description, active, tone, icon, onClick }: { title: string; description: string; active: boolean; tone: 'red' | 'green'; icon: React.ReactNode; onClick: () => void }) {
  const titleClass = tone === 'red' ? 'text-red-700 dark:text-red-300' : 'text-emerald-700 dark:text-emerald-300';
  const iconClass = tone === 'red'
    ? active ? 'bg-red-600 text-white' : 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'
    : active ? 'bg-emerald-600 text-white' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300';
  return (
    <button type="button" onClick={onClick} className={`flex min-w-[16rem] flex-1 items-center gap-3 rounded-lg border p-3 text-left shadow-sm transition ${active ? 'border-emerald-500 bg-emerald-50 dark:border-emerald-600 dark:bg-emerald-950/40' : 'border-slate-200 bg-white hover:border-emerald-300 hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-emerald-700 dark:hover:bg-emerald-950/30'}`}>
      <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${iconClass}`}>{icon}</div>
      <div className="min-w-0">
        <h3 className={`truncate text-sm font-black ${titleClass}`}>{title}</h3>
        <p className="truncate text-xs font-semibold text-slate-500 dark:text-slate-400">{description}</p>
      </div>
    </button>
  );
}

function DealerSubmissionCard({ rows, submissionTab, setSubmissionTab }: { rows: { name: string; lastDate: string; status: string }[]; submissionTab: SubmissionTab; setSubmissionTab: (tab: SubmissionTab) => void }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  return (
    <section className="overflow-hidden rounded-xl border border-indigo-200/70 bg-gradient-to-br from-indigo-50 via-indigo-50/60 to-indigo-50/25 shadow-sm shadow-indigo-100/40 dark:border-indigo-900/50 dark:from-indigo-950/30 dark:via-slate-900 dark:to-slate-900">
      <div className={`flex items-center justify-between bg-indigo-100/50 px-3 py-2 dark:bg-indigo-950/60 ${open ? 'border-b border-indigo-100 dark:border-indigo-900/50' : ''}`}>
        <div>
          <h2 className="text-sm font-black text-slate-950 dark:text-white">{t('Dealer Submission List', 'డీలర్ సమర్పణల జాబితా')}</h2>
          <p className="text-xs font-bold text-slate-500 dark:text-slate-400">{t('Today:', 'ఈరోజు:')} {today()}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <div className="grid grid-cols-2 rounded-lg border border-slate-200 dark:border-slate-700 p-1 text-xs font-black">
            <button className={`rounded-md px-3 py-1.5 ${submissionTab === 'updated' ? 'bg-emerald-700 text-white' : 'text-slate-600 dark:text-slate-300'}`} onClick={() => setSubmissionTab('updated')}>{t('Updated', 'నవీకరించబడింది')}</button>
            <button className={`rounded-md px-3 py-1.5 ${submissionTab === 'pending' ? 'bg-red-700 text-white' : 'text-slate-600 dark:text-slate-300'}`} onClick={() => setSubmissionTab('pending')}>{t('Pending', 'పెండింగ్')}</button>
          </div>
          <button type="button" onClick={() => setOpen((value) => !value)} aria-label={open ? 'Collapse Dealer Submission List' : 'Expand Dealer Submission List'} className="rounded-md p-1 text-indigo-600 transition hover:bg-white/70 dark:text-indigo-300 dark:hover:bg-slate-800">
            <ChevronDown className={`h-4 w-4 transition ${open ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>
      {open && (
        <SimpleTable
          headers={[t('S.No', 'క్ర.సం'), t('Dealer/Firm', 'డీలర్/సంస్థ'), t('Last Submitted Date', 'చివరి సమర్పణ తేదీ'), t('Status', 'స్థితి')]}
          rows={rows.map((row, index) => [
            index + 1,
            row.name,
            row.lastDate || '-',
            row.status === 'Updated' ? t('Updated', 'నవీకరించబడింది') : row.status === 'Logged In' ? t('Logged In', 'లాగిన్ అయ్యారు') : t('Pending', 'పెండింగ్'),
          ])}
        />
      )}
    </section>
  );
}

function LicenseCounterCard({ counters }: { counters: { label: string; value: number }[] }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  return (
    <section className="rounded-xl border border-violet-200/70 bg-gradient-to-br from-violet-50 via-violet-50/60 to-violet-50/25 p-3 shadow-sm shadow-violet-100/70 dark:border-violet-900/50 dark:from-violet-950/30 dark:via-slate-900 dark:to-slate-900">
      <div className={`flex items-center justify-between gap-2 ${open ? 'mb-2 border-b border-violet-100 pb-2 dark:border-violet-900/50' : ''}`}>
        <div className="min-w-0">
          <h2 className="text-sm font-black text-slate-950 dark:text-white">{t('License Counter', 'లైసెన్స్ కౌంటర్')}</h2>
        </div>
        <button type="button" onClick={() => setOpen((value) => !value)} aria-label={open ? 'Collapse License Counter' : 'Expand License Counter'} className="shrink-0 rounded-md p-1 text-violet-600 transition hover:bg-white/70 dark:text-violet-300 dark:hover:bg-slate-800">
          <ChevronDown className={`h-4 w-4 transition ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>
      {open && (
        <div className="space-y-2">
          {counters.map((item) => (
            <div key={item.label} className="flex items-center justify-between rounded-lg border border-violet-100 bg-violet-50/50 px-3 py-1.5 text-xs font-bold text-slate-700 dark:border-violet-900/50 dark:bg-violet-950/30 dark:text-slate-200">
              <span className="truncate">
                {item.label === 'Fertilizer' ? t('Fertilizer', 'ఎరువులు') : item.label === 'Seeds' ? t('Seeds', 'విత్తనాలు') : item.label === 'Pesticides' ? t('Pesticides', 'పురుగుమందులు') : item.label}
              </span>
              <span className="rounded-md bg-white px-2 py-0.5 text-sm font-black text-violet-700 shadow-sm dark:bg-slate-900 dark:text-violet-300">{item.value}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function DashboardListCard({ title, tone, headers, rows }: { title: string; tone: 'red' | 'green' | 'blue' | 'amber'; headers?: string[]; rows: React.ReactNode[][] }) {
  const [open, setOpen] = useState(false);
  const toneClass = cardTone(tone);
  return (
    <section className={`overflow-hidden rounded-xl border p-3 shadow-sm shadow-slate-100/70 ${toneClass.card}`}>
      <div className={`flex items-center justify-between gap-2 ${open ? `mb-2 border-b ${toneClass.header} pb-2` : ''}`}>
        <div className="min-w-0">
          <h2 className="truncate text-sm font-black text-slate-950 dark:text-white">{title}</h2>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {rows.length > 0 && <span className={`rounded-full px-2.5 py-1 text-[11px] font-black ${toneClass.badge}`}>{rows.length}</span>}
          <button type="button" onClick={() => setOpen((value) => !value)} aria-label={open ? `Collapse ${title}` : `Expand ${title}`} className={`rounded-md p-1 transition hover:bg-white/70 dark:hover:bg-slate-800 ${toneClass.eyebrow}`}>
            <ChevronDown className={`h-4 w-4 transition ${open ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>
      {open && (
        <>
          {headers && (
            <div className={`mb-1.5 grid grid-cols-[1fr_auto] gap-3 rounded-md px-2 py-1.5 text-[10px] font-black uppercase tracking-wide text-slate-500 dark:text-slate-400 ${toneClass.tableHead}`}>
              <span>{headers[0]}</span>
              <span className="text-right">{headers[1]}</span>
            </div>
          )}
          <div className="max-h-72 overflow-y-auto pr-1">
            {rows.length ? rows.map((row, index) => (
              <div key={index} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-transparent px-2 py-1.5 text-xs ${toneClass.rowHover}`}>
                <div className="min-w-0 break-words font-extrabold leading-snug text-slate-900 dark:text-white">
                  {row[0]}
                  {row[2] && <div className="mt-0.5 break-words text-[11px] font-bold text-slate-500 dark:text-slate-400">{row[1]}</div>}
                </div>
                <div className="shrink-0 text-right font-black text-slate-800 dark:text-slate-100">{row[2] || row[1]}</div>
              </div>
            )) : <EmptyCardMessage />}
          </div>
        </>
      )}
    </section>
  );
}

function UreaNoSalesCard({ rows }: { rows: ReturnType<typeof buildUreaNoSalesRows> }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  return (
    <section className="overflow-hidden rounded-xl border border-rose-200/70 bg-gradient-to-br from-rose-50 via-rose-50/60 to-rose-50/25 p-3 shadow-sm shadow-rose-100/70 dark:border-rose-900/50 dark:from-rose-950/30 dark:via-slate-900 dark:to-slate-900">
      <div className={`flex items-center justify-between gap-2 ${open ? 'mb-2 border-b border-rose-100 pb-2 dark:border-rose-900/50' : ''}`}>
        <div>
          <h2 className="text-sm font-black text-slate-950 dark:text-white">{t('Urea: No Sales Alert', 'యూరియా: విక్రయాలు లేని హెచ్చరిక')}</h2>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="rounded-full bg-rose-100 px-2.5 py-1 text-[11px] font-black text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">{rows.length}</span>
          <button type="button" onClick={() => setOpen((value) => !value)} aria-label={open ? 'Collapse Urea: No Sales Alert' : 'Expand Urea: No Sales Alert'} className="rounded-md p-1 text-rose-600 transition hover:bg-white/70 dark:text-rose-300 dark:hover:bg-slate-800">
            <ChevronDown className={`h-4 w-4 transition ${open ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>
      {open && (
        <>
      <div className="grid grid-cols-[1.4fr_0.55fr_0.65fr_0.75fr] gap-2 rounded-md bg-rose-50/80 px-2 py-1.5 text-[10px] font-black uppercase tracking-wide text-slate-500 dark:bg-rose-950/40 dark:text-slate-400">
        <span>{t('Dealer Name', 'డీలర్ పేరు')}</span>
        <span className="text-right">{t('Current Stock', 'ప్రస్తుత నిల్వ')}</span>
        <span className="text-center">{t('Last Sale Date', 'చివరి అమ్మకం తేదీ')}</span>
        <span className="text-right">{t('Days Idle', 'అమ్మకం లేని రోజులు')}</span>
      </div>
      <div className="mt-1.5 max-h-80 overflow-y-auto pr-1">
        {rows.length ? rows.map((row) => (
          <div key={row.id} className="grid grid-cols-[1.4fr_0.55fr_0.65fr_0.75fr] items-center gap-2 rounded-lg border border-transparent px-2 py-1.5 text-xs hover:border-rose-200/60 hover:bg-rose-100/50 dark:hover:bg-rose-950/30">
            <div className="min-w-0">
              <p className="break-words font-extrabold leading-snug text-slate-950 dark:text-white">{row.name}</p>
              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{row.mobile || '-'}</p>
            </div>
            <BlueNumber value={row.stock} />
            <span className="text-center font-bold text-slate-900 dark:text-white">{formatShortDate(row.lastSale)}</span>
            <div className="text-right"><DayPill days={row.daysIdle} tone="red" /></div>
          </div>
        )) : <EmptyCardMessage />}
      </div>
        </>
      )}
    </section>
  );
}

function WeeklyTopSellersCard({ rows }: { rows: ReturnType<typeof buildWeeklyTopSellers> }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  return (
    <section className="rounded-xl border border-teal-200/70 bg-gradient-to-br from-teal-50 via-teal-50/60 to-teal-50/25 p-3 shadow-sm shadow-teal-100/70 dark:border-teal-900/50 dark:from-teal-950/30 dark:via-slate-900 dark:to-slate-900">
      <div className={`flex items-center justify-between gap-2 ${open ? 'mb-2 border-b border-teal-100 pb-2 dark:border-teal-900/50' : ''}`}>
        <div className="min-w-0">
          <h2 className="truncate text-sm font-black text-slate-950 dark:text-white">{t("Week's Top Sellers By Category", "ఈ వారం వర్గాల వారీగా అగ్ర విక్రేతలు")}</h2>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {rows.length > 0 && <span className="rounded-full bg-teal-100 px-2.5 py-1 text-[11px] font-black text-teal-700 dark:bg-teal-950/70 dark:text-teal-300">{rows.length}</span>}
          <button type="button" onClick={() => setOpen((value) => !value)} aria-label={open ? "Collapse Week's Top Sellers" : "Expand Week's Top Sellers"} className="rounded-md p-1 text-teal-700 transition hover:bg-white/70 dark:text-teal-300 dark:hover:bg-slate-800">
            <ChevronDown className={`h-4 w-4 transition ${open ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>
      {open && (
      <div className="space-y-1.5">
        {rows.length ? rows.map((row, index) => (
          <div key={`${row.category}-${row.product}`} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-emerald-50/30 dark:hover:bg-emerald-950/20">
            <div className="flex min-w-0 items-center gap-2 font-extrabold text-slate-900 dark:text-white">
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${['bg-emerald-600', 'bg-emerald-600', 'bg-lime-600', 'bg-cyan-600', 'bg-slate-500'][index % 5]}`} />
              <span className="break-words">
              {row.category === 'fertilizer' ? t('Fertilizer', 'ఎరువులు') : row.category === 'seed' ? t('Seed', 'విత్తనాలు') : t('Pesticide', 'పురుగుమందులు')}: {row.product}
              </span>
            </div>
            <div className="text-right">
              <p className="break-words font-black text-emerald-700 dark:text-emerald-300">{row.name}</p>
              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{formatWhole(row.sales)} {t('Sales', 'అమ్మకాలు')}</p>
            </div>
          </div>
        )) : <EmptyCardMessage />}
      </div>
      )}
    </section>
  );
}

function BlueNumber({ value }: { value: number }) {
  return <span className="inline-flex justify-end rounded-md bg-sky-50/70 dark:bg-sky-950/70 px-2 py-0.5 text-right text-sm font-black text-sky-700 dark:text-sky-300">{formatWhole(value)}</span>;
}

function DayPill({ days, tone }: { days: number; tone: 'red' | 'redSoft' | 'blue' }) {
  const { t } = useLanguage();
  const cls = tone === 'blue' ? 'bg-sky-50/70 text-sky-700' : tone === 'redSoft' ? 'bg-rose-50/70 text-rose-600' : 'bg-rose-500 text-white';
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-black ${cls}`}>{days} {t('Days', 'రోజులు')}</span>;
}

function EmptyCardMessage() {
  const { t } = useLanguage();
  return <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3 text-center text-xs font-bold text-slate-500 dark:text-slate-400">{t('No records found.', 'రికార్డులు ఏవీ కనుగొనబడలేదు.')}</div>;
}

function cardTone(tone: 'red' | 'green' | 'blue' | 'amber') {
  if (tone === 'red') return {
    card: 'border-rose-200/70 bg-gradient-to-br from-rose-50 via-rose-50/60 to-rose-50/25 dark:border-rose-900/50 dark:from-rose-950/30 dark:via-slate-900 dark:to-slate-900',
    header: 'border-rose-100 dark:border-rose-900/50',
    eyebrow: 'text-rose-600 dark:text-rose-300',
    badge: 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300',
    tableHead: 'bg-rose-50/80 dark:bg-rose-950/40',
    rowHover: 'hover:border-rose-200/60 hover:bg-rose-100/50 dark:hover:bg-rose-950/30',
  };
  if (tone === 'blue') return {
    card: 'border-sky-200/70 bg-gradient-to-br from-sky-50 via-sky-50/60 to-sky-50/25 dark:border-sky-900/50 dark:from-sky-950/30 dark:via-slate-900 dark:to-slate-900',
    header: 'border-sky-100 dark:border-sky-900/50',
    eyebrow: 'text-sky-700 dark:text-sky-300',
    badge: 'bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300',
    tableHead: 'bg-sky-50/80 dark:bg-sky-950/40',
    rowHover: 'hover:border-sky-200/60 hover:bg-sky-100/50 dark:hover:bg-sky-950/30',
  };
  if (tone === 'amber') return {
    card: 'border-amber-200/70 bg-gradient-to-br from-amber-50 via-amber-50/60 to-amber-50/25 dark:border-amber-900/50 dark:from-amber-950/30 dark:via-slate-900 dark:to-slate-900',
    header: 'border-amber-100 dark:border-amber-900/50',
    eyebrow: 'text-amber-700 dark:text-amber-300',
    badge: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300',
    tableHead: 'bg-amber-50/80 dark:bg-amber-950/40',
    rowHover: 'hover:border-amber-200/60 hover:bg-amber-100/50 dark:hover:bg-amber-950/30',
  };
  return {
    card: 'border-emerald-200/70 bg-gradient-to-br from-emerald-50 via-emerald-50/60 to-emerald-50/25 dark:border-emerald-900/50 dark:from-emerald-950/30 dark:via-slate-900 dark:to-slate-900',
    header: 'border-emerald-100 dark:border-emerald-900/50',
    eyebrow: 'text-emerald-700 dark:text-emerald-300',
    badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
    tableHead: 'bg-emerald-50/80 dark:bg-emerald-950/40',
    rowHover: 'hover:border-emerald-200/60 hover:bg-emerald-100/50 dark:hover:bg-emerald-950/30',
  };
}

function SimpleTable({ headers, rows }: { headers: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="table-scroll">
      <table className="w-full min-w-[560px] text-xs">
        <thead className="bg-slate-900 text-white">
          <tr>{headers.map((header) => <th key={header} className="whitespace-nowrap px-2.5 py-2 text-left font-black">{header}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {rows.map((row, index) => (
            <tr key={index} className="hover:bg-emerald-50/40 dark:hover:bg-emerald-950/30">
              {row.map((cell, cellIndex) => <td key={cellIndex} className="whitespace-nowrap px-2.5 py-2 font-bold text-slate-700 dark:text-slate-200">{cell}</td>)}
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={headers.length} className="px-3 py-8 text-center text-sm font-bold text-slate-500 dark:text-slate-400">No records found.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

function Select({ label, value, onChange, options, display }: { label: string; value: string; onChange: (value: string) => void; options: string[]; display?: (value: string) => string }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[10px] font-black uppercase text-slate-500 dark:text-slate-400">{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 py-2 text-xs font-bold">
        {options.map((option) => <option key={option} value={option}>{display ? display(option) : option === 'all' ? 'All' : option}</option>)}
      </select>
    </label>
  );
}

function Input({ label, type, value, onChange }: { label: string; type: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className="block min-w-0">
      <div className="mb-1 flex items-center justify-between gap-2 text-[10px] font-black uppercase text-slate-500 dark:text-slate-400">
        <span>{label}</span>
        {type === 'date' && value ? (
          <DateClearButton onClick={() => onChange('')} />
        ) : null}
      </div>
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 py-2 text-xs font-bold"
      />
    </div>
  );
}

function unique(values: string[]) {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b));
}

function formatWhole(value: number) {
  return Math.round(Number(value || 0)).toLocaleString('en-IN');
}

function formatShortDate(value?: string | null) {
  if (!value) return '-';
  const date = new Date(value.slice(0, 10));
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' }).replace(/ /g, '-');
}

function dateOnly(value?: string | null) {
  return value ? value.slice(0, 10) : '';
}

function daysBetween(date?: string | null) {
  if (!date) return 999;
  const start = new Date(date.slice(0, 10)).getTime();
  const end = new Date(today()).getTime();
  return Math.max(0, Math.floor((end - start) / 86400000));
}

function weekLabel(date?: string) {
  if (!date) return '-';
  const value = new Date(date);
  const first = new Date(value.getFullYear(), 0, 1);
  const week = Math.ceil((((value.getTime() - first.getTime()) / 86400000) + first.getDay() + 1) / 7);
  return `${value.getFullYear()} W${String(week).padStart(2, '0')}`;
}

function buildLastByDealer(rows: StockRow[]) {
  const map = new Map<string, StockRow>();
  rows.forEach((row) => {
    if (!row.dealer_id) return;
    const current = map.get(row.dealer_id);
    if (!current || (row.report_date || '') > (current.report_date || '')) map.set(row.dealer_id, row);
  });
  return map;
}

function buildLatestByDealerProduct(rows: StockRow[]) {
  const latestByDealerProduct = new Map<string, StockRow>();
  rows.forEach((row) => {
    if (!row.dealer_id) return;
    const key = `${row.dealer_id}:${row.category}:${(row.product_type || '').toLowerCase()}`;
    const current = latestByDealerProduct.get(key);
    if (!current || (row.report_date || '') > (current.report_date || '')) latestByDealerProduct.set(key, row);
  });
  return latestByDealerProduct;
}

function buildLicenseRows(dealers: DealerRow[]) {
  return dealers.map((dealer) => {
    const idle = daysBetween(dealer.expiry_date);
    const expiryTime = dealer.expiry_date ? new Date(dealer.expiry_date).getTime() : 0;
    const now = new Date(today()).getTime();
    const daysLeft = dealer.expiry_date ? Math.ceil((expiryTime - now) / 86400000) : -1;
    return {
      name: dealer.dealer_name,
      category: CATEGORY_LABELS[(dealer.dealer_category || 'fertilizer') as StockCategory],
      date: dealer.expiry_date || '',
      status: daysLeft < 0 || idle === 999 ? 'Expired' : daysLeft <= 60 ? 'Expiring in 60 days' : 'Valid',
    };
  }).sort((a, b) => a.status.localeCompare(b.status));
}

function buildLicenseCounters(dealers: DealerRow[]) {
  return [
    { label: 'Fertilizer', value: dealers.filter((dealer) => (dealer.dealer_category || 'fertilizer') === 'fertilizer').length },
    { label: 'Seeds', value: dealers.filter((dealer) => dealer.dealer_category === 'seed').length },
    { label: 'Pesticides', value: dealers.filter((dealer) => dealer.dealer_category === 'pesticide').length },
  ];
}

function buildSubmissionRows(dealers: DealerRow[], lastByDealer: Map<string, StockRow>, activeToday: Set<string>, submittedToday: Set<string>, tab: SubmissionTab) {
  return dealers
    .filter((dealer) => tab === 'updated' ? activeToday.has(dealer.id) : !activeToday.has(dealer.id))
    .map((dealer) => ({
      name: dealer.dealer_name,
      lastDate: lastByDealer.get(dealer.id)?.report_date || dateOnly(dealer.last_login_at),
      status: tab === 'updated' ? submittedToday.has(dealer.id) ? 'Updated' : 'Logged In' : 'Pending',
    }));
}

function buildNilStockRows(dealers: DealerRow[], rows: StockRow[]) {
  const dealerIds = new Set(dealers.map((dealer) => dealer.id));
  return Array.from(buildLatestByDealerProduct(rows).values())
    .filter((row) => dealerIds.has(row.dealer_id || '') && Number(row.closing_balance || 0) === 0)
    .map((row) => {
      const dealer = dealers.find((item) => item.id === row.dealer_id);
      return {
        id: row.dealer_id || '',
        name: dealer?.dealer_name || 'Unknown dealer',
        product: `${CATEGORY_LABELS[row.category]} - ${row.product_type || '-'}`,
        lastDate: row.report_date || '',
        daysIdle: daysBetween(row.report_date),
      };
    })
    .sort((a, b) => b.daysIdle - a.daysIdle || a.name.localeCompare(b.name));
}

function buildIdleRows(dealers: DealerRow[], lastByDealer: Map<string, StockRow>, idleDays: number) {
  return dealers
    .map((dealer) => {
      const lastDate = dealer.last_login_at || lastByDealer.get(dealer.id)?.report_date || '';
      return { name: dealer.dealer_name, lastDate, daysIdle: daysBetween(lastDate), mobile: dealer.phone_number || '' };
    })
    .filter((row) => row.daysIdle >= idleDays);
}

function buildUreaNoSalesRows(dealers: DealerRow[], rows: StockRow[], idleDays: number) {
  return buildUreaStockRanking(dealers, rows)
    .map((row) => {
      const dealerRows = rows.filter((item) => item.dealer_id === row.id && item.product_type?.toLowerCase() === 'urea' && Number(item.sales || 0) > 0);
      const lastSale = dealerRows[0]?.report_date || '';
      return { ...row, mobile: dealers.find((dealer) => dealer.id === row.id)?.phone_number || '', lastSale, daysIdle: daysBetween(lastSale) };
    })
    .filter((row) => row.stock > 0 && row.daysIdle >= idleDays);
}

function buildUreaStockRanking(dealers: DealerRow[], rows: StockRow[]) {
  return dealers
    .map((dealer) => {
      const ureaRows = rows.filter((row) => row.category === 'fertilizer' && row.dealer_id === dealer.id && row.product_type?.toLowerCase() === 'urea');
      const latest = ureaRows.sort((a, b) => (b.report_date || '').localeCompare(a.report_date || ''))[0];
      return { id: dealer.id, name: dealer.dealer_name, stock: Number(latest?.closing_balance || 0), lastDate: latest?.report_date || '' };
    })
    .filter((row) => row.stock > 0)
    .sort((a, b) => b.stock - a.stock);
}

function buildUreaSalesRanking(dealers: DealerRow[], rows: StockRow[]) {
  return dealers
    .filter((dealer) => (dealer.dealer_category || 'fertilizer') === 'fertilizer')
    .map((dealer) => ({
      name: dealer.dealer_name,
      sales: rows.filter((row) => row.category === 'fertilizer' && row.dealer_id === dealer.id && row.product_type?.toLowerCase() === 'urea').reduce((sum, row) => sum + Number(row.sales || 0), 0),
    }))
    .sort((a, b) => b.sales - a.sales);
}

function buildWeeklyReceiptRanking(rows: StockRow[], dealerMap: Map<string, DealerRow>) {
  const cutoff = shiftDate(today(), -6);
  const totals = new Map<string, { name: string; receipts: number; products: Set<string> }>();
  rows
    .filter((row) => isReceiptRow(row) && (row.report_date || '') >= cutoff && Number(row.receipts || 0) > 0)
    .forEach((row) => {
      const dealerId = row.dealer_id || 'unknown';
      const current = totals.get(dealerId) || {
        name: dealerMap.get(dealerId)?.dealer_name || 'Unknown dealer',
        receipts: 0,
        products: new Set<string>(),
      };
      current.receipts += Number(row.receipts || 0);
      current.products.add(row.product_type || '-');
      totals.set(dealerId, current);
    });
  return Array.from(totals.values())
    .map((row) => ({ name: row.name, product: Array.from(row.products).join(', '), receipts: row.receipts, week: weekLabel(today()) }))
    .sort((a, b) => b.receipts - a.receipts)
    .slice(0, 12);
}

function buildWeeklyTopSellers(rows: StockRow[], dealerMap: Map<string, DealerRow>) {
  const cutoff = shiftDate(today(), -6);
  const grouped = new Map<string, { category: StockCategory; product: string; dealerId: string; name: string; sales: number; week: string }>();
  rows
    .filter((row) => (row.report_date || '') >= cutoff && Number(row.sales || 0) > 0)
    .forEach((row) => {
      const dealerId = row.dealer_id || 'unknown';
      const product = row.product_type || '-';
      const key = `${row.category}:${product}:${dealerId}`;
      const current = grouped.get(key) || {
        category: row.category,
        product,
        dealerId,
        name: dealerMap.get(dealerId)?.dealer_name || 'Unknown dealer',
        sales: 0,
        week: weekLabel(row.report_date),
      };
      current.sales += Number(row.sales || 0);
      grouped.set(key, current);
    });

  const topByProduct = new Map<string, { category: StockCategory; product: string; name: string; sales: number; week: string }>();
  grouped.forEach((row) => {
    const key = `${row.category}:${row.product}`;
    const current = topByProduct.get(key);
    if (!current || row.sales > current.sales) {
      topByProduct.set(key, {
        category: row.category,
        product: row.product,
        name: row.name,
        sales: row.sales,
        week: row.week,
      });
    }
  });
  return Array.from(topByProduct.values()).sort((a, b) => a.category.localeCompare(b.category) || b.sales - a.sales);
}

function isReceiptRow(row: StockRow) {
  return row.entry_type === 'receipt' || (Number(row.receipts || 0) > 0 && Number(row.sales || 0) === 0 && Number(row.opening_balance || 0) === 0);
}

function shiftDate(dateValue: string, days: number) {
  const [year, month, day] = dateValue.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
