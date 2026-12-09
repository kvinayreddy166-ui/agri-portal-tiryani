import React, { useEffect, useState } from 'react';
import { Check, Edit3, Plus, Trash2, X } from 'lucide-react';
import { ConfirmDialog } from '../../../shared/components/ui/ConfirmDialog';
import { DateClearButton } from '../../../shared/components/ui/DateInput';

interface CdaMemoAdminControlProps {
  cdaMemoNumber: string;
  cdaMemoDate: string;
  onSave: (cdaMemoNumber: string, cdaMemoDate: string) => Promise<void>;
  onDelete: () => Promise<void>;
}

/**
 * Admin-only control for adding, updating, or deleting C&DA Memo No. and Date
 * in covering letters. Prompts for confirmation before applying changes so
 * existing values are never overwritten accidentally, and syncs globally to all officers.
 */
export function CdaMemoAdminControl({
  cdaMemoNumber,
  cdaMemoDate,
  onSave,
  onDelete,
}: CdaMemoAdminControlProps) {
  const [editing, setEditing] = useState(false);
  const [draftNumber, setDraftNumber] = useState(cdaMemoNumber);
  const [draftDate, setDraftDate] = useState(cdaMemoDate);
  const [confirmAction, setConfirmAction] = useState<'save' | 'delete' | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!editing) {
      setDraftNumber(cdaMemoNumber);
      setDraftDate(cdaMemoDate);
    }
  }, [cdaMemoNumber, cdaMemoDate, editing]);

  const hasExisting = Boolean(cdaMemoNumber?.trim() || cdaMemoDate?.trim());

  const handleOpenEdit = () => {
    setDraftNumber(cdaMemoNumber);
    setDraftDate(cdaMemoDate);
    setErrorMsg(null);
    setEditing(true);
  };

  const handleConfirm = async () => {
    const action = confirmAction;
    setConfirmAction(null);
    if (!action) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      if (action === 'save') {
        await onSave(draftNumber, draftDate);
        setEditing(false);
      } else {
        await onDelete();
        setEditing(false);
      }
    } catch {
      setErrorMsg('Failed to update C&DA memo details. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="sm:col-span-2 lg:col-span-3 rounded-lg border border-purple-200/80 bg-white/80 p-3 dark:border-purple-800/50 dark:bg-slate-900/60">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <span className="block text-[10px] font-black uppercase tracking-wider text-purple-700 dark:text-purple-300">
            C&amp;DA Memo Details
          </span>
          {!editing && (
            <p className="mt-0.5 text-xs font-bold text-slate-700 dark:text-slate-200">
              {hasExisting
                ? `${cdaMemoNumber || '—'}${cdaMemoDate ? `  ·  Dt. ${cdaMemoDate}` : ''}`
                : 'Not set (PDFs use default C&DA memo)'}
            </p>
          )}
        </div>

        {!editing && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleOpenEdit}
              disabled={saving}
              className="inline-flex items-center gap-1 rounded-md border border-purple-300 bg-purple-50 px-2.5 py-1 text-xs font-bold text-purple-800 transition hover:bg-purple-100 disabled:opacity-50 dark:border-purple-700 dark:bg-purple-950/60 dark:text-purple-200"
            >
              {hasExisting ? <Edit3 className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              <span>{hasExisting ? 'Update' : 'Add'}</span>
            </button>
            {hasExisting && (
              <button
                type="button"
                onClick={() => setConfirmAction('delete')}
                disabled={saving}
                className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-700 transition hover:bg-red-100 disabled:opacity-50 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
            )}
          </div>
        )}
      </div>

      {editing && (
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
              C&amp;DA MEMO NO.
            </label>
            <input
              type="text"
              value={draftNumber}
              onChange={(e) => setDraftNumber(e.target.value)}
              placeholder="Enter C&DA Memo Number"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">C&amp;DA MEMO DATE</label>
              {draftDate ? <DateClearButton onClick={() => setDraftDate('')} /> : null}
            </div>
            <input
              type="date"
              value={draftDate}
              onChange={(e) => setDraftDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
          <div className="sm:col-span-2 flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setErrorMsg(null);
              }}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
              <span>Cancel</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => setConfirmAction('save')}
              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{hasExisting ? 'Save Update' : 'Add Memo'}</span>
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <p className="mt-2 text-xs font-semibold text-red-600 dark:text-red-400">{errorMsg}</p>
      )}

      <ConfirmDialog
        open={confirmAction !== null}
        title={
          confirmAction === 'delete'
            ? 'Delete C&DA Memo Details?'
            : hasExisting
              ? 'Update C&DA Memo Details?'
              : 'Add C&DA Memo Details?'
        }
        message={
          confirmAction === 'delete'
            ? `This will remove "${cdaMemoNumber || '—'}" (${cdaMemoDate || '—'}) for all officers. Covering letter PDFs will fall back to the built-in default.`
            : `Save "${draftNumber.trim() || '—'}" (Date: ${draftDate.trim() || '—'})? This will reflect in covering letters for all officers.`
        }
        confirmLabel={confirmAction === 'delete' ? 'Delete' : 'Confirm'}
        cancelLabel="Cancel"
        onConfirm={() => void handleConfirm()}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
