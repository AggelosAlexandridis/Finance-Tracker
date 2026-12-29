import type { User } from './types';

// Empty means the API is on the same host (local `pnpm start` and Vite's proxy); the Docker build sets VITE_API_URL.
const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

const LAST_USER_KEY = 'tracker-user';

export const dataKey = (userId: number) => `tracker-data-v1:${userId}`;

export const rejectedKey = (userId: number) => `tracker-rejected-change:${userId}`;

export interface Session {
  signedIn: boolean;
  remember?: boolean;
  user?: User;
}

export const apiFetch = (path: string, options: RequestInit = {}) => fetch(`${API_BASE}${path}`, { credentials: 'include', ...options });

export const userFetch = (userId: number, path: string, options: RequestInit = {}) =>
  apiFetch(path, { ...options, headers: { ...options.headers, 'X-Tracker-User': String(userId) } });

const postJson = (path: string, body: object, headers: HeadersInit = {}) =>
  apiFetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });

const postAsUser = (userId: number, path: string, body: object = {}) => postJson(path, body, { 'X-Tracker-User': String(userId) });

export async function getSession(): Promise<Session> {
  const response = await apiFetch('/api/session', { cache: 'no-store' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

export async function signIn(username: string, password: string, remember: boolean): Promise<{ user: User } | { error: string }> {
  try {
    const response = await postJson('/api/login', { username, password, remember });
    if (response.ok) return { user: (await response.json()).user };
    if (response.status === 401) return { error: 'Wrong username or password.' };
    if (response.status === 429) return { error: 'Too many tries. Wait a few minutes and try again.' };
    return { error: `The server answered ${response.status}. Try again.` };
  } catch {
    return { error: "Can't reach the server. Check your connection." };
  }
}

async function requestError(request: Promise<Response>): Promise<string | null> {
  try {
    const response = await request;
    if (response.ok) return null;
    if (response.status === 401) return 'You have been signed out. Reload the page and sign in again.';
    if (response.status === 429) return 'Too many tries. Wait a few minutes and try again.';
    const { message } = await response.json();
    return message || `The server answered ${response.status}. Try again.`;
  } catch {
    return "Can't reach the server. Check your connection.";
  }
}

export async function signOut(userId: number, everywhere = false) {
  const error = await requestError(postAsUser(userId, everywhere ? '/api/logout-all' : '/api/logout'));
  if (error) return error;

  for (const key of [dataKey(userId), rejectedKey(userId), LAST_USER_KEY]) localStorage.removeItem(key);
  window.location.reload();
  return null;
}

export const changePassword = (userId: number, current: string, password: string) => requestError(postAsUser(userId, '/api/password', { current, password }));

export const addUser = (userId: number, username: string, password: string) => requestError(postAsUser(userId, '/api/users', { username, password }));

export const resetPassword = (userId: number, id: number, password: string) => requestError(postAsUser(userId, `/api/users/${id}/password`, { password }));

export const deleteUser = (userId: number, id: number) => requestError(userFetch(userId, `/api/users/${id}`, { method: 'DELETE' }));

export async function listUsers(userId: number): Promise<User[]> {
  const response = await userFetch(userId, '/api/users', { cache: 'no-store' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()).users;
}

export function lastUser(): User | null {
  try {
    return JSON.parse(localStorage.getItem(LAST_USER_KEY) || 'null');
  } catch {
    return null;
  }
}

export function rememberUser(user: User) {
  try {
    localStorage.setItem(LAST_USER_KEY, JSON.stringify(user));
  } catch {}
}
