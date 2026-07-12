"use client";

import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import {
  Plus,
  Pencil,
  Trash2,
  Loader2,
  Users as UsersIcon,
  UserCheck,
  Crown,
  Shield,
  Power,
} from "lucide-react";

import { useAuthStore } from "@/lib/stores/auth-store";
import { USER_ROLES } from "@/lib/constants";
import { PageHeader } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { DataTable, type Column } from "@/components/app/data-table";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface User {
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

interface UsersListResponse {
  users: User[];
  summary: {
    total: number;
    active: number;
    owners: number;
    admins: number;
  };
}

// ---------------------------------------------------------------------------
// Schemas
// ---------------------------------------------------------------------------

const UserCreateSchema = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.string().email("Valid email is required"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  role: z.enum([USER_ROLES.OWNER, USER_ROLES.ADMIN]).default(USER_ROLES.ADMIN),
  phone: z.string().optional(),
  active: z.boolean().default(true),
});
type UserCreateValues = z.infer<typeof UserCreateSchema>;

const UserEditSchema = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.string().email("Valid email is required"),
  password: z.string().optional().or(z.literal("")),
  role: z.enum([USER_ROLES.OWNER, USER_ROLES.ADMIN]),
  phone: z.string().optional(),
  active: z.boolean(),
});
type UserEditValues = z.infer<typeof UserEditSchema>;

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

