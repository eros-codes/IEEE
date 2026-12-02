/**
 * When a new phone number is verified on the login page, the API answers with a short-lived signupToken (20 min).
 * It is handed to /signup through sessionStorage (this tab only, gone when the tab closes) — never in the URL.
 */
const KEY = 'ieee-signup-ticket';
const TTL_MS = 19 * 60_000;

export interface SignupTicket {
  phone: string;
  signupToken: string;
  at: number;
}

export function saveTicket(phone: string, signupToken: string) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ phone, signupToken, at: Date.now() } satisfies SignupTicket));
  } catch {
    // storage blocked: the signup page will ask for the code again
  }
}

export function readTicket(): SignupTicket | null {
  try {
    const t = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as SignupTicket | null;
    if (!t || typeof t.signupToken !== 'string' || Date.now() - t.at > TTL_MS) return null;
    return t;
  } catch {
    return null;
  }
}

export function clearTicket() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
