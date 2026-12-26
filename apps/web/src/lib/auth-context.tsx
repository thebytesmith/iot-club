import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { UserPublicDto } from "@iot-club/shared";
import {
  apiRequest,
  registerAuthInvalidationHandler,
  setAccessToken,
} from "./api-client";
import { AuthContext } from "./auth-store";

let inFlightBootstrap: Promise<{
  accessToken: string;
  user: UserPublicDto;
} | null> | null = null;

function fetchBootstrapSession(): Promise<{
  accessToken: string;
  user: UserPublicDto;
} | null> {
  if (inFlightBootstrap) {
    return inFlightBootstrap;
  }
  inFlightBootstrap = apiRequest<{
    accessToken: string;
    user: UserPublicDto;
  }>("/auth/refresh", {
    method: "POST",
    skipAuthRetry: true,
  })
    .then((res) => res.data)
    .catch(() => null)
    .finally(() => {
      inFlightBootstrap = null;
    });
  return inFlightBootstrap;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserPublicDto | null>(null);
  const [isBootstrapping, setIsBootstrapping] = useState(true);

  useEffect(() => {
    registerAuthInvalidationHandler(() => {
      setAccessToken(null);
      setUser(null);
    });

    let active = true;
    async function bootstrapSession() {
      const session = await fetchBootstrapSession();
      if (!active) return;
      if (session) {
        setAccessToken(session.accessToken);
        setUser(session.user);
      } else {
        setAccessToken(null);
        setUser(null);
      }
      setIsBootstrapping(false);
    }

    void bootstrapSession();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(
    async (input: {
      email: string;
      password: string;
      deviceLabel?: string;
    }) => {
      const res = await apiRequest<{
        accessToken: string;
        user: UserPublicDto;
      }>("/auth/login", {
        method: "POST",
        body: input,
      });
      setAccessToken(res.data.accessToken);
      setUser(res.data.user);
      return res.data.user;
    },
    [],
  );

  const register = useCallback(
    async (input: {
      fullName?: string;
      email: string;
      password: string;
      enrollmentNumber: string;
      department: string;
      yearOfStudy: number;
      graduationYear?: number;
    }) => {
      const res = await apiRequest<{
        accessToken: string;
        user: UserPublicDto;
      }>("/auth/register", {
        method: "POST",
        body: input,
      });
      setAccessToken(res.data.accessToken);
      setUser(res.data.user);
      return res.data.user;
    },
    [],
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest<{ loggedOut: boolean }>("/auth/logout", {
        method: "POST",
      });
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const res = await apiRequest<UserPublicDto>("/users/me");
    setUser(res.data);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isBootstrapping,
        login,
        register,
        logout,
        refreshUser,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
