// Lógica pura dos favoritos (sem React Native): salvar, ler e detectar queda de preço.
import { formatPrice, parseOffer, type Offer } from './offers.ts';

export interface Favorite {
  /** Última versão conhecida da oferta, para mostrar mesmo quando ela sai da lista. */
  offer: Offer;
  /** Preço no momento em que a pessoa salvou. */
  savedPrice: number;
  /** Menor preço já avisado; só avisa de novo abaixo dele. */
  alertPrice: number;
}

export interface PriceDrop {
  offer: Offer;
  previousPrice: number;
}

export interface FavoriteItem {
  favorite: Favorite;
  /** false quando a oferta não está na lista atual (venceu, subiu de preço ou saiu do ar). */
  isListed: boolean;
  /** Quanto baixou desde que a pessoa salvou, ou null se não baixou. */
  drop: number | null;
}

/** Quedas menores que isto são arredondamento, não promoção. */
const MIN_DROP = 0.01;

function isDrop(from: number, to: number): boolean {
  return Math.round((from - to) * 100) / 100 >= MIN_DROP;
}

function positiveOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && value > 0 ? value : fallback;
}

/** Lê os favoritos gravados no aparelho, descartando o que estiver corrompido. */
export function parseFavorites(raw: string | null): Favorite[] {
  if (raw === null) return [];
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(json)) return [];
  return json.flatMap((item: unknown) => {
    if (typeof item !== 'object' || item === null) return [];
    const record = item as Record<string, unknown>;
    const offer = parseOffer(record.offer);
    if (!offer) return [];
    const savedPrice = positiveOr(record.savedPrice, offer.price);
    return [{ offer, savedPrice, alertPrice: positiveOr(record.alertPrice, savedPrice) }];
  });
}

export function toggleFavorite(favorites: readonly Favorite[], offer: Offer): Favorite[] {
  if (favorites.some((f) => f.offer.id === offer.id)) {
    return favorites.filter((f) => f.offer.id !== offer.id);
  }
  return [{ offer, savedPrice: offer.price, alertPrice: offer.price }, ...favorites];
}

/** Atualiza os favoritos com a lista nova e devolve as quedas de preço ainda não avisadas. */
export function applyFeed(
  favorites: readonly Favorite[],
  offers: readonly Offer[],
): { favorites: Favorite[]; drops: PriceDrop[] } {
  const byId = new Map(offers.map((o) => [o.id, o]));
  const drops: PriceDrop[] = [];
  const updated = favorites.map((favorite) => {
    const offer = byId.get(favorite.offer.id);
    if (!offer) return favorite;
    if (!isDrop(favorite.alertPrice, offer.price)) return { ...favorite, offer };
    drops.push({ offer, previousPrice: favorite.alertPrice });
    return { ...favorite, offer, alertPrice: offer.price };
  });
  return { favorites: updated, drops };
}

export function listFavoriteItems(favorites: readonly Favorite[], offers: readonly Offer[]): FavoriteItem[] {
  const listedIds = new Set(offers.map((o) => o.id));
  return favorites.map((favorite) => {
    const isListed = listedIds.has(favorite.offer.id);
    const hasDropped = isListed && isDrop(favorite.savedPrice, favorite.offer.price);
    return { favorite, isListed, drop: hasDropped ? favorite.savedPrice - favorite.offer.price : null };
  });
}

/** Texto da notificação, ou null se não houver queda. */
export function describeDrops(drops: readonly PriceDrop[]): { title: string; body: string } | null {
  if (drops.length === 0) return null;
  if (drops.length === 1) {
    const { offer, previousPrice } = drops[0];
    return {
      title: 'Baixou de preço',
      body: `${offer.title}: de ${formatPrice(previousPrice)} por ${formatPrice(offer.price)}`,
    };
  }
  return {
    title: `${drops.length} favoritos baixaram de preço`,
    body: drops.map(({ offer }) => `${offer.title}: ${formatPrice(offer.price)}`).join('\n'),
  };
}
