import React, { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Chip, Collapse, Dialog, DialogContent, DialogTitle, IconButton, LinearProgress, Paper, Stack, TextField, Typography, useMediaQuery, useTheme } from '@mui/material';
import { Close as CloseIcon } from '@mui/icons-material';
import { api } from '../services/api';
import { formatWholeMoney } from '../formatters';
import { TYPE_LABELS, WINE_TYPE_LABELS, getLabel } from '../constants';
import ProjectOfferPhoto from './ProjectOfferPhoto';
import ProductDetailsDialog from './ProductDetailsDialog';
import { familyName, groupProductRecords, vintageLabel } from '../productFamilies';

const errors = {
  invalid_url: 'יש להזין קישור HTTPS לפרויקט באתר bakbookim.co.il/projects/',
  not_found: 'הפרויקט לא נמצא. בדקו את הקישור.',
  busy: 'השוואה כבר מתבצעת. נסו שוב בעוד כמה שניות.',
  invalid_project: 'הפרויקט אינו זמין להשוואה כעת.',
};

function showBuyNext(item) {
  const purchased = item.history?.some(row => row.bought) ?? item.matches?.some(match => match.exact && match.product.bought);
  return item.interested && !purchased;
}

export function visibleComparisonItems(items, selected = []) {
  const predicates = {
    liked: item => item.liked,
    interested: showBuyNext,
    new: item => item.kind === 'new',
    possible: item => item.kind === 'possible',
    existing: item => item.kind === 'exact',
  };
  const priority = item => {
    if (item.liked) return 0;
    if (showBuyNext(item)) return 1;
    if (item.kind === 'new') return 2;
    return 3;
  };
  return items.filter(item => selected.length === 0 || selected.some(key => predicates[key]?.(item)))
    .sort((a, b) => priority(a) - priority(b));
}

export function comparisonStockText(item) {
  if (item.kind !== 'exact') return '';
  const summary = item.stockSummary;
  if (summary?.units > 0) return `במלאי שהוזן: ${summary.units}`;
  const purchased = item.history ? item.history.some(row => row.bought) : item.matches?.some(match => match.exact && match.product.bought);
  if (summary && (summary.units == null || summary.unknownCount || summary.unverifiedVintageCount)) return 'המלאי לא עודכן';
  if (!purchased) return 'לא נרכש';
  if (!summary) return 'המלאי לא עודכן';
  return 'אין במלאי';
}

export function wineHistory(records) {
  const rows = new Map();
  for (const product of records) {
    const year = product.vintageYear || null;
    const row = rows.get(year) || { vintageYear: year };
    for (const field of ['liked', 'interested', 'bought', 'reviewed']) row[field] = Boolean(row[field] || product[field]);
    rows.set(year, row);
  }
  return [...rows.values()];
}

