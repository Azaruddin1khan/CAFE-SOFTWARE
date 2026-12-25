"use client";

import { useContext } from "react";
import { SessionContext } from "next-auth/react";
import type { AuthSessionStatus } from "@/types/auth";

export function useAuthSession() {
  const session = useContext(SessionContext);

  const status: AuthSessionStatus = !session
    ? "loading"
    : session.status === "loading"
      ? "loading"
      : session.status === "authenticated"
        ? "authenticated"
        : "unauthenticated";

  return {
    session: session?.data ?? null,
    status,
    isLoading: status === "loading",
    isAuthenticated: status === "authenticated",
    isUnauthenticated: status === "unauthenticated",
    update: session?.update ?? (async () => null),
  };
}
