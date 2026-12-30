// A spreadsheet runs text that starts with one of these as a formula.
const FORMULA_START = /^[=+\-@\t\r]/;

function cell(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return String(value);
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return `"${(FORMULA_START.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
}

/** The first character tells Excel that the file is UTF-8. Without it, "Niña" is garbled. */
export const toCsv = (headers: string[], rows: unknown[][]): string =>
  '\uFEFF' +
  [headers, ...rows].map((row) => row.map(cell).join(',')).join('\r\n');
