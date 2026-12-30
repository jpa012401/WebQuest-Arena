import { expect, test } from 'vitest';
import { toCsv } from './csv.ts';

test('quotes text, doubles quotes and leaves numbers alone', () => {
  expect(toCsv(['A', 'B'], [['a"b', -5], ['x,y\nz', null]])).toBe('\uFEFF"A","B"\r\n"a""b",-5\r\n"x,y\nz",');
});

test.each(['=1+1', '+1', '-1', '@SUM(A1)', '\tx', '\rx'])('text a spreadsheet would run is disarmed: %j', (text) => {
  expect(toCsv(['A'], [[text]])).toBe(`\uFEFF"A"\r\n"'${text}"`);
});

test('starts with the mark that makes Excel read accents correctly', () => {
  expect(toCsv(['Name'], [['Niña']])).toBe('\uFEFF"Name"\r\n"Niña"');
});
