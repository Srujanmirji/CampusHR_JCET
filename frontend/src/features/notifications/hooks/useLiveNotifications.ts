import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { io } from 'socket.io-client';
import { useSession } from '@/features/auth/hooks/useSession';
import { apiRequest, getAccessToken } from '@/services/api';

// The API's origin: the web app's own in production (VITE_API_URL=/api/v1).
const socketUrl = new URL(
  import.meta.env.VITE_API_URL ?? '/',
  window.location.origin,
).origin;

/** Refreshes notification data whenever the server says it changed. */
export function useLiveNotifications() {
  const session = useSession();
  const queryClient = useQueryClient();
  const userId = session.status === 'signedIn' ? session.user.id : null;
  const accessToken = getAccessToken();

  useEffect(() => {
    if (!userId || !accessToken) return;
    const socket = io(socketUrl, {
      path: '/api/v1/socket.io',
      // Read on every (re)connect, so a renewed token is used.
      auth: (send) => send({ token: getAccessToken() }),
      withCredentials: true,
    });
    socket.on('notifications:changed', () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    });
    socket.on('disconnect', (reason) => {
      if (reason === 'io server disconnect' && getAccessToken() === accessToken)
        // A password change can invalidate the bearer while retaining this
        // browser's refresh cookie. The usual session renewal triggers rebind.
        void apiRequest('/auth/me').catch(() => undefined);
    });
    return () => {
      socket.close();
    };
  }, [userId, accessToken, queryClient]);
}
