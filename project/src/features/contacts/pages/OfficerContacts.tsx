import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';

import { Phone, Search, User, Building2, Filter, MessageCircle, Loader2, Users } from 'lucide-react';
import { ModulePageHeader } from '../../../shared/components/ui/ModulePageHeader';
import { ToolkitPageHeader } from '../../../shared/components/ui/ToolkitPageHeader';
import { SearchClearButton } from '../../../shared/components/ui/SearchClearButton';
import { useAuth } from '../../../shared/context/AuthContext';
import { useLanguage } from '../../../shared/context/LanguageContext';
import { AEO_DISTRICTS } from '../data/aeoDistricts';
import { supabase } from '../../../shared/lib/supabase';
import { fetchAllRows } from '../../../shared/lib/pagedFetch';

type OfficerType = 'AEO' | 'MAO' | 'ADA' | 'DAO';

interface OfficerContact {
  id: string;
  officer_type: string;
  name: string | null;
  district: string;
  division: string | null;
  mandal: string | null;
  cluster: string | null;
  phone: string;
}

interface CacheEntry {
  contacts: OfficerContact[];
  totalCount: number;
  timestamp: number;
}

interface DropdownOptions {
  districts: string[];
  divisions: string[];
  mandals: string[];
  clusters: string[];
}

const PAGE_SIZE = 50;
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes
const SEARCH_DEBOUNCE_MS = 300;

interface TabConfig {
  id: OfficerType;
  label: string;
  icon: React.ElementType;
}

const TABS: TabConfig[] = [
  { id: 'AEO', label: 'AEO', icon: User },
  { id: 'MAO', label: 'MAO', icon: User },
  { id: 'ADA', label: 'ADA', icon: Building2 },
  { id: 'DAO', label: 'DAO', icon: Building2 },
];

// In-memory cache
const contactsCache = new Map<string, CacheEntry>();
const dropdownCache = new Map<string, DropdownOptions>();

// Generate cache key
function getCacheKey(
  officerType: OfficerType,
  search: string,
  district: string,
  division: string,
  mandal: string,
  cluster: string,
  page: number
): string {
  return `${officerType}|${search}|${district}|${division}|${mandal}|${cluster}|${page}`;
}

// Generate dropdown cache key
function getDropdownCacheKey(officerType: OfficerType, district: string, division: string, mandal: string): string {
  // For districts, only cache by officer type since districts don't depend on selection
  if (!district) {
    return `${officerType}|districts`;
  }
  return `${officerType}|${district}|${division}|${mandal}`;
}

