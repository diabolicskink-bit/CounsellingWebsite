export function sum(values: readonly number[]) {
  return values.reduce((total, value) => total + value, 0);
}

/** The middle value, or the mean of the two middle values. Null when there are none. */
export function median(values: readonly number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** The first band whose inclusive upper bound holds the value. Larger values fall in a final open band. */
export function bandIndex(value: number, upperBounds: readonly number[]) {
  const index = upperBounds.findIndex(bound => value <= bound);
  return index === -1 ? upperBounds.length : index;
}

/** Labels such as `0–7`, `8–14` and `29+` for bands that start at `lowest`. */
export function bandLabels(upperBounds: readonly number[], lowest: number) {
  const labels = upperBounds.map((bound, index) => {
    const from = index ? upperBounds[index - 1] + 1 : lowest;
    return from === bound ? String(bound) : `${from}–${bound}`;
  });
  return [...labels, `${upperBounds[upperBounds.length - 1] + 1}+`];
}
