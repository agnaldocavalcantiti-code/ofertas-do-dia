// Lógica pura (sem React Native): validação do JSON remoto, filtros e formatação.

export interface Offer {
  id: string;
  title: string;
  store: string;
  price: number;
  originalPrice: number | null;
  discount: number;
  image: string | null;
  link: string;
  category: string;
  coupon: string | null;
  /** Data de validade no formato AAAA-MM-DD. */
  expiresAt: string | null;
  seller: string | null;
  officialStore: boolean;
  installments: string | null;
  freeShipping: boolean;
  rating: number | null;
  soldCount: number | null;
}

export interface OffersFeed {
  updatedAt: string | null;
  offers: Offer[];
}

export const ALL_CATEGORIES = 'Todas';

/** Depois desse tempo, a lista é buscada de novo quando o app volta para a tela. */
export const STALE_AFTER_MS = 5 * 60 * 1000;

/** true se nunca buscou ou se a última busca tem mais de `maxAgeMs`. */
export function isStale(lastFetchedAt: number | null, now: number, maxAgeMs: number = STALE_AFTER_MS): boolean {
  return lastFetchedAt === null || now - lastFetchedAt >= maxAgeMs;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isHttpsUrl(value: unknown): value is string {
  return typeof value === 'string' && /^https:\/\/[^\s]+$/i.test(value);
}

function optionalString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

/** Converte um item desconhecido em Offer, ou null se for inválido. */
export function parseOffer(value: unknown): Offer | null {
  if (!isRecord(value)) return null;
  const { id, title, store, price, link } = value;
  if (typeof id !== 'string' || typeof title !== 'string' || typeof store !== 'string') return null;
  if (typeof price !== 'number' || !(price > 0)) return null;
  // Só abre links https: evita esquemas perigosos vindos do feed.
  if (!isHttpsUrl(link)) return null;

  const originalPrice =
    typeof value.originalPrice === 'number' && value.originalPrice > price ? value.originalPrice : null;
  const discount = typeof value.discount === 'number' ? Math.max(0, Math.min(99, value.discount)) : 0;

  return {
    id,
    title,
    store,
    price,
    originalPrice,
    discount,
    image: isHttpsUrl(value.image) ? value.image : null,
    link,
    category: optionalString(value.category) ?? 'Geral',
    coupon: optionalString(value.coupon),
    expiresAt: isIsoDate(value.expiresAt) ? value.expiresAt : null,
    seller: optionalString(value.seller),
    officialStore: value.officialStore === true,
    installments: optionalString(value.installments),
    freeShipping: value.freeShipping === true,
    rating: optionalRating(value.rating),
    soldCount: optionalNumber(value.soldCount),
  };
}

function isIsoDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function optionalNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

const MAX_RATING = 5;

/** Nota de 0 a 5; zero significa "ainda sem avaliações" e não é mostrado. */
function optionalRating(value: unknown): number | null {
  const n = optionalNumber(value);
  return n !== null && n > 0 && n <= MAX_RATING ? n : null;
}

/** Vencida = a data de validade já passou (vale até o fim do dia). */
export function isExpired(offer: Offer, now: Date = new Date()): boolean {
  if (!offer.expiresAt) return false;
  return new Date(`${offer.expiresAt}T23:59:59`).getTime() < now.getTime();
}

/** "2026-12-27" -> "27/12" */
export function formatExpiry(isoDate: string): string {
  const [, month, day] = isoDate.split('-');
  return `${day}/${month}`;
}

/** "agora", "há 12 min", "há 3 h" ou "20/12" */
export function formatUpdatedAt(iso: string, now: Date = new Date()): string {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60000);
  if (Number.isNaN(minutes)) return '';
  if (minutes < 1) return 'agora';
  if (minutes < 60) return `há ${minutes} min`;
  if (minutes < 24 * 60) return `há ${Math.floor(minutes / 60)} h`;
  return formatExpiry(iso.slice(0, 10));
}

export function formatSoldCount(count: number): string {
  return count >= 1000 ? `+${Math.floor(count / 1000)} mil vendidos` : `+${count} vendidos`;
}

export function parseFeed(json: unknown, now: Date = new Date()): OffersFeed {
  if (!isRecord(json) || !Array.isArray(json.offers)) {
    throw new Error('Formato de ofertas inválido');
  }
  const offers = json.offers
    .map(parseOffer)
    .filter((o): o is Offer => o !== null && !isExpired(o, now));
  return { updatedAt: optionalString(json.updatedAt), offers };
}

function normalize(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function filterOffers(offers: readonly Offer[], query: string, category: string): Offer[] {
  const q = normalize(query.trim());
  return offers.filter(
    (o) =>
      (category === ALL_CATEGORIES || o.category === category) &&
      (q === '' || normalize(`${o.title} ${o.store}`).includes(q)),
  );
}

export function listCategories(offers: readonly Offer[]): string[] {
  const unique = [...new Set(offers.map((o) => o.category))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  return [ALL_CATEGORIES, ...unique];
}

export function formatPrice(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
