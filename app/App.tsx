import { StatusBar } from 'expo-status-bar';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  BackHandler,
  FlatList,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { loadOffers } from './src/api';
import { AboutScreen } from './src/components/AboutScreen';
import { AlertsToggle } from './src/components/AlertsToggle';
import { FavoritesScreen } from './src/components/FavoritesScreen';
import { OfferCard } from './src/components/OfferCard';
import { TabBar, type Tab } from './src/components/TabBar';
import { listFavoriteItems } from './src/favorites';
import { ALL_CATEGORIES, filterOffers, formatUpdatedAt, isStale, listCategories, type Offer } from './src/offers';
import { ALERTS_SUPPORTED, useAlertOpened } from './src/priceAlerts';
import { colors, radius, space } from './src/theme';
import { useFavorites } from './src/useFavorites';

function useOffers() {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const lastFetchedAt = useRef<number | null>(null);
  const isFetching = useRef(false);
  const hasOffers = useRef(false);

  /** mode: 'pull' mostra o indicador; 'silent' (volta do segundo plano) não mostra erro se já há ofertas. */
  const refresh = useCallback(async (mode: 'initial' | 'pull' | 'silent' = 'initial') => {
    if (isFetching.current) return;
    isFetching.current = true;
    if (mode === 'pull') setIsRefreshing(true);
    try {
      const feed = await loadOffers();
      setOffers(feed.offers);
      setUpdatedAt(feed.updatedAt);
      setError(null);
      hasOffers.current = feed.offers.length > 0;
      lastFetchedAt.current = Date.now();
    } catch (e: unknown) {
      if (!(mode === 'silent' && hasOffers.current)) {
        setError(e instanceof Error ? e.message : 'Erro ao carregar ofertas');
      }
    } finally {
      isFetching.current = false;
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Ao voltar para o app, busca de novo se a lista tiver mais de 5 minutos.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && isStale(lastFetchedAt.current, Date.now())) {
        refresh('silent');
      }
    });
    return () => subscription.remove();
  }, [refresh]);

  return { offers, updatedAt, error, isLoading, isRefreshing, refresh };
}

// Lojas cujo app perde o produto ao receber o link curto de afiliado (abre na home).
// Para elas, a oferta abre num navegador dentro do app, já na página do produto.
const IN_APP_BROWSER_STORES = new Set(['Mercado Livre']);

const BROWSER_OPTIONS: WebBrowser.WebBrowserOpenOptions = {
  toolbarColor: colors.background,
  controlsColor: colors.text,
  dismissButtonStyle: 'close',
  presentationStyle: WebBrowser.WebBrowserPresentationStyle.FULL_SCREEN,
};

function showOpenError() {
  Alert.alert('Não foi possível abrir', 'Tente novamente em instantes.');
}

function openInApp(url: string) {
  WebBrowser.openBrowserAsync(url, BROWSER_OPTIONS).catch(showOpenError);
}

async function openOffer(offer: Offer) {
  try {
    if (IN_APP_BROWSER_STORES.has(offer.store)) {
      await WebBrowser.openBrowserAsync(offer.link, BROWSER_OPTIONS);
      return;
    }
    // Demais lojas: o link de afiliado abre direto no app da loja (ou navegador).
    await Linking.openURL(offer.link);
  } catch {
    showOpenError();
  }
}

interface CategoryChipsProps {
  categories: string[];
  selected: string;
  onSelect: (category: string) => void;
}