export function OfficerContacts() {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const { user, isAdminUser, isTestUser, isOfficerUser } = useAuth();
  const showCompactHeader = !user || isAdminUser || isTestUser || isOfficerUser;
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<OfficerType>('AEO');
  const [contacts, setContacts] = useState<OfficerContact[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [initialLoadDone, setInitialLoadDone] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState('');
  const [selectedDivision, setSelectedDivision] = useState('');
  const [selectedMandal, setSelectedMandal] = useState('');
  const [selectedCluster, setSelectedCluster] = useState('');

  // Dropdown options
  const [dropdownOptions, setDropdownOptions] = useState<DropdownOptions>({
    districts: [],
    divisions: [],
    mandals: [],
    clusters: []
  });

  // Refs for request cancellation and debouncing
  const abortControllerRef = useRef<AbortController | null>(null);
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Load initial data when component mounts
  useEffect(() => {
    loadInitialData();
  }, []);

  // Load data when tab changes
  useEffect(() => {
    if (initialLoadDone) {
      resetAndLoadData();
    }
  }, [activeTab]);

  // Load dropdown options when district/division/mandal changes
  useEffect(() => {
    if (initialLoadDone) {
      loadDropdownOptions();
    }
  }, [activeTab, selectedDistrict, selectedDivision, selectedMandal]);

  // Debounced search
  useEffect(() => {
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }
    
    searchTimeoutRef.current = setTimeout(() => {
      if (initialLoadDone) {
        resetAndLoadData();
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }
    };
  }, [searchQuery]);

  // Load data when filters change (except search which is debounced)
  useEffect(() => {
    if (initialLoadDone) {
      resetAndLoadData();
    }
  }, [selectedDistrict, selectedDivision, selectedMandal, selectedCluster]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }
    };
  }, []);

  const loadInitialData = async () => {
    setLoading(true);
    try {
      await Promise.all([
        loadContacts(1),
        loadDropdownOptions()
      ]);
      setInitialLoadDone(true);
    } catch (error) {
      console.error('Error loading initial data:', error);
    } finally {
      setLoading(false);
    }
  };

  const resetAndLoadData = () => {
    setPage(1);
    setContacts([]);
    setHasMore(true);
    loadContacts(1);
  };

  const loadContacts = async (pageNum: number, append = false) => {
    // Cancel previous request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    abortControllerRef.current = new AbortController();
    const signal = abortControllerRef.current.signal;

    const cacheKey = getCacheKey(
      activeTab,
      searchQuery,
      selectedDistrict,
      selectedDivision,
      selectedMandal,
      selectedCluster,
      pageNum
    );

    // Check cache
    const cached = contactsCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
      if (append) {
        setContacts(prev => [...prev, ...cached.contacts]);
      } else {
        setContacts(cached.contacts);
      }
      setTotalCount(cached.totalCount);
      setHasMore(cached.contacts.length === PAGE_SIZE);
      return;
    }

    if (!append) {
      setLoading(true);
    } else {
      setLoadingMore(true);
    }

    try {
      const from = (pageNum - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      // Build query
      let query = supabase
        .from('officer_contacts')
        .select('id, officer_type, name, district, division, mandal, cluster, phone', { count: 'exact', head: false })
        .eq('officer_type', activeTab)
        .eq('active', true)
        .range(from, to);

      // Apply filters
      if (searchQuery) {
        query = query.or(`name.ilike.%${searchQuery}%,phone.ilike.%${searchQuery}%,district.ilike.%${searchQuery}%,mandal.ilike.%${searchQuery}%,cluster.ilike.%${searchQuery}%`);
      }
      if (selectedDistrict) {
        query = query.eq('district', selectedDistrict);
      }
      if (selectedDivision) {
        query = query.eq('division', selectedDivision);
      }
      if (selectedMandal) {
        query = query.eq('mandal', selectedMandal);
      }
      if (selectedCluster) {
        query = query.eq('cluster', selectedCluster);
      }

      const { data, error, count } = await query;

      if (signal.aborted) return;

      if (error) throw error;

      const contacts = data || [];
      const totalCount = count || 0;

      // Cache the result
      contactsCache.set(cacheKey, {
        contacts,
        totalCount,
        timestamp: Date.now()
      });

      if (append) {
        setContacts(prev => [...prev, ...contacts]);
      } else {
        setContacts(contacts);
      }
      setTotalCount(totalCount);
      setHasMore(contacts.length === PAGE_SIZE);
    } catch (error) {
      if (!signal.aborted) {
        console.error('Error loading contacts:', error);
      }
    } finally {
      if (!append) {
        setLoading(false);
      } else {
        setLoadingMore(false);
      }
    }
  };

  const loadDropdownOptions = async () => {
    const cacheKey = getDropdownCacheKey(activeTab, selectedDistrict, selectedDivision, selectedMandal);
    
    // Check cache (skip cache for districts to ensure fresh data)
    const cached = dropdownCache.get(cacheKey);
    if (cached && selectedDistrict) {
      setDropdownOptions(cached);
      return;
    }

    try {
      // Use appropriate district list based on officer type
      let districts: string[];
      if (activeTab === 'AEO') {
        districts = [...AEO_DISTRICTS].sort();
      } else {
        // For other officer types, fetch from database
        const { data: districtsData } = await fetchAllRows<{ district?: string }>({
          table: 'officer_contacts',
          columns: 'district',
          applyFilters: (q) => q.eq('officer_type', activeTab),
        });
        districts = Array.from(new Set(districtsData.map((d) => d.district).filter((v): v is string => Boolean(v)))).sort();
      }
      let divisions: string[] = [];
      let mandals: string[] = [];
      let clusters: string[] = [];

      // Load divisions if district is selected
      if (selectedDistrict) {
        const { data: divisionsData } = await fetchAllRows<{ division?: string }>({
          table: 'officer_contacts',
          columns: 'division',
          applyFilters: (q) =>
            q
              .eq('officer_type', activeTab)
              .eq('district', selectedDistrict)
              .eq('active', true)
              .not('division', 'is', null),
        });

        divisions = Array.from(new Set(divisionsData.map((d) => d.division).filter((v): v is string => !!v))).sort();

        // Load mandals based on district and division
        const { data: mandalsData } = await fetchAllRows<{ mandal?: string }>({
          table: 'officer_contacts',
          columns: 'mandal',
          applyFilters: (q) => {
            const query = q
              .eq('officer_type', activeTab)
              .eq('district', selectedDistrict)
              .eq('active', true)
              .not('mandal', 'is', null);
            return selectedDivision ? query.eq('division', selectedDivision) : query;
          },
        });
        mandals = Array.from(new Set(mandalsData.map((d) => d.mandal).filter((v): v is string => !!v))).sort();

        // Load clusters if mandal is selected
        if (selectedMandal) {
          const { data: clustersData } = await fetchAllRows<{ cluster?: string }>({
            table: 'officer_contacts',
            columns: 'cluster',
            applyFilters: (q) => {
              const query = q
                .eq('officer_type', activeTab)
                .eq('district', selectedDistrict)
                .eq('mandal', selectedMandal)
                .eq('active', true)
                .not('cluster', 'is', null);
              return selectedDivision ? query.eq('division', selectedDivision) : query;
            },
          });
          clusters = Array.from(new Set(clustersData.map((d) => d.cluster).filter((v): v is string => !!v))).sort();
        }
      }

      const options: DropdownOptions = { districts, divisions, mandals, clusters };
      setDropdownOptions(options);
      dropdownCache.set(cacheKey, options);
    } catch (error) {
      console.error('Error loading dropdown options:', error);
    }
  };

  const loadMore = () => {
    if (!loadingMore && hasMore) {
      const nextPage = page + 1;
      setPage(nextPage);
      loadContacts(nextPage, true);
    }
  };


  const resetFilters = useCallback(() => {
    setSearchQuery('');
    setSelectedDistrict('');
    setSelectedDivision('');
    setSelectedMandal('');
    setSelectedCluster('');
    setPage(1);
    setContacts([]);
    setHasMore(true);
  }, []);

  const handleCall = useCallback((phone: string) => {
    window.location.href = `tel:${phone}`;
  }, []);

  const handleWhatsApp = useCallback((phone: string) => {
    const cleanedPhone = phone.replace(/\D/g, '');
    if (cleanedPhone.length === 10) {
      const whatsappUrl = `https://wa.me/91${cleanedPhone}`;
      window.open(whatsappUrl, '_blank');
    }
  }, []);

  const isValidIndianMobile = useCallback((phone: string): boolean => {
    const cleanedPhone = phone.replace(/\D/g, '');
    return cleanedPhone.length === 10;
  }, []);

  const renderContactCard = useCallback((contact: OfficerContact) => {
    const TabIcon = TABS.find(tab => tab.id === activeTab)?.icon || User;
    const fallbackName = activeTab === 'ADA'
      ? t('Assistant Director of Agriculture', 'వ్యవసాయ సహాయ సంచాలకులు')
      : activeTab === 'DAO'
        ? t('District Agriculture Officer', 'జిల్లా వ్యవసాయ అధికారి')
        : null;
    const location = [contact.district, contact.division, contact.mandal, contact.cluster]
      .filter(Boolean)
      .join(' · ');

    return (
      <div key={contact.id} className="rounded-xl border border-emerald-200/60 bg-white px-4 py-3 shadow-sm dark:border-emerald-800/50 dark:bg-slate-900/80">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
            <TabIcon className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-sm font-bold text-slate-900 dark:text-white">
              {contact.name || fallbackName || activeTab}
            </h3>
            <p className="truncate text-xs font-medium text-slate-500 dark:text-slate-400">
              {location}
            </p>
          </div>
        </div>
        <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2.5 dark:border-slate-800">
          <span className="flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
            <Phone className="h-3.5 w-3.5" />
            {contact.phone}
          </span>
          <div className="flex items-center gap-1.5">
            {isValidIndianMobile(contact.phone) && (
              <button
                onClick={() => handleWhatsApp(contact.phone)}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-green-600 text-white transition hover:bg-green-700"
                title="WhatsApp"
                aria-label={`WhatsApp ${contact.phone}`}
              >
                <MessageCircle className="h-4 w-4" />
              </button>
            )}
            <button
              onClick={() => handleCall(contact.phone)}
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white transition hover:bg-emerald-700"
              title="Call"
              aria-label={`Call ${contact.phone}`}
            >
              <Phone className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }, [activeTab, handleCall, handleWhatsApp, isValidIndianMobile]);

  const renderFilters = useCallback(() => {
    const showDivision = activeTab === 'MAO' || activeTab === 'ADA';
    const showMandal = activeTab === 'AEO' || activeTab === 'MAO';
    const showCluster = activeTab === 'AEO';

    return (
      <div className="mb-5 space-y-3">
        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input
            type="text"
            placeholder={t('Search contacts...', 'పరిచయాలను వెతకండి...')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-lg border border-emerald-200/60 bg-white py-2 pl-9 pr-8 text-sm font-semibold text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 dark:border-emerald-800/50 dark:bg-slate-900/80 dark:text-white dark:focus:ring-emerald-900/30"
          />
          {searchQuery && <SearchClearButton onClick={() => setSearchQuery('')} />}
        </div>

        {/* Filter Grid */}
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {/* District Filter */}
          <div>
            <select
              value={selectedDistrict}
              onChange={(e) => {
                setSelectedDistrict(e.target.value);
                setSelectedDivision('');
                setSelectedMandal('');
                setSelectedCluster('');
              }}
              className="w-full rounded-lg border border-emerald-200/60 bg-white px-3 py-2 text-sm font-semibold text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 dark:border-emerald-800/50 dark:bg-slate-900/80 dark:text-white dark:focus:ring-emerald-900/30"
            >
              <option value="">{t('District', 'జిల్లా')}</option>
              {dropdownOptions.districts.map(district => (
                <option key={district} value={district}>{district}</option>
              ))}
            </select>
          </div>

          {/* Division Filter */}
          {showDivision && (
            <div>
              <select
                value={selectedDivision}
                onChange={(e) => {
                  setSelectedDivision(e.target.value);
                  setSelectedMandal('');
                  setSelectedCluster('');
                }}
                disabled={!selectedDistrict}
                className="w-full rounded-lg border border-emerald-200/60 bg-white px-3 py-2 text-sm font-semibold text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 disabled:opacity-50 dark:border-emerald-800/50 dark:bg-slate-900/80 dark:text-white dark:focus:ring-emerald-900/30"
              >
                <option value="">{t('Division', 'డివిజన్')}</option>
                {dropdownOptions.divisions.map(division => (
                  <option key={division} value={division}>{division}</option>
                ))}
              </select>
            </div>
          )}

          {/* Mandal Filter */}
          {showMandal && (
            <div>
              <select
                value={selectedMandal}
                onChange={(e) => {
                  setSelectedMandal(e.target.value);
                  setSelectedCluster('');
                }}
                disabled={showDivision ? !selectedDivision : !selectedDistrict}
                className="w-full rounded-lg border border-emerald-200/60 bg-white px-3 py-2 text-sm font-semibold text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 disabled:opacity-50 dark:border-emerald-800/50 dark:bg-slate-900/80 dark:text-white dark:focus:ring-emerald-900/30"
              >
                <option value="">{t('Mandal', 'మండలం')}</option>
                {dropdownOptions.mandals.map(mandal => (
                  <option key={mandal} value={mandal}>{mandal}</option>
                ))}
              </select>
            </div>
          )}

          {/* Cluster Filter */}
          {showCluster && (
            <div>
              <select
                value={selectedCluster}
                onChange={(e) => setSelectedCluster(e.target.value)}
                disabled={!selectedMandal}
                className="w-full rounded-lg border border-emerald-200/60 bg-white px-3 py-2 text-sm font-semibold text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 disabled:opacity-50 dark:border-emerald-800/50 dark:bg-slate-900/80 dark:text-white dark:focus:ring-emerald-900/30"
              >
                <option value="">{t('Cluster', 'క్లస్టర్')}</option>
                {dropdownOptions.clusters.map(cluster => (
                  <option key={cluster} value={cluster}>{cluster}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Reset Filters */}
        {(selectedDistrict || selectedDivision || selectedMandal || selectedCluster || searchQuery) && (
          <button
            onClick={resetFilters}
            className="flex items-center gap-2 text-sm font-semibold text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300"
          >
            <Filter className="h-4 w-4" />
            <span>{t('Reset Filters', 'ఫిల్టర్లు రీసెట్ చేయండి')}</span>
          </button>
        )}
      </div>
    );
  }, [activeTab, searchQuery, selectedDistrict, selectedDivision, selectedMandal, selectedCluster, dropdownOptions, resetFilters]);

  return (
    <div className="min-h-screen bg-[#eef6f0] dark:bg-slate-950">
      {/* Animated Background Elements */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-20 left-10 h-64 w-64 rounded-full bg-emerald-400/10 blur-3xl animate-pulse" />
        <div className="absolute top-40 right-20 h-96 w-96 rounded-full bg-emerald-400/10 blur-3xl animate-pulse delay-1000" />
        <div className="absolute bottom-20 left-1/3 h-80 w-80 rounded-full bg-emerald-400/10 blur-3xl animate-pulse delay-2000" />
      </div>

      <div className="relative mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
        {/* Header Section */}
        <div className={`mb-8 transition duration-700 ${mounted ? 'opacity-100' : 'opacity-0 translate-y-8'}`}>
          {showCompactHeader ? (
            <ModulePageHeader
              className="mb-4"
              title={t('Officer Contacts', 'అధికారుల పరిచయాలు')}
              subtitle={t('Telangana Agriculture Department', 'తెలంగాణ వ్యవసాయ శాఖ')}
              icon={Phone}
              onBack={!user ? () => navigate('/officer-toolkit') : undefined}
            />
          ) : (
            <ToolkitPageHeader
              icon={Users}
              tone="emerald"
              eyebrow={t('Officer Directory', 'అధికారుల డైరెక్టరీ')}
              title={t('Officer Contacts', 'అధికారుల పరిచయాలు')}
              subtitle={t('Telangana Agriculture Department', 'తెలంగాణ వ్యవసాయ శాఖ')}
              fallbackPath="/dashboard"
              onBack={() => navigate('/officer-toolkit')}
              className="mb-0"
            />
          )}
        </div>

        {/* Tabs */}
        <div className={`mb-6 transition duration-700 delay-200 ${mounted ? 'opacity-100' : 'opacity-0 translate-y-8'}`}>
          <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
            {TABS.map((tab) => {
              const TabIcon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    setActiveTab(tab.id);
                    resetFilters();
                  }}
                  className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-3.5 py-2 text-sm font-bold transition ${
                    activeTab === tab.id
                      ? 'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-500 dark:bg-emerald-600'
                      : 'border-emerald-200/60 bg-white text-slate-600 hover:border-emerald-400 hover:bg-emerald-50 dark:border-emerald-800/50 dark:bg-slate-900/80 dark:text-slate-300 dark:hover:bg-emerald-950/30'
                  }`}
                >
                  <TabIcon className="h-4 w-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Filters */}
        {renderFilters()}

        {/* Results Count */}
        <div className={`mb-4 transition duration-700 delay-300 ${mounted ? 'opacity-100' : 'opacity-0 translate-y-8'}`}>
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
            {loading ? t('Loading...', 'లోడ్ అవుతోంది...') : `${t('Showing', 'చూపుతున్నది')} ${totalCount} ${activeTab} ${t('contacts across', 'పరిచయాలు,')} ${dropdownOptions.districts.length} ${t('districts', 'జిల్లాల్లో')}`}
          </p>
        </div>

        {/* Contact Cards */}
        <div className={`grid gap-3 sm:grid-cols-2 lg:grid-cols-3 transition duration-700 delay-400 ${mounted ? 'opacity-100' : 'opacity-0 translate-y-8'}`}>
          {loading && contacts.length === 0 ? (
            // Skeleton loaders for initial load
            Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="rounded-xl border border-emerald-200/60 bg-white px-4 py-3 shadow-sm dark:border-emerald-800/50 dark:bg-slate-900/80">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 animate-pulse rounded-lg bg-emerald-200 dark:bg-emerald-800" />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="h-3.5 w-2/3 animate-pulse rounded bg-slate-200 dark:bg-slate-700" />
                    <div className="h-3 w-1/2 animate-pulse rounded bg-slate-200 dark:bg-slate-700" />
                  </div>
                </div>
                <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2.5 dark:border-slate-800">
                  <div className="h-3.5 w-1/3 animate-pulse rounded bg-slate-200 dark:bg-slate-700" />
                  <div className="flex gap-1.5">
                    <div className="h-8 w-8 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-700" />
                    <div className="h-8 w-8 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-700" />
                  </div>
                </div>
              </div>
            ))
          ) : contacts.length === 0 ? (
            <div className="col-span-full py-12 text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900/30">
                <Search className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {t('No contacts found', 'పరిచయాలు కనుగొనబడలేదు')}
              </h3>
              <p className="mt-2 text-sm font-medium text-slate-600 dark:text-slate-300">
                {t('Try changing your filters or search.', 'వేరే ఫిల్టర్లు లేదా వెతుకు పదాలు ప్రయత్నించండి.')}
              </p>
            </div>
          ) : (
            <>
              {contacts.map(renderContactCard)}
              {hasMore && (
                <div className="col-span-full py-4 text-center">
                  <button
                    onClick={loadMore}
                    disabled={loadingMore}
                    className="flex items-center justify-center gap-2 rounded-lg border border-emerald-200/60 bg-white px-5 py-2 text-sm font-semibold text-emerald-700 transition hover:border-emerald-400 hover:bg-emerald-50 disabled:opacity-50 dark:border-emerald-800/50 dark:bg-slate-900/80 dark:text-emerald-400 dark:hover:bg-emerald-950/30"
                  >
                    {loadingMore ? (
                      <>
                        <Loader2 className="h-5 w-5 animate-spin" />
                        <span>{t('Loading more...', 'మరిన్ని లోడ్ అవుతున్నాయి...')}</span>
                      </>
                    ) : (
                      <span>{t('Load More', 'మరిన్ని చూపించు')}</span>
                    )}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
