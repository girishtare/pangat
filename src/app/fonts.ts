import { DM_Sans, Fraunces, IBM_Plex_Mono, IBM_Plex_Sans, Noto_Sans, Noto_Sans_Devanagari, Space_Grotesk } from "next/font/google";

// The app's fonts, set on <html> in the root layout. New look: DM Sans (text),
// Fraunces (headings), IBM Plex Mono (figures). First look, still used by the
// guest pages and printed slips: IBM Plex Sans and Space Grotesk.
// Marathi in text is Noto Sans (it carries a Devanagari subset; the others have
// none), in headings Noto Sans Devanagari 700. The new three aren't preloaded
// yet, so guest pages don't fetch fonts they don't use.
const dmSans = DM_Sans({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-dm-sans" });
const fraunces = Fraunces({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-fraunces" });
const plexMono = IBM_Plex_Mono({ weight: ["500", "600"], subsets: ["latin"], display: "swap", preload: false, variable: "--font-plex-mono" });
const plexSans = IBM_Plex_Sans({ weight: ["400", "500", "600", "700"], subsets: ["latin"], display: "swap", variable: "--font-plex-sans" });
const spaceGrotesk = Space_Grotesk({ weight: ["500", "600", "700"], subsets: ["latin"], display: "swap", variable: "--font-space-grotesk" });
const notoSans = Noto_Sans({ weight: ["400", "600", "700"], subsets: ["latin"], display: "swap", preload: false, variable: "--font-noto-sans" });
const notoDeva = Noto_Sans_Devanagari({ weight: "700", subsets: ["devanagari"], display: "swap", variable: "--font-noto-sans-deva" });

/** The font variables; the root layout puts them on <html>. */
export const paletteEFonts = `${dmSans.variable} ${fraunces.variable} ${plexMono.variable} ${plexSans.variable} ${spaceGrotesk.variable} ${notoSans.variable} ${notoDeva.variable}`;
