import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, AppState, Linking } from 'react-native';
import { applyFeed, toggleFavorite, type Favorite } from './favorites';
import {
  loadAlertsEnabled,
  loadFavorites,
  saveAlertsEnabled,
  updateFavorites,
} from './favoritesStore';
import type { Offer } from './offers';
import { ALERTS_SUPPORTED, disableAlerts, enableAlerts, hasNotificationPermission } from './priceAlerts';

function showError() {
  Alert.alert('Não foi possível salvar', 'Tente novamente em instantes.');
}

/** `offers` é a lista atual; vazia enquanto carrega ou sem internet. */
export function useFavorites(offers: readonly Offer[]) {
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [areAlertsOn, setAreAlertsOn] = useState(false);

  // Lê do aparelho ao abrir e ao voltar: a tarefa em segundo plano ou as
  // configurações do celular podem ter mudado algo.
  const reload = useCallback(async () => {
    try {
      const [saved, isEnabled, hasPermission] = await Promise.all([
        loadFavorites(),
        loadAlertsEnabled(),
        hasNotificationPermission(),
      ]);
      setFavorites(saved);
      setAreAlertsOn(isEnabled === true && hasPermission);
    } catch (error: unknown) {
      console.warn('Falha ao ler os favoritos', error);
    }
  }, []);

  useEffect(() => {
    reload();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') reload();
    });
    return () => subscription.remove();
  }, [reload]);

  // Lista nova: atualiza os preços salvos. Quem está com o app aberto já vê a
  // queda na tela, então aqui não há notificação.
  useEffect(() => {
    if (offers.length === 0) return;
    updateFavorites((current) => applyFeed(current, offers).favorites)
      .then(setFavorites)
      .catch((error: unknown) => console.warn('Falha ao atualizar os favoritos', error));
  }, [offers]);

  const setAlerts = useCallback(async (isOn: boolean) => {
    try {
      if (!isOn) {
        await saveAlertsEnabled(false);
        setAreAlertsOn(false);
        await disableAlerts();
        return;
      }
      const isAllowed = await enableAlerts();
      await saveAlertsEnabled(isAllowed);
      setAreAlertsOn(isAllowed);
      if (!isAllowed) {
        Alert.alert('Notificações bloqueadas', 'Para receber os alertas, permita as notificações do app.', [
          { text: 'Agora não', style: 'cancel' },
          { text: 'Abrir configurações', onPress: () => Linking.openSettings() },
        ]);
      }
    } catch {
      showError();
    }
  }, []);

  const toggle = useCallback(
    async (offer: Offer) => {
      try {
        const next = await updateFavorites((current) => toggleFavorite(current, offer));
        setFavorites(next);
        const wasAdded = next.some((f) => f.offer.id === offer.id);
        if (!ALERTS_SUPPORTED || !wasAdded || (await loadAlertsEnabled()) !== null) return;
        // Só no primeiro favorito: explica antes de o sistema pedir a permissão.
        Alert.alert('Avisar quando baixar?', 'Podemos mandar uma notificação quando o preço de um favorito cair.', [
          { text: 'Agora não', style: 'cancel', onPress: () => setAlerts(false) },
          { text: 'Quero ser avisado', onPress: () => setAlerts(true) },
        ]);
      } catch {
        showError();
      }
    },
    [setAlerts],
  );

  const favoriteIds = useMemo(() => new Set(favorites.map((f) => f.offer.id)), [favorites]);

  return { favorites, favoriteIds, toggle, areAlertsOn, setAlerts };
}
