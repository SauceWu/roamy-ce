import { formatDuration, mapsDeeplink, priceLabel, typeMeta } from '@roamy/api-client';
import type { ItineraryItemT } from '@roamy/core';
import * as Linking from 'expo-linking';
import { Navigation } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { typeIcon } from '@/components/typeIcon';
import { color, radius, spacing, type } from '@/theme/tokens';

// PlaceCard (UI-SPEC): a SOLID content card (Glass is chrome only) with a left timeline rail
// (time + colored node by type) and the place body (type icon+badge, title, price chip,
// one-line sub, footer 导航/详情). rest-type items render photoless/compact.
//
// ALL formatting/hue/deeplink come from the shared @roamy/api-client view-model — this
// component reimplements none of it (typeMeta / mapsDeeplink / formatDuration / priceLabel).
export type PlaceCardProps = {
  item: ItineraryItemT;
  isLast?: boolean;
  onDetails?: (item: ItineraryItemT) => void;
};

export function PlaceCard({ item, isLast = false, onDetails }: PlaceCardProps) {
  const meta = typeMeta[item.type];
  const Icon = typeIcon(meta.iconName);
  const duration = formatDuration(item.durationMin);
  const price = priceLabel(item.priceLevel);
  const deeplink = mapsDeeplink(item);
  const isRest = item.type === 'rest';

  const openMaps = () => {
    if (deeplink) void Linking.openURL(deeplink);
  };

  return (
    <View style={styles.row}>
      {/* Left timeline rail: time label + colored node + connector line */}
      <View style={styles.rail}>
        <Text style={styles.time} allowFontScaling>
          {item.time}
        </Text>
        <View testID={`node-${item.type}`} style={[styles.node, { backgroundColor: meta.hue }]} />
        {!isLast ? <View style={styles.connector} /> : null}
      </View>

      {/* Body card */}
      <View style={[styles.card, isRest && styles.cardCompact]}>
        <View style={styles.header}>
          <View style={[styles.badge, { backgroundColor: `${meta.hue}1A` }]}>
            <Icon size={14} color={meta.hue} strokeWidth={2.2} />
            <Text style={[styles.badgeText, { color: meta.hue }]}>{meta.label}</Text>
          </View>
          {price ? <Text style={styles.price}>{price}</Text> : null}
        </View>

        <Text style={styles.title} allowFontScaling numberOfLines={2}>
          {item.title}
        </Text>

        {item.description ? (
          <Text style={styles.sub} allowFontScaling numberOfLines={1}>
            {item.description}
          </Text>
        ) : null}

        <View style={styles.footer}>
          {duration ? <Text style={styles.duration}>{duration}</Text> : <View />}
          <View style={styles.actions}>
            {deeplink ? (
              <Pressable
                onPress={openMaps}
                accessibilityRole="button"
                accessibilityLabel={`导航到 ${item.title}`}
                style={({ pressed }) => [styles.navBtn, pressed && styles.navBtnPressed]}
              >
                <Navigation size={14} color={color.coral} strokeWidth={2.4} />
                <Text style={styles.navText}>导航</Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => onDetails?.(item)}
              accessibilityRole="button"
              accessibilityLabel={`查看 ${item.title} 详情`}
              style={styles.detailBtn}
            >
              <Text style={styles.detailText}>详情</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  rail: {
    width: 52,
    alignItems: 'center',
  },
  time: {
    ...type.meta,
    color: color.ink2,
    fontWeight: '700',
  },
  node: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginTop: spacing.xs,
  },
  connector: {
    flex: 1,
    width: 2,
    marginTop: spacing.xs,
    backgroundColor: color.hairline,
  },
  card: {
    flex: 1,
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: spacing.md,
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  cardCompact: {
    padding: spacing.sm + spacing.xs,
    gap: spacing.xs,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.field,
  },
  badgeText: {
    ...type.label,
  },
  price: {
    ...type.meta,
    color: color.sage,
    fontWeight: '700',
  },
  title: {
    ...type.cardTitle,
    color: color.ink,
  },
  sub: {
    ...type.body,
    color: color.muted,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
  },
  duration: {
    ...type.meta,
    color: color.muted,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  navBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.field,
    backgroundColor: color.coralSoft,
  },
  navBtnPressed: {
    opacity: 0.8,
  },
  navText: {
    ...type.label,
    color: color.coral,
  },
  detailBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  detailText: {
    ...type.label,
    color: color.ink2,
  },
});
