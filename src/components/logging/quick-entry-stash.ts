/*
 * Hands typed text from another screen to the review page. Session storage instead of a query
 * parameter keeps what somebody ate out of URLs, history and server logs.
 */
const KEY = "menta:quick-entry";

export function stashQuickEntry(text: string) {
  try {
    sessionStorage.setItem(KEY, text);
  } catch {
    // Storage can be blocked. The review page then opens with an empty field.
  }
}

export function takeQuickEntry(): string | null {
  try {
    const text = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return text;
  } catch {
    return null;
  }
}
