import React, { useEffect, useRef, useState } from 'react';
import { Box } from '@mui/material';
import { PhotoOutlined } from '@mui/icons-material';
import { api } from '../services/api';

export default function ProjectOfferPhoto({ imageId, name }) {
  const target = useRef(null);
  const [visible, setVisible] = useState(false);
  const [loaded, setLoaded] = useState(null);
  useEffect(() => {
    if (!imageId || visible) return undefined;
    if (typeof IntersectionObserver === 'undefined') { setVisible(true); return undefined; }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) setVisible(true);
    }, { rootMargin: '200px' });
    if (target.current) observer.observe(target.current);
    return () => observer.disconnect();
  }, [imageId, visible]);
  useEffect(() => {
    if (!imageId || !visible) return undefined;
    const controller = new AbortController(); let objectUrl;
    api.getProjectImage(imageId, { signal: controller.signal }).then(blob => {
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob); setLoaded({ imageId, url: objectUrl });
    }).catch(() => {});
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [imageId, visible]);
  return <Box ref={target} sx={{ width: { xs: 84, sm: 100 }, height: { xs: 112, sm: 132 }, bgcolor: '#fff', borderRadius: 1, border: 1, borderColor: 'divider', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
    {imageId && loaded?.imageId === imageId ? <Box component="img" src={loaded.url} alt={`תמונת הפרויקט: ${name}`} sx={{ width: '100%', height: '100%', objectFit: 'contain', p: 0.5 }} /> : <PhotoOutlined aria-label="תמונה לא זמינה" sx={{ color: '#777' }} />}
  </Box>;
}
