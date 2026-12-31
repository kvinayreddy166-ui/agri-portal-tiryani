import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../../shared/context/AuthContext';
import { useLanguage } from '../../../shared/context/LanguageContext';
import { supabase } from '../../../shared/lib/supabase';
import { fetchAllRows } from '../../../shared/lib/pagedFetch';
import { Plus, FileText, Table, Edit, Trash2, ChevronLeft, ChevronRight, ChevronDown, AlertCircle, AlertTriangle, CheckCircle, Info, Eye, NotebookPen, MoreVertical, X, ClipboardList, Download, Printer, Play, Save, CalendarDays, MapPin, Gauge, Navigation } from 'lucide-react';
import { ModulePageHeader } from '../../../shared/components/ui/ModulePageHeader';
import { ActionButton } from '../../../shared/components/ui/DesignSystem';
import { TELANGANA_DISTRICTS, getMandalsForDistrict, SEED_DESIGNATION_OPTIONS, getDivisionsForDistrict } from '../../../shared/data/telanganaDistrictMandalData';
import { loadVillagesForDistrict, loadVillagesForMandal } from '../../../shared/data/telanganaMandalVillages';
import { statutoryDesignationForProfile, normalizeTelanganaDistrict } from '../../auth/lib/officerInspectorDefaults';
import { OFFICER_DESIGNATION_OPTIONS } from '../../auth/lib/officerProfileForm';
import { statutoryDesignationDisplay } from '../../../shared/data/assistantDirectorLocation';
import { deleteDiaryPdf, renameDiaryPdf, getDiaryPdf, DiaryPdfMetadata } from '../lib/diaryPdfStorage';
import { getAllSavedDiaries, SavedDiaryRecord, saveDraft as saveDraftToIndexedDB, getAllDrafts as getAllDraftsFromIndexedDB, getDraft as getDraftFromIndexedDB, deleteDraft as deleteDraftFromIndexedDB, renameDraft } from '../lib/diaryStorage';
import { safeStorage } from '../../../shared/lib/safeStorage';
import { setBreadcrumbTrail, clearBreadcrumbTrail } from '../../../shared/lib/breadcrumbTrail';
import type {
  TourDiary,
  TourDiaryDraft,
  TourJourney,
  LeaveType,
  Holiday,
  DateStatusOverride,
  SpecialDateStatus,
  OfficerInfo,
} from '../types/tourDiaryTypes';
import {
  MONTHS,
  RECOVERY_STORAGE_KEY,
  DRAFT_VERSION,
  TOUR_DIARY_COLUMN_COUNT,
  JOURNEY_MODES,
  PURPOSES,
  TOUR_DIARY_HOLIDAYS,
  getDaysInMonth,
  getDayName,
  isSunday,
  isTuesday,
  isSecondSaturday,
  formatDate,
  displayDateToHolidayDate,
  getHolidayTypeLabel,
  groupHolidaysByDate,
  formatTime,
  resolveSpecialDateStatus,
} from '../lib/tourDiaryData';
import { generateTourDiaryPdf } from '../lib/tourDiaryPdf';
import { exportTourDiaryExcel } from '../lib/tourDiaryExcel';
import { OfficerDocumentArchiveService } from '../../officers-toolkit/services/officerDocumentArchiveService';
import { PageSkeleton } from '../../../shared/components/ui/PageSkeleton';

function formatOptionalTime(time?: string | null): string {
  return time ? formatTime(time) : '';
}

function formatOptionalNumber(value?: number | null): string {
  return value === null || value === undefined || Number.isNaN(value) ? '' : value.toFixed(0);
}

// crypto.randomUUID is unavailable in non-secure contexts (http, some
// in-app browsers), so fall back to a RFC4122 v4 generator.
function generateJourneyId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Draft Helper Functions
function normalizeOfficerName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function generateDraftId(officerName: string, year: number, month: number): string {
  return `${normalizeOfficerName(officerName)}__${year}-${String(month).padStart(2, '0')}`;
}

function getRecoveryStorageKey(officerId?: string): string {
  return officerId ? `${RECOVERY_STORAGE_KEY}:${officerId}` : RECOVERY_STORAGE_KEY;
}

function getRecoveryState(officerId?: string): TourDiaryDraft | null {
  if (!officerId) return null;
  try {
    const stored = safeStorage.getItem(getRecoveryStorageKey(officerId));
    if (!stored) return null;
    return JSON.parse(stored);
  } catch (error) {
    console.error('Error reading recovery state:', error);
    return null;
  }
}

function saveRecoveryState(draft: TourDiaryDraft, officerId?: string): boolean {
  if (!officerId) return false;
  try {
    safeStorage.setItem(getRecoveryStorageKey(officerId), JSON.stringify(draft));
    return true;
  } catch (error) {
    console.error('Error saving recovery state:', error);
    return false;
  }
}


// Accessible UI primitives
type ToastType = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
  id: number;
  message: string;
  type: ToastType;
}

interface DialogOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

interface DialogState extends DialogOptions {
  kind: 'confirm' | 'prompt';
  defaultValue?: string;
  inputLabel?: string;
  resolve: (value: string | boolean | null) => void;
}

const FOCUSABLE_SELECTOR = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Accessible modal wrapper: dialog semantics, Escape-to-close, focus trap, focus restore
function AccessibleModal({ onClose, labelledBy, className, children }: {
  onClose?: () => void;
  labelledBy?: string;
  className: string;
  children: React.ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    panel?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (onCloseRef.current) {
          e.stopPropagation();
          onCloseRef.current();
        }
        return;
      }
      if (e.key !== 'Tab' || !panel) return;
      const focusables = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
        .filter(el => el.getClientRects().length > 0);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
      previouslyFocused?.focus?.();
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className={`${className} outline-none`}
      >
        {children}
      </div>
    </div>
  );
}

const TOAST_STYLES: Record<ToastType, { icon: React.ReactNode; accent: string; surface: string; chip: string }> = {
  success: {
    icon: <CheckCircle className="h-4 w-4" aria-hidden="true" />,
    accent: 'bg-emerald-500',
    surface: 'border-emerald-200/70 bg-emerald-50/95 dark:border-emerald-800/50 dark:bg-emerald-950/50',
    chip: 'bg-white/80 text-emerald-600 ring-emerald-200/80 dark:bg-emerald-900/50 dark:text-emerald-300 dark:ring-emerald-700/50'
  },
  error: {
    icon: <AlertCircle className="h-4 w-4" aria-hidden="true" />,
    accent: 'bg-red-500',
    surface: 'border-red-200/70 bg-red-50/95 dark:border-red-800/50 dark:bg-red-950/50',
    chip: 'bg-white/80 text-red-600 ring-red-200/80 dark:bg-red-900/50 dark:text-red-300 dark:ring-red-700/50'
  },
  warning: {
    icon: <AlertTriangle className="h-4 w-4" aria-hidden="true" />,
    accent: 'bg-orange-500',
    surface: 'border-orange-200/70 bg-orange-50/95 dark:border-orange-800/50 dark:bg-orange-950/50',
    chip: 'bg-white/80 text-orange-600 ring-orange-200/80 dark:bg-orange-900/50 dark:text-orange-300 dark:ring-orange-700/50'
  },
  info: {
    icon: <Info className="h-4 w-4" aria-hidden="true" />,
    accent: 'bg-blue-500',
    surface: 'border-blue-200/70 bg-blue-50/95 dark:border-blue-800/50 dark:bg-blue-950/50',
    chip: 'bg-white/80 text-blue-600 ring-blue-200/80 dark:bg-blue-900/50 dark:text-blue-300 dark:ring-blue-700/50'
  }
};

