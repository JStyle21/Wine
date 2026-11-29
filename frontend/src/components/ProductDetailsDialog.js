import React from 'react';
import { Box, Dialog, DialogContent, DialogTitle, IconButton, Typography } from '@mui/material';
import { Close as CloseIcon } from '@mui/icons-material';
import ProductCard from './ProductCard';
import ProductImage from './ProductImage';
import { formatWholeMoney } from '../formatters';
import { familySummary, vintageLabel } from '../productFamilies';

function ProductDetailsDialog({ product, products, onClose, onEdit, onDelete, onToggleField, onStockChange }) {
  const records = products?.length ? products : product ? [product] : [];
  const summary = records.length > 1 && familySummary(records);
  const purchases = records.filter(record => record.bought).sort((a, b) => (b.dateOfPurchase || '').localeCompare(a.dateOfPurchase || ''));
  const catalog = records.filter(record => !record.bought);
  const card = (record, recordOnly) => <ProductCard key={record._id} product={record} recordOnly={recordOnly}
    onEdit={onEdit} onDelete={onDelete} onToggleField={onToggleField} onStockChange={onStockChange} showFullDescription disableDoubleClick />;
  const purchasedYears = new Set(purchases.map(record => record.vintageYear).filter(Boolean));
  const catalogDetails = record => <Box component="details" key={record._id} sx={{ mt: 1 }}>
    <Box component="summary" sx={{ py: 1.5, cursor: 'pointer' }}>
      בקטלוג · {vintageLabel(record)} · לא נרכש
    </Box>
    {card(record, true)}
  </Box>;
  return (
    <Dialog
      open={Boolean(product)}
      onClose={onClose}
      aria-labelledby="product-details-title"
      dir="rtl"
      fullWidth
      maxWidth={summary ? "md" : "sm"}
      PaperProps={{ sx: { mx: { xs: 1, sm: 4 }, width: { xs: 'calc(100% - 16px)', sm: '100%' }, maxHeight: { xs: 'calc(100% - 16px)', sm: 'calc(100% - 64px)' } } }}
    >
      <DialogTitle id="product-details-title" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
        פרטי הפריט
        <IconButton onClick={onClose} aria-label="סגירת פרטי הפריט"><CloseIcon /></IconButton>
      </DialogTitle>
      <DialogContent dividers sx={{ p: { xs: 1, sm: 2 } }}>
        {summary ? <>
          {(summary.hasPicture || summary.picture) && <ProductImage product={summary} eager size="full" alt={summary.name}
            sx={{ height: 175, width: '100%', backgroundColor: '#fff' }} />}
          <Typography variant="h5" component="h2" sx={{ mt: 1 }}>{summary.name}</Typography>
          {purchases.length > 0 && <Typography sx={{ my: 1 }}>
            {[`יחידות שנרכשו: ${summary.quantityBought}`, purchases.some(p => p.price != null) && `סכום רכישות מתועד: ${formatWholeMoney(summary.price)}`,
              summary.stock != null && `מלאי מתועד: ${summary.stock}`].filter(Boolean).join(' · ')}
          </Typography>}
          {summary.description && <Typography variant="body2" sx={{ mb: 1 }}>{summary.description}</Typography>}
          {purchases.length > 0 && <Box component="section" aria-label="רכישות" sx={{ display: 'grid', gap: 1, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' } }}>
            {purchases.map(record => <Box key={record._id} sx={{ minWidth: 0, '& > .MuiCard-root': { height: 'auto' } }}>
              {card(record, true)}
            </Box>)}
          </Box>}
          {catalog.filter(record => !purchasedYears.has(record.vintageYear)).map(catalogDetails)}
        </> : records[0] && card(records[0], false)}
      </DialogContent>
    </Dialog>
  );
}

export default ProductDetailsDialog;
