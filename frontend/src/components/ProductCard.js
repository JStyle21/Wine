import React, { memo, useState } from 'react';
import {
  Card,
  CardContent,
  CardActions,
  Box,
  Typography,
  Button,
  ButtonBase,
  IconButton,
  Chip,
  Divider,
  Tooltip,
} from '@mui/material';
import {
  Star as StarIcon,
  StarBorder as StarBorderIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Link as LinkIcon,
  LocalBar as TastedIcon,
  Bookmark as BookmarkIcon,
  BookmarkBorder as BookmarkBorderIcon,
} from '@mui/icons-material';
import { formatWholeMoney } from '../formatters';
import { TYPE_LABELS, COUNTRY_LABELS, WINE_TYPE_LABELS, getLabel } from '../constants';
import { getImageIssue, getMissingFields } from '../catalogQuality';
import { formatOrderDate, pickupEstimateText, isEventProduct } from '../pendingOrders';
import ProductImage from './ProductImage';
import { getInactiveReason } from '../collectionState';
import { vintageLabel } from '../productFamilies';

const ProductCard = memo(function ProductCard({
  product,
  onEdit,
  onDelete,
  onToggleField,
  onStockChange,
  recordOnly = false,
  onOpen,
  showMissing = false,
  showFullDescription = false,
  disableDoubleClick = false,
}) {
  const [expandedDescriptionId, setExpandedDescriptionId] = useState(null);
  const descriptionExpanded = showFullDescription || expandedDescriptionId === product._id;
  const [savingStock, setSavingStock] = useState(false);
  const [countInput, setCountInput] = useState(null);
  const changeStock = async value => {
    if (savingStock) return;
    setSavingStock(true);
    try { await onStockChange(product, value); }
    finally { setSavingStock(false); }
  };
  const purchaseDate = formatOrderDate((product.dateOfPurchase || '').slice(0, 10));
  const imageIssue = getImageIssue(product);
  const inactiveReason = getInactiveReason(product);
  const pickupEstimate = pickupEstimateText(product, { hideCalculated: product.importMetadata?.orderStatus === 'מוכן לאיסוף' });
  return (
    <Card
      data-inactive={Boolean(inactiveReason)}
      sx={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        cursor: disableDoubleClick ? 'default' : 'pointer',
        '&:hover': { boxShadow: 4 },
        transition: 'box-shadow 0.2s',
        ...((inactiveReason && !showFullDescription) ? { '& > :not(.MuiCardActions-root)': { filter: 'grayscale(1)', opacity: 0.72 } } : {}),
      }}
      onDoubleClick={disableDoubleClick ? undefined : () => onEdit(product)}
    >
      {!recordOnly && (product.picture || product.hasPicture) && (onOpen ? (
        <ButtonBase
          onClick={event => { event.stopPropagation(); onOpen(product); }}
          onDoubleClick={event => event.stopPropagation()}
          aria-label={`פרטי הפריט: ${product.name}`}
          aria-haspopup="dialog"
          sx={{ width: '100%', flexShrink: 0, '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2 } }}
        >
          <ProductImage product={product} alt={product.name} sx={{ height: 200, backgroundColor: '#fff', width: '100%', boxSizing: 'border-box', p: 1 }} />
        </ButtonBase>
      ) : (
        <ProductImage product={product} size={showFullDescription ? 'full' : 'thumb'} eager={showFullDescription} alt={product.name} sx={{ height: 200, backgroundColor: '#fff', width: '100%', flexShrink: 0, boxSizing: 'border-box', p: 1 }} />
      ))}
      <CardContent sx={{ flexGrow: 1 }}>
        {inactiveReason && !(product.stock == null && inactiveReason === 'לא במלאי') && <Chip label={inactiveReason} size="small" variant="outlined" sx={{ mb: 1 }} />}
        {!recordOnly && imageIssue && <Typography role="status" variant="body2" color="warning.main" sx={{ mb: 1 }}>{imageIssue}</Typography>}
        {!recordOnly && <>
        <Typography variant="h6" component="div" gutterBottom>
          {product.name}
        </Typography>
        <Box sx={{ mb: 1 }}>
          <Chip label={getLabel(product.type, TYPE_LABELS)} size="small" color="primary" sx={{ ml: 0.5 }} />
          {product.country && <Chip label={getLabel(product.country, COUNTRY_LABELS)} size="small" variant="outlined" sx={{ ml: 0.5 }} />}
          {product.kosher && <Chip label="כשר" size="small" color="secondary" />}
        </Box>
        {product.wineType && (
          <Typography variant="body2" color="text.secondary">{getLabel(product.wineType, WINE_TYPE_LABELS)}</Typography>
        )}
        {product.vintageYear != null && <Typography variant="body2" color="text.secondary">שנה / בציר: {product.vintageYear}</Typography>}
        {product.familyRecords && <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, my: 1 }}>
          {[...new Set(product.familyRecords.map(vintageLabel))].map(label => <Chip key={label} size="small" label={label} />)}
          <Typography variant="caption" sx={{ width: '100%' }}>סיכום כל הבצירים · שינוי סימון נעשה בפרטי הבציר</Typography>
        </Box>}
        {product.eventDate && <Typography variant="body2" color="text.secondary">תאריך האירוע: {formatOrderDate(product.eventDate)}</Typography>}
        {product.grapeType && product.grapeType.length > 0 && (
          <Typography variant="body2" color="text.secondary" sx={{ fontStyle: 'italic' }}>
            {product.grapeType.join(', ')}
          </Typography>
        )}
        {product.description && (
          <Typography id={`product-description-${product._id}`} variant="body2" sx={{ mt: 1, mb: 1 }}>
            {product.description.length > 100 && !descriptionExpanded ? product.description.substring(0, 100) + '...' : product.description}
          </Typography>
        )}
        {!showFullDescription && product.description?.length > 100 && (
          <Button
            size="small"
            aria-expanded={descriptionExpanded}
            aria-controls={`product-description-${product._id}`}
            onClick={(event) => {
              event.stopPropagation();
              setExpandedDescriptionId(descriptionExpanded ? null : product._id);
            }}
          >
            {descriptionExpanded ? 'הצג פחות' : 'הצג את כל התיאור'}
          </Button>
        )}
        </>}
        {recordOnly && product.bought && <Typography fontWeight={600}>{vintageLabel(product)}{purchaseDate && ` · ${purchaseDate}`}</Typography>}
        {product.price != null && (
          <Box sx={{ mt: 1 }}>
            <Typography variant="h6" color="primary">
              {formatWholeMoney(product.price)}{product.quantityBought > 1 ? ' סה״כ' : ''}
            </Typography>
            {product.quantityBought > 1 && (
              <Typography variant="body2" color="text.secondary">
                {formatWholeMoney(product.price / product.quantityBought)} בממוצע ליחידה
              </Typography>
            )}
          </Box>
        )}
        {product.alcoholPercent > 0 && (
          <Typography variant="body2" color="text.secondary">{product.alcoholPercent}% ABV</Typography>
        )}
        {!recordOnly && purchaseDate && <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>תאריך רכישה: {purchaseDate}</Typography>}
        {showMissing && <Typography variant="body2" color="warning.main" sx={{ mt: 1 }}>להשלמה: {getMissingFields(product).join(', ')}</Typography>}
        {product.quantityBought != null && (
          <Typography variant="body2" sx={{ mt: 1 }}>כמות שנרכשה: {product.quantityBought}</Typography>
        )}
        {onStockChange && product.bought && product.pickupStatus && !isEventProduct(product) ? (
          product.stock == null ? <Box sx={{ mt: 1 }}>
            {countInput === null ? <Button variant="outlined" onClick={() => setCountInput('')}>הזנת מלאי</Button> :
              <Box component="form" sx={{ display: 'flex', gap: 1, alignItems: 'center' }} onSubmit={event => {
                event.preventDefault();
                const value = Number(countInput);
                if (/^\d+$/.test(countInput) && Number.isSafeInteger(value)) changeStock(value);
              }}>
                <input aria-label="כמות במלאי" type="number" inputMode="numeric" min="0" step="1" required autoFocus
                  style={{ width: '5em', minHeight: 42 }} value={countInput} onChange={event => setCountInput(event.target.value)} />
                <Button type="submit" disabled={savingStock}>שמירה</Button>
                <Button onClick={() => setCountInput(null)}>ביטול</Button>
              </Box>}
          </Box> : <Box role="group" aria-label="עדכון מלאי" sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', mt: 1 }}>
            <Typography aria-live="polite">במלאי: {product.stock ?? 'לא הוזן'}</Typography>
            <Button variant="outlined" aria-label="הפחתת יחידה" disabled={savingStock || !(product.stock > 0)}
              sx={{ minWidth: 44, minHeight: 44 }} onClick={() => changeStock(product.stock - 1)}>−</Button>
            <Button variant="outlined" aria-label="הוספת יחידה" disabled={savingStock}
              sx={{ minWidth: 44, minHeight: 44 }} onClick={() => changeStock((product.stock ?? 0) + 1)}>+</Button>
          </Box>
        ) : product.stock != null && (
          <Typography variant="body2" sx={{ mt: 1 }}>
            {product.familyUnknownStock ? 'מלאי ידוע' : 'במלאי'}: {product.stock}
          </Typography>
        )}
        {product.bought && <Chip size="small" color="success" label="נרכש" sx={{ mt: 1 }} />}
        {product.pickupStatus ? (
          <Box sx={{ mt: 1 }}><Chip label="נאסף" size="small" color="success" /></Box>
        ) : pickupEstimate ? (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{pickupEstimate}</Typography>
        ) : null}
        {product.url && (
          <Button
            size="small"
            startIcon={<LinkIcon />}
            href={product.url}
            target="_blank"
            rel="noopener noreferrer"
            sx={{ mt: 1 }}
            onClick={(e) => e.stopPropagation()}
          >
            צפה במוצר
          </Button>
        )}
        {product.tags && product.tags.length > 0 && (
          <Box sx={{ mt: 1 }}>
            {product.tags.map(tag => (
              <Chip key={tag} label={tag} size="small" variant="outlined" sx={{ ml: 0.5, mb: 0.5 }} />
            ))}
          </Box>
        )}
      </CardContent>
      <Divider />
      <CardActions disableSpacing sx={{ flexDirection: 'column', alignItems: 'stretch', flexShrink: 0, gap: 0.25 }}>
        <Box role="group" aria-label="סימונים אישיים" sx={{ display: 'grid', gridAutoColumns: 'minmax(0, 1fr)', gridAutoFlow: 'column', gap: 0.25, '& > button': { minHeight: 64 }, '& > button > span': { minHeight: '2.3em', display: 'flex', alignItems: 'center', justifyContent: 'center' } }}>
          <Tooltip title="מועדף">
            <IconButton
              size="small"
              onClick={() => onToggleField(product, 'liked')}
              color={product.liked ? 'primary' : 'default'}
              aria-label="מועדף"
              aria-pressed={Boolean(product.liked)}
              sx={{ flexDirection: 'column', borderRadius: 1, gap: 0.25, px: 0.25, bgcolor: product.liked ? 'action.selected' : 'transparent' }}
            >
              {product.liked ? <StarIcon fontSize="small" /> : <StarBorderIcon fontSize="small" />}
              <Typography component="span" sx={{ fontSize: '0.6875rem', lineHeight: 1.15, textAlign: 'center' }}>מועדף</Typography>
            </IconButton>
          </Tooltip>
          {!product.bought && <Tooltip title="מעניין — לקנות בפעם הבאה">
            <IconButton
              size="small"
              onClick={() => onToggleField(product, 'interested')}
              color={product.interested ? 'warning' : 'default'}
              aria-label="מעניין — לקנות בפעם הבאה"
              aria-pressed={Boolean(product.interested)}
              sx={{ flexDirection: 'column', borderRadius: 1, gap: 0.25, px: 0.25, bgcolor: product.interested ? 'action.selected' : 'transparent' }}
            >
              {product.interested ? <BookmarkIcon fontSize="small" /> : <BookmarkBorderIcon fontSize="small" />}
              <Typography component="span" sx={{ fontSize: '0.6875rem', lineHeight: 1.15, textAlign: 'center' }}>לקנייה הבאה</Typography>
            </IconButton>
          </Tooltip>}
          <Tooltip title="נטעם — סומן כטעום או נסקר">
            <IconButton
              size="small"
              onClick={() => onToggleField(product, 'reviewed')}
              color={product.reviewed ? 'info' : 'default'}
              aria-label="נטעם — סומן כטעום או נסקר"
              aria-pressed={Boolean(product.reviewed)}
              sx={{ flexDirection: 'column', borderRadius: 1, gap: 0.25, px: 0.25, bgcolor: product.reviewed ? 'action.selected' : 'transparent' }}
            >
              <TastedIcon fontSize="small" />
              <Typography component="span" sx={{ fontSize: '0.6875rem', lineHeight: 1.15, textAlign: 'center' }}>נטעם</Typography>
            </IconButton>
          </Tooltip>

        </Box>
        <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Tooltip title="ערוך פריט">
            <IconButton size="small" onClick={() => onEdit(product)} aria-label="ערוך פריט">
              <EditIcon />
            </IconButton>
          </Tooltip>
          <Tooltip title="מחק פריט">
            <IconButton size="small" onClick={() => onDelete(product)} color="error" aria-label="מחק פריט">
              <DeleteIcon />
            </IconButton>
          </Tooltip>
        </Box>
      </CardActions>
    </Card>
  );
});

export default ProductCard;
