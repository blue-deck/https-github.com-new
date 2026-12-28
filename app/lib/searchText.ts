/** Small letters without accents, so that "guverte" also finds "Güverte". */
export function searchText(value: string) {
  return value
    .toLocaleLowerCase("tr")
    .replace(/ı/g, "i")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Only the words of a text, one after the other, without any signs. */
export function searchWords(value: string) {
  return searchText(value)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Whether all these words, or their beginnings, stand in the text. */
export function hasWords(text: string, words: string) {
  const known = searchWords(text);
  return searchWords(words)
    .split(" ")
    .every((word) => known.includes(word));
}
