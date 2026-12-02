import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useAuth } from "@/_core/hooks/useAuth";
import { AuthModal } from "@/components/apiforge/AuthModal";
import { LandingPage } from "@/components/apiforge/LandingPage";
import { WorkspaceShell } from "@/components/apiforge/WorkspaceShell";

function Loading3DPage({ progress }: { progress: number }) {
  const half = 42; // 84px cube half-depth

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-[#0b0d14] px-6 text-[#eef0f5] select-none">
      {/* Subtle 3D Cube Stage */}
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
            {/* Front face */}
            <div
              className="absolute inset-0 flex items-center justify-center rounded-xl border border-white/15 bg-[#11141c] font-mono text-xl font-medium tracking-tight text-white"
              style={{
                transform: `translateZ(${half}px)`,
                boxShadow: "inset 0 1px 0 rgba(255,255,255,0.12)",
              }}
            >
              <span>AF</span>
              <span className="absolute right-2.5 bottom-2.5 h-2 w-2 rounded-full bg-[#dc2626]" />
            </div>

            {/* Back face */}
            <div
              className="absolute inset-0 flex items-center justify-center rounded-xl border border-white/15 bg-[#11141c] font-mono text-lg text-[#a3a9b8]"
              style={{
                transform: `rotateY(180deg) translateZ(${half}px)`,
              }}
            >
              {"{ }"}
            </div>

            {/* Right face */}
            <div
              className="absolute inset-0 flex items-center justify-center rounded-xl border border-white/15 bg-[#1a1e28] font-mono text-xs text-[#eef0f5]"
              style={{
                transform: `rotateY(90deg) translateZ(${half}px)`,
              }}
            >
              OAS 3.0
            </div>

            {/* Left face */}
            <div
              className="absolute inset-0 flex items-center justify-center rounded-xl border border-white/15 bg-[#1a1e28] font-mono text-xs text-[#a3a9b8]"
              style={{
                transform: `rotateY(-90deg) translateZ(${half}px)`,
              }}
            >
              MongoDB
            </div>

            {/* Top face */}
            <div
              className="absolute inset-0 rounded-xl border border-white/15 bg-[#232836]"
              style={{
                transform: `rotateX(90deg) translateZ(${half}px)`,
              }}
            />

            {/* Bottom face */}
            <div
              className="absolute inset-0 rounded-xl border border-white/15 bg-[#07080d]"
              style={{
                transform: `rotateX(-90deg) translateZ(${half}px)`,
              }}
            />
          </motion.div>
        </div>

        {/* Contact shadow under cube */}
        <div
          aria-hidden="true"
          className="mt-1 h-3 w-24 rounded-full bg-black/70 blur-md"
        />

        {/* Quiet wordmark & progress */}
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
    const duration = 1200;
    const start = performance.now();

    const frame = (now: number) => {
      const elapsed = now - start;
      const ratio = Math.min(elapsed / duration, 1);
      // Ease out cubic for smooth percentage ramp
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

  if (loading || initializing) {
    return <Loading3DPage progress={progress} />;
  }

  if (isAuthenticated || isDemo) {
    return (
      <>
        <WorkspaceShell
          isDemo={isDemo && !isAuthenticated}
          user={user}
          onLogout={async () => {
            setIsDemo(false);
            await logout();
          }}
          onExitDemoToAuth={() => openAuth("login")}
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
