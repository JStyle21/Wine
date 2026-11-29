import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import FilterPanel from './FilterPanel';

test('the inline clear button clears only search and disappears for an empty value', () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const onFilterChange = jest.fn();
  const render = search => root.render(<FilterPanel expanded filters={{ search, type: '', country: '', fav: '', purchased: '', reviewed: '', interested: '', sortBy: 'createdAt', order: 'desc' }} onFilterChange={onFilterChange} onToggleExpanded={() => {}} />);
  try {
    act(() => render('Syrah'));
    act(() => Simulate.click(container.querySelector('[aria-label="נקה חיפוש"]')));
    expect(onFilterChange.mock.calls).toEqual([['search', '']]);
    act(() => render(''));
    expect(container.querySelector('[aria-label="נקה חיפוש"]')).toBeNull();
  } finally {
    act(() => root.unmount());
    container.remove();
  }
});

test('only search, type, country and a combined personal-data control are shown, including for wine', () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  try {
    act(() => root.render(<FilterPanel expanded countries={['France']} filters={{ search: '', type: 'Wine', country: '', fav: '', purchased: '', reviewed: '', interested: '' }} onFilterChange={() => {}} onToggleExpanded={() => {}} />));
    expect([...container.querySelectorAll('[role="combobox"]')].map(element => element.getAttribute('aria-label'))).toEqual(['סוג משקה', 'ארץ', 'נתונים אישיים']);
    expect(container.querySelector('[aria-label="חיפוש באוסף"]')).not.toBeNull();
    expect(container.querySelector('[aria-label="מיון לפי"]')).toBeNull();
    expect(container.querySelector('[aria-label="סוג יין"]')).toBeNull();
  } finally {
    act(() => root.unmount());
    container.remove();
  }
});
