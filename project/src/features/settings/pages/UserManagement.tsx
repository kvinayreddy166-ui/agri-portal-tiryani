import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Users, RefreshCw, Trash2, ShieldAlert, CheckCircle2, PauseCircle, PlayCircle, Download, Search, Bell, Send, X, ArrowRightLeft, History, XCircle, MoreVertical, EyeOff } from 'lucide-react';
import { supabase } from '../../../shared/lib/supabase';
import { fetchAllRows } from '../../../shared/lib/pagedFetch';
import { useAuth } from '../../../shared/context/AuthContext';
import { useLanguage } from '../../../shared/context/LanguageContext';
import { Spinner } from '../../../shared/components/ui/Spinner';
import { ToastContainer, useToast } from '../../../shared/components/ui/Toast';
import { useConfirmDialog } from '../../../shared/components/ui/useConfirmDialog';
import { PageHeader } from '../../../shared/components/ui/PageHeader';
import { SearchClearButton } from '../../../shared/components/ui/SearchClearButton';
import { normalizeDistrictName } from '../../../shared/data/telanganaDistrictMandalData';
import { officerShowsDivision, officerShowsMandal } from '../../auth/lib/officerProfileForm';
import { usePersistentState } from '../../../shared/hooks/usePersistentState';
import { adminSendNotifications } from '../../feedback/services/feedbackService';
import { createOpenDownloadAction, downloadBlobFile } from '../../documents/lib/documentActions';
import {
  DuplicateAuditPanel,
  OfficerHistoryModal,
  OfficerTransferModal,
  PostAssignmentsPanel,
  findDuplicateOfficerGroups,
  type OfficerAdminRow,
  type PostAssignmentRow,
} from '../components/OfficerJurisdictionAdminPanels';
import { RoleModuleVisibilityPanel } from '../components/RoleModuleVisibilityPanel';

type OfficerRow = OfficerAdminRow;

