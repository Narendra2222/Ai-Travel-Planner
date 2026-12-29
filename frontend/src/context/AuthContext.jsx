import { createContext, useContext, useState, useCallback, useEffect } from 'react';
import apiClient, { clearApiCache } from '../api/apiClient';

const AuthContext = createContext(null);

const TOKEN_KEY = 'voyageai_token';
const USER_KEY = 'voyageai_user';

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem(USER_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(false);

  const persistSession = useCallback((jwt, userData) => {
    setToken(jwt);
    setUser(userData);
    localStorage.setItem(TOKEN_KEY, jwt);
    localStorage.setItem(USER_KEY, JSON.stringify(userData));
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    clearApiCache();
    try {
      navigator.serviceWorker?.controller?.postMessage({ type: 'CLEAR_USER_CACHE' });
    } catch {}
  }, []);

  const loginWithGoogle = useCallback(
    async (idToken) => {
      setLoading(true);
      try {
        const { data } = await apiClient.post('/auth/google', { idToken });
        persistSession(data.token, data.user);
        return data;
      } finally {
        setLoading(false);
      }
    },
    [persistSession]
  );

  const login = useCallback(
    async (email, password) => {
      setLoading(true);
      try {
        const { data } = await apiClient.post('/auth/login', { email, password });
        persistSession(data.token, data.user);
        return data;
      } finally {
        setLoading(false);
      }
    },
    [persistSession]
  );

  const register = useCallback(
    async (payload) => {
      setLoading(true);
      try {
        const { data } = await apiClient.post('/auth/register', payload);
        if (data.token && data.user) {
          persistSession(data.token, data.user);
        }
        return data;
      } finally {
        setLoading(false);
      }
    },
    [persistSession]
  );

  // Validate stored JWT against backend when token exists
  useEffect(() => {
    if (!token) return;
    let active = true;
    apiClient
      .get('/users/me')
      .then(({ data }) => {
        if (active) {
          setUser(data);
          localStorage.setItem(USER_KEY, JSON.stringify(data));
        }
      })
      .catch((err) => {
        if (active && (err.status === 401 || err.status === 403)) {
          logout();
        }
      });
    return () => {
      active = false;
    };
  }, [token, logout]);

  useEffect(() => {
    const onUnauthorized = () => logout();
    const onStorage = (e) => {
      if (e.key === TOKEN_KEY) {
        setToken(e.newValue || null);
        if (!e.newValue) setUser(null);
      } else if (e.key === USER_KEY) {
        try {
          setUser(e.newValue ? JSON.parse(e.newValue) : null);
        } catch {
          setUser(null);
        }
      }
    };
    window.addEventListener('voyageai:unauthorized', onUnauthorized);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('voyageai:unauthorized', onUnauthorized);
      window.removeEventListener('storage', onStorage);
    };
  }, [logout]);

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        loading,
        isAuthenticated: Boolean(token && user),
        login,
        loginWithGoogle,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
