import { api } from '../api';

export interface AuthUser { id: number; email: string }
export interface AuthCredentials { email: string; password: string }
export interface RegistrationCredentials extends AuthCredentials { username: string }
interface TokenResponse { access_token: string; token_type: string }

export const authApi = {
  async login(credentials: AuthCredentials) {
    const body = new URLSearchParams({ username: credentials.email, password: credentials.password });
    return (await api.post<TokenResponse>('/auth/login', body, { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })).data;
  },
  async register(credentials: RegistrationCredentials) {
    return (await api.post<AuthUser>('/auth/register', credentials)).data;
  },
  async me() {
    return (await api.get<AuthUser>('/auth/me')).data;
  },
};
