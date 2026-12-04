import React, { useMemo, useState } from "react";
import {
  analyzeSecurityPosture,
  buildOpenApiSpec,
  generateBackendCode,
  synthesizeSampleFromSchema,
  toYaml,
} from "@shared/codegen";
import type { PublicUser } from "@shared/schema";
import { createInitialDemoBundle, type DemoProjectBundle } from "@/lib/demoWorkspace";
import { trpc } from "@/lib/trpc";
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
  Braces,
  Code2,
  Layers,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Play,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Terminal,
  Trash2,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { BrandMark } from "./BrandMark";
import { OverviewSkeleton } from "./SkeletonBody";
import type {
  WorkspaceActions,
  WorkspaceData,
  WorkspaceSection,
} from "./WorkspaceTypes";
import { AccountTab } from "./tabs/AccountTab";
import {
  EndpointsTab,
  OverviewTab,
  SchemasTab,
} from "./tabs/OverviewAndDesignTabs";
import {
  CodeGenTab,
  MiddlewareTab,
  SecurityTab,
} from "./tabs/OpsAndGenTabs";
import {
  AssistantTab,
  MockSandboxTab,
  TeamTab,
} from "./tabs/TestAndTeamTabs";

interface WorkspaceShellProps {
  isDemo: boolean;
  user: PublicUser | null;
  onLogout: () => Promise<void> | void;
  onAccountDeleted: () => Promise<void> | void;
  onExitDemoToAuth: () => void;
}

const NAV_ITEMS: Array<{
  id: WorkspaceSection;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "endpoints", label: "Endpoints", icon: Layers },
  { id: "schemas", label: "Schemas", icon: Braces },
  { id: "middleware", label: "Middleware", icon: SlidersHorizontal },
  { id: "security", label: "Security", icon: ShieldCheck },
  { id: "code", label: "Code & OpenAPI", icon: Code2 },
  { id: "mock", label: "Mock sandbox", icon: Play },
  { id: "team", label: "Team", icon: Users },
  { id: "assistant", label: "Assistant", icon: Terminal },
  { id: "account", label: "Account", icon: UserCog },
];

