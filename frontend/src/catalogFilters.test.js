import { compactProduct, filterAndSortProducts, countryOptionsForType, userDataFilters } from './catalogFilters';

test('old merged names find the canonical item and its personal markings', () => {
  const canonical = { _id: 'canonical', name: 'Estate Reserve', aliases: ['Old winery spelling'], liked: true, bought: true, reviewed: true, stock: 2 };
  expect(filterAndSortProducts([canonical], { search: 'old winery spelling' })).toEqual([canonical]);
});

test('filters positive recorded stock and can show all or missing stock', () => {
  const bottles = [
    { _id: 'stocked', stock: 2 },
    { _id: 'empty', stock: 0 },
    { _id: 'unknown' },
    { _id: 'null', stock: null },
  ];
  expect(filterAndSortProducts(bottles, { inStock: 'true' }).map(item => item._id)).toEqual(['stocked']);
  expect(filterAndSortProducts(bottles, { inStock: '' })).toEqual(bottles);
  expect(filterAndSortProducts(bottles, { inStock: 'false' }).map(item => item._id)).toEqual(['empty', 'unknown', 'null']);
  expect(filterAndSortProducts([{ name: 'Syrah', stock: 1 }, { name: 'Other', stock: 1 }, { name: 'Syrah', stock: 0 }], { inStock: 'true', search: 'syrah' })).toEqual([{ name: 'Syrah', stock: 1 }]);
});

const products = [
  { _id: 'a', name: 'Red wine', description: 'Berry', grapeType: ['Syrah'], tags: ['gift'], type: 'Wine', country: 'France', liked: true, bought: true, price: 20 },
  { _id: 'b', name: 'Whisky', description: 'Smoky', type: 'Whisky', country: 'Scotland', liked: false, bought: false, price: 80 },
  { _id: 'c', name: 'White wine', grapeType: ['Chenin'], type: 'Wine', country: 'France', liked: false, bought: true },
];

test('search and filters apply to the full cached catalog without changing it', () => {
  expect(filterAndSortProducts(products, { search: 'SYRAH' }).map(item => item._id)).toEqual(['a']);
  expect(filterAndSortProducts(products, { search: 'gift' }).map(item => item._id)).toEqual(['a']);
  expect(filterAndSortProducts(products, { type: 'Wine', country: 'France', fav: 'false', purchased: 'true' }).map(item => item._id)).toEqual(['c']);
  expect(products.map(item => item._id)).toEqual(['a', 'b', 'c']);
});

test('sorts known and missing prices in both directions', () => {
  expect(filterAndSortProducts(products, { sortBy: 'price', order: 'asc' }).map(item => item._id)).toEqual(['c', 'a', 'b']);
  expect(filterAndSortProducts(products, { sortBy: 'price', order: 'desc' }).map(item => item._id)).toEqual(['b', 'a', 'c']);
});

test('finds misspelled English and Hebrew names while ranking exact matches first', () => {
  const bottles = [
    { name: 'Cabernet Sauvignon', price: 1, type: 'Wine' },
    { name: 'Cabrenet Special', price: 10, type: 'Wine' },
    { name: 'יקב מרשה שיראז 2023', price: 5, type: 'Wine' },
  ];
  expect(filterAndSortProducts(bottles, { search: 'cabrenet', sortBy: 'price' }).map(item => item.name)).toEqual(['Cabrenet Special', 'Cabernet Sauvignon']);
  expect(filterAndSortProducts(bottles, { search: 'מרשה שירז' }).map(item => item.name)).toEqual(['יקב מרשה שיראז 2023']);
  expect(filterAndSortProducts(bottles, { search: 'מרשה 2024' })).toEqual([]);
  expect(filterAndSortProducts(bottles, { search: 'cabrenet', type: 'Whisky' })).toEqual([]);
  expect(filterAndSortProducts(bottles, { search: 'zzzz' })).toEqual([]);
});

