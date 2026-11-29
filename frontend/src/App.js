import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { api } from './services/api';
import createCache from '@emotion/cache';
import { CacheProvider } from '@emotion/react';
import rtlPlugin from 'stylis-plugin-rtl';
import { prefixer } from 'stylis';
import {
  ThemeProvider,
  createTheme,
  CssBaseline,
  Container,
  Box,
  Grid,
  Paper,
  AppBar,
  Toolbar,
  Typography,
  Button,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  DialogContentText,
  CircularProgress,
  Alert,
  Snackbar,
  Tooltip,
  useMediaQuery,
} from '@mui/material';
import {
  Add as AddIcon,
  Logout as LogoutIcon,
  Lock as LockIcon,
  DarkMode as DarkModeIcon,
  LightMode as LightModeIcon,
  Clear as ClearIcon,
  WineBar as WineBarIcon,
  SearchOff as SearchOffIcon,
} from '@mui/icons-material';

import { AuthForm, ProductForm, ProductDetailsDialog, FilterPanel, PendingOrders, WindowedProductGrid } from './components';
import { DEFAULT_FILTERS } from './constants';
import { getPendingOrders } from './pendingOrders';
import { compactProduct, filterAndSortProducts, countryOptionsForType, userDataFilters, selectedFilterValues } from './catalogFilters';
import { formatWholeMoney } from './formatters';
import ProjectComparisonDialog from './components/ProjectComparisonDialog';
import ChangePasswordDialog from './components/ChangePasswordDialog';
import { groupProductRecords } from './productFamilies';

// Create RTL cache
const cacheRtl = createCache({
  key: 'muirtl',
  stylisPlugins: [prefixer, rtlPlugin],
});

const statCardSx = {
  p: { xs: 1, sm: 1.25 },
  textAlign: 'center',
  height: '100%',
  boxSizing: 'border-box',
  display: 'flex',
  flexDirection: 'column',
  minHeight: 96,
  gap: 0.5,
  fontVariantNumeric: 'tabular-nums',
  alignItems: 'center',
  justifyContent: 'center',
  columnGap: 1,
};

const statLabelSx = { fontSize: { xs: '0.75rem', sm: '0.875rem' }, minHeight: '2.8em', display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1.4 };

const pageContainerSx = {
  width: { xs: '100%', md: '80%' },
  px: { xs: 1, sm: 2, md: 3 },
};

const statsFromResponse = data => ({
  totalCount: data.totalCount || 0,
  totalSpent: data.totalSpent || 0,
  totalLiked: data.totalLiked ?? 0,
  totalReviewed: data.totalReviewed ?? 0,
  totalStock: data.totalStock ?? 0,
  stockItems: data.stockItems ?? 0,
  inStockCount: data.inStockCount,
  countryOptions: data.countryOptions || [],
  totalItems: data.totalItems || 0,
  yearlyStats: data.yearlyStats || [],
});

const getTheme = (mode) => createTheme({
  direction: 'rtl',
  palette: {
    mode,
    primary: {
      main: mode === 'dark' ? '#c57582' : '#722f37',
      contrastText: mode === 'dark' ? '#251719' : '#ffffff',
    },
    secondary: {
      main: '#4A0E1E',
    },
    ...(mode === 'light'
      ? {
          background: {
            default: '#f5f5f5',
            paper: '#ffffff',
          },
        }
      : {
          background: {
            default: '#121212',
            paper: '#1e1e1e',
          },
        }),
  },
  typography: {
    fontFamily: '"Roboto", "Helvetica", "Arial", sans-serif',
  },
  components: {
    MuiButton: { styleOverrides: { root: { minHeight: 44, lineHeight: 1.4, textAlign: 'center', alignItems: 'center', justifyContent: 'center' } } },
    MuiOutlinedInput: {
      styleOverrides: {
        input: {
          textAlign: 'start',
          '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': {
            WebkitAppearance: 'none',
            margin: 0,
          },
          '&[type=number]': {
            MozAppearance: 'textfield',
          },
        },
      },
    },
    MuiSelect: {
      styleOverrides: {
        select: {
          textAlign: 'left',
          paddingRight: '32px !important',
          paddingLeft: '14px !important',
        },
        icon: {
          right: 7,
          left: 'auto',
        },
      },
    },
    MuiMenuItem: {
      styleOverrides: {
        root: {
          textAlign: 'start',
          justifyContent: 'flex-start',
          '& .MuiListItemText-root': { textAlign: 'start' },
        },
      },
    },
    MuiMenu: {
      defaultProps: {
        PaperProps: { dir: 'rtl' },
        MenuListProps: { dir: 'rtl' },
      },
    },
    MuiInputAdornment: {
      styleOverrides: {
        positionStart: {
          marginLeft: 0,
          marginRight: 8,
        },
      },
    },
    MuiFormControlLabel: {
      styleOverrides: {
        root: {
          marginRight: 16,
          marginLeft: -11,
        },
      },
    },
    MuiDialogActions: {
      styleOverrides: {
        root: {
          flexDirection: 'row-reverse',
          justifyContent: 'flex-start',
        },
      },
    },
  },
});

