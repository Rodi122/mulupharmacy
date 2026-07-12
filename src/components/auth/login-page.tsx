"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Pill, Eye, EyeOff, ShieldCheck, User } from "lucide-react";
import { toast } from "sonner";

import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useAuthStore } from "@/lib/stores/auth-store";

const LoginSchema = z.object({
  email: z.string().email("Please enter a valid email"),
  password: z.string().min(1, "Password is required"),
});

type LoginForm = z.infer<typeof LoginSchema>;

export function LoginPage() {
  const { fetchUser } = useAuthStore();
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Fetch public pharmacy settings (name + logo) for the branded header.
  // Falls back to "MULUADU PHARMACY" silently if the request fails.
  const { data: publicSettings } = useQuery<Record<string, string>>({
    queryKey: ["public-settings"],
    queryFn: async () => {
      const res = await fetch("/api/settings/public", { cache: "no-store" });
      const json = await res.json();
      return (json?.data ?? {}) as Record<string, string>;
    },
    staleTime: 5 * 60 * 1000,
  });
  const pharmacyName =
    publicSettings?.["pharmacy.name"] || "MULUADU PHARMACY";
  const logoUrl = publicSettings?.["pharmacy.logoUrl"] || "";

  const form = useForm<LoginForm>({
    resolver: zodResolver(LoginSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = async (values: LoginForm) => {
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Login failed");
        return;
      }
      toast.success(`Welcome back, ${json.data.name}!`);
      await fetchUser();
    } catch (e) {
      console.error(e);
      toast.error("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (role: "owner" | "admin") => {
    if (role === "owner") {
      form.setValue("email", "muluadupharmacy@gmail.com");
      form.setValue("password", "mulu@122122");
    } else {
      form.setValue("email", "admin@pharmacy.com");
      form.setValue("password", "admin123");
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-emerald-50 via-background to-background px-4 py-10">
      {/* Decorative background blobs */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-24 -right-24 h-72 w-72 rounded-full bg-primary/10 blur-3xl" />
        <div className="absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-primary/5 blur-3xl" />
      </div>

      <div className="relative z-10 w-full max-w-md">
        {/* Brand */}
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl bg-primary text-primary-foreground shadow-sm">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={`${pharmacyName} logo`}
                className="h-full w-full object-cover"
              />
            ) : (
              <Pill className="h-7 w-7" />
            )}
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight">
              {pharmacyName}
            </h1>
            <p className="text-sm text-muted-foreground">
              Sign in to your pharmacy dashboard
            </p>
          </div>
        </div>

        <Card className="border-border/60 shadow-sm">
          <CardContent className="p-6">
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@pharmacy.com"
                  {...form.register("email")}
                />
                {form.formState.errors.email && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.email.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="••••••••"
                    className="pr-10"
                    {...form.register("password")}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                {form.formState.errors.password && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.password.message}
                  </p>
                )}
              </div>

              <Button
                type="submit"
                disabled={submitting}
                className="w-full"
                size="lg"
              >
                {submitting ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : null}
                Sign in
              </Button>
            </form>

            <div className="mt-6 rounded-lg border border-dashed bg-muted/30 p-3">
              <p className="mb-2 text-xs font-medium text-muted-foreground">
                Demo credentials — click to autofill:
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => fillDemo("owner")}
                  className="flex flex-col gap-1 rounded-md border bg-card p-2 text-left transition-colors hover:border-primary/40 hover:bg-primary/5"
                >
                  <span className="flex items-center gap-1.5 text-xs font-medium">
                    <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                    Owner
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    muluadupharmacy@gmail.com
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => fillDemo("admin")}
                  className="flex flex-col gap-1 rounded-md border bg-card p-2 text-left transition-colors hover:border-primary/40 hover:bg-primary/5"
                >
                  <span className="flex items-center gap-1.5 text-xs font-medium">
                    <User className="h-3.5 w-3.5 text-primary" />
                    Admin
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    admin@pharmacy.com
                  </span>
                </button>
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">
                Passwords: <code className="font-mono">mulu@122122</code> /{" "}
                <code className="font-mono">admin123</code>
              </p>
            </div>
          </CardContent>
        </Card>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          MULUADU PHARMACY © 2025 — Pharmacy Management System
        </p>
      </div>
    </div>
  );
}
