import React, { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Endpoint, HttpMethod, SchemaEntity } from "@shared/schema";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  ArrowRight,
  Code2,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { MethodBadge } from "../MethodBadge";
import {
  CardGridSkeleton,
  OverviewSkeleton,
  TableBodySkeleton,
} from "../SkeletonBody";
import type {
  WorkspaceActions,
  WorkspaceData,
  WorkspaceSection,
} from "../WorkspaceTypes";

/* -------------------------------------------------------------------------- */
/* Overview Tab                                                               */
/* -------------------------------------------------------------------------- */

export function OverviewTab({
  data,
  actions,
  onNavigate,
}: {
  data: WorkspaceData;
  actions: WorkspaceActions;
  onNavigate: (section: WorkspaceSection) => void;
}) {
  const authedCount = data.endpoints.filter(
    e => e.authentication && e.authentication !== "none"
  ).length;
  const enabledMiddleware = data.middleware.filter(m => m.enabled === 1).length;
  const score = data.latestScan?.score ?? null;

  if (data.loading?.endpoints && data.loading?.schemas) {
    return <OverviewSkeleton />;
  }

  const routeProfileData = useMemo(() => {
    if (data.endpoints.length === 0) {
      return [
        { route: "GET /health", readiness: 100, baseline: 80 },
        { route: "POST /auth", readiness: 80, baseline: 80 },
      ];
    }
    return data.endpoints.map(ep => {
      let readiness = 30;
      if (ep.authentication && ep.authentication !== "none") readiness += 35;
      if (ep.responseSchemaId) readiness += 20;
      if (
        ep.method === "GET" ||
        ep.method === "DELETE" ||
        ep.requestBodySchemaId
      ) {
        readiness += 15;
      }
      const shortPath =
        ep.path.length > 18 ? `${ep.path.slice(0, 16)}…` : ep.path;
      return {
        route: `${ep.method} ${shortPath}`,
        readiness,
        baseline: 85,
      };
    });
  }, [data.endpoints]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-medium tracking-[-0.02em] text-[#111827]">
            {data.project.name}
          </h1>
          <p className="mt-1 text-sm text-[#4b5565]">
            {data.project.description || "API specification workspace"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={actions.runSecurityScan}
            disabled={actions.scanningSecurity}
          >
            <ShieldCheck className="h-4 w-4 text-[#6b7487]" strokeWidth={1.5} />
            Run scan
          </Button>
          <Button
            variant="accent"
            size="sm"
            onClick={() => onNavigate("code")}
          >
            <Code2 className="h-4 w-4" strokeWidth={1.5} />
            Export OpenAPI
          </Button>
        </div>
      </div>

      {/* Unified Telemetry Strip */}
      <div className="grid grid-cols-2 divide-y divide-[#111827]/8 overflow-hidden rounded-xl border border-[#111827]/8 bg-white lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        <div className="p-5">
          <p className="text-xs text-[#6b7487]">Endpoints</p>
          <p className="mt-2 text-[28px] font-medium leading-none text-[#111827] tabular-nums">
            {data.endpoints.length}
          </p>
          <p className="mt-2 text-xs text-[#4b5565] tabular-nums">
            {authedCount} protected · {data.endpoints.length - authedCount} public
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs text-[#6b7487]">JSON schemas</p>
          <p className="mt-2 text-[28px] font-medium leading-none text-[#111827] tabular-nums">
            {data.schemas.length}
          </p>
          <p className="mt-2 text-xs text-[#4b5565]">
            OpenAPI 3.0 models
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs text-[#6b7487]">Middleware layers</p>
          <p className="mt-2 text-[28px] font-medium leading-none text-[#111827] tabular-nums">
            {enabledMiddleware} / {data.middleware.length}
          </p>
          <p className="mt-2 text-xs text-[#4b5565]">
            Active gateway rules
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs text-[#6b7487]">Posture score</p>
          <p className="mt-2 text-[28px] font-medium leading-none text-[#111827] tabular-nums">
            {score !== null ? `${score} / 100` : "—"}
          </p>
          <p className="mt-2 text-xs text-[#4b5565] tabular-nums">
            {data.latestScan
              ? `${data.latestScan.findings.length} finding${data.latestScan.findings.length === 1 ? "" : "s"} logged`
              : "Scan pending"}
          </p>
        </div>
      </div>

      {/* Asymmetric Main Row: Contract Coverage Chart + Route Readiness List */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-[#111827]/8 bg-white p-5 lg:col-span-8">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-medium text-[#111827]">
                Contract completeness by route
              </h2>
              <p className="mt-0.5 text-xs text-[#6b7487]">
                Score weights auth enforcement, request validation, and response
                schemas against an 85% baseline
              </p>
            </div>
            <div className="flex items-center gap-4 font-mono text-xs text-[#6b7487]">
              <span className="inline-flex items-center gap-1.5 text-[#111827]">
                <span className="h-2 w-2 rounded-full bg-[#dc2626]" />
                Contract
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#9ca3af]" />
                Baseline
              </span>
            </div>
          </div>

          <div className="mt-5 h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={routeProfileData}
                margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="readinessFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#dc2626" stopOpacity={0.14} />
                    <stop offset="100%" stopColor="#dc2626" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  stroke="#111827"
                  strokeOpacity={0.06}
                  vertical={false}
                />
                <XAxis
                  dataKey="route"
                  tick={{ fontSize: 11, fill: "#6b7487" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: "#6b7487" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 10,
                    border: "1px solid rgba(17,24,39,0.1)",
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="baseline"
                  stroke="#9ca3af"
                  strokeWidth={1.25}
                  strokeDasharray="4 4"
                  fill="none"
                />
                <Area
                  type="monotone"
                  dataKey="readiness"
                  stroke="#dc2626"
                  strokeWidth={2}
                  fill="url(#readinessFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-4 lg:col-span-4">
          <div className="rounded-xl border border-[#111827]/8 bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium text-[#111827]">
                Route checklist
              </h2>
              <button
                type="button"
                onClick={() => onNavigate("endpoints")}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#b91c1c] hover:underline"
              >
                <span>All routes</span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
            </div>

            {data.endpoints.length === 0 ? (
              <p className="mt-4 text-xs text-[#6b7487]">
                No endpoints defined yet
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {data.endpoints.slice(0, 5).map(ep => {
                  const pct =
                    (ep.authentication !== "none" ? 35 : 0) +
                    (ep.responseSchemaId ? 35 : 0) +
                    (ep.method === "GET" || ep.requestBodySchemaId ? 30 : 0);
                  return (
                    <div key={ep.id} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex min-w-0 items-center gap-2">
                          <MethodBadge
                            method={ep.method}
                            className="w-12 py-0 text-[10px]"
                          />
                          <span className="truncate font-mono text-[#111827]">
                            {ep.path}
                          </span>
                        </div>
                        <span className="font-mono text-[#6b7487] tabular-nums">
                          {pct}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#eceff4]">
                        <div
                          className={`h-full rounded-full ${
                            pct >= 80 ? "bg-[#111827]" : "bg-[#dc2626]"
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#111827]/8 bg-white p-5">
            <h2 className="text-sm font-medium text-[#111827]">
              MongoDB audit log
            </h2>
            {data.auditLogs.length === 0 ? (
              <p className="mt-3 text-xs text-[#6b7487]">
                No activity recorded yet
              </p>
            ) : (
              <div className="mt-3 divide-y divide-[#111827]/6">
                {data.auditLogs.slice(0, 4).map(log => (
                  <div key={log.id} className="py-2 first:pt-0 last:pb-0">
                    <p className="font-mono text-xs text-[#111827]">
                      {log.action}
                    </p>
                    {log.details && (
                      <p className="mt-0.5 text-xs text-[#4b5565]">
                        {log.details}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Endpoints Tab                                                              */
/* -------------------------------------------------------------------------- */

export function EndpointsTab({
  data,
  actions,
}: {
  data: WorkspaceData;
  actions: WorkspaceActions;
}) {
  const [query, setQuery] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [method, setMethod] = useState<HttpMethod>("GET");
  const [path, setPath] = useState("/api/v1/resource");
  const [summary, setSummary] = useState("");
  const [auth, setAuth] = useState("jwt");
  const [statusCode, setStatusCode] = useState(200);
  const [rateLimit, setRateLimit] = useState("100/min");
  const [reqSchemaId, setReqSchemaId] = useState<string | null>(null);
  const [resSchemaId, setResSchemaId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const schemaNameById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const s of data.schemas) map[s.id] = s.name;
    return map;
  }, [data.schemas]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return data.endpoints;
    return data.endpoints.filter(
      e =>
        e.path.toLowerCase().includes(q) ||
        e.method.toLowerCase().includes(q) ||
        (e.summary ?? "").toLowerCase().includes(q)
    );
  }, [data.endpoints, query]);

  const openCreate = () => {
    setEditingId(undefined);
    setMethod("GET");
    setPath("/api/v1/resource");
    setSummary("");
    setAuth("jwt");
    setStatusCode(200);
    setRateLimit("100/min");
    setReqSchemaId(null);
    setResSchemaId(null);
    setDialogOpen(true);
  };

  const openEdit = (ep: Endpoint) => {
    setEditingId(ep.id);
    setMethod(ep.method);
    setPath(ep.path);
    setSummary(ep.summary ?? "");
    setAuth(ep.authentication || "jwt");
    setStatusCode(ep.responseStatusCode || 200);
    setRateLimit(ep.rateLimit || "100/min");
    setReqSchemaId(ep.requestBodySchemaId ?? null);
    setResSchemaId(ep.responseSchemaId ?? null);
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!path.trim()) {
      toast.error("Endpoint path is required");
      return;
    }
    setSaving(true);
    try {
      await actions.saveEndpoint({
        id: editingId,
        method,
        path: path.trim().startsWith("/") ? path.trim() : `/${path.trim()}`,
        summary: summary.trim(),
        authentication: auth,
        requestBodySchemaId: reqSchemaId,
        responseSchemaId: resSchemaId,
        responseStatusCode: statusCode,
        rateLimit,
      });
      setDialogOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-medium tracking-[-0.02em] text-[#111827]">
            Endpoints
          </h1>
          <p className="mt-1 text-sm text-[#4b5565]">
            Define REST routes, authentication schemes, and linked request or
            response schemas
          </p>
        </div>
        <Button variant="accent" onClick={openCreate}>
          <Plus className="h-4 w-4" strokeWidth={1.5} />
          Add endpoint
        </Button>
      </div>

      <div className="relative max-w-sm">
        <Search
          className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#6b7487]"
          strokeWidth={1.5}
        />
        <Input
          placeholder="Search endpoints"
          className="pl-9"
          value={query}
          onChange={e => setQuery(e.target.value)}
        />
      </div>

      {data.loading?.endpoints ? (
        <TableBodySkeleton rows={4} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#111827]/8 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[#111827]/8 bg-[#f5f7fa] text-xs font-medium text-[#6b7487]">
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Path</th>
                <th className="px-4 py-3">Summary</th>
                <th className="px-4 py-3">Schemas</th>
                <th className="px-4 py-3">Auth</th>
                <th className="px-4 py-3">Rate limit</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#111827]/6 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-12 text-center text-sm text-[#6b7487]"
                  >
                    No endpoints match your filter
                  </td>
                </tr>
              ) : (
                filtered.map(ep => (
                  <tr
                    key={ep.id}
                    className="transition-colors hover:bg-[#f5f7fa]/70"
                  >
                    <td className="px-4 py-3">
                      <MethodBadge method={ep.method} />
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#111827]">
                      {ep.path}
                    </td>
                    <td className="px-4 py-3 text-sm text-[#4b5565]">
                      {ep.summary || "—"}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#6b7487]">
                      {ep.requestBodySchemaId
                        ? schemaNameById[ep.requestBodySchemaId] ?? "Req"
                        : "—"}
                      {" → "}
                      {ep.responseSchemaId
                        ? schemaNameById[ep.responseSchemaId] ?? "Res"
                        : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <kbd className="rounded-md border border-[#111827]/10 bg-[#f5f7fa] px-2 py-0.5 font-mono text-xs text-[#4b5565]">
                        {ep.authentication.toUpperCase()}
                      </kbd>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#4b5565] tabular-nums">
                      {ep.rateLimit || "100/min"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => openEdit(ep)}
                          aria-label="Edit endpoint"
                        >
                          <Pencil className="h-4 w-4" strokeWidth={1.5} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => actions.deleteEndpoint(ep.id)}
                          className="text-[#b91c1c] hover:bg-[#dc2626]/10 hover:text-[#b91c1c]"
                          aria-label="Delete endpoint"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-xl p-6">
          <DialogHeader>
            <DialogTitle>
              {editingId ? "Edit endpoint" : "New endpoint"}
            </DialogTitle>
            <DialogDescription>
              Configure HTTP routing, authentication, and payload validation
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#4b5565]">
                  HTTP method
                </label>
                <select
                  className="h-9 w-full rounded-lg border border-[#111827]/12 bg-white px-3 font-mono text-xs text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#dc2626]/25"
                  value={method}
                  onChange={e => setMethod(e.target.value as HttpMethod)}
                >
                  <option value="GET">GET</option>
                  <option value="POST">POST</option>
                  <option value="PUT">PUT</option>
                  <option value="PATCH">PATCH</option>
                  <option value="DELETE">DELETE</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#4b5565]">
                  Authentication
                </label>
                <select
                  className="h-9 w-full rounded-lg border border-[#111827]/12 bg-white px-3 font-mono text-xs text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#dc2626]/25"
                  value={auth}
                  onChange={e => setAuth(e.target.value)}
                >
                  <option value="jwt">JWT bearer</option>
                  <option value="api_key">API key</option>
                  <option value="oauth2">OAuth2</option>
                  <option value="none">None (public)</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#4b5565]">
                Path
              </label>
              <Input
                className="font-mono"
                placeholder="/api/v1/users/{id}"
                value={path}
                onChange={e => setPath(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#4b5565]">
                Summary
              </label>
              <Input
                placeholder="Retrieve customer account by ID"
                value={summary}
                onChange={e => setSummary(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#4b5565]">
                  Request schema
                </label>
                <select
                  className="h-9 w-full rounded-lg border border-[#111827]/12 bg-white px-3 text-xs text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#dc2626]/25"
                  value={reqSchemaId || ""}
                  onChange={e => setReqSchemaId(e.target.value || null)}
                >
                  <option value="">None</option>
                  {data.schemas.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#4b5565]">
                  Response schema
                </label>
                <select
                  className="h-9 w-full rounded-lg border border-[#111827]/12 bg-white px-3 text-xs text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#dc2626]/25"
                  value={resSchemaId || ""}
                  onChange={e => setResSchemaId(e.target.value || null)}
                >
                  <option value="">None</option>
                  {data.schemas.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#4b5565]">
                  Success status code
                </label>
                <Input
                  type="number"
                  className="font-mono tabular-nums"
                  value={statusCode}
                  onChange={e => setStatusCode(Number(e.target.value) || 200)}
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#4b5565]">
                  Rate limit
                </label>
                <Input
                  className="font-mono"
                  value={rateLimit}
                  onChange={e => setRateLimit(e.target.value)}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="accent" disabled={saving}>
                {editingId ? "Update endpoint" : "Save endpoint"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Schemas Tab                                                                */
/* -------------------------------------------------------------------------- */

const DEFAULT_SCHEMA_JSON = `{
  "type": "object",
  "required": ["name", "email"],
  "properties": {
    "name": { "type": "string" },
    "email": { "type": "string" }
  }
}`;

export function SchemasTab({
  data,
  actions,
}: {
  data: WorkspaceData;
  actions: WorkspaceActions;
}) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [fieldsText, setFieldsText] = useState(DEFAULT_SCHEMA_JSON);
  const [saving, setSaving] = useState(false);

  const openCreate = () => {
    setEditingId(undefined);
    setName("");
    setDesc("");
    setFieldsText(DEFAULT_SCHEMA_JSON);
    setDialogOpen(true);
  };

  const openEdit = (s: SchemaEntity) => {
    setEditingId(s.id);
    setName(s.name);
    setDesc(s.description ?? "");
    setFieldsText(JSON.stringify(s.definition, null, 2));
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const parsed = JSON.parse(fieldsText) as Record<string, unknown>;
      setSaving(true);
      await actions.saveSchema({
        id: editingId,
        name: name.trim() || "NewSchema",
        description: desc.trim(),
        definition: parsed,
      });
      setDialogOpen(false);
    } catch {
      toast.error("Schema definition must be valid JSON");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-medium tracking-[-0.02em] text-[#111827]">
            Schemas
          </h1>
          <p className="mt-1 text-sm text-[#4b5565]">
            Define reusable JSON Schema contracts for endpoint requests and
            responses
          </p>
        </div>
        <Button variant="accent" onClick={openCreate}>
          <Plus className="h-4 w-4" strokeWidth={1.5} />
          Add schema
        </Button>
      </div>

      {data.loading?.schemas ? (
        <CardGridSkeleton cards={2} />
      ) : data.schemas.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#111827]/15 bg-white p-12 text-center text-sm text-[#6b7487]">
          No schemas defined yet. Add a JSON schema to attach request and
          response contracts.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {data.schemas.map(schema => {
            const propCount = Object.keys(
              (schema.definition?.properties as Record<string, unknown>) || {}
            ).length;
            return (
              <div
                key={schema.id}
                className="flex flex-col justify-between rounded-xl border border-[#111827]/8 bg-white p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-medium text-[#111827]">
                          {schema.name}
                        </h3>
                        <span className="rounded-md border border-[#111827]/10 bg-[#f5f7fa] px-2 py-0.5 font-mono text-xs text-[#6b7487] tabular-nums">
                          {propCount} field{propCount === 1 ? "" : "s"}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#4b5565]">
                        {schema.description || "No description"}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => openEdit(schema)}
                        aria-label="Edit schema"
                      >
                        <Pencil className="h-4 w-4" strokeWidth={1.5} />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => actions.deleteSchema(schema.id)}
                        className="text-[#b91c1c] hover:bg-[#dc2626]/10 hover:text-[#b91c1c]"
                        aria-label="Delete schema"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                      </Button>
                    </div>
                  </div>
                  <pre className="mt-4 max-h-60 overflow-auto rounded-lg border border-[#111827]/8 bg-[#f5f7fa] p-3.5 font-mono text-xs text-[#111827]">
                    {JSON.stringify(schema.definition, null, 2)}
                  </pre>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-xl p-6">
          <DialogHeader>
            <DialogTitle>
              {editingId ? "Edit JSON schema" : "New JSON schema"}
            </DialogTitle>
            <DialogDescription>
              Schemas emit OpenAPI components and FastAPI Pydantic models
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#4b5565]">
                Schema name
              </label>
              <Input
                className="font-mono"
                placeholder="CreateUserPayload"
                value={name}
                onChange={e => setName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#4b5565]">
                Description
              </label>
              <Input
                placeholder="Payload for user registration"
                value={desc}
                onChange={e => setDesc(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#4b5565]">
                JSON Schema definition
              </label>
              <textarea
                className="h-48 w-full rounded-lg border border-[#111827]/12 bg-white p-3 font-mono text-xs text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#dc2626]/25"
                value={fieldsText}
                onChange={e => setFieldsText(e.target.value)}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="accent" disabled={saving}>
                {editingId ? "Update schema" : "Save schema"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
