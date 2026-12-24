import AsyncStorage from '@react-native-async-storage/async-storage';
import { parseFavorites, type Favorite } from './favorites';

const FAVORITES_KEY = 'favorites.v1';
const ALERTS_KEY = 'alertsEnabled.v1';

let queue: Promise<unknown> = Promise.resolve();

export async function loadFavorites(): Promise<Favorite[]> {
  return parseFavorites(await AsyncStorage.getItem(FAVORITES_KEY));
}

/**
 * Lê, altera e grava os favoritos em fila, para a tela e a tarefa em segundo
 * plano não apagarem a alteração uma da outra.
 */
export function updateFavorites(change: (current: Favorite[]) => Favorite[]): Promise<Favorite[]> {
  const run = queue.then(async () => {
    const next = change(await loadFavorites());
    await AsyncStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
    return next;
  });
  queue = run.catch(() => undefined);
  return run;
}

/** null = a pessoa ainda não escolheu. */
export async function loadAlertsEnabled(): Promise<boolean | null> {
  const value = await AsyncStorage.getItem(ALERTS_KEY);
  return value === null ? null : value === 'true';
}

export async function saveAlertsEnabled(isEnabled: boolean): Promise<void> {
  await AsyncStorage.setItem(ALERTS_KEY, String(isEnabled));
}
