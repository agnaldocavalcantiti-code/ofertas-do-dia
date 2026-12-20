import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { parseFeed, type OffersFeed } from './offers';

const REQUEST_TIMEOUT_MS = 15000;

/** Endereço público do offers.json (GitHub Pages). Definido em app/.env */
const CONFIGURED_URL = process.env.EXPO_PUBLIC_OFFERS_URL ?? '';

/**
 * Em desenvolvimento, sem URL configurada, usa o app/public/offers.json servido
 * pelo próprio Expo (funciona em rede local e no modo --tunnel).
 */
function resolveOffersUrl(): string {
  if (CONFIGURED_URL !== '') return CONFIGURED_URL;
  if (!__DEV__) return '';
  if (Platform.OS === 'web') {
    const origin = (globalThis as { location?: { origin?: string } }).location?.origin;
    return origin ? `${origin}/offers.json` : '';
  }
  const host = Constants.expoConfig?.hostUri;
  if (!host) return '';
  const protocol = host.includes(':') ? 'http' : 'https'; // LAN tem porta; tunnel não
  return `${protocol}://${host}/offers.json`;
}

export async function loadOffers(): Promise<OffersFeed> {
  const url = resolveOffersUrl();
  // Em desenvolvimento aceita http (PC local); na versão publicada, só https.
  const isAllowedUrl = url.startsWith('https://') || (__DEV__ && url.startsWith('http://'));
  if (!isAllowedUrl) {
    throw new Error('Configure EXPO_PUBLIC_OFFERS_URL no arquivo app/.env');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    // Parâmetro anti-cache para sempre pegar a lista mais nova.
    const res = await fetch(`${url}?t=${Date.now()}`, { signal: controller.signal });
    if (!res.ok) throw new Error(`Servidor respondeu ${res.status}`);
    return parseFeed(await res.json());
  } catch (error: unknown) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('Tempo esgotado. Verifique sua internet.');
    }
    throw error instanceof Error ? error : new Error('Erro ao carregar ofertas');
  } finally {
    clearTimeout(timer);
  }
}
