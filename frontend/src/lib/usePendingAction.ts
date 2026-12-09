import { useRef, useState } from 'react';

/** Reject a second submission before React has rendered the busy state. */
export function usePendingAction() {
  const guard = useRef(false);
  const [pending, setPending] = useState(false);

  async function run(action: () => Promise<unknown>) {
    if (guard.current) return;
    guard.current = true;
    setPending(true);
    try {
      await action();
    } finally {
      guard.current = false;
      setPending(false);
    }
  }

  return { pending, run };
}
