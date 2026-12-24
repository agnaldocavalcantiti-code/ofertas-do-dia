// Na web não há verificação em segundo plano: o alerta fica escondido.
export const ALERTS_SUPPORTED = false;

export async function enableAlerts(): Promise<boolean> {
  return false;
}

export async function disableAlerts(): Promise<void> {}

export async function hasNotificationPermission(): Promise<boolean> {
  return false;
}

export function useAlertOpened(_onOpen: () => void): void {}
