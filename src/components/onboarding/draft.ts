/*
 * The wizard's answers survive a reload and the browser's back button: the step lives in the URL,
 * the answers in this tab's session storage.
 */
const key = (userKey: string) => `menta.onboarding.${userKey}`;

export function readDraft<T>(userKey: string): Partial<T> | null {
  try {
    const stored = sessionStorage.getItem(key(userKey));
    return stored ? (JSON.parse(stored) as Partial<T>) : null;
  } catch {
    return null;
  }
}

/** Storage can be unavailable (private mode, quota); the wizard then simply does not remember. */
export function writeDraft<T>(userKey: string, draft: T): void {
  try {
    sessionStorage.setItem(key(userKey), JSON.stringify(draft));
  } catch {}
}

export function clearDraft(userKey: string): void {
  try {
    sessionStorage.removeItem(key(userKey));
  } catch {}
}
