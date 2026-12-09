export function queueDetail(
  count: number | undefined,
  pending: boolean,
  failed: boolean,
  noun: string,
) {
  if (count !== undefined)
    return `${count} ${noun}${failed ? ' · Last loaded' : ''}`;
  return failed
    ? 'Could not load · Open to retry'
    : pending
      ? 'Loading…'
      : 'Unavailable';
}
