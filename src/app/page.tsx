"use client";

import { useEffect } from "react";
import { useAuthStore } from "@/lib/stores/auth-store";
import { AppShell } from "@/components/app-shell";
import { LoginPage } from "@/components/auth/login-page";
import { FullScreenLoader } from "@/components/app/full-screen-loader";

export default function Page() {
  const { user, loading, fetchUser } = useAuthStore();

  useEffect(() => {
    void fetchUser();
  }, [fetchUser]);

  if (loading && !user) return <FullScreenLoader label="Loading MULUADU PHARMACY..." />;
  if (!user) return <LoginPage />;
  return <AppShell />;
}