test('normalizes accents, punctuation and surrounding whitespace', () => {
  expect(filterAndSortProducts([{ name: 'Château — Rosé' }], { search: '  chateau rose  ' })).toHaveLength(1);
});

test('search includes a structured vintage year', () => {
  expect(filterAndSortProducts([{ name: 'Estate', vintageYear: 2021 }], { search: 'Estate 2021' })).toHaveLength(1);
  expect(filterAndSortProducts([{ name: 'Estate', vintageYear: 2021 }], { search: '2022' })).toHaveLength(0);
});

test('search terms can span the name and description, including spelling mistakes', () => {
  const bottles = [
    { name: 'Estate Reserve', description: 'Cabernet Sauvignon from France', type: 'Wine' },
    { name: 'Other bottle', description: 'Cabrenet Special', type: 'Wine' },
    { name: 'יקב מרשה', description: 'יין שיראז אדום', type: 'Wine' },
  ];
  expect(filterAndSortProducts(bottles, { search: 'estate cabernet' })).toEqual([bottles[0]]);
  expect(filterAndSortProducts(bottles, { search: 'estate cabrenet' })).toEqual([bottles[0]]);
  expect(filterAndSortProducts(bottles, { search: 'מרשה שירז' })).toEqual([bottles[2]]);
  expect(filterAndSortProducts(bottles, { search: 'cabrenet' })).toEqual([bottles[1], bottles[0]]);
  expect(filterAndSortProducts(bottles, { search: 'estate cabernet', type: 'Whisky' })).toEqual([]);
});

test('turns an updated product image into lightweight metadata', () => {
  const product = compactProduct({ _id: 'a', picture: 'data:image/png;base64,abcdef' });
  expect(product).toMatchObject({ _id: 'a', hasPicture: true, pictureSignature: '28:data:image/png;base64,abcdef' });
  expect(product).not.toHaveProperty('picture');
  expect(compactProduct({ _id: 'a', picture: '' }).hasPicture).toBe(false);
});

test('non-alcohol goods remain in all/Other but stay out of alcohol filters', () => {
  const items = [
    { name: 'Wine', type: 'Wine', wineType: 'Red', country: 'France' },
    { name: 'Glasses', type: 'Other', nonAlcoholic: true, wineType: 'Red', country: 'France' },
    { name: 'Liqueur', type: 'Other', country: 'France' },
  ];
  expect(filterAndSortProducts(items, {})).toHaveLength(3);
  expect(filterAndSortProducts(items, { country: 'France' }).map(p => p.name)).toEqual(['Wine', 'Liqueur']);
  expect(filterAndSortProducts(items, { type: 'Other', country: 'France' }).map(p => p.name)).toEqual(['Glasses', 'Liqueur']);
  expect(filterAndSortProducts(items, { wineType: 'Red' }).map(p => p.name)).toEqual(['Wine']);
});

test('country choices contain only stored countries relevant to the selected type', () => {
  const options = [
    { country: 'France', type: 'Wine' }, { country: 'France', type: 'Wine' },
    { country: 'Scotland', type: 'Whisky' }, { country: 'China', type: 'Other', nonAlcoholic: true },
    { country: 'France', type: 'Other' }, { country: '', type: 'Wine' },
  ];
  expect(countryOptionsForType(options)).toEqual(['France', 'Scotland']);
  expect(countryOptionsForType(options, 'Wine')).toEqual(['France']);
  expect(countryOptionsForType(options, 'Other')).toEqual(['China', 'France']);
  expect(countryOptionsForType([], 'Wine')).toEqual([]);
});

test('personal filters use favorites and next-time interest without filtering item metadata', () => {
  const items = [
    { name: 'A', liked: true, interested: true, reviewed: true, bought: true },
    { name: 'B', liked: true, interested: false, reviewed: false, bought: false },
    { name: 'C', liked: false, interested: true, reviewed: true, bought: false },
  ];
  const matches = selected => filterAndSortProducts(items, userDataFilters(selected)).map(item => item.name);
  expect(matches(['favorite', 'interested'])).toEqual(['A', 'B', 'C']);
  expect(matches(['favorite'])).toEqual(['A', 'B']);
  expect(matches(['interested'])).toEqual(['C']);
  expect(matches(['favorite', 'all'])).toEqual(['A', 'B', 'C']);
  expect(items[0]).toMatchObject({ reviewed: true, bought: true });
});

