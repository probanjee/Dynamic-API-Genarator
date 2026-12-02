import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  Database,
  Layers,
  Menu,
  Play,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  analyzeSecurityPosture,
  buildOpenApiSpec,
  generateBackendCode,
  synthesizeSampleFromSchema,
  toYaml,
} from "@shared/codegen";
import { createInitialDemoBundle } from "@/lib/demoWorkspace";
import { Button } from "@/components/ui/button";
import { BrandMark } from "./BrandMark";
import { Hero3DStack } from "./Hero3DStack";
import { MethodBadge } from "./MethodBadge";

interface LandingPageProps {
  onOpenAuth: (mode: "login" | "register") => void;
  onEnterDemo: () => void;
}

type InspectorTab = "response" | "openapi" | "fastapi" | "security";

export function LandingPage({ onOpenAuth, onEnterDemo }: LandingPageProps) {
  const demo = useMemo(() => createInitialDemoBundle(), []);
  const [selectedEndpointId, setSelectedEndpointId] = useState<string>(
    demo.endpoints[1]?.id ?? demo.endpoints[0]?.id ?? ""
  );
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("response");
  const [simulatedLatency, setSimulatedLatency] = useState(24);
  const [testRunCount, setTestRunCount] = useState(1);
  const [compareTab, setCompareTab] = useState<"schema" | "fastapi" | "openapi">(
    "fastapi"
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const selectedEndpoint =
    demo.endpoints.find(e => e.id === selectedEndpointId) ?? demo.endpoints[0];

  const reqSchema = demo.schemas.find(
    s => s.id === selectedEndpoint?.requestBodySchemaId
  );
  const resSchema = demo.schemas.find(
    s => s.id === selectedEndpoint?.responseSchemaId
  );

  const reqFields = useMemo(() => {
    const props = (reqSchema?.definition?.properties ?? {}) as Record<
      string,
      Record<string, unknown>
    >;
    const required = new Set(
      Array.isArray(reqSchema?.definition?.required)
        ? (reqSchema.definition.required as string[])
        : []
    );
    return Object.entries(props).map(([name, spec]) => ({
      name,
      type: String(spec?.type ?? "string"),
      required: required.has(name),
      example: spec?.example !== undefined ? String(spec.example) : "—",
    }));
  }, [reqSchema]);

  const sampleResponse = useMemo(() => {
    return (
      synthesizeSampleFromSchema(resSchema) ?? {
        status: "ok",
        endpoint: selectedEndpoint?.path,
      }
    );
  }, [resSchema, selectedEndpoint]);

  const previewOpenApi = useMemo(() => {
    const spec = buildOpenApiSpec(
      demo.project,
      selectedEndpoint ? [selectedEndpoint] : demo.endpoints,
      demo.schemas
    );
    return toYaml(spec);
  }, [demo, selectedEndpoint]);

  const previewFastApi = useMemo(() => {
    return generateBackendCode(
      "fastapi",
      demo.project,
      selectedEndpoint ? [selectedEndpoint] : demo.endpoints,
      demo.schemas,
      demo.middleware
    );
  }, [demo, selectedEndpoint]);

  const previewSecurity = useMemo(() => {
    return analyzeSecurityPosture(demo.endpoints, demo.middleware);
  }, [demo]);

  const handleRunTest = () => {
    setSimulatedLatency(18 + ((testRunCount * 11) % 27));
    setTestRunCount(c => c + 1);
    setInspectorTab("response");
  };

  return (
    <div className="min-h-screen bg-[#f5f7fa] text-[#111827] selection:bg-[#dc2626] selection:text-white">
      {/* Navigation */}
      <header className="sticky top-0 z-40 border-b border-[#111827]/8 bg-[#f5f7fa]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6 lg:px-8">
          <div className="flex items-center gap-8">
            <a href="#" className="flex items-center gap-2.5">
              <BrandMark className="h-6 w-6" />
              <span className="text-[17px] font-semibold tracking-[-0.01em] text-[#111827]">
                APIForge
              </span>
            </a>

            <nav className="hidden items-center gap-6 text-sm text-[#4b5565] md:flex">
              <a
                href="#workbench"
                className="transition-colors duration-150 hover:text-[#111827]"
              >
                Workbench
              </a>
              <a
                href="#workflow"
                className="transition-colors duration-150 hover:text-[#111827]"
              >
                Workflow
              </a>
              <a
                href="#runtimes"
                className="transition-colors duration-150 hover:text-[#111827]"
              >
                Capabilities
              </a>
            </nav>
          </div>

          <div className="hidden items-center gap-4 md:flex">
            <button
              type="button"
              onClick={() => onOpenAuth("login")}
              className="text-sm font-medium text-[#4b5565] transition-colors duration-150 hover:text-[#111827]"
            >
              Sign in
            </button>
            <Button
              variant="accent"
              size="default"
              onClick={() => onOpenAuth("register")}
            >
              Start building
            </Button>
          </div>

          <button
            type="button"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#111827]/10 bg-white text-[#111827] md:hidden"
            onClick={() => setMobileMenuOpen(v => !v)}
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? (
              <X className="h-4 w-4" strokeWidth={1.5} />
            ) : (
              <Menu className="h-4 w-4" strokeWidth={1.5} />
            )}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-[#111827]/8 bg-white px-6 py-4 md:hidden">
            <div className="flex flex-col gap-3 text-sm">
              <a
                href="#workbench"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1 text-[#4b5565]"
              >
                Workbench
              </a>
              <a
                href="#workflow"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1 text-[#4b5565]"
              >
                Workflow
              </a>
              <a
                href="#runtimes"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1 text-[#4b5565]"
              >
                Capabilities
              </a>
              <div className="flex items-center gap-3 pt-2">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAuth("login");
                  }}
                >
                  Sign in
                </Button>
                <Button
                  variant="accent"
                  className="flex-1"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAuth("register");
                  }}
                >
                  Start building
                </Button>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Hero: Asymmetric Split Top + 3-Pane API Workbench Rising from Bottom */}
      <section className="relative overflow-hidden pt-12 lg:pt-16">
        <div
          aria-hidden="true"
          className="drafting-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_50%_25%,black_40%,transparent_80%)]"
        />

        <div className="relative mx-auto max-w-7xl px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-7"
            >
              <h1 className="text-[36px] font-medium leading-[1.06] tracking-[-0.025em] text-[#111827] sm:text-[48px] lg:text-[56px]">
                Design API specs and generate verified backends
              </h1>
              <p className="mt-5 max-w-xl text-base leading-7 text-[#4b5565] sm:text-lg">
                Model REST endpoints and JSON schemas, audit auth coverage, test
                mock responses, and export FastAPI, Express, and OpenAPI 3.0
                from one workspace
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Button
                  variant="accent"
                  size="lg"
                  onClick={() => onOpenAuth("register")}
                >
                  Start building
                  <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                </Button>
                <Button variant="outline" size="lg" onClick={onEnterDemo}>
                  Open demo workspace
                </Button>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.4,
                delay: 0.06,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="lg:col-span-5"
            >
              <Hero3DStack />
            </motion.div>
          </div>

            {/* Interactive 3-Pane API Workbench Preview with 3D perspective settle */}
            <div style={{ perspective: 1400 }}>
              <motion.div
                id="workbench"
                initial={{ opacity: 0, y: 20, rotateX: 5 }}
                animate={{ opacity: 1, y: 0, rotateX: 0 }}
                transition={{
                  duration: 0.55,
                  delay: 0.1,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="mt-12 overflow-hidden rounded-t-2xl border border-b-0 border-[#111827]/10 bg-white shadow-[0_18px_48px_rgba(17,24,39,0.08)]"
              >
                {/* Window Top Chrome */}
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#111827]/8 bg-[#f8fafc] px-5 py-3">
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2" aria-hidden="true">
                      <span className="h-3 w-3 rounded-full bg-[#ff5f57] ring-1 ring-black/10" />
                      <span className="h-3 w-3 rounded-full bg-[#febc2e] ring-1 ring-black/10" />
                      <span className="h-3 w-3 rounded-full bg-[#28c840] ring-1 ring-black/10" />
                    </div>
                    <div className="h-4 w-px bg-[#111827]/10" />
                    <span className="text-sm font-medium text-[#111827]">
                      {demo.project.name}
                    </span>
                    <kbd className="rounded-md border border-[#111827]/10 bg-white px-2 py-0.5 font-mono text-xs text-[#4b5565] tabular-nums">
                      v{demo.project.version}
                    </kbd>
                    <span className="hidden font-mono text-xs text-[#6b7487] sm:inline">
                      {demo.project.baseUrl}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="hidden items-center gap-1.5 font-mono text-xs text-[#4b5565] sm:inline-flex">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#28c840]" />
                      MongoDB synced
                    </span>
                    <Button size="sm" variant="outline" onClick={onEnterDemo}>
                      Launch full IDE
                    </Button>
                  </div>
                </div>

                {/* 3-Pane IDE Body */}
                <div className="grid grid-cols-1 lg:grid-cols-12">
                  {/* Pane 1: Endpoint Tree */}
                  <aside className="border-b border-[#111827]/8 bg-[#f5f7fa]/70 p-4 lg:col-span-3 lg:border-r lg:border-b-0">
                    <div className="mb-3 flex items-center justify-between px-1.5">
                      <span className="text-xs font-medium text-[#6b7487]">
                        Routes
                      </span>
                      <span className="font-mono text-xs text-[#6b7487] tabular-nums">
                        {demo.endpoints.length} endpoints
                      </span>
                    </div>

                    <div className="space-y-1">
                      {demo.endpoints.map(ep => {
                        const active = ep.id === selectedEndpoint?.id;
                        return (
                          <button
                            key={ep.id}
                            type="button"
                            onClick={() => setSelectedEndpointId(ep.id)}
                            className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors duration-150 ${active
                                ? "border border-[#111827]/10 bg-white shadow-[0_1px_2px_rgba(17,24,39,0.05)]"
                                : "border border-transparent hover:bg-[#eceff4]"
                              }`}
                          >
                            <MethodBadge
                              method={ep.method}
                              className="w-14 shrink-0 py-0 text-[11px]"
                            />
                            <span className="truncate font-mono text-xs text-[#111827]">
                              {ep.path}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-5 border-t border-[#111827]/8 pt-4">
                      <p className="mb-2 px-1.5 text-xs font-medium text-[#6b7487]">
                        Schemas
                      </p>
                      <div className="space-y-1">
                        {demo.schemas.map(s => (
                          <div
                            key={s.id}
                            className="flex items-center justify-between rounded-md px-2 py-1.5 font-mono text-xs text-[#4b5565]"
                          >
                            <span>{s.name}</span>
                            <span className="text-[#6b7487] tabular-nums">
                              {
                                Object.keys(
                                  (s.definition?.properties as Record<
                                    string,
                                    unknown
                                  >) ?? {}
                                ).length
                              }
                              f
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </aside>

                  {/* Pane 2: Selected Endpoint Contract & Payload Fields */}
                  <div className="border-b border-[#111827]/8 p-5 lg:col-span-5 lg:border-r lg:border-b-0">
                    {selectedEndpoint && (
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <MethodBadge method={selectedEndpoint.method} />
                            <span className="font-mono text-sm font-medium text-[#111827]">
                              {selectedEndpoint.path}
                            </span>
                          </div>
                          <Button
                            size="sm"
                            variant="accent"
                            onClick={handleRunTest}
                          >
                            <Play className="h-3.5 w-3.5" strokeWidth={1.5} />
                            Send test
                          </Button>
                        </div>

                        <p className="text-sm text-[#4b5565]">
                          {selectedEndpoint.summary}
                        </p>

                        {/* Auth & Rate Limit Bar */}
                        <div className="flex flex-wrap items-center gap-2 border-y border-[#111827]/8 py-2.5 font-mono text-xs text-[#4b5565]">
                          <span className="rounded-md border border-[#111827]/10 bg-[#f5f7fa] px-2 py-0.5 text-[#111827]">
                            Auth: {selectedEndpoint.authentication.toUpperCase()}
                          </span>
                          <span className="rounded-md border border-[#111827]/10 bg-[#f5f7fa] px-2 py-0.5 tabular-nums">
                            Limit: {selectedEndpoint.rateLimit}
                          </span>
                          <span className="rounded-md border border-[#111827]/10 bg-[#f5f7fa] px-2 py-0.5 tabular-nums">
                            Status: {selectedEndpoint.responseStatusCode}
                          </span>
                        </div>

                        {/* Contract Schema Table */}
                        <div>
                          <div className="mb-2 flex items-center justify-between">
                            <span className="text-xs font-medium text-[#6b7487]">
                              {reqFields.length > 0
                                ? `Request body · ${reqSchema?.name}`
                                : `Response contract · ${resSchema?.name ?? "Default"}`}
                            </span>
                            <span className="font-mono text-xs text-[#6b7487]">
                              JSON Schema
                            </span>
                          </div>
                          <div className="overflow-hidden rounded-xl border border-[#111827]/8">
                            <table className="w-full border-collapse text-left font-mono text-xs">
                              <thead>
                                <tr className="border-b border-[#111827]/8 bg-[#f5f7fa] text-[#6b7487]">
                                  <th className="px-3 py-2 font-medium">Field</th>
                                  <th className="px-3 py-2 font-medium">Type</th>
                                  <th className="px-3 py-2 text-right font-medium">
                                    Sample
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#111827]/6">
                                {(reqFields.length > 0
                                  ? reqFields
                                  : Object.entries(
                                    (resSchema?.definition?.properties ??
                                      {}) as Record<string, Record<string, unknown>>
                                  ).map(([name, spec]) => ({
                                    name,
                                    type: String(spec?.type ?? "string"),
                                    required: true,
                                    example:
                                      spec?.example !== undefined
                                        ? String(spec.example)
                                        : "—",
                                  }))
                                ).map(field => (
                                  <tr key={field.name}>
                                    <td className="px-3 py-2 text-[#111827]">
                                      {field.name}
                                      {field.required && (
                                        <span className="ml-1 text-[#dc2626]">
                                          *
                                        </span>
                                      )}
                                    </td>
                                    <td className="px-3 py-2 text-[#4b5565]">
                                      {field.type}
                                    </td>
                                    <td className="px-3 py-2 text-right text-[#6b7487]">
                                      {field.example}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Pane 3: Dark Output Console (Response / OpenAPI / FastAPI / Security) */}
                  <div className="flex flex-col bg-[#0b0d14] text-[#eef0f5] lg:col-span-4">
                    <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
                      <div className="flex items-center gap-1">
                        {(
                          [
                            { id: "response", label: "Response" },
                            { id: "openapi", label: "OpenAPI" },
                            { id: "fastapi", label: "FastAPI" },
                            { id: "security", label: "Security" },
                          ] as const
                        ).map(tab => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setInspectorTab(tab.id)}
                            className={`rounded-md px-2 py-1 font-mono text-[11px] transition-colors duration-150 ${inspectorTab === tab.id
                                ? "bg-white/12 text-white"
                                : "text-[#7a8296] hover:text-[#eef0f5]"
                              }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                      {inspectorTab === "response" && (
                        <span className="font-mono text-[11px] text-[#86efac] tabular-nums">
                          {selectedEndpoint?.responseStatusCode ?? 200} ·{" "}
                          {simulatedLatency}ms
                        </span>
                      )}
                    </div>

                    <div className="flex-1 overflow-auto p-4">
                      {inspectorTab === "response" && (
                        <pre className="font-mono text-xs leading-6 text-[#eef0f5]">
                          {JSON.stringify(sampleResponse, null, 2)}
                        </pre>
                      )}
                      {inspectorTab === "openapi" && (
                        <pre className="max-h-[300px] overflow-auto font-mono text-xs leading-5 text-[#eef0f5]">
                          {previewOpenApi}
                        </pre>
                      )}
                      {inspectorTab === "fastapi" && (
                        <pre className="max-h-[300px] overflow-auto font-mono text-xs leading-5 text-[#eef0f5]">
                          {previewFastApi}
                        </pre>
                      )}
                      {inspectorTab === "security" && (
                        <div className="space-y-3 font-mono text-xs">
                          <div className="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 p-3">
                            <span className="text-[#a3a9b8]">Posture score</span>
                            <span className="text-base font-medium text-white tabular-nums">
                              {previewSecurity.score} / 100
                            </span>
                          </div>
                          {previewSecurity.findings.map((f, i) => (
                            <div
                              key={i}
                              className="rounded-lg border border-white/10 bg-white/[0.03] p-3"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-white">{f.title}</span>
                                <span className="text-[#fbbf24]">{f.severity}</span>
                              </div>
                              <p className="mt-1.5 font-sans text-xs text-[#a3a9b8]">
                                {f.recommendation}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
          </motion.div>
        </div>
    </div>
      </section >

    {/* Workflow Asymmetric Section */ }
    < section
  id = "workflow"
  className = "border-t border-[#111827]/8 bg-white py-20 lg:py-24"
    >
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-12 px-6 lg:grid-cols-12 lg:items-center lg:px-8">
      <div className="lg:col-span-5">
        <h2 className="text-3xl font-medium tracking-[-0.02em] text-[#111827]">
          From contract to running server
        </h2>
        <p className="mt-3 text-base leading-7 text-[#4b5565]">
          Keep specifications, security rules, and generated server code
          aligned in one MongoDB-backed workspace
        </p>

        <div className="mt-8 divide-y divide-[#111827]/8 border-y border-[#111827]/8">
          {[
            {
              step: "01",
              title: "Model endpoints and schemas",
              desc: "Define REST routes, HTTP methods, auth schemes, and reusable JSON schemas.",
            },
            {
              step: "02",
              title: "Audit security before deployment",
              desc: "Flag public write routes, missing body schemas, and disabled rate limits.",
            },
            {
              step: "03",
              title: "Export code and test mocks",
              desc: "Download FastAPI, Express, and OpenAPI 3.0 YAML/JSON or run mock requests.",
            },
          ].map(item => (
            <div key={item.step} className="flex gap-4 py-5">
              <span className="pt-0.5 font-mono text-xs text-[#b91c1c] tabular-nums">
                {item.step}
              </span>
              <div>
                <h3 className="text-sm font-medium text-[#111827]">
                  {item.title}
                </h3>
                <p className="mt-1 text-sm leading-6 text-[#4b5565]">
                  {item.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="lg:col-span-7">
        <div className="overflow-hidden rounded-2xl border border-[#111827]/10 bg-[#f5f7fa]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#111827]/8 bg-white px-5 py-3">
            <span className="font-mono text-xs text-[#4b5565]">
              Deterministic output
            </span>
            <div className="inline-flex rounded-lg border border-[#111827]/8 bg-[#eceff4] p-0.5">
              {(
                [
                  { id: "schema", label: "JSON Schema" },
                  { id: "fastapi", label: "FastAPI" },
                  { id: "openapi", label: "OpenAPI YAML" },
                ] as const
              ).map(t => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setCompareTab(t.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${compareTab === t.id
                      ? "bg-white text-[#111827] shadow-[0_1px_2px_rgba(17,24,39,0.05)]"
                      : "text-[#4b5565] hover:text-[#111827]"
                    }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <pre className="max-h-[340px] overflow-auto bg-[#0b0d14] p-5 font-mono text-xs leading-6 text-[#eef0f5]">
            {compareTab === "schema"
              ? JSON.stringify(demo.schemas[0]?.definition, null, 2)
              : compareTab === "fastapi"
                ? previewFastApi
                : previewOpenApi}
          </pre>
        </div>
      </div>
    </div>
      </section >

    {/* Capabilities Strip */ }
    < section
  id = "runtimes"
  className = "border-t border-[#111827]/8 bg-[#f5f7fa] py-20"
    >
    <div className="mx-auto max-w-7xl px-6 lg:px-8">
      <div className="max-w-xl">
        <h2 className="text-2xl font-medium tracking-[-0.02em] text-[#111827] sm:text-3xl">
          Core workbench modules
        </h2>
        <p className="mt-2 text-base text-[#4b5565]">
          Every module reads from the same project definition stored in
          MongoDB
        </p>
      </div>

      <div className="mt-10 grid grid-cols-1 divide-y divide-[#111827]/8 overflow-hidden rounded-2xl border border-[#111827]/8 bg-white sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
        {[
          {
            icon: Layers,
            title: "Endpoint designer",
            desc: "Define HTTP methods, paths, query parameters, auth schemes, and linked payload schemas.",
          },
          {
            icon: SlidersHorizontal,
            title: "Middleware & RBAC",
            desc: "Configure JWT, rate limiting, and CORS policies alongside team member access roles.",
          },
          {
            icon: Play,
            title: "Mock request runner",
            desc: "Send test requests against defined routes and inspect schema-synthesized JSON payloads.",
          },
          {
            icon: Database,
            title: "MongoDB & exports",
            desc: "Persist projects, scans, and generated OpenAPI, FastAPI, and Express files in MongoDB.",
          },
        ].map(item => (
          <div key={item.title} className="p-6">
            <item.icon
              className="h-4 w-4 text-[#4b5565]"
              strokeWidth={1.5}
            />
            <h3 className="mt-4 text-sm font-medium text-[#111827]">
              {item.title}
            </h3>
            <p className="mt-2 text-sm leading-6 text-[#4b5565]">
              {item.desc}
            </p>
          </div>
        ))}
      </div>
    </div>
      </section >

    {/* Quiet Footer */ }
    < footer className = "border-t border-[#111827]/8 bg-[#f5f7fa] py-8" >
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-6 text-xs text-[#6b7487] sm:flex-row sm:items-center lg:px-8">
        <div>
          <span>© 2026 APIForge · Created by probanjee</span>
        </div>
        <div className="flex items-center gap-6">
          <a
            href="https://probanjee.vercel.app/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 transition-colors hover:text-[#111827]"
          >
            <span>Portfolio</span>
            <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
          </a>
          <a
            href="https://github.com/probanjee"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 transition-colors hover:text-[#111827]"
          >
            <span>GitHub</span>
            <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
          </a>
        </div>
      </div>
      </footer >
    </div >
  );
}
