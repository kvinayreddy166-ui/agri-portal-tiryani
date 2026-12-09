import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Building2,
  CheckCircle2,
  History,
  Loader2,
  X,
} from 'lucide-react';
import { supabase } from '../../../shared/lib/supabase';
import { DivisionPicker } from '../../../shared/components/ui/DivisionPicker';
import { getMandalsForDistrict } from '../../../shared/data/telanganaDistrictMandalData';
import {
  OFFICER_DESIGNATION_OPTIONS,
  OFFICER_DISTRICTS,
  OFFICER_DISTRICT_TO_MANDAL_KEY,
  officerDisplayJurisdiction,
  officerShowsDivision,
  officerShowsMandal,
} from '../../auth/lib/officerProfileForm';

export interface OfficerAdminRow {
  id: string;
  full_name: string;
  designation: string;
  qualification?: string;
  hrms_id?: string;
  district: string;
  mandal: string;
  division?: string;
  assigned_cluster?: string;
  phone: string;
  email: string;
  role: string;
  status: string;
  rejection_reason?: string | null;
  created_at: string;
}

export interface OfficerHistoryRow {
  id: string;
  officer_id: string;
  action: string;
  previous_district?: string | null;
  previous_division?: string | null;
  previous_mandal?: string | null;
  previous_designation?: string | null;
  previous_cluster?: string | null;
  previous_status?: string | null;
  new_district?: string | null;
  new_division?: string | null;
  new_mandal?: string | null;
  new_designation?: string | null;
  new_cluster?: string | null;
  new_status?: string | null;
  reason?: string | null;
  created_at: string;
}

export interface PostAssignmentRow {
  id: string;
  district: string;
  division: string;
  mandal: string;
  designation: string;
  assigned_cluster: string;
  assigned_officer_id: string | null;
  post_status: 'occupied' | 'vacant';
  updated_at: string;
}

export interface DuplicateGroup {
  key: string;
  label: string;
  officers: OfficerAdminRow[];
}

const normJurisdiction = (v: unknown) =>
  String(v ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '');

const normDist = (v: unknown) => {
  const k = normJurisdiction(v);
  if (k === 'kumrambheemasifabad' || k === 'kumurambheemasifabad') return 'kumurambheemasifabad';
  if (k === 'hanumakonda' || k === 'hanamakonda' || k === 'hanamukonda') return 'hanamkonda';
  return k;
};

/**
 * Non-destructive audit of existing active/pending officer_profiles to surface
 * any duplicate jurisdiction assignments for manual admin resolution.
 */
export function findDuplicateOfficerGroups(officers: OfficerAdminRow[]): DuplicateGroup[] {
  const buckets = new Map<string, { label: string; officers: OfficerAdminRow[] }>();

  for (const officer of officers) {
    if (officer.status !== 'active' && officer.status !== 'pending') continue;
    const desig = String(officer.designation || '').trim().toUpperCase();
    const distKey = normDist(officer.district);
    const divKey = normJurisdiction(officer.division);
    const mandalKey = normJurisdiction(officer.mandal);
    const clusterKey = normJurisdiction(officer.assigned_cluster);

    let key = '';
    let label = '';
    if (desig === 'AEO') {
      if (!clusterKey) continue; // AEOs without cluster are reported separately if needed
      key = `AEO|${distKey}|${mandalKey}|${clusterKey}`;
      label = `${officer.district} · ${officer.mandal} · AEO (${officer.assigned_cluster})`;
    } else if (desig === 'MAO') {
      key = `MAO|${distKey}|${mandalKey}`;
      label = `${officer.district} · ${officer.mandal} · MAO`;
    } else if (desig === 'ADA') {
      key = `ADA|${distKey}|${divKey}`;
      label = `${officer.district}${officer.division ? ` · ${officer.division}` : ''} · ADA`;
    } else if (desig === 'DAO' || desig === 'DNO') {
      key = `${desig}|${distKey}`;
      label = `${officer.district} · ${desig}`;
    } else {
      key = `${desig}|${distKey}|${mandalKey}|${clusterKey}`;
      label = `${officer.district} · ${officer.mandal} · ${desig}`;
    }

    const existing = buckets.get(key);
    if (existing) existing.officers.push(officer);
    else buckets.set(key, { label, officers: [officer] });
  }

  return Array.from(buckets.entries())
    .filter(([, group]) => group.officers.length > 1)
    .map(([key, group]) => ({ key, label: group.label, officers: group.officers }));
}

