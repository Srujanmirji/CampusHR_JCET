import { getSession, subscribeSession, refreshIfExpired } from './session';
import { homeUnavailable } from './home-api';
export type NotificationConnection =
  'off' | 'connecting' | 'connected' | 'unavailable';
const POLL_INTERVAL_MS = 30000;
// Polling only signals "refetch"; all content is fetched through the scoped API.
export function startNotificationSync(
  changed: (userId: string) => void,
  status: (value: NotificationConnection) => void,
  initialActive = true,
) {
  let poll: ReturnType<typeof setInterval> | undefined;
  let token: string | null = null,
    userId: string | null = null,
    active = initialActive,
    stopped = false;
  function stopPolling() {
    if (poll) clearInterval(poll);
    poll = undefined;
  }
  function sync() {
    if (stopped) return;
    const state = getSession();
    if (
      !active ||
      state.status !== 'signedIn' ||
      homeUnavailable(state.user, state.accessToken, 'notification.read')
    ) {
      stopPolling();
      token = null;
      userId = null;
      status('off');
      return;
    }
    if (poll && token === state.accessToken && userId === state.user!.id)
      return;
    stopPolling();
    token = state.accessToken;
    const currentUser = state.user!.id;
    userId = currentUser;
    status('connected');
    changed(currentUser);
    poll = setInterval(() => {
      if (!stopped && active && getSession().user?.id === currentUser)
        changed(currentUser);
    }, POLL_INTERVAL_MS);
  }
  const unsubscribe = subscribeSession(sync);
  sync();
  // Check local expiry during long foreground sessions; renewal emits a session change.
  const renewal = setInterval(() => {
    if (active && !stopped) void refreshIfExpired().catch(() => undefined);
  }, 60000);
  return {
    async setActive(value: boolean) {
      if (stopped) return;
      active = value;
      if (!active) {
        sync();
        return;
      }
      await refreshIfExpired().catch(() => undefined);
      if (stopped || !active) return;
      // Restart so returning to the foreground always refetches immediately.
      stopPolling();
      sync();
    },
    close() {
      stopped = true;
      clearInterval(renewal);
      unsubscribe();
      stopPolling();
    },
  };
}
