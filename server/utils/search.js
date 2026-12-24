// Index short substrings for case-insensitive contains searches.
export function nameGrams(name) {
  const value = name.toLowerCase();
  const grams = new Set();
  for (let size = 1; size <= 3; size++)
    for (let i = 0; i <= value.length - size; i++) grams.add(value.slice(i, i + size));
  return [...grams];
}
export function searchGrams(search) {
  const value = search.toLowerCase(), size = Math.min(3, value.length);
  return [...new Set(Array.from({ length: value.length - size + 1 }, (_, i) => value.slice(i, i + size)))].slice(0, 8);
}
