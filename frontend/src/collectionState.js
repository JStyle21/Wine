import { isEventProduct } from './pendingOrders';

export function isOutOfStockProduct(product) {
  return Boolean(product.bought && product.pickupStatus && !isEventProduct(product) && (product.stock == null || product.stock === 0));
}

export function getInactiveReason(product, today) {
  if (isEventProduct(product)) {
    const now = new Date();
    const currentDay = today || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    return product.eventCompleted || (product.eventDate && product.eventDate < currentDay) ? 'האירוע התקיים' : '';
  }
  return isOutOfStockProduct(product) ? 'לא במלאי' : '';
}