function CategoryChips({ categories, selected, onSelect }: CategoryChipsProps) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
      {categories.map((c) => {
        const isSelected = c === selected;
        return (
          <Pressable
            key={c}
            onPress={() => onSelect(c)}
            style={[styles.chip, isSelected && styles.chipSelected]}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            hitSlop={6}
          >
            <Text style={[styles.chipText, isSelected && styles.chipTextSelected]}>{c}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

interface OffersScreenProps {
  feed: ReturnType<typeof useOffers>;
  favoriteIds: ReadonlySet<string>;
  onToggleFavorite: (offer: Offer) => void;
}

function OffersScreen({ feed, favoriteIds, onToggleFavorite }: OffersScreenProps) {
  const { offers, updatedAt, error, isLoading, isRefreshing, refresh } = feed;
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(ALL_CATEGORIES);

  const categories = useMemo(() => listCategories(offers), [offers]);
  const visible = useMemo(() => filterOffers(offers, query, category), [offers, query, category]);
  const renderItem = useCallback(
    ({ item }: { item: Offer }) => (
      <OfferCard
        offer={item}
        onOpen={openOffer}
        isFavorite={favoriteIds.has(item.id)}
        onToggleFavorite={onToggleFavorite}
      />
    ),
    [favoriteIds, onToggleFavorite],
  );

  const countLabel = `${visible.length} ${visible.length === 1 ? 'oferta' : 'ofertas'}`;
  const subtitle = updatedAt ? `${countLabel} · atualizado ${formatUpdatedAt(updatedAt)}` : countLabel;

  const header = (
    <View>
      <View style={styles.hero}>
        <Text style={styles.brand} accessibilityRole="header">
          Ofertas
        </Text>
        {!isLoading && !error && <Text style={styles.subtitle}>{subtitle}</Text>}
      </View>
      <TextInput
        style={styles.search}
        placeholder="Buscar produto ou loja"
        placeholderTextColor={colors.subtle}
        value={query}
        onChangeText={setQuery}
        accessibilityLabel="Buscar ofertas"
        returnKeyType="search"
        clearButtonMode="while-editing"
      />
      {categories.length > 2 && <CategoryChips categories={categories} selected={category} onSelect={setCategory} />}
      <View style={styles.headerSpacer} />
    </View>
  );

  const empty = isLoading ? (
    <ActivityIndicator style={styles.center} color={colors.text} accessibilityLabel="Carregando" />
  ) : (
    <View style={styles.center}>
      <Text style={styles.emptyTitle}>{error ? 'Algo deu errado' : 'Nada por aqui'}</Text>
      <Text style={styles.emptyText}>{error ?? 'Tente outra busca ou categoria.'}</Text>
      {error && (
        <Pressable style={styles.retry} onPress={() => refresh()} accessibilityRole="button">
          <Text style={styles.retryText}>Tentar novamente</Text>
        </Pressable>
      )}
    </View>
  );

  const footer =
    visible.length > 0 ? (
      <Text style={styles.disclosure}>
        Este app contém links de afiliado. Podemos receber comissão pelas compras, sem custo extra para você.
      </Text>
    ) : undefined;

  return (
    <FlatList
      data={visible}
      keyExtractor={(item) => item.id}
      renderItem={renderItem}
      ItemSeparatorComponent={Separator}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      ListFooterComponent={footer}
      refreshControl={
        <RefreshControl refreshing={isRefreshing} onRefresh={() => refresh('pull')} tintColor={colors.text} />
      }
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      initialNumToRender={8}
      windowSize={7}
    />
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

function Main() {
  const [tab, setTab] = useState<Tab>('offers');
  const feed = useOffers();
  const { favorites, favoriteIds, toggle, areAlertsOn, setAlerts } = useFavorites(feed.offers);
  const favoriteItems = useMemo(() => {
    // Sem lista (carregando ou sem internet), não dá para dizer que a oferta saiu.
    const isFeedLoaded = feed.offers.length > 0;
    return listFavoriteItems(favorites, isFeedLoaded ? feed.offers : favorites.map((f) => f.offer));
  }, [favorites, feed.offers]);
  const dropCount = favoriteItems.filter((item) => item.drop !== null).length;

  useAlertOpened(useCallback(() => setTab('favorites'), []));

  // Botão voltar do Android: das outras abas, volta para as ofertas antes de sair.
  useEffect(() => {
    if (tab === 'offers') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setTab('offers');
      return true;
    });
    return () => subscription.remove();
  }, [tab]);

  const alerts = ALERTS_SUPPORTED ? <AlertsToggle isOn={areAlertsOn} onChange={setAlerts} /> : undefined;

  return (
    <SafeAreaView style={styles.container}>
      {/* A lista fica montada para não perder a posição ao trocar de aba. */}
      <View style={[styles.screen, tab !== 'offers' && styles.hidden]}>
        <OffersScreen feed={feed} favoriteIds={favoriteIds} onToggleFavorite={toggle} />
      </View>
      {tab === 'favorites' && (
        <View style={styles.screen}>
          <FavoritesScreen items={favoriteItems} onOpen={openOffer} onToggleFavorite={toggle} alerts={alerts} />
        </View>
      )}
      {tab === 'about' && (
        <View style={styles.screen}>
          <AboutScreen onOpenLink={openInApp} alerts={alerts} />
        </View>
      )}
      <TabBar selected={tab} onSelect={setTab} dropCount={dropCount} />
      <StatusBar style="dark" />
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Main />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  screen: { flex: 1 },
  hidden: { display: 'none' },
  hero: { paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.md },
  brand: { fontSize: 34, fontWeight: '800', color: colors.text, letterSpacing: -1 },
  subtitle: { fontSize: 13, color: colors.muted, marginTop: 2 },
  search: {
    marginHorizontal: space.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: space.md + 2,
    minHeight: 46,
    fontSize: 15,
    color: colors.text,
  },
  chips: { paddingHorizontal: space.lg, paddingTop: space.md, gap: space.sm },
  chip: {
    paddingHorizontal: space.md + 2,
    minHeight: 34,
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  chipSelected: { backgroundColor: colors.primary },
  chipText: { color: colors.muted, fontWeight: '600', fontSize: 13 },
  chipTextSelected: { color: colors.onPrimary },
  headerSpacer: { height: space.sm },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.hairline, marginLeft: space.lg },
  disclosure: {
    fontSize: 11,
    lineHeight: 16,
    color: colors.subtle,
    textAlign: 'center',
    paddingHorizontal: space.xl,
    paddingVertical: space.xl,
  },
  center: { marginTop: 64, alignItems: 'center', paddingHorizontal: space.xl },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  emptyText: { color: colors.muted, textAlign: 'center', fontSize: 14, marginTop: space.xs },
  retry: {
    marginTop: space.lg,
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    paddingHorizontal: space.lg,
    minHeight: 44,
    justifyContent: 'center',
  },
  retryText: { color: colors.onPrimary, fontWeight: '600' },
});