function App() {
  const prefersDarkMode = useMediaQuery('(prefers-color-scheme: dark)');
  const [mode, setMode] = useState(() => {
    const saved = localStorage.getItem('themeMode');
    return saved || (prefersDarkMode ? 'dark' : 'light');
  });

  const theme = useMemo(() => getTheme(mode), [mode]);

  const toggleDarkMode = () => {
    const newMode = mode === 'light' ? 'dark' : 'light';
    setMode(newMode);
    localStorage.setItem('themeMode', newMode);
  };

  const [user, setUser] = useState(null);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [authNotice, setAuthNotice] = useState('');
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState('');
  const [authRetry, setAuthRetry] = useState(0);
  const [allProducts, setAllProducts] = useState([]);
  const [stats, setStats] = useState({ totalCount: 0, totalSpent: 0, totalLiked: 0, totalReviewed: 0, totalStock: 0, stockItems: 0, totalItems: 0, yearlyStats: [] });
  const [hasLoadedStats, setHasLoadedStats] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [comparisonOpen, setComparisonOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [editingProduct, setEditingProduct] = useState(null);
  const [detailProductId, setDetailProductId] = useState(null);
  const [detailRecords, setDetailRecords] = useState([]);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [deleteConfirm, setDeleteConfirm] = useState({ open: false, product: null });
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });
  const [filtersExpanded, setFiltersExpanded] = useState(true);
  const [catalogView, setCatalogView] = useState('purchased');
  const catalogScopeRef = useRef('purchased');
  const completeCatalogRef = useRef(false);
  const activeRequestRef = useRef(null);
  const statsRequestRef = useRef(0);

  useEffect(() => {
    let current = true;
    const token = localStorage.getItem('token');
    if (token) {
      setAuthLoading(true);
      setAuthError('');
      api.getMe()
        .then(userData => {
          if (current) setUser(userData);
        })
        .catch(err => {
          if (!current) return;
          if (err.status === 401 || err.status === 403 || err.status === 404) {
            localStorage.removeItem('token');
            setUser(null);
          } else {
            setAuthError('לא ניתן להתחבר לשרת. יש לבדוק שהשרת פועל ולנסות שוב.');
          }
        })
        .finally(() => {
          if (current) setAuthLoading(false);
        });
    } else {
      setAuthLoading(false);
    }
    return () => { current = false; };
  }, [authRetry]);

  const fetchProducts = useCallback(async () => {
    if (!user) return;
    activeRequestRef.current?.abort();
    const controller = new AbortController();
    activeRequestRef.current = controller;
    try {
      setLoading(true);
      const scope = catalogScopeRef.current;
      const data = await api.getProducts({ compact: true, ...(scope === 'purchased' && { purchased: true }) }, { signal: controller.signal });
      if (controller.signal.aborted) return;
      completeCatalogRef.current = scope === 'all';
      setAllProducts((data.products || []).map(compactProduct));
      setStats(statsFromResponse(data));
      setHasLoadedStats(true);
      setError(null);
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err.message === 'Unauthorized') {
        localStorage.removeItem('token');
        setUser(null);
      } else {
        setError('לא ניתן לטעון את הפריטים. יש לנסות שוב.');
      }
    } finally {
      if (activeRequestRef.current === controller) {
        activeRequestRef.current = null;
        setLoading(false);
      }
    }
  }, [user]);

  useEffect(() => {
    if (!user) return undefined;
    activeRequestRef.current?.abort();
    fetchProducts();
    return () => {
      activeRequestRef.current?.abort();
    };
  }, [fetchProducts, user]);

  const handleLogout = useCallback(() => {
    setPasswordOpen(false);
    activeRequestRef.current?.abort();
    statsRequestRef.current += 1;
    localStorage.removeItem('token');
    setUser(null);
    catalogScopeRef.current = 'purchased';
    completeCatalogRef.current = false;
    setCatalogView('purchased');
    setFilters(DEFAULT_FILTERS);
    setAllProducts([]);
    setDetailProductId(null);
    setStats({ totalCount: 0, totalSpent: 0, totalLiked: 0, totalReviewed: 0, totalStock: 0, stockItems: 0, totalItems: 0, yearlyStats: [] });
    setHasLoadedStats(false);
    setLoading(true);
  }, []);

  useEffect(() => {
    window.addEventListener('wine-session-expired', handleLogout);
    return () => window.removeEventListener('wine-session-expired', handleLogout);
  }, [handleLogout]);

  const handleFilterChange = (key, value) => {
    if (key === 'userData') {
      setFilters(previous => ({ ...previous, ...userDataFilters(value) }));
      return;
    }
    setFilters(prev => ({ ...prev, [key]: value, ...(key === 'type' ? { ...(!selectedFilterValues(value).includes('Wine') ? { wineType: '' } : {}), country: selectedFilterValues(prev.country).filter(country => countryOptionsForType(stats.countryOptions, value).includes(country)) } : {}) }));
  };

  const handleClearFilters = () => {
    setFilters(DEFAULT_FILTERS);
    handleCatalogViewChange('purchased');
  };

  const handleCatalogViewChange = (view) => {
    if (view === 'pending') setFilters(DEFAULT_FILTERS);
    const scope = view === 'all' || view === 'stock' ? 'all' : 'purchased';
    if (!completeCatalogRef.current && (catalogScopeRef.current !== scope || (scope === 'all' && !activeRequestRef.current))) {
      catalogScopeRef.current = scope;
      fetchProducts();
    }
    setCatalogView(view);
  };

  const hasActiveFilters = useMemo(() => {
    return filters.search || selectedFilterValues(filters.type).length > 0 || selectedFilterValues(filters.country).length > 0 || filters.wineType ||
      filters.fav || filters.purchased || filters.reviewed || filters.interested ||
      filters.sortBy !== DEFAULT_FILTERS.sortBy || filters.order !== DEFAULT_FILTERS.order;
  }, [filters]);

  // Keyboard shortcut for Add New (Ctrl+N)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'n' && user && !showForm) {
        e.preventDefault();
        handleAddNew();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [user, showForm]);

  const handleAddNew = () => {
    setEditingProduct(null);
    setFormError('');
    setShowForm(true);
  };

  const handleEdit = (product) => {
    setEditingProduct(product);
    setFormError('');
    setShowForm(true);
  };

  const showSnackbar = (message, severity = 'success') => {
    setSnackbar({ open: true, message, severity });
  };

  const refreshStats = async () => {
    const request = ++statsRequestRef.current;
    try {
      const data = await api.getProducts({ limit: 0 });
      if (request === statsRequestRef.current) setStats(statsFromResponse(data));
    } catch {
      if (request === statsRequestRef.current) showSnackbar('הפריט נשמר, אך לא ניתן לעדכן את הסיכום. יש לרענן את הדף.', 'warning');
    }
  };

  const handleDeleteClick = (product) => {
    setDeleteConfirm({ open: true, product });
  };

  const handleDeleteConfirm = async () => {
    const product = deleteConfirm.product;
    setDeleteConfirm({ open: false, product: null });
    if (product) {
      try {
        await api.deleteProduct(product._id);
        setAllProducts(previous => previous.filter(item => item._id !== product._id));
        showSnackbar('הפריט נמחק בהצלחה');
        refreshStats();
      } catch (err) {
        showSnackbar('לא ניתן למחוק את הפריט. יש לנסות שוב.', 'error');
      }
    }
  };

  const handleDeleteCancel = () => {
    setDeleteConfirm({ open: false, product: null });
  };

  const handleFormClose = () => {
    setShowForm(false);
    setEditingProduct(null);
    setFormError('');
  };

  const handleFormSubmit = async (productData) => {
    if (saving) return;
    setSaving(true);
    setFormError('');
    try {
      let result;
      if (editingProduct) {
        result = await api.updateProduct(editingProduct._id, productData);
        applyUpdatedProducts([result]);
        showSnackbar('הפריט עודכן בהצלחה');
      } else {
        result = await api.createProduct(productData);
        setAllProducts(previous => [compactProduct(result), ...previous]);
        showSnackbar('הפריט נוסף בהצלחה');
      }
      handleFormClose();
      refreshStats();
    } catch (err) {
      if (err.message.includes('duplicate') || err.message.includes('409') || err.message.includes('exists')) {
        setFormError('פריט עם שם זה כבר קיים');
      } else {
        setFormError('לא ניתן לשמור את הפריט. יש לנסות שוב.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleStockChange = async (product, stock) => {
    try {
      const updated = await api.updateProduct(product._id, { stock });
      applyUpdatedProducts([updated]);
      setDetailRecords(previous => previous.map(record => record._id === updated._id ? { ...record, stock: updated.stock } : record));
      refreshStats();
      return updated;
    } catch {
      showSnackbar('לא ניתן לעדכן את המלאי. יש לנסות שוב.', 'error');
    }
  };

  const handleToggleField = async (product, field) => {
    try {
      const updated = await api.updateProduct(product._id, { [field]: !product[field] });
      applyUpdatedProducts([updated]);
      if (['bought', 'liked', 'reviewed'].includes(field)) refreshStats();
      return updated;
    } catch (err) {
      showSnackbar('לא ניתן לעדכן את הפריט. יש לנסות שוב.', 'error');
    }
  };

  const applyUpdatedProducts = (updates) => {
    const byId = new Map(updates.map(product => [product._id, compactProduct(product)]));
    setAllProducts(previous => previous.map(product => byId.get(product._id) || product));
  };

  const handleOrderStatusUpdate = async (order, status) => {
    const updatedAt = new Date().toISOString();
    const results = await Promise.allSettled(order.items.map(({ product }) => api.updateProduct(product._id, {
      'importMetadata.orderStatus': status,
      'importMetadata.orderStatusUpdatedAt': updatedAt,
      'importMetadata.orderStatusSource': 'manual',
    })));
    const updated = results.filter(result => result.status === 'fulfilled').map(result => result.value);
    applyUpdatedProducts(updated);
    if (updated.length !== results.length) {
      throw new Error(`עודכנו ${updated.length} מתוך ${results.length} פריטים. יש לנסות שוב.`);
    }
    showSnackbar('סטטוס ההזמנה עודכן');
  };

  const handleReceiveProduct = async (product) => {
    const updated = await api.updateProduct(product._id, { pickupStatus: true });
    applyUpdatedProducts([updated]);
    showSnackbar('הפריט סומן כהתקבל');
  };

  const pendingOrders = useMemo(() => getPendingOrders(allProducts), [allProducts]);
  const products = useMemo(() => filterAndSortProducts(allProducts, filters), [allProducts, filters]);
  const availableCountries = useMemo(() => countryOptionsForType(stats.countryOptions, filters.type), [stats.countryOptions, filters.type]);
  useEffect(() => {
    const selected = selectedFilterValues(filters.country);
    if (hasLoadedStats && selected.some(country => !availableCountries.includes(country))) {
      setFilters(previous => ({ ...previous, country: selectedFilterValues(previous.country).filter(country => availableCountries.includes(country)) }));
    }
  }, [hasLoadedStats, availableCountries, filters.country]);
  const detailProduct = allProducts.find(product => product._id === detailProductId) || detailRecords.find(product => product._id === detailProductId) || null;
  const detailWineId = detailProduct?.wineIdentityId;
  useEffect(() => {
    setDetailRecords([]);
    if (!detailProductId || !detailWineId) return undefined;
    const controller = new AbortController();
    api.getProductFamily(detailProductId, { signal: controller.signal }).then(records => {
      if (!controller.signal.aborted) setDetailRecords(records);
    }).catch(() => {
      if (!controller.signal.aborted) setSnackbar({ open: true, message: 'לא ניתן לטעון את יתר הבצירים. סגרו ונסו שוב.', severity: 'error' });
    });
    return () => controller.abort();
  }, [detailProductId, detailWineId]);
  const purchasedProducts = products.filter(product => product.bought);
  const inStockProducts = products.filter(product => typeof product.stock === 'number' && product.stock > 0);
  const visibleProducts = catalogView === 'purchased' ? purchasedProducts : catalogView === 'stock' ? inStockProducts : products;
  const familyCounts = useMemo(() => ({ all: groupProductRecords(products).length, purchased: groupProductRecords(products.filter(product => product.bought)).length, stock: groupProductRecords(products.filter(product => typeof product.stock === 'number' && product.stock > 0)).length }), [products]);

  if (authLoading) {
    return (
      <CacheProvider value={cacheRtl}>
        <ThemeProvider theme={theme}>
          <CssBaseline />
          <Box dir="rtl" display="flex" justifyContent="center" alignItems="center" minHeight="100vh">
            <CircularProgress />
          </Box>
        </ThemeProvider>
      </CacheProvider>
    );
  }

  if (authError) {
    return (
      <CacheProvider value={cacheRtl}>
        <ThemeProvider theme={theme}>
          <CssBaseline />
          <Box dir="rtl" display="flex" justifyContent="center" alignItems="center" minHeight="100vh" p={2}>
            <Alert severity="error" action={<Button color="inherit" onClick={() => setAuthRetry(value => value + 1)}>נסה שוב</Button>}>
              {authError}
            </Alert>
          </Box>
        </ThemeProvider>
      </CacheProvider>
    );
  }

  if (!user) {
    return (
      <CacheProvider value={cacheRtl}>
        <ThemeProvider theme={theme}>
          <CssBaseline />
          <AuthForm onSuccess={(userData) => { setAuthNotice(''); setUser(userData); }} mode={mode} toggleDarkMode={toggleDarkMode} notice={authNotice} />
        </ThemeProvider>
      </CacheProvider>
    );
  }

  return (
    <CacheProvider value={cacheRtl}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <Box dir="rtl" sx={{ flexGrow: 1 }}>
          <AppBar position="sticky">
            <Container maxWidth={false} sx={pageContainerSx}>
              <Toolbar disableGutters sx={{ minHeight: { xs: 56, sm: 64 }, gap: { xs: 0.5, sm: 1 }, flexWrap: 'wrap', py: { xs: 1, sm: 0 } }}>
                <Typography variant="h6" component="div" sx={{ fontSize: { xs: '0.95rem', sm: '1.2rem' }, fontWeight: 600, whiteSpace: 'nowrap', textAlign: 'center' }}>
                  מעקב יינות ומשקאות
                </Typography>
                <Box sx={{ flexGrow: 1 }} />
                <Typography variant="body2" sx={{ display: { xs: 'none', sm: 'block' }, maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  שלום, {user.username}
                </Typography>
                <Tooltip title={mode === 'light' ? 'מצב כהה' : 'מצב בהיר'}>
                  <IconButton color="inherit" onClick={toggleDarkMode} aria-label={mode === 'light' ? 'מצב כהה' : 'מצב בהיר'} size="small">
                    {mode === 'light' ? <DarkModeIcon /> : <LightModeIcon />}
                  </IconButton>
                </Tooltip>
                <Box role="group" aria-label="פעולות אוסף" sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1, order: { xs: 1, sm: 0 }, flexBasis: { xs: '100%', sm: 'auto' }, width: { xs: '100%', sm: 'auto' } }}>
                <Tooltip title="הוסף פריט חדש (Ctrl+N)">
                  <Button variant="contained" onClick={handleAddNew} aria-label="הוסף פריט חדש" sx={{ minWidth: 0, minHeight: 44, px: { xs: 1.25, sm: 2 }, gap: 0.5, whiteSpace: 'nowrap', fontWeight: 700, bgcolor: mode === 'dark' ? '#9b4c5b' : '#4a0e1e', color: '#fff', border: '1px solid rgba(255,255,255,0.35)', boxShadow: 'none', '&:hover': { bgcolor: mode === 'dark' ? '#af5b6a' : '#5f1b2b', boxShadow: 1 } }}>
                    <AddIcon fontSize="small" />
                    <Box component="span" sx={{ display: { xs: 'inline', sm: 'none' } }}>הוסף חדש</Box>
                    <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>הוסף חדש</Box>
                  </Button>
                </Tooltip>
                  <Button variant="outlined" color="inherit" onClick={() => setComparisonOpen(true)} sx={{ minHeight: 44, px: 1.25, whiteSpace: 'nowrap' }}>השוואת פרויקט</Button>
                </Box>
                <Tooltip title="יציאה">
                  <Button color="inherit" onClick={handleLogout} size="small" aria-label="יציאה" sx={{ minWidth: 0, px: { xs: 0.5, sm: 1 }, gap: 0.5, whiteSpace: 'nowrap' }}>
                    <LogoutIcon fontSize="small" />
                    <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>יציאה</Box>
                  </Button>
                </Tooltip>
                <Tooltip title="שינוי סיסמה">
                  <IconButton color="inherit" size="small" aria-label="שינוי סיסמה" onClick={() => setPasswordOpen(true)}><LockIcon fontSize="small" /></IconButton>
                </Tooltip>
              </Toolbar>
            </Container>
          </AppBar>

          <Container maxWidth={false} sx={{ ...pageContainerSx, mt: 2, mb: 3 }}>
            {/* Stats Bar */}
            {hasLoadedStats && <Grid container spacing={1} sx={{ mb: 2 }}>
              <Grid item xs={6} sm={3}>
                <Paper sx={statCardSx}>
                  <Typography variant="h5" sx={{ fontSize: { xs: '1.1rem', sm: '1.25rem' } }} color="primary">{stats.totalItems}</Typography>
                  <Typography variant="body2" sx={statLabelSx} color="text.secondary">סה״כ יחידות שנרכשו</Typography>
                </Paper>
              </Grid>
              <Grid item xs={6} sm={3}>
                <Paper sx={statCardSx}>
                  <Typography variant="h5" sx={{ fontSize: { xs: '1.1rem', sm: '1.25rem' } }} color="primary">{formatWholeMoney(stats.totalSpent)}</Typography>
                  <Typography variant="body2" sx={statLabelSx} color="text.secondary">סה״כ הוצאות</Typography>
                </Paper>
              </Grid>
              <Grid item xs={6} sm={3}>
                <Paper sx={statCardSx}>
                  <Typography variant="h5" sx={{ fontSize: { xs: '1.1rem', sm: '1.25rem' } }} color="primary">{stats.totalLiked}</Typography>
                  <Typography variant="body2" sx={statLabelSx} color="text.secondary">סה״כ מועדפים</Typography>
                </Paper>
              </Grid>
              <Grid item xs={6} sm={3}>
                <Paper sx={statCardSx}>
                  <Typography variant="h5" sx={{ fontSize: { xs: '1.1rem', sm: '1.25rem' } }} color="primary">{stats.totalReviewed}</Typography>
                  <Typography variant="body2" sx={statLabelSx} color="text.secondary">סה״כ מוצרים שנטעמו</Typography>
                </Paper>
              </Grid>
            </Grid>}

            {/* Yearly Stats */}
            {hasLoadedStats && stats.yearlyStats.length > 0 && (
              <Paper sx={{ p: { xs: 1.25, sm: 1.5 }, mb: 2 }}>
                <Box sx={{ display: 'flex', flexDirection: { xs: 'column', lg: 'row' }, alignItems: { xs: 'stretch', lg: 'center' }, gap: { xs: 1, lg: 2 } }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600, whiteSpace: 'nowrap', textAlign: 'center' }}>מחיר פריטים לפי שנה</Typography>
                  <Box sx={{
                    flex: 1,
                    display: 'grid',
                    gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(4, minmax(0, 1fr))' },
                    rowGap: 1,
                    '& > :nth-of-type(2n)': { borderInlineStartWidth: { xs: 1, sm: 0 }, borderInlineStartStyle: 'solid', borderInlineStartColor: theme => theme.palette.divider },
                    '& > :not(:nth-of-type(4n + 1))': { borderInlineStartWidth: { sm: 1 }, borderInlineStartStyle: 'solid', borderInlineStartColor: theme => theme.palette.divider },
                  }}>
                    {stats.yearlyStats.map(year => (
                      <Box key={year._id} sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', px: 1, py: 0.5 }}>
                        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>{year._id}</Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
                          <Box component="span" dir="ltr" sx={{ color: 'primary.main', display: 'inline-block' }}>{formatWholeMoney(year.spent)}</Box>
                          {' · '}{year.count} פריטים
                        </Typography>
                      </Box>
                    ))}
                  </Box>
                </Box>
              </Paper>
            )}

            {/* Filters */}
            {catalogView !== 'pending' && (
              <FilterPanel
                filters={filters}
                countries={availableCountries}
                onFilterChange={handleFilterChange}
                onClearFilters={handleClearFilters}
                hasActiveFilters={hasActiveFilters}
                expanded={filtersExpanded}
                onToggleExpanded={() => setFiltersExpanded(!filtersExpanded)}
              />
            )}

            {error && (
              <Alert severity="error" sx={{ mb: 2 }} action={<Button color="inherit" onClick={fetchProducts}>נסה שוב</Button>}>
                {error}
              </Alert>
            )}

            {(!error || hasLoadedStats) && <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(4, minmax(0, 1fr))' }, gap: 1, mb: 2, '& > button': { minHeight: 48, px: 1, fontSize: '0.875rem', minWidth: 0 } }}>
              {[
                ['all', `כל המוצרים${completeCatalogRef.current || !hasActiveFilters ? ` (${completeCatalogRef.current ? familyCounts.all : stats.totalCount})` : ''}`],
                ['purchased', `המוצרים שרכשתי (${familyCounts.purchased})`],
                ['stock', `במלאי${completeCatalogRef.current ? ` (${familyCounts.stock})` : !hasActiveFilters && stats.inStockCount != null ? ` (${stats.inStockCount})` : ''}`],
                ['pending', `הזמנות ממתינות (${pendingOrders.length})`],
              ].map(([value, label]) => (
                <Button key={value} size="small" variant={catalogView === value ? 'contained' : 'outlined'} aria-pressed={catalogView === value} onClick={() => handleCatalogViewChange(value)}>{label}</Button>
              ))}
            </Box>}

            {loading ? (
              <Box display="flex" justifyContent="center" py={4}>
                <CircularProgress />
              </Box>
            ) : error ? null : catalogView === 'pending' ? (
              <PendingOrders orders={pendingOrders} onUpdateStatus={handleOrderStatusUpdate} onReceive={handleReceiveProduct} onOpenProduct={product => setDetailProductId(product._id)} />
            ) : visibleProducts.length === 0 ? (
              <Paper sx={{ p: 6, textAlign: 'center' }}>
                <Box sx={{ mb: 2 }}>
                  {hasActiveFilters || catalogView === 'stock' || catalogView === 'purchased' ? (
                    <SearchOffIcon sx={{ fontSize: 64, color: 'text.disabled' }} />
                  ) : (
                    <WineBarIcon sx={{ fontSize: 64, color: 'text.disabled' }} />
                  )}
                </Box>
                <Typography variant="h6" color="text.secondary" gutterBottom>
                  {catalogView === 'stock' ? 'אין מוצרים במלאי' : catalogView === 'purchased' ? 'אין מוצרים שנרכשו התואמים למסננים' : hasActiveFilters ? 'לא נמצאו פריטים התואמים לחיפוש' : 'האוסף שלך ריק'}
                </Typography>
                <Typography variant="body2" color="text.disabled" sx={{ mb: 2 }}>
                  {catalogView === 'stock' ? 'אפשר לעבור לכל המוצרים או לעדכן את המלאי' : catalogView === 'purchased' ? 'אפשר לעבור לכל המוצרים או לשנות את המסננים' : hasActiveFilters ? 'נסה לשנות את המסננים או לנקות את החיפוש' : 'הוסף את הבקבוק הראשון לאוסף!'}
                </Typography>
                {catalogView === 'stock' || catalogView === 'purchased' ? (
                  <Button variant="outlined" onClick={() => handleCatalogViewChange('all')}>כל המוצרים</Button>
                ) : hasActiveFilters ? (
                  <Button variant="outlined" onClick={handleClearFilters} startIcon={<ClearIcon />}>
                    נקה מסננים
                  </Button>
                ) : (
                  <Button variant="contained" onClick={handleAddNew} startIcon={<AddIcon />}>
                    הוסף פריט ראשון
                  </Button>
                )}
              </Paper>
            ) : (
              <WindowedProductGrid products={visibleProducts} catalogProducts={allProducts} onEdit={handleEdit} onDelete={handleDeleteClick} onToggleField={handleToggleField} onOpenProduct={product => setDetailProductId(product._id)} />
            )}
          </Container>

          <ProjectComparisonDialog onCatalogUpdated={fetchProducts} onStockChange={handleStockChange} open={comparisonOpen} onClose={() => setComparisonOpen(false)} onEdit={handleEdit} onDelete={handleDeleteClick} onToggleField={handleToggleField} />
          <ProductDetailsDialog
            product={detailProduct}
            onStockChange={handleStockChange}
            products={detailRecords}
            onClose={() => setDetailProductId(null)}
            onEdit={handleEdit}
            onDelete={handleDeleteClick}
            onToggleField={async (product, field) => {
              const updated = await handleToggleField(product, field);
              if (updated) setDetailRecords(previous => previous.map(record => record._id === updated._id ? updated : record));
              return updated;
            }}
          />

          {showForm && (
            <ProductForm
              product={editingProduct}
              onSubmit={handleFormSubmit}
              onClose={handleFormClose}
              saving={saving}
              formError={formError}
            />
          )}

          {passwordOpen && <ChangePasswordDialog onClose={() => setPasswordOpen(false)} onChanged={() => { setAuthNotice('הסיסמה עודכנה. יש להתחבר עם הסיסמה החדשה'); handleLogout(); }} />}

          {/* Delete Confirmation Dialog */}
          <Dialog
            open={deleteConfirm.open}
            onClose={handleDeleteCancel}
            dir="rtl"
            PaperProps={{ sx: { direction: 'rtl' } }}
          >
            <DialogTitle>אישור מחיקה</DialogTitle>
            <DialogContent>
              <DialogContentText>
                האם למחוק את "{deleteConfirm.product?.name}"?
              </DialogContentText>
            </DialogContent>
            <DialogActions>
              <Button onClick={handleDeleteCancel} color="inherit">ביטול</Button>
              <Button onClick={handleDeleteConfirm} color="error" variant="contained">מחק</Button>
            </DialogActions>
          </Dialog>

          {/* Snackbar for notifications */}
          <Snackbar
            open={snackbar.open}
            autoHideDuration={4000}
            onClose={() => setSnackbar(prev => ({ ...prev, open: false }))}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
          >
            <Alert
              onClose={() => setSnackbar(prev => ({ ...prev, open: false }))}
              severity={snackbar.severity}
              variant="filled"
              sx={{ width: '100%' }}
            >
              {snackbar.message}
            </Alert>
          </Snackbar>
        </Box>
      </ThemeProvider>
    </CacheProvider>
  );
}

export default App;
