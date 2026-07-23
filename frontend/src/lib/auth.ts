// auth.ts — manages login state in the browser
//
// WHY localStorage?
//   When you close and reopen the browser, localStorage persists.
//   So the user stays logged in (token doesn't disappear on refresh).
//
// HOW TO UPDATE:
//   - Want to auto-logout after inactivity? Add a timestamp check in isLoggedIn()
//   - Want to use cookies instead? Replace localStorage with document.cookie

export const saveToken = (token: string) => {
  localStorage.setItem('token', token);
};

export const getToken = () => {
  return localStorage.getItem('token');
};

export const removeToken = () => {
  localStorage.removeItem('token');
};

export const isLoggedIn = () => {
  return !!localStorage.getItem('token');
};

// Save the logged-in user's basic info so we can show "your" messages differently
export const saveUser = (user: { id: number; name: string; email: string }) => {
  localStorage.setItem('currentUser', JSON.stringify(user));
};

export const getCurrentUser = (): { id: number; name: string; email: string } | null => {
  const raw = localStorage.getItem('currentUser');
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

export const logout = () => {
  localStorage.removeItem('token');
  localStorage.removeItem('currentUser');
};
