const key = (gameId: string) => `obg:tutorial:${gameId}`;

/** Remembers that a tutorial was finished. Storage can throw (private mode, quota): ignored. */
export function markTutorialDone(gameId: string): void {
  try {
    localStorage.setItem(key(gameId), new Date().toISOString());
  } catch {
    /* progress is a nicety; never break the tutorial */
  }
}

export function isTutorialDone(gameId: string): boolean {
  try {
    return localStorage.getItem(key(gameId)) !== null;
  } catch {
    return false;
  }
}
