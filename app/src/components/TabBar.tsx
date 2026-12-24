import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, space } from '../theme';

export type Tab = 'offers' | 'favorites' | 'about';

const TABS = [
  { id: 'offers', label: 'Ofertas', icon: 'pricetag' },
  { id: 'favorites', label: 'Favoritos', icon: 'heart' },
  { id: 'about', label: 'Sobre', icon: 'information-circle' },
] as const;

interface TabBarProps {
  selected: Tab;
  onSelect: (tab: Tab) => void;
  /** Quantos favoritos baixaram de preço; mostra um ponto vermelho. */
  dropCount: number;
}

export function TabBar({ selected, onSelect, dropCount }: TabBarProps) {
  return (
    <View style={styles.bar} accessibilityRole="tablist">
      {TABS.map(({ id, label, icon }) => {
        const isSelected = id === selected;
        const color = isSelected ? colors.text : colors.muted;
        const hasBadge = id === 'favorites' && dropCount > 0;
        return (
          <Pressable
            key={id}
            style={styles.tab}
            onPress={() => onSelect(id)}
            accessibilityRole="tab"
            accessibilityState={{ selected: isSelected }}
            accessibilityLabel={hasBadge ? `${label}, ${dropCount} com preço menor` : label}
          >
            <View>
              <Ionicons name={isSelected ? icon : `${icon}-outline`} size={24} color={color} />
              {hasBadge && <View style={styles.badge} />}
            </View>
            <Text style={[styles.label, { color }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
    backgroundColor: colors.background,
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 56, gap: 2, paddingTop: space.xs },
  label: { fontSize: 12, fontWeight: '600' },
  badge: {
    position: 'absolute',
    top: 0,
    right: -4,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.accent,
  },
});
