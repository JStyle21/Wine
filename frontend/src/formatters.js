const wholeNumber = new Intl.NumberFormat('he-IL', { maximumFractionDigits: 0 });

export function formatWholeMoney(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  // Ignore summation noise at integer boundaries without changing stored amounts.
  const tolerance = Number.EPSILON * Math.abs(value) * 4;
  return `₪${wholeNumber.format(Math.ceil(value - tolerance))}`;
}
