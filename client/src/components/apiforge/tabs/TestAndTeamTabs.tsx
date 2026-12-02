import React, { useState } from "react";
import type { ProjectMemberRole } from "@shared/schema";
import { AIChatBox, type Message } from "@/components/AIChatBox";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, Play, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { TableBodySkeleton } from "../SkeletonBody";
import type { WorkspaceActions, WorkspaceData } from "../WorkspaceTypes";

/* -------------------------------------------------------------------------- */
/* Mock Sandbox Tab                                                           */
/* -------------------------------------------------------------------------- */

export function MockSandboxTab({
  data,
  actions,
}: {
  data: WorkspaceData;
  actions: WorkspaceActions;
}) {
  const firstEndpoint = data.endpoints[0];
  const [method, setMethod] = useState<string>(firstEndpoint?.method ?? "GET");
  const [path, setPath] = useState(firstEndpoint?.path ?? "/api/v1/charges");
  const [body, setBody] = useState(
    '{\n  "amount_cents": 4200,\n  "currency": "USD",\n  "customer_id": "cus_01J9K4X2M8"\n}'
  );
  const [responseResult, setResponseResult] = useState<{
    status: number;
    latencyMs: number;
    headers: Record<string, string>;
    data: unknown;
  } | null>(null);

  const handleSelectEndpoint = (epId: string) => {
    const found = data.endpoints.find(e => e.id === epId);
    if (!found) return;
    setMethod(found.method);
    setPath(found.path);
  };

  const handleSend = async () => {
    let parsedBody: unknown = undefined;
    if (["POST", "PUT", "PATCH"].includes(method) && body.trim()) {
      try {
        parsedBody = JSON.parse(body);
      } catch {
        toast.error("Request body must be valid JSON");
        return;
      }
    }
    const res = await actions.runMockTest({
      method,
      path,
      body: parsedBody,
    });
    setResponseResult(res);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-medium tracking-[-0.02em] text-[#111827]">
          Mock sandbox
        </h1>
        <p className="mt-1 text-sm text-[#4b5565]">
          Send test requests against defined routes and inspect schema-backed
          mock payloads
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-xl border border-[#111827]/8 bg-white p-5">
          <h2 className="text-base font-medium text-[#111827]">Request</h2>

          {data.endpoints.length > 0 && (
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#4b5565]">
                Load from defined endpoint
              </label>
              <select
                className="h-9 w-full rounded-lg border border-[#111827]/12 bg-white px-3 font-mono text-xs text-[#111827]"
                defaultValue=""
                onChange={e => handleSelectEndpoint(e.target.value)}
              >
                <option value="" disabled>
                  Select an endpoint
                </option>
                {data.endpoints.map(ep => (
                  <option key={ep.id} value={ep.id}>
                    {ep.method} {ep.path}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2">
            <select
              className="h-9 rounded-lg border border-[#111827]/12 bg-white px-3 font-mono text-xs text-[#111827]"
              value={method}
              onChange={e => setMethod(e.target.value)}
            >
              <option value="GET">GET</option>
              <option value="POST">POST</option>
              <option value="PUT">PUT</option>
              <option value="PATCH">PATCH</option>
              <option value="DELETE">DELETE</option>
            </select>
            <Input
              className="col-span-2 font-mono text-xs"
              value={path}
              onChange={e => setPath(e.target.value)}
              placeholder="/api/v1/resource"
            />
          </div>

          {["POST", "PUT", "PATCH"].includes(method) && (
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#4b5565]">
                Request body (JSON)
              </label>
              <textarea
                className="h-40 w-full rounded-lg border border-[#111827]/12 bg-[#f5f7fa] p-3 font-mono text-xs text-[#111827]"
                value={body}
                onChange={e => setBody(e.target.value)}
              />
            </div>
          )}

          <Button
            variant="accent"
            className="w-full"
            onClick={handleSend}
            disabled={actions.runningMock}
          >
            {actions.runningMock ? (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
            ) : (
              <Play className="h-4 w-4" strokeWidth={1.5} />
            )}
            Send mock request
          </Button>
        </div>

        <div className="space-y-4 rounded-xl border border-[#111827]/8 bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-medium text-[#111827]">Response</h2>
            {responseResult && (
              <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                <span
                  className={`rounded-md border px-2 py-0.5 font-medium ${
                    responseResult.status < 300
                      ? "border-[#16a34a]/25 bg-[#16a34a]/10 text-[#15803d]"
                      : "border-[#dc2626]/25 bg-[#dc2626]/10 text-[#b91c1c]"
                  }`}
                >
                  {responseResult.status} OK
                </span>
                <span className="rounded-md border border-[#111827]/10 bg-[#f5f7fa] px-2 py-0.5 text-[#4b5565]">
                  {responseResult.latencyMs}ms
                </span>
              </div>
            )}
          </div>

          {responseResult ? (
            <div className="space-y-4 font-mono text-xs">
              <div>
                <p className="mb-1.5 font-sans text-xs font-medium text-[#6b7487]">
                  Headers
                </p>
                <pre className="overflow-x-auto rounded-lg border border-[#111827]/8 bg-[#f5f7fa] p-3 text-[#111827]">
                  {JSON.stringify(responseResult.headers, null, 2)}
                </pre>
              </div>
              <div>
                <p className="mb-1.5 font-sans text-xs font-medium text-[#6b7487]">
                  Body
                </p>
                <pre className="overflow-x-auto rounded-lg bg-[#0b0d14] p-4 text-[#eef0f5]">
                  {JSON.stringify(responseResult.data, null, 2)}
                </pre>
              </div>
            </div>
          ) : (
            <div className="flex h-56 items-center justify-center rounded-lg border border-dashed border-[#111827]/15 text-xs text-[#6b7487]">
              Run a request to inspect headers and payload
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Team RBAC Tab                                                              */
/* -------------------------------------------------------------------------- */

const ROLE_STYLES: Record<ProjectMemberRole, string> = {
  OWNER: "border-[#dc2626]/25 bg-[#dc2626]/10 text-[#b91c1c]",
  ADMIN: "border-[#111827]/15 bg-[#111827] text-white",
  DEVELOPER: "border-[#111827]/10 bg-[#eceff4] text-[#111827]",
  VIEWER: "border-[#111827]/10 bg-[#f5f7fa] text-[#6b7487]",
};

export function TeamTab({
  data,
  actions,
}: {
  data: WorkspaceData;
  actions: WorkspaceActions;
}) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<ProjectMemberRole>("DEVELOPER");
  const [inviting, setInviting] = useState(false);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      toast.error("Enter a collaborator email");
      return;
    }
    setInviting(true);
    try {
      await actions.inviteMember({ email: email.trim(), role });
      setEmail("");
    } finally {
      setInviting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-medium tracking-[-0.02em] text-[#111827]">
          Team &amp; access
        </h1>
        <p className="mt-1 text-sm text-[#4b5565]">
          Manage collaborators and role-based permissions for this API project
        </p>
      </div>

      <form
        onSubmit={handleInvite}
        className="grid grid-cols-1 gap-3 rounded-xl border border-[#111827]/8 bg-white p-5 md:grid-cols-12"
      >
        <div className="md:col-span-6">
          <Input
            type="email"
            placeholder="colleague@company.com"
            value={email}
            onChange={e => setEmail(e.target.value)}
          />
        </div>
        <div className="md:col-span-3">
          <select
            className="h-9 w-full rounded-lg border border-[#111827]/12 bg-white px-3 text-xs text-[#111827]"
            value={role}
            onChange={e => setRole(e.target.value as ProjectMemberRole)}
          >
            <option value="OWNER">Owner</option>
            <option value="ADMIN">Admin</option>
            <option value="DEVELOPER">Developer</option>
            <option value="VIEWER">Viewer</option>
          </select>
        </div>
        <div className="md:col-span-3">
          <Button
            type="submit"
            variant="accent"
            className="w-full"
            disabled={inviting}
          >
            Send invite
          </Button>
        </div>
      </form>

      {data.loading?.members ? (
        <TableBodySkeleton rows={3} />
      ) : (
      <div className="overflow-hidden rounded-xl border border-[#111827]/8 bg-white">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-[#111827]/8 bg-[#f5f7fa] text-xs font-medium text-[#6b7487]">
              <th className="px-5 py-2.5">Email</th>
              <th className="px-5 py-2.5">Role</th>
              <th className="px-5 py-2.5">Added</th>
              <th className="px-5 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#111827]/6 text-sm">
            {data.members.length === 0 ? (
              <tr>
                <td
                  colSpan={4}
                  className="px-5 py-10 text-center text-sm text-[#6b7487]"
                >
                  No project members invited yet
                </td>
              </tr>
            ) : (
              data.members.map(member => (
                <tr key={member.id}>
                  <td className="px-5 py-3 font-mono text-xs text-[#111827]">
                    {member.email}
                  </td>
                  <td className="px-5 py-3">
                    <span
                      className={`inline-flex rounded-md border px-2 py-0.5 font-mono text-xs font-medium ${ROLE_STYLES[member.role]}`}
                    >
                      {member.role}
                    </span>
                  </td>
                  <td className="px-5 py-3 font-mono text-xs text-[#6b7487] tabular-nums">
                    {new Date(member.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => actions.removeMember(member.id)}
                      className="text-[#b91c1c] hover:bg-[#dc2626]/10"
                      aria-label="Remove member"
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Assistant Tab                                                              */
/* -------------------------------------------------------------------------- */

export function AssistantTab({ actions }: { actions: WorkspaceActions }) {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content:
        "Describe an endpoint, JSON schema, or middleware requirement to generate an architecture draft.",
    },
  ]);

  const handleSend = async (content: string) => {
    setMessages(prev => [...prev, { role: "user", content }]);
    try {
      const reply = await actions.askCopilot(content);
      setMessages(prev => [...prev, { role: "assistant", content: reply }]);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to reach assistant"
      );
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-medium tracking-[-0.02em] text-[#111827]">
          Architecture assistant
        </h1>
        <p className="mt-1 text-sm text-[#4b5565]">
          Draft endpoint contracts, JSON schemas, and security hardening rules
          grounded in your project
        </p>
      </div>

      <AIChatBox
        messages={messages}
        onSendMessage={handleSend}
        isLoading={actions.askingCopilot}
        height="540px"
        suggestedPrompts={[
          "Design an idempotent Stripe webhook endpoint with HMAC signature verification",
          "Review my endpoints for missing request schemas or auth controls",
          "Propose a cursor-paginated list response JSON schema",
        ]}
      />
    </div>
  );
}
