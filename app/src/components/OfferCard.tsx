import { memo } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { formatExpiry, formatPrice, formatSoldCount, type Offer } from '../offers';
import { colors, radius, space } from '../theme';

interface OfferCardProps {
  offer: Offer;
  onOpen: (offer: Offer) => void;
}

function joinDefined(parts: Array<string | null | false>, separator = ' · '): string | null {
  const defined = parts.filter((p): p is string => typeof p === 'string' && p !== '');
  return defined.length > 0 ? defined.join(separator) : null;
}

function OfferCardBase({ offer, onOpen }: OfferCardProps) {
  const source = joinDefined([offer.store, offer.seller && `${offer.seller}${offer.officialStore ? ' ✓' : ''}`]);
  const social = joinDefined([
    offer.rating !== null && `★ ${offer.rating.toFixed(1)}`,
    offer.soldCount !== null && formatSoldCount(offer.soldCount),
  ]);
  const label = joinDefined(
    [
      offer.title,
      `${formatPrice(offer.price)} na ${offer.store}`,
      offer.discount > 0 && `${offer.discount}% de desconto`,
      offer.installments,
      offer.freeShipping && 'frete grátis',
      offer.coupon && `cupom ${offer.coupon}`,
      offer.expiresAt && `válida até ${formatExpiry(offer.expiresAt)}`,
    ],
    ', ',
  );

  return (
    <Pressable
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      onPress={() => onOpen(offer)}
      accessibilityRole="link"
      accessibilityLabel={label ?? offer.title}
      accessibilityHint="Abre a oferta na loja"
    >
      <View style={styles.imageWrap}>
        {offer.image && <Image source={{ uri: offer.image }} style={styles.image} resizeMode="contain" />}
      </View>

      <View style={styles.body}>
        {source && (
          <Text style={styles.source} numberOfLines={1}>
            {source}
          </Text>
        )}
        <Text style={styles.title} numberOfLines={2}>
          {offer.title}
        </Text>

        <View style={styles.priceRow}>
          <Text style={styles.price}>{formatPrice(offer.price)}</Text>
          {offer.discount > 0 && <Text style={styles.discount}>-{offer.discount}%</Text>}
        </View>
        {offer.originalPrice !== null && <Text style={styles.original}>{formatPrice(offer.originalPrice)}</Text>}

        {offer.installments && <Text style={styles.detail}>{offer.installments}</Text>}
        {(offer.freeShipping || social) && (
          <Text style={styles.detail}>
            {offer.freeShipping && <Text style={styles.shipping}>Frete grátis</Text>}
            {offer.freeShipping && social ? '  ·  ' : ''}
            {social}
          </Text>
        )}

        {(offer.coupon || offer.expiresAt) && (
          <View style={styles.footer}>
            {offer.coupon && <Text style={styles.coupon}>{offer.coupon}</Text>}
            {offer.expiresAt && <Text style={styles.expiry}>até {formatExpiry(offer.expiresAt)}</Text>}
          </View>
        )}
      </View>
    </Pressable>
  );
}

export const OfferCard = memo(OfferCardBase);

const IMAGE_SIZE = 108;

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    paddingHorizontal: space.lg,
    paddingVertical: space.lg,
    gap: space.lg - 4,
    backgroundColor: colors.background,
  },
  pressed: { backgroundColor: colors.surface },
  imageWrap: {
    width: IMAGE_SIZE,
    height: IMAGE_SIZE,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    padding: space.sm,
  },
  image: { width: '100%', height: '100%' },
  body: { flex: 1, minWidth: 0 },
  source: { fontSize: 11, color: colors.subtle, fontWeight: '600', letterSpacing: 0.3, textTransform: 'uppercase' },
  title: { fontSize: 15, lineHeight: 20, color: colors.text, marginTop: 3, fontWeight: '500' },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm, marginTop: space.sm },
  price: { fontSize: 20, fontWeight: '700', color: colors.text, letterSpacing: -0.4, fontVariant: ['tabular-nums'] },
  discount: { fontSize: 13, fontWeight: '700', color: colors.accent },
  original: { fontSize: 12, color: colors.subtle, textDecorationLine: 'line-through', marginTop: 1 },
  detail: { fontSize: 12, color: colors.muted, marginTop: 3 },
  shipping: { color: colors.success, fontWeight: '600' },
  footer: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.sm },
  coupon: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.text,
    letterSpacing: 0.5,
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderStyle: 'dashed',
    overflow: 'hidden',
  },
  expiry: { fontSize: 11, color: colors.subtle },
});
