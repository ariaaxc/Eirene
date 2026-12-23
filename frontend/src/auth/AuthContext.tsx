import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { api } from '../api';
import { authApi, type AuthCredentials, type AuthUser, type RegistrationCredentials } from './authApi';

type AuthStatus = 'loading' | 'authenticated' | 'anonymous' | 'unavailable';
interface AuthContextValue {
  status: AuthStatus;
  user: AuthUser | null;
  login: (credentials: AuthCredentials) => Promise<void>;
  register: (credentials: RegistrationCredentials) => Promise<void>;
  logout: () => Promise<void>;
  retry: () => Promise<void>;
}
const AuthContext = createContext<AuthContextValue | null>(null);
const TOKEN_KEY = 'access_token';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);
  const generation = useRef(0);

  const retry = useCallback(async () => {
    const current = ++generation.current;
    if (!localStorage.getItem(TOKEN_KEY)) { setUser(null); setStatus('anonymous'); return; }
    setStatus('loading');
    try {
      const profile = await authApi.me();
      if (current === generation.current) { setUser(profile); setStatus('authenticated'); }
    } catch (error) {
      if (current !== generation.current) return;
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        localStorage.removeItem(TOKEN_KEY); setUser(null); setStatus('anonymous');
      } else { setStatus('unavailable'); }
    }
  }, []);

  useEffect(() => { void retry(); return () => { generation.current++; }; }, [retry]);
  useEffect(() => {
    const id = api.interceptors.response.use(response => response, error => {
      const path = error.config?.url as string | undefined;
      if (error.response?.status === 401 && !path?.startsWith('/auth/login') && !path?.startsWith('/auth/register')) {
        generation.current++; localStorage.removeItem(TOKEN_KEY); setUser(null); setStatus('anonymous');
      }
      return Promise.reject(error);
    });
    return () => api.interceptors.response.eject(id);
  }, []);

  const authenticate = async (credentials: AuthCredentials) => {
    const result = await authApi.login(credentials);
    if (!result.access_token) throw new Error('Некорректный ответ сервера');
    generation.current++;
    localStorage.setItem(TOKEN_KEY, result.access_token);
    try {
      const profile = await authApi.me();
      setUser(profile); setStatus('authenticated');
    } catch (error) {
      localStorage.removeItem(TOKEN_KEY);
      throw error;
    }
  };
  const register = async (credentials: RegistrationCredentials) => {
    await authApi.register(credentials);
    try { await authenticate(credentials); }
    catch { throw new Error('Аккаунт создан, но войти не удалось. Попробуйте войти вручную.'); }
  };
  const logout = async () => {
    generation.current++; localStorage.removeItem(TOKEN_KEY); setUser(null); setStatus('anonymous');
  };
  return <AuthContext.Provider value={{ status, user, login: authenticate, register, logout, retry }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
