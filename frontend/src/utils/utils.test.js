import { buildParams, paramsToFilters, quickFiltersToQuery, toApiQuery } from './filters';
import {
  formatDate,
  formatKm,
  formatPrice,
  formatPriceShort,
  fuelLabel,
  labelOf,
  ownerLabel,
  timeAgo,
} from './format';
import { pageWindow } from './pagination';
import { safeNext } from './navigation';

describe('format', () => {
  it('formats prices the Indian way', () => {
    expect(formatPrice(850000)).toBe('₹8,50,000');
    expect(formatPrice(null)).toBe('—');
    expect(formatPriceShort(850000)).toBe('₹8.5 L');
    expect(formatPriceShort(12000000)).toBe('₹1.2 Cr');
    expect(formatPriceShort(95000)).toBe('₹95,000');
  });

  it('formats km, dates, owners and labels', () => {
    expect(formatKm(45000)).toBe('45,000 km');
    expect(formatDate('2026-11-27T10:00:00Z')).toMatch(/27 Nov 2026/);
    expect(ownerLabel(2)).toBe('2nd owner');
    expect(fuelLabel('cng')).toBe('CNG');
    expect(labelOf([{ value: 'a', label: 'Alpha' }], 'a')).toBe('Alpha');
    expect(labelOf([], 'beta')).toBe('Beta');
  });

  it('describes relative time', () => {
    const now = new Date('2026-11-27T12:00:00Z').getTime();
    expect(timeAgo('2026-11-27T11:59:30Z', now)).toBe('just now');
    expect(timeAgo('2026-11-27T11:55:00Z', now)).toBe('5 min ago');
    expect(timeAgo('2026-11-27T09:00:00Z', now)).toBe('3 h ago');
    expect(timeAgo('2026-11-25T12:00:00Z', now)).toBe('2 days ago');
  });
});

describe('filters ⇄ URL', () => {
  it('round-trips filters, ordering and page', () => {
    const params = buildParams({
      filters: { brand: '3', fuel: ['petrol', 'diesel'], city: 'Pune' },
      ordering: 'price',
      page: 2,
    });
    expect(params.toString()).toBe('brand=3&fuel=petrol%2Cdiesel&city=Pune&ordering=price&page=2');
    expect(paramsToFilters(params)).toEqual({
      filters: { brand: '3', fuel: ['petrol', 'diesel'], city: 'Pune' },
      ordering: 'price',
      page: 2,
    });
  });

  it('omits defaults and empty values', () => {
    expect(buildParams({ filters: { q: '', fuel: [] }, ordering: '-approved_at', page: 1 }).toString()).toBe(
      '',
    );
  });

  it('builds the API query and cleans quick filters', () => {
    expect(toApiQuery({ filters: { fuel: ['cng'] }, ordering: 'price', page: 1 })).toEqual({
      fuel: 'cng',
      ordering: 'price',
      page: 1,
    });
    expect(quickFiltersToQuery({ brand: '1', min_price: '5,00,000', max_price: '', fuel: '' })).toEqual({
      brand: '1',
      min_price: '500000',
    });
  });
});

describe('pagination and navigation helpers', () => {
  it('shows a compact page window', () => {
    expect(pageWindow(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageWindow(10, 20)).toEqual([1, '…', 9, 10, 11, '…', 20]);
    expect(pageWindow(1, 20)).toEqual([1, 2, '…', 20]);
  });

  it('only allows same-site redirects', () => {
    expect(safeNext('/cars/5')).toBe('/cars/5');
    expect(safeNext('//evil.com')).toBe('/');
    expect(safeNext('https://evil.com', '/home')).toBe('/home');
    expect(safeNext(null)).toBe('/');
  });
});
