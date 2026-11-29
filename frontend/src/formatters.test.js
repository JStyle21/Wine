import { formatWholeMoney } from './formatters';

test.each([
  [0, '₪0'], [10, '₪10'], [53.75, '₪54'], [100 / 3, '₪34'],
  [15916.12, '₪15,917'], [10.000000000000002, '₪10'],
  [0.000001, '₪1'], [-2.5, '₪\u200e-2'],
])('rounds displayed money up: %s', (value, expected) => {
  expect(formatWholeMoney(value)).toBe(expected);
});

test.each([null, undefined, NaN, Infinity])('does not display invalid money: %s', value => {
  expect(formatWholeMoney(value)).toBe('—');
});
