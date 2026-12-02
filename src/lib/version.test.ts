import { describe, expect, it } from 'vitest';
import { versionLine } from './version';

describe('versionLine', () => {
  it('shows the date and the short commit', () => {
    expect(versionLine('a6995db', '2026-12-02')).toBe('Version 2 Dec 2026 · a6995db');
  });

  it('reads "dev" in the dev server, or when the commit is missing', () => {
    expect(versionLine('dev', '2026-01-15')).toBe('Version 15 Jan 2026 · dev');
    expect(versionLine('', '2026-01-15')).toBe('Version 15 Jan 2026 · dev');
  });

  it('leaves out a date it cannot read', () => {
    expect(versionLine('a6995db', '')).toBe('Version a6995db');
  });
});
