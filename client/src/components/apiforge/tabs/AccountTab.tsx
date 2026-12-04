import React, { useState } from "react";
import type { PublicUser } from "@shared/schema";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AlertTriangle, Loader2, Shield, Trash2, UserCheck } from "lucide-react";
import { toast } from "sonner";

interface AccountTabProps {
  isDemo: boolean;
  user: PublicUser | null;
  projectsCount: number;
  onExitDemoToAuth: () => void;
  onAccountDeleted: () => Promise<void> | void;
}

export function AccountTab({
  isDemo,
  user,
  projectsCount,
  onExitDemoToAuth,
  onAccountDeleted,
}: AccountTabProps) {
  const [confirmation, setConfirmation] = useState("");
  const utils = trpc.useUtils();

  const deleteAccountMut = trpc.auth.deleteAccount.useMutation({
    onSuccess: async () => {
      try {
        sessionStorage.removeItem("auth-cookie");
      } catch {
        // ignore storage unavailability
      }
      utils.auth.me.setData(undefined, null);
      await utils.invalidate();
      toast.success("Account permanently deleted");
      await onAccountDeleted();
    },
    onError: err => {
      toast.error(err.message || "Failed to delete account");
    },
  });

  const canDelete = confirmation.trim().toUpperCase() === "DELETE";

  const handleDelete = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canDelete || deleteAccountMut.isPending) return;
    deleteAccountMut.mutate({ confirmation: confirmation.trim() });
  };

  if (isDemo) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-medium tracking-[-0.015em] text-[#111827]">
            Account
          </h1>
          <p className="mt-1 text-sm text-[#4b5565]">
            You are currently exploring the local demo sandbox.
          </p>
        </div>

        <div className="rounded-xl border border-[#111827]/8 bg-white p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-sm font-medium text-[#111827]">
                Demo sandbox session
              </h2>
              <p className="mt-1 text-xs text-[#4b5565]">
                Demo data stays in your browser only. Sign in or create a verified
                account to save projects or manage account settings.
              </p>
            </div>
            <Button variant="accent" onClick={onExitDemoToAuth}>
              Sign in or create account
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-medium tracking-[-0.015em] text-[#111827]">
          Account
        </h1>
        <p className="mt-1 text-sm text-[#4b5565]">
          Review your profile details or permanently remove your APIForge account.
        </p>
      </div>

      {/* Profile Summary */}
      <div className="rounded-xl border border-[#111827]/8 bg-white p-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#111827]/10 bg-[#f8fafc] text-[#111827]">
            <UserCheck className="h-4 w-4" strokeWidth={1.5} />
          </div>
          <div>
            <h2 className="text-sm font-medium text-[#111827]">
              Profile details
            </h2>
            <p className="text-xs text-[#6b7487]">
              Authenticated workspace identity
            </p>
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-1 gap-4 border-t border-[#111827]/8 pt-5 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-[#6b7487]">Name</dt>
            <dd className="mt-1 text-sm font-medium text-[#111827]">
              {user?.name || "Developer"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#6b7487]">Email</dt>
            <dd className="mt-1 text-sm font-medium text-[#111827]">
              {user?.email || "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#6b7487]">Sign-in method</dt>
            <dd className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium capitalize text-[#111827]">
              <Shield className="h-3.5 w-3.5 text-[#16a34a]" strokeWidth={1.75} />
              <span>{user?.loginMethod || "password"}</span>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#6b7487]">Saved projects</dt>
            <dd className="mt-1 font-mono text-sm font-medium text-[#111827] tabular-nums">
              {projectsCount}
            </dd>
          </div>
        </dl>
      </div>

      {/* Delete Account Section */}
      <div className="rounded-xl border border-[#dc2626]/25 bg-white p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#dc2626]/20 bg-[#dc2626]/8 text-[#dc2626]">
            <AlertTriangle className="h-4 w-4" strokeWidth={1.75} />
          </div>
          <div>
            <h2 className="text-sm font-medium text-[#111827]">
              Delete account
            </h2>
            <p className="mt-1 text-xs leading-5 text-[#4b5565]">
              Permanently deletes your APIForge account ({user?.email || "this account"}), along with all{" "}
              <span className="font-medium text-[#111827]">
                {projectsCount}
              </span>{" "}
              saved API {projectsCount === 1 ? "project" : "projects"}, endpoints,
              JSON schemas, middleware rules, security scans, generated files, and
              audit history. This action cannot be undone.
            </p>
          </div>
        </div>

        <form onSubmit={handleDelete} className="mt-5 space-y-4 border-t border-[#111827]/8 pt-5">
          <div className="space-y-1.5">
            <label
              htmlFor="delete-account-confirm"
              className="block text-xs font-medium text-[#4b5565]"
            >
              Type <span className="font-mono font-semibold text-[#b91c1c]">DELETE</span> to confirm
            </label>
            <Input
              id="delete-account-confirm"
              type="text"
              autoComplete="off"
              placeholder="DELETE"
              value={confirmation}
              onChange={e => setConfirmation(e.target.value)}
              className="max-w-xs font-mono"
            />
          </div>

          <Button
            type="submit"
            variant="accent"
            disabled={!canDelete || deleteAccountMut.isPending}
          >
            {deleteAccountMut.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
            ) : (
              <Trash2 className="h-4 w-4" strokeWidth={1.5} />
            )}
            <span>Delete account permanently</span>
          </Button>
        </form>
      </div>
    </div>
  );
}
