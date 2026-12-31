import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";

interface ApiErrorBody {
  success: false;
  message: string;
  code: string;
  details?: Array<{ field: string; message: string }>;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: Array<{ field: string; message: string }>;

  constructor(status: number, code: string, message: string, details?: ApiErrorBody["details"]) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? "http://localhost:5000/api/v1",
  withCredentials: true,
  headers: { "Content-Type": "application/json" },
  timeout: 30_000,
});

let csrfToken: string | null = null;
let csrfRequest: Promise<string> | null = null;

async function fetchCsrfToken(): Promise<string> {
  if (!csrfRequest) {
    csrfRequest = api
      .get<{ data: { csrfToken: string } }>("/auth/csrf")
      .then((response) => {
        csrfToken = response.data.data.csrfToken;
        return csrfToken;
      })
      .finally(() => {
        csrfRequest = null;
      });
  }
  return csrfRequest;
}

const MUTATING_METHODS = new Set(["post", "put", "patch", "delete"]);

api.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  const method = (config.method ?? "get").toLowerCase();
  if (MUTATING_METHODS.has(method)) {
    const token = csrfToken ?? (await fetchCsrfToken());
    config.headers.set("x-csrf-token", token);
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorBody>) => {
    const original = error.config as
      | (InternalAxiosRequestConfig & { _csrfRetried?: boolean })
      | undefined;

    // The CSRF token is bound to the session, so it rotates after login and
    // logout. Refresh it once and replay the request.
    if (
      error.response?.status === 403 &&
      error.response.data?.code === "CSRF_VALIDATION_FAILED" &&
      original &&
      !original._csrfRetried
    ) {
      original._csrfRetried = true;
      csrfToken = null;
      const token = await fetchCsrfToken();
      original.headers.set("x-csrf-token", token);
      return api.request(original);
    }

    if (error.response) {
      const body = error.response.data;
      throw new ApiError(
        error.response.status,
        body?.code ?? "REQUEST_FAILED",
        body?.message ?? "Request failed. Please try again.",
        body?.details,
      );
    }

    throw new ApiError(
      0,
      "NETWORK_ERROR",
      "Cannot reach the QSM Trading server. Check your connection and try again.",
    );
  },
);

export function resetCsrfToken(): void {
  csrfToken = null;
}