export function UserManagement() {
  const { isAdminUser, user } = useAuth();
  const { t } = useLanguage();
  const toast = useToast();
  const { askConfirm, confirmDialog } = useConfirmDialog();
  const [adminOfficers, setAdminOfficers] = useState<OfficerRow[]>([]);
  const [loadingOfficers, setLoadingOfficers] = useState(false);
  const [officerToDelete, setOfficerToDelete] = useState<OfficerRow | null>(null);
  const [adminDeleteConfirmText, setAdminDeleteConfirmText] = useState('');
  const [adminDeleting, setAdminDeleting] = useState(false);
  const [suspendingId, setSuspendingId] = useState<string | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [transferOfficer, setTransferOfficer] = useState<OfficerRow | null>(null);
  const [historyOfficer, setHistoryOfficer] = useState<OfficerRow | null>(null);
  const [postAssignments, setPostAssignments] = useState<PostAssignmentRow[]>([]);
  const [openActionMenuId, setOpenActionMenuId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'accounts' | 'visibility'>('accounts');

  useEffect(() => {
    if (!openActionMenuId) return;
    const close = () => setOpenActionMenuId(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenActionMenuId(null);
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [openActionMenuId]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkActing, setBulkActing] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleteConfirmText, setBulkDeleteConfirmText] = useState('');
  const [actionSuccessMessage, setActionSuccessMessage] = useState<string | null>(null);
  const [notifyOpen, setNotifyOpen] = useState(false);
  const [notifyAudience, setNotifyAudience] = useState<'all' | 'filtered' | 'selected'>('all');
  const [notifyTitle, setNotifyTitle] = useState('');
  const [notifyMessage, setNotifyMessage] = useState('');
  const [notifyLink, setNotifyLink] = useState('');
  const [notifySending, setNotifySending] = useState(false);
  const [searchQuery, setSearchQuery] = usePersistentState('tiryani-page-filters-user-management-search', '');
  const [districtFilter, setDistrictFilter] = usePersistentState('tiryani-page-filters-user-management-district', 'all');
  const [mandalFilter, setMandalFilter] = usePersistentState('tiryani-page-filters-user-management-mandal', 'all');
  const [designationFilter, setDesignationFilter] = usePersistentState('tiryani-page-filters-user-management-designation', 'all');
  const [statusFilter, setStatusFilter] = usePersistentState('tiryani-page-filters-user-management-status', 'all');

  const loadOfficerAccounts = useCallback(async () => {
    if (!isAdminUser) return;
    setLoadingOfficers(true);
    try {
      const [{ data, error }, postsRes] = await Promise.all([
        fetchAllRows<OfficerRow>({
          table: 'officer_profiles',
          columns: 'id, full_name, designation, qualification, hrms_id, district, mandal, division, assigned_cluster, phone, email, role, status, rejection_reason, created_at',
          order: [{ column: 'created_at', ascending: false }],
        }),
        (supabase.from as unknown as (tbl: string) => {
          select: (cols: string) => {
            order: (col: string, opts: { ascending: boolean }) => {
              order: (col: string, opts: { ascending: boolean }) => Promise<{ data: PostAssignmentRow[] | null; error: unknown }>;
            };
          };
        })('officer_post_assignments')
          .select('*')
          .order('district', { ascending: true })
          .order('mandal', { ascending: true }),
      ]);
      if (!error && data) {
        setAdminOfficers(data.filter((o) => o.id !== user?.id));
      }
      if (!postsRes.error && postsRes.data) {
        setPostAssignments(postsRes.data);
      }
    } catch (e) {
      console.warn('Failed to load officer profiles:', e);
    } finally {
      setLoadingOfficers(false);
    }
  }, [isAdminUser, user?.id]);

  useEffect(() => {
    if (isAdminUser) {
      loadOfficerAccounts();
    }
  }, [isAdminUser, loadOfficerAccounts]);

  const deleteOfficerAccount = async (officer: OfficerRow): Promise<boolean> => {
    let deleted = false;

    // 1. Try RPC delete_officer_account
    try {
      const { data: rpcData, error: rpcError } = await supabase.rpc('delete_officer_account', {
        p_user_id: officer.id,
      });
      if (!rpcError && (rpcData as { success?: boolean })?.success) {
        deleted = true;
      } else if (rpcError) {
        console.warn('Admin RPC notice:', rpcError);
      }
    } catch (rpcEx) {
      console.warn('Admin RPC exception:', rpcEx);
    }

    // 2. If RPC not successful, fallback to Edge Function
    if (!deleted) {
      const { data: fnData, error: fnError } = await supabase.functions.invoke('delete-account', {
        body: { userId: officer.id },
      });

      if (fnError) {
        throw new Error(fnError.message || 'Edge function call failed.');
      }
      if (fnData?.error) {
        throw new Error(fnData.error);
      }
    }
    return true;
  };

  const handleAdminDeleteOfficer = async () => {
    if (!officerToDelete) return;
    const confirmInput = adminDeleteConfirmText.trim().toLowerCase();
    const officerEmail = officerToDelete.email.trim().toLowerCase();

    if (confirmInput !== 'delete' && confirmInput !== officerEmail) {
      toast.showWarning('Confirmation required', 'Please type "DELETE" or the officer\'s email to confirm.');
      return;
    }

    setAdminDeleting(true);
    try {
      await deleteOfficerAccount(officerToDelete);
      const deletedName = officerToDelete.full_name || officerToDelete.email;
      setAdminOfficers((prev) => prev.filter((o) => o.id !== officerToDelete.id));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(officerToDelete.id);
        return next;
      });
      setOfficerToDelete(null);
      setAdminDeleteConfirmText('');
      setActionSuccessMessage(`Officer account "${deletedName}" was permanently deleted.`);
      setTimeout(() => setActionSuccessMessage(null), 6000);
    } catch (err: unknown) {
      console.error('Admin officer deletion error:', err);
      toast.showError('Delete failed', (err as Error)?.message || 'Failed to delete officer account. Please verify database permissions.');
    } finally {
      setAdminDeleting(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const districtOptions = useMemo(
    () =>
      Array.from(
        new Set(adminOfficers.map((o) => normalizeDistrictName(o.district)).filter(Boolean))
      ).sort(),
    [adminOfficers]
  );
  const mandalOptions = useMemo(
    () =>
      Array.from(
        new Set(
          adminOfficers
            .filter((o) => officerShowsMandal(o.designation) && (districtFilter === 'all' || normalizeDistrictName(o.district) === districtFilter))
            .map((o) => o.mandal)
            .filter(Boolean)
        )
      ).sort(),
    [adminOfficers, districtFilter]
  );
  const designationOptions = useMemo(
    () => Array.from(new Set(adminOfficers.map((o) => o.designation).filter(Boolean))).sort(),
    [adminOfficers]
  );

  const filteredOfficers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return adminOfficers.filter((o) => {
      if (districtFilter !== 'all' && normalizeDistrictName(o.district) !== districtFilter) return false;
      if (mandalFilter !== 'all' && o.mandal !== mandalFilter) return false;
      if (designationFilter !== 'all' && o.designation !== designationFilter) return false;
      if (statusFilter !== 'all' && (o.status || 'active') !== statusFilter) return false;
      if (!q) return true;
      return [o.full_name, o.designation, o.qualification, o.hrms_id, o.district, o.mandal, o.division, o.phone, o.email, o.role, o.status]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [adminOfficers, searchQuery, districtFilter, mandalFilter, designationFilter, statusFilter]);

  const allSelected = filteredOfficers.length > 0 && filteredOfficers.every((o) => selectedIds.has(o.id));
  const toggleSelectAll = () => {
    setSelectedIds(allSelected ? new Set() : new Set(filteredOfficers.map((o) => o.id)));
  };

  const selectedOfficers = adminOfficers.filter((o) => selectedIds.has(o.id));

  const notifyRecipients = useMemo(() => {
    if (notifyAudience === 'filtered') return filteredOfficers;
    if (notifyAudience === 'selected') return selectedOfficers;
    return adminOfficers;
  }, [notifyAudience, filteredOfficers, selectedOfficers, adminOfficers]);

  const openNotifyModal = () => {
    setNotifyAudience(selectedIds.size > 0 ? 'selected' : 'all');
    setNotifyTitle('');
    setNotifyMessage('');
    setNotifyLink('');
    setNotifyOpen(true);
  };

  const handleSendNotification = async () => {
    if (!notifyTitle.trim()) {
      toast.showWarning('Title required', 'Please enter a notification title.');
      return;
    }
    const ids = notifyRecipients.map((o) => o.id);
    if (ids.length === 0) {
      toast.showWarning('No recipients', 'The selected audience has no officers.');
      return;
    }
    setNotifySending(true);
    try {
      const sent = await adminSendNotifications(ids, {
        title: notifyTitle,
        message: notifyMessage,
        link: notifyLink || '/feedback',
        type: 'admin_message',
      });
      setNotifyOpen(false);
      setActionSuccessMessage(`Notification sent to ${sent} officer(s).`);
      setTimeout(() => setActionSuccessMessage(null), 6000);
    } catch (err) {
      toast.showError('Send failed', (err as Error)?.message || 'Failed to send notifications.');
    } finally {
      setNotifySending(false);
    }
  };

  const handleReviewRegistration = async (officer: OfficerRow, decision: 'approve' | 'reject') => {
    let reason: string | null = null;
    if (decision === 'reject') {
      const confirmed = await askConfirm({
        title: t(`Reject registration for ${officer.full_name}?`, `${officer.full_name} నమోదును తిరస్కరించాలా?`),
        confirmLabel: t('Reject', 'తిరస్కరించు'),
      });
      if (!confirmed) return;
      reason = 'Rejected by AGRONIX Administrator';
    }
    setReviewingId(officer.id);
    try {
      const { data: fnData, error: fnError } = await supabase.functions.invoke('review-officer', {
        body: {
          officerId: officer.id,
          decision,
          reason,
        },
      });
      if (fnError || (fnData && typeof fnData === 'object' && 'success' in fnData && !fnData.success)) {
        // Fallback to RPC if the review-officer Edge Function is not yet deployed
        const { error: rpcError } = await (supabase.rpc as unknown as (
          fn: string,
          args: Record<string, unknown>
        ) => Promise<{ error: { message: string } | null }>)('review_officer_registration', {
          p_officer_id: officer.id,
          p_decision: decision,
          p_reason: reason,
        });
        if (rpcError) {
          toast.showError(t('Review failed', 'సమీక్ష విఫలమైంది'), rpcError.message);
          return;
        }
      }
      setActionSuccessMessage(
        decision === 'approve'
          ? t(`Approved ${officer.full_name} (${officer.designation}).`, `${officer.full_name} ఆమోదించబడ్డారు.`)
          : t(`Rejected ${officer.full_name}.`, `${officer.full_name} తిరస్కరించబడ్డారు.`)
      );
      setTimeout(() => setActionSuccessMessage(null), 6000);
      await loadOfficerAccounts();
    } catch (err) {
      toast.showError(t('Review failed', 'సమీక్ష విఫలమైంది'), (err as Error).message);
    } finally {
      setReviewingId(null);
    }
  };

  const duplicateGroups = useMemo(() => findDuplicateOfficerGroups(adminOfficers), [adminOfficers]);
  const officersById = useMemo(() => new Map(adminOfficers.map((o) => [o.id, o])), [adminOfficers]);

  const handleBulkStatus = async (nextStatus: 'active' | 'suspended') => {
    const targets = selectedOfficers.filter((o) => o.id !== user?.id);
    if (targets.length === 0) return;
    const confirmed = await askConfirm({
      title: `${nextStatus === 'suspended' ? 'Suspend' : 'Reactivate'} ${targets.length} officer account(s)?`,
      confirmLabel: nextStatus === 'suspended' ? 'Suspend' : 'Reactivate',
    });
    if (!confirmed) return;
    setBulkActing(true);
    try {
      const { error } = await supabase
        .from('officer_profiles')
        .update({ status: nextStatus })
        .in('id', targets.map((o) => o.id));
      if (error) throw error;
      setAdminOfficers((prev) =>
        prev.map((o) => (selectedIds.has(o.id) ? { ...o, status: nextStatus } : o))
      );
      setActionSuccessMessage(`${targets.length} officer account(s) ${nextStatus === 'suspended' ? 'suspended' : 'reactivated'}.`);
      setTimeout(() => setActionSuccessMessage(null), 6000);
    } catch (err: unknown) {
      console.error('Bulk status update error:', err);
      toast.showError('Update failed', (err as Error)?.message || 'Failed to update officer statuses.');
    } finally {
      setBulkActing(false);
    }
  };

  const handleBulkDelete = () => {
    const targets = selectedOfficers.filter((o) => o.id !== user?.id);
    if (targets.length === 0) return;
    setBulkDeleteConfirmText('');
    setBulkDeleteOpen(true);
  };

  const executeBulkDelete = async () => {
    const targets = selectedOfficers.filter((o) => o.id !== user?.id);
    if (targets.length === 0) return;
    setBulkActing(true);
    let failed = 0;
    for (const officer of targets) {
      try {
        await deleteOfficerAccount(officer);
        setAdminOfficers((prev) => prev.filter((o) => o.id !== officer.id));
      } catch (err) {
        console.error('Bulk delete failed for', officer.email, err);
        failed += 1;
      }
    }
    setSelectedIds(new Set());
    setBulkDeleteOpen(false);
    setBulkActing(false);
    setActionSuccessMessage(
      failed === 0
        ? `${targets.length} officer account(s) permanently deleted.`
        : `${targets.length - failed} deleted, ${failed} failed.`
    );
    setTimeout(() => setActionSuccessMessage(null), 6000);
  };

  const handleExportExcel = async () => {
    try {
      const ExcelJSModule = await import('exceljs');
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const ExcelJS = (ExcelJSModule as any).default || ExcelJSModule;
      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'AGRONIX — Agriculture Information Management System';
      workbook.created = new Date();

      const dateStr = new Date().toISOString().slice(0, 10);
      const sheet = workbook.addWorksheet('Officer Accounts', {
        views: [{ state: 'frozen', ySplit: 4 }],
      });

      const headers = [
        'Name',
        'Designation',
        'Qualification',
        'HRMS ID',
        'District',
        'Mandal',
        'Division',
        'Email',
        'Phone',
        'Role',
        'Status',
        'Registered On',
      ];
      const lastCol = String.fromCharCode(64 + headers.length);

      sheet.mergeCells(`A1:${lastCol}1`);
      const titleCell = sheet.getCell('A1');
      titleCell.value = 'AGRONIX — OFFICER ACCOUNTS REGISTER';
      titleCell.font = { name: 'Arial', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
      titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
      titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF15803D' } };
      sheet.getRow(1).height = 28;

      sheet.mergeCells(`A2:${lastCol}2`);
      const metaCell = sheet.getCell('A2');
      metaCell.value = `Exported: ${dateStr}   |   Total officers: ${adminOfficers.length}`;
      metaCell.font = { name: 'Arial', size: 9, italic: true, color: { argb: 'FF475569' } };
      metaCell.alignment = { horizontal: 'left', vertical: 'middle' };
      sheet.getRow(2).height = 16;
      sheet.getRow(3).height = 8;

      const headerRow = sheet.getRow(4);
      headers.forEach((h, i) => {
        const cell = headerRow.getCell(i + 1);
        cell.value = h;
        cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF065F46' } };
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          bottom: { style: 'medium', color: { argb: 'FF059669' } },
          left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        };
      });
      headerRow.height = 24;

      adminOfficers.forEach((o, idx) => {
        const row = sheet.addRow([
          o.full_name,
          o.designation,
          o.qualification || '',
          o.hrms_id || '',
          o.district,
          officerShowsMandal(o.designation) ? o.mandal : '',
          o.division || '',
          o.email,
          o.phone,
          o.role,
          o.status || 'active',
          o.created_at ? new Date(o.created_at).toLocaleString('en-IN') : '',
        ]);
        row.height = 22;
        const isEven = idx % 2 === 1;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        row.eachCell((cell: any, colNum: number) => {
          cell.font = { name: 'Arial', size: 9 };
          cell.border = {
            top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          };
          if (isEven) {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
          }
          if (colNum === 12 || colNum === 11) {
            cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
          } else {
            cell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
          }
        });
      });

      sheet.columns = [
        { width: 24 }, // Name
        { width: 18 }, // Designation
        { width: 16 }, // Qualification
        { width: 14 }, // HRMS ID
        { width: 20 }, // District
        { width: 18 }, // Mandal
        { width: 16 }, // Division
        { width: 28 }, // Email
        { width: 14 }, // Phone
        { width: 12 }, // Role
        { width: 12 }, // Status
        { width: 20 }, // Registered On
      ];

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const exportFileName = `officer-accounts-${dateStr}.xlsx`;
      downloadBlobFile(blob, exportFileName);
      toast.showSuccess(
        'Export ready',
        `${adminOfficers.length} officer account(s) exported to Excel.`,
        8000,
        createOpenDownloadAction({ blob, filename: exportFileName })
      );
    } catch {
      toast.showError('Export failed', 'Could not export officer accounts.');
    }
  };

  const handleToggleSuspend = async (officer: OfficerRow) => {
    const nextStatus = officer.status === 'suspended' ? 'active' : 'suspended';
    const confirmed = await askConfirm({
      title: `${nextStatus === 'suspended' ? 'Suspend' : 'Reactivate'} the account for ${officer.full_name} (${officer.email})?`,
      message: nextStatus === 'suspended' ? 'They will be signed out and cannot log in.' : undefined,
      confirmLabel: nextStatus === 'suspended' ? 'Suspend' : 'Reactivate',
    });
    if (!confirmed) {
      return;
    }
    setSuspendingId(officer.id);
    try {
      const { error } = await supabase
        .from('officer_profiles')
        .update({ status: nextStatus })
        .eq('id', officer.id);
      if (error) throw error;
      setAdminOfficers((prev) =>
        prev.map((o) => (o.id === officer.id ? { ...o, status: nextStatus } : o))
      );
      setActionSuccessMessage(
        `Officer "${officer.full_name}" ${nextStatus === 'suspended' ? 'suspended' : 'reactivated'}.`
      );
      setTimeout(() => setActionSuccessMessage(null), 6000);
    } catch (err: unknown) {
      console.error('Suspend/resume officer error:', err);
      toast.showError('Update failed', (err as Error)?.message || 'Failed to update officer status.');
    } finally {
      setSuspendingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t('User Management', 'వినియోగదారు నిర్వహణ')} description={t('Manage registered officer accounts', 'నమోదిత అధికారి ఖాతాలను నిర్వహించండి')} />

      <div className="inline-flex w-full sm:w-auto gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setActiveTab('accounts')}
          className={`flex flex-1 sm:flex-initial items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition ${
            activeTab === 'accounts'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 hover:text-emerald-800 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-emerald-300'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          <span>{t('Officer Accounts', 'అధికారుల ఖాతాలు')}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('visibility')}
          className={`flex flex-1 sm:flex-initial items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition ${
            activeTab === 'visibility'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 hover:text-emerald-800 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-emerald-300'
          }`}
        >
          <EyeOff className="h-3.5 w-3.5" />
          <span>{t('Access Control', 'యాక్సెస్ కంట్రోల్')}</span>
        </button>
      </div>

      {actionSuccessMessage && (
        <div className="flex items-center gap-2 p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-sm">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{actionSuccessMessage}</span>
        </div>
      )}

      {activeTab === 'accounts' && (
      <div className="portal-card p-6">
        <div className="flex items-center gap-2 mb-4">
          <Users className="w-5 h-5 text-emerald-600 dark:text-emerald-300" />
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">{t('Officer Accounts', 'అధికారుల ఖాతాలు')}</h2>
        </div>
        <div className="flex items-center gap-3 mb-6">
          <button
            type="button"
            onClick={openNotifyModal}
            disabled={adminOfficers.length === 0}
            className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 shadow-sm transition hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/60"
          >
            <Bell className="w-3.5 h-3.5" />
            {t('Notify Officers', 'అధికారులకు తెలియజేయండి')}
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={adminOfficers.length === 0}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700/60"
          >
            <Download className="w-3.5 h-3.5" />
            {t('Export Excel', 'ఎక్సెల్ ఎగుమతి')}
          </button>
          <button
            type="button"
            onClick={loadOfficerAccounts}
            disabled={loadingOfficers}
            className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 hover:underline disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingOfficers ? 'animate-spin' : ''}`} />
            {t('Refresh', 'రీఫ్రెష్')}
          </button>
        </div>

        <div className="relative mb-4">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('Search name, email, mandal or HRMS…', 'పేరు, ఈమెయిల్, మండలం లేదా HRMS వెతకండి…')}
            className="w-full rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 pl-9 pr-24 py-2 text-xs sm:text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-slate-500 placeholder:text-ellipsis focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
          />
          {searchQuery && (
            <>
              <span className="absolute right-9 top-1/2 -translate-y-1/2 text-xs text-gray-400 dark:text-slate-500 pointer-events-none">
                {filteredOfficers.length} of {adminOfficers.length}
              </span>
              <SearchClearButton
                onClick={() => setSearchQuery('')}
                label={t('Clear search', 'శోధనను క్లియర్ చేయండి')}
              />
            </>
          )}
        </div>

        <div className="mb-4 flex flex-wrap items-center gap-2">
          <select
            value={districtFilter}
            onChange={(e) => { setDistrictFilter(e.target.value); setMandalFilter('all'); }}
            className="rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-gray-700 dark:text-slate-200 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
          >
            <option value="all">{t('All Districts', 'అన్ని జిల్లాలు')}</option>
            {districtOptions.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          <select
            value={mandalFilter}
            onChange={(e) => setMandalFilter(e.target.value)}
            className="rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-gray-700 dark:text-slate-200 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
          >
            <option value="all">{t('All Mandals', 'అన్ని మండలాలు')}</option>
            {mandalOptions.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
          <select
            value={designationFilter}
            onChange={(e) => setDesignationFilter(e.target.value)}
            className="rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-gray-700 dark:text-slate-200 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
          >
            <option value="all">{t('All Designations', 'అన్ని హోదాలు')}</option>
            {designationOptions.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-gray-700 dark:text-slate-200 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
          >
            <option value="all">{t('All Statuses', 'అన్ని స్థితులు')}</option>
            <option value="pending">{t('Pending Approval', 'ఆమోదం పెండింగ్')}</option>
            <option value="active">{t('Active (Approved)', 'యాక్టివ్')}</option>
            <option value="rejected">{t('Rejected', 'తిరస్కరించబడింది')}</option>
            <option value="inactive">{t('Inactive', 'నిష్క్రియం')}</option>
            <option value="suspended">{t('Suspended', 'సస్పెండ్ చేయబడింది')}</option>
          </select>
          {(districtFilter !== 'all' || mandalFilter !== 'all' || designationFilter !== 'all' || statusFilter !== 'all') && (
            <button
              type="button"
              onClick={() => { setDistrictFilter('all'); setMandalFilter('all'); setDesignationFilter('all'); setStatusFilter('all'); }}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              {t('Clear filters', 'ఫిల్టర్లు క్లియర్ చేయండి')}
            </button>
          )}
          <span className="ml-auto shrink-0 text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">
            {filteredOfficers.length} {filteredOfficers.length === 1 ? t('officer', 'అధికారి') : t('officers', 'అధికారులు')}
            {filteredOfficers.length !== adminOfficers.length ? ` ${t('of', 'మొత్తం')} ${adminOfficers.length}` : ''}
          </span>
        </div>

        <DuplicateAuditPanel
          groups={duplicateGroups}
          onManageOfficer={(o) => setTransferOfficer(o)}
          t={t}
        />

        {selectedIds.size > 0 && (
          <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 px-4 py-2.5">
            <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-200">
              {selectedIds.size} {t('selected', 'ఎంపిక చేయబడింది')}
            </span>
            <button
              type="button"
              onClick={() => handleBulkStatus('suspended')}
              disabled={bulkActing}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-amber-700 hover:bg-amber-100 dark:text-amber-400 dark:hover:bg-amber-950/50 border border-amber-200 dark:border-amber-900/40 disabled:opacity-50"
            >
              {t('Suspend', 'సస్పెండ్ చేయండి')}
            </button>
            <button
              type="button"
              onClick={() => handleBulkStatus('active')}
              disabled={bulkActing}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:text-emerald-400 dark:hover:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/40 disabled:opacity-50"
            >
              {t('Reactivate', 'పునరుద్ధరించండి')}
            </button>
            <button
              type="button"
              onClick={handleBulkDelete}
              disabled={bulkActing}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-100 dark:text-red-400 dark:hover:bg-red-950/50 border border-red-200 dark:border-red-900/40 disabled:opacity-50"
            >
              {bulkActing ? t('Working...', 'పనిచేస్తోంది...') : t('Delete', 'తొలగించండి')}
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              disabled={bulkActing}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-gray-500 hover:bg-gray-100 dark:text-slate-400 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              {t('Clear', 'క్లియర్')}
            </button>
          </div>
        )}

        {loadingOfficers ? (
          <div className="py-8 text-center text-gray-500 dark:text-slate-400 text-sm">
            <Spinner size="md" className="text-emerald-600 dark:text-emerald-400 mx-auto mb-2" label="Loading" />
            {t('Loading officer accounts...', 'అధికారుల ఖాతాలు లోడ్ అవుతున్నాయి...')}
          </div>
        ) : adminOfficers.length === 0 ? (
          <div className="py-6 text-center text-gray-500 dark:text-slate-400 text-sm bg-gray-50 dark:bg-slate-800/40 rounded-lg">
            {t('No registered officer accounts found.', 'నమోదైన అధికారి ఖాతాలు కనుగొనబడలేదు.')}
          </div>
        ) : filteredOfficers.length === 0 ? (
          <div className="py-6 text-center text-gray-500 dark:text-slate-400 text-sm bg-gray-50 dark:bg-slate-800/40 rounded-lg">
            {searchQuery
              ? `${t('No officers match', 'సరిపోలే అధికారులు లేరు')} "${searchQuery}".`
              : t('No officers match the current filters.', 'ప్రస్తుత ఫిల్టర్లకు సరిపోలే అధికారులు లేరు.')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-gray-200 dark:border-slate-700 text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                  <th className="py-2 px-3 w-10">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleSelectAll}
                      className="h-3.5 w-3.5 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                      aria-label="Select all officers"
                    />
                  </th>
                  <th className="py-2 px-3">{t('Officer Name', 'అధికారి పేరు')}</th>
                  <th className="py-2 px-3">{t('Designation', 'హోదా')}</th>
                  <th className="py-2 px-3">{t('District / Mandal / Division', 'జిల్లా / మండలం / డివిజన్')}</th>
                  <th className="py-2 px-3">{t('Contact', 'సంప్రదింపు')}</th>
                  <th className="py-2 px-3">{t('Status', 'స్థితి')}</th>
                  <th className="py-2 px-3 text-right">{t('Actions', 'చర్యలు')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                {filteredOfficers.map((officer) => {
                  const isSelf = officer.id === user?.id;
                  return (
                    <tr key={officer.id} className="hover:bg-gray-50/50 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="py-2 px-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(officer.id)}
                          onChange={() => toggleSelect(officer.id)}
                          className="h-3.5 w-3.5 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                          aria-label={`Select ${officer.full_name}`}
                        />
                      </td>
                      <td className="py-2 px-3">
                        <div className="font-medium text-gray-900 dark:text-white">{officer.full_name}</div>
                        {officer.qualification && (
                          <div className="text-xs text-gray-500 dark:text-slate-400">{officer.qualification}</div>
                        )}
                      </td>
                      <td className="py-2 px-3">
                        <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
                          {officer.designation}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-xs text-gray-600 dark:text-slate-300">
                        <div>{officer.district}</div>
                        <div className="text-gray-400 dark:text-slate-500">
                          {officerShowsMandal(officer.designation)
                            ? (
                              <>
                                {officer.mandal}
                                {officer.division ? ` · ${officer.division}` : ''}
                                {officer.assigned_cluster ? ` · ${officer.assigned_cluster}` : ''}
                              </>
                            )
                            : officerShowsDivision(officer.designation)
                              ? (
                                <>
                                  {officer.division
                                    ? `${officer.division} ${t('Division', 'డివిజన్')}`
                                    : t('Division not set', 'డివిజన్ నమోదు కాలేదు')}
                                </>
                              )
                              : t('District Level', 'జిల్లా స్థాయి')}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-xs text-gray-600 dark:text-slate-300">
                        <div>{officer.email}</div>
                        <div className="text-gray-400 dark:text-slate-500">{officer.phone}</div>
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-medium uppercase ${
                            officer.status === 'pending'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                              : officer.status === 'rejected' || officer.status === 'suspended'
                                ? 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300'
                                : officer.status === 'inactive'
                                  ? 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                  : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                          }`}
                        >
                          {officer.status || 'Active'}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <div className="relative inline-block text-left" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => setOpenActionMenuId((prev) => (prev === officer.id ? null : officer.id))}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-2xs transition hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                            aria-label={t('Actions', 'చర్యలు')}
                            title={t('Actions', 'చర్యలు')}
                            aria-haspopup="menu"
                            aria-expanded={openActionMenuId === officer.id}
                          >
                            <MoreVertical className="h-4 w-4" />
                          </button>

                          {openActionMenuId === officer.id && (
                            <div
                              role="menu"
                              className="absolute right-0 z-40 mt-1 w-48 rounded-xl border border-slate-200 bg-white py-1 text-left shadow-lg dark:border-slate-700 dark:bg-slate-800"
                            >
                              {officer.status === 'pending' && !isSelf && (
                                <>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    disabled={reviewingId === officer.id}
                                    onClick={() => {
                                      setOpenActionMenuId(null);
                                      void handleReviewRegistration(officer, 'approve');
                                    }}
                                    className="flex w-full items-center gap-2 px-3 py-1.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/40 disabled:opacity-50"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    <span>{t('Approve Registration', 'ఆమోదించు')}</span>
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    disabled={reviewingId === officer.id}
                                    onClick={() => {
                                      setOpenActionMenuId(null);
                                      void handleReviewRegistration(officer, 'reject');
                                    }}
                                    className="flex w-full items-center gap-2 px-3 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/40 disabled:opacity-50"
                                  >
                                    <XCircle className="h-3.5 w-3.5" />
                                    <span>{t('Reject Registration', 'తిరస్కరించు')}</span>
                                  </button>
                                  <div className="my-1 border-t border-slate-100 dark:border-slate-700" />
                                </>
                              )}

                              {!isSelf && (
                                <>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setOpenActionMenuId(null);
                                      setTransferOfficer(officer);
                                    }}
                                    className="flex w-full items-center gap-2 px-3 py-1.5 text-[11px] font-medium text-sky-700 hover:bg-sky-50 dark:text-sky-300 dark:hover:bg-sky-950/40"
                                  >
                                    <ArrowRightLeft className="h-3.5 w-3.5" />
                                    <span>{t('Transfer / Posting', 'బదిలీ / పోస్టింగ్')}</span>
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setOpenActionMenuId(null);
                                      setHistoryOfficer(officer);
                                    }}
                                    className="flex w-full items-center gap-2 px-3 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700/60"
                                  >
                                    <History className="h-3.5 w-3.5" />
                                    <span>{t('Registration History', 'నమోదు చరిత్ర')}</span>
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    disabled={suspendingId === officer.id}
                                    onClick={() => {
                                      setOpenActionMenuId(null);
                                      void handleToggleSuspend(officer);
                                    }}
                                    className={`flex w-full items-center gap-2 px-3 py-1.5 text-[11px] font-medium disabled:opacity-50 ${
                                      officer.status === 'suspended'
                                        ? 'text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/40'
                                        : 'text-amber-700 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-950/40'
                                    }`}
                                  >
                                    {officer.status === 'suspended' ? (
                                      <PlayCircle className="h-3.5 w-3.5" />
                                    ) : (
                                      <PauseCircle className="h-3.5 w-3.5" />
                                    )}
                                    <span>
                                      {officer.status === 'suspended'
                                        ? t('Reactivate Account', 'పునరుద్ధరించండి')
                                        : t('Suspend Account', 'సస్పెండ్ చేయండి')}
                                    </span>
                                  </button>
                                  <div className="my-1 border-t border-slate-100 dark:border-slate-700" />
                                </>
                              )}

                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenActionMenuId(null);
                                  setOfficerToDelete(officer);
                                  setAdminDeleteConfirmText('');
                                }}
                                className="flex w-full items-center gap-2 px-3 py-1.5 text-[11px] font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>{t('Delete Account', 'తొలగించండి')}</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {postAssignments.length > 0 && (
          <PostAssignmentsPanel
            posts={postAssignments}
            officersById={officersById}
            t={t}
          />
        )}
      </div>
      )}

      {activeTab === 'visibility' && (
      <RoleModuleVisibilityPanel
        onToast={(type, title, message) => {
          if (type === 'success') toast.showSuccess(title, message);
          else if (type === 'error') toast.showError(title, message);
          else toast.showInfo(title, message);
        }}
      />
      )}

      {transferOfficer && (
        <OfficerTransferModal
          officer={transferOfficer}
          allOfficers={adminOfficers}
          onClose={() => setTransferOfficer(null)}
          onSuccess={(msg) => {
            setTransferOfficer(null);
            setActionSuccessMessage(msg);
            setTimeout(() => setActionSuccessMessage(null), 6000);
            void loadOfficerAccounts();
          }}
          t={t}
        />
      )}

      {historyOfficer && (
        <OfficerHistoryModal
          officer={historyOfficer}
          onClose={() => setHistoryOfficer(null)}
          t={t}
        />
      )}

      {/* Admin Delete Officer Confirmation Modal */}
      {officerToDelete && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-red-200 dark:border-red-900/40">
            <div className="mb-4 flex items-center gap-2">
              <ShieldAlert className="w-6 h-6 text-red-500" />
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">{t('Delete Officer Account', 'అధికారి ఖాతాను తొలగించండి')}</h3>
            </div>
            <p className="text-sm text-gray-600 dark:text-slate-300 mb-3">
              {t('You are deleting the officer account for', 'మీరు ఈ క్రింది అధికారి ఖాతాను తొలగిస్తున్నారు:')} <strong className="text-gray-900 dark:text-white">{officerToDelete.full_name}</strong> (<code>{officerToDelete.email}</code>).
            </p>
            <p className="text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 p-3 rounded-lg mb-4">
              {t('This will permanently delete this officer\'s inspections, statutory orders, sampling memos, and auth account. This action cannot be reversed.', 'ఇది ఈ అధికారి తనిఖీలు, చట్టబద్ధ ఉత్తర్వులు, సాంప్లింగ్ మెమోలు మరియు లాగిన్ ఖాతాను శాశ్వతంగా తొలగిస్తుంది. ఈ చర్యను రద్దు చేయలేరు.')}
            </p>
            <div className="mb-4">
              <label className="block text-xs font-medium text-gray-700 dark:text-slate-200 mb-1.5">
                {t('Type', 'టైప్ చేయండి')} <span className="font-semibold text-red-600 dark:text-red-400">DELETE</span> {t('or the officer\'s email to confirm:', 'లేదా ధృవీకరించడానికి అధికారి ఈమెయిల్:')}
              </label>
              <input
                type="text"
                value={adminDeleteConfirmText}
                onChange={(e) => setAdminDeleteConfirmText(e.target.value)}
                placeholder={t('Type DELETE to confirm', 'ధృవీకరించడానికి DELETE అని టైప్ చేయండి')}
                autoFocus
                className="w-full px-4 py-2 border border-gray-200 dark:border-slate-700 rounded-lg text-sm bg-white dark:bg-slate-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-red-500 focus:border-red-500"
              />
            </div>
            <div className="flex gap-3 justify-end">
              <button
                type="button"
                onClick={() => {
                  setOfficerToDelete(null);
                  setAdminDeleteConfirmText('');
                }}
                disabled={adminDeleting}
                className="px-4 py-2 text-sm font-semibold text-gray-600 dark:text-slate-300 hover:text-gray-900 dark:hover:text-white transition-colors disabled:opacity-50"
              >
                {t('Cancel', 'రద్దు చేయండి')}
              </button>
              <button
                type="button"
                onClick={handleAdminDeleteOfficer}
                disabled={
                  adminDeleting ||
                  (adminDeleteConfirmText.trim().toLowerCase() !== 'delete' &&
                    adminDeleteConfirmText.trim().toLowerCase() !== officerToDelete.email.trim().toLowerCase())
                }
                className="flex items-center gap-2 bg-red-600 text-white px-5 py-2 rounded-lg text-sm font-semibold hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
              >
                {adminDeleting ? (
                  <>
                    <Spinner size="xs" className="text-white" label="Loading" />
                    {t('Deleting...', 'తొలగిస్తోంది...')}
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    {t('Delete Officer Permanently', 'అధికారిని శాశ్వతంగా తొలగించండి')}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin Bulk Delete Officer Confirmation Modal */}
      {bulkDeleteOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-red-200 dark:border-red-900/40">
            <div className="mb-4 flex items-center gap-2">
              <ShieldAlert className="w-6 h-6 text-red-500" />
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">{t('Delete Officer Accounts', 'అధికారి ఖాతాలను తొలగించండి')}</h3>
            </div>
            <p className="text-sm text-gray-600 dark:text-slate-300 mb-3">
              {t('You are deleting', 'మీరు తొలగిస్తున్నారు:')} <strong className="text-gray-900 dark:text-white">{selectedOfficers.filter((o) => o.id !== user?.id).length} {t('officer account(s)', 'అధికారి ఖాతా(లు)')}</strong>.
            </p>
            <p className="text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 p-3 rounded-lg mb-4">
              {t('This will permanently delete these officers\' inspections, statutory orders, sampling memos, and auth accounts. This action cannot be reversed.', 'ఇది ఈ అధికారుల తనిఖీలు, చట్టబద్ధ ఉత్తర్వులు, సాంప్లింగ్ మెమోలు మరియు లాగిన్ ఖాతాలను శాశ్వతంగా తొలగిస్తుంది. ఈ చర్యను రద్దు చేయలేరు.')}
            </p>
            <div className="mb-4">
              <label className="block text-xs font-medium text-gray-700 dark:text-slate-200 mb-1.5">
                {t('Type', 'టైప్ చేయండి')} <span className="font-semibold text-red-600 dark:text-red-400">DELETE</span> {t('to confirm:', 'ధృవీకరించడానికి:')}
              </label>
              <input
                type="text"
                value={bulkDeleteConfirmText}
                onChange={(e) => setBulkDeleteConfirmText(e.target.value)}
                placeholder={t('Type DELETE to confirm', 'ధృవీకరించడానికి DELETE అని టైప్ చేయండి')}
                autoFocus
                className="w-full px-4 py-2 border border-gray-200 dark:border-slate-700 rounded-lg text-sm bg-white dark:bg-slate-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-red-500 focus:border-red-500"
              />
            </div>
            <div className="flex gap-3 justify-end">
              <button
                type="button"
                onClick={() => setBulkDeleteOpen(false)}
                disabled={bulkActing}
                className="px-4 py-2 text-sm font-semibold text-gray-600 dark:text-slate-300 hover:text-gray-900 dark:hover:text-white transition-colors disabled:opacity-50"
              >
                {t('Cancel', 'రద్దు చేయండి')}
              </button>
              <button
                type="button"
                onClick={executeBulkDelete}
                disabled={bulkActing || bulkDeleteConfirmText.trim().toLowerCase() !== 'delete'}
                className="flex items-center gap-2 bg-red-600 text-white px-5 py-2 rounded-lg text-sm font-semibold hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
              >
                {bulkActing ? (
                  <>
                    <Spinner size="xs" className="text-white" label="Loading" />
                    {t('Deleting...', 'తొలగిస్తోంది...')}
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    {t('Delete Permanently', 'శాశ్వతంగా తొలగించండి')}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Send Notification Modal */}
      {notifyOpen && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-lg animate-pop-in overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl dark:bg-slate-900 sm:rounded-3xl">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  <Bell className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-lg font-bold text-gray-900 dark:text-white">{t('Send Notification', 'నోటిఫికేషన్ పంపండి')}</h3>
                  <p className="text-xs text-gray-500 dark:text-slate-400">{t('Officers see this in the notification bell', 'అధికారులు దీనిని నోటిఫికేషన్ బెల్‌లో చూస్తారు')}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setNotifyOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 transition hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label={t('Close', 'మూసివేయండి')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-400">
                  {t('Recipients', 'గ్రహీతలు')}
                </label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {(
                    [
                      { id: 'all', label: `${t('All officers', 'అందరు అధికారులు')} (${adminOfficers.length})` },
                      { id: 'filtered', label: `${t('Filtered', 'ఫిల్టర్ చేసినవారు')} (${filteredOfficers.length})` },
                      { id: 'selected', label: `${t('Selected', 'ఎంపిక చేసినవారు')} (${selectedOfficers.length})` },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setNotifyAudience(opt.id)}
                      disabled={opt.id === 'filtered' && filteredOfficers.length === 0 || opt.id === 'selected' && selectedOfficers.length === 0}
                      className={`rounded-xl border px-3 py-2.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                        notifyAudience === opt.id
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-800 ring-2 ring-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:ring-emerald-800'
                          : 'border-gray-200 bg-white text-gray-600 hover:border-emerald-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-400">
                  {t('Title', 'శీర్షిక')} <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={notifyTitle}
                  onChange={(e) => setNotifyTitle(e.target.value)}
                  maxLength={120}
                  placeholder={t('e.g. New Circular: Fertilizer Stock Verification', 'ఉదా. కొత్త సర్క్యులర్: ఎరువుల స్టాక్ ధృవీకరణ')}
                  className="w-full rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-900 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:ring-emerald-500/20"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-400">
                  {t('Message', 'సందేశం')} <span className="font-normal normal-case text-gray-400">({t('optional', 'ఐచ్చికం')})</span>
                </label>
                <textarea
                  value={notifyMessage}
                  onChange={(e) => setNotifyMessage(e.target.value)}
                  rows={3}
                  maxLength={500}
                  placeholder={t('Short details shown under the title…', 'శీర్షిక క్రింద చూపబడే సంక్షిప్త వివరాలు…')}
                  className="w-full resize-none rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-900 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:ring-emerald-500/20"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-400">
                  {t('Link', 'లింక్')} <span className="font-normal normal-case text-gray-400">({t('optional — where tapping opens', 'ఐచ్చికం — ట్యాప్ చేసినప్పుడు తెరిచే పేజీ')})</span>
                </label>
                <input
                  type="text"
                  value={notifyLink}
                  onChange={(e) => setNotifyLink(e.target.value)}
                  maxLength={200}
                  placeholder="/feedback"
                  className="w-full rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-900 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:ring-emerald-500/20"
                />
              </div>

              <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                {t('Will send to', 'పంపబడుతుంది:')} <span className="font-black text-emerald-700 dark:text-emerald-300">{notifyRecipients.length}</span> {t('officer(s)', 'అధికారి(లు)')}.
              </p>
            </div>

            <div className="mt-5 flex gap-3 justify-end">
              <button
                type="button"
                onClick={() => setNotifyOpen(false)}
                disabled={notifySending}
                className="px-4 py-2 text-sm font-semibold text-gray-600 transition-colors hover:text-gray-900 disabled:opacity-50 dark:text-slate-300 dark:hover:text-white"
              >
                {t('Cancel', 'రద్దు చేయండి')}
              </button>
              <button
                type="button"
                onClick={() => void handleSendNotification()}
                disabled={notifySending || !notifyTitle.trim() || notifyRecipients.length === 0}
                className="flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-black text-white shadow-md transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {notifySending ? <Spinner size="xs" className="text-white" label="Loading" /> : <Send className="h-4 w-4" />}
                {notifySending ? t('Sending…', 'పంపుతోంది…') : `${t('Send to', 'పంపండి')} ${notifyRecipients.length}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDialog}
      <ToastContainer toasts={toast.toasts} removeToast={toast.removeToast} />
    </div>
  );
}