function ProjectComparisonDialog({ onCatalogUpdated, open, onClose, onEdit, onDelete, onToggleField, onStockChange }) {
  const mobile = useMediaQuery(useTheme().breakpoints.down('sm'));
  const [url, setUrl] = useState('');
  const [result, setResult] = useState(null);
  const [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState(null);
  const [detailRecords, setDetailRecords] = useState([]);
  const [openingId, setOpeningId] = useState(null);
  const [expanded, setExpanded] = useState({});
  const toggleSection = key => setExpanded(previous => ({ ...previous, [key]: !previous[key] }));
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!open) { request.current?.abort(); setLoading(false); setOpeningId(null); setDetail(null); }
  }, [open]);

  const compare = async event => {
    event.preventDefault();
    request.current?.abort();
    const controller = new AbortController(); request.current = controller;
    setLoading(true); setError(''); setResult(null); setSelected([]); setExpanded({});
    try { const data = await api.compareProject(url.trim(), { signal: controller.signal }); if (!controller.signal.aborted) { setResult(data); if (data.addedCount) onCatalogUpdated?.(); } }
    catch (err) { if (!controller.signal.aborted) setError(errors[err.code] || 'לא ניתן לטעון את הפרויקט. נסו שוב.'); }
    finally { if (!controller.signal.aborted) setLoading(false); }
  };

  const openProduct = async (id, records = []) => {
    request.current?.abort();
    const controller = new AbortController(); request.current = controller;
    setOpeningId(id); setError('');
    try {
      const ids = [...new Set([id, ...records.map(record => record._id)])];
      const products = records.some(record => record.wineIdentityId) ? await api.getProductFamily(id, { signal: controller.signal }) : await Promise.all(ids.map(value => api.getProduct(value, { signal: controller.signal })));
      if (!controller.signal.aborted) { setDetailRecords(products); setDetail(products.find(product => product._id === id) || products[0]); }
    }
    catch { if (!controller.signal.aborted) setError('לא ניתן לפתוח את הפריט. ייתכן שנמחק; נסו להשוות שוב.'); }
    finally { if (!controller.signal.aborted) setOpeningId(null); }
  };

  const changeStock = async (product, stock) => {
    const activeRequest = request.current;
    const updated = await onStockChange(product, stock);
    if (!updated || activeRequest?.signal.aborted) return;
    setDetailRecords(previous => previous.map(record => record._id === updated._id ? { ...record, stock: updated.stock } : record));
    try {
      const data = await api.compareProject(result.url, { signal: activeRequest.signal });
      if (!activeRequest.signal.aborted) setResult(data);
    } catch {
      if (!activeRequest.signal.aborted) setError('המלאי נשמר. יש להשוות שוב כדי לעדכן את התוצאות.');
    }
  };

  const toggle = async (product, field) => {
    const updated = await onToggleField(product, field);
    if (!updated) return;
    setDetail(updated);
    setDetailRecords(previous => previous.map(record => record._id === updated._id ? updated : record));
    setResult(previous => previous && ({ ...previous, items: previous.items.map(item => {
      const matches = item.matches.map(match => String(match.product._id) === String(updated._id) ? { ...match, product: { ...match.product, ...updated } } : match);
      if (item.wineIdentityId && item.wineIdentityId === updated.wineIdentityId) {
        const history = wineHistory(detailRecords.map(record => record._id === updated._id ? updated : record));
        return { ...item, matches, history, liked: history.some(record => record.liked), interested: history.some(record => record.interested) };
      }
      return { ...item, matches, liked: matches.some(match => match.exact && match.product.liked), interested: matches.some(match => match.exact && match.product.interested) };
    }) }));
  };

  const items = result ? visibleComparisonItems(result.items, selected) : [];
  const counts = result && {
    liked: result.items.filter(item => item.liked).length,
    interested: result.items.filter(showBuyNext).length,
    new: result.items.filter(item => item.kind === 'new').length,
    possible: result.items.filter(item => item.kind === 'possible').length,
  };
  return <>
    <Dialog open={open} onClose={onClose} fullScreen={mobile} fullWidth maxWidth="md" dir="rtl" aria-labelledby="project-comparison-title">
      <DialogTitle id="project-comparison-heading" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
        <Typography id="project-comparison-title" component="span" variant="h6">השוואת פרויקט</Typography>
        <IconButton aria-label="סגור השוואת פרויקט" onClick={onClose} sx={{ width: 44, height: 44 }}><CloseIcon /></IconButton>
      </DialogTitle>
      <DialogContent dividers sx={{ p: { xs: 1.5, sm: 3 } }}>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>בדקו מה כבר קיים באוסף, מה סימנתם ומה חדש. מוצרים חדשים יתווספו לקטלוג ללא סימון רכישה.</Typography>
        <Box component="form" onSubmit={compare} sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, alignItems: 'stretch', gap: 1, mb: 2 }}>
          <TextField fullWidth required label="קישור לפרויקט" type="url" value={url} onChange={event => setUrl(event.target.value)} placeholder="https://www.bakbookim.co.il/projects/nov1226" inputProps={{ dir: 'ltr', style: { textAlign: 'left' }, autoCapitalize: 'none', autoCorrect: 'off', maxLength: 600 }} />
          <Button type="submit" variant="contained" disabled={loading} sx={{ minWidth: { sm: 150 }, minHeight: 44 }}>{loading ? 'משווה...' : 'השווה פרויקט'}</Button>
        </Box>
        {loading && <LinearProgress aria-label="טוען השוואה" sx={{ mb: 2 }} />}
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {result && <>
          <Typography component="h2" variant="h6" sx={{ overflowWrap: 'anywhere' }}>{result.name}</Typography>
          <Box role="group" aria-label="סינון תוצאות ההשוואה" sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, my: 1.5 }}>
            {[
              ['all', 'הכל', result.items.length],
              ['liked', 'מועדף', counts.liked],
              ['interested', 'לקנייה הבאה', counts.interested],
              ['new', 'חדשים באוסף', counts.new],
              ['possible', 'התאמות לבדיקה', counts.possible],
              ['existing', 'קיימים באוסף', result.items.filter(item => item.kind === 'exact').length],
            ].map(([key, label, count]) => {
              const active = key === 'all' ? selected.length === 0 : selected.includes(key);
              return <Button key={key} size="small" variant={active ? 'contained' : 'outlined'} aria-pressed={active}
                onClick={() => setSelected(previous => key === 'all' ? [] : previous.includes(key) ? previous.filter(value => value !== key) : [...previous, key])}
                sx={{ minHeight: 44, borderRadius: 5, px: 1.5 }}>{label} ({count})</Button>;
            })}
          </Box>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{items.length} מתוך {result.items.length} מוצרים · ״חדש״ מציין מוצר שנוסף לקטלוג בסריקה הזו.</Typography>
          {items.length === 0 && <Alert severity="info">אין מוצרים במסננים שנבחרו. בחרו הכל כדי להציג את כל מוצרי הפרויקט.</Alert>}
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>תחילה מועדפים, אחריהם פריטים שסומנו לקנייה הבאה, מוצרים חדשים ושאר הפרויקט.</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' }, gap: 1.5, alignItems: 'start' }}>
            {items.map(item => {
              const best = item.matches[0];
              const families = groupProductRecords(item.matches.map(match => match.product));
              const primary = families.find(group => group.records.some(record => record._id === best?.product._id));
              const confirmed = item.kind === 'exact' ? item.matches.filter(match => match.exact) : [];
              const bought = item.history ? item.history.some(row => row.bought) : confirmed.some(match => match.product.bought);
              const tasted = item.history ? item.history.some(row => row.reviewed) : confirmed.some(match => match.product.reviewed);
              const stockText = comparisonStockText(item);
              const descriptionKey = `${item.id}-description`, matchesKey = `${item.id}-matches`;
              const otherMatches = families.filter(group => item.kind !== 'exact' || group !== primary).map(group => ({
                ...item.matches.find(match => match.product._id === group.records[0]._id), records: group.records,
              }));
              return <Paper component="article" key={item.id} variant="outlined" sx={{ p: 1.25, minWidth: 0, overflowWrap: 'anywhere' }}>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '84px minmax(0, 1fr)', sm: '100px minmax(0, 1fr)' }, gap: 1.25, alignItems: 'start' }}>
                  <ProjectOfferPhoto imageId={item.imageId} name={item.name} />
                  <Box sx={{ minWidth: 0 }}>
                    <Typography component="h3" variant="subtitle2" fontWeight={600} sx={{ lineHeight: 1.5 }}>{item.name}</Typography>
                    {item.price != null && <Typography color="primary" fontWeight={600} sx={{ mt: 0.5 }}>{formatWholeMoney(item.price)}</Typography>}
                    {(item.type || item.wineType) && <Typography variant="caption" color="text.secondary">{[item.type && getLabel(item.type, TYPE_LABELS), item.wineType && getLabel(item.wineType, WINE_TYPE_LABELS)].filter(Boolean).join(' · ')}</Typography>}
                    {stockText && <Typography variant="body2" fontWeight={600} sx={{ mt: 0.5, color: item.stockSummary?.units > 0 ? 'success.main' : 'text.secondary' }} title={item.stockSummary?.unknownCount ? `נתון המלאי חסר ב־${item.stockSummary.unknownCount} רשומות תואמות. המספר הוא המלאי שהוזן בלבד.` : 'סכום המלאי ברשומות התואמות למוצר ולבציר, אם צוין.'}>{stockText}</Typography>}
                    <Stack direction="row" useFlexGap flexWrap="wrap" spacing={0.5} sx={{ mt: 0.75 }}>
                      <Chip size="small" label={item.kind === 'new' ? 'חדש לקטלוג' : item.kind === 'possible' ? 'התאמה לבדיקה' : 'קיים בקטלוג'} color={item.kind === 'possible' ? 'warning' : 'default'} />
                      {item.liked && <Chip size="small" color="primary" label="מועדף" />}
                      {showBuyNext(item) && <Chip size="small" label="לקנייה הבאה" />}
                      {bought && <Chip size="small" color="success" label="נרכש" />}
                      {tasted && <Chip size="small" color="info" label="נטעם" />}
                      {item.vintageYear && <Chip size="small" label={`בציר ${item.vintageYear}`} />}
                      {item.bundle && <Chip size="small" label="מארז" />}
                      {item.soldOut && <Chip size="small" label="אזל" />}
                    </Stack>
                  </Box>
                </Box>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mt: 1 }}>
                  {item.description && <Button size="small" onClick={() => toggleSection(descriptionKey)} aria-expanded={Boolean(expanded[descriptionKey])} aria-controls={`offer-${descriptionKey}`} sx={{ flex: 1 }}>פרטי מוצר</Button>}
                  {(item.kind === 'exact' || item.catalogId) && best && <Button size="small" variant="outlined" disabled={openingId !== null} onClick={() => openProduct(best.product._id, primary?.records)} sx={{ flex: 1 }}>{openingId === best.product._id ? 'פותח...' : 'פתיחת הפריט באוסף'}</Button>}
                  {otherMatches.length > 0 && <Button size="small" variant={item.kind === 'possible' ? 'outlined' : 'text'} onClick={() => toggleSection(matchesKey)} aria-expanded={Boolean(expanded[matchesKey])} aria-controls={`offer-${matchesKey}`} sx={{ flex: 1 }}>{expanded[matchesKey] ? 'הסתר התאמות' : item.kind === 'possible' ? `בדיקת התאמות (${item.matchCount || item.matches.length})` : `עוד התאמות (${otherMatches.length})`}</Button>}
                </Box>
                <Collapse in={Boolean(expanded[descriptionKey])} unmountOnExit id={`offer-${descriptionKey}`}>
                  <Typography variant="body2" color="text.secondary" sx={{ pt: 1, whiteSpace: 'pre-line' }}>{item.description}</Typography>
                  {!item.vintageYear && <Typography variant="caption" color="text.secondary">בציר הפרויקט לא צוין או לא אומת.</Typography>}
                </Collapse>
                <Collapse in={Boolean(expanded[matchesKey])} unmountOnExit id={`offer-${matchesKey}`}>
                  {item.kind === 'possible' && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>הסימונים שייכים לפריטים באוסף. בדקו את השם והבציר לפני הרכישה.</Typography>}
                  {otherMatches.map(match => <Box key={String(match.product._id)} sx={{ mt: 1, pt: 1, borderTop: 1, borderColor: 'divider' }}>
                    <Typography variant="body2" fontWeight={600}>{match.records.length > 1 ? familyName(match.product) : match.product.name}</Typography>
                    {match.records.length > 1 && <Typography variant="caption" color="text.secondary">{[...new Set(match.records.map(vintageLabel))].join(' · ')}</Typography>}
                    <Typography variant="caption" color="text.secondary">
                      {[
                        match.product.type && getLabel(match.product.type, TYPE_LABELS),
                        match.product.wineType && getLabel(match.product.wineType, WINE_TYPE_LABELS),
                        match.reason === 'vintage' && 'בציר שונה',
                        match.product.vintageYear && `בציר ${match.product.vintageYear}`,
                        match.product.liked && 'מועדף', !match.product.bought && match.product.interested && 'לקנייה הבאה',
                        match.product.bought && 'נרכש', match.product.reviewed && 'נטעם',
                        typeof match.product.stock === 'number' && `במלאי: ${match.product.stock}`,
                      ].filter(Boolean).join(' · ')}
                    </Typography>
                    <Button fullWidth variant="outlined" disabled={openingId !== null} onClick={() => openProduct(match.product._id, match.records)} sx={{ mt: 0.5 }}>{openingId === match.product._id ? 'פותח...' : 'פתיחת הפריט באוסף'}</Button>
                  </Box>)}
                  {item.matchCount > item.matches.length && <Typography variant="caption">יש התאמות נוספות. חפשו את השם בכל המוצרים.</Typography>}
                </Collapse>
              </Paper>;
            })}
          </Box>
        </>}
      </DialogContent>
    </Dialog>
    <ProductDetailsDialog onStockChange={onStockChange && changeStock} product={detail} products={detailRecords} onClose={() => setDetail(null)} onToggleField={toggle}
      onEdit={product => { setDetail(null); onClose(); onEdit(product); }}
      onDelete={product => { setDetail(null); onClose(); onDelete(product); }} />
  </>;
}

export default ProjectComparisonDialog;
