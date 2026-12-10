import React, { Suspense, lazy, useEffect, useId, useMemo, useState } from 'react';
import { AlertTriangle, Camera, RefreshCw, Search, Sparkles, Sprout, Stethoscope } from 'lucide-react';
import { ModulePageHeader } from '../../../shared/components/ui/ModulePageHeader';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../shared/context/AuthContext';
import { useLanguage } from '../../../shared/context/LanguageContext';
import type { CropProtectionCategory, CropProtectionCrop, CropProtectionItem } from '../services/cropProtectionService';
import { buildGeneralIpmItem, pickLang } from '../services/cropProtectionService';
import { label } from '../services/translationService';
import { ProtectionItemCard } from './ProtectionItemCard';
import { BackButton } from '../../../shared/components/ui/BackButton';
import { LanguageToggle } from '../../../shared/components/ui/LanguageToggle';
import { SearchClearButton } from '../../../shared/components/ui/SearchClearButton';

const CropProtectionAdmin = lazy(() =>
  import('./CropProtectionAdmin').then((m) => ({ default: m.CropProtectionAdmin }))
);
const CropAiDiagnosisModal = lazy(() =>
  import('./CropAiDiagnosisModal').then((m) => ({ default: m.CropAiDiagnosisModal }))
);

const categories: Array<{
  key: CropProtectionCategory;
  label: string;
  description: string;
}> = [
  { key: 'pest', label: 'Pests', description: 'Identify insects, symptoms and ETL.' },
  { key: 'disease', label: 'Diseases', description: 'Identify diseases and field symptoms.' },
  { key: 'weed', label: 'Weeds', description: 'Identify weed flora and control options.' },
  { key: 'nutrient', label: 'Nutrient Deficiencies', description: 'Identify nutrient deficiency symptoms.' },
];

