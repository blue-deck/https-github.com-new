/** The database refuses a few insulting and sexual words with this code. */
export const refusedWordsCode = "BD010";

export const refusedWordsMessage =
  "Some words are not allowed on BlueDeck. Please change your text.";

export function hasRefusedWords(error: { code?: string } | null) {
  return error?.code === refusedWordsCode;
}
