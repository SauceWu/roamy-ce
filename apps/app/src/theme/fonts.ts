/**
 * Bundled OFL font map — ONLY the weights the UI-SPEC names (Pitfall 4: Noto-SC CJK
 * weights are multi-MB; never import unused weights). All three families ship locally
 * via @expo-google-fonts (no Google Fonts CDN). Loaded + gated in app/_layout.tsx.
 *
 * Family→role (UI-SPEC Typography table):
 *   Bricolage Grotesque → display / titles / numerals / CTA
 *   Hanken Grotesk      → body / labels / meta
 *   Noto Sans SC        → CJK fallback (Chinese glyphs)
 */

import {
  BricolageGrotesque_800ExtraBold,
  BricolageGrotesque_700Bold,
} from '@expo-google-fonts/bricolage-grotesque';
import {
  HankenGrotesk_500Medium,
  HankenGrotesk_700Bold,
} from '@expo-google-fonts/hanken-grotesk';
import {
  NotoSansSC_500Medium,
  NotoSansSC_700Bold,
} from '@expo-google-fonts/noto-sans-sc';

// The exact map passed to useFonts — six named weights, nothing more.
export const fontMap = {
  BricolageGrotesque_800ExtraBold,
  BricolageGrotesque_700Bold,
  HankenGrotesk_500Medium,
  HankenGrotesk_700Bold,
  NotoSansSC_500Medium,
  NotoSansSC_700Bold,
} as const;

// Family-name constants the tokens reference (keys above == loaded font names).
export const fonts = {
  display: {
    extraBold: 'BricolageGrotesque_800ExtraBold',
    bold: 'BricolageGrotesque_700Bold',
  },
  body: {
    medium: 'HankenGrotesk_500Medium',
    bold: 'HankenGrotesk_700Bold',
  },
  cjk: {
    medium: 'NotoSansSC_500Medium',
    bold: 'NotoSansSC_700Bold',
  },
} as const;
