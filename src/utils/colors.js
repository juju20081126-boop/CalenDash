/** Shared color helpers. */

export const PALETTE = [
  "#8e6ff0", "#5ab4ef", "#4fcaa0", "#f4c34f",
  "#f08b5b", "#ec6f9b", "#6b7cff", "#9a9aa2",
];

/** Pastel background + readable ink derived from one base color. */
export function tintStyle(color) {
  return { "--c": color };
}
