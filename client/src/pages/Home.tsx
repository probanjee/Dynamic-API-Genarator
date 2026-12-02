import React, { useState } from "react";
import { motion } from "framer-motion";
import { useAuth } from "@/_core/hooks/useAuth";
import { AuthModal } from "@/components/apiforge/AuthModal";
import { LandingPage } from "@/components/apiforge/LandingPage";
import { WorkspaceShell } from "@/components/apiforge/WorkspaceShell";

function Loading3DState() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#f5f7fa] text-[#111827]">
      <div style={{ perspective: 800 }}>
        <motion.div
          initial={{ opacity: 0, rotateX: 35, rotateY: -25 }}
          animate={{ opacity: 1, rotateX: 24, rotateY: 18 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          style={{ transformStyle: "preserve-3d" }}
          className="relative h-14 w-14"
        >
          <div
            className="absolute inset-0 rounded-xl border border-[#111827]/15 bg-white"
            style={{ transform: "translateZ(0px)" }}
          />
          <div
            className="absolute inset-0 rounded-xl border border-[#111827]/20 bg-[#eceff4]"
            style={{ transform: "translateZ(12px)" }}
          />
          <div
            className="absolute inset-0 flex items-center justify-center rounded-xl bg-[#111827] font-mono text-xs font-medium text-white"
            style={{ transform: "translateZ(24px)" }}
          >
            AF
          </div>
        </motion.div>
      </div>
      <p className="mt-6 font-mono text-xs text-[#6b7487]">
        Loading workspace
      </p>
    </div>
  );
}

export default function Home() {
  const { user, loading, isAuthenticated, logout, refresh } = useAuth();
  const [isDemo, setIsDemo] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");

  const openAuth = (mode: "login" | "register") => {
    setAuthMode(mode);
    setAuthModalOpen(true);
  };

  if (loading) {
    return <Loading3DState />;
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
