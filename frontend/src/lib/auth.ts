// auth.ts — manages login state in the browser
//
// WHY the typeof window check?
//   Next.js renders components on the SERVER first (SSR), then in the browser.
//   localStorage only exists in the browser — the server doesn't have it.
//   Without this guard: "ReferenceError: localStorage is not defined" crash.

const isBrowser = typeof window !== 'undefined';

export const saveToken = (token: string) => {
  if (isBrowser) localStorage.setItem('token', token);
};

export const getToken = () => {
  if (!isBrowser) return null;
  return localStorage.getItem('token');
};

export const removeToken = () => {
  if (isBrowser) localStorage.removeItem('token');
};

export const isLoggedIn = () => {
  if (!isBrowser) return false;
  return !!localStorage.getItem('token');
};

export const saveUser = (user: { id: number; name: string; email: string }) => {
  if (isBrowser) localStorage.setItem('currentUser', JSON.stringify(user));
};

export const getCurrentUser = (): { id: number; name: string; email: string } | null => {
  if (!isBrowser) return null;
  const raw = localStorage.getItem('currentUser');
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

export const logout = () => {
  if (!isBrowser) return;
  localStorage.removeItem('token');
  localStorage.removeItem('currentUser');
};
