import React, { useEffect, useRef, useState } from 'react';
import { Box } from '@mui/material';
import { api } from '../services/api';

function ProductImage({ product, size = 'thumb', alt = '', eager = false, sx = {} }) {
  const targetRef = useRef(null);
  const [visible, setVisible] = useState(eager);
  const [loaded, setLoaded] = useState(null);
  const [failedKey, setFailedKey] = useState('');
  const directImage = typeof product.picture === 'string' && product.picture ? product.picture : '';
  const hasImage = Boolean(directImage || product.hasPicture);
  const version = product.updatedAt || '';
  const key = `${product._id}:${version}:${size}`;

  useEffect(() => {
    if (!hasImage || visible) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return undefined;
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) setVisible(true);
    }, { rootMargin: '400px' });
    if (targetRef.current) observer.observe(targetRef.current);
    return () => observer.disconnect();
  }, [hasImage, visible]);

  useEffect(() => {
    if (!visible || directImage || !product.hasPicture || !product._id) return undefined;
    const controller = new AbortController();
    let objectUrl = '';
    const load = async () => {
      for (let attempt = 0; attempt < 3 && !controller.signal.aborted; attempt += 1) {
        try {
          const blob = await api.getProductImage(product._id, { size, version, signal: controller.signal });
          if (controller.signal.aborted) return;
          objectUrl = URL.createObjectURL(blob);
          setLoaded({ key, url: objectUrl });
          return;
        } catch (error) {
          if (controller.signal.aborted) return;
          if ([401, 403, 404].includes(error.status) || attempt === 2) break;
          await new Promise(resolve => {
            const timer = setTimeout(resolve, 400 * (attempt + 1));
            controller.signal.addEventListener('abort', () => { clearTimeout(timer); resolve(); }, { once: true });
          });
        }
      }
      if (!controller.signal.aborted) setFailedKey(key);
    };
    load();
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [visible, directImage, product.hasPicture, product._id, size, version, key]);

  const source = directImage || (loaded?.key === key ? loaded.url : '');
  if (!hasImage) return null;
  return (
    <Box component="span" ref={targetRef} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', ...sx }}>
      {source && <Box component="img" src={source} alt={alt} decoding="async" sx={{ width: '100%', height: '100%', objectFit: 'contain' }} />}
      {!source && failedKey === key && <Box component="span" role={alt ? 'img' : undefined} aria-label={alt ? `לא ניתן לטעון תמונה: ${alt}` : undefined} sx={{ color: 'text.secondary' }}>🖼️</Box>}
    </Box>
  );
}

export default ProductImage;
