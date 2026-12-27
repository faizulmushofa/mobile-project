import { API_URL } from "@/constants/api";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const AUTH_TOKEN_KEY = "auth_token";
let memoryToken: string | null = null;

export class ApiError extends Error {
  status: number;
  errors?: Record<string, string[]>;

  constructor(
    message: string,
    status: number,
    errors?: Record<string, string[]>
  ) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

export const tokenStorage = {
  get: async (): Promise<string | null> => {
    if (Platform.OS === "web") {
      try {
        const val =
          typeof localStorage !== "undefined"
            ? localStorage.getItem(AUTH_TOKEN_KEY)
            : null;
        return val || memoryToken;
      } catch {
        return memoryToken;
      }
    }
    try {
      const val = await SecureStore.getItemAsync(AUTH_TOKEN_KEY);
      return val || memoryToken;
    } catch {
      return memoryToken;
    }
  },
  set: async (token: string): Promise<void> => {
    memoryToken = token;
    if (Platform.OS === "web") {
      try {
        if (typeof localStorage !== "undefined") {
          localStorage.setItem(AUTH_TOKEN_KEY, token);
        }
      } catch {}
      return;
    }
    try {
      await SecureStore.setItemAsync(AUTH_TOKEN_KEY, token);
    } catch {}
  },
  remove: async (): Promise<void> => {
    memoryToken = null;
    if (Platform.OS === "web") {
      try {
        if (typeof localStorage !== "undefined") {
          localStorage.removeItem(AUTH_TOKEN_KEY);
        }
      } catch {}
      return;
    }
    try {
      await SecureStore.deleteItemAsync(AUTH_TOKEN_KEY);
    } catch {}
  },
};

const extractFieldErrors = (
  payload: unknown
): Record<string, string[]> | undefined => {
  if (!payload || typeof payload !== "object") return undefined;
  const record = payload as Record<string, unknown>;
  if (!record.errors || typeof record.errors !== "object") return undefined;
  return record.errors as Record<string, string[]>;
};

const extractErrorMessage = (payload: unknown, fallback: string): string => {
  if (!payload || typeof payload !== "object") return fallback;
  const record = payload as Record<string, unknown>;
  if (record.errors && typeof record.errors === "object") {
    const firstField = Object.values(record.errors)[0];
    if (Array.isArray(firstField) && typeof firstField[0] === "string") {
      return firstField[0];
    }
  }
  if (typeof record.message === "string" && record.message.trim()) {
    return record.message;
  }
  return fallback;
};

export const apiRequest = async <T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> => {
  const token = await tokenStorage.get();

  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    throw new ApiError(
      extractErrorMessage(payload, `Permintaan gagal (${response.status}).`),
      response.status,
      extractFieldErrors(payload)
    );
  }

  return payload as T;
};