test('multiple preferences and types use OR within groups while search and country remain required', () => {
  const items = [
    { name: 'Estate wine', type: 'Wine', country: 'France', liked: true },
    { name: 'Estate whisky', type: 'Whisky', country: 'France', interested: true },
    { name: 'Estate rum', type: 'Rum', country: 'France', liked: true },
    { name: 'Unrelated wine', type: 'Wine', country: 'France', interested: true },
    { name: 'Estate Scotland', type: 'Whisky', country: 'Scotland', liked: true },
    { name: 'Estate unmarked', type: 'Wine', country: 'France' },
  ];
  const filters = { type: ['Wine', 'Whisky'], country: 'France', search: 'Estate', ...userDataFilters(['favorite', 'interested']) };
  expect(filterAndSortProducts(items, filters).map(item => item.name)).toEqual(['Estate wine', 'Estate whisky']);
  expect(filterAndSortProducts(items, { ...filters, type: [] }).map(item => item.name)).toEqual(['Estate wine', 'Estate whisky', 'Estate rum']);
});

test('multiple type country choices include goods only when Other is selected', () => {
  const options = [{ country: 'France', type: 'Wine' }, { country: 'Scotland', type: 'Whisky' }, { country: 'China', type: 'Other', nonAlcoholic: true }];
  expect(countryOptionsForType(options, ['Wine', 'Whisky'])).toEqual(['France', 'Scotland']);
  expect(countryOptionsForType(options, ['Wine', 'Other'])).toEqual(['France', 'China']);
});

test('country selections match any selected origin while all other filter groups remain required', () => {
  const items = [
    { name: 'Estate wine', type: 'Wine', country: 'France', liked: true },
    { name: 'Estate whisky', type: 'Whisky', country: 'Scotland', interested: true },
    { name: 'Estate Italy', type: 'Wine', country: 'Italy', liked: true },
    { name: 'Elsewhere', type: 'Wine', country: 'France', liked: true },
    { name: 'Estate glasses', type: 'Other', country: 'France', nonAlcoholic: true },
  ];
  const filters = { country: ['France', 'Scotland'], type: ['Wine', 'Whisky'], search: 'Estate', ...userDataFilters(['favorite', 'interested']) };
  expect(filterAndSortProducts(items, filters).map(p => p.name)).toEqual(['Estate wine', 'Estate whisky']);
  expect(filterAndSortProducts(items, { country: [] })).toHaveLength(5);
  expect(filterAndSortProducts(items, { country: ['France'], type: ['Other'] }).map(p => p.name)).toEqual(['Estate glasses']);
});

test('shared wine aliases find a purchased English record using the reviewed Hebrew wine name', () => {
  const purchase={_id:'personal',name:'Leone de Castris Medaglione Chardonnay 2022',wineIdentityId:'wine',wineIdentityAliases:['ליאונה דה קסטריס, מדליונה שרדונה'],bought:true,reviewed:true};
  expect(filterAndSortProducts([purchase],{search:'מדליונה שרדונה'})).toEqual([purchase]);
});

test('shared wine aliases do not make a different vintage match a year-specific search', () => {
  const purchase={_id:'old',name:'Medaglione Chardonnay 2022',vintageYear:2022,wineIdentityAliases:['מדליונה שרדונה 2025'],bought:true};
  const current={_id:'new',name:'Medaglione Chardonnay 2025',vintageYear:2025,wineIdentityAliases:['מדליונה שרדונה 2022'],bought:false};
  expect(filterAndSortProducts([purchase,current],{search:'מדליונה שרדונה 2025'})).toEqual([current]);
  expect(filterAndSortProducts([purchase],{search:'מדליונה שרדונה 2025'})).toEqual([]);
});
