import React from 'react';
import { selectedFilterValues } from '../catalogFilters';
import {
  Paper,
  Box,
  Grid,
  Typography,
  TextField,
  FormControl,
  Select,
  MenuItem,
  Button,
  IconButton,
  InputAdornment,
  Collapse,
  Tooltip,
  Checkbox,
  ListItemText,
} from '@mui/material';
import {
  Search as SearchIcon,
  FilterList as FilterListIcon,
  ExpandMore as ExpandMoreIcon,
  ExpandLess as ExpandLessIcon,
  Clear as ClearIcon,
} from '@mui/icons-material';
import {
  TYPES,
  TYPE_LABELS,
  USER_FILTER_OPTIONS,
  COUNTRY_LABELS,
  getLabel,
} from '../constants';

const rtlMenuProps = { PaperProps: { dir: 'rtl' }, MenuListProps: { dir: 'rtl' } };

function FilterPanel({
  filters,
  countries = [],
  onFilterChange,
  onClearFilters,
  hasActiveFilters,
  expanded,
  onToggleExpanded,
}) {
  const types = selectedFilterValues(filters.type);
  const selectedCountries = selectedFilterValues(filters.country).filter(country => countries.includes(country));
  const selectedUserData = USER_FILTER_OPTIONS.filter(option => filters[option.field] === option.value).map(option => option.id);
  return (
    <Paper sx={{ p: { xs: 1, sm: 1.5 }, mb: 2 }} dir="rtl">
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: expanded ? 0.75 : 0 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <IconButton
            size="small"
            onClick={onToggleExpanded}
            aria-label={expanded ? 'הסתר מסננים' : 'הצג מסננים'}
            aria-expanded={expanded}
            aria-controls="catalog-filters"
          >
            {expanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
          </IconButton>
          <FilterListIcon color="action" fontSize="small" />
          <Typography variant="subtitle2" color="text.secondary">
            מסננים {hasActiveFilters && `(פעילים)`}
          </Typography>
        </Box>
        {hasActiveFilters && (
          <Tooltip title="נקה את כל המסננים">
            <Button
              size="small"
              color="inherit"
              onClick={onClearFilters}
              startIcon={<ClearIcon />}
              sx={{ color: 'text.secondary' }}
            >
              נקה הכל
            </Button>
          </Tooltip>
        )}
      </Box>

      <Collapse id="catalog-filters" in={expanded}>
        <Grid container spacing={1} alignItems="center" dir="rtl" sx={{
          '& .MuiOutlinedInput-root': { height: 44, fontSize: '0.875rem' },
          '& .MuiSelect-select.MuiSelect-outlined': { textAlign: 'center !important', paddingInline: '36px !important' },
          '& .MuiInputBase-input': { boxSizing: 'border-box' },
          '& .MuiInputAdornment-root': { position: 'absolute', margin: 0 },
          '& .MuiInputAdornment-positionStart': { insetInlineStart: 12 },
          '& .MuiInputAdornment-positionEnd': { insetInlineEnd: 12 },
          '& input.MuiInputBase-input': { paddingInline: '40px', height: '100%' },
        }}>
          <Grid item xs={12} sm={6} lg={3}>
            <TextField
              fullWidth
              size="small"
              placeholder="חיפוש..."
              value={filters.search}
              onChange={(e) => onFilterChange('search', e.target.value)}
              inputProps={{ style: { textAlign: 'center' }, 'aria-label': 'חיפוש באוסף' }}
              InputProps={{
                endAdornment: filters.search ? (
                  <InputAdornment position="end">
                    <IconButton
                      aria-label="נקה חיפוש"
                      onMouseDown={event => event.preventDefault()}
                      onClick={() => onFilterChange('search', '')}
                      edge="end"
                      size="small"
                    ><ClearIcon /></IconButton>
                  </InputAdornment>
                ) : null,
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon />
                  </InputAdornment>
                ),
              }}
            />
          </Grid>
          <Grid item xs={12} sm={6} lg={3}>
            <FormControl fullWidth size="small">
              <Select
                MenuProps={rtlMenuProps}
                multiple
                value={types}
                onChange={event => {
                  const values = typeof event.target.value === 'string' ? event.target.value.split(',') : event.target.value;
                  onFilterChange('type', values.includes('all') ? [] : values);
                }}
                inputProps={{ 'aria-label': 'סוג משקה' }}
                displayEmpty
                renderValue={values => values.length ? values.map(type => getLabel(type, TYPE_LABELS)).join(', ') : 'כל הסוגים'}
              >
                <MenuItem value="all">כל הסוגים</MenuItem>
                {TYPES.map(type => <MenuItem key={type} value={type}><Checkbox checked={types.includes(type)} size="small" /><ListItemText primary={getLabel(type, TYPE_LABELS)} /></MenuItem>)}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={6} lg={3}>
            <FormControl fullWidth size="small">
              <Select
                MenuProps={rtlMenuProps}
                multiple
                value={selectedCountries}
                onChange={event => {
                  const values = typeof event.target.value === 'string' ? event.target.value.split(',') : event.target.value;
                  onFilterChange('country', values.includes('all') ? [] : values);
                }}
                inputProps={{ 'aria-label': 'ארץ' }}
                displayEmpty
                renderValue={values => values.length ? values.map(country => getLabel(country, COUNTRY_LABELS)).join(', ') : 'כל הארצות'}
              >
                <MenuItem value="all">כל הארצות</MenuItem>
                {[...countries].sort((a, b) => getLabel(a, COUNTRY_LABELS).localeCompare(getLabel(b, COUNTRY_LABELS), 'he')).map(country => <MenuItem key={country} value={country}><Checkbox checked={selectedCountries.includes(country)} size="small" /><ListItemText primary={getLabel(country, COUNTRY_LABELS)} /></MenuItem>)}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={6} lg={3}>
            <FormControl fullWidth size="small">
              <Select
                MenuProps={rtlMenuProps}
                multiple
                value={selectedUserData}
                onChange={event => onFilterChange('userData', typeof event.target.value === 'string' ? event.target.value.split(',') : event.target.value)}
                inputProps={{ 'aria-label': 'נתונים אישיים' }}
                displayEmpty
                renderValue={selected => selected.length ? USER_FILTER_OPTIONS.filter(option => selected.includes(option.id)).map(option => option.label).join(', ') : 'סימונים אישיים: הכל'}
              >
                <MenuItem value="all">כל הסימונים</MenuItem>
                {USER_FILTER_OPTIONS.map(option => (
                  <MenuItem key={option.id} value={option.id}>
                    <Checkbox checked={selectedUserData.includes(option.id)} size="small" />
                    <ListItemText primary={option.label} />
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
        </Grid>
      </Collapse>
    </Paper>
  );
}

export default FilterPanel;
