// Client-side app state: view navigation + sidebar UI state.

import { create } from "zustand";

export type View =
  | "dashboard"
  | "medicines"
  | "categories"
  | "suppliers"
  | "inventory"
  | "sales"
  | "sales-history"
  | "purchases"
  | "expenses"
  | "reports"
  | "analytics"
  | "activity-log"
  | "notifications"
  | "users"
  | "settings";

interface AppState {
  view: View;
  viewParams: Record<string, unknown>;
  sidebarOpen: boolean;
  setView: (view: View, params?: Record<string, unknown>) => void;
  setSidebarOpen: (open: boolean) => void;
}

export const useAppStore = create<AppState>((set) => ({
  view: "dashboard",
  viewParams: {},
  sidebarOpen: false,
  setView: (view, params = {}) =>
    set({ view, viewParams: params, sidebarOpen: false }),
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
}));
