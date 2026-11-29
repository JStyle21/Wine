import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ProjectOfferPhoto from './ProjectOfferPhoto';
import { api } from '../services/api';
jest.mock('../services/api', () => ({ api: { getProjectImage: jest.fn() } }));

test('missing project photos show a fallback without fetching an external URL', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement('div'); const root = createRoot(container);
  try {
    await act(async () => root.render(<ProjectOfferPhoto name="Bottle" />));
    expect(container.querySelector('img')).toBeNull();
    expect(api.getProjectImage).not.toHaveBeenCalled();
  } finally { act(() => root.unmount()); }
});

test('project photos use authenticated blobs and release them when removed', async () => {
  const create = URL.createObjectURL, revoke = URL.revokeObjectURL;
  URL.createObjectURL = jest.fn(() => 'blob:local-photo'); URL.revokeObjectURL = jest.fn();
  api.getProjectImage.mockResolvedValue(new Blob(['photo']));
  const container = document.createElement('div'); const root = createRoot(container);
  try {
    await act(async () => root.render(<ProjectOfferPhoto imageId="photo-id" name="Bottle" />));
    expect(api.getProjectImage).toHaveBeenCalledWith('photo-id', expect.objectContaining({ signal: expect.any(AbortSignal) }));
    expect(container.querySelector('img').getAttribute('src')).toBe('blob:local-photo');
    act(() => root.unmount());
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:local-photo');
  } finally { URL.createObjectURL = create; URL.revokeObjectURL = revoke; }
});
