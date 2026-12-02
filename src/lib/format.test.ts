import { describe, expect, it } from 'vitest';
import { fmtHa, fmtPct } from './format';

describe('format helpers', () => {
  it('formats percentages with the requested number of decimals', () => {
    expect(fmtPct(36.2, 0)).toBe('36%');
    expect(fmtPct(36.25, 0)).toBe('36%');
    expect(fmtPct(60.58, 0)).toBe('61%');
    expect(fmtPct(95.41, 1)).toBe('95,4%');
    expect(fmtPct(95.41)).toBe('95,4%');
  });

  it('formats hectares with the requested number of decimals', () => {
    expect(fmtHa(1_234_500, 0)).toBe('123 ha');
    expect(fmtHa(1_234_500, 1)).toBe('123,5 ha');
    expect(fmtHa(1_234_500, 2)).toBe('123,45 ha');
    expect(fmtHa(1_234_500)).toBe('123,45 ha');
  });
});
