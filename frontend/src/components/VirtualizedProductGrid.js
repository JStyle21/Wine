import React, { useMemo, useCallback } from 'react';
import { FixedSizeGrid as Grid } from 'react-window';
import { Box, useMediaQuery, useTheme } from '@mui/material';
import ProductCard from './ProductCard';

// Calculate number of columns based on screen width
const useColumns = () => {
  const theme = useTheme();
  const isXs = useMediaQuery(theme.breakpoints.only('xs'));
  const isSm = useMediaQuery(theme.breakpoints.only('sm'));
  const isMd = useMediaQuery(theme.breakpoints.only('md'));

  if (isXs) return 1;
  if (isSm) return 2;
  if (isMd) return 3;
  return 4; // lg and up
};

const CARD_HEIGHT = 520; // Approximate height of a product card
const GAP = 16;

function VirtualizedProductGrid({
  products,
  containerWidth,
  containerHeight,
  onEdit,
  onDelete,
  onToggleField,
  showMissing = false,
}) {
  const columnCount = useColumns();

  const columnWidth = useMemo(() => {
    return (containerWidth - GAP * (columnCount + 1)) / columnCount;
  }, [containerWidth, columnCount]);

  const rowCount = useMemo(() => {
    return Math.ceil(products.length / columnCount);
  }, [products.length, columnCount]);

  const Cell = useCallback(({ columnIndex, rowIndex, style }) => {
    const index = rowIndex * columnCount + columnIndex;
    const product = products[index];

    if (!product) {
      return null;
    }

    return (
      <Box
        style={{
          ...style,
          ...(style.right !== undefined
            ? { right: style.right + GAP }
            : { left: style.left + GAP }),
          top: style.top + GAP,
          width: style.width - GAP,
          height: style.height - GAP,
        }}
      >
        <ProductCard
          product={product}
          onEdit={onEdit}
          onDelete={onDelete}
          onToggleField={onToggleField}
          showMissing={showMissing}
        />
      </Box>
    );
  }, [products, columnCount, onEdit, onDelete, onToggleField, showMissing]);

  if (products.length === 0) {
    return null;
  }

  return (
    <Grid
      columnCount={columnCount}
      columnWidth={columnWidth + GAP}
      height={containerHeight}
      rowCount={rowCount}
      rowHeight={CARD_HEIGHT}
      width={containerWidth}
      direction="rtl"
    >
      {Cell}
    </Grid>
  );
}

export default VirtualizedProductGrid;
