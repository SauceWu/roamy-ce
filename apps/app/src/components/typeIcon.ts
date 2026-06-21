import {
  BedDouble,
  Coffee,
  MapPin,
  Sparkles,
  Ticket,
  TramFront,
  Utensils,
} from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';

// Maps the view-model's typeMeta.iconName (a string) to a concrete Lucide component.
// typeMeta lives in @roamy/api-client (shared, pure, no RN imports) and only carries the
// NAME; each client maps name->component locally. Sparkles is the safe fallback if a glyph
// is ever missing (no crash). The set covers all 7 PlaceType icon names the view-model emits.
const ICONS: Record<string, LucideIcon> = {
  MapPin,
  Utensils,
  Ticket,
  TramFront,
  Coffee,
  BedDouble,
  Sparkles,
};

export function typeIcon(iconName: string): LucideIcon {
  return ICONS[iconName] ?? Sparkles;
}
