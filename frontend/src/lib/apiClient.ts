import axios, { isAxiosError, type AxiosInstance } from "axios";

import { clearSession, getToken, UNAUTHORIZED_EVENT } from "./session";

declare module "axios" {
  interface AxiosRequestConfig {
    skipAuth?: boolean;
    branchId?: string;
    service?: keyof typeof SERVICE_URLS;
  }
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const normalizeOrigin = (value: string) =>
  value.replace(/\/+$/, "").replace(/\/api$/, "");

const gatewayUrl = normalizeOrigin(
  ((import.meta.env.VITE_API_GATEWAY_URL as string) || "").trim() ||
    "http://localhost:3000",
);

const SERVICE_URLS = {
  identity: gatewayUrl,
  catalog: gatewayUrl,
  inventory: gatewayUrl,
  order: gatewayUrl,
  payment: gatewayUrl,
  kitchen: gatewayUrl,
  workforce: gatewayUrl,
  engagement: gatewayUrl,
  notification: gatewayUrl,
  reporting: gatewayUrl,
} as const;

type ServiceName = keyof typeof SERVICE_URLS;

export const API_BASE_URL = SERVICE_URLS.identity.replace(/\/+$/, "") + "/api";

const serviceInstances: Record<ServiceName, AxiosInstance> = {} as Record<ServiceName, AxiosInstance>;

function getServiceInstance(service: ServiceName): AxiosInstance {
  if (!serviceInstances[service]) {
    const baseUrl = SERVICE_URLS[service].replace(/\/+$/, "");
    serviceInstances[service] = axios.create({
      baseURL: `${baseUrl}/api`,
      timeout: 15_000,
    });

    serviceInstances[service].interceptors.request.use((config) => {
      const token = getToken();

      if (token && !config.skipAuth) {
        config.headers.Authorization = `Bearer ${token}`;
      }

      if (config.branchId) {
        config.headers["x-branch-id"] = config.branchId;
      }

      return config;
    });

    serviceInstances[service].interceptors.response.use(
      (response) => response,
      (error: unknown) => {
        if (!isAxiosError(error)) {
          return Promise.reject(error);
        }

        if (!error.response) {
          const timedOut = error.code === "ECONNABORTED";
          return Promise.reject(
            new ApiError(
              timedOut
                ? "The server took too long to respond. Try again."
                : "Can't reach the server. Check your connection.",
              0
            )
          );
        }

        const { status, data } = error.response;

        if (status === 401 && getToken() && !error.config?.skipAuth) {
          clearSession();
          window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
        }

        return Promise.reject(
          new ApiError(extractMessage(data) ?? "Something went wrong", status)
        );
      }
    );
  }

  return serviceInstances[service];
}

function extractMessage(data: unknown): string | null {
  const message = (data as { message?: unknown } | null)?.message;
  if (Array.isArray(message)) return message.join(". ");
  return typeof message === "string" ? message : null;
}

function createApi(service: ServiceName) {
  const http = getServiceInstance(service);

  return {
    get: <T>(path: string, opts?: { auth?: boolean; branchId?: string }) =>
      http.get<T>(path, { skipAuth: opts?.auth === false, branchId: opts?.branchId }).then((r) => r.data),

    post: <T>(path: string, body?: unknown, opts?: { auth?: boolean; branchId?: string }) =>
      http.post<T>(path, body, { skipAuth: opts?.auth === false, branchId: opts?.branchId }).then((r) => r.data),

    patch: <T>(path: string, body?: unknown, opts?: { auth?: boolean; branchId?: string }) =>
      http.patch<T>(path, body, { skipAuth: opts?.auth === false, branchId: opts?.branchId }).then((r) => r.data),

    put: <T>(path: string, body?: unknown, opts?: { auth?: boolean; branchId?: string }) =>
      http.put<T>(path, body, { skipAuth: opts?.auth === false, branchId: opts?.branchId }).then((r) => r.data),

    delete: <T>(path: string, opts?: { auth?: boolean; branchId?: string }) =>
      http.delete<T>(path, { skipAuth: opts?.auth === false, branchId: opts?.branchId }).then((r) => r.data),
  };
}

export const api = {
  identity: createApi("identity"),
  catalog: createApi("catalog"),
  inventory: createApi("inventory"),
  order: createApi("order"),
  payment: createApi("payment"),
  kitchen: createApi("kitchen"),
  workforce: createApi("workforce"),
  engagement: createApi("engagement"),
  notification: createApi("notification"),
  reporting: createApi("reporting"),
};

export type { ServiceName };
export { SERVICE_URLS };