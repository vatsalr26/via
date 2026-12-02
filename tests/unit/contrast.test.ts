import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { MODE_COLOR } from '@/ui/modes';

// WCAG 2.2 contrast checks for the colour tokens.
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
export const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };

const css = readFileSync(new URL('../../src/app/globals.css', import.meta.url), 'utf8');
const token = (block: string, name: string) => {
  const m = new RegExp(`--${name}:\\s*(#[0-9A-Fa-f]{6})`).exec(block);
  if (!m) throw new Error(`missing --${name}`);
  return m[1]!;
};
const light = css.slice(css.indexOf(':root'), css.indexOf('}', css.indexOf(':root')));
const darkStart = css.indexOf('prefers-color-scheme: dark');
const dark = css.slice(darkStart, css.indexOf('}', css.indexOf(':root', darkStart)));

describe('colour contrast (WCAG AA)', () => {
  it.each(Object.entries(MODE_COLOR))('white text on %s badge >= 4.5:1', (_m, c) => expect(contrast('#FFFFFF', c)).toBeGreaterThanOrEqual(4.5));
  for (const [name, block] of [['light', light], ['dark', dark]] as const) {
    it(`${name}: body text, secondary text, links and status colours`, () => {
      const bg = token(block, 'bg'), surface = token(block, 'surface');
      for (const fg of ['ink', 'slate', 'action', 'ok', 'alert']) {
        expect(contrast(token(block, fg), bg), `${fg} on bg`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(token(block, fg), surface), `${fg} on surface`).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast(token(block, 'on-action'), token(block, 'action')), 'button text').toBeGreaterThanOrEqual(4.5);
      expect(contrast(token(block, 'action'), token(block, 'tint')), 'secondary button').toBeGreaterThanOrEqual(4.5);
    });
  }
});
