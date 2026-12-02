import React, { useState } from "react";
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
  Copy,
  Download,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  CardGridSkeleton,
  SecuritySkeleton,
  TableBodySkeleton,
} from "../SkeletonBody";
import type { WorkspaceActions, WorkspaceData } from "../WorkspaceTypes";

/* -------------------------------------------------------------------------- */
/* Middleware Tab                                                             */
/* -------------------------------------------------------------------------- */

export function MiddlewareTab({
  data,
  actions,
}: {
  data: WorkspaceData;
  actions: WorkspaceActions;
}) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [name, setName] = useState("CORS Policy");
  const [type, setType] = useState("cors");
  const [configText, setConfigText] = useState(
    '{\n  "origins": ["https://app.example.com"],\n  "methods": ["GET", "POST"]\n}'
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const parsed = JSON.parse(configText) as Record<string, unknown>;
      await actions.saveMiddleware({
        name: name.trim() || "Middleware Layer",
        type,
        enabled: 1,
        config: parsed,
      });
      setDialogOpen(false);
    } catch {
      toast.error("Config must be valid JSON");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-medium tracking-[-0.02em] text-[#111827]">
            Middleware
          </h1>
          <p className="mt-1 text-sm text-[#4b5565]">
            Configure authentication, rate limiting, CORS, and logging layers
            applied across endpoints
          </p>
        </div>
        <Button variant="accent" onClick={() => setDialogOpen(true)}>
          <Plus className="h-4 w-4" strokeWidth={1.5} />
          Add layer
        </Button>
      </div>

      {data.loading?.middleware ? (
        <CardGridSkeleton cards={2} />
      ) : (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {data.middleware.map(mw => {
          const enabled = mw.enabled === 1;
          return (
            <div
              key={mw.id}
              className="flex flex-col justify-between rounded-xl border border-[#111827]/8 bg-white p-5"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-medium text-[#111827]">
                      {mw.name}
                    </h3>
                    <p className="mt-0.5 font-mono text-xs text-[#6b7487]">
                      {mw.type}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-xs ${
                        enabled
                          ? "border-[#16a34a]/25 bg-[#16a34a]/10 text-[#15803d]"
                          : "border-[#111827]/10 bg-[#eceff4] text-[#6b7487]"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          enabled ? "bg-[#16a34a]" : "bg-[#6b7487]"
                        }`}
                      />
                      {enabled ? "Enabled" : "Disabled"}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => actions.deleteMiddleware(mw.id)}
                      className="text-[#6b7487] hover:text-[#b91c1c]"
                      aria-label="Remove middleware"
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                    </Button>
                  </div>
                </div>
                <pre className="mt-4 overflow-x-auto rounded-lg border border-[#111827]/8 bg-[#f5f7fa] p-3.5 font-mono text-xs text-[#111827]">
                  {JSON.stringify(mw.config, null, 2)}
                </pre>
              </div>

              <div className="mt-4">
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() =>
                    actions.saveMiddleware({
                      id: mw.id,
                      name: mw.name,
                      type: mw.type,
                      enabled: enabled ? 0 : 1,
                      config: mw.config,
                    })
                  }
                >
                  {enabled ? "Disable layer" : "Enable layer"}
                </Button>
              </div>
            </div>
          );
        })}
      </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg p-6">
          <DialogHeader>
            <DialogTitle>Add middleware layer</DialogTitle>
            <DialogDescription>
              Attach a policy layer to generated server scaffolds
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#4b5565]">
                  Layer name
                </label>
                <Input
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="Request Logging"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#4b5565]">
                  Layer type
                </label>
                <select
                  className="h-9 w-full rounded-lg border border-[#111827]/12 bg-white px-3 font-mono text-xs text-[#111827]"
                  value={type}
                  onChange={e => setType(e.target.value)}
                >
                  <option value="cors">cors</option>
                  <option value="logging">logging</option>
                  <option value="caching">caching</option>
                  <option value="rate_limit">rate_limit</option>
                  <option value="auth">auth</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#4b5565]">
                Configuration JSON
              </label>
              <textarea
                className="h-36 w-full rounded-lg border border-[#111827]/12 bg-white p-3 font-mono text-xs text-[#111827]"
                value={configText}
                onChange={e => setConfigText(e.target.value)}
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="accent">
                Save layer
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Security Tab                                                               */
/* -------------------------------------------------------------------------- */

export function SecurityTab({
  data,
  actions,
}: {
  data: WorkspaceData;
  actions: WorkspaceActions;
}) {
  const scan = data.latestScan;
  const findings = scan?.findings ?? [];
  const highCount = findings.filter(f => f.severity === "HIGH").length;
  const medCount = findings.filter(f => f.severity === "MEDIUM").length;
  const lowCount = findings.filter(f => f.severity === "LOW").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-medium tracking-[-0.02em] text-[#111827]">
            Security posture
          </h1>
          <p className="mt-1 text-sm text-[#4b5565]">
            Audit endpoints and middleware for missing authentication,
            unvalidated payloads, and rate-limit gaps
          </p>
        </div>
        <Button
          variant="accent"
          onClick={actions.runSecurityScan}
          disabled={actions.scanningSecurity}
        >
          {actions.scanningSecurity ? (
            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
          ) : (
            <ShieldCheck className="h-4 w-4" strokeWidth={1.5} />
          )}
          Run security scan
        </Button>
      </div>

      {data.loading?.security ? (
        <SecuritySkeleton />
      ) : scan ? (
        <div className="space-y-6">
          <div className="rounded-xl border border-[#111827]/8 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs text-[#6b7487]">Overall posture score</p>
                <p className="mt-2 font-mono text-4xl font-medium text-[#111827] tabular-nums">
                  {scan.score}
                  <span className="text-lg text-[#6b7487]"> / 100</span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs">
                <div className="rounded-lg border border-[#111827]/8 bg-[#f5f7fa] px-3 py-2 font-mono tabular-nums">
                  <span className="text-[#b91c1c]">High: {highCount}</span>
                </div>
                <div className="rounded-lg border border-[#111827]/8 bg-[#f5f7fa] px-3 py-2 font-mono tabular-nums">
                  <span className="text-[#92400e]">Medium: {medCount}</span>
                </div>
                <div className="rounded-lg border border-[#111827]/8 bg-[#f5f7fa] px-3 py-2 font-mono tabular-nums">
                  <span className="text-[#4b5565]">Low: {lowCount}</span>
                </div>
              </div>
            </div>

            <div className="mt-5 h-2 w-full overflow-hidden rounded-full bg-[#eceff4]">
              <div
                className={`h-full rounded-full transition-[width] duration-300 ${
                  scan.score >= 80
                    ? "bg-[#16a34a]"
                    : scan.score >= 60
                      ? "bg-[#b45309]"
                      : "bg-[#dc2626]"
                }`}
                style={{ width: `${scan.score}%` }}
              />
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-medium text-[#111827]">
              Findings &amp; remediation
            </h2>
            {findings.map((finding, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-[#111827]/8 bg-white p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-sm font-medium text-[#111827]">
                    {finding.title}
                  </h3>
                  <span
                    className={`shrink-0 rounded-md border px-2 py-0.5 font-mono text-xs font-medium ${
                      finding.severity === "HIGH"
                        ? "border-[#dc2626]/25 bg-[#dc2626]/10 text-[#b91c1c]"
                        : finding.severity === "MEDIUM"
                          ? "border-[#b45309]/25 bg-[#b45309]/10 text-[#92400e]"
                          : "border-[#111827]/10 bg-[#eceff4] text-[#4b5565]"
                    }`}
                  >
                    {finding.severity}
                  </span>
                </div>
                <p className="mt-2 text-sm text-[#4b5565]">
                  {finding.description}
                </p>
                <div className="mt-3 rounded-lg border-l-2 border-[#dc2626] bg-[#f5f7fa] px-3 py-2 font-mono text-xs text-[#111827]">
                  Recommendation: {finding.recommendation}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-[#111827]/15 bg-white p-12 text-center text-sm text-[#6b7487]">
          No security scan recorded yet. Run a scan to evaluate your endpoints
          and middleware.
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Code & OpenAPI Tab                                                         */
/* -------------------------------------------------------------------------- */

function triggerTextDownload(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function CodeGenTab({
  data,
  actions,
}: {
  data: WorkspaceData;
  actions: WorkspaceActions;
}) {
  const [runtime, setRuntime] = useState<"fastapi" | "express">("fastapi");
  const [exportFormat, setExportFormat] = useState<"yaml" | "json">("yaml");
  const [previewTitle, setPreviewTitle] = useState("");
  const [previewContent, setPreviewContent] = useState("");

  const handleGenerateCode = async () => {
    const res = await actions.generateCode(runtime);
    setPreviewTitle(res.filename);
    setPreviewContent(res.code);
  };

  const handleExportOpenApi = async () => {
    const res = await actions.exportOpenAPI(exportFormat);
    setPreviewTitle(res.filename);
    setPreviewContent(res.content);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-medium tracking-[-0.02em] text-[#111827]">
          Code &amp; OpenAPI export
        </h1>
        <p className="mt-1 text-sm text-[#4b5565]">
          Generate deterministic FastAPI or Express.js server scaffolds and
          export OpenAPI 3.0 YAML or JSON
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-[#111827]/8 bg-white p-5 space-y-4">
          <div>
            <h2 className="text-base font-medium text-[#111827]">
              Backend runtime scaffold
            </h2>
            <p className="mt-1 text-xs text-[#6b7487]">
              Includes models, route handlers, and authentication guards
            </p>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#4b5565]">
              Target runtime
            </label>
            <select
              className="h-9 w-full rounded-lg border border-[#111827]/12 bg-white px-3 font-mono text-xs text-[#111827]"
              value={runtime}
              onChange={e =>
                setRuntime(e.target.value as "fastapi" | "express")
              }
            >
              <option value="fastapi">FastAPI (Python + Pydantic)</option>
              <option value="express">Express.js (Node.js ESM)</option>
            </select>
          </div>
          <Button
            className="w-full"
            onClick={handleGenerateCode}
            disabled={actions.generatingCode}
          >
            {actions.generatingCode && (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
            )}
            Generate scaffold
          </Button>
        </div>

        <div className="rounded-xl border border-[#111827]/8 bg-white p-5 space-y-4">
          <div>
            <h2 className="text-base font-medium text-[#111827]">
              OpenAPI 3.0 export
            </h2>
            <p className="mt-1 text-xs text-[#6b7487]">
              Validates routes, security schemes, and component schemas
            </p>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#4b5565]">
              Format
            </label>
            <select
              className="h-9 w-full rounded-lg border border-[#111827]/12 bg-white px-3 font-mono text-xs text-[#111827]"
              value={exportFormat}
              onChange={e => setExportFormat(e.target.value as "yaml" | "json")}
            >
              <option value="yaml">OpenAPI 3.0 YAML</option>
              <option value="json">OpenAPI 3.0 JSON</option>
            </select>
          </div>
          <Button
            variant="accent"
            className="w-full"
            onClick={handleExportOpenApi}
            disabled={actions.exportingOpenAPI}
          >
            {actions.exportingOpenAPI && (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
            )}
            Export OpenAPI 3.0
          </Button>
        </div>
      </div>

      {previewContent && (
        <div className="overflow-hidden rounded-xl border border-[#111827]/10 bg-[#0b0d14] text-[#eef0f5]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
            <span className="font-mono text-xs text-[#a3a9b8]">
              {previewTitle}
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="border-white/15 bg-transparent text-white hover:bg-white/10"
                onClick={() => {
                  navigator.clipboard.writeText(previewContent);
                  toast.success("Copied to clipboard");
                }}
              >
                <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
                Copy
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="border-white/15 bg-transparent text-white hover:bg-white/10"
                onClick={() =>
                  triggerTextDownload(previewTitle || "export.txt", previewContent)
                }
              >
                <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
                Download
              </Button>
            </div>
          </div>
          <pre className="max-h-96 overflow-auto p-5 font-mono text-xs leading-6">
            {previewContent}
          </pre>
        </div>
      )}

      {data.loading?.artifacts ? (
        <TableBodySkeleton rows={3} />
      ) : (
      <div className="overflow-hidden rounded-xl border border-[#111827]/8 bg-white">
        <div className="border-b border-[#111827]/8 px-5 py-4">
          <h2 className="text-sm font-medium text-[#111827]">
            Generated artifacts
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[#111827]/8 bg-[#f5f7fa] text-xs font-medium text-[#6b7487]">
                <th className="px-5 py-2.5">Runtime</th>
                <th className="px-5 py-2.5">File</th>
                <th className="px-5 py-2.5">Created</th>
                <th className="px-5 py-2.5 text-right">Download</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#111827]/6 font-mono text-xs">
              {data.artifacts.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-5 py-10 text-center font-sans text-sm text-[#6b7487]"
                  >
                    No artifacts generated yet
                  </td>
                </tr>
              ) : (
                data.artifacts.map(art => (
                  <tr key={art.id}>
                    <td className="px-5 py-3 font-medium text-[#111827]">
                      {art.runtime}
                    </td>
                    <td className="px-5 py-3 text-[#4b5565]">{art.fileKey}</td>
                    <td className="px-5 py-3 text-[#6b7487] tabular-nums">
                      {new Date(art.createdAt).toLocaleString()}
                    </td>
                    <td className="px-5 py-3 text-right">
                      {art.fileUrl && art.fileUrl.startsWith("/") ? (
                        <a
                          href={art.fileUrl}
                          download
                          className="inline-flex items-center gap-1 text-[#b91c1c] hover:underline"
                        >
                          <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
                          Download
                        </a>
                      ) : art.content ? (
                        <button
                          type="button"
                          onClick={() =>
                            triggerTextDownload(
                              art.fileKey.split("/").pop() ||
                                `artifact.${art.format}`,
                              art.content || ""
                            )
                          }
                          className="inline-flex items-center gap-1 text-[#b91c1c] hover:underline"
                        >
                          <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
                          Download
                        </button>
                      ) : (
                        <span className="text-[#6b7487]">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}
    </div>
  );
}
