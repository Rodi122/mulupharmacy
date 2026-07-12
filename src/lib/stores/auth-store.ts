// Client-side auth state. Calls /api/auth/me on mount, /api/auth/login and
// /api/auth/logout for auth actions.

import { create } from "zustand";
import type { SafeUser } from "@/lib/auth";

interface AuthState {
  user: SafeUser | null;
  loading: boolean;
  setUser: (user: SafeUser | null) => void;
  fetchUser: () => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  loading: true,
  setUser: (user) => set({ user }),
  fetchUser: async () => {
    try {
      set({ loading: true });
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) {
        set({ user: null });
        return;
      }
      const json = await res.json();
      set({ user: json?.data ?? null });
    } catch {
      set({ user: null });
    } finally {
      set({ loading: false });
    }
  },
  logout: async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      set({ user: null });
    }
  },
}));
