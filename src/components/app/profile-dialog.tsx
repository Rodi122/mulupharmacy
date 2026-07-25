"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import {
  Loader2,
  User as UserIcon,
  Crown,
  Shield,
  KeyRound,
} from "lucide-react";

import { useAuthStore } from "@/lib/stores/auth-store";
import { USER_ROLES } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ProfileData {
  id: string;
  email: string;
  name: string;
  role: "OWNER" | "ADMIN";
  phone: string | null;
  avatar: string | null;
  active: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Schema
// ---------------------------------------------------------------------------

const ProfileSchema = z
  .object({
    name: z.string().min(1, "Name is required"),
    email: z.string().email("Please enter a valid email"),
    phone: z.string().optional(),
    currentPassword: z.string().optional(),
    newPassword: z.string().optional(),
    confirmPassword: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    const changingPassword = !!data.newPassword && data.newPassword.length > 0;
    if (!changingPassword) return;

    if (!data.currentPassword) {
      ctx.addIssue({
        code: "custom",
        path: ["currentPassword"],
        message: "Current password is required to change password",
      });
    }
    if (data.newPassword!.length < 6) {
      ctx.addIssue({
        code: "custom",
        path: ["newPassword"],
        message: "New password must be at least 6 characters",
      });
    }
    if (data.newPassword !== data.confirmPassword) {
      ctx.addIssue({
        code: "custom",
        path: ["confirmPassword"],
        message: "Passwords do not match",
      });
    }
  });

type ProfileForm = z.infer<typeof ProfileSchema>;

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface ProfileDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ProfileDialog({ open, onOpenChange }: ProfileDialogProps) {
  const { fetchUser } = useAuthStore();
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<ProfileForm>({
    resolver: zodResolver(ProfileSchema),
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  // Fetch the current profile when the dialog opens.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/auth/profile", { cache: "no-store" });
        const json = await res.json();
        if (!res.ok || !json.success) {
          toast.error(json.error ?? "Failed to load profile");
          onOpenChange(false);
          return;
        }
        const p: ProfileData = json.data;
        if (cancelled) return;
        form.reset({
          name: p.name,
          email: p.email,
          phone: p.phone ?? "",
          currentPassword: "",
          newPassword: "",
          confirmPassword: "",
        });
      } catch {
        if (!cancelled) {
          toast.error("Failed to load profile");
          onOpenChange(false);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, form, onOpenChange]);

  const onSubmit = async (values: ProfileForm) => {
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        name: values.name,
        email: values.email,
        phone: values.phone ?? "",
      };
      if (values.newPassword && values.newPassword.length > 0) {
        payload.currentPassword = values.currentPassword;
        payload.newPassword = values.newPassword;
      }
      const res = await fetch("/api/auth/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Failed to update profile");
        return;
      }
      // Refresh the auth store so the topbar shows the new name/email.
      await fetchUser();
      toast.success("Profile updated successfully");
      onOpenChange(false);
    } catch (e) {
      console.error(e);
      toast.error("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserIcon className="h-5 w-5 text-primary" />
            My Profile
          </DialogTitle>
          <DialogDescription>
            Update your account details and password.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <ProfileFormBody
            form={form}
            submitting={submitting}
            onCancel={() => onOpenChange(false)}
            onSubmit={onSubmit}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Form body
// ---------------------------------------------------------------------------

interface ProfileFormBodyProps {
  form: ReturnType<typeof useForm<ProfileForm>>;
  submitting: boolean;
  onCancel: () => void;
  onSubmit: (values: ProfileForm) => Promise<void>;
}

function ProfileFormBody({
  form,
  submitting,
  onCancel,
  onSubmit,
}: ProfileFormBodyProps) {
  // We rely on the auth store for the role badge — that's fresher than the
  // form snapshot and avoids an extra API field.
  const { user } = useAuthStore();

  return (
    <form
      onSubmit={form.handleSubmit(onSubmit)}
      className="space-y-4"
    >
      {/* Read-only identity summary */}
      <div className="flex items-center justify-between rounded-lg border bg-muted/30 px-3 py-2.5">
        <div className="flex items-center gap-2">
          {user?.role === USER_ROLES.OWNER ? (
            <Crown className="h-4 w-4 text-amber-600" />
          ) : (
            <Shield className="h-4 w-4 text-slate-500" />
          )}
          <span className="text-sm font-medium">{user?.name}</span>
        </div>
        <Badge
          variant="outline"
          className={
            user?.role === USER_ROLES.OWNER
              ? "border-transparent bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
              : "border-transparent bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300"
          }
        >
          {user?.role === USER_ROLES.OWNER ? "Owner" : "Admin"}
        </Badge>
      </div>

      {/* Editable fields */}
      <div className="space-y-1.5">
        <Label className="text-xs font-medium" htmlFor="profile-name">
          Full Name <span className="text-rose-500">*</span>
        </Label>
        <Input
          id="profile-name"
          {...form.register("name")}
          placeholder="Jane Doe"
        />
        {form.formState.errors.name && (
          <p className="text-[11px] text-destructive">
            {form.formState.errors.name.message}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs font-medium" htmlFor="profile-email">
          Email <span className="text-rose-500">*</span>
        </Label>
        <Input
          id="profile-email"
          type="email"
          autoComplete="email"
          {...form.register("email")}
          placeholder="you@pharmacy.com"
        />
        {form.formState.errors.email && (
          <p className="text-[11px] text-destructive">
            {form.formState.errors.email.message}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs font-medium" htmlFor="profile-phone">
          Phone
        </Label>
        <Input
          id="profile-phone"
          {...form.register("phone")}
          placeholder="+251 911 000 000"
        />
      </div>

      <Separator />

      {/* Password change */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5">
          <KeyRound className="h-3.5 w-3.5 text-muted-foreground" />
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Change Password
          </p>
        </div>
        <p className="text-[11px] text-muted-foreground">
          Leave the new password blank to keep your current password.
        </p>
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs font-medium" htmlFor="profile-current">
          Current Password
        </Label>
        <Input
          id="profile-current"
          type="password"
          autoComplete="current-password"
          {...form.register("currentPassword")}
          placeholder="••••••••"
        />
        {form.formState.errors.currentPassword && (
          <p className="text-[11px] text-destructive">
            {form.formState.errors.currentPassword.message}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label className="text-xs font-medium" htmlFor="profile-new">
            New Password
          </Label>
          <Input
            id="profile-new"
            type="password"
            autoComplete="new-password"
            {...form.register("newPassword")}
            placeholder="••••••••"
          />
          {form.formState.errors.newPassword && (
            <p className="text-[11px] text-destructive">
              {form.formState.errors.newPassword.message}
            </p>
          )}
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-medium" htmlFor="profile-confirm">
            Confirm New Password
          </Label>
          <Input
            id="profile-confirm"
            type="password"
            autoComplete="new-password"
            {...form.register("confirmPassword")}
            placeholder="••••••••"
          />
          {form.formState.errors.confirmPassword && (
            <p className="text-[11px] text-destructive">
              {form.formState.errors.confirmPassword.message}
            </p>
          )}
        </div>
      </div>

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={submitting}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={submitting}
          className="bg-primary text-primary-foreground hover:bg-primary/90"
        >
          {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Save Changes
        </Button>
      </DialogFooter>
    </form>
  );
}
