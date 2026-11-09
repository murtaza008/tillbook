import { describe, expect, it } from 'vitest';
import { buildIndex, findByCode, searchCatalog } from './search';

// A catalogue the size of the brief's example shop (~600 products), with realistic names.
const WORDS = [
  'USB-C',
  'Lightning',
  'braided',
  'cable',
  'charger',
  'GaN',
  'power',
  'bank',
  'case',
  'glass',
  'iPhone',
  'Galaxy',
  'Pixel',
  'earbuds',
  'microSD',
  'adapter',
  'hub',
  'wireless',
  'magnetic',
  'car',
];
const products = Array.from({ length: 600 }, (_, i) => ({
  id: `p${i}`,
  name: `${WORDS[i % 20]} ${WORDS[(i * 7) % 20]} ${WORDS[(i * 13) % 20]} ${i}`,
  sku: `SKU-${String(i).padStart(4, '0')}`,
  barcode: String(5000000000000 + i),
  brand: ['Voltra', 'Kestrel', 'Nexcell', 'Sonaro'][i % 4],
  category: `c${i % 8}`,
  sellingPrice: 999,
  stock: 10,
  reorderLevel: 3,
}));

describe('till search speed', () => {
  it('answers every keystroke far inside the 150 ms target', () => {
    const index = buildIndex(products);
    const queries = [
      'u',
      'us',
      'usb',
      'usb c',
      'usb c cab',
      'iphone glass',
      'galaxy case',
      'sku-04',
      'voltra pow',
      'zzz',
    ];
    const times = [];
    for (let round = 0; round < 20; round += 1) {
      for (const q of queries) {
        const started = performance.now();
        searchCatalog(index, q, { limit: 60 });
        times.push(performance.now() - started);
      }
    }
    times.sort((a, b) => a - b);
    const median = times[Math.floor(times.length / 2)];
    // The UI budget is 150 ms; a typical search should be a tiny fraction of it. The slowest
    // run only has to stay inside the budget, since a busy test machine can stall any one run.
    expect(median).toBeLessThan(5);
    expect(times.at(-1)).toBeLessThan(150);
  });

  it('finds a scanned barcode instantly', () => {
    const started = performance.now();
    for (let i = 0; i < 1000; i += 1) findByCode(products, String(5000000000000 + (i % 600)));
    expect((performance.now() - started) / 1000).toBeLessThan(1);
  });
});
