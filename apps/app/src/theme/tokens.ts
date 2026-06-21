/**
 * Roamy design tokens — codified verbatim from 04-UI-SPEC.md.
 * Single source of truth for color / spacing / radius / typography. Components must
 * read from here, never hardcode hex/px. Per-PlaceType hues are NOT duplicated
 * here: timeline nodes/badges read `typeMeta[*].hue` from @roamy/api-client
 * directly (single source of truth, anti-drift).
 */

import { fonts } from './fonts';

// --- Color (60 / 30 / 10), exact hex from UI-SPEC Color table ---
export const color = {
  // Dominant (60%)
  bg: '#F4F1EC', // screen background — warm cream canvas
  surface: '#FFFFFF', // cards
  // Secondary (30%) — text / dark surfaces
  ink: '#1A1714',
  ink2: '#544E47',
  muted: '#928B81',
  // Accent (10%) — coral, reserved (CTA / FAB / active tab / selected chip / links / sight node)
  coral: '#FF4E45',
  coralPressed: '#E33A32',
  coralSoft: '#FFE9E6',
  // Per-type itinerary hues live ONCE in @roamy/api-client `typeMeta` (anti-drift);
  // components read `typeMeta[item.type].hue` directly — do NOT mirror them here.
  // Price / positive
  sage: '#3FA17E',
  // Destructive (none used in v1 read-only app, kept for completeness)
  destructive: '#E33A32',
  // Hairline border for opaque chrome fallback
  hairline: 'rgba(26,23,20,0.08)',
} as const;

// --- Spacing: 4px grid + documented exceptions (UI-SPEC Spacing Scale) ---
export const spacing = {
  xs: 4, // inline gaps
  sm: 8, // chip/tag gaps
  md: 16, // default padding
  lg: 24, // section padding
  xl: 32, // major breaks
  // Exceptions
  screenGutter: 20, // screen horizontal gutter (not on the 4px grid by design)
} as const;

// --- Radius tokens (UI-SPEC: card 20, field/icon 13–14, tab/FAB 16) ---
export const radius = {
  card: 20,
  field: 13,
  icon: 14,
  tab: 16,
  fab: 16,
} as const;

// --- Typography roles (size / weight / family / lineHeight) from UI-SPEC table ---
// lineHeight stored as px (multiplier * size, rounded) so RN can consume it directly.
export const type = {
  display: { fontFamily: fonts.display.extraBold, fontSize: 30, fontWeight: '800', lineHeight: 32 },
  h2: { fontFamily: fonts.display.extraBold, fontSize: 28, fontWeight: '800', lineHeight: 29 },
  cardTitle: { fontFamily: fonts.display.bold, fontSize: 17, fontWeight: '700', lineHeight: 20 },
  body: { fontFamily: fonts.body.medium, fontSize: 14, fontWeight: '500', lineHeight: 20 },
  label: { fontFamily: fonts.body.bold, fontSize: 11, fontWeight: '700', lineHeight: 14 },
  meta: { fontFamily: fonts.body.medium, fontSize: 12.5, fontWeight: '500', lineHeight: 18 },
} as const;

// Opaque chrome fallback constants (the always-works floor — UI-SPEC Liquid-Glass table)
export const chrome = {
  opaqueSurface: '#FFFFFF',
  opaqueOpacity: 0.96,
} as const;

export const tokens = { color, spacing, radius, type, chrome } as const;
export type Tokens = typeof tokens;
