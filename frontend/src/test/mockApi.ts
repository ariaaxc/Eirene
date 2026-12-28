import { AxiosError, type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { afterEach } from 'vitest';
import { api } from '../api';

const originalAdapter = api.defaults.adapter;

export function mockApi(handler: (request: InternalAxiosRequestConfig) => { status?: number; data: unknown } | Promise<{ status?: number; data: unknown }>) {
  const adapter: AxiosAdapter = async config => {
    const result = await handler(config);
    const response: AxiosResponse = { data: result.data, status: result.status ?? 200, statusText: '', headers: {}, config };
    if (response.status >= 400) throw new AxiosError('Request failed', 'ERR_BAD_RESPONSE', config, undefined, response);
    return response;
  };
  api.defaults.adapter = adapter;
}

afterEach(() => { api.defaults.adapter = originalAdapter; });
