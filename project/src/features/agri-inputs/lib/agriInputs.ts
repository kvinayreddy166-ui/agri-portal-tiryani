export interface AgriInputProduct {
  id: number;
  name: string;
  /** 1 = Seeds, 2 = Fertilizers, 3 = Pesticides, 4 = Other */
  category: number;
  brand: string;
  company: string;
  pack: string;
  unit: string;
  gst: number;
  mrp: number;
}

export interface AgriInputCategory {
  id: number;
  label: string;
  labelTe: string;
}

export const AGCI_INPUT_CATEGORIES: AgriInputCategory[] = [
  { id: 0, label: 'All Inputs', labelTe: 'అన్ని ఇన్పుట్‌లు' },
  { id: 1, label: 'Seeds', labelTe: 'విత్తనాలు' },
  { id: 2, label: 'Fertilizers', labelTe: 'ఎరువులు' },
  { id: 3, label: 'Pesticides', labelTe: 'పురుగుమందులు' },
  { id: 4, label: 'Other', labelTe: 'ఇతర' },
];

export interface CompanyGroup {
  company: string;
  products: AgriInputProduct[];
}

export function filterAgriInputs(
  products: AgriInputProduct[],
  query: string,
  category: number
): AgriInputProduct[] {
  const q = query.trim().toLowerCase();
  return products.filter((p) => {
    if (category !== 0 && p.category !== category) return false;
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.brand.toLowerCase().includes(q) ||
      p.company.toLowerCase().includes(q)
    );
  });
}

export function groupByCompany(products: AgriInputProduct[]): CompanyGroup[] {
  const map = new Map<string, AgriInputProduct[]>();
  for (const p of products) {
    const list = map.get(p.company);
    if (list) list.push(p);
    else map.set(p.company, [p]);
  }
  return [...map.entries()]
    .map(([company, items]) => ({
      company,
      products: items.sort((a, b) => a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => a.company.localeCompare(b.company));
}

export function formatMrp(mrp: number): string {
  return mrp > 0 ? `₹${Math.round(mrp).toLocaleString('en-IN')}` : '—';
}
