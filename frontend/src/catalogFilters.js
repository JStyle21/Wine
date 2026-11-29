import { USER_FILTER_OPTIONS } from './constants';

export function compactProduct(product) {
  if (!Object.prototype.hasOwnProperty.call(product, 'picture')) return product;
  const { picture, ...rest } = product;
  const value = typeof picture === 'string' ? picture : '';
  return { ...rest, hasPicture: Boolean(value), pictureSignature: `${value.length}:${value.slice(-64)}` };
}

const normalizeSearch = value => value.normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function similarWord(query, word) {
  if (query === word) return true;
  const limit = query.length >= 8 ? 2 : 1;
  if (query.length < 4 || query.length > 64 || word.length > 64 || /\d/.test(query) || Math.abs(query.length - word.length) > limit) return false;
  const rows = Array.from({ length: query.length + 1 }, (_, i) => [i]);
  rows[0] = Array.from({ length: word.length + 1 }, (_, j) => j);
  for (let i = 1; i <= query.length; i += 1) {
    for (let j = 1; j <= word.length; j += 1) {
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (query[i - 1] === word[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && query[i - 1] === word[j - 2] && query[i - 2] === word[j - 1]) {
        rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
      }
    }
  }
  return rows[query.length][word.length] <= limit;
}

export function selectedFilterValues(value) {
  return Array.isArray(value) ? value : value ? [value] : [];
}

export function filterAndSortProducts(products, filters) {
  const search = normalizeSearch(filters.search || '');
  const searchTokens = search.split(' ');
  const exactMatches = new Set();
  const types = selectedFilterValues(filters.type);
  const countries = selectedFilterValues(filters.country);
  const preferences = [['fav', 'liked'], ['interested', 'interested']].filter(([key]) => filters[key]);
  const flags = [['purchased', 'bought'], ['reviewed', 'reviewed']];
  const result = products.filter(product => {
    const inStock = typeof product.stock === 'number' && product.stock > 0;
    if (filters.inStock && inStock !== (filters.inStock === 'true')) return false;
    if (search) {
      const wineNames = (product.wineIdentityAliases || []).map(name => name.replace(/\b(?:18|19|20)\d{2}\b/g, ''));
      const values = [product.name, ...(product.aliases || []), ...wineNames, product.description, product.vintageYear == null ? '' : String(product.vintageYear), ...(product.grapeType || []), ...(product.tags || [])];
      const text = values.filter(value => typeof value === 'string').map(normalizeSearch).join(' ');
      if (searchTokens.every(token => text.includes(token))) exactMatches.add(product);
      else {
        const words = text.split(' ');
        if (!searchTokens.every(token => text.includes(token) || words.some(word => similarWord(token, word)))) return false;
      }
    }
    const type = product.nonAlcoholic ? 'Other' : product.type;
    if (types.length && !types.includes(type)) return false;
    if (product.nonAlcoholic && ((countries.length > 0 && !types.includes('Other')) || filters.wineType)) return false;
    if (countries.length && !countries.includes(product.country)) return false;
    if (filters.wineType && (type !== 'Wine' || product.wineType !== filters.wineType)) return false;
    if (filters.tags && !(product.tags || []).includes(filters.tags)) return false;
    if (preferences.length && !preferences.some(([key, field]) => (key !== 'interested' || !product.bought) && Boolean(product[field]) === (filters[key] === 'true'))) return false;
    return flags.every(([filter, field]) => !filters[filter] || Boolean(product[field]) === (filters[filter] === 'true'));
  });

  const field = filters.sortBy || 'createdAt';
  const direction = filters.order === 'desc' ? -1 : 1;
  result.sort((a, b) => {
    if (search && exactMatches.has(a) !== exactMatches.has(b)) return exactMatches.has(a) ? -1 : 1;
    const left = a[field] ?? null;
    const right = b[field] ?? null;
    if (left === right) return 0;
    if (left === null) return -direction;
    if (right === null) return direction;
    return (left < right ? -1 : 1) * direction;
  });
  return result;
}

export function countryOptionsForType(options = [], type = '') {
  const types = selectedFilterValues(type);
  return [...new Set(options.filter(option => (
    (types.includes('Other') || !option.nonAlcoholic) && (!types.length || types.includes(option.nonAlcoholic ? 'Other' : option.type))
  )).map(option => option.country).filter(country => typeof country === 'string' && country.trim()))];
}

export function userDataFilters(selected) {
  const result = { fav: '', interested: '', reviewed: '', purchased: '' };
  if (selected.includes('all')) return result;
  for (const id of selected) {
    const option = USER_FILTER_OPTIONS.find(item => item.id === id);
    if (option) result[option.field] = option.value;
  }
  return result;
}