export function WorkspaceShell({
  isDemo,
  user,
  onLogout,
  onAccountDeleted,
  onExitDemoToAuth,
}: WorkspaceShellProps) {
  const [section, setSection] = useState<WorkspaceSection>("overview");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectDesc, setNewProjectDesc] = useState("");
  const [newProjectBaseUrl, setNewProjectBaseUrl] = useState(
    "https://api.example.com"
  );

  // Demo workspace state
  const [demoBundles, setDemoBundles] = useState<DemoProjectBundle[]>(() => [
    createInitialDemoBundle(),
  ]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(
    null
  );
  const [demoRunningMock, setDemoRunningMock] = useState(false);
  const [demoScanning, setDemoScanning] = useState(false);
  const [demoAsking, setDemoAsking] = useState(false);

  const utils = trpc.useUtils();
  const projectsQuery = trpc.projects.list.useQuery(undefined, {
    enabled: !isDemo && Boolean(user),
  });

  const projects = isDemo
    ? demoBundles.map(b => b.project)
    : projectsQuery.data ?? [];

  const activeProject =
    projects.find(p => p.id === selectedProjectId) ?? projects[0] ?? null;

  const activeId = activeProject?.id ?? "";

  // Real MongoDB queries when authenticated
  const endpointsQuery = trpc.endpoints.list.useQuery(
    { projectId: activeId },
    { enabled: !isDemo && Boolean(activeId) }
  );
  const schemasQuery = trpc.schemas.list.useQuery(
    { projectId: activeId },
    { enabled: !isDemo && Boolean(activeId) }
  );
  const middlewareQuery = trpc.middleware.list.useQuery(
    { projectId: activeId },
    { enabled: !isDemo && Boolean(activeId) }
  );
  const securityQuery = trpc.security.latest.useQuery(
    { projectId: activeId },
    { enabled: !isDemo && Boolean(activeId) }
  );
  const artifactsQuery = trpc.generator.listArtifacts.useQuery(
    { projectId: activeId },
    { enabled: !isDemo && Boolean(activeId) }
  );
  const membersQuery = trpc.team.list.useQuery(
    { projectId: activeId },
    { enabled: !isDemo && Boolean(activeId) }
  );
  const auditQuery = trpc.audit.list.useQuery(
    { projectId: activeId },
    { enabled: !isDemo && Boolean(activeId) }
  );

  // Real MongoDB mutations
  const createProjectMut = trpc.projects.create.useMutation({
    onSuccess: res => {
      toast.success("Project created");
      setNewProjectOpen(false);
      setNewProjectName("");
      setNewProjectDesc("");
      utils.projects.list.invalidate();
      setSelectedProjectId(res.id);
    },
    onError: err => toast.error(err.message),
  });
  const deleteProjectMut = trpc.projects.delete.useMutation({
    onSuccess: () => {
      toast.success("Project deleted");
      setSelectedProjectId(null);
      utils.projects.list.invalidate();
    },
    onError: err => toast.error(err.message),
  });

  const saveEndpointMut = trpc.endpoints.save.useMutation({
    onSuccess: () => {
      toast.success("Endpoint saved");
      utils.endpoints.list.invalidate({ projectId: activeId });
      utils.audit.list.invalidate({ projectId: activeId });
    },
    onError: err => toast.error(err.message),
  });
  const deleteEndpointMut = trpc.endpoints.delete.useMutation({
    onSuccess: () => {
      toast.success("Endpoint removed");
      utils.endpoints.list.invalidate({ projectId: activeId });
    },
    onError: err => toast.error(err.message),
  });

  const saveSchemaMut = trpc.schemas.save.useMutation({
    onSuccess: () => {
      toast.success("Schema saved");
      utils.schemas.list.invalidate({ projectId: activeId });
      utils.audit.list.invalidate({ projectId: activeId });
    },
    onError: err => toast.error(err.message),
  });
  const deleteSchemaMut = trpc.schemas.delete.useMutation({
    onSuccess: () => {
      toast.success("Schema deleted");
      utils.schemas.list.invalidate({ projectId: activeId });
    },
    onError: err => toast.error(err.message),
  });

  const saveMiddlewareMut = trpc.middleware.save.useMutation({
    onSuccess: () => {
      toast.success("Middleware updated");
      utils.middleware.list.invalidate({ projectId: activeId });
    },
    onError: err => toast.error(err.message),
  });
  const deleteMiddlewareMut = trpc.middleware.delete.useMutation({
    onSuccess: () => {
      toast.success("Middleware removed");
      utils.middleware.list.invalidate({ projectId: activeId });
    },
    onError: err => toast.error(err.message),
  });

  const scanSecurityMut = trpc.security.scan.useMutation({
    onSuccess: () => {
      toast.success("Security scan completed");
      utils.security.latest.invalidate({ projectId: activeId });
      utils.audit.list.invalidate({ projectId: activeId });
    },
    onError: err => toast.error(err.message),
  });

  const generateCodeMut = trpc.generator.generateCode.useMutation({
    onSuccess: () => {
      toast.success("Scaffold generated");
      utils.generator.listArtifacts.invalidate({ projectId: activeId });
      utils.audit.list.invalidate({ projectId: activeId });
    },
    onError: err => toast.error(err.message),
  });

  const exportOpenApiMut = trpc.generator.exportOpenAPI.useMutation({
    onSuccess: () => {
      toast.success("OpenAPI 3.0 exported");
      utils.generator.listArtifacts.invalidate({ projectId: activeId });
      utils.audit.list.invalidate({ projectId: activeId });
    },
    onError: err => toast.error(err.message),
  });

  const mockTestMut = trpc.mock.test.useMutation({
    onSuccess: res => toast.success(`Response ${res.status} in ${res.latencyMs}ms`),
    onError: err => toast.error(err.message),
  });

  const inviteMemberMut = trpc.team.invite.useMutation({
    onSuccess: () => {
      toast.success("Collaborator invited");
      utils.team.list.invalidate({ projectId: activeId });
      utils.audit.list.invalidate({ projectId: activeId });
    },
    onError: err => toast.error(err.message),
  });
  const removeMemberMut = trpc.team.remove.useMutation({
    onSuccess: () => {
      toast.success("Collaborator removed");
      utils.team.list.invalidate({ projectId: activeId });
    },
    onError: err => toast.error(err.message),
  });

  const copilotMut = trpc.ai.copilot.useMutation();

  const activeDemoBundle = isDemo
    ? demoBundles.find(b => b.project.id === activeId) ?? demoBundles[0] ?? null
    : null;

  const updateDemoBundle = (
    updater: (bundle: DemoProjectBundle) => DemoProjectBundle
  ) => {
    setDemoBundles(prev =>
      prev.map(b => (b.project.id === activeId ? updater(b) : b))
    );
  };

  const workspaceData: WorkspaceData | null = useMemo(() => {
    if (!activeProject) return null;
    if (isDemo && activeDemoBundle) {
      return {
        project: activeDemoBundle.project,
        endpoints: activeDemoBundle.endpoints,
        schemas: activeDemoBundle.schemas,
        middleware: activeDemoBundle.middleware,
        latestScan: activeDemoBundle.latestScan,
        artifacts: activeDemoBundle.artifacts,
        members: activeDemoBundle.members,
        auditLogs: activeDemoBundle.auditLogs,
      };
    }
    return {
      project: activeProject,
      endpoints: endpointsQuery.data ?? [],
      schemas: schemasQuery.data ?? [],
      middleware: middlewareQuery.data ?? [],
      latestScan: securityQuery.data ?? null,
      artifacts: artifactsQuery.data ?? [],
      members: membersQuery.data ?? [],
      auditLogs: auditQuery.data ?? [],
      loading: {
        projects: projectsQuery.isLoading,
        endpoints: endpointsQuery.isLoading,
        schemas: schemasQuery.isLoading,
        middleware: middlewareQuery.isLoading,
        security: securityQuery.isLoading,
        artifacts: artifactsQuery.isLoading,
        members: membersQuery.isLoading,
        audit: auditQuery.isLoading,
      },
    };
  }, [
    activeProject,
    isDemo,
    activeDemoBundle,
    projectsQuery.isLoading,
    endpointsQuery.data,
    endpointsQuery.isLoading,
    schemasQuery.data,
    schemasQuery.isLoading,
    middlewareQuery.data,
    middlewareQuery.isLoading,
    securityQuery.data,
    securityQuery.isLoading,
    artifactsQuery.data,
    artifactsQuery.isLoading,
    membersQuery.data,
    membersQuery.isLoading,
    auditQuery.data,
    auditQuery.isLoading,
  ]);

  const actions: WorkspaceActions = {
    saveEndpoint: async input => {
      if (!activeProject) return;
      if (isDemo) {
        const now = new Date();
        updateDemoBundle(b => {
          const exists = input.id && b.endpoints.some(e => e.id === input.id);
          const nextEndpoints = exists
            ? b.endpoints.map(e =>
                e.id === input.id
                  ? {
                      ...e,
                      ...input,
                      summary: input.summary ?? "",
                      responseStatusCode: input.responseStatusCode ?? 200,
                      rateLimit: input.rateLimit ?? "100/min",
                      updatedAt: now,
                    }
                  : e
              )
            : [
                ...b.endpoints,
                {
                  id: `demo-ep-${Date.now()}`,
                  projectId: b.project.id,
                  method: input.method,
                  path: input.path,
                  summary: input.summary ?? "",
                  description: "",
                  parameters: [],
                  requestBodySchemaId: input.requestBodySchemaId,
                  responseSchemaId: input.responseSchemaId,
                  responseStatusCode: input.responseStatusCode ?? 200,
                  authentication: input.authentication,
                  middleware: ["validation", "rate_limit"],
                  rateLimit: input.rateLimit ?? "100/min",
                  createdAt: now,
                  updatedAt: now,
                },
              ];
          return {
            ...b,
            endpoints: nextEndpoints,
            auditLogs: [
              {
                id: `log-${Date.now()}`,
                projectId: b.project.id,
                userId: "demo-user",
                action: exists ? "endpoint.updated" : "endpoint.created",
                details: `${input.method} ${input.path}`,
                createdAt: now,
              },
              ...b.auditLogs,
            ],
          };
        });
        toast.success("Endpoint saved");
        return;
      }
      await saveEndpointMut.mutateAsync({
        projectId: activeProject.id,
        ...input,
      });
    },

    deleteEndpoint: async id => {
      if (isDemo) {
        updateDemoBundle(b => ({
          ...b,
          endpoints: b.endpoints.filter(e => e.id !== id),
        }));
        toast.success("Endpoint removed");
        return;
      }
      await deleteEndpointMut.mutateAsync({ id, projectId: activeId });
    },

    saveSchema: async input => {
      if (!activeProject) return;
      if (isDemo) {
        const now = new Date();
        updateDemoBundle(b => {
          const exists = input.id && b.schemas.some(s => s.id === input.id);
          const nextSchemas = exists
            ? b.schemas.map(s =>
                s.id === input.id
                  ? {
                      ...s,
                      name: input.name,
                      description: input.description ?? "",
                      definition: input.definition,
                      updatedAt: now,
                    }
                  : s
              )
            : [
                ...b.schemas,
                {
                  id: `demo-schema-${Date.now()}`,
                  projectId: b.project.id,
                  name: input.name,
                  description: input.description ?? "",
                  definition: input.definition,
                  createdAt: now,
                  updatedAt: now,
                },
              ];
          return { ...b, schemas: nextSchemas };
        });
        toast.success("Schema saved");
        return;
      }
      await saveSchemaMut.mutateAsync({
        projectId: activeProject.id,
        ...input,
      });
    },

    deleteSchema: async id => {
      if (isDemo) {
        updateDemoBundle(b => ({
          ...b,
          schemas: b.schemas.filter(s => s.id !== id),
        }));
        toast.success("Schema deleted");
        return;
      }
      await deleteSchemaMut.mutateAsync({ id, projectId: activeId });
    },

    saveMiddleware: async input => {
      if (!activeProject) return;
      if (isDemo) {
        const now = new Date();
        updateDemoBundle(b => {
          const exists = input.id && b.middleware.some(m => m.id === input.id);
          const nextMw = exists
            ? b.middleware.map(m =>
                m.id === input.id ? { ...m, ...input, updatedAt: now } : m
              )
            : [
                ...b.middleware,
                {
                  id: `demo-mw-${Date.now()}`,
                  projectId: b.project.id,
                  name: input.name,
                  type: input.type,
                  enabled: input.enabled,
                  config: input.config,
                  createdAt: now,
                  updatedAt: now,
                },
              ];
          return { ...b, middleware: nextMw };
        });
        toast.success("Middleware updated");
        return;
      }
      await saveMiddlewareMut.mutateAsync({
        projectId: activeProject.id,
        ...input,
      });
    },

    deleteMiddleware: async id => {
      if (isDemo) {
        updateDemoBundle(b => ({
          ...b,
          middleware: b.middleware.filter(m => m.id !== id),
        }));
        toast.success("Middleware removed");
        return;
      }
      await deleteMiddlewareMut.mutateAsync({ id, projectId: activeId });
    },

    runSecurityScan: async () => {
      if (!activeProject) return;
      if (isDemo && activeDemoBundle) {
        setDemoScanning(true);
        try {
          const res = analyzeSecurityPosture(
            activeDemoBundle.endpoints,
            activeDemoBundle.middleware
          );
          const now = new Date();
          updateDemoBundle(b => ({
            ...b,
            latestScan: {
              id: `demo-scan-${Date.now()}`,
              projectId: b.project.id,
              score: res.score,
              findings: res.findings,
              createdAt: now,
            },
            auditLogs: [
              {
                id: `log-${Date.now()}`,
                projectId: b.project.id,
                userId: "demo-user",
                action: "security.scanned",
                details: `Security score ${res.score}/100 (${res.findings.length} items)`,
                createdAt: now,
              },
              ...b.auditLogs,
            ],
          }));
          toast.success("Security scan completed");
        } finally {
          setDemoScanning(false);
        }
        return;
      }
      await scanSecurityMut.mutateAsync({ projectId: activeProject.id });
    },
    scanningSecurity: isDemo ? demoScanning : scanSecurityMut.isPending,

    generateCode: async runtime => {
      if (!activeProject) {
        return { code: "", filename: "", url: "" };
      }
      if (isDemo && activeDemoBundle) {
        const code = generateBackendCode(
          runtime,
          activeDemoBundle.project,
          activeDemoBundle.endpoints,
          activeDemoBundle.schemas,
          activeDemoBundle.middleware
        );
        const ext = runtime === "fastapi" ? "py" : "mjs";
        const filename = `${activeDemoBundle.project.slug}-${runtime}.${ext}`;
        updateDemoBundle(b => ({
          ...b,
          artifacts: [
            {
              id: `demo-art-${Date.now()}`,
              projectId: b.project.id,
              runtime,
              fileKey: `code/${filename}`,
              fileUrl: "",
              format: ext,
              content: code,
              createdAt: new Date(),
            },
            ...b.artifacts,
          ],
        }));
        toast.success("Scaffold generated");
        return { code, filename, url: "" };
      }
      const res = await generateCodeMut.mutateAsync({
        projectId: activeProject.id,
        runtime,
      });
      return { code: res.code, filename: res.filename, url: res.url };
    },
    generatingCode: generateCodeMut.isPending,

    exportOpenAPI: async format => {
      if (!activeProject) {
        return { content: "", filename: "", url: "" };
      }
      if (isDemo && activeDemoBundle) {
        const spec = buildOpenApiSpec(
          activeDemoBundle.project,
          activeDemoBundle.endpoints,
          activeDemoBundle.schemas
        );
        const content =
          format === "yaml" ? toYaml(spec) : JSON.stringify(spec, null, 2);
        const filename = `${activeDemoBundle.project.slug}-openapi.${format}`;
        updateDemoBundle(b => ({
          ...b,
          artifacts: [
            {
              id: `demo-art-${Date.now()}`,
              projectId: b.project.id,
              runtime: "openapi",
              fileKey: `exports/${filename}`,
              fileUrl: "",
              format,
              content,
              createdAt: new Date(),
            },
            ...b.artifacts,
          ],
        }));
        toast.success("OpenAPI 3.0 exported");
        return { content, filename, url: "" };
      }
      const res = await exportOpenApiMut.mutateAsync({
        projectId: activeProject.id,
        format,
      });
      return { content: res.content, filename: res.filename, url: res.url };
    },
    exportingOpenAPI: exportOpenApiMut.isPending,

    runMockTest: async input => {
      if (isDemo && activeDemoBundle) {
        setDemoRunningMock(true);
        try {
          const matched = activeDemoBundle.endpoints.find(
            ep =>
              ep.method === input.method.toUpperCase() && ep.path === input.path
          );
          const resSchema = matched?.responseSchemaId
            ? activeDemoBundle.schemas.find(
                s => s.id === matched.responseSchemaId
              )
            : undefined;
          const sample = synthesizeSampleFromSchema(resSchema);
          const res = {
            status:
              matched?.responseStatusCode ??
              (input.method.toUpperCase() === "POST" ? 201 : 200),
            latencyMs: 24,
            headers: {
              "content-type": "application/json",
              "x-apiforge-mock": "true",
              "x-request-id": `req_${Math.random().toString(36).slice(2, 10)}`,
            },
            data: sample ?? {
              success: true,
              method: input.method.toUpperCase(),
              path: input.path,
              receivedBody: input.body ?? null,
            },
          };
          toast.success(`Response ${res.status} in ${res.latencyMs}ms`);
          return res;
        } finally {
          setDemoRunningMock(false);
        }
      }
      return await mockTestMut.mutateAsync({
        projectId: activeProject?.id,
        ...input,
      });
    },
    runningMock: isDemo ? demoRunningMock : mockTestMut.isPending,

    inviteMember: async input => {
      if (!activeProject) return;
      if (isDemo) {
        updateDemoBundle(b => ({
          ...b,
          members: [
            ...b.members,
            {
              id: `demo-mem-${Date.now()}`,
              projectId: b.project.id,
              email: input.email.toLowerCase(),
              role: input.role,
              createdAt: new Date(),
            },
          ],
        }));
        toast.success("Collaborator invited");
        return;
      }
      await inviteMemberMut.mutateAsync({
        projectId: activeProject.id,
        ...input,
      });
    },

    removeMember: async id => {
      if (isDemo) {
        updateDemoBundle(b => ({
          ...b,
          members: b.members.filter(m => m.id !== id),
        }));
        toast.success("Collaborator removed");
        return;
      }
      await removeMemberMut.mutateAsync({ id, projectId: activeId });
    },

    askCopilot: async prompt => {
      if (isDemo && activeDemoBundle) {
        setDemoAsking(true);
        try {
          const routes = activeDemoBundle.endpoints
            .map(e => `- \`${e.method} ${e.path}\` (${e.authentication})`)
            .join("\n");
          return [
            `### Architecture recommendation for ${activeDemoBundle.project.name}`,
            "",
            `Prompt: **${prompt}**`,
            "",
            "Suggested implementation:",
            "- Enforce `JWT` or `API Key` authentication on all write routes (`POST`, `PUT`, `PATCH`, `DELETE`).",
            "- Link strict request and response JSON schemas so OpenAPI 3.0 and Pydantic validation stay synchronized.",
            "",
            "Current project routes:",
            routes,
          ].join("\n");
        } finally {
          setDemoAsking(false);
        }
      }
      const res = await copilotMut.mutateAsync({
        prompt,
        projectId: activeProject?.id,
      });
      return String(res.response);
    },
    askingCopilot: isDemo ? demoAsking : copilotMut.isPending,
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = newProjectName.trim() || "Untitled API";
    if (isDemo) {
      const now = new Date();
      const id = `demo-${Date.now()}`;
      const slug =
        finalName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/(^-|-$)/g, "") || "untitled-api";
      setDemoBundles(prev => [
        {
          project: {
            id,
            userId: "demo-user",
            name: finalName,
            slug,
            description: newProjectDesc.trim(),
            version: "1.0.0",
            baseUrl: newProjectBaseUrl.trim() || "https://api.example.com",
            tags: ["REST"],
            createdAt: now,
            updatedAt: now,
          },
          endpoints: [],
          schemas: [],
          middleware: [
            {
              id: `demo-mw-${Date.now()}`,
              projectId: id,
              name: "JWT Authentication",
              type: "auth",
              enabled: 1,
              config: { header: "Authorization", scheme: "Bearer" },
              createdAt: now,
              updatedAt: now,
            },
          ],
          latestScan: null,
          artifacts: [],
          members: [],
          auditLogs: [],
        },
        ...prev,
      ]);
      setSelectedProjectId(id);
      setNewProjectOpen(false);
      setNewProjectName("");
      setNewProjectDesc("");
      toast.success("Project created");
      return;
    }

    await createProjectMut.mutateAsync({
      name: finalName,
      description: newProjectDesc.trim(),
      baseUrl: newProjectBaseUrl.trim() || "https://api.example.com",
    });
  };

  const handleDeleteProject = async () => {
    if (!activeProject) return;
    if (isDemo) {
      setDemoBundles(prev => prev.filter(b => b.project.id !== activeProject.id));
      setSelectedProjectId(null);
      toast.success("Project deleted");
      return;
    }
    await deleteProjectMut.mutateAsync({ id: activeProject.id });
  };

  const activeNavItem = NAV_ITEMS.find(n => n.id === section);

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#f0f3f7] p-4">
      <div>
        {/* Brand Row */}
        <div className="flex h-10 items-center justify-between px-2">
          <div className="flex items-center gap-2.5">
            <BrandMark className="h-7 w-7" />
            <span className="text-base font-semibold tracking-[-0.01em] text-[#111827]">
              APIForge
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#6b7487] hover:bg-[#e2e6ee] lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Project Switcher */}
        <div className="mt-4 space-y-2">
          <select
            aria-label="Active API project"
            className="h-9 w-full rounded-lg border border-[#111827]/10 bg-white px-2.5 text-xs font-medium text-[#111827] shadow-[0_1px_2px_rgba(17,24,39,0.04)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#dc2626]/25"
            value={activeProject?.id || ""}
            onChange={e => setSelectedProjectId(e.target.value)}
          >
            {projects.length === 0 && <option value="">No projects</option>}
            {projects.map(p => (
              <option key={p.id} value={p.id}>
                {p.name} (v{p.version})
              </option>
            ))}
          </select>
          <Button
            variant="outline"
            size="sm"
            className="w-full justify-start"
            onClick={() => setNewProjectOpen(true)}
          >
            <Plus className="h-3.5 w-3.5 text-[#6b7487]" strokeWidth={1.5} />
            New project
          </Button>
        </div>

        {/* Navigation Section */}
        <div className="mt-6">
          <p className="mb-2 px-2 text-xs font-medium text-[#6b7487]">
            Workspace
          </p>
          <nav className="space-y-0.5">
            {NAV_ITEMS.map(item => {
              const active = section === item.id;
              let countLabel: string | null = null;
              if (workspaceData) {
                if (item.id === "endpoints") {
                  countLabel = String(workspaceData.endpoints.length);
                } else if (item.id === "schemas") {
                  countLabel = String(workspaceData.schemas.length);
                } else if (item.id === "security" && workspaceData.latestScan) {
                  countLabel = String(workspaceData.latestScan.score);
                }
              }

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSection(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`flex h-9 w-full items-center justify-between rounded-lg px-2.5 text-sm transition-colors duration-150 ${
                    active
                      ? "border border-[#111827]/8 bg-white font-medium text-[#111827] shadow-[0_1px_2px_rgba(17,24,39,0.04)]"
                      : "text-[#4b5565] hover:bg-[#e6eaf0] hover:text-[#111827]"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <item.icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? "text-[#b91c1c]" : "text-[#6b7487]"
                      }`}
                      strokeWidth={1.5}
                    />
                    <span>{item.label}</span>
                  </span>
                  {countLabel !== null && (
                    <span className="font-mono text-xs text-[#6b7487] tabular-nums">
                      {countLabel}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Sidebar Footer */}
      <div className="border-t border-[#111827]/8 pt-4">
        <div className="flex items-center justify-between gap-2 px-1">
          <button
            type="button"
            onClick={() => {
              setSection("account");
              setMobileNavOpen(false);
            }}
            title="Account settings & delete account"
            className="min-w-0 flex-1 rounded-md px-1 py-0.5 text-left transition-colors hover:bg-[#e6eaf0]"
          >
            <p className="truncate text-xs font-medium text-[#111827]">
              {isDemo ? "Demo Architect" : user?.name || "Architect"}
            </p>
            <p className="truncate text-xs text-[#6b7487]">
              {isDemo ? "demo@apiforge.dev" : user?.email || ""}
            </p>
          </button>
          {isDemo ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={onExitDemoToAuth}
              title="Sign in to save projects"
            >
              Sign in
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onLogout}
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.5} />
            </Button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#f5f7fa] text-[#111827] selection:bg-[#dc2626] selection:text-white">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-[#111827]/8 lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#111827]/30"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative z-10 w-64 border-r border-[#111827]/10">
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Fluid Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#111827]/8 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#111827]/10 text-[#111827] lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" strokeWidth={1.5} />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="truncate font-medium text-[#111827]">
                {section === "account"
                  ? "Settings"
                  : activeProject?.name ?? "Projects"}
              </span>
              <span className="text-[#6b7487]">/</span>
              <span className="truncate text-[#4b5565]">
                {activeNavItem?.label ?? "Overview"}
              </span>
              {section !== "account" && activeProject && (
                <kbd className="hidden rounded-md border border-[#111827]/10 bg-[#f5f7fa] px-2 py-0.5 font-mono text-xs text-[#4b5565] tabular-nums sm:inline">
                  v{activeProject.version}
                </kbd>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {section !== "account" && activeProject && (
              <>
                <span className="hidden font-mono text-xs text-[#6b7487] md:inline">
                  {activeProject.baseUrl}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleDeleteProject}
                  className="text-[#b91c1c] hover:bg-[#dc2626]/10 hover:text-[#b91c1c]"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span className="hidden sm:inline">Delete project</span>
                </Button>
              </>
            )}
          </div>
        </header>

        {/* Active Workspace Pane */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-6 lg:p-8">
          {section === "account" ? (
            <AccountTab
              isDemo={isDemo}
              user={user}
              projectsCount={projects.length}
              onExitDemoToAuth={onExitDemoToAuth}
              onAccountDeleted={onAccountDeleted}
            />
          ) : !isDemo && projectsQuery.isLoading ? (
            <OverviewSkeleton />
          ) : !workspaceData ? (
            <div className="rounded-2xl border border-dashed border-[#111827]/15 bg-white p-12 text-center">
              <h2 className="text-xl font-medium text-[#111827]">
                No API projects yet
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-[#4b5565]">
                Create a project to model endpoints, define JSON schemas, scan
                security rules, and generate backend scaffolds.
              </p>
              <Button
                variant="accent"
                className="mt-6"
                onClick={() => setNewProjectOpen(true)}
              >
                <Plus className="h-4 w-4" strokeWidth={1.5} />
                Create first project
              </Button>
            </div>
          ) : (
            <>
              {section === "overview" && (
                <OverviewTab
                  data={workspaceData}
                  actions={actions}
                  onNavigate={setSection}
                />
              )}
              {section === "endpoints" && (
                <EndpointsTab data={workspaceData} actions={actions} />
              )}
              {section === "schemas" && (
                <SchemasTab data={workspaceData} actions={actions} />
              )}
              {section === "middleware" && (
                <MiddlewareTab data={workspaceData} actions={actions} />
              )}
              {section === "security" && (
                <SecurityTab data={workspaceData} actions={actions} />
              )}
              {section === "code" && (
                <CodeGenTab data={workspaceData} actions={actions} />
              )}
              {section === "mock" && (
                <MockSandboxTab data={workspaceData} actions={actions} />
              )}
              {section === "team" && (
                <TeamTab data={workspaceData} actions={actions} />
              )}
              {section === "assistant" && <AssistantTab actions={actions} />}
            </>
          )}
        </main>
      </div>

      {/* Create Project Dialog */}
      <Dialog open={newProjectOpen} onOpenChange={setNewProjectOpen}>
        <DialogContent className="max-w-md p-6">
          <DialogHeader>
            <DialogTitle>New API project</DialogTitle>
            <DialogDescription>
              {isDemo
                ? "Creates a sandbox project in your current browser session"
                : "Initializes the project and default middleware policies"}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateProject} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#4b5565]">
                Project name
              </label>
              <Input
                placeholder="Checkout Service API"
                value={newProjectName}
                onChange={e => setNewProjectName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#4b5565]">
                Description
              </label>
              <Input
                placeholder="Order checkout and payment settlement endpoints"
                value={newProjectDesc}
                onChange={e => setNewProjectDesc(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#4b5565]">
                Base URL
              </label>
              <Input
                className="font-mono"
                placeholder="https://api.example.com"
                value={newProjectBaseUrl}
                onChange={e => setNewProjectBaseUrl(e.target.value)}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setNewProjectOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="accent"
                disabled={createProjectMut.isPending}
              >
                {createProjectMut.isPending && (
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
                )}
                Create project
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
