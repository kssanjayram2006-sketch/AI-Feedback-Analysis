import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authApi, TOKEN_KEY } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem(TOKEN_KEY)));

  useEffect(() => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    authApi
      .getMe()
      .then((data) => {
        if (!cancelled && data?.user) {
          setUser(data.user);
        }
      })
      .catch(() => {
        if (!cancelled) {
          localStorage.removeItem(TOKEN_KEY);
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const persistAuth = useCallback((data) => {
    if (data?.token) {
      localStorage.setItem(TOKEN_KEY, data.token);
    }
    setUser(data?.user || null);
    return data;
  }, []);

  const login = useCallback(
    async (credentials) => {
      const data = await authApi.login(credentials);
      return persistAuth(data);
    },
    [persistAuth]
  );

  const register = useCallback(
    async ({ name, email, password, role = 'student' }) => {
      const fn = role === 'admin' ? authApi.registerAdmin : authApi.registerStudent;
      const data = await fn({ name, email, password });
      return persistAuth(data);
    },
    [persistAuth]
  );

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
