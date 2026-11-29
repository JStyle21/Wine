import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Box, Grid, useMediaQuery, useTheme } from '@mui/material';
import { useWindowVirtualizer } from '@tanstack/react-virtual';
import ProductCard from './ProductCard';
import { familySummary, groupProductRecords } from '../productFamilies';

function WindowedProductGrid({ products, catalogProducts = products, onEdit, onDelete, onToggleField, onOpenProduct }) {
  const families = useMemo(() => new Map(groupProductRecords(catalogProducts).flatMap(group => group.records.map(record => [record._id, group.records]))), [catalogProducts]);
  const cards = useMemo(() => groupProductRecords(products).map(group => familySummary(families.get(group.records[0]._id) || group.records)), [products, families]);
  const theme = useTheme();
  const sm = useMediaQuery(theme.breakpoints.up('sm'));
  const md = useMediaQuery(theme.breakpoints.up('md'));
  const lg = useMediaQuery(theme.breakpoints.up('lg'));
  const columns = lg ? 4 : md ? 3 : sm ? 2 : 1;
  const listRef = useRef(null);
  const [scrollMargin, setScrollMargin] = useState(0);
  const rowCount = Math.ceil(cards.length / columns);
  const virtualizer = useWindowVirtualizer({
    count: rowCount,
    estimateSize: () => 560,
    overscan: 2,
    scrollMargin,
    getItemKey: index => cards[index * columns]?._id || index,
  });

  useLayoutEffect(() => {
    const updateOffset = () => {
      if (!listRef.current) return;
      const offset = listRef.current.getBoundingClientRect().top + window.scrollY;
      setScrollMargin(previous => Math.abs(previous - offset) > 1 ? offset : previous);
    };
    updateOffset();
    window.addEventListener('resize', updateOffset);
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateOffset) : null;
    if (observer && listRef.current?.parentElement) observer.observe(listRef.current.parentElement);
    return () => {
      window.removeEventListener('resize', updateOffset);
      observer?.disconnect();
    };
  }, [columns, products.length]);

  useEffect(() => { virtualizer.measure(); }, [columns, virtualizer]);

  return (
    <Box ref={listRef} role="list" aria-label="רשימת מוצרים" sx={{ position: 'relative', width: '100%', height: virtualizer.getTotalSize() }}>
      {virtualizer.getVirtualItems().map(row => (
        <Box
          key={row.key}
          data-index={row.index}
          ref={virtualizer.measureElement}
          sx={{ position: 'absolute', top: 0, left: 0, width: '100%', pb: { xs: 1, sm: 2, md: 3 } }}
          style={{ transform: `translateY(${row.start - scrollMargin}px)` }}
        >
          <Grid container spacing={{ xs: 1, sm: 2, md: 3 }}>
            {cards.slice(row.index * columns, (row.index + 1) * columns).map(product => (
              <Grid item xs={12} sm={6} md={4} lg={3} key={product._id} role="listitem">
                <ProductCard product={product} onEdit={product.familyRecords ? onOpenProduct : onEdit} onDelete={product.familyRecords ? onOpenProduct : onDelete} onToggleField={product.familyRecords ? onOpenProduct : onToggleField} onOpen={onOpenProduct} />
              </Grid>
            ))}
          </Grid>
        </Box>
      ))}
    </Box>
  );
}

export default WindowedProductGrid;
