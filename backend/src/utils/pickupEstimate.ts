export interface PickupEstimate {
  start: string;
  end: string;
  basisDate: string;
  basis: 'project' | 'purchase';
}

function dateOnly(value: unknown): string | undefined {
  if (value instanceof Date && Number.isNaN(value.getTime())) return;
  const text = value instanceof Date ? value.toISOString() : String(value || '');
  const day = text.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
  const parsed = new Date(`${day}T00:00:00Z`);
  if (!Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === day) return day;
}

export function isValidDateOnly(value: unknown): boolean {
  return typeof value === 'string' && dateOnly(value) === value;
}

function addMonths(day: string, months: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(date.getUTCDate(), lastDay));
  return target.toISOString().slice(0, 10);
}

export function estimatePickup(product: {
  name?: string;
  type?: string;
  bought?: boolean;
  pickupStatus?: boolean;
  dateOfPurchase?: unknown;
  importMetadata?: { projectDate?: string };
}): PickupEstimate | undefined {
  if (!product.bought || product.pickupStatus) return;
  if (/^(event|workshop)$/i.test(product.type || '') ||
      /(?:סדנ[הת]|פסטיבל|כרטיס(?:ים)?|אירוע|\bworkshop\b|\bfestival\b|\bticket\b)/i.test(product.name || '')) return;
  const basisDate = dateOnly(product.dateOfPurchase);
  if (!basisDate) return;
  return {
    start: addMonths(basisDate, 2),
    end: addMonths(basisDate, 3),
    basisDate,
    basis: 'purchase',
  };
}
