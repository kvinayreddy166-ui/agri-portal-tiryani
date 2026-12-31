import { FormDownload } from '../../../shared/types/database';

export type PublicFormSubGroup = 'sampling' | 'enforcement' | 'reference';

export interface PublicFormGroupMeta {
  id: PublicFormSubGroup;
  label: string;
  telugu: string;
  badge: string;
  badgeTelugu: string;
  description: string;
  descriptionTelugu: string;
}

export const PUBLIC_FORM_SUBGROUPS: Record<PublicFormSubGroup, PublicFormGroupMeta> = {
  sampling: {
    id: 'sampling',
    label: 'Statutory & Sampling Forms',
    telugu: 'నమూనా సేకరణ & చట్టబద్ధ ఫారాలు',
    badge: 'Sampling Form',
    badgeTelugu: 'శాంప్లింగ్ ఫారం',
    description: 'Sampling memorandums, proformas and testing request forms',
    descriptionTelugu: 'నమూనా డ్రాయింగ్ ప్రొఫార్మాలు, మెమోరాండమ్లు మరియు పరీక్ష అభ్యర్థనలు',
  },
  enforcement: {
    id: 'enforcement',
    label: 'Inspection, Stop-Sale & Seizure Orders',
    telugu: 'తనిఖీ, స్టాప్-సేల్ & జబ్తు ఉత్తర్వులు',
    badge: 'Enforcement Order',
    badgeTelugu: 'ఎన్ఫోర్స్‌మెంట్ ఉత్తర్వు',
    description: 'Stop sale orders, seizure memos, panchanama, and revocations',
    descriptionTelugu: 'స్టాప్-సేల్ ఆర్డర్లు, జబ్తు మెమోలు, పంచనామా మరియు ఉపసంహరణలు',
  },
  reference: {
    id: 'reference',
    label: 'Acts, Rules & Reference Material',
    telugu: 'చట్టాలు, నిబంధనలు & మార్గదర్శకాలు',
    badge: 'Acts & Reference',
    badgeTelugu: 'చట్టం / మార్గదర్శకం',
    description: 'Acts, official statutory rules, procedure manuals, and lists',
    descriptionTelugu: 'శాసన చట్టాలు, అధికారిక నిబంధనలు, విధాన మార్గదర్శకాలు మరియు జాబితాలు',
  },
};

export function classifyPublicForm(form: FormDownload): PublicFormSubGroup {
  const text = `${form.title || ''} ${form.label || ''} ${form.description || ''}`.toLowerCase();

  // 1. Enforcement (Stop-Sale, Seizure, Panchanama, Custody, Revocation, Chargesheet)
  // Checked first so orders mentioning an Act ("Stop Sale Order under Insecticides Act") stay under Enforcement.
  if (
    text.includes('stop sale') ||
    text.includes('stop-sale') ||
    text.includes('seizure') ||
    text.includes('seized') ||
    text.includes('panchanama') ||
    text.includes('panchanam') ||
    text.includes('chargesheet') ||
    text.includes('charge-sheet') ||
    text.includes('charge sheet') ||
    text.includes('annexure -a') ||
    text.includes('annexure-a') ||
    text.includes('annexure - a') ||
    text.includes('annexure i(') ||
    text.includes('annexure- i') ||
    text.includes('annexure-i(') ||
    text.includes('annexure ii') ||
    text.includes('annexure-ii') ||
    text.includes('form – iii') ||
    text.includes('form iii') ||
    text.includes('form-iii') ||
    text.includes('form iv') ||
    text.includes('form-iv') ||
    text.includes('form va') ||
    text.includes('form-va') ||
    text.includes('form v-b') ||
    text.includes('form vb') ||
    text.includes('form-vb') ||
    text.includes('custody') ||
    text.includes('revocation')
  ) {
    return 'enforcement';
  }

  // 2. Acts, Rules, Reference & Technical Manuals
  if (
    text.includes('act ') ||
    text.includes('act,') ||
    text.includes('act 19') ||
    text.includes('rules 19') ||
    text.includes('rules,') ||
    text.includes('control order') ||
    text.includes('(control) order') ||
    text.includes('order, 19') ||
    text.includes('order 19') ||
    text.includes('quarantine order') ||
    text.includes('handbook') ||
    text.includes('salient features') ||
    text.includes('drawal procedure') ||
    text.includes('sampling procedure') ||
    text.includes('procedure manual') ||
    text.includes('standard operating procedure') ||
    text.includes('sop') ||
    text.includes('procedure') ||
    text.includes('banned') ||
    text.includes('restricted') ||
    text.includes('major use') ||
    text.includes('registered pesticide') ||
    text.includes('formulations') ||
    text.includes('guidelines') ||
    text.includes('follow up actions') ||
    text.includes('desert locust') ||
    text.includes('public health') ||
    text.includes('house hold') ||
    text.includes('household') ||
    text.includes('rodenticide') ||
    text.includes('biostimulant')
  ) {
    return 'reference';
  }

  // 3. Default: Statutory & Sampling Forms
  return 'sampling';
}