function ToastStack({ toasts, onDismiss }: { toasts: ToastItem[]; onDismiss: (id: number) => void }) {
  if (toasts.length === 0) return null;
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(1rem_+_env(safe-area-inset-bottom))] z-[70] flex flex-col items-center gap-2 px-4 sm:items-end sm:px-6">
      {toasts.map(toast => (
        <div
          key={toast.id}
          role="status"
          className={`pointer-events-auto relative flex w-full max-w-sm items-center gap-2.5 overflow-hidden rounded-xl border py-3 pl-4 pr-3 shadow-lg shadow-slate-950/10 backdrop-blur ${TOAST_STYLES[toast.type].surface}`}
        >
          <span className={`absolute inset-y-0 left-0 w-1 ${TOAST_STYLES[toast.type].accent}`} aria-hidden="true" />
          <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ring-1 ${TOAST_STYLES[toast.type].chip}`}>
            {TOAST_STYLES[toast.type].icon}
          </span>
          <p className="flex-1 text-sm font-semibold text-slate-900 dark:text-white">{toast.message}</p>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => onDismiss(toast.id)}
            className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-white/70 hover:text-slate-600 dark:text-slate-500 dark:hover:bg-slate-800/60 dark:hover:text-slate-300"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}

function DiaryDialog({ dialog, onResolve }: { dialog: DialogState; onResolve: (value: string | boolean | null) => void }) {
  const [value, setValue] = useState(dialog.defaultValue || '');
  const cancelValue = dialog.kind === 'prompt' ? null : false;

  return (
    <AccessibleModal
      labelledBy="diary-dialog-title"
      onClose={() => onResolve(cancelValue)}
      className="w-full max-w-md rounded-2xl border border-emerald-200/50 bg-white p-6 shadow-2xl dark:border-emerald-800/50 dark:bg-slate-900"
    >
      <h2 id="diary-dialog-title" className="mb-2 text-lg font-bold text-slate-900 dark:text-white">
        {dialog.title}
      </h2>
      {dialog.message && (
        <p className="mb-4 whitespace-pre-line text-sm font-semibold text-slate-600 dark:text-slate-400">
          {dialog.message}
        </p>
      )}
      {dialog.kind === 'prompt' && (
        <div className="mb-4">
          <label htmlFor="diary-dialog-input" className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
            {dialog.inputLabel || 'Name'}
          </label>
          <input
            id="diary-dialog-input"
            type="text"
            value={value}
            autoFocus
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                onResolve(value.trim() || null);
              }
            }}
            className="w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 dark:border-emerald-800 dark:bg-slate-800 dark:text-white"
          />
        </div>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          onClick={() => onResolve(cancelValue)}
          className="rounded-lg border border-emerald-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-emerald-50 dark:border-emerald-800 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-emerald-900/40"
        >
          {dialog.cancelLabel || 'Cancel'}
        </button>
        <button
          type="button"
          onClick={() => onResolve(dialog.kind === 'prompt' ? (value.trim() || null) : true)}
          className={`rounded-lg px-4 py-2 text-sm font-bold text-white ${dialog.destructive ? 'bg-red-600 hover:bg-red-700' : 'bg-emerald-600 hover:bg-emerald-700'}`}
        >
          {dialog.confirmLabel || 'OK'}
        </button>
      </div>
    </AccessibleModal>
  );
}

export function TourDiary({
  startInEditor = false,
  resumeDraft = false,
  embedded = false,
  initialDraftId,
  onOpenEditor,
  onExitEditor,
}: {
  startInEditor?: boolean;
  resumeDraft?: boolean;
  embedded?: boolean;
  initialDraftId?: string;
  onOpenEditor?: (mode: 'new' | 'resume', draftId?: string) => void;
  onExitEditor?: () => void;
} = {}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, officerProfile } = useAuth();
  const { t } = useLanguage();
  const [mounted, setMounted] = useState(false);
  
  // State
  const [currentYear, setCurrentYear] = useState(new Date().getFullYear());
  const [currentMonth, setCurrentMonth] = useState(new Date().getMonth() + 1);
  const [tourDiary, setTourDiary] = useState<TourDiary | null>(null);
  const [journeys, setJourneys] = useState<TourJourney[]>([]);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [dateStatusOverrides, setDateStatusOverrides] = useState<Record<string, DateStatusOverride>>({});
  const [officerInfo, setOfficerInfo] = useState<OfficerInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [showJourneyForm, setShowJourneyForm] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [editingJourney, setEditingJourney] = useState<TourJourney | null>(null);
  
  // Officer details state
  const [officerName, setOfficerName] = useState('');
  const [designation, setDesignation] = useState('');
  const [customDesignation, setCustomDesignation] = useState('');
  const [district, setDistrict] = useState('');
  const [customDistrict, setCustomDistrict] = useState('');
  const [mandal, setMandal] = useState('');
  const [customMandal, setCustomMandal] = useState('');
  const [division, setDivision] = useState('');
  const [customDivision, setCustomDivision] = useState('');
  
  // Preview state
  const [showPreview, setShowPreview] = useState(false);
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
  
  // Draft state
  const [, setLastSaved] = useState<Date | null>(null);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [lastSavedState, setLastSavedState] = useState<string>('');
  const [showRecoveryPrompt, setShowRecoveryPrompt] = useState(false);
  const [recoveryDraft, setRecoveryDraft] = useState<TourDiaryDraft | null>(null);
  const autosaveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [actionMenuOpen, setActionMenuOpen] = useState<string | null>(null);
  const [remarksDialogOpen, setRemarksDialogOpen] = useState<string | null>(null);
  const [dateRemarks, setDateRemarks] = useState<Record<string, string>>({});

  // Toast + dialog state (replaces native alert/confirm/prompt)
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastSeq = useRef(0);
  const restoredPeriodRef = useRef<{ year: number; month: number } | null>(null);
  const draftLoadedRef = useRef<string | null>(null);
  const prevUserIdRef = useRef<string | null>(null);
  const [dialogState, setDialogState] = useState<DialogState | null>(null);
  const [expandedOverrides, setExpandedOverrides] = useState<Record<string, boolean>>({});
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  
  // Landing page state
  const [showLandingPage, setShowLandingPage] = useState(!startInEditor);
  const [draftMenuOpen, setDraftMenuOpen] = useState<string | null>(null);
  const [, setShowDraftPicker] = useState(false);
  const [allDrafts, setAllDrafts] = useState<TourDiaryDraft[]>([]);
  const [, setSavedDiaries] = useState<SavedDiaryRecord[]>([]);
  const [, setCompletedDiaries] = useState<TourDiary[]>([]);
  const [pdfMenuOpen, setPdfMenuOpen] = useState<string | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [pdfPreview, setPdfPreview] = useState<{ blob: Blob; fileName: string } | null>(null);
  const [showMyDiariesDropdown, setShowMyDiariesDropdown] = useState(false);

  const handleBack = () => {
    // Embedded mode: return to the diary landing view inside the host overlay
    if (embedded && onExitEditor) {
      onExitEditor();
      return;
    }
    // In chromeless mode (startInEditor or resumeDraft), go back to Tour Diary landing page
    if (startInEditor || resumeDraft) {
      navigate('/officer-toolkit/tour-diary', { replace: true, state: { tiryaniPage: 'tour-diary' } });
      return;
    }
    const idx = (window.history.state as { idx?: number } | null)?.idx;
    if (typeof idx === 'number' && idx > 0) navigate(-1);
    else navigate('/officer-toolkit', { replace: true, state: { tiryaniPage: 'officer-toolkit' } });
  };

  const openTourEditor = (mode: 'new' | 'resume', draftId?: string, replace = true) => {
    if (onOpenEditor) {
      onOpenEditor(mode, draftId);
      return;
    }
    const path =
      mode === 'new'
        ? '/officer-toolkit/tour-diary-new'
        : draftId
          ? `/officer-toolkit/tour-diary-resume?draftId=${encodeURIComponent(draftId)}`
          : '/officer-toolkit/tour-diary-resume';
    navigate(path, { replace });
  };

  const pdfPreviewUrl = useMemo(() => {
    if (!pdfPreview?.blob) return null;
    return URL.createObjectURL(pdfPreview.blob);
  }, [pdfPreview?.blob]);

  useEffect(() => {
    return () => {
      if (pdfPreviewUrl) {
        URL.revokeObjectURL(pdfPreviewUrl);
      }
    };
  }, [pdfPreviewUrl]);
  
  // Form state
  const holidaysByDate = useMemo(() => groupHolidaysByDate(holidays), [holidays]);

  const [formData, setFormData] = useState({
    journey_date: '',
    from_place: '',
    to_place: '',
    time_from: '09:00',
    time_to: '17:30',
    mode: 'Car',
    custom_mode_of_journey: '',
    meter_from: 0,
    distance_km: 0,
    meter_to: 0,
    purposes: [] as string[],
    custom_purpose: '',
    remarks: ''
  });

  // Toast helpers
  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    const id = ++toastSeq.current;
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  // Dialog helpers (styled replacements for confirm()/prompt())
  const askConfirm = useCallback((options: DialogOptions): Promise<boolean> => {
    return new Promise(resolve => {
      setDialogState({ kind: 'confirm', ...options, resolve: (v) => resolve(v === true) });
    });
  }, []);

  const askPrompt = useCallback((options: DialogOptions & { defaultValue?: string; inputLabel?: string }): Promise<string | null> => {
    return new Promise(resolve => {
      setDialogState({ kind: 'prompt', ...options, resolve: (v) => resolve(typeof v === 'string' ? v : null) });
    });
  }, []);

  const resolveDialog = useCallback((value: string | boolean | null) => {
    setDialogState(prev => {
      prev?.resolve(value);
      return null;
    });
  }, []);

  // Dismiss open menus on outside click or Escape
  useEffect(() => {
    if (!actionMenuOpen && !draftMenuOpen && !pdfMenuOpen && !exportMenuOpen) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (!(e.target as HTMLElement).closest('[data-menu-root]')) {
        setActionMenuOpen(null);
        setDraftMenuOpen(null);
        setPdfMenuOpen(null);
        setExportMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActionMenuOpen(null);
        setDraftMenuOpen(null);
        setPdfMenuOpen(null);
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [actionMenuOpen, draftMenuOpen, pdfMenuOpen, exportMenuOpen]);

  // Reset day-card expansion when switching months
  useEffect(() => {
    setExpandedOverrides({});
  }, [currentYear, currentMonth]);

  // Load all data with proper loading state management
  const loadAllData = useCallback(async () => {
    try {
      setLoading(true);
      await Promise.all([
        loadJourneys(),
        loadHolidays()
      ]);
    } catch (error) {
      console.error('Error loading data:', error);
    } finally {
      setLoading(false);
    }
  }, [currentYear, currentMonth, user]);

  // Load all drafts from IndexedDB (strictly scoped to the authenticated officer)
  const loadAllDrafts = useCallback(async () => {
    if (!user?.id) {
      setAllDrafts([]);
      return [];
    }
    try {
      const indexedDbDrafts = await getAllDraftsFromIndexedDB(user.id);
      // Convert DraftRecord to TourDiaryDraft format
      const tourDrafts: TourDiaryDraft[] = indexedDbDrafts.map(draft => {
        const rawJourneys = Array.isArray(draft.journeys) ? draft.journeys : [];
        return {
          version: DRAFT_VERSION,
          id: draft.id,
          officerName: draft.officer_name || '',
          designation: draft.designation || '',
          customDesignation: draft.customDesignation || '',
          district: draft.district || '',
          customDistrict: draft.customDistrict || '',
          mandal: draft.mandal || '',
          customMandal: draft.customMandal || '',
          division: draft.division || '',
          customDivision: draft.customDivision || '',
          year: draft.year,
          month: draft.month,
          openingMeter: draft.opening_meter,
          closingMeter: null,
          totalKm: rawJourneys.reduce((sum: number, j: { distance_km?: number }) => sum + (j.distance_km || 0), 0),
          journeys: rawJourneys,
          dateStatusOverrides: draft.dateStatusOverrides || {},
          dateRemarks: draft.dateRemarks || {},
          displayName: draft.displayName,
          explicitlySaved: draft.explicitly_saved,
          createdAt: draft.createdAt,
          updatedAt: draft.updatedAt
        };
      });
      setAllDrafts(tourDrafts);
      return tourDrafts;
    } catch (error) {
      console.error('Error loading drafts from IndexedDB:', error);
      return [];
    }
  }, [user?.id]);

  // Group drafts by month for My Diaries
  const getGroupedMyDiaries = useCallback(() => {
    const items: Array<{
      id: string;
      type: 'draft' | 'pdf';
      month: number;
      year: number;
      title: string;
      subtitle: string;
      date: string;
      data: TourDiaryDraft | DiaryPdfMetadata;
    }> = [];

    // My Diaries lists all drafts currently saved locally
    allDrafts.forEach(draft => {
      const entryCount = (draft.journeys || []).length;
      items.push({
        id: draft.id,
        type: 'draft',
        month: draft.month,
        year: draft.year,
        title: draft.displayName || `${MONTHS[draft.month - 1]} ${draft.year}`,
        subtitle: `Draft • ${entryCount} ${entryCount === 1 ? 'entry' : 'entries'}`,
        date: draft.updatedAt,
        data: draft
      });
    });

    // Group by month-year key, sorted descending
    const grouped = new Map<string, Array<typeof items[0]>>();
    
    items.sort((a, b) => {
      if (a.year !== b.year) return b.year - a.year;
      return b.month - a.month;
    });

    items.forEach(item => {
      const key = `${item.year}-${item.month}`;
      if (!grouped.has(key)) {
        grouped.set(key, []);
      }
      grouped.get(key)!.push(item);
    });

    return grouped;
  }, [allDrafts]);

  // Load completed diaries from Supabase
  const loadCompletedDiaries = useCallback(async () => {
    if (!user) return;
    try {
      const { data, error } = await fetchAllRows<any>({
        table: 'tour_diaries',
        applyFilters: (q) => q.eq('officer_id', user.id),
        order: [
          { column: 'year', ascending: false },
          { column: 'month', ascending: false },
        ],
      });
      
      if (error) throw error;
      setCompletedDiaries(data || []);
    } catch (error) {
      console.error('Error loading completed diaries:', error);
    }
  }, [user]);

  // Load saved diaries from IndexedDB (strictly scoped to the authenticated officer)
  const loadSavedDiaries = useCallback(async () => {
    if (!user?.id) {
      setSavedDiaries([]);
      return;
    }
    try {
      const diaries = await getAllSavedDiaries(user.id);
      setSavedDiaries(diaries);
    } catch (error) {
      console.error('Error loading saved diaries:', error);
    }
  }, [user?.id]);

  // Latest unfinished draft that can be resumed from the landing page.
  // Strictly scoped to the logged-in officer so another officer's draft is never shown.
  const resumableDraft = useMemo(() => {
    if (!user?.id) return null;
    const hasContent = (d: TourDiaryDraft) =>
      (d.journeys && d.journeys.length > 0) ||
      Object.keys(d.dateStatusOverrides || {}).length > 0 ||
      Object.keys(d.dateRemarks || {}).length > 0;
    const candidates = allDrafts.filter(hasContent);
    if (candidates.length === 0) return null;
    const nameKeys = [
      officerProfile?.full_name,
      user.email,
      (user.user_metadata?.full_name as string | undefined),
    ]
      .filter((v): v is string => !!v)
      .map(normalizeOfficerName);
    return (
      candidates.find((d) => d.id.startsWith(`${user.id}_`)) ||
      candidates.find((d) => nameKeys.includes(normalizeOfficerName(d.officerName || ''))) ||
      null
    );
  }, [allDrafts, user, officerProfile]);

  // Initialize & reload officer-scoped data whenever user?.id resolves or changes
  useEffect(() => {
    setMounted(true);
    const currentUserId = user?.id ?? null;

    if (prevUserIdRef.current !== currentUserId) {
      prevUserIdRef.current = currentUserId;
      draftLoadedRef.current = null;
      restoredPeriodRef.current = null;
      setRecoveryDraft(null);
      setShowRecoveryPrompt(false);
      setJourneys([]);
      setDateStatusOverrides({});
      setDateRemarks({});
      setLastSavedState('');
      setHasUnsavedChanges(false);
    }

    void loadAllDrafts();
    loadCompletedDiaries();
    void loadSavedDiaries();

    // Check for officer-scoped recovery state (only in chromeless mode, not on landing page)
    if (currentUserId && (startInEditor || resumeDraft)) {
      const recovery = getRecoveryState(currentUserId);
      if (recovery) {
        setRecoveryDraft(recovery);
        setShowRecoveryPrompt(true);
      }
    }
  }, [user?.id, startInEditor, resumeDraft, loadAllDrafts, loadSavedDiaries]);

  // Load draft from IndexedDB (moved before useEffect that depends on it)
  const loadDraftFromLocal = useCallback(async (draft: TourDiaryDraft, skipUnsavedCheck = false) => {
    if (!skipUnsavedCheck && hasUnsavedChanges) {
      const proceed = await askConfirm({
        title: 'Unsaved changes',
        message: 'Loading another draft will replace the current Tour Diary.\n\nDo you want to continue?',
        confirmLabel: 'Load Draft',
        destructive: true
      });
      if (!proceed) {
        return;
      }
    }

    try {
      setOfficerName(draft.officerName);
      setDesignation(draft.designation);
      setCustomDesignation(draft.customDesignation || '');
      setDistrict(draft.district);
      setCustomDistrict(draft.customDistrict || '');
      setMandal(draft.mandal);
      setCustomMandal(draft.customMandal || '');
      setDivision(draft.division);
      setCustomDivision(draft.customDivision || '');
      setCurrentYear(draft.year);
      setCurrentMonth(draft.month);

      // Add backward compatibility for old drafts without custom fields
      const rawJourneys = Array.isArray(draft.journeys) ? draft.journeys : [];
      const backwardCompatibleJourneys = rawJourneys.map(journey => ({
        ...journey,
        custom_mode_of_journey: journey.custom_mode_of_journey || null,
        custom_purpose: journey.custom_purpose || null,
        // Convert old single purpose to purposes array for backward compatibility
        purposes: (journey as any).purpose ? [(journey as any).purpose] : (journey.purposes || [])
      }));

      setJourneys(backwardCompatibleJourneys);
      setDateStatusOverrides(draft.dateStatusOverrides || {});
      setDateRemarks(draft.dateRemarks || {});

      if (tourDiary) {
        setTourDiary({
          ...tourDiary,
          opening_meter: draft.openingMeter,
          closing_meter: draft.closingMeter,
          total_km: draft.totalKm
        });
      }

      setLastSavedState(JSON.stringify({
        officerName: draft.officerName,
        designation: draft.designation,
        district: draft.district,
        mandal: draft.mandal,
        division: draft.division,
        journeys: backwardCompatibleJourneys,
        dateStatusOverrides: draft.dateStatusOverrides || {},
        dateRemarks: draft.dateRemarks || {}
      }));
      setHasUnsavedChanges(false);
      setShowDraftPicker(false);
      restoredPeriodRef.current = { year: draft.year, month: draft.month };
      setShowLandingPage(false);
    } catch (error) {
      console.error('Error loading draft:', error);
      showToast('Failed to load draft. Please try again.', 'error');
    }
  }, [hasUnsavedChanges, askConfirm, tourDiary]);

  // When resumeDraft prop is true, find and load the resumable draft automatically
  // and skip the landing page (chromeless view)
  useEffect(() => {
    if (!resumeDraft) return;

    const searchParams = new URLSearchParams(location.search);
    const draftId = initialDraftId ?? searchParams.get('draftId');

    if (draftId && draftLoadedRef.current === draftId) return;
    if (!draftId && draftLoadedRef.current === 'resumable-loaded') return;

    let cancelled = false;

    const loadAndOpen = async (draftToLoad: TourDiaryDraft, key: string) => {
      draftLoadedRef.current = key;
      await loadDraftFromLocal(draftToLoad, true); // Skip unsaved check for auto-resume
      setShowLandingPage(false);
    };

    // If a specific draftId is provided in URL, load that draft
    if (draftId) {
      const specificDraft = allDrafts.find(d => d.id === draftId);
      if (specificDraft) {
        void loadAndOpen(specificDraft, draftId);
      } else {
        // Fallback: fetch directly from IndexedDB if allDrafts hasn't completed loading yet
        void getDraftFromIndexedDB(draftId).then((record) => {
          if (cancelled || !record) return;
          const raw = Array.isArray(record.journeys) ? record.journeys : [];
          const draftObj: TourDiaryDraft = {
            version: DRAFT_VERSION,
            id: record.id,
            officerName: record.officer_name || '',
            designation: record.designation || '',
            customDesignation: record.customDesignation || '',
            district: record.district || '',
            customDistrict: record.customDistrict || '',
            mandal: record.mandal || '',
            customMandal: record.customMandal || '',
            division: record.division || '',
            customDivision: record.customDivision || '',
            year: record.year,
            month: record.month,
            openingMeter: record.opening_meter,
            closingMeter: null,
            totalKm: raw.reduce((sum: number, j: { distance_km?: number }) => sum + (j.distance_km || 0), 0),
            journeys: raw,
            dateStatusOverrides: record.dateStatusOverrides || {},
            dateRemarks: record.dateRemarks || {},
            displayName: record.displayName,
            explicitlySaved: record.explicitly_saved,
            createdAt: record.createdAt,
            updatedAt: record.updatedAt
          };
          void loadAndOpen(draftObj, draftId);
        });
      }
    } else if (resumableDraft) {
      // Otherwise load the auto-detected resumable draft
      void loadAndOpen(resumableDraft, resumableDraft.id || 'resumable-loaded');
    }

    return () => {
      cancelled = true;
    };
  }, [resumeDraft, resumableDraft, allDrafts, location.search, initialDraftId, loadDraftFromLocal]);

  // Load data when month/year changes
  useEffect(() => {
    // Load holidays regardless of user (static data)
    if (mounted) {
      loadHolidays();
    }
    if (mounted && user) {
      loadAllData();
    } else if (mounted && !user) {
      // If mounted but no user, stop loading
      setLoading(false);
    }
  }, [mounted, currentYear, currentMonth, user, loadAllData]);

  // Track unsaved changes
  useEffect(() => {
    const currentState = JSON.stringify({
      officerName,
      designation,
      district,
      mandal,
      division,
      journeys,
      dateStatusOverrides,
      dateRemarks
    });
    
    const hasContent =
      journeys.length > 0 ||
      Object.keys(dateStatusOverrides).length > 0 ||
      Object.keys(dateRemarks).length > 0;

    if (currentState !== lastSavedState && (lastSavedState !== '' || hasContent)) {
      setHasUnsavedChanges(true);
    }
  }, [officerName, designation, district, mandal, division, journeys, dateStatusOverrides, dateRemarks, lastSavedState]);

  // Autosave draft to IndexedDB (debounced)
  const autosaveDraft = useCallback(async () => {
    if (showLandingPageRef.current || !user?.id) {
      return;
    }
    const effectiveOfficerName = (officerName || officerInfo?.name || (user?.user_metadata?.full_name as string) || (user?.user_metadata?.name as string) || user?.email || '').trim();
    if (!effectiveOfficerName || !currentMonth || !currentYear) {
      return;
    }

    try {
      const officerId = user.id;
      const hasEntries =
        journeys.length > 0 ||
        Object.keys(dateStatusOverrides).length > 0 ||
        Object.keys(dateRemarks).length > 0;
      const draftId = `${officerId}_${currentYear}-${String(currentMonth).padStart(2, '0')}`;
      // Preserve the explicit-save flag: once the user taps "Save Draft" the
      // record stays in My Diaries even while autosave keeps it updated.
      const existing = await getDraftFromIndexedDB(draftId);
      const explicitlySaved = existing?.explicitly_saved === true;
      if (!hasEntries && !explicitlySaved) {
        // Only remove an in-progress session draft if the user actively cleared
        // entries in this session; never delete on initial mount/refresh.
        if (hasUnsavedChanges) {
          await deleteDraftFromIndexedDB(draftId);
          setLastSaved(new Date());
        }
        return;
      }

      // Safeguard: do not overwrite existing draft with empty journeys if current state is not marked unsaved
      if (!hasEntries && existing && (existing.journeys || []).length > 0 && !hasUnsavedChanges) {
        return;
      }

      const effectiveOpeningMeter = journeys.length > 0
        ? Math.min(...journeys.map(j => j.meter_from))
        : (tourDiary?.opening_meter || existing?.opening_meter || 0);

      await saveDraftToIndexedDB(
        officerId,
        effectiveOfficerName,
        designation || customDesignation || existing?.designation || '',
        district || customDistrict || existing?.district || '',
        mandal || customMandal || existing?.mandal || '',
        currentYear,
        currentMonth,
        effectiveOpeningMeter,
        journeys,
        dateStatusOverrides,
        dateRemarks,
        explicitlySaved,
        {
          division: division || existing?.division || '',
          customDesignation: customDesignation || existing?.customDesignation || '',
          customDistrict: customDistrict || existing?.customDistrict || '',
          customMandal: customMandal || existing?.customMandal || '',
          customDivision: customDivision || existing?.customDivision || '',
        }
      );
      setLastSaved(new Date());
      setLastSavedState(JSON.stringify({
        officerName,
        designation,
        district,
        mandal,
        division,
        journeys,
        dateStatusOverrides,
        dateRemarks
      }));
      setHasUnsavedChanges(false);
    } catch (error) {
      console.error('Error autosaving draft:', error);
    }
  }, [officerName, officerInfo, designation, customDesignation, district, customDistrict, mandal, customMandal, division, customDivision, currentYear, currentMonth, tourDiary, journeys, dateStatusOverrides, dateRemarks, user, hasUnsavedChanges]);

  // Trigger autosave when hasUnsavedChanges becomes true
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    if (autosaveTimeoutRef.current) {
      clearTimeout(autosaveTimeoutRef.current);
    }
    autosaveTimeoutRef.current = setTimeout(() => {
      autosaveDraft();
    }, 2000); // 2 second debounce
    return () => {
      if (autosaveTimeoutRef.current) {
        clearTimeout(autosaveTimeoutRef.current);
        autosaveTimeoutRef.current = null;
      }
    };
  }, [hasUnsavedChanges, autosaveDraft]);

  // Persist the recovery snapshot synchronously (used by the debounced effect
  // and by the background-flush handler).
  const persistRecoveryNow = useCallback((force = false) => {
    if (showLandingPageRef.current || !user?.id) return;
    const effectiveOfficerName = (officerName || officerInfo?.name || (user?.user_metadata?.full_name as string) || (user?.user_metadata?.name as string) || user?.email || '').trim();
    const hasContent =
      journeys.length > 0 ||
      Object.keys(dateStatusOverrides).length > 0 ||
      Object.keys(dateRemarks).length > 0;
    if (((force && hasContent) || hasUnsavedChanges) && effectiveOfficerName && currentMonth && currentYear) {
      const calcOpeningMeter = journeys.length > 0 ? Math.min(...journeys.map(j => j.meter_from)) : (tourDiary?.opening_meter || 0);
      const calcClosingMeter = journeys.length > 0 ? Math.max(...journeys.map(j => j.meter_to)) : (tourDiary?.closing_meter || null);
      const calcTotalKm = tourDiary?.total_km || journeys.reduce((sum, j) => sum + (j.distance_km || 0), 0);

      const recoveryDraft: TourDiaryDraft = {
        version: DRAFT_VERSION,
        id: generateDraftId(effectiveOfficerName, currentYear, currentMonth),
        officerName: effectiveOfficerName,
        designation,
        mandal,
        division,
        district,
        month: currentMonth,
        year: currentYear,
        journeys,
        dateStatusOverrides,
        dateRemarks,
        openingMeter: calcOpeningMeter,
        closingMeter: calcClosingMeter,
        totalKm: calcTotalKm,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      saveRecoveryState(recoveryDraft, user.id);
    }
  }, [hasUnsavedChanges, officerName, officerInfo, designation, district, mandal, division, journeys, dateStatusOverrides, dateRemarks, currentMonth, currentYear, tourDiary, user]);

  // Auto-save recovery state with debouncing
  useEffect(() => {
    const timer = setTimeout(() => persistRecoveryNow(), 1000);
    return () => clearTimeout(timer);
  }, [persistRecoveryNow]);

  // Flush pending draft + recovery writes when the page is backgrounded
  // (phone call, app switch) so debounced saves are not lost.
  const autosaveDraftRef = useRef(autosaveDraft);
  const persistRecoveryRef = useRef(persistRecoveryNow);
  const showLandingPageRef = useRef(showLandingPage);
  const hasUnsavedChangesRef = useRef(hasUnsavedChanges);
  useEffect(() => {
    autosaveDraftRef.current = autosaveDraft;
    persistRecoveryRef.current = persistRecoveryNow;
    showLandingPageRef.current = showLandingPage;
    hasUnsavedChangesRef.current = hasUnsavedChanges;
  });

  useEffect(() => {
    const flushOnHidden = () => {
      if (document.visibilityState === 'hidden' && !showLandingPageRef.current && hasUnsavedChangesRef.current) {
        persistRecoveryRef.current(true);
        void autosaveDraftRef.current();
      }
    };
    const flushOnPageHide = () => {
      if (!showLandingPageRef.current && hasUnsavedChangesRef.current) {
        persistRecoveryRef.current(true);
        void autosaveDraftRef.current();
      }
    };
    document.addEventListener('visibilitychange', flushOnHidden);
    window.addEventListener('pagehide', flushOnPageHide);
    return () => {
      document.removeEventListener('visibilitychange', flushOnHidden);
      window.removeEventListener('pagehide', flushOnPageHide);
    };
  }, []);

  // Before unload protection
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  // While a diary/draft is open (off the landing view), surface the module
  // itself in the breadcrumb so users can tap back to the Tour Diary home.
  useEffect(() => {
    if (showLandingPage) {
      clearBreadcrumbTrail();
      return;
    }
    setBreadcrumbTrail([{ label: t('Tour Diary', 'టూర్ డైరీ'), page: 'tour-diary' }]);
  }, [showLandingPage, t]);

  useEffect(() => () => clearBreadcrumbTrail(), []);

  // Load officer profile (officer_profiles table) whenever it changes, and
  // prefill empty Officer Details fields from it.
  useEffect(() => {
    loadOfficerInfo();
    prefillOfficerDetailsFromProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, officerProfile]);

  // Load officer information — prefers the officer_profiles record (kept in
  // sync via Settings) over auth user_metadata.
  function loadOfficerInfo() {
    try {
      const meta = user?.user_metadata || {};
      const profile = officerProfile;
      const designationRaw = profile?.designation || (meta.designation as string) || '';
      const designationLabel = OFFICER_DESIGNATION_OPTIONS.find((o) => o.value === designationRaw)?.label || designationRaw;
      setOfficerInfo({
        name: profile?.full_name || (meta.full_name as string) || (meta.name as string) || 'Officer',
        designation: statutoryDesignationForProfile(designationRaw) || designationLabel || 'Mandal Agriculture Officer',
        office: (meta.office as string) || 'Tiryani',
        mandal: profile?.mandal || (meta.mandal as string) || 'Tiryani',
        division: profile?.division || (meta.division as string) || '',
        district: normalizeTelanganaDistrict(profile?.district || (meta.district as string) || '') || profile?.district || (meta.district as string) || 'Kumram Bheem Asifabad'
      });
      setDivision((prev) => prev || profile?.division || (meta.division as string) || '');
    } catch (error) {
      console.error('Error loading officer info:', error);
    }
  }

  // Prefill Officer Details form fields from the officer profile or auth metadata.
  // Only fills fields that are still empty so drafts and manual entries always win.
  function prefillOfficerDetailsFromProfile() {
    const profile = officerProfile;
    const meta = user?.user_metadata || {};

    if (!officerName) {
      const detectedName = profile?.full_name || (meta.full_name as string) || (meta.name as string) || (user?.email ? user.email.split('@')[0] : '');
      if (detectedName) setOfficerName(detectedName);
    }

    let effectiveDesignation = designation;
    const profileDesignation = profile?.designation || (meta.designation as string);
    if (!effectiveDesignation && profileDesignation) {
      const statutory = statutoryDesignationForProfile(profileDesignation);
      const seed = SEED_DESIGNATION_OPTIONS.find((o) => o.value === statutory);
      if (seed) {
        setDesignation(seed.value);
        effectiveDesignation = seed.value;
      } else {
        setDesignation('Others');
        effectiveDesignation = 'Others';
        const opt = OFFICER_DESIGNATION_OPTIONS.find((o) => o.value === profileDesignation);
        setCustomDesignation(opt ? opt.label : (profileDesignation || statutory || ''));
      }
    }

    const profileDistrict = profile?.district || (meta.district as string);
    if (!district) {
      const districtNorm = normalizeTelanganaDistrict(profileDistrict || '');
      if (districtNorm) {
        setDistrict(districtNorm);
      } else if (profileDistrict) {
        setDistrict('Others');
        setCustomDistrict(profileDistrict);
      }
    }

    const districtKey = normalizeTelanganaDistrict(district || profileDistrict || '');
    if (!districtKey) return;

    const showMandal = effectiveDesignation === 'Mandal Agriculture Officer' || effectiveDesignation === 'Others' || effectiveDesignation === '';
    const showDivision = effectiveDesignation !== 'District Agriculture Officer';

    const profileMandal = profile?.mandal || (meta.mandal as string);
    if (profileMandal && showMandal && !mandal && !customMandal) {
      if (profileMandal === 'District HQ' || profileMandal.toLowerCase() === 'all') {
        setMandal('Others');
        setCustomMandal('District HQ');
      } else {
        const match = getMandalsForDistrict(districtKey).find((m) => m.toLowerCase() === profileMandal.toLowerCase());
        if (match) setMandal(match);
        else { setMandal('Others'); setCustomMandal(profileMandal); }
      }
    }

    const profileDivision = profile?.division || (meta.division as string);
    if (profileDivision && showDivision && !division && !customDivision) {
      const match = getDivisionsForDistrict(districtKey).find((d) => d.toLowerCase() === profileDivision.toLowerCase());
      if (match) setDivision(match);
      else { setDivision('Others'); setCustomDivision(profileDivision); }
    }
  }


  // Save draft to IndexedDB (explicit save)
  async function saveDraftToLocal() {
    const effectiveOfficerName = (officerName || officerInfo?.name || (user?.user_metadata?.full_name as string) || (user?.user_metadata?.name as string) || user?.email || '').trim();
    if (!effectiveOfficerName) {
      showToast('Please enter Officer Name before saving the draft.', 'error');
      return;
    }
    if (!officerName) {
      setOfficerName(effectiveOfficerName);
    }

    if (!currentMonth || !currentYear) {
      showToast('Please select Month and Year before saving the draft.', 'error');
      return;
    }

    setIsSavingDraft(true);

    try {
      const officerId = user?.id || effectiveOfficerName;
      const effectiveOpeningMeter = journeys.length > 0
        ? Math.min(...journeys.map(j => j.meter_from))
        : (tourDiary?.opening_meter || 0);

      await saveDraftToIndexedDB(
        officerId,
        effectiveOfficerName,
        designation || customDesignation || '',
        district || customDistrict || '',
        mandal || customMandal || '',
        currentYear,
        currentMonth,
        effectiveOpeningMeter,
        journeys,
        dateStatusOverrides,
        dateRemarks,
        true,
        { division, customDesignation, customDistrict, customMandal, customDivision }
      );

      // The work is now persisted as an explicit draft - clear the in-progress
      // recovery record so it is not offered again as "unsaved" on next launch.
      safeStorage.removeItem(getRecoveryStorageKey(user?.id));
      setRecoveryDraft(null);
      setShowRecoveryPrompt(false);

      setLastSaved(new Date());
      setLastSavedState(JSON.stringify({
        officerName: effectiveOfficerName,
        designation,
        district,
        mandal,
        division,
        journeys,
        dateStatusOverrides,
        dateRemarks
      }));
      setHasUnsavedChanges(false);

      // Reload drafts from IndexedDB
      await loadAllDrafts();
      const monthName = MONTHS[currentMonth - 1];
      showToast(`${monthName} ${currentYear} draft saved (${journeys.length} ${journeys.length === 1 ? 'entry' : 'entries'})`, 'success');
    } catch (error) {
      console.error('Error saving draft:', error);
      showToast('Failed to save draft. Please try again.', 'error');
    } finally {
      setIsSavingDraft(false);
    }
  }

  // Load journeys for current month - journeys are managed locally through the draft system
  async function loadJourneys() {
    // Preserve in-memory journeys; do not clear unconditionally
  }

  // Load holidays for configured years (2026 & 2027)
  async function loadHolidays() {
    const staticHolidays = TOUR_DIARY_HOLIDAYS.map((h, index) => ({
      ...h,
      id: `static-${index}`
    }));
    setHolidays(staticHolidays);
  }

  function getDefaultHolidaysForDate(date: string): Holiday[] {
    // Date is in DD-MM-YYYY format, holidays are stored with date in DD-MM-YYYY format
    return holidaysByDate.get(date) || [];
  }

  function getDisplayedHolidaysForDate(date: string): Holiday[] {
    const override = dateStatusOverrides[date];
    if (!override) return getDefaultHolidaysForDate(date);
    if (override.status === 'WORKING') return [];

    return [{
      id: `override-${date}`,
      year: currentYear,
      date: displayDateToHolidayDate(date),
      holiday_name: override.holiday_name || getHolidayTypeLabel(override.holiday_type),
      holiday_type: override.holiday_type
    }];
  }

  function getSpecialDateStatus(date: string, day: number): SpecialDateStatus | null {
    return resolveSpecialDateStatus({
      year: currentYear,
      month: currentMonth,
      day,
      leaveType: getDateLeaveType(date),
      displayedHolidays: getDisplayedHolidaysForDate(date)
    });
  }


  function getSpecialDateStatusForRow(row: any[]): SpecialDateStatus | null {
    const date = typeof row?.[0] === 'string' ? row[0] : '';
    const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(date);
    if (!match) return null;

    return getSpecialDateStatus(date, parseInt(match[1], 10));
  }

  function updateDateStatusOverrideName(date: string, holidayName: string) {
    setDateStatusOverrides((previous) => {
      const existing = previous[date];
      if (!existing || existing.status === 'WORKING') return previous;
      return {
        ...previous,
        [date]: {
          ...existing,
          holiday_name: holidayName
        }
      };
    });
  }

  // Leave and Optional Holiday Actions
  async function availLeave(date: string) {
    const dayJourneys = getJourneysForDate(date);
    if (dayJourneys.length > 0) {
      const proceed = await askConfirm({
        title: 'Avail leave?',
        message: 'This date already contains tour details. Availing leave will disable the tour entry for this date.',
        confirmLabel: 'Avail Leave',
        destructive: true
      });
      if (!proceed) {
        return;
      }
    }

    setDateStatusOverrides((previous) => ({
      ...previous,
      [date]: {
        status: 'WORKING',
        holiday_name: '',
        holiday_type: 'GENERAL',
        leave_type: 'NORMAL_LEAVE'
      }
    }));
    setActionMenuOpen(null);
  }

  // Avail Leave on Optional Holiday
  async function availLeaveOnOptionalHoliday(date: string) {
    const dayJourneys = getJourneysForDate(date);
    if (dayJourneys.length > 0) {
      const proceed = await askConfirm({
        title: 'Avail leave?',
        message: 'This date already contains tour details. Availing leave will disable the tour entry for this date.',
        confirmLabel: 'Avail Leave',
        destructive: true
      });
      if (!proceed) {
        return;
      }
    }

    // Preserve the optional holiday info
    const displayedHolidays = getDisplayedHolidaysForDate(date);
    const optionalHoliday = displayedHolidays.find(h => h.holiday_type === 'OPTIONAL');
    
    setDateStatusOverrides((previous) => ({
      ...previous,
      [date]: {
        status: 'OPTIONAL',
        holiday_name: optionalHoliday?.holiday_name || '',
        holiday_type: 'OPTIONAL',
        leave_type: 'OPTIONAL_HOLIDAY_LEAVE'
      }
    }));
    setActionMenuOpen(null);
  }

  function cancelLeave(date: string) {
    setDateStatusOverrides((previous) => {
      const next = { ...previous };
      if (next[date]?.leave_type === 'NORMAL_LEAVE' || next[date]?.leave_type === 'OPTIONAL_HOLIDAY_LEAVE') {
        delete next[date];
      }
      return next;
    });
    setActionMenuOpen(null);
  }

  function availOptionalHoliday(date: string) {
    const holiday = getDisplayedHolidaysForDate(date).find(h => h.holiday_type === 'OPTIONAL');
    if (!holiday) return;
    
    setDateStatusOverrides((previous) => ({
      ...previous,
      [date]: {
        status: 'OPTIONAL',
        holiday_name: holiday.holiday_name,
        holiday_type: 'OPTIONAL',
        leave_type: 'OPTIONAL_HOLIDAY'
      }
    }));
    setActionMenuOpen(null);
  }

  function cancelOptionalHoliday(date: string) {
    setDateStatusOverrides((previous) => {
      const next = { ...previous };
      if (next[date]?.leave_type === 'OPTIONAL_HOLIDAY') {
        delete next[date];
      }
      return next;
    });
    setActionMenuOpen(null);
  }

  function markAsWorkingDay(date: string) {
    setDateStatusOverrides((previous) => ({
      ...previous,
      [date]: {
        status: 'WORKING',
        holiday_name: '',
        holiday_type: 'GENERAL',
        leave_type: 'NONE'
      }
    }));
    setActionMenuOpen(null);
  }

  function restoreDefaultStatus(date: string) {
    setDateStatusOverrides((previous) => {
      const next = { ...previous };
      delete next[date];
      return next;
    });
    setActionMenuOpen(null);
  }

  function getDateLeaveType(date: string): LeaveType {
    return dateStatusOverrides[date]?.leave_type || 'NONE';
  }

  function isTourEntryDisabled(date: string): boolean {
    const leaveType = getDateLeaveType(date);
    const isSundayDay = isSunday(currentYear, currentMonth, parseInt(date.split('-')[0]));
    const isSecondSaturdayDay = isSecondSaturday(currentYear, currentMonth, parseInt(date.split('-')[0]));
    const holiday = getDisplayedHolidaysForDate(date).find(h => h.holiday_type === 'GENERAL');
    const dateOverride = dateStatusOverrides[date];
    
    // Allow journey if date is marked as working day (override)
    if (dateOverride?.status === 'WORKING') {
      return leaveType !== 'NONE';
    }
    
    // Disable for all leave types including OPTIONAL_HOLIDAY_LEAVE
    return leaveType !== 'NONE' || isSundayDay || isSecondSaturdayDay || !!holiday;
  }

  // Get journeys for a specific date
  function getJourneysForDate(date: string): TourJourney[] {
    return journeys.filter(j => j.journey_date === date);
  }

  // Check if a date has a completed journey (all mandatory fields filled and saved)
  function hasCompletedJourney(date: string): boolean {
    const dayJourneys = getJourneysForDate(date);
    if (dayJourneys.length === 0) return false;
    
    // Check if at least one journey has all mandatory fields
    return dayJourneys.some(j => 
      j.to_place && 
      j.distance_km !== null && j.distance_km !== undefined && j.distance_km > 0 &&
      j.purposes && j.purposes.length > 0
    );
  }

  // Check if journey entry is required for a date (working day, not holiday/leave)
  function isJourneyRequired(date: string): boolean {
    return !isTourEntryDisabled(date);
  }

  // Check if all previous working days in the month have completed journeys
  function arePreviousWorkingDaysCompleted(targetDate: string): boolean {
    if (!targetDate) return true;
    const parts = targetDate.split('-').map(Number);
    const targetDay = parts[0];
    if (!targetDay || isNaN(targetDay)) return true;

    for (let day = 1; day < targetDay; day++) {
      const date = formatDate(currentYear, currentMonth, day);
      if (isJourneyRequired(date) && !hasCompletedJourney(date)) {
        return false;
      }
    }
    return true;
  }

  // Find the earliest incomplete working day before a target date
  function firstIncompleteWorkingDay(targetDate: string): string | null {
    if (!targetDate) return null;
    const parts = targetDate.split('-').map(Number);
    const targetDay = parts[0];
    if (!targetDay || isNaN(targetDay)) return null;

    for (let day = 1; day < targetDay; day++) {
      const date = formatDate(currentYear, currentMonth, day);
      if (isJourneyRequired(date) && !hasCompletedJourney(date)) {
        return date;
      }
    }
    return null;
  }

  // Expand a day card and scroll it into view (used by mini-calendar + warnings)
  function scrollToDay(date: string) {
    setExpandedOverrides(prev => ({ ...prev, [date]: true }));
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        document.getElementById(`day-card-${date}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  }

  function isTodayDate(day: number): boolean {
    const today = new Date();
    return day === today.getDate() && currentMonth === today.getMonth() + 1 && currentYear === today.getFullYear();
  }

  // Whether a day card is expanded: explicit toggle wins, otherwise auto-expand today + days with entries
  function isDayExpanded(date: string, day: number, dayJourneys: TourJourney[]): boolean {
    if (expandedOverrides[date] !== undefined) return expandedOverrides[date];
    return isTodayDate(day) || dayJourneys.length > 0;
  }

  function toggleDayExpanded(date: string, day: number, dayJourneys: TourJourney[]) {
    const current = isDayExpanded(date, day, dayJourneys);
    setExpandedOverrides(prev => ({ ...prev, [date]: !current }));
  }

  function setAllDaysExpanded(expanded: boolean) {
    const next: Record<string, boolean> = {};
    for (let day = 1; day <= getDaysInMonth(currentYear, currentMonth); day++) {
      next[formatDate(currentYear, currentMonth, day)] = expanded;
    }
    setExpandedOverrides(next);
  }

  // Autocomplete suggestions built from previously entered journeys (current diary + all saved drafts)
  const placeSuggestions = useMemo(() => {
    const places = new Set<string>();
    const collect = (list: TourJourney[]) => {
      list.forEach(j => {
        if (j.from_place?.trim()) places.add(j.from_place.trim());
        if (j.to_place?.trim()) places.add(j.to_place.trim());
      });
    };
    collect(journeys);
    allDrafts.forEach(d => collect(d.journeys || []));
    return Array.from(places).sort((a, b) => a.localeCompare(b));
  }, [journeys, allDrafts]);

  // Village search suggestions for "To Place":
  // - DAO & ADA: all villages in the concerned district
  // - Other roles (MAO, etc.): villages in the concerned mandal
  const [mandalVillages, setMandalVillages] = useState<string[]>([]);
  const activeDistrictForVillages = (district === 'Others' ? customDistrict : district) || officerProfile?.district || '';
  const activeMandalForVillages = (mandal === 'Others' ? customMandal : mandal) || officerProfile?.mandal || '';
  const activeDesignationRaw = designation || officerProfile?.designation || '';
  const activeStatutoryDesignation = statutoryDesignationForProfile(activeDesignationRaw);
  const isDistrictWideVillageRole =
    activeStatutoryDesignation === 'District Agriculture Officer' ||
    activeStatutoryDesignation === 'Asst. Director of Agriculture' ||
    /\b(dao|ada)\b/i.test(activeDesignationRaw);

  useEffect(() => {
    let cancelled = false;
    if (isDistrictWideVillageRole) {
      if (!activeDistrictForVillages) {
        setMandalVillages([]);
        return;
      }
      void loadVillagesForDistrict(activeDistrictForVillages).then((list) => {
        if (!cancelled) setMandalVillages(list);
      });
      return () => { cancelled = true; };
    }
    if (!activeMandalForVillages) {
      setMandalVillages([]);
      return;
    }
    void loadVillagesForMandal(activeDistrictForVillages, activeMandalForVillages).then((list) => {
      if (!cancelled) setMandalVillages(list);
    });
    return () => { cancelled = true; };
  }, [activeDistrictForVillages, activeMandalForVillages, isDistrictWideVillageRole]);

  const toPlaceSuggestions = useMemo(() => {
    const merged = new Map<string, string>();
    for (const p of placeSuggestions) merged.set(p.toLowerCase(), p);
    for (const v of mandalVillages) {
      if (!merged.has(v.toLowerCase())) merged.set(v.toLowerCase(), v);
    }
    const trimmedDistrict = activeDistrictForVillages.trim();
    if (trimmedDistrict) {
      const canonicalDistrict = normalizeTelanganaDistrict(trimmedDistrict) || trimmedDistrict;
      if (!merged.has(canonicalDistrict.toLowerCase())) {
        merged.set(canonicalDistrict.toLowerCase(), canonicalDistrict);
      }
    }
    return Array.from(merged.values()).sort((a, b) => a.localeCompare(b));
  }, [placeSuggestions, mandalVillages, activeDistrictForVillages]);

  const [toPlaceFocused, setToPlaceFocused] = useState(false);
  const RECENT_TO_PLACES_KEY = 'tiryani-tour-diary-recent-places';
  const [recentToPlaces, setRecentToPlaces] = useState<string[]>(() => {
    try {
      const raw = safeStorage.getItem(RECENT_TO_PLACES_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string' && v.trim().length > 0).slice(0, 12) : [];
    } catch {
      return [];
    }
  });

  const recordRecentToPlace = (value: string) => {
    const clean = value.trim();
    if (!clean) return;
    setRecentToPlaces((prev) => {
      const next = [clean, ...prev.filter((p) => p.toLowerCase() !== clean.toLowerCase())].slice(0, 12);
      try {
        safeStorage.setItem(RECENT_TO_PLACES_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  // Ordered list of recently typed/selected + previously saved places
  const orderedRecentPlaces = useMemo(() => {
    const merged = new Map<string, string>();
    for (const p of recentToPlaces) {
      const clean = p.trim();
      if (clean && !merged.has(clean.toLowerCase())) merged.set(clean.toLowerCase(), clean);
    }
    for (const p of placeSuggestions) {
      const clean = p.trim();
      if (clean && !merged.has(clean.toLowerCase())) merged.set(clean.toLowerCase(), clean);
    }
    return Array.from(merged.values());
  }, [recentToPlaces, placeSuggestions]);

  const recentPlacesLower = useMemo(() => {
    return new Set(orderedRecentPlaces.map((p) => p.toLowerCase()));
  }, [orderedRecentPlaces]);

  const filteredToPlaceSuggestions = useMemo(() => {
    const query = formData.to_place.trim().toLowerCase();
    if (!query) {
      // When empty & focused, show only recently used / saved places (never the full village list)
      return orderedRecentPlaces.slice(0, 6);
    }
    const recentPrefix: string[] = [];
    const otherPrefix: string[] = [];
    const recentContains: string[] = [];
    const otherContains: string[] = [];
    for (const item of toPlaceSuggestions) {
      const lower = item.toLowerCase();
      if (lower === query) continue;
      const isRecent = recentPlacesLower.has(lower);
      if (lower.startsWith(query)) {
        (isRecent ? recentPrefix : otherPrefix).push(item);
      } else if (lower.includes(query)) {
        (isRecent ? recentContains : otherContains).push(item);
      }
    }
    return [...recentPrefix, ...otherPrefix, ...recentContains, ...otherContains].slice(0, 8);
  }, [formData.to_place, toPlaceSuggestions, orderedRecentPlaces, recentPlacesLower]);

  const distanceSuggestions = useMemo(() => {
    const distances = new Set<number>();
    const collect = (list: TourJourney[]) => {
      list.forEach(j => {
        if (j.distance_km > 0) distances.add(j.distance_km);
      });
    };
    collect(journeys);
    allDrafts.forEach(d => collect(d.journeys || []));
    return Array.from(distances).sort((a, b) => a - b);
  }, [journeys, allDrafts]);

  // Calculate monthly summary - Centralized calculation function for UI, Preview, and PDF
  function calculateMonthlySummary() {
    const totalDaysInMonth = getDaysInMonth(currentYear, currentMonth);
    
    // Track dates for each category
    const sundayDates: string[] = [];
    const secondSaturdayDates: string[] = [];
    const governmentHolidayDates: string[] = [];
    const optionalHolidayDates: string[] = [];
    
    let optionalHolidaysAvailed = 0;
    let leavesAvailed = 0;

    for (let day = 1; day <= totalDaysInMonth; day++) {
      const date = formatDate(currentYear, currentMonth, day);
      const isSundayDay = isSunday(currentYear, currentMonth, day);
      const isSecondSaturdayDay = isSecondSaturday(currentYear, currentMonth, day);
      const displayedHolidays = getDisplayedHolidaysForDate(date);
      const hasGeneralHoliday = displayedHolidays.some(holiday => holiday.holiday_type === 'GENERAL');
      const hasOptionalHoliday = displayedHolidays.some(holiday => holiday.holiday_type === 'OPTIONAL');
      
      // Track dates by category
      if (isSundayDay) {
        sundayDates.push(date);
      }
      if (isSecondSaturdayDay) {
        secondSaturdayDates.push(date);
      }
      if (hasGeneralHoliday) {
        governmentHolidayDates.push(date);
      }
      if (hasOptionalHoliday) {
        optionalHolidayDates.push(date);
      }
      
      // Count leaves and optional holidays availed
      const leaveType = getDateLeaveType(date);
      if (leaveType === 'NORMAL_LEAVE' || leaveType === 'OPTIONAL_HOLIDAY_LEAVE') {
        leavesAvailed++;
      } else if (leaveType === 'OPTIONAL_HOLIDAY') {
        optionalHolidaysAvailed++;
      }
    }

    // Calculate unique non-working days (avoid double-counting overlaps)
    const allNonWorkingDates = new Set<string>();
    sundayDates.forEach(date => allNonWorkingDates.add(date));
    secondSaturdayDates.forEach(date => allNonWorkingDates.add(date));
    governmentHolidayDates.forEach(date => allNonWorkingDates.add(date));
    
    const uniqueNonWorkingDays = allNonWorkingDates.size;
    
    // Working Days = Total Days - Unique Non-Working Days
    const workingDays = Math.max(0, totalDaysInMonth - uniqueNonWorkingDays);
    
    // Calculate total distance from journeys - filter by selected month/year
    const journeysInMonth = journeys.filter(j => {
      const journeyDate = j.journey_date; // Format: DD-MM-YYYY
      const [, month, year] = journeyDate.split('-').map(Number);
      return year === currentYear && month === currentMonth;
    });
    const totalDistance = journeysInMonth.reduce((sum, j) => sum + (j.distance_km || 0), 0);

    // Tour Days = Number of unique dates having at least one valid saved Add Journey entry in the selected month
    // Exclude dates that are invalid for tour activity under existing Leave/Optional Holiday business rules
    const uniqueJourneyDates = new Set<string>();
    journeysInMonth.forEach(journey => {
      const journeyDate = journey.journey_date;

      // Check if this date is valid for tour activity (not a leave or optional holiday availed)
      const leaveType = getDateLeaveType(journeyDate);
      const isLeave = leaveType === 'NORMAL_LEAVE' || leaveType === 'OPTIONAL_HOLIDAY_LEAVE';
      const isOptionalHolidayAvailed = leaveType === 'OPTIONAL_HOLIDAY';
      
      // Only count as Tour Day if not a leave or optional holiday availed
      if (!isLeave && !isOptionalHolidayAvailed) {
        uniqueJourneyDates.add(journeyDate);
      }
    });
    const tourDays = uniqueJourneyDates.size;

    // Calculate meter readings from journeys - filter by selected month/year
    const meterReadingsInMonth = journeysInMonth.map(j => j.meter_to).filter(m => m !== null && m !== undefined);
    const closingMeter = meterReadingsInMonth.length > 0 ? Math.max(...meterReadingsInMonth) : 0;
    const openingMeter = journeysInMonth.length > 0 ? Math.min(...journeysInMonth.map(j => j.meter_from)) : 0;

    // Count unique villages visited (split by space or comma) - filter by selected month/year
    const villagesSet = new Set<string>();
    journeysInMonth.forEach(journey => {
      if (journey.to_place) {
        const villages = journey.to_place.split(/[, ]+/).map(v => v.trim()).filter(v => v.length > 0);
        villages.forEach(v => villagesSet.add(v));
      }
    });

    return {
      totalDays: totalDaysInMonth,
      workingDays,
      tourDays,
      totalDistance,
      closingMeter,
      openingMeter,
      villagesVisited: villagesSet.size,
      sundays: sundayDates.length,
      secondSaturdays: secondSaturdayDates.length,
      governmentHolidays: governmentHolidayDates.length,
      optionalHolidays: optionalHolidayDates.length,
      optionalHolidaysAvailed,
      leavesAvailed,
      isReconciled: Math.abs((closingMeter - openingMeter) - totalDistance) < 0.1
    };
  }

  // Open journey form for new journey
  function openJourneyForm(date: string, continueFrom?: TourJourney) {
    // Check if previous working days have completed journeys before allowing navigation
    if (!arePreviousWorkingDaysCompleted(date)) {
      const missingDate = firstIncompleteWorkingDay(date);
      showToast(`Please complete the journey for ${missingDate || 'the earlier working days'} before moving ahead.`, 'warning');
      if (missingDate) scrollToDay(missingDate);
      return;
    }

    // Only one journey is allowed per date - open the existing entry for editing instead
    const existingJourneys = getJourneysForDate(date);
    if (existingJourneys.length > 0) {
      showToast('Only one journey is allowed per date. Opening the existing entry for editing.', 'info');
      editJourney(existingJourneys[0]);
      return;
    }

    setSelectedDate(date);
    setEditingJourney(null);
    setFormErrors({});

    const previousJourney = continueFrom || getJourneysForDate(date).slice(-1)[0];
    const lastJourney = journeys.slice(-1)[0];

    // Determine default from_place based on designation
    const normalizedDesignation = normalizeHeaderDesignation(getHeaderDesignation());
    let defaultFromPlace = mandal || officerInfo?.mandal || '';
    if (normalizedDesignation === 'asst director of agriculture' || normalizedDesignation === 'assistant director of agriculture') {
      defaultFromPlace = division || officerInfo?.division || '';
    } else if (normalizedDesignation === 'district agriculture officer') {
      defaultFromPlace = district || officerInfo?.district || '';
    }

    // Check if date is Tuesday and not a holiday/leave for default purpose
    const [day] = date.split('-').map(Number);
    const dayName = getDayName(currentYear, currentMonth, day);
    const isTuesday = dayName === 'Tuesday';
    const isHoliday = isTourEntryDisabled(date);
    const defaultPurposes = (isTuesday && !isHoliday) ? ['Rythu Nestham VC'] : [];

    setFormData({
      journey_date: date,
      from_place: continueFrom?.to_place || previousJourney?.to_place || defaultFromPlace,
      to_place: '',
      time_from: '09:00',
      time_to: '17:30',
      mode: 'Car',
      custom_mode_of_journey: '',
      meter_from: continueFrom?.meter_to || previousJourney?.meter_to || lastJourney?.meter_to || tourDiary?.opening_meter || 0,
      distance_km: 0,
      meter_to: continueFrom?.meter_to || previousJourney?.meter_to || lastJourney?.meter_to || tourDiary?.opening_meter || 0,
      purposes: defaultPurposes,
      custom_purpose: '',
      remarks: ''
    });

    setShowJourneyForm(true);
  }

  // Open journey form for editing
  function editJourney(journey: TourJourney) {
    setSelectedDate(journey.journey_date);
    setEditingJourney(journey);
    setFormErrors({});

    setFormData({
      journey_date: journey.journey_date,
      from_place: journey.from_place,
      to_place: journey.to_place,
      time_from: journey.time_from,
      time_to: journey.time_to,
      mode: journey.mode,
      custom_mode_of_journey: journey.custom_mode_of_journey || '',
      meter_from: journey.meter_from,
      distance_km: journey.distance_km,
      meter_to: journey.meter_to,
      purposes: journey.purposes || [],
      custom_purpose: journey.custom_purpose || '',
      remarks: journey.remarks || ''
    });

    setShowJourneyForm(true);
  }

  // Save journey
  async function saveJourney() {
    try {
      // Validate that previous working days are completed before allowing saving this journey
      if (!arePreviousWorkingDaysCompleted(formData.journey_date)) {
        const missingDate = firstIncompleteWorkingDay(formData.journey_date);
        showToast(`Cannot save journey without entering previous journey (${missingDate || 'earlier working days'}).`, 'warning');
        if (missingDate) scrollToDay(missingDate);
        return;
      }

      // Validation - mandatory fields shown inline
      const errors: Record<string, string> = {};
      if (!formData.to_place) {
        errors.to_place = 'To Place is required.';
      }
      if (formData.distance_km === null || formData.distance_km === undefined || formData.distance_km <= 0) {
        errors.distance_km = 'Please enter a valid distance greater than 0 km.';
      }
      if (formData.purposes.length === 0) {
        errors.purposes = 'At least one purpose is required.';
      }
      if (!formData.from_place) {
        errors.from_place = 'From Place is required.';
      }
      if (formData.meter_to < formData.meter_from) {
        errors.meter_to = 'Meter To cannot be less than Meter From.';
      }
      if (Object.keys(errors).length > 0) {
        setFormErrors(errors);
        showToast(Object.values(errors)[0], 'warning');
        return;
      }
      setFormErrors({});

      // One journey per date - block duplicates on create
      if (!editingJourney && journeys.some(j => j.journey_date === formData.journey_date)) {
        showToast('Only one journey per date is allowed. Edit the existing entry instead.', 'warning');
        setShowJourneyForm(false);
        return;
      }

      const journeyData: TourJourney = {
        id: editingJourney?.id || generateJourneyId(),
        tour_diary_id: tourDiary?.id || '',
        officer_id: user?.id || '',
        journey_date: formData.journey_date,
        from_place: formData.from_place,
        to_place: formData.to_place,
        time_from: formData.time_from,
        time_to: formData.time_to,
        mode: formData.mode,
        custom_mode_of_journey: formData.mode === 'Others' ? formData.custom_mode_of_journey : null,
        meter_from: formData.meter_from,
        distance_km: formData.distance_km,
        meter_to: formData.meter_to,
        purposes: formData.purposes,
        custom_purpose: formData.purposes.includes('Others') ? formData.custom_purpose : null,
        remarks: formData.remarks || null
      };

      if (editingJourney) {
        // Update existing journey in local state
        setJourneys(prev => prev.map(j => j.id === editingJourney.id ? journeyData : j));
      } else {
        // Add new journey to local state
        setJourneys(prev => [...prev, journeyData]);
      }
      recordRecentToPlace(formData.to_place);

      // If tour diary exists in database, also sync to Supabase.
      // tourDiary can be a local placeholder (recovery/draft id, not a real
      // tour_diaries UUID) - only sync when the id is a valid UUID.
      if (tourDiary && user?.id && UUID_RE.test(tourDiary.id)) {
        const supabaseJourneyData = {
          tour_diary_id: tourDiary.id,
          officer_id: user.id,
          journey_date: formData.journey_date,
          from_place: formData.from_place,
          to_place: formData.to_place,
          time_from: formData.time_from,
          time_to: formData.time_to,
          mode: formData.mode === 'Others' && formData.custom_mode_of_journey ? `Others (${formData.custom_mode_of_journey})` : formData.mode,
          meter_from: formData.meter_from,
          distance_km: formData.distance_km,
          meter_to: formData.meter_to,
          purpose: formData.purposes.map(p => p === 'Others' && formData.custom_purpose ? `Others (${formData.custom_purpose})` : p).join(', '),
          remarks: formData.remarks || null
        };

        if (editingJourney) {
          const { error } = await supabase
            .from('tour_journeys')
            .update(supabaseJourneyData)
            .eq('id', editingJourney.id);

          if (error) throw error;
        } else {
          const { error } = await supabase
            .from('tour_journeys')
            .insert(supabaseJourneyData);

          if (error) throw error;
        }
      }

      setShowJourneyForm(false);
      setEditingJourney(null);
      setHasUnsavedChanges(true);
      showToast(editingJourney ? 'Journey updated successfully' : 'Journey added successfully', 'success');
      setEditingJourney(null);
    } catch (error) {
      console.error('Error saving journey:', error);
      showToast('Failed to save journey. Please try again.', 'error');
    }
  }

  // Delete journey
  async function deleteJourney(journeyId: string) {
    const proceed = await askConfirm({
      title: 'Delete journey?',
      message: 'This journey entry will be permanently removed.',
      confirmLabel: 'Delete',
      destructive: true
    });
    if (!proceed) return;

    if (tourDiary && user?.id && UUID_RE.test(tourDiary.id) && UUID_RE.test(journeyId)) {
      try {
        const { error } = await supabase
          .from('tour_journeys')
          .delete()
          .eq('id', journeyId)
          .eq('officer_id', user.id);
        if (error) {
          console.error('Error deleting journey from Supabase:', error);
          showToast('Failed to delete journey from server. Please try again.', 'error');
          return;
        }
      } catch (err) {
        console.error('Error deleting journey:', err);
        showToast('Failed to delete journey from server. Please try again.', 'error');
        return;
      }
    }

    // Remove journey from local state
    setJourneys(prev => prev.filter(j => j.id !== journeyId));

    // Mark as unsaved changes so it gets saved to draft
    setHasUnsavedChanges(true);
  }


  // Change month/year and switch draft cleanly
  const changePeriod = useCallback(async (newYear: number, newMonth: number) => {
    if (newYear === currentYear && newMonth === currentMonth) return;

    // Flush any unsaved changes for the current period first
    if (hasUnsavedChanges) {
      const effectiveOfficerName = (officerName || officerInfo?.name || (user?.user_metadata?.full_name as string) || (user?.user_metadata?.name as string) || user?.email || '').trim();
      if (effectiveOfficerName) {
        const officerId = user?.id || effectiveOfficerName;
        const draftId = `${officerId}_${currentYear}-${String(currentMonth).padStart(2, '0')}`;
        const existing = await getDraftFromIndexedDB(draftId);
        const effectiveOpeningMeter = journeys.length > 0
          ? Math.min(...journeys.map(j => j.meter_from))
          : (tourDiary?.opening_meter || existing?.opening_meter || 0);

        await saveDraftToIndexedDB(
          officerId,
          effectiveOfficerName,
          designation || customDesignation || existing?.designation || '',
          district || customDistrict || existing?.district || '',
          mandal || customMandal || existing?.mandal || '',
          currentYear,
          currentMonth,
          effectiveOpeningMeter,
          journeys,
          dateStatusOverrides,
          dateRemarks,
          existing?.explicitly_saved === true,
          {
            division: division || existing?.division || '',
            customDesignation: customDesignation || existing?.customDesignation || '',
            customDistrict: customDistrict || existing?.customDistrict || '',
            customMandal: customMandal || existing?.customMandal || '',
            customDivision: customDivision || existing?.customDivision || '',
          }
        );
      }
    }

    setCurrentYear(newYear);
    setCurrentMonth(newMonth);

    // Look for an existing draft for the new period
    const effectiveOfficerName = (officerName || officerInfo?.name || (user?.user_metadata?.full_name as string) || (user?.user_metadata?.name as string) || user?.email || '').trim();
    const officerId = user?.id || effectiveOfficerName;
    const targetDraftId = `${officerId}_${newYear}-${String(newMonth).padStart(2, '0')}`;

    let targetDraft = allDrafts.find(d => d.year === newYear && d.month === newMonth);
    if (!targetDraft && officerId) {
      const direct = await getDraftFromIndexedDB(targetDraftId);
      if (direct) {
        const raw = Array.isArray(direct.journeys) ? direct.journeys : [];
        targetDraft = {
          version: DRAFT_VERSION,
          id: direct.id,
          officerName: direct.officer_name || effectiveOfficerName,
          designation: direct.designation || designation,
          customDesignation: direct.customDesignation || '',
          district: direct.district || district,
          customDistrict: direct.customDistrict || '',
          mandal: direct.mandal || mandal,
          customMandal: direct.customMandal || '',
          division: direct.division || division || '',
          customDivision: direct.customDivision || '',
          year: direct.year,
          month: direct.month,
          openingMeter: direct.opening_meter,
          closingMeter: null,
          totalKm: raw.reduce((sum: number, j: { distance_km?: number }) => sum + (j.distance_km || 0), 0),
          journeys: raw,
          dateStatusOverrides: direct.dateStatusOverrides || {},
          dateRemarks: direct.dateRemarks || {},
          displayName: direct.displayName,
          explicitlySaved: direct.explicitly_saved,
          createdAt: direct.createdAt,
          updatedAt: direct.updatedAt
        };
      }
    }

    if (targetDraft) {
      const raw = Array.isArray(targetDraft.journeys) ? targetDraft.journeys : [];
      setJourneys(raw);
      setDateStatusOverrides(targetDraft.dateStatusOverrides || {});
      setDateRemarks(targetDraft.dateRemarks || {});
      setLastSavedState(JSON.stringify({
        officerName: targetDraft.officerName || effectiveOfficerName,
        designation: targetDraft.designation || designation,
        district: targetDraft.district || district,
        mandal: targetDraft.mandal || mandal,
        division: targetDraft.division || division,
        journeys: raw,
        dateStatusOverrides: targetDraft.dateStatusOverrides || {},
        dateRemarks: targetDraft.dateRemarks || {}
      }));
    } else {
      setJourneys([]);
      setDateStatusOverrides({});
      setDateRemarks({});
      setLastSavedState(JSON.stringify({
        officerName: effectiveOfficerName,
        designation,
        district,
        mandal,
        division,
        journeys: [],
        dateStatusOverrides: {},
        dateRemarks: {}
      }));
    }
    setHasUnsavedChanges(false);
  }, [currentYear, currentMonth, hasUnsavedChanges, officerName, officerInfo, user, designation, customDesignation, district, customDistrict, mandal, customMandal, division, customDivision, journeys, dateStatusOverrides, dateRemarks, tourDiary, allDrafts]);

  // Navigate months
  function navigateMonth(direction: 'prev' | 'next') {
    if (direction === 'prev') {
      if (currentMonth === 1) {
        void changePeriod(currentYear - 1, 12);
      } else {
        void changePeriod(currentYear, currentMonth - 1);
      }
    } else {
      if (currentMonth === 12) {
        void changePeriod(currentYear + 1, 1);
      } else {
        void changePeriod(currentYear, currentMonth + 1);
      }
    }
  }

  // Generate table data for both Preview and PDF - Single source of truth
  function generateTourDiaryData() {
    const tableData = [];
    
    
    for (let day = 1; day <= getDaysInMonth(currentYear, currentMonth); day++) {
      const date = formatDate(currentYear, currentMonth, day);
      const specialDateStatus = getSpecialDateStatus(date, day);
      const dayJourneys = getJourneysForDate(date);

      if (specialDateStatus) {
        tableData.push([date, '', '', '', '', '', '', '', '', specialDateStatus.label]);
      } else if (dayJourneys.length === 0) {
        if (isTuesday(currentYear, currentMonth, day)) {
          tableData.push([date, '', '', '', '', '', '', '', '', 'Rythunestham VC']);
        } else {
          tableData.push([date, '', '', '', '', '', '', '', '', '']);
        }
      } else {
        dayJourneys.forEach(journey => {
          const displayMode = journey.mode === 'Others' ? (journey.custom_mode_of_journey || '') : journey.mode;
          const displayPurposes = journey.purposes && journey.purposes.length > 0
            ? journey.purposes.join(', ')
            : '';

          tableData.push([
            date,
            journey.from_place || '',
            journey.to_place || '',
            formatOptionalTime(journey.time_from),
            formatOptionalTime(journey.time_to),
            displayMode || '',
            formatOptionalNumber(journey.meter_from),
            formatOptionalNumber(journey.meter_to),
            formatOptionalNumber(journey.distance_km),
            displayPurposes || ''
          ]);
        });
      }
    }
    
    return tableData;
  }

  function getHeaderDesignation() {
    return designation === 'Others' ? customDesignation : (designation || officerInfo?.designation || '');
  }

  function getHeaderMandal() {
    return mandal === 'Others' ? customMandal : (mandal || officerInfo?.mandal || '');
  }

  function getHeaderDivision() {
    return division === 'Others' ? customDivision : (division || officerInfo?.division || '');
  }

  function getHeaderDistrict() {
    return district === 'Others' ? customDistrict : (district || officerInfo?.district || '');
  }

  function normalizeHeaderDesignation(value: string) {
    return value.toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ').trim();
  }

  function shouldShowHeaderMandal() {
    const normalizedDesignation = normalizeHeaderDesignation(getHeaderDesignation());
    return normalizedDesignation !== 'district agriculture officer' && normalizedDesignation !== 'asst director of agriculture' && normalizedDesignation !== 'assistant director of agriculture';
  }

  function shouldShowHeaderDivision() {
    return normalizeHeaderDesignation(getHeaderDesignation()) !== 'district agriculture officer';
  }

  // Generate PDF - Match reference Excel format, fit on one page
  async function generatePDF(customTableData?: any[][]) {
    if (isGeneratingPDF) return;

    setIsGeneratingPDF(true);
    try {
      const summary = calculateMonthlySummary();
      const tableData = customTableData || generateTourDiaryData();
      const specialPdfRowStatuses = tableData.map(row => getSpecialDateStatusForRow(row));

      const pdfResult = await generateTourDiaryPdf({
        currentYear,
        currentMonth,
        displayName: officerName || officerInfo?.name || '....................',
        displayDesignation: statutoryDesignationDisplay(getHeaderDesignation()) || '....................',
        displayMandal: getHeaderMandal() || '....................',
        displayDivision: getHeaderDivision() || '....................',
        displayDistrict: getHeaderDistrict() || '....................',
        shouldShowMandal: shouldShowHeaderMandal(),
        shouldShowDivision: shouldShowHeaderDivision(),
        normalizedDesignation: normalizeHeaderDesignation(getHeaderDesignation()),
        tableData,
        summary,
        specialPdfRowStatuses,
        forPrint: false,
      });

      if (pdfResult?.blob) {
        await OfficerDocumentArchiveService.archiveGeneratedDocument(pdfResult.blob, {
          filename: pdfResult.fileName,
          documentCategory: 'tour_diary',
          sourceModule: 'tour_diary',
          fileFormat: 'pdf',
          metadata: {
            currentYear,
            currentMonth,
            officerName: officerName || officerInfo?.name,
          },
        });
      }
    } catch (error) {
      console.error('Error generating PDF:', error);
      showToast(`Failed to generate PDF. ${error instanceof Error ? error.message : 'Unknown error'}`, 'error');
    } finally {
      setIsGeneratingPDF(false);
    }
  }

  // Print PDF - generates PDF and prints it directly
  async function printPDF() {
    if (isGeneratingPDF) return;

    setIsGeneratingPDF(true);
    try {
      const summary = calculateMonthlySummary();
      const tableData = generateTourDiaryData();
      const specialPdfRowStatuses = tableData.map(row => getSpecialDateStatusForRow(row));

      await generateTourDiaryPdf({
        currentYear,
        currentMonth,
        displayName: officerName || officerInfo?.name || '....................',
        displayDesignation: statutoryDesignationDisplay(getHeaderDesignation()) || '....................',
        displayMandal: getHeaderMandal() || '....................',
        displayDivision: getHeaderDivision() || '....................',
        displayDistrict: getHeaderDistrict() || '....................',
        shouldShowMandal: shouldShowHeaderMandal(),
        shouldShowDivision: shouldShowHeaderDivision(),
        normalizedDesignation: normalizeHeaderDesignation(getHeaderDesignation()),
        tableData,
        summary,
        specialPdfRowStatuses,
        forPrint: true,
      });
    } catch (error) {
      console.error('Error generating PDF for printing:', error);
      showToast(`Failed to print. ${error instanceof Error ? error.message : 'Unknown error'}`, 'error');
    } finally {
      setIsGeneratingPDF(false);
    }
  }

  // Generate Excel - styled to match the preview / PDF layout
  async function generateExcel() {
    try {
      const summary = calculateMonthlySummary();
      const tableData = generateTourDiaryData();

      await exportTourDiaryExcel({
        currentYear,
        currentMonth,
        displayName: officerName || officerInfo?.name || '',
        displayDesignation: statutoryDesignationDisplay(getHeaderDesignation()),
        displayMandal: getHeaderMandal(),
        displayDivision: getHeaderDivision(),
        displayDistrict: getHeaderDistrict(),
        normalizedDesignation: normalizeHeaderDesignation(getHeaderDesignation()),
        tableData,
        summary,
      });
    } catch (error) {
      console.error('Error generating Excel:', error);
      showToast('Failed to generate Excel. Please try again later.', 'error');
    }
  }

  function openEditablePreview() {
    setShowPreview(true);
  }

  const summary = calculateMonthlySummary();

  // Handle My Diaries - toggle dropdown and refresh drafts from IndexedDB
  const handleMyDiaries = () => {
    void loadAllDrafts();
    setShowMyDiariesDropdown(!showMyDiariesDropdown);
  };

  // Recovery state functions
  const discardRecoveryState = () => {
    const draft = recoveryDraft;
    safeStorage.removeItem(getRecoveryStorageKey(user?.id));
    setRecoveryDraft(null);
    setShowRecoveryPrompt(false);
    if (!draft) return;

    // Also remove the matching in-progress session draft so discarded work
    // does not reappear through auto-resume or the Resume Draft card.
    // Explicitly saved drafts are never touched.
    void (async () => {
      try {
        const periodDrafts = await getAllDraftsFromIndexedDB(user?.id);
        const nameKey = normalizeOfficerName(draft.officerName || '');
        await Promise.all(
          periodDrafts
            .filter((d) => {
              if (d.explicitly_saved === true) return false;
              if (d.year !== draft.year || d.month !== draft.month) return false;
              if (user?.id && (d.officer_id === user.id || d.id.startsWith(`${user.id}_`))) return true;
              return normalizeOfficerName(d.officer_name || '') === nameKey;
            })
            .map((d) => deleteDraftFromIndexedDB(d.id))
        );
        await loadAllDrafts();
      } catch (error) {
        console.error('Error discarding in-progress session draft:', error);
      }
    })();
  };

  const restoreRecoveryState = () => {
    if (recoveryDraft) {
      setCurrentYear(recoveryDraft.year);
      setCurrentMonth(recoveryDraft.month);
      setOfficerName(recoveryDraft.officerName);
      setDesignation(recoveryDraft.designation);
      setCustomDesignation(recoveryDraft.customDesignation || '');
      setDistrict(recoveryDraft.district);
      setCustomDistrict(recoveryDraft.customDistrict || '');
      setMandal(recoveryDraft.mandal);
      setCustomMandal(recoveryDraft.customMandal || '');
      setDivision(recoveryDraft.division);
      setCustomDivision(recoveryDraft.customDivision || '');
      setJourneys(recoveryDraft.journeys || []);
      setDateStatusOverrides(recoveryDraft.dateStatusOverrides || {});
      setTourDiary({
        id: recoveryDraft.id,
        officer_id: user?.id || '',
        year: recoveryDraft.year,
        month: recoveryDraft.month,
        opening_meter: recoveryDraft.openingMeter,
        closing_meter: recoveryDraft.closingMeter,
        total_km: recoveryDraft.totalKm,
        status: 'draft',
        officer_name: recoveryDraft.officerName,
        designation: recoveryDraft.designation,
        district: recoveryDraft.district,
        mandal: recoveryDraft.mandal
      });
      safeStorage.removeItem(getRecoveryStorageKey(user?.id));
      setRecoveryDraft(null);
      setShowRecoveryPrompt(false);
      setShowLandingPage(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-emerald-50 to-cyan-50 px-4 py-8 dark:from-slate-950 dark:via-emerald-950 dark:to-emerald-950 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <PageSkeleton cards={4} contentClassName="h-80" />
        </div>
      </div>
    );
  }

  // Landing Page
  if (showLandingPage) {
    return (
      <>
        <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
          {/* Header */}
          {!embedded && (
          <ModulePageHeader
            className="mb-4"
            title={t('Tour Diary', 'టూర్ డైరీ')}
            subtitle={t('Manage your monthly tour diaries', 'మీ నెలవారీ టూర్ డైరీలను నిర్వహించండి')}
            icon={NotebookPen}
          />
          )}

          {/* Action Cards - Calculators Grid Style */}
          <div className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {/* New Tour Diary Card */}
            <button
              onClick={() => {
                openTourEditor('new');
              }}
              className="group flex min-h-[84px] w-full cursor-pointer items-center gap-3.5 rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-900 p-3.5 text-left shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md hover:border-slate-300 dark:hover:border-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 sm:p-4"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-green-700 text-white shadow-md transition duration-200 group-hover:scale-105">
                <Plus className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-bold leading-5 text-emerald-700 dark:text-emerald-300">
                  {t('New Tour Diary', 'కొత్త టూర్ డైరీ')}
                </h3>
                <p className="mt-0.5 text-xs font-medium leading-5 text-slate-500 dark:text-slate-400">
                  {t('Create a diary for a new month', 'కొత్త నెల కోసం డైరీ సృష్టించండి')}
                </p>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-emerald-600 dark:text-slate-500 dark:group-hover:text-emerald-400" />
            </button>

            {/* Resume Draft Card - shown only when an unfinished draft exists */}
            {resumableDraft && (
              <button
                onClick={() => {
                  openTourEditor('resume', resumableDraft.id);
                }}
                className="group flex min-h-[84px] w-full cursor-pointer items-center gap-3.5 rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-900 p-3.5 text-left shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md hover:border-slate-300 dark:hover:border-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50 sm:p-4"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-md transition duration-200 group-hover:scale-105">
                  <Play className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-bold leading-5 text-amber-700 dark:text-amber-300">
                    {t('Resume Draft', 'డ్రాఫ్ట్ కొనసాగించండి')}
                  </h3>
                  <p className="mt-0.5 text-xs font-medium leading-5 text-slate-500 dark:text-slate-400">
                    {`${MONTHS[resumableDraft.month - 1]} ${resumableDraft.year} • ${(resumableDraft.journeys || []).length} ${t('entries', 'ఎంట్రీలు')}`}
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-amber-600 dark:text-slate-500 dark:group-hover:text-amber-400" />
              </button>
            )}

            {/* My Diaries Card */}
            <button
              onClick={handleMyDiaries}
              className="group flex min-h-[84px] w-full cursor-pointer items-center gap-3.5 rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-900 p-3.5 text-left shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md hover:border-slate-300 dark:hover:border-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/50 sm:p-4"
              aria-expanded={showMyDiariesDropdown}
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-cyan-700 text-white shadow-md transition duration-200 group-hover:scale-105">
                <ClipboardList className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-bold leading-5 text-teal-700 dark:text-teal-300">
                  {t('My Tours', 'నా టూర్లు')}
                </h3>
                <p className="mt-0.5 text-xs font-medium leading-5 text-slate-500 dark:text-slate-400">
                  {t('Drafts', 'డ్రాఫ్ట్‌లు')}
                  {allDrafts.length > 0 && ` • ${allDrafts.length}`}
                </p>
              </div>
              <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 group-hover:text-teal-600 dark:text-slate-500 dark:group-hover:text-teal-400 ${showMyDiariesDropdown ? 'rotate-180 text-teal-600 dark:text-teal-400' : ''}`} />
            </button>
          </div>

          {/* My Diaries Dropdown Content */}
          {showMyDiariesDropdown && (
            <div className="mb-6 rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900/80">
              <div className="space-y-3">
                {(() => {
                  const grouped = getGroupedMyDiaries();
                  if (grouped.size === 0) {
                    return (
                      <div className="text-center py-6">
                        <p className="text-sm font-bold text-slate-900 dark:text-white mb-2">No Tour Diaries Yet</p>
                        <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-4">Create your first Tour Diary to get started</p>
                        <button
                          onClick={() => {
                            setShowMyDiariesDropdown(false);
                            openTourEditor('new', undefined, false);
                          }}
                          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700"
                        >
                          New Tour Diary
                        </button>
                      </div>
                    );
                  }

                  return Array.from(grouped.entries()).map(([key, items]) => {
                    const [year, month] = key.split('-').map(Number);
                    return (
                      <div key={key}>
                        <h3 className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          {MONTHS[month - 1]} {year}
                        </h3>
                        <div className="space-y-1.5">
                          {items.map(item => (
                            <div
                              key={item.id}
                              className={`relative rounded-lg border p-2.5 text-left transition-colors ${
                                item.type === 'draft'
                                  ? 'border-amber-200/70 bg-white hover:border-amber-400 dark:border-amber-800/60 dark:bg-slate-900 dark:hover:border-amber-600'
                                  : 'border-emerald-200/70 bg-white hover:border-emerald-400 dark:border-emerald-800/60 dark:bg-slate-900 dark:hover:border-emerald-600'
                              }`}
                            >
                              <div className="flex items-center gap-2.5">
                                <div className={`flex h-7 w-7 items-center justify-center rounded-md ${
                                  item.type === 'draft'
                                    ? 'bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400'
                                    : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400'
                                }`}>
                                  {item.type === 'draft' ? (
                                    <NotebookPen className="h-3.5 w-3.5" />
                                  ) : (
                                    <FileText className="h-3.5 w-3.5" />
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                                    {item.title}
                                  </p>
                                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                                    {item.subtitle}
                                    {' • '}
                                    {item.type === 'draft'
                                      ? `Saved ${new Date(item.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`
                                      : `Saved ${new Date(item.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`
                                    }
                                  </p>
                                </div>
                                <span className={`rounded-full px-2 py-0.5 text-[11px] font-black uppercase ${
                                  item.type === 'draft'
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200'
                                    : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200'
                                }`}>
                                  {item.type === 'draft' ? 'DRAFT' : 'PDF SAVED'}
                                </span>
                                <button
                                  aria-label={`Actions for ${item.title}`}
                                  aria-haspopup="menu"
                                  aria-expanded={item.type === 'draft' ? draftMenuOpen === item.id : pdfMenuOpen === item.id}
                                  onClick={() => {
                                    if (item.type === 'draft') {
                                      setDraftMenuOpen(draftMenuOpen === item.id ? null : item.id);
                                    } else {
                                      setPdfMenuOpen(pdfMenuOpen === item.id ? null : item.id);
                                    }
                                  }}
                                  className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                                >
                                  <MoreVertical className="h-4 w-4" aria-hidden="true" />
                                </button>
                              </div>

                              {/* Draft menu */}
                              {item.type === 'draft' && draftMenuOpen === item.id && (
                                <div role="menu" data-menu-root className="absolute right-2 top-12 z-10 w-48 rounded-lg border border-amber-200 bg-white shadow-lg dark:border-amber-800 dark:bg-slate-800">
                                  <div className="py-1">
                                    <button
                                      role="menuitem"
                                      onClick={() => {
                                        openTourEditor('resume', item.id);
                                        setDraftMenuOpen(null);
                                        setShowMyDiariesDropdown(false);
                                      }}
                                      className="block w-full px-4 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-amber-50 dark:text-slate-200 dark:hover:bg-amber-900"
                                    >
                                      Continue
                                    </button>
                                    <button
                                      role="menuitem"
                                      onClick={async () => {
                                        setDraftMenuOpen(null);
                                        const newName = await askPrompt({
                                          title: 'Rename draft',
                                          inputLabel: 'Draft name',
                                          defaultValue: item.title,
                                          confirmLabel: 'Rename'
                                        });
                                        if (newName) {
                                          const success = await renameDraft(item.id, newName);
                                          if (success) {
                                            await loadAllDrafts();
                                          } else {
                                            showToast('Failed to rename draft.', 'error');
                                          }
                                        }
                                      }}
                                      className="block w-full px-4 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-amber-50 dark:text-slate-200 dark:hover:bg-amber-900"
                                    >
                                      Rename
                                    </button>
                                    <button
                                      role="menuitem"
                                      onClick={async () => {
                                        setDraftMenuOpen(null);
                                        const proceed = await askConfirm({
                                          title: 'Delete draft?',
                                          message: `Delete "${item.title}"? This action cannot be undone.`,
                                          confirmLabel: 'Delete',
                                          destructive: true
                                        });
                                        if (proceed) {
                                          await deleteDraftFromIndexedDB(item.id);
                                          await loadAllDrafts();
                                          showToast('Draft deleted', 'success');
                                        }
                                      }}
                                      className="block w-full px-4 py-2 text-left text-xs font-semibold text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900"
                                    >
                                      Delete
                                    </button>
                                  </div>
                                </div>
                              )}

                              {/* PDF menu */}
                              {item.type === 'pdf' && pdfMenuOpen === item.id && (
                                <div role="menu" data-menu-root className="absolute right-2 top-12 z-10 w-52 rounded-lg border border-emerald-200 bg-white shadow-lg dark:border-emerald-800 dark:bg-slate-800">
                                  <div className="py-1">
                                    <button
                                      role="menuitem"
                                      onClick={async () => {
                                        const blob = await getDiaryPdf(item.id);
                                        if (blob) {
                                          const url = URL.createObjectURL(blob);
                                          window.open(url, '_blank');
                                        }
                                        setPdfMenuOpen(null);
                                      }}
                                      className="block w-full px-4 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-emerald-50 dark:text-slate-200 dark:hover:bg-emerald-900"
                                    >
                                      Open PDF
                                    </button>
                                    <button
                                      role="menuitem"
                                      onClick={async () => {
                                        const blob = await getDiaryPdf(item.id);
                                        if (blob) {
                                          const url = URL.createObjectURL(blob);
                                          const a = document.createElement('a');
                                          a.href = url;
                                          a.download = (item.data as DiaryPdfMetadata).fileName;
                                          a.click();
                                          window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
                                        }
                                        setPdfMenuOpen(null);
                                      }}
                                      className="block w-full px-4 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-emerald-50 dark:text-slate-200 dark:hover:bg-emerald-900"
                                    >
                                      Download
                                    </button>
                                    <button
                                      role="menuitem"
                                      onClick={async () => {
                                        setPdfMenuOpen(null);
                                        const newName = await askPrompt({
                                          title: 'Rename PDF',
                                          inputLabel: 'Filename',
                                          defaultValue: (item.data as DiaryPdfMetadata).fileName,
                                          confirmLabel: 'Rename'
                                        });
                                        if (newName) {
                                          const success = await renameDiaryPdf(item.id, newName);
                                          if (success) {
                                            showToast('PDF renamed successfully', 'success');
                                          } else {
                                            showToast('Failed to rename PDF.', 'error');
                                          }
                                        }
                                      }}
                                      className="block w-full px-4 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-emerald-50 dark:text-slate-200 dark:hover:bg-emerald-900"
                                    >
                                      Rename
                                    </button>
                                    <button
                                      role="menuitem"
                                      onClick={async () => {
                                        setPdfMenuOpen(null);
                                        const proceed = await askConfirm({
                                          title: 'Delete PDF?',
                                          message: 'This will not delete the Tour Diary data.',
                                          confirmLabel: 'Delete',
                                          destructive: true
                                        });
                                        if (proceed) {
                                          await deleteDiaryPdf(item.id);
                                          showToast('PDF deleted', 'success');
                                        }
                                      }}
                                      className="block w-full px-4 py-2 text-left text-xs font-semibold text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900"
                                    >
                                      Delete
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
          )}

        </div>

        {/* Toast notifications */}
        <ToastStack toasts={toasts} onDismiss={dismissToast} />

        {/* Confirm / prompt dialog */}
        {dialogState && <DiaryDialog dialog={dialogState} onResolve={resolveDialog} />}
      </>
    );
  }

  return (
    <div className={embedded ? 'min-h-0 bg-slate-50 dark:bg-slate-950 pb-10' : 'fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/70 p-2 backdrop-blur-sm sm:p-4 print:static print:block print:bg-transparent print:p-0 print:backdrop-blur-none'}>
      <div className={embedded ? '' : 'flex h-full max-h-none w-full max-w-7xl flex-col overflow-hidden rounded-2xl bg-slate-50 shadow-2xl dark:bg-slate-950 sm:h-auto sm:max-h-[94vh] print:h-auto print:max-h-none print:overflow-visible print:rounded-none print:bg-transparent print:shadow-none print:dark:bg-transparent'}>
        {/* Toast notifications */}
        <ToastStack toasts={toasts} onDismiss={dismissToast} />

        {/* Confirm / prompt dialog */}
        {dialogState && <DiaryDialog dialog={dialogState} onResolve={resolveDialog} />}

        {/* Header - Calculators Style */}
        {!embedded && (
        <header className="relative flex shrink-0 items-start justify-between gap-3 border-b bg-gradient-to-r from-emerald-600 via-teal-700 to-emerald-800 px-4 py-4 text-white sm:px-6 print:hidden">
          <div className="relative flex min-w-0 flex-1 items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white shadow-lg ring-1 ring-white/25 backdrop-blur-xs">
              <NotebookPen className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-black uppercase tracking-widest text-white/80">
                {t('Tour Diary', 'టూర్ డైరీ')}
              </p>
              <h2 className="max-w-full whitespace-normal text-base font-black leading-tight text-white sm:text-lg">
                {resumeDraft ? t('Resume Draft', 'డ్రాఫ్ట్ కొనసాగించండి') : t('New Tour Diary', 'కొత్త టూర్ డైరీ')}
              </h2>
              <p className="mt-0.5 text-xs font-medium text-white/85">
                {t('Monthly Tour Diary with Journey Tracking', 'నెలవారీ టూర్ డైరీ మరియు ప్రయాణ వివరాలు')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleBack}
            className="relative inline-flex shrink-0 items-center justify-center rounded-lg border border-red-600 bg-red-600 px-3 py-1.5 text-xs font-black text-white shadow-sm transition hover:bg-red-700 hover:border-red-700"
          >
            {t('Close', 'మూసివేయి')}
          </button>
        </header>
        )}

        <div className={embedded ? '' : 'min-h-0 flex-1 overflow-y-auto pb-10 print:overflow-visible print:p-0'}>
          <div className="mx-auto max-w-7xl p-3 sm:p-5 lg:p-6">

        {/* Officer Details */}
        <div className={`mb-4 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 transition duration-500 ${mounted ? 'opacity-100' : 'opacity-0 translate-y-4'}`}>
          <h2 className="mb-4 text-sm font-bold text-slate-900 dark:text-white">Officer Details</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label htmlFor="od-name" className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">Officer Name</label>
              <input
                id="od-name"
                type="text"
                value={officerName}
                onChange={(e) => setOfficerName(e.target.value)}
                className="w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 dark:border-emerald-800 dark:bg-slate-800 dark:text-white"
                placeholder="Enter officer name"
              />
            </div>
            <div>
              <label htmlFor="od-designation" className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">Designation</label>
              <select
                id="od-designation"
                value={designation}
                onChange={(e) => {
                  setDesignation(e.target.value);
                  setCustomDesignation('');
                }}
                className="w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 dark:border-emerald-800 dark:bg-slate-800 dark:text-white"
              >
                <option value="">Select designation</option>
                {SEED_DESIGNATION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
              {designation === 'Others' && (
                <input
                  type="text"
                  aria-label="Custom designation"
                  value={customDesignation}
                  onChange={(e) => setCustomDesignation(e.target.value)}
                  className="mt-2 w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 dark:border-emerald-800 dark:bg-slate-800 dark:text-white"
                  placeholder="Enter designation"
                />
              )}
            </div>
            <div>
              <label htmlFor="od-district" className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">District</label>
              <select
                id="od-district"
                value={district}
                onChange={(e) => {
                  setDistrict(e.target.value);
                  setMandal('');
                  setDivision('');
                  setCustomDistrict('');
                }}
                className="w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 dark:border-emerald-800 dark:bg-slate-800 dark:text-white"
              >
                <option value="">Select district</option>
                {TELANGANA_DISTRICTS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
                <option value="Others">Others</option>
              </select>
              {district === 'Others' && (
                <input
                  type="text"
                  aria-label="Custom district name"
                  value={customDistrict}
                  onChange={(e) => setCustomDistrict(e.target.value)}
                  className="mt-2 w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 dark:border-emerald-800 dark:bg-slate-800 dark:text-white"
                  placeholder="Enter district name"
                />
              )}
            </div>
            {designation !== 'District Agriculture Officer' && (
              <div>
                <label htmlFor="od-division" className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">Division</label>
                <select
                  id="od-division"
                  value={division}
                  onChange={(e) => {
                    setDivision(e.target.value);
                    setCustomDivision('');
                  }}
                  disabled={!district}
                  className="w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 dark:border-emerald-800 dark:bg-slate-800 dark:text-white disabled:opacity-50"
                >
                  <option value="">Select division</option>
                  {district && district !== 'Others' && getDivisionsForDistrict(district).map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                  <option value="Others">Others</option>
                </select>
                {division === 'Others' && (
                  <input
                    type="text"
                    aria-label="Custom division name"
                    value={customDivision}
                    onChange={(e) => setCustomDivision(e.target.value)}
                    className="mt-2 w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 dark:border-emerald-800 dark:bg-slate-800 dark:text-white"
                    placeholder="Enter division name"
                  />
                )}
              </div>
            )}
            {designation === 'Mandal Agriculture Officer' || designation === 'Others' || designation === '' ? (
              <div>
                <label htmlFor="od-mandal" className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">Mandal</label>
                <select
                  id="od-mandal"
                  value={mandal}
                  onChange={(e) => {
                    setMandal(e.target.value);
                    setCustomMandal('');
                  }}
                  disabled={!district}
                  className="w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 dark:border-emerald-800 dark:bg-slate-800 dark:text-white disabled:opacity-50"
                >
                  <option value="">Select mandal</option>
                  {district && district !== 'Others' && getMandalsForDistrict(district).map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                  <option value="Others">Others</option>
                </select>
                {mandal === 'Others' && (
                  <input
                    type="text"
                    aria-label="Custom mandal name"
                    value={customMandal}
                    onChange={(e) => setCustomMandal(e.target.value)}
                    className="mt-2 w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 dark:border-emerald-800 dark:bg-slate-800 dark:text-white"
                    placeholder="Enter mandal name"
                  />
                )}
              </div>
            ) : null}
          </div>
        </div>

        {/* Month/Year Selection */}
        <div className={`relative z-20 mb-4 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 transition duration-500 ${mounted ? 'opacity-100' : 'opacity-0 translate-y-4'}`}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <button
                onClick={() => navigateMonth('prev')}
                aria-label="Previous month"
                className="rounded-lg bg-emerald-100 p-2.5 text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-900 dark:text-emerald-300 dark:hover:bg-emerald-800"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              </button>
              <div className="flex items-center gap-2">
                <select
                  value={currentMonth}
                  onChange={(e) => void changePeriod(currentYear, parseInt(e.target.value))}
                  aria-label="Select month"
                  className="rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 dark:border-emerald-800 dark:bg-slate-800 dark:text-white"
                >
                  {MONTHS.map((m, i) => (
                    <option key={m} value={i + 1}>{m}</option>
                  ))}
                </select>
                <select
                  value={currentYear}
                  onChange={(e) => void changePeriod(parseInt(e.target.value), currentMonth)}
                  aria-label="Select year"
                  className="rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 dark:border-emerald-800 dark:bg-slate-800 dark:text-white"
                >
                  {[2025, 2026, 2027, 2028].map(y => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </div>
              <button
                onClick={() => navigateMonth('next')}
                aria-label="Next month"
                className="rounded-lg bg-emerald-100 p-2.5 text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-900 dark:text-emerald-300 dark:hover:bg-emerald-800"
              >
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <ActionButton
                tone="primary"
                size="sm"
                onClick={saveDraftToLocal}
                loading={isSavingDraft}
                icon={Save}
              >
                {isSavingDraft ? 'Saving...' : 'Save Draft'}
              </ActionButton>
              <ActionButton
                tone="secondary"
                size="sm"
                onClick={openEditablePreview}
                icon={Eye}
              >
                Preview
              </ActionButton>
              <div className="relative" data-menu-root>
                <ActionButton
                  tone="primary"
                  size="sm"
                  onClick={() => setExportMenuOpen(prev => !prev)}
                  loading={isGeneratingPDF}
                  icon={Download}
                  aria-haspopup="menu"
                  aria-expanded={exportMenuOpen}
                >
                  {isGeneratingPDF ? 'Generating...' : <>Export<ChevronDown className="h-3.5 w-3.5" aria-hidden="true" /></>}
                </ActionButton>
                {exportMenuOpen && (
                  <div role="menu" className="absolute right-0 top-full z-50 mt-1 w-44 rounded-lg border border-emerald-200 bg-white shadow-lg dark:border-emerald-800 dark:bg-slate-800">
                    <div className="py-1">
                      <button
                        role="menuitem"
                        onClick={() => {
                          setExportMenuOpen(false);
                          generatePDF();
                        }}
                        className="flex w-full items-center gap-2 px-4 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-emerald-50 dark:text-slate-200 dark:hover:bg-emerald-900"
                      >
                        <FileText className="h-4 w-4" aria-hidden="true" />
                        PDF
                      </button>
                      <button
                        role="menuitem"
                        onClick={() => {
                          setExportMenuOpen(false);
                          generateExcel();
                        }}
                        className="flex w-full items-center gap-2 px-4 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-emerald-50 dark:text-slate-200 dark:hover:bg-emerald-900"
                      >
                        <Table className="h-4 w-4" aria-hidden="true" />
                        Excel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Monthly Summary — Direct Visual & Graphical Overview */}
        <section
          aria-label="Monthly Summary"
          className={`mb-3 overflow-hidden rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-[#f2fbf5] to-teal-50/90 p-3.5 shadow-sm transition duration-500 dark:border-emerald-800/70 dark:from-emerald-950/50 dark:via-slate-900 dark:to-teal-950/35 sm:p-4 ${mounted ? 'opacity-100' : 'translate-y-4 opacity-0'}`}
        >
          {(() => {
            const tourCoveragePct = summary.workingDays > 0
              ? Math.min(100, Math.round((summary.tourDays / summary.workingDays) * 100))
              : 0;
            const ringRadius = 38;
            const ringCircumference = 2 * Math.PI * ringRadius;
            const ringOffset = ringCircumference * (1 - tourCoveragePct / 100);
            const totalDaysSafe = Math.max(1, summary.totalDays);
            const nonWorkingDaysCount = Math.max(0, summary.totalDays - summary.workingDays);
            const otherWorkingDays = Math.max(0, summary.workingDays - summary.tourDays - summary.leavesAvailed);
            const tourBarPct = (summary.tourDays / totalDaysSafe) * 100;
            const otherWorkingBarPct = (otherWorkingDays / totalDaysSafe) * 100;
            const leavesBarPct = (summary.leavesAvailed / totalDaysSafe) * 100;
            const nonWorkingBarPct = (nonWorkingDaysCount / totalDaysSafe) * 100;

            return (
              <div className="space-y-4">
                {/* Header Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-100/80 pb-3 dark:border-emerald-900/40">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/60">
                      <CalendarDays className="h-4.5 w-4.5" aria-hidden="true" />
                    </span>
                    <div>
                      <h2 className="text-sm font-black tracking-tight text-slate-900 dark:text-white sm:text-base">
                        Monthly Summary
                      </h2>
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {MONTHS[currentMonth - 1]} {currentYear} · {summary.totalDays} calendar days
                      </p>
                    </div>
                  </div>
                  {summary.isReconciled ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800">
                      <CheckCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Meter readings reconciled
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700 ring-1 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800">
                      <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Meter reconciliation requires review
                    </span>
                  )}
                </div>

                {/* Graphical Overview Grid */}
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                  {/* Left: Tour Coverage Ring + Distance Route Illustration */}
                  <div className="flex flex-col justify-between gap-2.5 rounded-xl border border-emerald-200/90 bg-gradient-to-br from-emerald-100/75 via-emerald-50/80 to-teal-100/60 p-3 dark:border-emerald-800/60 dark:from-emerald-900/40 dark:via-emerald-950/40 dark:to-teal-950/35 lg:col-span-5">
                    <div className="flex items-center gap-3">
                      <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
                        <svg className="h-20 w-20 -rotate-90" viewBox="0 0 96 96" aria-hidden="true">
                          <circle
                            cx="48"
                            cy="48"
                            r={ringRadius}
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="8"
                            className="text-emerald-100 dark:text-slate-800"
                          />
                          <circle
                            cx="48"
                            cy="48"
                            r={ringRadius}
                            fill="none"
                            stroke="url(#tourCoverageGrad)"
                            strokeWidth="8"
                            strokeLinecap="round"
                            strokeDasharray={ringCircumference}
                            strokeDashoffset={ringOffset}
                            className="transition-all duration-700 ease-out"
                          />
                          <defs>
                            <linearGradient id="tourCoverageGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                              <stop offset="0%" stopColor="#10b981" />
                              <stop offset="100%" stopColor="#0d9488" />
                            </linearGradient>
                          </defs>
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                          <span className="text-lg font-black tabular-nums text-emerald-800 dark:text-emerald-300">
                            {tourCoveragePct}%
                          </span>
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Tour rate
                          </span>
                        </div>
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                          Field Tour Coverage
                        </p>
                        <p className="text-xl font-black tabular-nums text-slate-900 dark:text-white">
                          {summary.tourDays}{' '}
                          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                            / {summary.workingDays} working days
                          </span>
                        </p>
                        <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                          {summary.villagesVisited} {summary.villagesVisited === 1 ? 'village' : 'villages'} covered this month
                        </p>
                      </div>
                    </div>

                    {/* Stylized Route / Odometer Graphic */}
                    <div className="rounded-lg border border-emerald-200/70 bg-white/90 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <Gauge className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                          Start: <strong className="tabular-nums text-slate-800 dark:text-slate-200">{summary.openingMeter.toFixed(1)}</strong>
                        </span>
                        <span className="inline-flex items-center gap-1 font-black text-emerald-700 dark:text-emerald-400">
                          <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                          {summary.totalDistance.toFixed(1)} km
                        </span>
                        <span>
                          End: <strong className="tabular-nums text-slate-800 dark:text-slate-200">{summary.closingMeter.toFixed(1)}</strong>
                        </span>
                      </div>
                      <div className="mt-2 flex items-center gap-1.5" aria-hidden="true">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-500 ring-2 ring-emerald-200 dark:ring-emerald-900" />
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-emerald-100 dark:bg-slate-800">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-700"
                            style={{ width: `${summary.totalDistance > 0 ? Math.max(12, tourCoveragePct) : 0}%` }}
                          />
                        </div>
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
                      </div>
                    </div>
                  </div>

                  {/* Right: Stacked Day Breakdown + Metric Tiles */}
                  <div className="flex flex-col justify-between gap-2.5 lg:col-span-7">
                    {/* Month Day-Mix Stacked Bar */}
                    <div className="rounded-xl border border-emerald-200/80 bg-white/90 p-3 shadow-2xs dark:border-emerald-900/50 dark:bg-slate-900/85">
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <span className="font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                          Monthly Day Distribution
                        </span>
                        <span className="font-bold tabular-nums text-slate-500 dark:text-slate-400">
                          {summary.totalDays} days
                        </span>
                      </div>
                      <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        {tourBarPct > 0 && (
                          <div
                            className="bg-emerald-500 transition-all duration-500"
                            style={{ width: `${tourBarPct}%` }}
                            title={`Tour days: ${summary.tourDays}`}
                          />
                        )}
                        {otherWorkingBarPct > 0 && (
                          <div
                            className="bg-sky-400 transition-all duration-500"
                            style={{ width: `${otherWorkingBarPct}%` }}
                            title={`Other working days: ${otherWorkingDays}`}
                          />
                        )}
                        {leavesBarPct > 0 && (
                          <div
                            className="bg-amber-400 transition-all duration-500"
                            style={{ width: `${leavesBarPct}%` }}
                            title={`Leaves availed: ${summary.leavesAvailed}`}
                          />
                        )}
                        {nonWorkingBarPct > 0 && (
                          <div
                            className="bg-orange-400/85 transition-all duration-500"
                            style={{ width: `${nonWorkingBarPct}%` }}
                            title={`Non-working days: ${nonWorkingDaysCount}`}
                          />
                        )}
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Tour ({summary.tourDays})
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-full bg-sky-400" /> Remaining working ({otherWorkingDays})
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Leaves ({summary.leavesAvailed})
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-full bg-orange-400" /> Non-working ({nonWorkingDaysCount})
                        </span>
                      </div>
                    </div>

                    {/* Remaining unique metric not shown in bars */}
                    <div className="flex items-center justify-between rounded-xl border border-purple-200 bg-purple-100/75 px-3 py-1.5 text-purple-900 dark:border-purple-800/60 dark:bg-purple-950/50 dark:text-purple-300">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                        Optional holidays availed
                      </span>
                      <span className="text-base font-black tabular-nums">{summary.optionalHolidaysAvailed}</span>
                    </div>
                  </div>
                </div>

                {/* Modern Non-Working Days Breakdown */}
                <div className="border-t border-emerald-100/80 pt-2.5 dark:border-emerald-900/40">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                      Non-working days breakdown
                    </span>
                    <span className="rounded-full bg-orange-100/80 px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-orange-800 dark:bg-orange-950/50 dark:text-orange-300">
                      {summary.sundays + summary.secondSaturdays + summary.governmentHolidays + summary.optionalHolidays} total
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {[
                      {
                        label: 'Sundays',
                        value: summary.sundays,
                        dot: 'bg-sky-500',
                        card: 'border-sky-200/80 bg-sky-50/75 text-sky-900 dark:border-sky-900/50 dark:bg-sky-950/35 dark:text-sky-200',
                      },
                      {
                        label: '2nd Saturdays',
                        value: summary.secondSaturdays,
                        dot: 'bg-teal-500',
                        card: 'border-teal-200/80 bg-teal-50/75 text-teal-900 dark:border-teal-900/50 dark:bg-teal-950/35 dark:text-teal-200',
                      },
                      {
                        label: 'Govt holidays',
                        value: summary.governmentHolidays,
                        dot: 'bg-rose-500',
                        card: 'border-rose-200/80 bg-rose-50/75 text-rose-900 dark:border-rose-900/50 dark:bg-rose-950/35 dark:text-rose-200',
                      },
                      {
                        label: 'Opt. holidays',
                        value: summary.optionalHolidays,
                        dot: 'bg-purple-500',
                        card: 'border-purple-200/80 bg-purple-50/75 text-purple-900 dark:border-purple-900/50 dark:bg-purple-950/35 dark:text-purple-200',
                      },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 shadow-2xs ${item.card}`}
                      >
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className={`h-2 w-2 shrink-0 rounded-full ${item.dot}`} aria-hidden="true" />
                          <span className="truncate text-[11px] font-bold">{item.label}</span>
                        </div>
                        <span className="ml-1.5 text-sm font-black tabular-nums">{item.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })()}
        </section>

        {/* Monthly Diary — Distinct Daily Entries Container */}
        <section
          aria-label="Daily Entries"
          className={`mt-5 rounded-2xl border border-slate-200/90 bg-slate-50/85 p-3.5 shadow-sm transition duration-700 delay-200 dark:border-slate-800 dark:bg-slate-900/75 sm:p-4 ${mounted ? 'opacity-100' : 'opacity-0 translate-y-8'}`}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-3 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <NotebookPen className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-black tracking-tight text-slate-900 dark:text-white sm:text-base">
                  Daily Entries
                </h2>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {MONTHS[currentMonth - 1]} {currentYear} · {getDaysInMonth(currentYear, currentMonth)} day logs
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setAllDaysExpanded(true)}
                className="rounded-lg border border-emerald-200 bg-white px-3 py-1.5 text-xs font-bold text-emerald-700 shadow-2xs transition hover:bg-emerald-50 dark:border-emerald-800/60 dark:bg-slate-900 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
              >
                Expand all
              </button>
              <button
                type="button"
                onClick={() => setAllDaysExpanded(false)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 shadow-2xs transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Collapse all
              </button>
            </div>
          </div>
          <div className="space-y-2">
          {Array.from({ length: getDaysInMonth(currentYear, currentMonth) }, (_, i) => i + 1).map(day => {
            const date = formatDate(currentYear, currentMonth, day);
            const dayName = getDayName(currentYear, currentMonth, day);
            const displayedHolidays = getDisplayedHolidaysForDate(date);
            const dateOverride = dateStatusOverrides[date];
            const dayJourneys = getJourneysForDate(date);
            const isSundayDay = isSunday(currentYear, currentMonth, day);
            const isSecondSaturdayDay = isSecondSaturday(currentYear, currentMonth, day);
            const expanded = isDayExpanded(date, day, dayJourneys);
            const entryDisabled = isTourEntryDisabled(date);

            return (
              <div
                key={date}
                id={`day-card-${date}`}
                className="scroll-mt-32 rounded-xl border border-slate-200/90 bg-white px-3.5 py-2.5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-start justify-between gap-2">
                  {/* Day header - tap to expand/collapse */}
                  <button
                    type="button"
                    onClick={() => toggleDayExpanded(date, day, dayJourneys)}
                    aria-expanded={expanded}
                    aria-controls={`day-body-${date}`}
                    className="min-w-0 flex-1 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                  >
                    <span className="flex items-center gap-1.5">
                      <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                        {date} - {dayName}
                      </span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
                        aria-hidden="true"
                      />
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-1">
                      {isSundayDay && (
                        <span className="inline-flex items-center rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-black uppercase text-blue-800 dark:bg-blue-900/40 dark:text-blue-200">
                          Weekly Holiday
                        </span>
                      )}
                      {isSecondSaturdayDay && (
                        <span className="inline-flex items-center rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-black uppercase text-orange-800 dark:bg-orange-900/40 dark:text-orange-200">
                          2nd Saturday
                        </span>
                      )}
                      {displayedHolidays.map((holiday) => (
                        <span key={`${holiday.id}-${holiday.holiday_type}`} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-black uppercase ${holiday.holiday_type === 'GENERAL' ? 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200' : 'border border-purple-200 bg-purple-50 text-purple-800 dark:border-purple-800 dark:bg-purple-950/30 dark:text-purple-200'}`}>
                          {holiday.holiday_name} - {getHolidayTypeLabel(holiday.holiday_type)}
                          {getDateLeaveType(date) === 'OPTIONAL_HOLIDAY' && holiday.holiday_type === 'OPTIONAL' && (
                            <span className="text-[11px]">(Availed)</span>
                          )}
                        </span>
                      ))}
                      {(getDateLeaveType(date) === 'NORMAL_LEAVE' || getDateLeaveType(date) === 'OPTIONAL_HOLIDAY_LEAVE') && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-black uppercase text-gray-800 dark:bg-gray-900/40 dark:text-gray-200">
                          Leave Availed
                        </span>
                      )}
                      {dayJourneys.length > 0 ? (
                        <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-black uppercase text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200">
                          {dayJourneys.length} {dayJourneys.length === 1 ? 'journey' : 'journeys'}
                        </span>
                      ) : !entryDisabled ? (
                        <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-black uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                          No entry
                        </span>
                      ) : null}
                    </span>
                  </button>
                  {!entryDisabled && dayJourneys.length === 0 && (
                    <button
                      type="button"
                      onClick={() => openJourneyForm(date)}
                      className="flex shrink-0 items-center gap-1 rounded-lg bg-emerald-100 px-2.5 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-900 dark:text-emerald-300 dark:hover:bg-emerald-800"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                      Add Journey
                    </button>
                  )}
                </div>

                {expanded && (
                  <div id={`day-body-${date}`} className="mt-2">
                    {dateOverride && dateOverride.status !== 'WORKING' && (
                      <div className="mb-2 max-w-md">
                        <label htmlFor={`holiday-name-${date}`} className="mb-1 block text-[11px] font-black uppercase text-slate-500 dark:text-slate-400">Holiday Name</label>
                        <input
                          id={`holiday-name-${date}`}
                          type="text"
                          value={dateOverride.holiday_name}
                          onChange={(e) => updateDateStatusOverrideName(date, e.target.value)}
                          className="w-full rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 dark:border-emerald-800 dark:bg-slate-800 dark:text-white"
                        />
                      </div>
                    )}

                    {dayJourneys.length === 0 ? (
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">No journey recorded</p>
                    ) : (
                      <div className="space-y-1.5">
                        {dayJourneys.map((journey) => (
                          <div
                            key={journey.id}
                            className="rounded-lg border border-emerald-100 bg-emerald-50 p-2.5 dark:border-emerald-900 dark:bg-emerald-950/30"
                          >
                            <div className="mb-1 flex items-center justify-between gap-2">
                              <div>
                                <p className="text-xs font-bold text-slate-900 dark:text-white">
                                  {journey.from_place} → {journey.to_place}
                                </p>
                                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                  {formatTime(journey.time_from)} - {formatTime(journey.time_to)}
                                </p>
                              </div>
                              <div className="flex gap-1">
                                <button
                                  type="button"
                                  onClick={() => editJourney(journey)}
                                  aria-label={`Edit journey from ${journey.from_place} to ${journey.to_place}`}
                                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-100 text-blue-700 hover:bg-blue-200 dark:bg-blue-900 dark:text-blue-300 dark:hover:bg-blue-800"
                                >
                                  <Edit className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deleteJourney(journey.id)}
                                  aria-label={`Delete journey from ${journey.from_place} to ${journey.to_place}`}
                                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-100 text-red-700 hover:bg-red-200 dark:bg-red-900 dark:text-red-300 dark:hover:bg-red-800"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              {journey.mode === 'Others' ? journey.custom_mode_of_journey : journey.mode} | {journey.purposes && journey.purposes.length > 0 ? journey.purposes.join(', ') : 'No purpose'}
                            </p>
                            {journey.remarks && (
                              <p className="mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                Remarks: {journey.remarks}
                              </p>
                            )}
                            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              Meter: {journey.meter_from.toFixed(1)} → {journey.meter_to.toFixed(1)}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-2 flex flex-wrap items-center justify-end gap-1.5 border-t border-slate-100 pt-2 dark:border-slate-800">
                  {dateOverride?.status === 'WORKING' && getDateLeaveType(date) !== 'NONE' && (
                    <button type="button" onClick={() => cancelLeave(date)} className="rounded-full border border-slate-300 bg-slate-100 px-2.5 py-1 text-[11px] font-black uppercase text-slate-700 hover:bg-slate-200 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100">Cancel Leave</button>
                  )}
                  {dateOverride?.status === 'WORKING' && getDateLeaveType(date) === 'NONE' && (
                    <button type="button" onClick={() => restoreDefaultStatus(date)} className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-black uppercase text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">Restore Default</button>
                  )}
                  {dateOverride?.status !== 'WORKING' && (isSundayDay || isSecondSaturdayDay || displayedHolidays.some(h => h.holiday_type === 'GENERAL')) && !displayedHolidays.some(h => h.holiday_type === 'OPTIONAL') && (
                    <button type="button" onClick={() => markAsWorkingDay(date)} className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-black uppercase text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">Mark Working Day</button>
                  )}
                  {dateOverride?.status !== 'WORKING' && !isSundayDay && !isSecondSaturdayDay && !displayedHolidays.some(h => h.holiday_type === 'GENERAL') && !displayedHolidays.some(h => h.holiday_type === 'OPTIONAL') && getDateLeaveType(date) === 'NONE' && (
                    <button type="button" onClick={() => availLeave(date)} className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-black uppercase text-rose-800 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-200">Avail Leave</button>
                  )}
                  {dateOverride?.status !== 'WORKING' && displayedHolidays.some(h => h.holiday_type === 'OPTIONAL') && getDateLeaveType(date) === 'NONE' && (
                    <>
                      <button type="button" onClick={() => availOptionalHoliday(date)} className="rounded-full border border-purple-200 bg-purple-50 px-2.5 py-1 text-[11px] font-black uppercase text-purple-800 hover:bg-purple-100 dark:border-purple-800 dark:bg-purple-950/30 dark:text-purple-200">Avail Optional Holiday</button>
                      <button type="button" onClick={() => availLeaveOnOptionalHoliday(date)} className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-black uppercase text-rose-800 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-200">Avail Leave</button>
                    </>
                  )}
                  {dateOverride?.status !== 'WORKING' && displayedHolidays.some(h => h.holiday_type === 'OPTIONAL') && getDateLeaveType(date) === 'OPTIONAL_HOLIDAY' && (
                    <button type="button" onClick={() => cancelOptionalHoliday(date)} className="rounded-full border border-slate-300 bg-slate-100 px-2.5 py-1 text-[11px] font-black uppercase text-slate-700 hover:bg-slate-200 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100">Cancel Optional Holiday</button>
                  )}
                  {dateOverride?.status !== 'WORKING' && displayedHolidays.some(h => h.holiday_type === 'OPTIONAL') && getDateLeaveType(date) === 'OPTIONAL_HOLIDAY_LEAVE' && (
                    <button type="button" onClick={() => cancelLeave(date)} className="rounded-full border border-slate-300 bg-slate-100 px-2.5 py-1 text-[11px] font-black uppercase text-slate-700 hover:bg-slate-200 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100">Cancel Leave</button>
                  )}
                </div>
              </div>
            );
          })}
          </div>
        </section>
        </div>
        </div>

      {/* Journey Form Modal */}
      {showJourneyForm && (
        <AccessibleModal
          labelledBy="journey-form-title"
          onClose={() => setShowJourneyForm(false)}
          className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-emerald-200/50 bg-white p-6 shadow-2xl dark:border-emerald-800/50 dark:bg-slate-900"
        >
            <h2 id="journey-form-title" className="mb-4 text-lg font-bold text-slate-900 dark:text-white">
              {editingJourney ? 'Edit Journey' : 'Add Journey'}
              {selectedDate && <span className="ml-2 text-sm font-normal text-slate-600 dark:text-slate-300"> - {selectedDate}</span>}
            </h2>

            <div className="space-y-4">
              {/* Autocomplete suggestions from previously entered journeys */}
              <datalist id="jf-place-suggestions">
                {placeSuggestions.map(place => (
                  <option key={place} value={place} />
                ))}
              </datalist>
              <datalist id="jf-distance-suggestions">
                {distanceSuggestions.map(distance => (
                  <option key={distance} value={distance} />
                ))}
              </datalist>

              {/* Landscape-oriented form */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label htmlFor="jf-from-place" className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">From Place</label>
                  <input
                    id="jf-from-place"
                    type="text"
                    list="jf-place-suggestions"
                    value={formData.from_place}
                    onChange={(e) => {
                      setFormData({ ...formData, from_place: e.target.value });
                      if (formErrors.from_place) setFormErrors({ ...formErrors, from_place: '' });
                    }}
                    aria-invalid={!!formErrors.from_place}
                    aria-describedby={formErrors.from_place ? 'jf-from-place-err' : undefined}
                    className="w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 dark:border-emerald-800 dark:bg-slate-800 dark:text-white"
                  />
                  {formErrors.from_place && (
                    <p id="jf-from-place-err" role="alert" className="mt-1 text-xs font-semibold text-red-600 dark:text-red-400">{formErrors.from_place}</p>
                  )}
                </div>
                <div className="relative">
                  <label htmlFor="jf-to-place" className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">To Place</label>
                  <div className="relative">
                    <input
                      id="jf-to-place"
                      type="text"
                      autoComplete="off"
                      value={formData.to_place}
                      onFocus={() => setToPlaceFocused(true)}
                      onBlur={() => setToPlaceFocused(false)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') setToPlaceFocused(false);
                      }}
                      onChange={(e) => {
                        setFormData({ ...formData, to_place: e.target.value });
                        setToPlaceFocused(true);
                        if (formErrors.to_place) setFormErrors({ ...formErrors, to_place: '' });
                      }}
                      aria-invalid={!!formErrors.to_place}
                      aria-describedby={formErrors.to_place ? 'jf-to-place-err' : undefined}
                      className="w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 pr-9 text-sm font-semibold text-slate-900 dark:border-emerald-800 dark:bg-slate-800 dark:text-white"
                    />
                    {formData.to_place && (
                      <button
                        type="button"
                        aria-label="Clear To Place"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setFormData({ ...formData, to_place: '' });
                          if (formErrors.to_place) setFormErrors({ ...formErrors, to_place: '' });
                        }}
                        className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  {toPlaceFocused && filteredToPlaceSuggestions.length > 0 && (
                    <ul
                      role="listbox"
                      aria-label="To Place suggestions"
                      className="absolute left-0 right-0 top-full z-30 mt-1 max-h-52 overflow-y-auto rounded-lg border border-emerald-200 bg-white py-1 shadow-lg dark:border-emerald-800 dark:bg-slate-800"
                    >
                      {!formData.to_place.trim() && (
                        <li className="px-3 pb-0.5 pt-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                          Recent
                        </li>
                      )}
                      {filteredToPlaceSuggestions.map((place) => {
                        const isRecent = recentPlacesLower.has(place.toLowerCase());
                        return (
                          <li key={place} role="option" aria-selected={false}>
                            <button
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setFormData({ ...formData, to_place: place });
                                recordRecentToPlace(place);
                                if (formErrors.to_place) setFormErrors({ ...formErrors, to_place: '' });
                                setToPlaceFocused(false);
                              }}
                              className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-sm font-semibold text-slate-800 transition-colors hover:bg-emerald-50 hover:text-emerald-800 dark:text-slate-100 dark:hover:bg-emerald-950/60 dark:hover:text-emerald-300"
                            >
                              <span className="truncate">{place}</span>
                              {isRecent && formData.to_place.trim() && (
                                <span className="shrink-0 text-[10px] font-bold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                                  Recent
                                </span>
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {formErrors.to_place && (
                    <p id="jf-to-place-err" role="alert" className="mt-1 text-xs font-semibold text-red-600 dark:text-red-400">{formErrors.to_place}</p>
                  )}
                </div>
                <div>
                  <label htmlFor="jf-mode" className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">Mode</label>
                  <select
                    id="jf-mode"
                    value={formData.mode}
                    onChange={(e) => setFormData({ ...formData, mode: e.target.value, custom_mode_of_journey: '' })}
                    className="w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 dark:border-emerald-800 dark:bg-slate-800 dark:text-white"
                  >
                    {JOURNEY_MODES.map(mode => (
                      <option key={mode} value={mode}>{mode}</option>
                    ))}
                  </select>
                </div>
                {formData.mode === 'Others' && (
                  <div>
                    <label htmlFor="jf-custom-mode" className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">Specify Mode of Journey</label>
                    <input
                      id="jf-custom-mode"
                      type="text"
                      value={formData.custom_mode_of_journey}
                      onChange={(e) => setFormData({ ...formData, custom_mode_of_journey: e.target.value })}
                      className="w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 dark:border-emerald-800 dark:bg-slate-800 dark:text-white"
                      placeholder="Enter custom mode of journey"
                    />
                  </div>
                )}
                <div>
                  <label htmlFor="jf-time-from" className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">Time From</label>
                  <input
                    id="jf-time-from"
                    type="time"
                    value={formData.time_from}
                    onChange={(e) => setFormData({ ...formData, time_from: e.target.value })}
                    className="w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 dark:border-emerald-800 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="jf-time-to" className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">Time To</label>
                  <input
                    id="jf-time-to"
                    type="time"
                    value={formData.time_to}
                    onChange={(e) => setFormData({ ...formData, time_to: e.target.value })}
                    className="w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 dark:border-emerald-800 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div className="col-span-2">
                  <span id="jf-purposes-label" className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">Purpose(s)</span>
                  <div className="space-y-2">
                    <div
                      role="group"
                      aria-labelledby="jf-purposes-label"
                      aria-invalid={!!formErrors.purposes}
                      className="max-h-48 overflow-y-auto rounded-lg border border-emerald-200 bg-white p-3 dark:border-emerald-800 dark:bg-slate-800"
                    >
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {PURPOSES.map(purpose => (
                          <label key={purpose} className="flex cursor-pointer items-center gap-2">
                            <input
                              type="checkbox"
                              value={purpose}
                              checked={formData.purposes.includes(purpose)}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setFormData({ ...formData, purposes: [...formData.purposes, purpose] });
                                } else {
                                  setFormData({ ...formData, purposes: formData.purposes.filter(p => p !== purpose) });
                                }
                                if (formErrors.purposes) setFormErrors({ ...formErrors, purposes: '' });
                              }}
                              className="h-4 w-4 rounded border-emerald-300 text-emerald-600 focus:ring-emerald-500 dark:border-emerald-700 dark:bg-slate-700 dark:text-emerald-500"
                            />
                            <span className="text-xs font-semibold text-slate-900 dark:text-white">{purpose}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                    {formErrors.purposes && (
                      <p role="alert" className="text-xs font-semibold text-red-600 dark:text-red-400">{formErrors.purposes}</p>
                    )}
                    {formData.purposes.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {formData.purposes.map(purpose => (
                          <span
                            key={purpose}
                            className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-1 text-xs font-semibold text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200"
                          >
                            {purpose}
                            <button
                              type="button"
                              onClick={() => setFormData({ ...formData, purposes: formData.purposes.filter(p => p !== purpose) })}
                              aria-label={`Remove purpose ${purpose}`}
                              className="ml-1 rounded p-1 hover:text-emerald-600 dark:hover:text-emerald-300"
                            >
                              <X className="h-3 w-3" aria-hidden="true" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                {formData.purposes.includes('Others') && (
                  <div className="col-span-2">
                    <label htmlFor="jf-custom-purpose" className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">Specify Custom Purpose</label>
                    <input
                      id="jf-custom-purpose"
                      type="text"
                      value={formData.custom_purpose}
                      onChange={(e) => setFormData({ ...formData, custom_purpose: e.target.value })}
                      className="w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 dark:border-emerald-800 dark:bg-slate-800 dark:text-white"
                      placeholder="Enter custom purpose"
                    />
                  </div>
                )}
                <div>
                  <label htmlFor="jf-meter-from" className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">Meter From</label>
                  <input
                    id="jf-meter-from"
                    type="number"
                    step="0.1"
                    value={formData.meter_from}
                    onChange={(e) => {
                      const meterFrom = parseFloat(e.target.value) || 0;
                      setFormData({ ...formData, meter_from: meterFrom, meter_to: meterFrom + formData.distance_km });
                    }}
                    className="w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 dark:border-emerald-800 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="jf-distance" className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">Distance KM</label>
                  <input
                    id="jf-distance"
                    type="number"
                    step="0.1"
                    list="jf-distance-suggestions"
                    value={formData.distance_km}
                    onChange={(e) => {
                      const distance = parseFloat(e.target.value) || 0;
                      setFormData({ ...formData, distance_km: distance, meter_to: formData.meter_from + distance });
                      if (formErrors.distance_km) setFormErrors({ ...formErrors, distance_km: '' });
                    }}
                    aria-invalid={!!formErrors.distance_km}
                    aria-describedby={formErrors.distance_km ? 'jf-distance-err' : undefined}
                    className="w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 dark:border-emerald-800 dark:bg-slate-800 dark:text-white"
                  />
                  {formErrors.distance_km && (
                    <p id="jf-distance-err" role="alert" className="mt-1 text-xs font-semibold text-red-600 dark:text-red-400">{formErrors.distance_km}</p>
                  )}
                </div>
                <div>
                  <label htmlFor="jf-meter-to" className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">Meter To (Auto)</label>
                  <input
                    id="jf-meter-to"
                    type="number"
                    step="0.1"
                    value={formData.meter_to}
                    readOnly
                    aria-invalid={!!formErrors.meter_to}
                    aria-describedby={formErrors.meter_to ? 'jf-meter-to-err' : undefined}
                    className="w-full rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-400"
                  />
                  {formErrors.meter_to && (
                    <p id="jf-meter-to-err" role="alert" className="mt-1 text-xs font-semibold text-red-600 dark:text-red-400">{formErrors.meter_to}</p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="jf-remarks" className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">Remarks</label>
                <textarea
                  id="jf-remarks"
                  value={formData.remarks}
                  onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
                  rows={2}
                  className="w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 dark:border-emerald-800 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowJourneyForm(false)}
                  className="rounded-lg border border-emerald-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-emerald-50 dark:border-emerald-800 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-emerald-900/40"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={saveJourney}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700"
                >
                  {editingJourney ? 'Update Journey' : 'Save Journey'}
                </button>
              </div>
            </div>
        </AccessibleModal>
      )}

      {/* Remarks Dialog for Holidays */}
      {remarksDialogOpen && (
        <AccessibleModal
          labelledBy="remarks-dialog-title"
          onClose={() => setRemarksDialogOpen(null)}
          className="w-full max-w-md rounded-2xl border border-emerald-200/50 bg-white p-6 shadow-2xl dark:border-emerald-800/50 dark:bg-slate-900"
        >
            <h2 id="remarks-dialog-title" className="mb-4 text-lg font-bold text-slate-900 dark:text-white">Add Remarks</h2>
            <p className="mb-4 text-sm font-semibold text-slate-600 dark:text-slate-400">
              {remarksDialogOpen} - {getDayName(currentYear, currentMonth, parseInt(remarksDialogOpen.split('-')[0]))}
            </p>
            <label htmlFor="date-remarks-input" className="sr-only">Remarks for {remarksDialogOpen}</label>
            <textarea
              id="date-remarks-input"
              value={dateRemarks[remarksDialogOpen] || ''}
              onChange={(e) => setDateRemarks({ ...dateRemarks, [remarksDialogOpen]: e.target.value })}
              rows={4}
              placeholder="Enter remarks for this date..."
              className="w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 dark:border-emerald-800 dark:bg-slate-800 dark:text-white"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRemarksDialogOpen(null)}
                className="rounded-lg border border-emerald-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-emerald-50 dark:border-emerald-800 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-emerald-900/40"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => setRemarksDialogOpen(null)}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700"
              >
                Save
              </button>
            </div>
        </AccessibleModal>
      )}

      {/* Preview Modal */}
      {showPreview && (
        <AccessibleModal
          labelledBy="preview-modal-title"
          onClose={() => setShowPreview(false)}
          className="max-h-[90vh] w-full max-w-6xl overflow-y-auto rounded-2xl border border-emerald-200/50 bg-white p-6 shadow-2xl dark:border-emerald-800/50 dark:bg-slate-900"
        >
            <div className="mb-4 flex items-center justify-between">
              <h2 id="preview-modal-title" className="flex-1 text-center text-lg font-bold text-slate-900 dark:text-white">Tour Diary Preview</h2>
              <button
                type="button"
                onClick={() => setShowPreview(false)}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700"
              >
                Close
              </button>
            </div>

            <div className="mb-4 rounded border border-gray-300 bg-white p-4">

              <div className="mb-2 grid grid-cols-2 gap-4 text-xs text-gray-900">
                <div>
                  <p>Month: {MONTHS[currentMonth - 1]} {currentYear}</p>
                  <p>Name: {officerName || officerInfo?.name || ''}</p>
                  <p>Designation: {statutoryDesignationDisplay(getHeaderDesignation())}</p>
                </div>
                <div>
                  {shouldShowHeaderMandal() && <p>Mandal: {getHeaderMandal()}</p>}
                  {shouldShowHeaderDivision() && <p>Division: {getHeaderDivision()}</p>}
                  <p>District: {getHeaderDistrict()}</p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-gray-900 text-xs">
                  <thead>
                    <tr className="border-b-2 border-gray-900">
                      <th className="border border-gray-900 px-2 py-1 text-center font-bold whitespace-nowrap" rowSpan={2}>DATE</th>
                      <th className="border border-gray-900 px-2 py-1 text-left font-bold" colSpan={2}>VISITING PLACE</th>
                      <th className="border border-gray-900 px-2 py-1 text-left font-bold" colSpan={2}>VISITING TIME</th>
                      <th className="border border-gray-900 px-2 py-1 text-left font-bold" rowSpan={2}>MODE OF JOURNEY</th>
                      <th className="border border-gray-900 px-2 py-1 text-left font-bold" colSpan={2}>METER READING</th>
                      <th className="border border-gray-900 px-2 py-1 text-left font-bold" rowSpan={2}>DISTANCE (KM)</th>
                      <th className="border border-gray-900 px-2 py-1 text-left font-bold min-w-[200px]" rowSpan={2}>PURPOSE OF VISIT</th>
                    </tr>
                    <tr className="border-b border-gray-900">
                      <th className="border border-gray-900 px-2 py-1 text-left font-bold">FROM</th>
                      <th className="border border-gray-900 px-2 py-1 text-left font-bold">TO</th>
                      <th className="border border-gray-900 px-2 py-1 text-left font-bold">FROM</th>
                      <th className="border border-gray-900 px-2 py-1 text-left font-bold">TO</th>
                      <th className="border border-gray-900 px-2 py-1 text-left font-bold">FROM</th>
                      <th className="border border-gray-900 px-2 py-1 text-left font-bold">TO</th>
                    </tr>
                  </thead>
                  <tbody>
                    {generateTourDiaryData().map((row, rowIndex) => {
                      const specialDateStatus = getSpecialDateStatusForRow(row);

                      return (
                        <tr key={rowIndex} className="border-b border-gray-300">
                          {specialDateStatus ? (
                            <>
                              <td className="border border-gray-900 px-2 py-1 text-center align-middle whitespace-nowrap">
                                {row[0] || ''}
                              </td>
                              <td colSpan={TOUR_DIARY_COLUMN_COUNT - 1} className="border border-gray-900 px-2 py-1 text-center align-middle font-bold">
                                {specialDateStatus.label}
                              </td>
                            </>
                          ) : (
                            row.map((cell: any, cellIndex: number) => (
                              <td
                                key={cellIndex}
                                className={`border border-gray-900 px-2 py-1 text-center ${
                                  cellIndex === 0 ? 'whitespace-nowrap' : ''
                                }`}
                              >
                                {cell}
                              </td>
                            ))
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={8}></td>
                      <td className="px-2 py-1 text-center text-xs font-bold text-gray-900">{summary.totalDistance.toFixed(0)}</td>
                      <td></td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div className="mt-4 text-xs text-gray-900">
                <p className="font-bold underline">ABSTRACT</p>
                <div className="space-y-1 tracking-wide">
                  <p>• Total No. of Working Days: {summary.workingDays}</p>
                  <p>• Total No. of Days on Tour: {summary.tourDays}</p>
                  <p>• Leaves Availed: {summary.leavesAvailed}</p>
                  <p>• No. of Villages Visited: {summary.villagesVisited}</p>
                </div>
              </div>

              {/* Signature section - conditional based on officer designation */}
              <div className="mt-1 flex translate-x-[7px] flex-col pl-12">
                {(() => {
                  const normalizedDesignation = normalizeHeaderDesignation(getHeaderDesignation());
                  if (normalizedDesignation === 'mandal agriculture officer') {
                    return (
                      <div className="flex justify-between text-xs font-bold text-gray-900">
                        <span>Mandal Agriculture Officer</span>
                        <span>Asst.Director of Agriculture</span>
                      </div>
                    );
                  } else if (normalizedDesignation === 'district agriculture officer') {
                    return (
                      <div className="flex justify-start text-xs font-bold text-gray-900">
                        <span>District Agriculture Officer</span>
                      </div>
                    );
                  } else if (normalizedDesignation === 'asst director of agriculture' || normalizedDesignation === 'assistant director of agriculture') {
                    return (
                      <div className="flex justify-start text-xs font-bold text-gray-900">
                        <span>Asst.Director of Agriculture (R)</span>
                      </div>
                    );
                  } else if (normalizedDesignation) {
                    return (
                      <div className="flex justify-end text-xs font-bold text-gray-900">
                        <span>Asst.Director of Agriculture</span>
                      </div>
                    );
                  }
                  return null;
                })()}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowPreview(false);
                  printPDF();
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-emerald-50 dark:border-emerald-800 dark:bg-slate-900 dark:text-slate-200"
              >
                <Printer className="h-4 w-4" />
                Print
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowPreview(false);
                  generatePDF();
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700"
              >
                <FileText className="h-4 w-4" />
                Download PDF
              </button>
            </div>
        </AccessibleModal>
      )}

      {/* Recovery Prompt Modal */}
      {showRecoveryPrompt && recoveryDraft && (
        <AccessibleModal
          labelledBy="recovery-prompt-title"
          className="mx-4 w-full max-w-md rounded-2xl border border-amber-200/50 bg-white/95 p-6 shadow-2xl dark:border-amber-800/50 dark:bg-slate-900/95"
        >
            <h2 id="recovery-prompt-title" className="mb-4 text-lg font-bold text-slate-900 dark:text-white">Unsaved Tour Diary Found</h2>
            <p className="mb-4 text-sm font-semibold text-slate-600 dark:text-slate-400">A previous unsaved Tour Diary was found for:</p>
            <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-800 dark:bg-amber-950/30">
              <p className="text-sm font-bold text-slate-900 dark:text-white">{recoveryDraft.officerName}</p>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">{MONTHS[recoveryDraft.month - 1]} {recoveryDraft.year}</p>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={discardRecoveryState} className="rounded-lg border border-emerald-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-emerald-50 dark:border-emerald-800 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-emerald-900/40">Discard</button>
              <button type="button" onClick={restoreRecoveryState} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700">Restore</button>
            </div>
        </AccessibleModal>
      )}

      {/* PDF Preview Modal */}
      {pdfPreview && (
        <AccessibleModal
          labelledBy="pdf-preview-title"
          onClose={() => setPdfPreview(null)}
          className="mx-4 h-[90vh] w-full max-w-5xl rounded-2xl border border-blue-200/50 bg-white shadow-2xl dark:border-blue-800/50 dark:bg-slate-900"
        >
            <div className="flex items-center justify-between border-b border-slate-200 p-4 dark:border-slate-800">
              <h2 id="pdf-preview-title" className="text-lg font-bold text-slate-900 dark:text-white">{pdfPreview.fileName}</h2>
              <button
                type="button"
                onClick={() => setPdfPreview(null)}
                aria-label="Close PDF preview"
                className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="h-[calc(90vh-60px)] overflow-auto bg-slate-100 dark:bg-slate-950">
              <iframe
                src={pdfPreviewUrl || undefined}
                className="h-full w-full border-0"
                title="PDF Preview"
              />
            </div>
        </AccessibleModal>
      )}

      </div>
    </div>
  );
}
