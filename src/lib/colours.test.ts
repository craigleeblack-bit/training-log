import { describe, expect, it } from 'vitest';
import { SPACE_COLORS } from '../db/schema';
import { OLD_TO_NEW, displayColour } from './colours';

describe('displayColour', () => {
  it('shows each old palette colour as its new partner', () => {
    expect(displayColour('#c2553b')).toBe('#3456d1');
    expect(displayColour('#2f6f8f')).toBe('#0e8576');
    expect(displayColour('#58606b')).toBe('#5b6676');
  });

  it('ignores case and stray spaces in the stored value', () => {
    expect(displayColour('#C2553B')).toBe('#3456d1');
    expect(displayColour(' #2F6F8F ')).toBe('#0e8576');
  });

  it('passes new palette colours and any other colour through unchanged', () => {
    for (const c of SPACE_COLORS) expect(displayColour(c)).toBe(c);
    expect(displayColour('#123456')).toBe('#123456');
    expect(displayColour('rebeccapurple')).toBe('rebeccapurple');
  });

  it('leaves a missing colour missing', () => {
    expect(displayColour(undefined)).toBeUndefined();
    expect(displayColour('')).toBe('');
  });

  it('gives every old colour a different partner from the new palette', () => {
    const partners = Object.values(OLD_TO_NEW);
    expect(new Set(partners).size).toBe(partners.length);
    for (const p of partners) expect(SPACE_COLORS).toContain(p);
  });
});