export function OfficerTransferModal({
  officer,
  allOfficers,
  onClose,
  onSuccess,
  t,
}: {
  officer: OfficerAdminRow;
  allOfficers: OfficerAdminRow[];
  onClose: () => void;
  onSuccess: (message: string) => void;
  t: (en: string, te: string) => string;
}) {
  const [designation, setDesignation] = useState(officer.designation || 'MAO');
  const [district, setDistrict] = useState(officer.district || 'Kumurambheem Asifabad');
  const [division, setDivision] = useState(officer.division || '');
  const [mandal, setMandal] = useState(officer.mandal || '');
  const [cluster, setCluster] = useState(officer.assigned_cluster || '');
  const [status, setStatus] = useState(officer.status || 'active');
  const [replaceOfficerId, setReplaceOfficerId] = useState<string>('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const showsMandal = officerShowsMandal(designation);
  const showsDivision = officerShowsDivision(designation);
  const distKey = OFFICER_DISTRICT_TO_MANDAL_KEY[district] || district;
  const mandals = getMandalsForDistrict(distKey);

  const candidateReplacements = allOfficers.filter(
    (o) =>
      o.id !== officer.id &&
      (o.status === 'active' || o.status === 'pending') &&
      normDist(o.district) === normDist(district) &&
      String(o.designation).toUpperCase() === designation.toUpperCase()
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (designation.toUpperCase() === 'AEO' && status === 'active' && !cluster.trim()) {
      setError(t('Assigned Cluster is required for active AEO postings.', 'యాక్టివ్ AEO పోస్టింగ్‌కు క్లస్టర్ అవసరం.'));
      return;
    }
    setSaving(true);
    try {
      const { error: rpcError } = await (supabase.rpc as unknown as (
        fn: string,
        args: Record<string, unknown>
      ) => Promise<{ error: { message: string } | null }>)('transfer_or_replace_officer', {
        p_officer_id: officer.id,
        p_new_district: district.trim(),
        p_new_division: showsDivision ? division.trim() : '',
        p_new_mandal: showsMandal ? mandal.trim() : 'District HQ',
        p_new_designation: designation.trim().toUpperCase(),
        p_new_cluster: designation.toUpperCase() === 'AEO' ? cluster.trim() : '',
        p_new_status: status,
        p_replace_officer_id: replaceOfficerId || null,
        p_reason: reason.trim() || null,
      });
      if (rpcError) {
        setError(rpcError.message);
        return;
      }
      onSuccess(
        t(
          `Updated posting for ${officer.full_name}.`,
          `${officer.full_name} పోస్టింగ్ నవీకరించబడింది.`
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update posting.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ArrowRightLeft className="h-5 w-5 text-emerald-600" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {t('Transfer / Manage Posting', 'బదిలీ / పోస్టింగ్ నిర్వహణ')}
            </h3>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
          {officer.full_name} ({officer.email})
        </p>

        {error && (
          <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">{t('Designation', 'హోదా')}</label>
              <select
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {OFFICER_DESIGNATION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">{t('Status', 'స్థితి')}</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="active">{t('Active (Approved)', 'యాక్టివ్')}</option>
                <option value="pending">{t('Pending Approval', 'ఆమోదం పెండింగ్')}</option>
                <option value="inactive">{t('Inactive (Transferred Out)', 'నిష్క్రియం')}</option>
                <option value="suspended">{t('Suspended', 'సస్పెండ్')}</option>
                <option value="rejected">{t('Rejected', 'తిరస్కరించబడింది')}</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">{t('District', 'జిల్లా')}</label>
              <select
                value={OFFICER_DISTRICTS.includes(district) ? district : 'Others'}
                onChange={(e) => {
                  const d = e.target.value;
                  setDistrict(d);
                  const ms = getMandalsForDistrict(OFFICER_DISTRICT_TO_MANDAL_KEY[d] || d);
                  setMandal(ms[0] || '');
                  setDivision('');
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {OFFICER_DISTRICTS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>

            {showsDivision && (
              <div>
                <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">{t('Division', 'డివిజన్')}</label>
                <DivisionPicker
                  key={distKey}
                  district={distKey}
                  value={division}
                  onChange={setDivision}
                  selectClassName="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  inputClassName="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            {showsMandal && (
              <div>
                <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">{t('Mandal', 'మండలం')}</label>
                <select
                  value={mandals.includes(mandal) ? mandal : mandal}
                  onChange={(e) => setMandal(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {mandals.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                  {!mandals.includes(mandal) && mandal && <option value={mandal}>{mandal}</option>}
                </select>
              </div>
            )}

            {designation.toUpperCase() === 'AEO' && (
              <div>
                <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">{t('Assigned Cluster', 'కేటాయించిన క్లస్టర్')}</label>
                <input
                  type="text"
                  value={cluster}
                  onChange={(e) => setCluster(e.target.value)}
                  placeholder="e.g. Chintepalli / Cluster-1"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            )}
          </div>

          {candidateReplacements.length > 0 && status === 'active' && (
            <div>
              <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">
                {t('Replace Existing Officer (optional — sets old officer Inactive)', 'ఇప్పటికే ఉన్న అధికారిని భర్తీ చేయండి (ఐచ్ఛికం)')}
              </label>
              <select
                value={replaceOfficerId}
                onChange={(e) => setReplaceOfficerId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="">{t('None (do not deactivate another officer)', 'ఎవరూ కాదు')}</option>
                {candidateReplacements.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name} — {c.mandal} {c.assigned_cluster ? `(${c.assigned_cluster})` : ''} [{c.status}]
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="mb-1 block font-bold text-slate-700 dark:text-slate-300">{t('Transfer / Action Reason', 'కారణం / రిమార్కులు')}</label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('e.g. General transfer G.O. / Duplicate resolution', 'ఉదా. సాధారణ బదిలీ / డూప్లికేట్ పరిష్కారం')}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
              {t('Cancel', 'రద్దు')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{t('Save Posting', 'పోస్టింగ్ సేవ్ చేయండి')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function OfficerHistoryModal({
  officer,
  onClose,
  t,
}: {
  officer: OfficerAdminRow;
  onClose: () => void;
  t: (en: string, te: string) => string;
}) {
  const [rows, setRows] = useState<OfficerHistoryRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (supabase.from as unknown as (tbl: string) => {
      select: (cols: string) => {
        eq: (col: string, val: string) => {
          order: (col: string, opts: { ascending: boolean }) => Promise<{ data: OfficerHistoryRow[] | null }>;
        };
      };
    })('officer_registration_history')
      .select('*')
      .eq('officer_id', officer.id)
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        if (active) {
          setRows(data || []);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [officer.id]);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-emerald-600" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {t('Registration & Posting History', 'నమోదు & బదిలీ చరిత్ర')} — {officer.full_name}
            </h3>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="h-4 w-4" />
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
            <span>{t('Loading history...', 'చరిత్ర లోడ్ అవుతోంది...')}</span>
          </div>
        ) : rows.length === 0 ? (
          <div className="rounded-xl bg-slate-50 p-4 text-xs text-slate-600 dark:bg-slate-800/40 dark:text-slate-300">
            <p className="font-semibold">{t('Initial Registration (Legacy Record)', 'ప్రారంభ నమోదు')}</p>
            <p className="mt-1">
              {officer.designation} · {officer.district}
              {officerDisplayJurisdiction(officer) ? ` / ${officerDisplayJurisdiction(officer)}` : ''}
              {officer.assigned_cluster ? ` (${officer.assigned_cluster})` : ''} — {new Date(officer.created_at).toLocaleString('en-IN')}
            </p>
          </div>
        ) : (
          <div className="max-h-80 space-y-2.5 overflow-y-auto pr-1 text-xs">
            {rows.map((h) => (
              <div key={h.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black uppercase text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                    {h.action}
                  </span>
                  <span className="text-[11px] text-slate-500">{new Date(h.created_at).toLocaleString('en-IN')}</span>
                </div>
                <div className="mt-1.5 text-slate-700 dark:text-slate-200">
                  {h.previous_status && (
                    <span className="text-slate-500">
                      {[h.previous_designation, h.previous_district, h.previous_mandal, h.previous_cluster].filter(Boolean).join(' · ')} ({h.previous_status}) →{' '}
                    </span>
                  )}
                  <strong className="font-bold">
                    {[h.new_designation, h.new_district, h.new_mandal, h.new_cluster].filter(Boolean).join(' · ')} ({h.new_status})
                  </strong>
                </div>
                {h.reason && <div className="mt-1 text-[11px] italic text-slate-500">{h.reason}</div>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function DuplicateAuditPanel({
  groups,
  onManageOfficer,
  t,
}: {
  groups: DuplicateGroup[];
  onManageOfficer: (officer: OfficerAdminRow) => void;
  t: (en: string, te: string) => string;
}) {
  if (groups.length === 0) {
    return (
      <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/30 dark:text-emerald-300">
        <CheckCircle2 className="h-4 w-4 shrink-0" />
        <span>{t('Jurisdiction Audit: No active/pending duplicate postings detected.', 'పరిధి ఆడిట్: డూప్లికేట్ పోస్టింగ్‌లు లేవు.')}</span>
      </div>
    );
  }

  return (
    <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50/80 p-4 dark:border-amber-800 dark:bg-amber-950/30">
      <div className="flex items-center gap-2 text-xs font-black text-amber-900 dark:text-amber-200">
        <AlertTriangle className="h-4 w-4 text-amber-600" />
        <span>
          {t(
            `Existing Data Audit: ${groups.length} duplicate jurisdiction group(s) detected (manual review required; no records were deleted)`,
            `డేటా ఆడిట్: ${groups.length} డూప్లికేట్ పరిధి గ్రూప్‌లు గుర్తించబడ్డాయి`
          )}
        </span>
      </div>
      <div className="mt-2.5 space-y-2">
        {groups.map((g) => (
          <div key={g.key} className="rounded-lg border border-amber-200 bg-white/90 p-2.5 text-xs dark:border-amber-900/50 dark:bg-slate-900/70">
            <div className="font-bold text-slate-900 dark:text-white">{g.label}</div>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {g.officers.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => onManageOfficer(o)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-emerald-400 hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <span>{o.full_name} ({o.email})</span>
                  <span className="text-emerald-700 dark:text-emerald-400">· {t('Resolve', 'పరిష్కరించండి')}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PostAssignmentsPanel({
  posts,
  officersById,
  t,
}: {
  posts: PostAssignmentRow[];
  officersById: Map<string, OfficerAdminRow>;
  t: (en: string, te: string) => string;
}) {
  return (
    <div className="mt-6 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-emerald-600" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            {t('Post Vacancy & Officer Assignment Register', 'పోస్టుల ఖాళీలు & నియామక రిజిస్టర్')}
          </h3>
        </div>
        <span className="text-xs font-semibold text-slate-500">
          {posts.filter((p) => p.post_status === 'occupied').length} {t('occupied', 'భర్తీ')} ·{' '}
          {posts.filter((p) => p.post_status === 'vacant').length} {t('vacant', 'ఖాళీ')}
        </span>
      </div>
      <div className="max-h-72 overflow-auto">
        <table className="w-full whitespace-nowrap text-left text-[11px]">
          <thead className="bg-slate-50 text-[10px] font-black uppercase text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
            <tr>
              <th className="px-2.5 py-1.5">{t('District', 'జిల్లా')}</th>
              <th className="px-2.5 py-1.5">{t('Mandal / Division', 'మండలం / డివిజన్')}</th>
              <th className="px-2.5 py-1.5">{t('Post', 'పోస్ట్')}</th>
              <th className="px-2.5 py-1.5">{t('Assigned Officer', 'నియమిత అధికారి')}</th>
              <th className="px-2.5 py-1.5">{t('Status', 'స్థితి')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {posts.map((p) => {
              const assigned = p.assigned_officer_id ? officersById.get(p.assigned_officer_id) : undefined;
              return (
                <tr key={p.id}>
                  <td className="px-2.5 py-1.5 text-slate-700 dark:text-slate-300">{p.district}</td>
                  <td className="px-2.5 py-1.5 text-slate-600 dark:text-slate-300">{p.mandal || p.division || '—'}</td>
                  <td className="px-2.5 py-1.5 font-bold text-slate-900 dark:text-white">
                    {p.designation}{p.assigned_cluster ? ` — ${p.assigned_cluster}` : ''}
                  </td>
                  <td className="px-2.5 py-1.5 text-slate-700 dark:text-slate-200">{assigned ? `${assigned.full_name} (${assigned.email})` : '—'}</td>
                  <td className="px-2.5 py-1.5">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        p.post_status === 'occupied'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                      }`}
                    >
                      {p.post_status}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
