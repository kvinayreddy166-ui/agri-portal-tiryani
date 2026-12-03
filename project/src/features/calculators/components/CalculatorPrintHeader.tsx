import React from 'react';
import { PortalLogo } from '../../../shared/components/ui/PortalLogo';
import { useLanguage } from '../../../shared/context/LanguageContext';

export function printCalculatorReport() {
  document.body.classList.add('printing-calculator-report');
  window.addEventListener(
    'afterprint',
    () => {
      document.body.classList.remove('printing-calculator-report');
    },
    { once: true }
  );
  try {
    window.print();
  } catch {
    document.body.classList.remove('printing-calculator-report');
  }
}

export function CalculatorPrintHeader({ title, titleTe }: { title: string; titleTe?: string }) {
  const { t } = useLanguage();
  const reportDate = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  return (
    <div className="hidden print:flex items-center justify-between border-b-2 border-emerald-700 pb-2.5 mb-3">
      <div className="flex items-center gap-2.5">
        <PortalLogo size="sm" />
        <div>
          <div className="text-sm font-black tracking-tight text-slate-900">AGRONIX</div>
          <div className="text-[10px] font-semibold text-emerald-700">
            {t(title, titleTe || title)}
          </div>
        </div>
      </div>
      <div className="text-right text-[10px] font-semibold text-slate-600">
        {t('Date', 'తేదీ')}: {reportDate}
      </div>
    </div>
  );
}
