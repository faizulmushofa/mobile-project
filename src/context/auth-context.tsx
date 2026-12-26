import React, { createContext, useContext, useEffect, useState } from "react";
import { ApiError, apiRequest, tokenStorage } from "@/services/api-service";

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  phone?: string | null;
  role: string;
}

export interface RegisterExtraData {
  phone?: string;
  location?: string;
  role?: string;
}

interface AuthResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: AuthUser;
  message?: string;
}

export interface AuthContextType {
  user: AuthUser | null;
  session: string | null;
  loading: boolean;
  initializing: boolean;
  login: (
    email: string,
    password: string
  ) => Promise<{ success: boolean; message?: string; data?: AuthUser }>;
  register: (
    fullName: string,
    email: string,
    password: string,
    extra?: RegisterExtraData
  ) => Promise<{
    success: boolean;
    message?: string;
    data?: AuthUser;
    fieldErrors?: Record<string, string>;
  }>;
  logout: () => Promise<{ success: boolean; message?: string }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [session, setSession] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [initializing, setInitializing] = useState<boolean>(true);

  useEffect(() => {
    let isMounted = true;

    const restoreSession = async () => {
      try {
        const storedToken = await tokenStorage.get();
        if (!storedToken) {
          return;
        }
        const res = await apiRequest<{ user: AuthUser }>("/me");
        if (isMounted) {
          setSession(storedToken);
          setUser(res.user);
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          await tokenStorage.remove();
        }
        if (isMounted) {
          setSession(null);
          setUser(null);
        }
      } finally {
        if (isMounted) {
          setInitializing(false);
        }
      }
    };

    restoreSession();

    return () => {
      isMounted = false;
    };
  }, []);

  const login = async (email: string, password: string) => {
    setLoading(true);
    try {
      const cleanEmail = email.trim().toLowerCase();
      const res = await apiRequest<AuthResponse>("/login", {
        method: "POST",
        body: JSON.stringify({ email: cleanEmail, password }),
      });

      await tokenStorage.set(res.access_token);
      setSession(res.access_token);
      setUser(res.user);
      return { success: true, data: res.user };
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Terjadi kesalahan saat masuk.";
      return { success: false, message };
    } finally {
      setLoading(false);
    }
  };

  const register = async (
    fullName: string,
    email: string,
    password: string,
    extra?: RegisterExtraData
  ) => {
    setLoading(true);
    try {
      const cleanEmail = email.trim().toLowerCase();
      const res = await apiRequest<AuthResponse>("/register", {
        method: "POST",
        body: JSON.stringify({
          name: fullName.trim(),
          email: cleanEmail,
          phone: extra?.phone?.trim() || null,
          password,
          password_confirmation: password,
        }),
      });

      await tokenStorage.remove();
      setSession(null);
      setUser(null);

      return {
        success: true,
        message: res.message || "Akun berhasil terdaftar!",
        data: res.user,
      };
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat pendaftaran.";
      const fieldErrors: Record<string, string> = {};
      if (err instanceof ApiError && err.errors) {
        for (const [key, messages] of Object.entries(err.errors)) {
          if (Array.isArray(messages) && typeof messages[0] === "string") {
            fieldErrors[key] = messages[0];
          }
        }
      }
      return {
        success: false,
        message,
        fieldErrors:
          Object.keys(fieldErrors).length > 0 ? fieldErrors : undefined,
      };
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    setLoading(true);
    try {
      await tokenStorage.remove();
    } catch (err) {
      console.warn(err);
    } finally {
      setSession(null);
      setUser(null);
      setLoading(false);
    }
    return { success: true };
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        initializing,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth harus digunakan di dalam <AuthProvider />");
  }
  return context;
};
