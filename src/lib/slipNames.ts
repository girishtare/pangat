/*
 * A printed slip is a fixed 97 x 70 mm, so a very long family name is set
 * smaller rather than run into the phone line below it. Names that fit print
 * exactly as before.
 */

/** What the names may take, in points: the slip's middle less the "scan" lines under them. */
const ROOM = { both: 54, one: 74 };
/** The names' column, in points (51 mm beside the QR code). */
const WIDTH = 144;
const SIZES = [12.5, 11, 10, 9, 8, 7];

/** About how many lines a name takes, breaking between words. Marathi vowel signs take no room of their own. */
function lines(name: string, size: number, perChar: number): number {
  const fits = Math.floor(WIDTH / (size * perChar));
  let n = 1;
  let used = 0;
  for (const word of name.split(/\s+/)) {
    const len = [...word.replace(/\p{Mn}/gu, "")].length;
    if (used && used + 1 + len > fits) {
      n += 1;
      used = 0;
    }
    used += (used ? 1 : 0) + len;
    // A word longer than the line is broken.
    while (used > fits) {
      n += 1;
      used -= fits;
    }
  }
  return n;
}

/** Font sizes in points for the name and the smaller English name under it (`sub`, bilingual slips only). */
export function slipNameSizes(main: string, sub: string | null, both: boolean): { main: number; sub: number } {
  const room = both ? ROOM.both : ROOM.one;
  for (const size of SIZES) {
    const small = Math.min(8.5, size * 0.85);
    const tall = lines(main, size, /\p{Script=Devanagari}/u.test(main) ? 0.52 : 0.6) * size * 1.2 + (sub ? lines(sub, small, 0.55) * small * 1.25 : 0);
    if (tall <= room) return { main: size, sub: small };
  }
  return { main: 7, sub: 6 };
}
