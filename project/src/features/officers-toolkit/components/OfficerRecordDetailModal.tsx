import React from 'react';
import {
  AlertTriangle,
  Check,
  ClipboardList,
  Cloud,
  FileText,
  Printer,
  Smartphone,
  X,
} from 'lucide-react';
import { PortalLogo } from '../../../shared/components/ui/PortalLogo';
import { useLanguage } from '../../../shared/context/LanguageContext';
import type { UnifiedOfficerRecord } from '../services/officerCloudSyncService';
import {
  RECORD_ADDRESS_KEY_RE,
  findRecordAddress,
  findRecordLicence,
  findRecordNoticeNo,
  getLabOrEnforcementGroupTitle,
} from './Downloads';

interface OfficerRecordDetailModalProps {
  record: UnifiedOfficerRecord | null;
  onClose: () => void;
}

export function OfficerRecordDetailModal({ record, onClose }: OfficerRecordDetailModalProps) {
  const { t } = useLanguage();

  if (!record) return null;

  return (
    <div className="record-print-area fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900">
        {/* Print-only AGRONIX Brand Header */}
        <div className="hidden print:flex items-center justify-between border-b border-slate-300 pb-2 mb-2">
          <div className="flex items-center gap-2">
            <PortalLogo size="sm" />
            <div>
              <div className="text-sm font-black tracking-tight text-slate-900">AGRONIX</div>
              <div className="text-[9px] font-semibold text-slate-500">
                {t('Information Management System', 'సమాచార నిర్వహణ వ్యవస్థ')}
              </div>
            </div>
          </div>
          <div className="text-right text-[9px] font-semibold uppercase tracking-wider text-slate-500">
            {t('Record Summary', 'రికార్డు సారాంశం')}
          </div>
        </div>

        {/* Modal Header */}
        <div className="flex items-start justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-xs ${
                record.category === 'order'
                  ? 'bg-gradient-to-br from-rose-600 to-rose-800'
                  : record.category === 'inspection'
                  ? 'bg-gradient-to-br from-blue-600 to-blue-800'
                  : 'bg-gradient-to-br from-amber-600 to-amber-800'
              }`}
            >
              {record.category === 'order' ? (
                <AlertTriangle className="h-5 w-5" />
              ) : record.category === 'inspection' ? (
                <ClipboardList className="h-5 w-5" />
              ) : (
                <FileText className="h-5 w-5" />
              )}
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {record.title}
              </h3>
              <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  {record.entityName}
                </span>
                <span>&middot;</span>
                <span className="font-mono text-xs">
                  {record.referenceNumber}
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 print:hidden"
            title={t('Close', 'మూసివేయి')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="mt-4 space-y-4">
          {/* Badges bar */}
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center uppercase rounded-lg px-2.5 py-1 text-xs font-bold ${
                record.category === 'order'
                  ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                  : record.category === 'inspection'
                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                  : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
              }`}
            >
              {t(record.category.toUpperCase(), record.category.toUpperCase())}
            </span>

            <span className="inline-flex items-center uppercase rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
              {record.commodity}
            </span>

            {record.synced ? (
              <span
                title={t('Cloud Synced', 'క్లౌడ్ సమకాలీకరించబడింది')}
                className="inline-flex items-center rounded-full bg-emerald-50 px-1.5 py-0.5 border border-emerald-200 dark:border-emerald-800 dark:bg-emerald-950/40"
              >
                <span className="relative inline-flex">
                  <Cloud className="h-4 w-4 text-emerald-600 dark:text-emerald-300" />
                  <Check className="absolute -bottom-1 -right-1 h-2.5 w-2.5 rounded-full bg-emerald-600 text-white dark:bg-emerald-400" strokeWidth={3.5} />
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                <Smartphone className="h-3.5 w-3.5" />
                <span>{t('Local Device Only', 'స్థానిక పరికరంలో మాత్రమే')}</span>
              </span>
            )}
          </div>

          {/* Core Information Grid */}
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-4 text-xs">
            <h4 className="font-bold text-slate-700 dark:text-slate-300 border-b border-slate-200/60 dark:border-slate-700/60 pb-1.5 mb-3">
              {t('Dealer Details', 'డీలర్ వివరాలు')}
            </h4>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <span className="block font-semibold text-slate-400">{t('Reference / Order Number', 'రిఫరెన్స్ / ఆర్డర్ సంఖ్య')}</span>
                <span className="text-sm font-bold font-mono text-slate-800 dark:text-slate-200">{record.referenceNumber || 'N/A'}</span>
              </div>
              <div>
                <span className="block font-semibold text-slate-400">{t('Dealer / Firm Name', 'డీలర్ / సంస్థ పేరు')}</span>
                <span className="text-sm font-bold text-slate-800 dark:text-slate-200">{record.entityName || 'N/A'}</span>
              </div>
              {(() => {
                const addr = findRecordAddress(record.details as Record<string, unknown>);
                if (!addr) return null;
                return (
                  <div className="sm:col-span-2">
                    <span className="block font-semibold text-slate-400">{t('Dealer Address', 'డీలర్ చిరునామా')}</span>
                    <span className="whitespace-pre-line font-semibold text-slate-800 dark:text-slate-200">{addr}</span>
                  </div>
                );
              })()}
              {(() => {
                const licence = findRecordLicence(record.details as Record<string, unknown>);
                if (!licence) return null;
                const isAuthNo = /authori[sz]ation/i.test(licence.key) || record.commodity === 'fertilizer';
                return (
                  <div>
                    <span className="block font-semibold text-slate-400">
                      {isAuthNo
                        ? t('Authorization Number', 'అధికార పత్ర సంఖ్య')
                        : t('Licence Number', 'లైసెన్స్ నంబర్')}
                    </span>
                    <span className="font-mono text-sm font-bold text-slate-800 dark:text-slate-200">{licence.value}</span>
                  </div>
                );
              })()}
              <div>
                <span className="block font-semibold text-slate-400">{t('Record Date', 'తేదీ')}</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">{record.recordDate || 'N/A'}</span>
              </div>
              <div>
                <span className="block font-semibold text-slate-400">{t('Created At', 'నమోదు సమయం')}</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {record.createdAt ? new Date(record.createdAt).toLocaleString() : 'N/A'}
                </span>
              </div>
            </div>
          </div>

          {/* Observations / Remarks / Specific Findings */}
          {(() => {
            const d = record.details || {};
            const textObservations = (d.observations || d.remarks || d.reason || d.contravention_details || d.irregularities_observed || d.action_taken) as string | undefined;
            if (!textObservations) return null;
            return (
              <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-4 text-xs dark:border-amber-900/40 dark:bg-amber-950/20">
                <span className="block font-bold text-amber-900 dark:text-amber-200 mb-1">
                  {t('Officer Observations & Grounds', 'కారణాలు & పరిశీలనలు')}
                </span>
                <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                  {textObservations}
                </p>
              </div>
            );
          })()}

          {/* Products / Stock Seized Table */}
          {(() => {
            const d = record.details || {};
            const productsList = (Array.isArray(d.products) && d.products.length > 0
              ? d.products
              : Array.isArray(d.items) && d.items.length > 0
              ? d.items
              : Array.isArray(d.stock_details) && d.stock_details.length > 0
              ? d.stock_details
              : null) as Array<Record<string, unknown>> | null;

            if (!productsList || productsList.length === 0) return null;

            return (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                <div className="bg-slate-50 dark:bg-slate-800/60 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800">
                  <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    {t('Products / Stock Seized / Items List', 'వస్తువులు / నిల్వ వివరాలు')} ({productsList.length})
                  </h4>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100/60 dark:bg-slate-800/40 text-[11px] font-bold text-slate-500 uppercase">
                      <tr>
                        <th className="px-3 py-2">#</th>
                        <th className="px-3 py-2">{t('Product / Particulars', 'వస్తువు')}</th>
                        <th className="px-3 py-2">{t('Batch / Lot No', 'బ్యాచ్ సంఖ్య')}</th>
                        <th className="px-3 py-2">{t('Manufacturer / Source', 'తయారీదారు')}</th>
                        <th className="px-3 py-2">{t('Quantity', 'పరిమాణం')}</th>
                        <th className="px-3 py-2">{t('Value (₹)', 'విలువ (₹)')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {productsList.map((prod, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                          <td className="px-3 py-2 font-mono text-slate-400">{idx + 1}</td>
                          <td className="px-3 py-2 font-semibold text-slate-800 dark:text-slate-200">
                            {String(prod.name || prod.productName || prod.crop || prod.commodity || prod.particulars || '—')}
                          </td>
                          <td className="px-3 py-2 font-mono text-slate-600 dark:text-slate-400">
                            {String(prod.batchNo || prod.batch_no || prod.lotNo || prod.lot_no || '—')}
                          </td>
                          <td className="px-3 py-2 text-slate-600 dark:text-slate-400">
                            {String(prod.manufacturer || prod.mfg || prod.source || '—')}
                          </td>
                          <td className="px-3 py-2 font-semibold text-emerald-700 dark:text-emerald-400">
                            {String(prod.quantityMt || prod.quantity || prod.qty || prod.bags || '—')}
                          </td>
                          <td className="px-3 py-2 font-semibold text-slate-800 dark:text-slate-200">
                            {String(prod.value ?? prod.stockValue ?? prod.estimatedValue ?? prod.rate ?? '—')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {(() => {
                  const remarksLines = productsList
                    .flatMap((prod) => String(prod.remarks ?? prod.remark ?? '').split('\n'))
                    .map((line) => line.trim())
                    .filter(Boolean);
                  if (remarksLines.length === 0) return null;
                  return (
                    <div className="border-t border-slate-200 px-4 py-3 text-xs dark:border-slate-800">
                      <span className="font-bold text-slate-700 dark:text-slate-300">
                        {t('Remarks:', 'రిమార్కులు:')}
                      </span>
                      {remarksLines.map((line, i) => (
                        <p key={i} className="mt-1 whitespace-pre-wrap text-slate-600 dark:text-slate-300">
                          {line}
                        </p>
                      ))}
                    </div>
                  );
                })()}
              </div>
            );
          })()}

          {/* Grouped Form Field Breakdown */}
          {(() => {
            const d = (record.details || {}) as Record<string, unknown>;
            const excludedKeys = new Set([
              'id', 'products', 'items', 'stock_details', 'savedAt', 'issuedAt', 'createdAt', 'updatedAt',
              'observations', 'remarks', 'reason', 'contravention_details', 'irregularities_observed',
              'action_taken', 'entityName', 'referenceNumber', 'recordDate', 'synced',
              'dealerName', 'firmName', 'partyName',
              'manualDealerManufacturerImporterName',
              'nameOfDealer', 'dealerFirmName',
              'labStatus', 'labReportRef', 'dispatchedAt', 'reportReceivedAt', 'failureFinding',
              'sampleProducts', 'covering_letter_json', 'payload_json',
              '__canonical_sha256', 'canonical_sha256', 'canonicalSha256',
              'issuedPdfSha256', 'issued_pdf_sha256', 'pdfHash', 'pdf_hash',
              'productName', 'product_name', 'recordType', 'record_type', 'commodity', 'place',
              'ptlNameMode'
            ]);
            const flattenKeys = new Set(['form', 'data', 'payload']);

            const isSampleRecord = record.category === 'sample';
            const isPesticideRecord = record.commodity === 'pesticide';
            const isSeedRecord = record.commodity === 'seed';
            const isFertilizerRecord = record.commodity === 'fertilizer';
            const COMP_FLAG_RE = /^(compositionDisplayFlags|microNutrientCheckboxes|waterSolubleCheckboxes)$/i;
            const COMP_VALUE_RE = /^(composition.+|micro(?:Zn|Cu|S|Mn|Mg|B|Fe|Mo|Cl|Ni|Si|Co|Cd|Zn_EDTA|Fe_EDTA|Mn_EDTA)|waterSoluble(?!TypeGrade|Checkboxes).+)$/i;
            const readRawDetail = (k: string): string => {
              if (d[k] !== undefined && d[k] !== null && String(d[k]).trim() !== '') return String(d[k]).trim();
              for (const fk of flattenKeys) {
                const nested = d[fk];
                if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
                  const nv = (nested as Record<string, unknown>)[k];
                  if (nv !== undefined && nv !== null && String(nv).trim() !== '') return String(nv).trim();
                }
              }
              return '';
            };
            const fertCategory = isFertilizerRecord ? readRawDetail('fertilizerCategory') : '';
            const activeCompFlagsRaw = isFertilizerRecord
              ? fertCategory === 'Water Soluble Fertilizers'
                ? readRawDetail('waterSolubleCheckboxes')
                : fertCategory === 'Micro Nutrient Fertilizers'
                  ? readRawDetail('microNutrientCheckboxes')
                  : readRawDetail('compositionDisplayFlags')
              : '';
            const activeCompFlags = new Set(
              activeCompFlagsRaw
                .split(',')
                .map((s) => s.trim().toLowerCase())
                .filter(Boolean)
            );
            const stripNutrientKey = (rawKey: string) =>
              rawKey
                .replace(/^composition/i, '')
                .replace(/^micro/i, '')
                .replace(/^waterSoluble/i, '')
                .trim();
            const formatNutrientLabel = (rawKey: string) => {
              const stripped = stripNutrientKey(rawKey);
              if (!stripped) return rawKey;
              const parts = stripped.split('_');
              if (parts.length === 1) return parts[0];
              if (parts[1] === 'EDTA') return `${parts[0]}-EDTA`;
              return `${parts[0]}(${parts.slice(1).join(' ')})`;
            };
            const compositionParts: string[] = [];
            const seenNormalizedKeys = new Set<string>();
            const flatEntriesAll: [string, unknown][] = [];
            const pushEntry = (key: string, val: unknown) => {
              if (excludedKeys.has(key) || val === '' || val === null || val === undefined) return;
              if (/manually_?edited$/i.test(key)) return;
              if (isSampleRecord && /^(memo_?number|memo_?no|memo_?date|dao_?memo_?number|dao_?memo_?date|letter_?number|letter_?no|letter_?date|authority_?type|financial_?year)$/i.test(key)) return;
              if (isPesticideRecord && /^(cda_?code|sample_?code)$/i.test(key)) return;
              if (isSeedRecord && (/^(seed_?name|batch_?no|batch_?number|sample_?code|place|place_?of_?collection|collection_?place|collection_?date)$/i.test(key) || (/quantity/i.test(key) && !/^(quantity_?drawn|quantity_?in_?lot)$/i.test(key)))) return;
              if (isFertilizerRecord && /^(batch_?details|sample_?code|name_?grade|fertilizer_?type_?grade|inspector_?name_?address|forward_?report_?address)$/i.test(key)) return;
              if (isFertilizerRecord && COMP_FLAG_RE.test(key)) return;
              if (isFertilizerRecord && (key === 'composition' || COMP_VALUE_RE.test(key))) {
                const strVal = String(val).trim();
                if (strVal && strVal !== '0' && strVal !== '0%' && strVal !== 'false') {
                  if (key === 'composition') {
                    compositionParts.push(strVal);
                  } else {
                    const isMicroKey = /^micro/i.test(key);
                    if (fertCategory === 'Micro Nutrient Fertilizers' && !isMicroKey) return;
                    if (fertCategory && fertCategory !== 'Micro Nutrient Fertilizers' && isMicroKey) return;
                    const nutrientId = stripNutrientKey(key).toLowerCase();
                    if (activeCompFlags.size > 0 && !activeCompFlags.has(nutrientId)) return;
                    compositionParts.push(`${formatNutrientLabel(key)}: ${strVal}`);
                  }
                }
                return;
              }
              if (typeof val === 'object') {
                if (!Array.isArray(val)) return;
                if (val.some((v) => v !== null && typeof v === 'object')) return;
              }
              const normKey = key
                .toLowerCase()
                .replace(/[^a-z0-9]/g, '')
                .replace(/number$/, 'no')
                .replace(/^dateof(.+)$/, '$1date');
              if (seenNormalizedKeys.has(normKey)) return;
              seenNormalizedKeys.add(normKey);
              flatEntriesAll.push([key, val]);
            };
            for (const [key, val] of Object.entries(d)) {
              if (flattenKeys.has(key) && val && typeof val === 'object' && !Array.isArray(val)) {
                for (const [nk, nv] of Object.entries(val as Record<string, unknown>)) pushEntry(nk, nv);
              } else {
                pushEntry(key, val);
              }
            }
            if (isFertilizerRecord && compositionParts.length > 0) {
              const compRank = (part: string) => {
                if (/^(?:N(?::|\()|NO3|NH4|NH2)/i.test(part)) return 0;
                if (/^(?:P(?::|\()|P2O5)/i.test(part)) return 1;
                if (/^(?:K(?::|\()|K2O)/i.test(part)) return 2;
                return 3;
              };
              const orderedComposition = Array.from(new Set(compositionParts))
                .map((p, i) => ({ p, i }))
                .sort((a, b) => compRank(a.p) - compRank(b.p) || a.i - b.i)
                .map((x) => x.p);
              flatEntriesAll.push(['composition', orderedComposition.join(', ')]);
            }

            const shownLicenceKey = findRecordLicence(d)?.key?.toLowerCase() ?? null;
            const isOrderRecord = record.category === 'order';
            const isRevocationRecord = isOrderRecord && String(record.subType || '').toLowerCase().includes('revoc');
            const shownNoticeKey = isRevocationRecord
              ? (findRecordNoticeNo(d)?.key?.toLowerCase() ?? null)
              : null;
            const noticeEntry = shownNoticeKey
              ? (flatEntriesAll.find(([key]) => key.toLowerCase() === shownNoticeKey) ?? null)
              : null;
            const ORDER_DATE_KEY_RE = /^(order_?date|notice_?date|revoke_?date|seizure_?date|document_?date|issued_?on|date)$/i;
            const STOP_DAYS_KEY_RE = /stop.*days?|stoppage.*days?|detention.*days?/i;
            let stopDaysEntry: [string, unknown] | null = null;
            const QUALIFICATION_KEY_RE = /^(?:officer_?|inspector_?|manual_?)?qualification$/i;
            const HRMS_ID_KEY_RE = /^(?:officer_?|inspector_?|manual_?)?hrms_?id$/i;
            const PESTICIDE_DRAWN_DATE_KEY_RE = /^sample_?drawn_?(?:date|day|month|year)$/i;
            let flatEntries = flatEntriesAll.filter(
              ([key]) =>
                !RECORD_ADDRESS_KEY_RE.test(key) &&
                !QUALIFICATION_KEY_RE.test(key) &&
                !HRMS_ID_KEY_RE.test(key) &&
                !(isPesticideRecord && PESTICIDE_DRAWN_DATE_KEY_RE.test(key)) &&
                key.toLowerCase() !== shownLicenceKey &&
                key.toLowerCase() !== shownNoticeKey
            );
            if (isOrderRecord) {
              const stopIdx = flatEntries.findIndex(([key]) => STOP_DAYS_KEY_RE.test(key));
              if (stopIdx !== -1) {
                stopDaysEntry = flatEntries[stopIdx];
                flatEntries = flatEntries.filter((_, i) => i !== stopIdx);
              }
              flatEntries = flatEntries.filter(([key]) => !ORDER_DATE_KEY_RE.test(key));
            }
            const INVOICE_NO_KEY_RE = /^invoice_?(?:no|number)$/i;
            const INVOICE_DATE_KEY_RE = /^invoice_?(?:date|dt)$/i;
            const invNoIdx = flatEntries.findIndex(([key]) => INVOICE_NO_KEY_RE.test(key));
            const invDateIdx = flatEntries.findIndex(([key]) => INVOICE_DATE_KEY_RE.test(key));
            if (invNoIdx !== -1 && invDateIdx !== -1) {
              const noEntry = flatEntries[invNoIdx];
              const dateEntry = flatEntries[invDateIdx];
              flatEntries = flatEntries.filter((_, i) => i !== invNoIdx && i !== invDateIdx);
              flatEntries.splice(Math.min(invNoIdx, invDateIdx), 0, noEntry, dateEntry);
            }
            if (flatEntries.length === 0 && !stopDaysEntry) return null;

            const labOrEnforcementGroup = getLabOrEnforcementGroupTitle(record);
            const isInspectionRecord = record.category === 'inspection';
            const GROUP_DEFS: { title: string; te: string; pattern: RegExp }[] = [
              ...(isOrderRecord
                ? []
                : [{
                    title: 'Sample / Product Details',
                    te: 'నమూనా / ఉత్పత్తి వివరాలు',
                    pattern: /^(?:no|.*(?:sample|sampling|batch|lot|code|serial|product|fertiliz|pesticide|insecticide|seed|crop|variety|trade|technical|activeingredient|formulation|composition|micronutrient|watersoluble|physical.*condition|physicalcondition|quantity|grade|stock|commodity|schedule|specification|invoice|memo|order|notice|seizure|stop|mrp|price|bag|packet|expiry|manufactur|regist|drawn|collection|source|supply|pack)).*$/i,
                  }]),
              ...(isInspectionRecord
                ? []
                : [{
                    title: labOrEnforcementGroup.title,
                    te: labOrEnforcementGroup.te,
                    pattern: /inspection|visit|sign|status|observ|finding|result|test|lab|report|dispatch|receiv|issue|deadline|enclosure|violation|clause|section|act/i,
                  }]),
              ...(!(isPesticideRecord || isSeedRecord || isFertilizerRecord) || isInspectionRecord
                ? [{
                    title: 'Other Details',
                    te: 'ఇతర వివరాలు',
                    pattern: /.*/,
                  }]
                : []),
              {
                title: 'Officer Details',
                te: 'అధికారి వివరాలు',
                pattern: /officer|inspector|designation|hrms|pincode|pin_?code|\bpin\b|mandal|district|division|place|location|premises|office|zone|region|village|street|road|door/i,
              },
            ];

            const grouped = GROUP_DEFS.map((g) => ({
              ...g,
              entries: [] as [string, unknown][],
            }));
            const MATCH_PRIORITY = ['Officer Details', 'Sample / Product Details', labOrEnforcementGroup.title, 'Other Details'];
            for (const entry of flatEntries) {
              const [key] = entry;
              const group = MATCH_PRIORITY
                .map((title) => grouped.find((g) => g.title === title))
                .find((g) => g && g.pattern.test(key));
              if (group) group.entries.push(entry);
            }

            const ENTRY_PRIORITY: RegExp[] = [
              /serial/i,
              /^no$/i,
              /fertiliz.*categor|fertiliser.*categor/i,
              /^crop$|seed.*name|crop.*name|product.*name|fertiliz.*name|fertiliser.*name|trade.*name|insecticide.*name|pesticide.*name|name.*(seed|crop|product)/i,
              /variety/i,
              /technical.*name|technicalname/i,
              /active.*ingredient|activeingredient/i,
              /formulation/i,
              /composition|micronutrient.*checkbox|watersoluble.*checkbox/i,
              /batch|lot/i,
              /packing.*date|date.*packing/i,
              /quantity/i,
              /code/i,
              /manufacture.*date|manufacturedate|date.*manufacture/i,
              /expir/i,
              /sampling.*date|date.*sampling/i,
              /manufactured.*by|manufacturedby|manufacture.*by/i,
              /manufactur.*licen/i,
            ];
            const OFFICER_PRIORITY: RegExp[] = [
              /officer.*name|inspector.*name/i,
              /designation/i,
              /hrms/i,
              /mandal/i,
              /division/i,
              /district/i,
              /pincode|pin_?code|\bpin\b/i,
            ];
            const rankOf = (key: string, priorityList: RegExp[]) => {
              const idx = priorityList.findIndex((p) => p.test(key));
              return idx === -1 ? priorityList.length : idx;
            };
            for (const g of grouped) {
              const priorityList = g.title === 'Officer Details' ? OFFICER_PRIORITY : ENTRY_PRIORITY;
              g.entries = g.entries
                .map((e, i) => ({ e, i }))
                .sort((a, b) => rankOf(a.e[0], priorityList) - rankOf(b.e[0], priorityList) || a.i - b.i)
                .map((x) => x.e);
            }

            if (noticeEntry || stopDaysEntry) {
              const enforcementGroup = grouped.find((g) => g.title === labOrEnforcementGroup.title);
              if (enforcementGroup) {
                const injected: [string, unknown][] = (
                  [noticeEntry, stopDaysEntry].filter(Boolean) as [string, unknown][]
                ).map((entry): [string, unknown] =>
                  entry === noticeEntry ? ['stopSaleNoticeNo', entry[1]] : entry
                );
                enforcementGroup.entries.unshift(...injected);
              }
            }

            const LABEL_OVERRIDES: Record<string, string> = {
              manufacturingLicenseNumber: 'Mfg License No',
              manufacturing_license_number: 'Mfg License No',
            };
            const humanize = (key: string) =>
              LABEL_OVERRIDES[key] ??
              key
                .replace(/([A-Z])/g, ' $1')
                .replace(/_/g, ' ')
                .replace(/^./, (s) => s.toUpperCase());

            const renderValue = (val: unknown) => {
              if (typeof val === 'boolean') return val ? t('Yes', 'అవును') : t('No', 'కాదు');
              if (Array.isArray(val)) {
                return val.every((v) => typeof v !== 'object')
                  ? val.map((v) => String(v)).join(', ')
                  : JSON.stringify(val);
              }
              return String(val);
            };

            const sections = grouped.filter((g) => g.entries.length > 0);

            return (
              <div className="space-y-3">
                {sections.map((section) => (
                  <div key={section.title} className="rounded-xl bg-slate-50 dark:bg-slate-800/40 p-4 text-xs">
                    <h4 className="font-bold text-slate-700 dark:text-slate-300 border-b border-slate-200/60 dark:border-slate-700/60 pb-1.5 mb-2">
                      {t(section.title, section.te)}
                    </h4>
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {section.entries.map(([key, val]) => {
                        const renderedVal = renderValue(val);
                        return (
                          <div key={key} className="flex flex-col">
                            <span className="text-[11px] font-medium text-slate-400">{humanize(key)}</span>
                            <span className="font-semibold text-slate-700 dark:text-slate-200 break-words" title={renderedVal}>
                              {renderedVal}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>

        {/* Modal Footer Actions */}
        <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800 print:hidden">
          <button
            type="button"
            onClick={() => {
              document.body.classList.add('printing-record-summary');
              window.addEventListener('afterprint', () => {
                document.body.classList.remove('printing-record-summary');
              }, { once: true });
              try {
                window.print();
              } catch {
                document.body.classList.remove('printing-record-summary');
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Printer className="h-4 w-4" />
            <span>{t('Print Summary', 'ప్రింట్ చేయండి')}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
          >
            {t('Close', 'మూసివేయి')}
          </button>
        </div>
      </div>
    </div>
  );
}
