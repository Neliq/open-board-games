/** Where this browser keeps its seat token for a room (survives reloads, so players can reconnect). */
export function roomTokenKey(code: string): string {
  return `obg-room:${code}`;
}

/** POSTs JSON to a room endpoint; rejects with the server's `error` message on failure. */
export async function roomRequest<T>(path: string, body: object): Promise<T> {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data;
}
