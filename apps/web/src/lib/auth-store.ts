import { createContext, useContext } from "react";
import type { UserPublicDto } from "@iot-club/shared";

export interface AuthState {
  user: UserPublicDto | null;
  isBootstrapping: boolean;
  login: (input: {
    email: string;
    password: string;
    deviceLabel?: string;
  }) => Promise<UserPublicDto>;
  register: (input: {
    fullName?: string;
    email: string;
    password: string;
    enrollmentNumber: string;
    department: string;
    yearOfStudy: number;
    graduationYear?: number;
  }) => Promise<UserPublicDto>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUser: (user: UserPublicDto | null) => void;
}

export const AuthContext = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
