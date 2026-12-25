/** Numbers that are easy to add in the head, times any power of ten. */
const EASY = [1, 1.5, 2, 2.5, 3, 4, 5, 10];

function easy(value: number, isWhole: boolean): number {
  const power = 10 ** Math.floor(Math.log10(value));
  const options = EASY.map((number) => Math.round(number * power * 100) / 100).filter((number) => number > 0 && (!isWhole || Number.isInteger(number)));
  return options.length === 0 ? 1 : options.reduce((best, number) => (Math.abs(number - value) < Math.abs(best - value) ? number : best));
}

/** About a tenth, a quarter and a half of a goal, to add with one tap. */
export function quickAmounts(target: number, step: number): number[] {
  const isWhole = Number.isInteger(target) && Number.isInteger(step);
  return [...new Set([target / 10, target / 4, target / 2].map((part) => easy(part, isWhole)))].filter((amount) => amount < target);
}
