const EVENT_NAME = /(?:סדנ|פסטיבל|כרטיס|אירוע|מסיב|\bworkshop\b|\bfestival\b|\bticket\b|\bparty\b|\bevent\b)/i;

export function isEventProduct(product) {
  if (/^(event|workshop)$/i.test(product.type || '')) return true;
  return product.type === 'Other' && EVENT_NAME.test(product.name || '');
}

export function formatOrderDate(value) {
  const text = String(value || '');
  if (/^\d{4}-\d{2}-\d{2}T/.test(text)) {
    const timestamp = new Date(text);
    if (!Number.isNaN(timestamp.getTime())) {
      const day = String(timestamp.getDate()).padStart(2, '0');
      const month = String(timestamp.getMonth() + 1).padStart(2, '0');
      return `${day}.${month}.${String(timestamp.getFullYear()).slice(-2)}`;
    }
  }
  const date = text.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? `${date.slice(8, 10)}.${date.slice(5, 7)}.${date.slice(2, 4)}`
    : '';
}

function localDay(today) {
  const now = new Date();
  return today || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function supersededEstimate(product, status, today) {
  return Boolean(status && !product.estimatedPickupDate && !product.pickupRange && product.pickupEstimate?.end < localDay(today));
}

export function pickupEstimateText(product, { hideCalculated = false, orderStatus = product.importMetadata?.orderStatus, today } = {}) {
  if (product.estimatedPickupDate) {
    const date = formatOrderDate(product.estimatedPickupDate);
    if (date) return `צפי איסוף שהוזן: ${date}`;
  }
  if (product.pickupRange) {
    return product.pickupRange.startsWith('צפי') ? product.pickupRange : `צפי איסוף: ${product.pickupRange}`;
  }
  const { start, end } = product.pickupEstimate || {};
  if (!hideCalculated && orderStatus !== 'מוכן לאיסוף' && !supersededEstimate(product, orderStatus, today) && start && end) {
    return `צפי משוער (\u20662–3\u2069 חודשים): \u2066${formatOrderDate(start)} – ${formatOrderDate(end)}\u2069`;
  }
  return '';
}

export function orderPickupEstimateText(order, today) {
  const estimates = order.items.map(({ product }) => pickupEstimateText(product, {
    hideCalculated: order.status?.text === 'מוכן לאיסוף',
    orderStatus: order.status?.text,
    today,
  }));
  return estimates[0] && estimates.every(text => text === estimates[0]) ? estimates[0] : '';
}

export function getPickupSchedule(orders, today) {
  const currentDay = localDay(today);
  const dateOnly = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value ? value : '';
  const entries = [];
  for (const order of orders) {
    const groups = new Map();
    for (const { product, event } of order.items) {
      if (event || isEventProduct(product)) continue;
      let start = '';
      let end = '';
      let source = 'unknown';
      const ready = order.status?.text === 'מוכן לאיסוף';
      if (ready) source = 'ready';
      else if (product.estimatedPickupDate) {
        start = dateOnly(product.estimatedPickupDate);
        end = start;
        if (start) source = 'manual';
      } else if (product.pickupRange) source = 'range';
      else {
        start = dateOnly(product.pickupEstimate?.start);
        end = dateOnly(product.pickupEstimate?.end);
        if (start && end && end >= start) source = 'calculated';
        else { start = ''; end = ''; }
        if (source === 'calculated' && supersededEstimate(product, order.status?.text, currentDay)) {
          start = ''; end = ''; source = 'status';
        }
      }
      const state = ready ? 'ready' : source === 'status' ? 'waiting' : !start ? 'unknown' : end < currentDay ? 'overdue' : start <= currentDay ? 'current' : 'upcoming';
      const text = source === 'range' ? pickupEstimateText(product) : '';
      const key = `${source}:${start}:${end}:${text}`;
      if (!groups.has(key)) groups.set(key, { key: `${order.key}:${key}`, order, start, end, source, state, text, products: [] });
      groups.get(key).products.push(product);
    }
    entries.push(...groups.values());
  }
  const priority = { ready: 0, overdue: 1, current: 2, upcoming: 3, waiting: 4, unknown: 5 };
  entries.sort((a, b) => priority[a.state] - priority[b.state] || a.start.localeCompare(b.start) || a.order.key.localeCompare(b.order.key));
  const nearest = entries.find(entry => entry.state === 'upcoming')?.start;
  return entries.map(entry => ({ ...entry, nearest: Boolean(nearest && entry.state === 'upcoming' && entry.start === nearest) }));
}

function orderIdentity(product) {
  const id = product.importMetadata?.id || '';
  const bakbookim = id.match(/^takeout:bakbookim:(\d+)(?::|$)/);
  if (bakbookim) return { key: `bakbookim:${bakbookim[1]}`, number: bakbookim[1] };
  const headstart = id.match(/^takeout:headstart:([^:]+)(?::bottle:\d+)?$/);
  if (headstart) return { key: `headstart:${headstart[1]}`, number: headstart[1] };
  return { key: `product:${product._id}`, number: null };
}

export function getPendingOrders(products) {
  const groups = new Map();
  for (const product of products) {
    if (!product.bought || product.pickupStatus) continue;
    const meta = product.importMetadata || {};
    const event = isEventProduct(product);
    // Historical event records do not necessarily have a pickup state.
    // An event appears only when an outstanding order status was supplied.
    if (event && !meta.orderStatus) continue;

    const identity = orderIdentity(product);
    if (!groups.has(identity.key)) {
      groups.set(identity.key, { ...identity, items: [], status: null, date: '' });
    }
    const group = groups.get(identity.key);
    group.items.push({ product, event });
    const date = (product.dateOfPurchase || '').slice(0, 10);
    if (date > group.date) group.date = date;
    if (meta.orderStatus) {
      const updatedAt = meta.orderStatusUpdatedAt || '';
      if (!group.status || updatedAt > group.status.updatedAt) {
        group.status = { text: meta.orderStatus, updatedAt, source: meta.orderStatusSource || '' };
      }
    }
  }
  return [...groups.values()].sort((a, b) => b.date.localeCompare(a.date) || a.key.localeCompare(b.key));
}

export function pendingUnitCounts(orders) {
  const result = { physical: 0, event: 0, unknown: 0, unknownPhysical: 0 };
  for (const order of orders) {
    for (const item of order.items) {
      const quantity = item.product.quantityBought;
      if (!Number.isInteger(quantity) || quantity < 1) {
        result.unknown += 1;
        if (!item.event) result.unknownPhysical += 1;
      } else result[item.event ? 'event' : 'physical'] += quantity;
    }
  }
  return result;
}
