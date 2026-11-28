// Space colours: what is stored, and what is shown.
//
// Each space stores its colour as a hex string. The first palette (cream and
// terracotta days) had six colours; the calmer palette that replaced it has six
// partners. Spaces already on people's phones keep their stored colour, so
// nothing in the database changes: screens pass the stored colour through
// displayColour() and show the partner instead. Picking a colour in Spaces
// saves a new one.

/** The first palette, as it was stored, mapped to the colour shown now. */
export const OLD_TO_NEW: Readonly<Record<string, string>> = {
  '#c2553b': '#3456d1', // terracotta → cobalt
  '#2f6f8f': '#0e8576', // blue → teal
  '#8a5a9e': '#7a4cc2', // purple → violet
  '#b7862b': '#b4740a', // ochre → amber
  '#4d7c4a': '#c2366b', // green → rose (green now means "done", so spaces avoid it)
  '#58606b': '#5b6676', // grey → slate
};

/**
 * The colour to show for a space's stored colour. An old palette colour gives
 * its new partner; anything else (a new palette colour, or a colour from a
 * backup made elsewhere) comes back unchanged. Missing stays missing, so a
 * screen can write `displayColour(space?.color)`.
 */
export function displayColour(stored: string): string;
export function displayColour(stored: string | undefined): string | undefined;
export function displayColour(stored: string | undefined): string | undefined {
  if (!stored) return stored;
  return OLD_TO_NEW[stored.trim().toLowerCase()] ?? stored;
}
