import React, { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Divider,
  Paper,
  TextField,
  Typography,
} from '@mui/material';
import { ChevronLeft as ChevronLeftIcon } from '@mui/icons-material';
import { formatOrderDate, getPickupSchedule, orderPickupEstimateText, pendingUnitCounts, pickupEstimateText } from '../pendingOrders';
import ProductImage from './ProductImage';

function PendingOrders({ orders, onUpdateStatus, onReceive, onOpenProduct }) {
  const [editingOrder, setEditingOrder] = useState(null);
  const [status, setStatus] = useState('');
  const [receiving, setReceiving] = useState(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState('');
  const counts = pendingUnitCounts(orders);
  const schedule = getPickupSchedule(orders);
  const nearestOrders = new Set(schedule.filter(entry => entry.nearest).map(entry => entry.order.key));

  const openStatus = (order) => {
    setStatus(order.status?.text || '');
    setDialogError('');
    setEditingOrder(order);
  };

  const saveStatus = async () => {
    if (!status.trim() || busy) return;
    setBusy(true);
    setDialogError('');
    try {
      await onUpdateStatus(editingOrder, status.trim());
      setEditingOrder(null);
    } catch (error) {
      setDialogError(error.message || 'לא ניתן לעדכן את הסטטוס. יש לנסות שוב.');
    } finally {
      setBusy(false);
    }
  };

  const confirmReceive = async () => {
    if (!receiving || busy) return;
    setBusy(true);
    setDialogError('');
    try {
      await onReceive(receiving);
      setReceiving(null);
    } catch {
      setDialogError('לא ניתן לעדכן את הפריט. יש לנסות שוב.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box>
      <Box sx={{ mb: 2 }}>
        <Typography variant="h6">הזמנות ממתינות</Typography>
        <Typography variant="body2" color="text.secondary">
          {orders.length} {orders.length === 1 ? 'הזמנה' : 'הזמנות'} · {counts.physical} {counts.physical === 1 ? 'יחידה פיזית' : 'יחידות פיזיות'} · {counts.event} כרטיסים או אירועים
          {counts.unknown > 0 && ` · כמות לא ידועה ב־${counts.unknown} פריטים`}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          הסטטוסים הם העדכון האחרון שנשמר באוסף ואינם מסתנכרנים אוטומטית עם בקבוקים.
        </Typography>
      </Box>

      {schedule.length > 0 && (
        <Paper component="section" aria-label="צפי איסוף לפי תאריך" variant="outlined" sx={{ p: { xs: 1.5, sm: 2 }, mb: 2 }}>
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600 }}>מועדי איסוף משוערים</Typography>
          <Typography variant="caption" color="text.secondary">תאריכים שהוזנו או טווח של 2–3 חודשים מהרכישה. ההערכות אינן אישור שההזמנה מוכנה.</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' }, gap: 1, mt: 1.5 }}>
            {schedule.map(entry => (
              <ButtonBase
                key={entry.key}
                component="a"
                href={`#pending-order-${encodeURIComponent(entry.order.key)}`}
                sx={{ display: 'flex', alignItems: 'flex-start', flexDirection: 'column', gap: 0.5, p: 1.5, borderRadius: 1, textAlign: 'start', border: '1px solid', borderColor: entry.nearest ? 'primary.main' : 'divider', bgcolor: entry.nearest ? 'action.selected' : 'transparent', '&:hover': { bgcolor: 'action.hover' }, '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main' } }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1, width: '100%' }}>
                  <Typography variant="body2" sx={{ fontWeight: 700, flex: 1 }}>
                    {entry.start ? <Box component="span" dir="ltr" sx={{ display: 'inline-block' }}>{formatOrderDate(entry.start)}{entry.end !== entry.start && ` – ${formatOrderDate(entry.end)}`}</Box> : entry.source === 'ready' ? 'מוכן לאיסוף' : entry.source === 'status' ? entry.order.status.text : 'ללא תאריך משוער'}
                  </Typography>
                  {entry.nearest && <Chip size="small" color="primary" label="הצפי הקרוב" />}
                  {entry.state === 'overdue' && <Chip size="small" color="warning" variant="outlined" label="הצפי חלף" />}
                  {entry.state === 'current' && <Chip size="small" color="info" variant="outlined" label={entry.start === entry.end ? 'הצפי היום' : 'בתוך טווח הצפי'} />}
                  {entry.state === 'ready' && <Chip size="small" color="success" variant="outlined" label="מוכן לאיסוף" />}
                  {entry.state === 'waiting' && <Chip size="small" variant="outlined" label="ללא צפי מעודכן" />}
                </Box>
                <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{entry.order.number ? `הזמנה #${entry.order.number}` : 'פריט בהמתנה'} · {entry.products.map(product => product.name).join(', ')}</Typography>
                <Typography variant="caption" color="text.secondary">{entry.source === 'manual' ? 'תאריך שהוזן' : entry.source === 'calculated' ? 'הערכה לפי תאריך הרכישה' : entry.source === 'status' ? 'ממתין לתאריך איסוף מעודכן' : entry.text || 'לפרטי ההזמנה'}</Typography>
              </ButtonBase>
            ))}
          </Box>
        </Paper>
      )}

      {orders.length === 0 ? (
        <Paper variant="outlined" sx={{ p: 3, textAlign: 'center' }}>
          <Typography>אין הזמנות ממתינות</Typography>
          <Typography variant="body2" color="text.secondary">רכישות פיזיות והזמנות עם סטטוס שטרם התקבלו יופיעו כאן.</Typography>
        </Paper>
      ) : (
        <Box sx={{ columnCount: { xs: 1, md: 2 }, columnGap: 2 }}>
          {orders.map(order => {
            const estimate = orderPickupEstimateText(order);
            const updated = formatOrderDate(order.status?.updatedAt);
            const purchaseDates = order.items.map(({ product }) => (product.dateOfPurchase || '').slice(0, 10));
            const purchaseDate = purchaseDates[0] && purchaseDates.every(date => date === purchaseDates[0]) ? purchaseDates[0] : '';
            return (
                <Paper key={order.key} id={`pending-order-${order.key}`} variant="outlined" sx={{ p: 2, mb: 2, width: '100%', display: 'inline-block', breakInside: 'avoid', boxSizing: 'border-box', scrollMarginTop: '100px', ...(nearestOrders.has(order.key) && { borderColor: 'primary.main' }) }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
                    <Box>
                      <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                        {order.number ? `הזמנה #${order.number}` : 'פריט בהמתנה'}
                      </Typography>
                      {purchaseDate && <Typography variant="caption" color="text.secondary">תאריך רכישה: {formatOrderDate(purchaseDate)}</Typography>}
                      {nearestOrders.has(order.key) && <Chip size="small" color="primary" label="הצפי הקרוב" sx={{ display: 'flex', mt: 0.5, width: 'fit-content' }} />}
                    </Box>
                    <Chip
                      label={order.status?.text || 'סטטוס לא ידוע'}
                      color={order.status?.text === 'מוכן לאיסוף' ? 'success' : 'default'}
                      variant="outlined"
                      size="small"
                      sx={{ maxWidth: '100%' }}
                    />
                  </Box>
                  {order.status && (
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                      {updated && `עודכן: ${updated}`}
                      {order.status.source === 'screenshot' ? ' · צילום מסך שסיפקת' : order.status.source === 'manual' ? ' · עדכון ידני' : ''}
                    </Typography>
                  )}
                  {estimate && <Typography variant="body2" sx={{ display: 'block', mt: 1, fontWeight: 600 }}>{estimate}</Typography>}
                  <Divider sx={{ my: 1 }} />
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                    {order.items.map(({ product }) => (
                      <Box key={product._id} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <ButtonBase
                          onClick={() => onOpenProduct(product)}
                          aria-label={`פרטי הפריט: ${product.name}`}
                          aria-haspopup="dialog"
                          sx={{ flex: 1, minWidth: 0, justifyContent: 'flex-start', gap: 1, textAlign: 'start', borderRadius: 1, p: 0.5, '&:hover': { bgcolor: 'action.hover' }, '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 } }}
                        >
                          {(product.picture || product.hasPicture) && (
                            <ProductImage product={product} alt="" sx={{ width: 44, height: 52, bgcolor: '#fff', borderRadius: 1, flexShrink: 0 }} />
                          )}
                          <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Typography variant="body2" color="primary" sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{product.name}</Typography>
                            <Typography variant="caption" color="text.secondary">
                              {Number.isInteger(product.quantityBought) && product.quantityBought > 0
                                ? `${product.quantityBought} ${product.quantityBought === 1 ? 'יחידה' : 'יחידות'}`
                                : 'כמות לא ידועה'}
                            </Typography>
                            {!purchaseDate && product.dateOfPurchase && (
                              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                                תאריך רכישה: {formatOrderDate(product.dateOfPurchase.slice(0, 10))}
                              </Typography>
                            )}
                            {!estimate && pickupEstimateText(product, { orderStatus: order.status?.text }) && (
                              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                                {pickupEstimateText(product, { orderStatus: order.status?.text })}
                              </Typography>
                            )}
                          </Box>
                          <ChevronLeftIcon fontSize="small" color="action" aria-hidden="true" />
                        </ButtonBase>
                        <Button
                          size="small"
                          variant="outlined"
                          onClick={() => { setDialogError(''); setReceiving(product); }}
                          aria-label={`סמן שהתקבל: ${product.name}`}
                          sx={{ flexShrink: 0 }}
                        >
                          התקבל
                        </Button>
                      </Box>
                    ))}
                  </Box>
                  <Button size="small" onClick={() => openStatus(order)} sx={{ mt: 1 }}>עדכון סטטוס</Button>
                </Paper>
            );
          })}
        </Box>
      )}

      <Dialog open={!!editingOrder} onClose={() => !busy && setEditingOrder(null)} fullWidth maxWidth="xs" dir="rtl">
        <DialogTitle>עדכון סטטוס {editingOrder?.number ? `הזמנה #${editingOrder.number}` : ''}</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>העדכון נשמר באוסף שלך; הוא אינו נשלח לבקבוקים.</DialogContentText>
          {dialogError && <Alert severity="error" sx={{ mb: 1 }}>{dialogError}</Alert>}
          <TextField
            autoFocus
            fullWidth
            label="סטטוס הזמנה"
            value={status}
            onChange={event => setStatus(event.target.value)}
            inputProps={{ maxLength: 120 }}
            placeholder="לדוגמה: מוכן לאיסוף"
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditingOrder(null)} disabled={busy}>ביטול</Button>
          <Button onClick={saveStatus} variant="contained" disabled={busy || !status.trim()}>{busy ? 'שומר...' : 'שמור'}</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!receiving} onClose={() => !busy && setReceiving(null)} fullWidth maxWidth="xs" dir="rtl">
        <DialogTitle>סימון כהתקבל</DialogTitle>
        <DialogContent>
          {dialogError && <Alert severity="error" sx={{ mb: 1 }}>{dialogError}</Alert>}
          <DialogContentText>
            {Number.isInteger(receiving?.quantityBought) && receiving.quantityBought > 1
              ? `לסמן את כל ${receiving.quantityBought} היחידות של ${receiving.name} כהתקבלו?`
              : `לסמן את ${receiving?.name || ''} כהתקבל?`}
            {' '}ניתן לשנות זאת בעריכת הפריט.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setReceiving(null)} disabled={busy}>ביטול</Button>
          <Button onClick={confirmReceive} variant="contained" disabled={busy}>{busy ? 'שומר...' : 'סמן כהתקבל'}</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

export default PendingOrders;
