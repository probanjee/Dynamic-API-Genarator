import React, { Suspense, lazy, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { useAuth } from "@/_core/hooks/useAuth";
import { AuthModal } from "@/components/apiforge/AuthModal";
import { LandingPage } from "@/components/apiforge/LandingPage";
import {
  PageSkeleton,
  WorkspaceShellSkeleton,
} from "@/components/apiforge/SkeletonBody";

const WorkspaceShell = lazy(() =>
  import("@/components/apiforge/WorkspaceShell").then(m => ({
    default: m.WorkspaceShell,
  }))
);

function Loading3DPage({ progress }: { progress: number }) {
  const half = 42;

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-[#0b0d14] px-6 text-[#eef0f5] select-none">
      <div className="relative flex flex-col items-center">
        <div
          className="flex h-36 w-36 items-center justify-center"
          style={{ perspective: 900 }}
        >
          <motion.div
            initial={{ rotateX: -22, rotateY: 32 }}
            animate={{
              rotateX: [-22, -16, -22],
              rotateY: [32, 212, 392],
            }}
            transition={{
              duration: 3.6,
              repeat: Infinity,
              ease: [0.22, 1, 0.36, 1],
            }}
            style={{
              width: 84,
              height: 84,
              transformStyle: "preserve-3d",
            }}
            className="relative"
          >
            <div
              className="absolute inset-0 flex items-center justify-center rounded-xl border border-white/15 bg-[#11141c] p-2"
              style={{
                transform: `translateZ(${half}px)`,
                boxShadow: "inset 0 1px 0 rgba(255,255,255,0.12)",
              }}
            >
              <img
                src="/app-icon.png"
                alt="APIForge"
                className="h-full w-full object-contain"
              />
            </div>

            <div
              className="absolute inset-0 flex items-center justify-center rounded-xl border border-white/15 bg-[#11141c] font-mono text-lg text-[#a3a9b8]"
              style={{
                transform: `rotateY(180deg) translateZ(${half}px)`,
              }}
            >
              {"{ }"}
            </div>

            <div
              className="absolute inset-0 flex items-center justify-center rounded-xl border border-white/15 bg-[#1a1e28] font-mono text-xs text-[#eef0f5]"
              style={{
                transform: `rotateY(90deg) translateZ(${half}px)`,
              }}
            >
              OAS 3.0
            </div>

            <div
              className="absolute inset-0 flex items-center justify-center rounded-xl border border-white/15 bg-[#1a1e28] font-mono text-xs text-[#a3a9b8]"
              style={{
                transform: `rotateY(-90deg) translateZ(${half}px)`,
              }}
            >
              FastAPI
            </div>

            <div
              className="absolute inset-0 rounded-xl border border-white/15 bg-[#232836]"
              style={{
                transform: `rotateX(90deg) translateZ(${half}px)`,
              }}
            />

            <div
              className="absolute inset-0 rounded-xl border border-white/15 bg-[#07080d]"
              style={{
                transform: `rotateX(-90deg) translateZ(${half}px)`,
              }}
            />
          </motion.div>
        </div>

        <div
          aria-hidden="true"
          className="mt-1 h-3 w-24 rounded-full bg-black/70 blur-md"
        />

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="mt-8 w-64 text-center"
        >
          <h1 className="text-lg font-medium tracking-[-0.015em] text-white">
            APIForge
          </h1>
          <div className="mt-4 flex items-center justify-between font-mono text-xs text-[#7a8296]">
            <span>Initializing workspace</span>
            <span className="text-[#eef0f5] tabular-nums">{progress}%</span>
          </div>
          <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-[#dc2626] transition-[width] duration-100 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
        </motion.div>
      </div>
    </div>
  );
}

export default function Home() {
  const { user, loading, isAuthenticated, logout, refresh } = useAuth();
  const [initializing, setInitializing] = useState(true);
  const [progress, setProgress] = useState(0);
  const [isDemo, setIsDemo] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const authError = params.get("auth_error");
    if (authError) {
      toast.error(authError);
      setAuthModalOpen(true);
      params.delete("auth_error");
      const cleanQuery = params.toString();
      const nextUrl = `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ""}${window.location.hash}`;
      window.history.replaceState({}, "", nextUrl);
    }
  }, []);

  useEffect(() => {
    const duration = 1200;
    const start = performance.now();

    const frame = (now: number) => {
      const elapsed = now - start;
      const ratio = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - ratio, 3);
      setProgress(Math.round(eased * 100));
      if (ratio < 1) {
        rafId = requestAnimationFrame(frame);
      } else {
        setInitializing(false);
      }
    };

    let rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const openAuth = (mode: "login" | "register") => {
    setAuthMode(mode);
    setAuthModalOpen(true);
  };

  if (initializing) {
    return <Loading3DPage progress={progress} />;
  }

  // Slow-network fallback: once splash settles, render layout skeleton while session loads
  if (loading) {
    return <PageSkeleton />;
  }

  if (isAuthenticated || isDemo) {
    return (
      <>
        <Suspense fallback={<WorkspaceShellSkeleton />}>
          <WorkspaceShell
            isDemo={isDemo && !isAuthenticated}
            user={user}
            onLogout={async () => {
              setIsDemo(false);
              await logout();
            }}
            onAccountDeleted={async () => {
              setIsDemo(false);
              await refresh();
            }}
            onExitDemoToAuth={() => openAuth("login")}
          />
        </Suspense>
        <AuthModal
          open={authModalOpen}
          onOpenChange={setAuthModalOpen}
          initialMode={authMode}
          onSuccessAuth={async () => {
            setIsDemo(false);
            await refresh();
          }}
          onEnterDemo={() => setIsDemo(true)}
        />
      </>
    );
  }

  return (
    <>
      <LandingPage
        onOpenAuth={openAuth}
        onEnterDemo={() => setIsDemo(true)}
      />
      <AuthModal
        open={authModalOpen}
        onOpenChange={setAuthModalOpen}
        initialMode={authMode}
        onSuccessAuth={async () => {
          setIsDemo(false);
          await refresh();
        }}
        onEnterDemo={() => setIsDemo(true)}
      />
    </>
  );
}
