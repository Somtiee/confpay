const HEX = "0123456789abcdef";

/**
 * Hexadecimal that looks like ciphertext, the same every time for the same seed. Decoration only:
 * it is not encryption and says nothing about a value.
 */
export function cipherText(seed: string, length: number): string {
  let state = 2166136261;
  for (const character of seed) state = Math.imul(state ^ character.charCodeAt(0), 16777619);
  let text = "";
  for (let index = 0; index < length; index++) {
    state = Math.imul(state ^ (state >>> 15), 2246822507) + 0x9e3779b9;
    text += HEX[(state >>> 24) & 15];
  }
  return text;
}