export function getPublicFormWorkflowRank(form: FormDownload): number {
  const text = `${form.title || ''} ${form.label || ''}`.toLowerCase();
  const subGroup = classifyPublicForm(form);

  if (subGroup === 'sampling') {
    if (text === 'form i' || text.startsWith('form i ') || text.includes('form i(') || text.includes('form 1(') || text === 'form 1') return 10;
    if (
      (text === 'form ii' || text.startsWith('form ii ') || text.includes('form ii(') || text.includes('form 2')) &&
      !text.includes('iii')
    ) return 20;
    if (
      text.includes('form v(') ||
      text === 'form v' ||
      (text.includes('form v') &&
        !text.includes('vi') &&
        !text.includes('viii') &&
        !text.includes('va') &&
        !text.includes('vb'))
    ) return 30;
    if (text.includes('form vi') && !text.includes('viii')) return 40;
    if (text.includes('form viii')) return 50;
    if (text.includes('form j')) return 60;
    if (text.includes('form k')) return 70;
    if (text.includes('form p')) return 80;
    if (text.includes('covering letter')) return 90;
    if (text.includes('information slip') || text.includes('docket sheet')) return 100;
    if (text.includes('pesticide forms') || text.includes('pesticide pdf forms')) return 110;
    return 150;
  }

  if (subGroup === 'enforcement') {
    // Stop Sale orders first, immediately followed by their revocations
    if (
      text.includes('annexure -a(') ||
      text.includes('annexure-a(') ||
      text.includes('form – iii') ||
      text.includes('form iii') ||
      text.includes('form va') ||
      (text.includes('stop sale') && !text.includes('revocation'))
    ) return 210;
    if (
      text.includes('stop sale revocation') ||
      text.includes('revocation of stop sale') ||
      text.includes('annexure- i') ||
      text.includes('annexure i(')
    ) return 220;

    // Seizure memos next, followed immediately by custody bond, panchanama, and seizure revocation
    if (
      text.includes('annexure-aa') ||
      text.includes('annexure - aa') ||
      text.includes('form iv(') ||
      text.includes('form v-b') ||
      text.includes('form vb') ||
      (text.includes('seizure') && !text.includes('revocation') && !text.includes('panchanama') && !text.includes('custody'))
    ) return 230;
    if (text.includes('custody') || text.includes('bond')) return 240;
    if (text.includes('panchanama') || text.includes('panchanam')) return 250;
    if (text.includes('annexure ii') || text.includes('revocation of seizure') || (text.includes('revocation') && text.includes('seiz'))) return 260;

    if (text.includes('chargesheet') || text.includes('charge sheet')) return 270;
    return 290;
  }

  if (subGroup === 'reference') {
    if (text.includes('act 19') || text.includes('act,') || text.includes('act ')) return 310;
    if (text.includes('rules 19') || text.includes('rules,') || text.includes('rules ')) return 320;
    if (text.includes('control order') || text.includes('quarantine order') || text.includes('salient features') || text.includes('follow up')) return 330;
    if (text.includes('handbook') || text.includes('drawal procedure') || text.includes('sampling procedure') || text.includes('procedure') || text.includes('sop')) return 340;
    if (text.includes('banned') || text.includes('restricted')) return 350;
    if (text.includes('registered pesticide') || text.includes('formulations')) return 360;
    if (text.includes('desert locust')) return 362;
    if (text.includes('public health') || text.includes('household') || text.includes('house hold') || text.includes('rodenticide')) return 364;
    if (text.includes('biostimulant')) return 366;
    if (text.includes('major use of insecticides')) return 370;
    if (text.includes('major use of fungicides')) return 372;
    if (text.includes('major use of herbicides')) return 374;
    if (text.includes('major use of bio-insecticides')) return 376;
    if (text.includes('major use of pgrs')) return 378;
    return 390;
  }

  return 500;
}

export function comparePublicForms(a: FormDownload, b: FormDownload): number {
  const gA = classifyPublicForm(a);
  const gB = classifyPublicForm(b);
  const groupOrder: Record<PublicFormSubGroup, number> = { sampling: 1, enforcement: 2, reference: 3 };
  if (groupOrder[gA] !== groupOrder[gB]) {
    return groupOrder[gA] - groupOrder[gB];
  }
  const rankDiff = getPublicFormWorkflowRank(a) - getPublicFormWorkflowRank(b);
  if (rankDiff !== 0) return rankDiff;
  return (a.title || a.label || '').localeCompare(b.title || b.label || '');
}
