// Alerta de queda de preço: uma tarefa em segundo plano baixa a lista de ofertas,
// compara com os favoritos e mostra uma notificação local. Nada sai do aparelho.
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { useEffect } from 'react';
import { loadOffers } from './api';
import { applyFeed, describeDrops, type PriceDrop } from './favorites';
import { loadAlertsEnabled, updateFavorites } from './favoritesStore';
import { colors } from './theme';

export const ALERTS_SUPPORTED = true;

const TASK_NAME = 'verificar-queda-de-preco';
const CHANNEL_ID = 'queda-de-preco';
/** Intervalo mínimo; o sistema pode demorar mais para economizar bateria. */
const CHECK_INTERVAL_MINUTES = 6 * 60;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

async function checkPriceDrops(): Promise<void> {
  if ((await loadAlertsEnabled()) !== true) return;
  const { offers } = await loadOffers();
  let drops: PriceDrop[] = [];
  await updateFavorites((current) => {
    const result = applyFeed(current, offers);
    drops = result.drops;
    return result.favorites;
  });
  const content = describeDrops(drops);
  if (content) {
    await Notifications.scheduleNotificationAsync({ content, trigger: { channelId: CHANNEL_ID } });
  }
}

// Precisa ficar no escopo do módulo: o sistema abre o app sem tela para rodar a tarefa.
TaskManager.defineTask(TASK_NAME, async () => {
  try {
    await checkPriceDrops();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch (error: unknown) {
    console.warn('Falha ao verificar os preços dos favoritos', error);
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

/** Pede permissão e liga a verificação. Devolve false se a pessoa não permitir notificações. */
export async function enableAlerts(): Promise<boolean> {
  // No Android 13+, o pedido de permissão só aparece se o canal já existir.
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Queda de preço',
    importance: Notifications.AndroidImportance.DEFAULT,
    lightColor: colors.accent,
  });
  const { granted } = await Notifications.requestPermissionsAsync();
  if (!granted) return false;
  await BackgroundTask.registerTaskAsync(TASK_NAME, { minimumInterval: CHECK_INTERVAL_MINUTES });
  return true;
}

export async function disableAlerts(): Promise<void> {
  if (await TaskManager.isTaskRegisteredAsync(TASK_NAME)) {
    await BackgroundTask.unregisterTaskAsync(TASK_NAME);
  }
}

/** false se a pessoa bloqueou as notificações nas configurações do celular. */
export async function hasNotificationPermission(): Promise<boolean> {
  return (await Notifications.getPermissionsAsync()).granted;
}

/** Chama `onOpen` quando a pessoa toca na notificação, inclusive com o app fechado. */
export function useAlertOpened(onOpen: () => void): void {
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (response?.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    onOpen();
    Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
  }, [response, onOpen]);
}