export function UsersView() {
  const { user: currentUser } = useAuthStore();
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);

  const { data, isLoading } = useQuery<UsersListResponse>({
    queryKey: ["users", "list"],
    queryFn: async () => {
      const res = await fetch("/api/users", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error ?? "Failed");
      return json.data as UsersListResponse;
    },
  });

  const createMutation = useMutation({
    mutationFn: async (values: UserCreateValues) => {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error ?? "Failed");
      return json.data;
    },
    onSuccess: () => {
      toast.success("User created");
      queryClient.invalidateQueries({ queryKey: ["users"] });
      setDialogOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const updateMutation = useMutation({
    mutationFn: async ({
      id,
      values,
    }: {
      id: string;
      values: UserEditValues;
    }) => {
      const body: Record<string, unknown> = { ...values };
      // Don't send empty password.
      if (!body.password) delete body.password;
      const res = await fetch(`/api/users/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error ?? "Failed");
      return json.data;
    },
    onSuccess: () => {
      toast.success("User updated");
      queryClient.invalidateQueries({ queryKey: ["users"] });
      setDialogOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/users/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error ?? "Failed");
      return json.data;
    },
    onSuccess: () => {
      toast.success("User deleted");
      queryClient.invalidateQueries({ queryKey: ["users"] });
      setDeleteTarget(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggleActiveMutation = useMutation({
    mutationFn: async (u: User) => {
      const res = await fetch(`/api/users/${u.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: u.name,
          email: u.email,
          role: u.role,
          phone: u.phone ?? "",
          active: !u.active,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error ?? "Failed");
      return json.data;
    },
    onSuccess: (_d, u) => {
      toast.success(`${u.name} ${u.active ? "deactivated" : "activated"}`);
      queryClient.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };
  const openEdit = (u: User) => {
    setEditing(u);
    setDialogOpen(true);
  };

  const summary = data?.summary ?? { total: 0, active: 0, owners: 0, admins: 0 };

  const columns: Column<User>[] = useMemo(
    () => [
      {
        key: "name",
        header: "User",
        cell: (u) => (
          <div className="flex flex-col">
            <span className="font-medium">{u.name}</span>
            <span className="text-xs text-muted-foreground">{u.email}</span>
          </div>
        ),
      },
      {
        key: "role",
        header: "Role",
        cell: (u) => (
          <Badge
            variant="outline"
            className={
              u.role === "OWNER"
                ? "border-transparent bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                : "border-transparent bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300"
            }
          >
            {u.role === "OWNER" ? (
              <Crown className="mr-1 h-3 w-3" />
            ) : (
              <Shield className="mr-1 h-3 w-3" />
            )}
            {u.role === "OWNER" ? "Owner" : "Admin"}
          </Badge>
        ),
      },
      {
        key: "phone",
        header: "Phone",
        cell: (u) => (
          <span className="text-sm text-muted-foreground">
            {u.phone || "—"}
          </span>
        ),
      },
      {
        key: "active",
        header: "Status",
        cell: (u) => (
          <StatusBadge status={u.active ? "COMPLETED" : "CANCELLED"} label={u.active ? "Active" : "Inactive"} />
        ),
      },
      {
        key: "lastLoginAt",
        header: "Last Login",
        cell: (u) => (
          <span className="text-sm text-muted-foreground">
            {u.lastLoginAt
              ? formatDistanceToNow(new Date(u.lastLoginAt), {
                  addSuffix: true,
                })
              : "Never"}
          </span>
        ),
      },
      {
        key: "createdAt",
        header: "Created",
        cell: (u) => (
          <span className="text-sm text-muted-foreground">
            {formatDistanceToNow(new Date(u.createdAt), { addSuffix: true })}
          </span>
        ),
      },
      {
        key: "actions",
        header: "Actions",
        headerClassName: "text-right",
        className: "text-right",
        cell: (u) => (
          <div className="flex justify-end gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={() => openEdit(u)}
              aria-label="Edit"
            >
              <Pencil className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={() => toggleActiveMutation.mutate(u)}
              disabled={u.id === currentUser?.id}
              aria-label={u.active ? "Deactivate" : "Activate"}
              title={u.active ? "Deactivate" : "Activate"}
            >
              <Power
                className={cnAction(u.active, "h-4 w-4")}
              />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-rose-600 hover:text-rose-700"
              onClick={() => setDeleteTarget(u)}
              disabled={u.id === currentUser?.id}
              aria-label="Delete"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ),
      },
    ],
    [currentUser?.id, toggleActiveMutation],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="User Management"
        subtitle="Manage staff accounts and roles"
        actions={
          <Button
            onClick={openCreate}
            className="bg-primary text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Add User
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Users"
          value={summary.total}
          subtitle="All accounts"
          icon={UsersIcon}
          iconClassName="bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300"
        />
        <StatCard
          label="Active Users"
          value={summary.active}
          subtitle="Can sign in"
          icon={UserCheck}
          iconClassName="bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
        />
        <StatCard
          label="Owners"
          value={summary.owners}
          subtitle="Full access"
          icon={Crown}
          iconClassName="bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
        />
        <StatCard
          label="Admins"
          value={summary.admins}
          subtitle="Standard access"
          icon={Shield}
          iconClassName="bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"
        />
      </div>

      {isLoading || !data ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={data.users}
          searchKey="name"
          searchPlaceholder="Search users by name..."
          emptyMessage="No users yet. Click 'Add User' to create one."
          getRowId={(u) => u.id}
          pageSize={10}
        />
      )}

      <UserFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editing={editing}
        submitting={createMutation.isPending || updateMutation.isPending}
        onSubmit={(values) => {
          if (editing) {
            const editValues: UserEditValues = {
              name: values.name,
              email: values.email,
              password: values.password ?? "",
              role: values.role,
              phone: values.phone ?? "",
              active: values.active,
            };
            updateMutation.mutate({ id: editing.id, values: editValues });
          } else {
            createMutation.mutate(values as UserCreateValues);
          }
        }}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete user?"
        description={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.name}" (${deleteTarget.email})? This action cannot be undone.`
            : ""
        }
        confirmLabel="Delete"
        destructive
        loading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
      />
    </div>
  );
}

function cnAction(active: boolean, cls: string): string {
  return active
    ? `${cls} text-emerald-600`
    : `${cls} text-muted-foreground`;
}

// ---------------------------------------------------------------------------
// Form dialog
// ---------------------------------------------------------------------------

interface UserFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: User | null;
  submitting: boolean;
  onSubmit: (values: Partial<UserCreateValues & UserEditValues>) => void;
}

function UserFormDialog({
  open,
  onOpenChange,
  editing,
  submitting,
  onSubmit,
}: UserFormDialogProps) {
  const isEdit = !!editing;

  const defaultCreate: UserCreateValues = {
    name: "",
    email: "",
    password: "",
    role: USER_ROLES.ADMIN,
    phone: "",
    active: true,
  };
  const defaultEdit: UserEditValues = {
    name: editing?.name ?? "",
    email: editing?.email ?? "",
    password: "",
    role: editing?.role ?? USER_ROLES.ADMIN,
    phone: editing?.phone ?? "",
    active: editing?.active ?? true,
  };

  const form = useForm<UserEditValues>({
    resolver: zodResolver(isEdit ? UserEditSchema : (UserCreateSchema as unknown as typeof UserEditSchema)),
    defaultValues: isEdit ? defaultEdit : (defaultCreate as UserEditValues),
    values: isEdit ? defaultEdit : (defaultCreate as UserEditValues),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit User" : "Add User"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Update this user's details. Leave the password blank to keep the current one."
              : "Create a new staff account."}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit((v) => onSubmit(v))}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">
                Name <span className="text-rose-500">*</span>
              </Label>
              <Input {...form.register("name")} placeholder="Jane Doe" />
              {form.formState.errors.name && (
                <p className="text-[11px] text-destructive">
                  {form.formState.errors.name.message}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">
                Email <span className="text-rose-500">*</span>
              </Label>
              <Input
                type="email"
                {...form.register("email")}
                placeholder="jane@pharmacy.com"
              />
              {form.formState.errors.email && (
                <p className="text-[11px] text-destructive">
                  {form.formState.errors.email.message}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">
                Password{" "}
                {isEdit ? (
                  <span className="text-muted-foreground">(leave blank to keep)</span>
                ) : (
                  <span className="text-rose-500">*</span>
                )}
              </Label>
              <Input
                type="password"
                {...form.register("password")}
                placeholder="••••••••"
              />
              {form.formState.errors.password && (
                <p className="text-[11px] text-destructive">
                  {form.formState.errors.password.message}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Phone</Label>
              <Input {...form.register("phone")} placeholder="+1 555 010 2030" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Role</Label>
              <Controller
                control={form.control}
                name="role"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={USER_ROLES.ADMIN}>Admin</SelectItem>
                      <SelectItem value={USER_ROLES.OWNER}>Owner</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Account Status</Label>
              <Controller
                control={form.control}
                name="active"
                render={({ field }) => (
                  <div className="flex items-center gap-2 pt-1.5">
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                    <span className="text-sm">
                      {field.value ? "Active" : "Inactive"}
                    </span>
                  </div>
                )}
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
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
              {isEdit ? "Save Changes" : "Create User"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
