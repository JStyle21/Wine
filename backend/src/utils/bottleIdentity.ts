interface Bottle {
  name?: string; description?: string; type?: string; wineType?: string;
  nonAlcoholic?: boolean; grapeType?: string[];
}

const grapes: [string, RegExp, string][] = [
  ['chardonnay', /שרדונה|chardonnay/i, 'White'], ['sauvignon-blanc', /סוביניון בלאן|sauvignon blanc/i, 'White'],
  ['chenin', /שנין|chenin/i, 'White'], ['riesling', /ריזלינג|ריסלינג|riesling/i, 'White'],
  ['gewurztraminer', /גוורצ|גווירצ|gew[uü]rztraminer/i, 'White'], ['pinot-grigio', /פינו גרי|פינוט גרי|pinot gri[gs]/i, 'White'],
  ['fiano', /פיאנו|\bfiano\b/i, 'White'], ['trebbiano', /טרביאנו|trebbiano/i, 'White'],
  ['vermentino', /ורמנטינו|וורמנטינו|vermentino/i, 'White'],
  ['cabernet', /קברנה|cabernet/i, 'Red'], ['merlot', /מרלו|merlot/i, 'Red'], ['syrah', /סירה|שיראז|syrah|shiraz/i, 'Red'],
  ['pinot-noir', /פינו נואר|פינוט נואר|pinot noir/i, 'Red'], ['primitivo', /פרימיטיבו|primitivo/i, 'Red'],
  ['negroamaro', /נגרואמרו|נגרואמארו|נגרו.?אמארו|negroamaro/i, 'Red'], ['malbec', /מלבק|malbec/i, 'Red'],
  ['nebbiolo', /נביולו|nebbiolo/i, 'Red'], ['barbera', /ברברה|barbera/i, 'Red'],
  ['corvina', /קורבינה|corvina/i, 'Red'], ['sangiovese', /סנג.?ובזה|sangiovese/i, 'Red'], ['brachetto', /בראקטו|brachetto/i, 'Red'],
];

export function bottleIdentity(bottle: Bottle) {
  const name = bottle.name || '', description = bottle.description || '';
  const combined = `${name} ${description}`;
  const nonAlcoholic = bottle.nonAlcoholic ?? (/ללא אלכוהול|\bnon[- ]alcoholic\b|\balcohol[- ]free\b/i.test(combined) ? true : undefined);
  const namedGrapes = grapes.filter(([, pattern]) => pattern.test(`${name} ${(bottle.grapeType || []).join(' ')}`));
  const varieties = namedGrapes.length ? namedGrapes : grapes.filter(([, pattern]) => pattern.test(description));
  let type = ['Wine', 'Whisky', 'Vodka', 'Rum', 'Gin', 'Tequila', 'Brandy', 'Other'].find(value => value.toLowerCase() === (bottle.type || '').toLowerCase());
  if (nonAlcoholic) type = 'Other';
  if (!type) {
    const drinks: [string, RegExp][] = [
      ['Whisky', /וויסקי|ויסקי|whisk(?:e)?y|single malt|סינגל מאלט|bourbon/i],
      ['Vodka', /וודקה|וודקא|\bvodka\b/i], ['Gin', /ג[׳']?ין|\bgin\b/i],
      ['Rum', /\brum\b|(?:^|\s)רום(?:\s|$)/i], ['Tequila', /טקילה|\btequila\b|mezcal/i],
      ['Brandy', /ברנדי|קוניאק|\bbrandy\b|cognac|armagnac/i],
      ['Other', /סדנ[הת]|פסטיבל|כרטיס|שמן זית|\bworkshop\b|\bfestival\b|\bolive oil\b/i],
    ];
    type = drinks.find(([, pattern]) => pattern.test(name))?.[0];
    if (!type && /יין|יינות|יקב|אדום יבש|לבן יבש|רוזאטו|רוזה|מבעבע|תוסס|\bwine\b|\bwinery\b|\brosato\b|champagne|prosecco|\bcava\b/i.test(combined)) type = 'Wine';
    if (!type && ['Red', 'White', 'Rosé', 'Orange', 'Sparkling', 'Fortified', 'Dessert'].includes(bottle.wineType || '')) type = 'Wine';
    if (!type && varieties.length) type = 'Wine';
  }
  let color = ['Red', 'White', 'Rosé', 'Orange'].includes(bottle.wineType || '') ? bottle.wineType : undefined;
  const colorFrom = (value: string) => {
    const colors: string[] = [];
    if (/רוזה|רוזאטו|\bros[eé]\b|\brosato\b/i.test(value)) colors.push('Rosé');
    if (/אדום|\bred\b|\brosso\b/i.test(value)) colors.push('Red');
    if (/לבן|\bwhite\b|\bbianco\b/i.test(value)) colors.push('White');
    return colors.length === 1 ? colors[0] : undefined;
  };
  if (!color) color = colorFrom(name) || colorFrom(description);
  // These red-wine appellations are identities, not grape varieties.
  if (!color && /(?:ואלפוליצ|ולפוליצ|valpolicella).*?(?:ריפאסו|ripasso)/i.test(name)) color = 'Red';
  if (!color) { const colors = [...new Set(varieties.map(([, , value]) => value))]; if (colors.length === 1) color = colors[0]; }
  let style = ['Sparkling', 'Fortified', 'Dessert'].includes(bottle.wineType || '') ? bottle.wineType : undefined;
  if (!style && /(?:^|\s)(?:אמרונה|amarone)(?:\s|$)/i.test(name)) style = 'Still';
  if (!style && /מבעבע|תוסס|\bsparkling\b|champagne|prosecco|\bcava\b/i.test(combined)) style = 'Sparkling';
  if (!style && /מחוזק|fortified|\bport wine\b|\bsherry\b|\bmadeira\b/i.test(combined)) style = 'Fortified';
  if (!style && /יבש|\bdry\b/i.test(combined)) style = 'Still';
  if (!style && /יין קינוח|יין מתוק|\bdessert wine\b/i.test(combined)) style = 'Dessert';
  return { type, color: type === 'Wine' ? color : undefined, style: type === 'Wine' ? style : undefined, grapes: varieties.map(([key]) => key), nonAlcoholic };
}

export function compatibleBottles(a: ReturnType<typeof bottleIdentity>, b: ReturnType<typeof bottleIdentity>): boolean {
  if (a.type && b.type && a.type !== b.type) return false;
  if (a.nonAlcoholic !== undefined && b.nonAlcoholic !== undefined && a.nonAlcoholic !== b.nonAlcoholic) return false;
  if (a.type === 'Wine' || b.type === 'Wine') {
    if (a.color && b.color && a.color !== b.color) return false;
    if (a.style && b.style && a.style !== b.style) return false;
    if (a.grapes.length && b.grapes.length && !a.grapes.some(grape => b.grapes.includes(grape))) return false;
  }
  return true;
}
