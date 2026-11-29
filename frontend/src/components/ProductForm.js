import React, { useState, useEffect, useMemo } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  DialogContentText,
  Grid,
  TextField,
  Button,
  IconButton,
  FormControl,
  Select,
  MenuItem,
  FormControlLabel,
  Checkbox,
  Typography,
  Box,
  Chip,
  Autocomplete,
  LinearProgress,
  Tooltip,
  Alert,
} from '@mui/material';
import { Close as CloseIcon } from '@mui/icons-material';
import { api } from '../services/api';
import ProductImage from './ProductImage';
import { isEventProduct } from '../pendingOrders';
import {
  TYPES,
  TYPE_LABELS,
  WINE_TYPES,
  WINE_TYPE_LABELS,
  COUNTRIES,
  COUNTRY_LABELS,
  getLabel,
  compressImage,
} from '../constants';

function ProductForm({ product, onSubmit, onClose, saving = false, formError = '' }) {
  const initialFormData = useMemo(() => ({
    name: product?.name || '',
    description: product?.description || '',
    price: product?.price ?? '',
    quantityBought: product?.quantityBought ?? '',
    alcoholPercent: product?.alcoholPercent ?? '',
    type: product?.type || 'Wine',
    nonAlcoholic: product?.nonAlcoholic || false,
    country: product?.country || '',
    wineType: product?.wineType || '',
    grapeTypes: product?.grapeType || [],
    vintageYear: product?.vintageYear ?? '',
    eventDate: product?.eventDate || '',
    eventCompleted: product?.eventCompleted || false,
    kosher: product?.kosher || false,
    liked: product?.liked || false,
    picture: product?.picture || '',
    dateOfPurchase: product?.dateOfPurchase ? product.dateOfPurchase.split('T')[0] : '',
    estimatedPickupDate: product?.estimatedPickupDate || '',
    pickupStatus: product?.pickupStatus || false,
    reviewed: product?.reviewed || false,
    interested: product?.interested || false,
    stock: product?.stock ?? '',
  }), [product]);

  const [formData, setFormData] = useState(initialFormData);
  const purchased = Boolean(product?.bought || formData.dateOfPurchase || Number(formData.quantityBought) > 0);
  const [grapeInput, setGrapeInput] = useState('');
  const [availableGrapeTypes, setAvailableGrapeTypes] = useState([]);
  const [imageLoading, setImageLoading] = useState(false);
  const [imageChanged, setImageChanged] = useState(false);
  const [errors, setErrors] = useState({});
  const [closeConfirmOpen, setCloseConfirmOpen] = useState(false);

  const hasUnsavedChanges = useMemo(() => {
    return imageChanged || Boolean(grapeInput.trim()) || JSON.stringify(formData) !== JSON.stringify(initialFormData);
  }, [formData, initialFormData, imageChanged, grapeInput]);

  useEffect(() => {
    api.getGrapeTypes().then(setAvailableGrapeTypes).catch(() => {});
  }, []);

  const handleClose = () => {
    if (saving) return;
    if (hasUnsavedChanges) {
      setCloseConfirmOpen(true);
    } else {
      onClose();
    }
  };

  const handleConfirmClose = () => {
    setCloseConfirmOpen(false);
    onClose();
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleImageChange = async (e) => {
    const file = e.target.files[0];
    if (file) {
      setImageLoading(true);
      try {
        const compressed = await compressImage(file, 800, 0.7);
        setFormData(prev => ({ ...prev, picture: compressed }));
        setImageChanged(true);
      } catch (err) {
        console.error('Failed to compress image:', err);
        const reader = new FileReader();
        reader.onloadend = () => {
          setFormData(prev => ({ ...prev, picture: reader.result }));
          setImageChanged(true);
        };
        reader.readAsDataURL(file);
      } finally {
        setImageLoading(false);
      }
    }
  };

  const handleRemoveImage = () => {
    setFormData(prev => ({ ...prev, picture: '' }));
    setImageChanged(true);
  };

  const validateForm = () => {
    const newErrors = {};
    if (formData.vintageYear !== '' && (!Number.isInteger(Number(formData.vintageYear)) || Number(formData.vintageYear) < 1800 || Number(formData.vintageYear) > new Date().getFullYear() + 1)) {
      newErrors.vintageYear = 'יש להזין שנה שלמה בין 1800 לשנה הבאה';
    }

    if (!formData.name.trim()) {
      newErrors.name = 'שם הפריט נדרש';
    }

    if (formData.price !== '' && (!Number.isFinite(Number(formData.price)) || Number(formData.price) < 0)) {
      newErrors.price = 'מחיר לא יכול להיות שלילי';
    }

    if (formData.stock !== '' && (!Number.isInteger(Number(formData.stock)) || Number(formData.stock) < 0)) {
      newErrors.stock = 'המלאי חייב להיות מספר שלם שאינו שלילי';
    }

    if (formData.quantityBought !== '' && (!Number.isInteger(Number(formData.quantityBought)) || Number(formData.quantityBought) < 1)) {
      newErrors.quantityBought = 'הכמות חייבת להיות מספר שלם חיובי';
    }

    if (formData.alcoholPercent !== '' && (!Number.isFinite(Number(formData.alcoholPercent)) || Number(formData.alcoholPercent) <= 0 || Number(formData.alcoholPercent) > 100)) {
      newErrors.alcoholPercent = 'אחוז האלכוהול חייב להיות בין 0 ל־100';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    // An empty field means unknown, not zero. Clearing a previously saved value
    // explicitly removes that value instead of silently retaining it.
    const optionalNumber = (value, previous) => value === ''
      ? (previous == null ? undefined : null)
      : Number(value);
    const purchasedQuantity = formData.quantityBought === '' && !product && purchased
      ? 1
      : optionalNumber(formData.quantityBought, product?.quantityBought);
    const data = {
      ...formData,
      bought: purchased,
      nonAlcoholic: formData.type === 'Other' && formData.nonAlcoholic,
      price: optionalNumber(formData.price, product?.price),
      stock: product ? optionalNumber(formData.stock, product.stock) : purchasedQuantity,
      quantityBought: purchasedQuantity,
      alcoholPercent: optionalNumber(formData.alcoholPercent, product?.alcoholPercent),
      grapeType: [...new Set([...formData.grapeTypes, grapeInput.trim()].filter(Boolean))],
      vintageYear: optionalNumber(formData.vintageYear, product?.vintageYear),
      dateOfPurchase: formData.dateOfPurchase || (product?.dateOfPurchase ? null : undefined),
      estimatedPickupDate: formData.estimatedPickupDate || (product?.estimatedPickupDate ? null : undefined),
      eventDate: formData.eventDate || (product?.eventDate ? null : undefined),
    };

    delete data.grapeTypes;
    if (product && !imageChanged) delete data.picture;
    onSubmit(data);
  };

  return (
    <>
    <Dialog
      open
      onClose={handleClose}
      maxWidth="sm"
      fullWidth
      dir="rtl"
      aria-labelledby="product-form-title"
      PaperProps={{
        dir: 'rtl',
        style: { direction: 'rtl' },
        sx: {
          m: { xs: 1, sm: 2 },
          maxHeight: { xs: 'calc(100% - 16px)', sm: 'calc(100% - 64px)' },
          width: 'calc(100% - 16px)',
          maxWidth: 720,
          borderRadius: 2,
        }
      }}
    >
      <DialogTitle id="product-form-title" sx={{ px: { xs: 1.5, sm: 3 }, py: 1.5, display: 'grid', gridTemplateColumns: '44px 1fr 44px', alignItems: 'center', gap: 1 }}>
        <Box aria-hidden="true" />
        <Typography component="span" sx={{ fontSize: { xs: '1.1rem', sm: '1.25rem' }, fontWeight: 600, textAlign: 'center' }}>
          {product ? 'עריכת פריט' : 'הוספת פריט חדש'}
        </Typography>
        <IconButton onClick={handleClose} aria-label="סגור" disabled={saving} sx={{ width: 44, height: 44 }}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      {formError && <Alert severity="error" sx={{ mx: { xs: 1.5, sm: 2 }, mt: 1 }}>{formError}</Alert>}
      <form onSubmit={handleSubmit} aria-busy={saving} style={{ display: 'flex', flexDirection: 'column', flex: '1 1 auto', minHeight: 0 }}>
        <DialogContent dividers sx={{
          p: { xs: 1.5, sm: 3 },
          '& .MuiInputBase-root:not(.MuiInputBase-multiline)': { minHeight: 44 },
          '& input:not([type="number"]):not([type="date"]), & textarea': { textAlign: 'start' },
          '& input[type="number"], & input[type="date"]': { textAlign: 'center', minWidth: 0 },
          '& .MuiSelect-select.MuiSelect-outlined': { textAlign: 'start', paddingBlock: '10.5px' },
          '& .field-label': { display: 'flex', alignItems: 'center', minHeight: 32, mb: 0.5, fontSize: '0.8125rem', lineHeight: 1.4, textAlign: 'start' },
        }}>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>רק שם הפריט נדרש. אפשר להשלים את שאר הפרטים בהמשך.</Typography>
          <Grid container spacing={2}>
            <Grid item xs={12}>
              <Typography component="h3" variant="subtitle1" sx={{ fontWeight: 600 }}>פרטי הפריט</Typography>
            </Grid>
            <Grid item xs={12}>
              <Typography className="field-label" component="label" htmlFor="product-name" variant="caption" color={errors.name ? 'error' : 'text.secondary'}>שם *</Typography>
              <TextField
                fullWidth
                size="small"
                id="product-name" name="name"
                value={formData.name}
                onChange={handleChange}
                inputProps={{ 'aria-label': 'שם הפריט' }}
                required
                error={!!errors.name}
                helperText={errors.name}
              />
            </Grid>

            <Grid item xs={6}>
              <Typography id="type-label" className="field-label" component="label" htmlFor="type-select" variant="caption" color="text.secondary">סוג משקה</Typography>
              <FormControl fullWidth size="small">
                <Select id="type-select" labelId="type-label" name="type" value={formData.type} onChange={handleChange} inputProps={{ 'aria-label': 'סוג משקה' }} displayEmpty>
                  {TYPES.map(type => <MenuItem key={type} value={type}>{getLabel(type, TYPE_LABELS)}</MenuItem>)}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={6}>
              <Typography id="country-label" className="field-label" component="label" htmlFor="country-select" variant="caption" color="text.secondary">ארץ</Typography>
              <FormControl fullWidth size="small">
                <Select id="country-select" labelId="country-label" name="country" value={formData.country} onChange={handleChange} inputProps={{ 'aria-label': 'ארץ' }} displayEmpty>
                  <MenuItem value="">ארץ</MenuItem>
                  {COUNTRIES.map(country => <MenuItem key={country} value={country}>{getLabel(country, COUNTRY_LABELS)}</MenuItem>)}
                </Select>
              </FormControl>
            </Grid>

            <Grid item xs={6}>
              <Typography component="label" htmlFor="vintage-year-input" className="field-label" variant="caption" color={errors.vintageYear ? 'error' : 'text.secondary'} style={{ textAlign: 'right' }} sx={{ mb: 0.5, display: 'block' }}>שנה / בציר</Typography>
              <TextField
                id="vintage-year-input"
                fullWidth
                size="small"
                name="vintageYear"
                type="number"
                value={formData.vintageYear}
                onChange={handleChange}
                inputProps={{ min: 1800, max: new Date().getFullYear() + 1, step: 1, inputMode: 'numeric' }}
                error={!!errors.vintageYear}
                helperText={errors.vintageYear}
              />
            </Grid>

            {isEventProduct(formData) && (
              <Grid item xs={12}>
                <Typography component="label" htmlFor="event-date-input" className="field-label" variant="caption" style={{ textAlign: 'right' }} sx={{ mb: 0.5, display: 'block' }}>תאריך האירוע</Typography>
                <TextField id="event-date-input" name="eventDate" type="date" size="small" fullWidth value={formData.eventDate} onChange={handleChange} />
                <FormControlLabel control={<Checkbox name="eventCompleted" checked={formData.eventCompleted} onChange={handleChange} />} label="האירוע התקיים" />
              </Grid>
            )}

            {formData.type === 'Wine' && (
              <>
                <Grid item xs={6}>
                  <Typography id="wine-type-label" className="field-label" component="label" htmlFor="wine-type-select" variant="caption" color="text.secondary">סוג יין</Typography>
                  <FormControl fullWidth size="small">
                    <Select id="wine-type-select" labelId="wine-type-label" name="wineType" value={formData.wineType} onChange={handleChange} inputProps={{ 'aria-label': 'סוג יין' }} displayEmpty>
                      <MenuItem value="">סוג יין</MenuItem>
                      {WINE_TYPES.map(type => <MenuItem key={type} value={type}>{getLabel(type, WINE_TYPE_LABELS)}</MenuItem>)}
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={12}>
                  <Typography id="grape-types-label" className="field-label" variant="caption" color="text.secondary" style={{ textAlign: 'right' }} sx={{ mb: 0.5, display: 'block' }}>זני ענבים</Typography>
                  <Autocomplete
                    dir="rtl"
                    style={{ direction: 'rtl' }}
                    multiple
                    freeSolo
                    filterSelectedOptions
                    clearOnBlur={false}
                    options={availableGrapeTypes}
                    value={formData.grapeTypes}
                    inputValue={grapeInput}
                    onInputChange={(_, value) => setGrapeInput(value)}
                    onChange={(_, values) => setFormData(prev => ({
                      ...prev,
                      grapeTypes: [...new Set(values.map(value => value.trim()).filter(Boolean))],
                    }))}
                    size="small"
                    noOptionsText="לא נמצאו זנים"
                    openText="פתח רשימה"
                    closeText="סגור רשימה"
                    clearText="נקה בחירה"
                    sx={{ '& .MuiAutocomplete-input': { textAlign: 'start' } }}
                    renderTags={(values, getTagProps) => values.map((value, index) => (
                      <Chip {...getTagProps({ index })} key={value} label={value} dir="auto" size="small" />
                    ))}
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        inputProps={{ ...params.inputProps, 'aria-labelledby': 'grape-types-label' }}
                        placeholder={formData.grapeTypes.length ? '' : 'חיפוש או הוספת זן'}
                        helperText="בחרו מהרשימה או הקלידו זן חדש ולחצו הוסף זן"
                      />
                    )}
                  />
                  <Button
                    type="button"
                    disabled={!grapeInput.trim() || saving}
                    onClick={() => {
                      const value = grapeInput.trim();
                      if (!value) return;
                      setFormData(prev => ({ ...prev, grapeTypes: [...new Set([...prev.grapeTypes, value])] }));
                      setGrapeInput('');
                    }}
                    sx={{ mt: 0.5, minHeight: 44 }}
                  >הוסף זן</Button>
                </Grid>
              </>
            )}

            <Grid item xs={12}>
              <Typography className="field-label" component="label" htmlFor="product-description" variant="caption" color="text.secondary">תיאור</Typography>
              <TextField
                fullWidth
                size="small"
                id="product-description" name="description"
                value={formData.description}
                onChange={handleChange}
                inputProps={{ 'aria-label': 'תיאור' }}
                multiline
                rows={2}
              />
            </Grid>

            <Grid item xs={12} sx={{ mt: 1, pt: 2, borderTop: 1, borderColor: 'divider' }}>
              <Typography component="h3" variant="subtitle1" sx={{ fontWeight: 600 }}>פרטי רכישה</Typography>
            </Grid>
            <Grid item xs={6} sm={4}>
              <Typography className="field-label" component="label" htmlFor="product-price" variant="caption" color={errors.price ? 'error' : 'text.secondary'}>מחיר כולל לפריט (₪)</Typography>
              <TextField
                fullWidth
                size="small"
                id="product-price" name="price"
                type="number"
                value={formData.price}
                onChange={handleChange}
                inputProps={{ step: 0.01, min: 0, 'aria-label': 'מחיר כולל לפריט' }}
                error={!!errors.price}
                helperText={errors.price}
              />
            </Grid>

            <Grid item xs={6} sm={4}>
              <Typography className="field-label" component="label" htmlFor="product-quantityBought" variant="caption" color={errors.quantityBought ? 'error' : 'text.secondary'}>כמות שנרכשה (יחידות)</Typography>
              <TextField
                fullWidth size="small" id="product-quantityBought" name="quantityBought" type="number"
                value={formData.quantityBought} onChange={handleChange}
                placeholder={product ? undefined : '1'}
                inputProps={{ min: 1, step: 1, 'aria-label': 'כמות שנרכשה' }}
                error={!!errors.quantityBought} helperText={errors.quantityBought || (!product ? 'המלאי יתחיל בכמות הזו' : undefined)}
              />
            </Grid>
            <Grid item xs={6} sm={4}>
              <Typography className="field-label" component="label" htmlFor="product-alcoholPercent" variant="caption" color={errors.alcoholPercent ? 'error' : 'text.secondary'}>אחוז אלכוהול</Typography>
              <TextField
                fullWidth size="small" id="product-alcoholPercent" name="alcoholPercent" type="number"
                value={formData.alcoholPercent} onChange={handleChange}
                inputProps={{ min: 0, max: 100, step: 0.1, 'aria-label': 'אחוז אלכוהול' }}
                error={!!errors.alcoholPercent} helperText={errors.alcoholPercent}
              />
            </Grid>
            {product && (
              <Grid item xs={6}>
                <Typography className="field-label" component="label" htmlFor="product-stock" variant="caption" color={errors.stock ? 'error' : 'text.secondary'}>מלאי</Typography>
                <TextField
                  fullWidth
                  size="small"
                  id="product-stock" name="stock"
                  type="number"
                  value={formData.stock}
                  onChange={handleChange}
                  inputProps={{ min: 0, 'aria-label': 'מלאי' }}
                  error={!!errors.stock}
                  helperText={errors.stock}
                />
              </Grid>
            )}

            <Grid item xs={12} sm={6}>
              <Typography className="field-label" component="label" htmlFor="product-dateOfPurchase" variant="caption" color="text.secondary">תאריך רכישה</Typography>
              <TextField
                fullWidth
                size="small"
                id="product-dateOfPurchase" name="dateOfPurchase"
                type="date"
                value={formData.dateOfPurchase}
                onChange={handleChange}
                inputProps={{ style: { textAlign: 'right' }, 'aria-label': 'תאריך רכישה' }}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <Typography className="field-label" component="label" htmlFor="product-estimatedPickupDate" variant="caption" color="text.secondary">תאריך איסוף משוער (אופציונלי)</Typography>
              <TextField
                fullWidth size="small" id="product-estimatedPickupDate" name="estimatedPickupDate" type="date"
                value={formData.estimatedPickupDate} onChange={handleChange}
                inputProps={{ style: { textAlign: 'right' }, 'aria-label': 'תאריך איסוף משוער' }}
                helperText="תאריך משוער בלבד. ללא תאריך שהוזן, יוצג הטווח המחושב אם קיים."
              />
            </Grid>

            <Grid item xs={12} sx={{ mt: 1, pt: 2, borderTop: 1, borderColor: 'divider' }}>
              <Typography component="h3" variant="subtitle1" sx={{ fontWeight: 600, mb: 1 }}>תמונה</Typography>
              <Button
                variant="outlined"
                component="label"
                fullWidth
                size="small"
                color="primary"
                disabled={imageLoading}
              >
                {imageLoading ? 'מעבד תמונה...' : 'העלאת תמונה'}
                <input type="file" accept="image/*" hidden onChange={handleImageChange} />
              </Button>
              {imageLoading && <LinearProgress sx={{ mt: 1 }} />}
              {(formData.picture || (product?.hasPicture && !imageChanged)) && !imageLoading && (
                <Box sx={{ mt: 1, textAlign: 'center', position: 'relative' }}>
                  {formData.picture ? (
                    <img src={formData.picture} alt="תצוגה מקדימה" style={{ maxWidth: '100%', maxHeight: 150, borderRadius: 4 }} />
                  ) : (
                    <ProductImage product={product} alt="תצוגה מקדימה" eager sx={{ width: 150, height: 150, maxWidth: '100%', mx: 'auto', borderRadius: 1, bgcolor: '#fff' }} />
                  )}
                  <Tooltip title="הסר תמונה">
                    <IconButton
                      size="small"
                      onClick={handleRemoveImage}
                      aria-label="הסר תמונה"
                      sx={{
                        position: 'absolute',
                        top: 4,
                        right: 4,
                        bgcolor: 'background.paper',
                        '&:hover': { bgcolor: 'error.light', color: 'white' },
                      }}
                    >
                      <CloseIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </Box>
              )}
            </Grid>

            <Grid item xs={12} sx={{ mt: 1, pt: 2, borderTop: 1, borderColor: 'divider' }}>
              <Typography component="h3" variant="subtitle1" sx={{ fontWeight: 600, mb: 0.5 }}>סימונים אישיים</Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                הזנת כמות שנרכשה או תאריך רכישה מתעדת רכישה.
              </Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1, '& .MuiFormControlLabel-root': { m: 0, p: 0.5, minHeight: 56, border: 1, borderColor: 'divider', borderRadius: 1, boxSizing: 'border-box', alignItems: 'center' }, '& .MuiFormControlLabel-root > .MuiTypography-root': { minWidth: 0, textAlign: 'start' } }}>
                <FormControlLabel
                  control={<Checkbox name="liked" checked={formData.liked} onChange={handleChange} size="small" />}
                  label={<Typography variant="body2">מועדף</Typography>}
                  sx={{ ml: 0, mr: 0 }}
                />
                {!purchased && <FormControlLabel
                  control={<Checkbox name="interested" checked={formData.interested} onChange={handleChange} size="small" />}
                  label={<Typography variant="body2">מעניין — לקנות בפעם הבאה</Typography>}
                  sx={{ ml: 0, mr: 0 }}
                />}
                <FormControlLabel
                  control={<Checkbox name="reviewed" checked={formData.reviewed} onChange={handleChange} size="small" />}
                  label={<Typography variant="body2">נטעם / נסקר</Typography>}
                  sx={{ ml: 0, mr: 0 }}
                />
                {formData.type === 'Other' && <FormControlLabel
                  control={<Checkbox name="nonAlcoholic" checked={formData.nonAlcoholic} onChange={handleChange} size="small" />}
                  label={<Typography variant="body2">פריט ללא אלכוהול</Typography>}
                />}

                <FormControlLabel
                  control={<Checkbox name="pickupStatus" checked={formData.pickupStatus} onChange={handleChange} size="small" />}
                  label={<Typography variant="body2">נאסף</Typography>}
                  sx={{ ml: 0, mr: 0 }}
                />
                <FormControlLabel
                  control={<Checkbox name="kosher" checked={formData.kosher} onChange={handleChange} size="small" />}
                  label={<Typography variant="body2">כשר</Typography>}
                  sx={{ ml: 0, mr: 0 }}
                />
              </Box>
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ px: { xs: 1.5, sm: 3 }, py: 1.5, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1, '& > :not(:first-of-type)': { margin: 0 }, '& > button': { minHeight: 44 } }}>
          <Button onClick={handleClose} size="small" color="inherit" disabled={saving} sx={{ color: 'text.primary' }}>ביטול</Button>
          <Button type="submit" variant="contained" size="small" color="primary" disabled={saving || imageLoading}>
            {saving ? 'שומר...' : product ? 'שמור' : 'הוסף'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>

    <Dialog
      open={closeConfirmOpen}
      onClose={() => setCloseConfirmOpen(false)}
      dir="rtl"
      PaperProps={{ dir: 'rtl', style: { direction: 'rtl' } }}
    >
      <DialogTitle>שינויים לא נשמרו</DialogTitle>
      <DialogContent>
        <DialogContentText>
          יש לך שינויים שלא נשמרו. האם אתה בטוח שברצונך לסגור?
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setCloseConfirmOpen(false)} color="inherit">המשך לערוך</Button>
        <Button onClick={handleConfirmClose} color="error" variant="contained">סגור בלי לשמור</Button>
      </DialogActions>
    </Dialog>
    </>
  );
}

export default ProductForm;
