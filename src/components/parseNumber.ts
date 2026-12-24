/** Reads what a decimal keypad can type. Some regions' keypads have a comma instead of a point. */
export function parseNumber(text: string): number {
  const normal = text.trim().replace(',', '.');
  return /^(\d+\.?\d*|\.\d+)$/.test(normal) ? Number(normal) : NaN;
}