export function CropProtectionDashboard({
  crops,
  loading,
  onRefresh,
}: {
  crops: CropProtectionCrop[];
  loading: boolean;
  onRefresh: () => void;
}) {
  const navigate = useNavigate();
  const { user, isAdminUser, isTestUser, isOfficerUser } = useAuth();
  const showCompactHeader = !user || isAdminUser || isTestUser || isOfficerUser;
  const { language, toggleLanguage } = useLanguage();
  const [selectedCropKey, setSelectedCropKey] = useState(crops[0]?.crop_key || 'cotton');
  const [category, setCategory] = useState<CropProtectionCategory>('pest');
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<'guidance' | 'admin'>('guidance');
  const [isAiDiagnosisOpen, setIsAiDiagnosisOpen] = useState(false);
  const searchInputId = useId();
  const categorySelectId = useId();

  useEffect(() => {
    if (!crops.length) return;
    if (!crops.some((crop) => crop.crop_key === selectedCropKey)) {
      setSelectedCropKey(crops[0].crop_key);
    }
  }, [crops, selectedCropKey]);

  const selectedCrop = crops.find((crop) => crop.crop_key === selectedCropKey) || crops[0];
  const query = search.trim().toLowerCase();


  const filteredItems = useMemo<Array<{ crop: CropProtectionCrop; item: CropProtectionItem }>>(() => {
    if (!selectedCrop) return [];
    const sourceCrops = query ? crops : [selectedCrop];
    const matches: Array<{ crop: CropProtectionCrop; item: CropProtectionItem }> = [];

    sourceCrops.forEach((crop) => {
      (crop.items || []).forEach((item) => {
        if (!query && item.category !== category) return;

        const haystack = [
          crop.name_en,
          crop.name_te,
          item.category,
          item.name_en,
          item.name_te,
          item.scientific_name,
          item.symptoms_en,
          item.symptoms_te,
          item.damage_en,
          item.damage_te,
          item.favourable_conditions_en,
          item.favourable_conditions_te,
          item.etl,
          item.stage,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();

        if (!query || haystack.includes(query)) matches.push({ crop, item });
      });
    });

    if (matches.length) return matches;
    if (query) return [];
    return [{ crop: selectedCrop, item: buildGeneralIpmItem(selectedCrop, category) }];
  }, [category, crops, query, selectedCrop]);

  const selectedCategory = categories.find((item) => item.key === category) || categories[0];

  if (loading && !crops.length) return <LoadingSkeleton />;

  if (!selectedCrop) {
    return (
      <div className="rounded-xl border border-amber-200 dark:border-amber-800/50 bg-amber-50 dark:bg-amber-950/40 p-4 text-sm font-bold text-amber-900 dark:text-amber-200">
        {label('No information available currently', language)}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {showCompactHeader ? (
        <ModulePageHeader
          className="mb-4"
          title={label('Crop Doctor', language)}
          subtitle={label('Crop, pest, disease, weed and nutrient deficiency guidance for field officers.', language)}
          icon={Stethoscope}
          onBack={!user ? () => navigate('/officer-toolkit') : undefined}
        />
      ) : (
      <section className="relative overflow-hidden rounded-2xl border border-emerald-200 dark:border-emerald-800/50 bg-gradient-to-br from-emerald-800 via-green-700 to-emerald-800 p-4 text-white shadow-sm sm:p-5">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-white/70 via-white/50 to-white/70" />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 flex-1 items-start gap-3 sm:gap-3.5">
            <BackButton onClick={() => navigate('/officer-toolkit')} tone="solid" className="mt-1 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-xl bg-white/15 shadow-sm ring-1 ring-white/25 backdrop-blur-xs text-white mt-0.5">
                  <Stethoscope className="h-6 w-6 text-white" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] sm:text-xs font-black uppercase tracking-wider text-emerald-100 mb-0.5">
                    {label('Officer Toolkit', language)}
                  </p>
                  <h1 className="text-lg sm:text-xl md:text-2xl font-black text-white leading-snug tracking-tight">
                    {label('Crop Doctor', language)}
                  </h1>
                  <p className="mt-0.5 text-xs sm:text-sm font-medium text-emerald-50 leading-snug max-w-3xl">
                    {label('Crop, pest, disease, weed and nutrient deficiency guidance for field officers.', language)}
                  </p>
                </div>
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 self-end sm:self-start pt-1">
            <LanguageToggle language={language} onClick={toggleLanguage} tone="solid" />
          </div>
        </div>
      </section>
      )}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-600 dark:text-emerald-300" />
          <input
            id={searchInputId}
            name="crop-doctor-search"
            type="search"
            aria-label={label('Search crop, pest or disease', language)}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={label('Search crop, pest or disease', language)}
            className="h-10 w-full rounded-xl border border-slate-200 bg-white py-2 pl-10 pr-8 text-sm font-bold text-slate-900 shadow-sm outline-none focus:border-emerald-400 focus:ring-4 focus:ring-emerald-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
          {search && (
            <SearchClearButton
              onClick={() => setSearch('')}
              label={label('Clear search', language)}
            />
          )}
        </div>
      </div>
      <section className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-sm">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-black uppercase tracking-wide text-emerald-700 dark:text-emerald-300">{label('Quick Crop Selection', language)}</p>
            <h2 className="text-base font-black text-slate-950 dark:text-white">{pickLang(selectedCrop.name_en, selectedCrop.name_te, language)}</h2>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-black text-slate-600 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              title={label('Refresh', language)}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> {label('Refresh', language)}
            </button>
            <button
              type="button"
              onClick={() => setIsAiDiagnosisOpen(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-500 bg-emerald-600 px-3 text-[11px] font-black text-white shadow-sm transition hover:bg-emerald-700 hover:scale-102 focus:outline-none focus:ring-2 focus:ring-emerald-400"
              title={label('Identify from Photo', language)}
            >
              <Camera className="h-3.5 w-3.5" />
              <span>{label('Identify from Photo', language)}</span>
              <Sparkles className="h-3 w-3 text-emerald-200" />
            </button>
          </div>
        </div>
        <div className="grid grid-cols-4 gap-3 sm:grid-cols-6 lg:grid-cols-10">
          {crops.map((crop) => {
            const selected = crop.crop_key === selectedCrop.crop_key;
            return (
              <button
                key={crop.crop_key}
                type="button"
                onClick={() => setSelectedCropKey(crop.crop_key)}
                className="group flex min-w-0 flex-col items-center gap-1.5 text-center"
              >
                <span className={`h-14 w-14 overflow-hidden rounded-full border-2 bg-slate-100 shadow-sm transition group-hover:scale-105 ${selected ? 'border-emerald-600 ring-4 ring-emerald-100' : 'border-white'}`}>
                  {crop.image_url ? (
                    <img src={crop.image_url} alt={crop.name_en} className="h-full w-full object-cover" loading="lazy" decoding="async" />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300">
                      <Sprout className="h-5 w-5" />
                    </span>
                  )}
                </span>
                <span className="w-full truncate text-[11px] font-black text-slate-700 dark:text-slate-200">{pickLang(crop.name_en, crop.name_te, language)}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-sm">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2">
            <TabButton active={activeTab === 'guidance'} onClick={() => setActiveTab('guidance')}>{label('Guidance', language)}</TabButton>
            {isAdminUser && <TabButton active={activeTab === 'admin'} onClick={() => setActiveTab('admin')}>{label('Admin Data Editor', language)}</TabButton>}
          </div>
          {activeTab === 'guidance' && (
            <select
              id={categorySelectId}
              name="crop-doctor-category"
              aria-label={label('Protection category', language)}
              value={category}
              onChange={(event) => setCategory(event.target.value as CropProtectionCategory)}
              className="filter-select max-w-xs"
            >
              {categories.map((item) => <option key={item.key} value={item.key}>{label(item.label, language)}</option>)}
            </select>
          )}
        </div>
      </section>

      {activeTab === 'guidance' && (
        <section className="space-y-3">
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/50 bg-white dark:bg-slate-900 p-3 shadow-sm">
            <p className="text-xs font-black uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
              {query ? label('Search guidance', language) : label(selectedCategory.label, language)}
            </p>
            <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
              {query ? search : label(selectedCategory.description, language)}
            </p>
          </div>

          {!filteredItems.length && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-800/50 bg-amber-50 dark:bg-amber-950/40 p-4 text-sm font-bold text-amber-900 dark:text-amber-200">
              {label('No information available currently', language)}
            </div>
          )}

          {filteredItems.length > 0 && !filteredItems.some(({ item }) => item.is_verified) && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 dark:border-amber-800/50 bg-amber-50 dark:bg-amber-950/40 p-3 text-xs font-bold text-amber-900 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>More official recommendations will be updated soon. General IPM is shown so officers never see an empty card.</p>
            </div>
          )}

          {filteredItems.map(({ crop, item }) => (
            <ProtectionItemCard key={`${crop.crop_key}-${item.id}`} crop={crop} item={item} language={language} />
          ))}
        </section>
      )}
      {activeTab === 'admin' && (
        <Suspense fallback={<LoadingSkeleton />}>
          <CropProtectionAdmin crops={crops} isAdmin={isAdminUser} onSaved={onRefresh} />
        </Suspense>
      )}

      {isAiDiagnosisOpen && (
        <Suspense fallback={null}>
          <CropAiDiagnosisModal
            isOpen={isAiDiagnosisOpen}
            onClose={() => setIsAiDiagnosisOpen(false)}
            defaultCropKey={selectedCrop.crop_key}
            crops={crops}
            language={language}
            onSelectMatchedItem={(cropKey, item) => {
              setSelectedCropKey(cropKey);
              setCategory(item.category);
              setSearch(item.name_en);
            }}
          />
        </Suspense>
      )}
    </div>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg px-3 py-2 text-xs font-black transition ${
        active ? 'bg-emerald-700 text-white' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
      }`}
    >
      {children}
    </button>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-3">
      <div className="h-36 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="h-28 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
        ))}
      </div>
    </div>
  );
}
