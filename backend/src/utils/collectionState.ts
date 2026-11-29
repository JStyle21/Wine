const EVENT_NAME = /(?:סדנ|פסטיבל|כרטיס|אירוע|מסיב|\bworkshop\b|\bfestival\b|\bticket\b|\bparty\b|\bevent\b)/i;

export function isEventRecord(product: { type?: string; name?: string }): boolean {
  return /^(event|workshop)$/i.test(product.type || '') || (product.type === 'Other' && EVENT_NAME.test(product.name || ''));
}

export function shouldMarkTasted(product: { type?: string; name?: string; bought?: boolean; pickupStatus?: boolean; stock?: number | null; reviewed?: boolean }): boolean {
  return Boolean(product.bought && product.pickupStatus && !isEventRecord(product) && (product.stock == null || product.stock === 0) && !product.reviewed);
}
