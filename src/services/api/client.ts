import axios from "axios";
import type { AxiosError, InternalAxiosRequestConfig } from "axios";
import { getAccessToken } from "@/services/auth/accessToken";

export const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:3000/api";

export const publicApi = axios.create({
  baseURL: API_BASE_URL,
});

export const cookieAuthApi = axios.create({
  baseURL: import.meta.env.DEV ? "/api" : API_BASE_URL,
  withCredentials: true,
});

export const authenticatedApi = axios.create({
  baseURL: API_BASE_URL,
});

authenticatedApi.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = getAccessToken();

    if (token) {
      config.headers.set("Authorization", `Bearer ${token}`);
    }

    return config;
  }
);

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly fieldErrors?: Record<string, string[]>;
  readonly verificationToken?: string;
  readonly retryAfterSeconds?: number;

  constructor(
    status: number,
    message: string,
    options?: Pick<ApiError, "code" | "fieldErrors" | "verificationToken" | "retryAfterSeconds">
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = options?.code;
    this.fieldErrors = options?.fieldErrors;
    this.verificationToken = options?.verificationToken;
    this.retryAfterSeconds = options?.retryAfterSeconds;
  }
}

interface ApiErrorPayload {
  message?: string;
  error?: string;
  code?: string;
  errors?: Record<string, string[]>;
  verificationToken?: string;
  retryAfterSeconds?: number;
}

export function onPrivateEmailVerificationRequired(onDenied: () => void): () => void {
  const interceptor = authenticatedApi.interceptors.response.use(undefined, (error: unknown) => {
    if (axios.isAxiosError<ApiErrorPayload>(error) && error.response?.status === 403) {
      const payload = error.response.data;
      const token = getAccessToken();
      if (
        payload?.code === "EMAIL_VERIFICATION_REQUIRED" &&
        !payload.verificationToken &&
        token &&
        error.config?.headers.get("Authorization") === `Bearer ${token}`
      ) {
        onDenied();
      }
    }
    throw error;
  });
  return () => authenticatedApi.interceptors.response.eject(interceptor);
}

export function getApiError(error: unknown): ApiError {
  if (!axios.isAxiosError<ApiErrorPayload>(error)) {
    return new ApiError(
      0,
      error instanceof Error ? error.message : "No se pudo conectar con el servidor"
    );
  }

  const axiosError = error as AxiosError<ApiErrorPayload>;
  const status = axiosError.response?.status || 0;
  const payload = axiosError.response?.data;

  return new ApiError(
    status,
    payload?.message || payload?.error || axiosError.message || "Error de red",
    {
      code: payload?.code,
      fieldErrors: payload?.errors,
      verificationToken: payload?.verificationToken,
      retryAfterSeconds: payload?.retryAfterSeconds,
    }
  );
}
