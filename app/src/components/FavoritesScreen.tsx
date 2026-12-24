import type { ReactNode } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import type { FavoriteItem } from '../favorites';
import type { Offer } from '../offers';
import { colors, space } from '../theme';
import { OfferCard } from './OfferCard';

interface FavoritesScreenProps {
  items: FavoriteItem[];
  onOpen: (offer: Offer) => void;
  onToggleFavorite: (offer: Offer) => void;
  /** Controle do alerta; ausente onde o alerta não existe (web). */
  alerts?: ReactNode;
}

export function FavoritesScreen({ items, onOpen, onToggleFavorite, alerts }: FavoritesScreenProps) {
  return (
    <FlatList
      data={items}
      keyExtractor={({ favorite }) => favorite.offer.id}
      renderItem={({ item }) => (
        <OfferCard
          offer={item.favorite.offer}
          onOpen={onOpen}
          isFavorite
          onToggleFavorite={onToggleFavorite}
          drop={item.drop}
          isListed={item.isListed}
        />
      )}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
      ListHeaderComponent={
        <View style={styles.header}>
          <Text style={styles.brand} accessibilityRole="header">
            Favoritos
          </Text>
          {alerts}
        </View>
      }
      ListEmptyComponent={
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>Nenhum favorito ainda</Text>
          <Text style={styles.emptyText}>Toque no coração de uma oferta para salvar e acompanhar o preço.</Text>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  header: { paddingBottom: space.sm },
  brand: {
    fontSize: 34,
    fontWeight: '800',
    color: colors.text,
    letterSpacing: -1,
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
    paddingBottom: space.md,
  },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.hairline, marginLeft: space.lg },
  empty: { marginTop: 64, alignItems: 'center', paddingHorizontal: space.xl },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  emptyText: { color: colors.muted, textAlign: 'center', fontSize: 14, marginTop: space.xs },
});
