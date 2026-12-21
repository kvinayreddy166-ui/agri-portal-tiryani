import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, EyeOff, RotateCcw, Save, Search, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../../shared/context/AuthContext';
import { useLanguage } from '../../../shared/context/LanguageContext';
import { getOfficerConfigurableModules } from '../../../shared/data/modules';
import {
  DEFAULT_ROLE_MODULE_VISIBILITY,
  OFFICER_VISIBILITY_ROLES,
  fetchRoleModuleVisibility,
  saveRoleModuleVisibility,
  type RoleModuleVisibilityMap,
} from '../../../shared/lib/roleModuleVisibility';
import { SearchClearButton } from '../../../shared/components/ui/SearchClearButton';
import { Spinner } from '../../../shared/components/ui/Spinner';

interface RoleModuleVisibilityPanelProps {
  onToast: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

function cloneVisibilityMap(map: RoleModuleVisibilityMap): RoleModuleVisibilityMap {
  const next: RoleModuleVisibilityMap = {};
  for (const role of OFFICER_VISIBILITY_ROLES) {
    next[role.key] = Array.from(new Set(map[role.key] || []));
  }
  return next;
}

function mapsEqual(a: RoleModuleVisibilityMap, b: RoleModuleVisibilityMap): boolean {
  for (const role of OFFICER_VISIBILITY_ROLES) {
    const setA = new Set(a[role.key] || []);
    const setB = new Set(b[role.key] || []);
    if (setA.size !== setB.size) return false;
    for (const id of setA) {
      if (!setB.has(id)) return false;
    }
  }
  return true;
}

export function RoleModuleVisibilityPanel({ onToast }: RoleModuleVisibilityPanelProps) {
  const { isAdminUser, user } = useAuth();
  const { t } = useLanguage();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [savedMap, setSavedMap] = useState<RoleModuleVisibilityMap>(() => cloneVisibilityMap(DEFAULT_ROLE_MODULE_VISIBILITY));
  const [draftMap, setDraftMap] = useState<RoleModuleVisibilityMap>(() => cloneVisibilityMap(DEFAULT_ROLE_MODULE_VISIBILITY));

  const configurableModules = useMemo(() => getOfficerConfigurableModules(), []);

  const filteredModules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? configurableModules.filter(
          (m) =>
            m.label.toLowerCase().includes(q) ||
            m.desc.toLowerCase().includes(q)
        )
      : configurableModules;
    return [...list].sort((a, b) => a.label.localeCompare(b.label));
  }, [configurableModules, searchQuery]);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchRoleModuleVisibility(true);
      const cloned = cloneVisibilityMap(data);
      setSavedMap(cloned);
      setDraftMap(cloned);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAdminUser) {
      void loadSettings();
    }
  }, [isAdminUser, loadSettings]);

  const isDirty = useMemo(() => !mapsEqual(savedMap, draftMap), [savedMap, draftMap]);

  const toggleHidden = (roleKey: string, moduleId: string) => {
    setDraftMap((prev) => {
      const current = new Set(prev[roleKey] || []);
      if (current.has(moduleId)) {
        current.delete(moduleId);
      } else {
        current.add(moduleId);
      }
      return {
        ...prev,
        [roleKey]: Array.from(current),
      };
    });
  };

  const handleDiscard = () => {
    setDraftMap(cloneVisibilityMap(savedMap));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const { error } = await saveRoleModuleVisibility(draftMap, user?.id ?? null);
      if (error) {
        onToast('error', t('Failed to save visibility settings', 'సెట్టింగ్‌లను సేవ్ చేయలేకపోయాము'), error.message);
        return;
      }
      const next = cloneVisibilityMap(draftMap);
      setSavedMap(next);
      setDraftMap(next);
      onToast(
        'success',
        t('Module visibility updated', 'మాడ్యూల్ దృశ్యమానత నవీకరించబడింది'),
        t('Changes are applied immediately to officer menus and route access.', 'మార్పులు అధికారుల మెనూలు మరియు యాక్సెస్‌కు వెంటనే వర్తిస్తాయి.')
      );
    } finally {
      setSaving(false);
    }
  };

  if (!isAdminUser) return null;

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-100 bg-gradient-to-r from-slate-50/90 via-white to-emerald-50/40 px-5 py-5 dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-emerald-950/20 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600/10 text-emerald-700 ring-1 ring-emerald-600/15 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/20">
            <EyeOff className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-white sm:text-lg">
                {t('Access Control', 'యాక్సెస్ కంట్రోల్')}
              </h2>
              {isDirty && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                  {t('Unsaved', 'సేవ్ చేయబడలేదు')}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {t(
                'Check any box to hide that module from officers with that role.',
                'ఆ హోదా అధికారులకు మాడ్యూల్‌ను దాచడానికి చెక్ బాక్స్ ఎంచుకోండి.'
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isDirty && (
            <button
              type="button"
              onClick={handleDiscard}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t('Discard', 'రద్దు')}
            </button>
          )}
          <button
            type="button"
            onClick={handleSave}
            disabled={!isDirty || saving || loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm shadow-emerald-900/15 transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? t('Saving…', 'సేవ్ అవుతోంది…') : t('Save Changes', 'సేవ్ చేయండి')}
          </button>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-3.5 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('Search modules…', 'మాడ్యూల్స్ వెతకండి…')}
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-9 text-xs text-slate-900 placeholder-slate-400 transition focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-emerald-500/10 dark:border-slate-700 dark:bg-slate-800/60 dark:text-white dark:placeholder-slate-500 dark:focus:bg-slate-800"
          />
          {searchQuery && (
            <SearchClearButton
              onClick={() => setSearchQuery('')}
              label={t('Clear search', 'శోధనను క్లియర్ చేయండి')}
            />
          )}
        </div>

        <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="flex h-4 w-4 items-center justify-center rounded-[5px] bg-rose-500 text-white shadow-sm">
              <Check className="h-2.5 w-2.5 stroke-[3]" />
            </span>
            {t('Hidden', 'దాచబడింది')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-4 w-4 rounded-[5px] border border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800" />
            {t('Visible', 'కనిపిస్తుంది')}
          </span>
        </div>
      </div>

      {/* Matrix Grid (avoids global .overflow-x-auto > table overrides) */}
      {loading ? (
        <div className="flex items-center justify-center py-14">
          <Spinner />
        </div>
      ) : (
        <div className="max-h-[65vh] overflow-auto">
          <div className="min-w-[680px]">
            {/* Sticky Header Row */}
            <div className="sticky top-0 z-20 grid grid-cols-[minmax(220px,1fr)_repeat(5,minmax(76px,88px))] items-center border-b border-emerald-800/40 bg-emerald-900 px-5 py-3 shadow-sm dark:border-emerald-800/60 dark:bg-emerald-950 sm:px-6">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-50">
                {t('Module', 'మాడ్యూల్')} ({filteredModules.length})
              </div>
              {OFFICER_VISIBILITY_ROLES.map((role) => {
                const hiddenCount = (draftMap[role.key] || []).length;
                return (
                  <div
                    key={role.key}
                    title={role.fullLabel}
                    className="flex flex-col items-center gap-1 text-center"
                  >
                    <span className="text-xs font-extrabold tracking-wide text-white">
                      {role.label}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold leading-none transition ${
                        hiddenCount > 0
                          ? 'bg-rose-500/90 text-white'
                          : 'bg-white/15 text-emerald-100'
                      }`}
                    >
                      {hiddenCount} {t('hidden', 'దాచినవి')}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Module Rows */}
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredModules.length === 0 ? (
                <div className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                  {t('No matching modules found.', 'సరిపోయే మాడ్యూల్స్ కనుగొనబడలేదు.')}
                </div>
              ) : (
                filteredModules.map((mod) => {
                  const Icon = mod.icon;
                  const hiddenForAll = OFFICER_VISIBILITY_ROLES.every((r) => (draftMap[r.key] || []).includes(mod.id));
                  return (
                    <div
                      key={mod.id}
                      className="group grid grid-cols-[minmax(220px,1fr)_repeat(5,minmax(76px,88px))] items-center px-5 py-3 transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40 sm:px-6"
                    >
                      <div className="flex items-center gap-3 min-w-0 pr-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 ring-1 ring-slate-200/70 transition group-hover:bg-emerald-50 group-hover:text-emerald-700 group-hover:ring-emerald-200/70 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700 dark:group-hover:bg-emerald-950/40 dark:group-hover:text-emerald-300">
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="truncate text-[13px] font-semibold text-slate-800 dark:text-slate-100">
                          {mod.label}
                        </span>
                        {mod.adminOnly && !mod.officerAccess && (
                          <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-slate-500 ring-1 ring-slate-200/80 dark:bg-slate-800 dark:text-slate-400 dark:ring-slate-700">
                            {t('Admin', 'అడ్మిన్')}
                          </span>
                        )}
                        {hiddenForAll && (
                          <span className="shrink-0 rounded-md bg-rose-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-rose-600 ring-1 ring-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-800/60">
                            {t('Hidden', 'దాచబడింది')}
                          </span>
                        )}
                      </div>
                      {OFFICER_VISIBILITY_ROLES.map((role) => {
                        const isHidden = (draftMap[role.key] || []).includes(mod.id);
                        return (
                          <div
                            key={role.key}
                            className={`flex h-full items-center justify-center rounded-lg py-1 transition ${
                              isHidden ? 'bg-rose-50/70 dark:bg-rose-950/25' : ''
                            }`}
                          >
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={isHidden}
                              aria-label={`Hide ${mod.label} from ${role.fullLabel}`}
                              onClick={() => toggleHidden(role.key, mod.id)}
                              className={`flex h-5 w-5 items-center justify-center rounded-md border-2 transition-all duration-150 focus:outline-none focus-visible:ring-4 ${
                                isHidden
                                  ? 'border-rose-600 bg-rose-600 text-white shadow-sm shadow-rose-500/25 hover:border-rose-700 hover:bg-rose-700 focus-visible:ring-rose-500/25'
                                  : 'border-slate-400 bg-white text-transparent hover:border-slate-600 hover:bg-slate-100 focus-visible:ring-emerald-500/20 dark:border-slate-500 dark:bg-slate-800 dark:hover:border-slate-300'
                              }`}
                            >
                              {isHidden && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Footer note */}
      <div className="flex items-center gap-2 border-t border-slate-100 bg-slate-50/50 px-5 py-3 text-[11px] font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400 sm:px-6">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
        <span>
          {t(
            'Administrators always keep full access to all modules.',
            'నిర్వాహకులకు ఎల్లప్పుడూ అన్ని మాడ్యూల్స్‌కు పూర్తి యాక్సెస్ ఉంటుంది.'
          )}
        </span>
      </div>
    </section>
  );
}
