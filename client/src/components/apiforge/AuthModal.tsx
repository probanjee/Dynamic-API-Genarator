import React, { useEffect, useState } from "react";
import { startLogin } from "@/const";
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
import { Eye, EyeOff, Loader2, Lock, Mail, Terminal, User } from "lucide-react";
import { toast } from "sonner";
import { OtpVerifyCard } from "./OtpVerifyCard";

function persistSessionCookie(sessionToken?: string) {
  if (!sessionToken) return;
  try {
    sessionStorage.setItem("auth-cookie", `app_session_id=${sessionToken}`);
  } catch {
    // ignore storage unavailability
  }
}

function formatAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? "");
  const trimmed = raw.trim();
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed) as Array<{ message?: string }>;
      const messages = parsed
        .map(item => item?.message?.trim())
        .filter((msg): msg is string => Boolean(msg));
      if (messages.length > 0) {
        return messages[0];
      }
    } catch {
      // fall back to raw message
    }
  }
  return trimmed || "Authentication request failed";
}

interface AuthModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialMode?: "login" | "register";
  onSuccessAuth: (sessionToken?: string) => Promise<void> | void;
  onEnterDemo: () => void;
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className="h-4 w-4 shrink-0"
      aria-hidden="true"
    >
      <path d="M12 1.5a10.5 10.5 0 0 0-3.32 20.46c.52.1.71-.23.71-.5v-1.78c-2.9.63-3.51-1.23-3.51-1.23-.47-1.2-1.15-1.52-1.15-1.52-.95-.65.07-.64.07-.64 1.05.07 1.6 1.08 1.6 1.08.93 1.6 2.44 1.14 3.04.87.09-.67.36-1.14.66-1.4-2.31-.26-4.74-1.16-4.74-5.14 0-1.14.41-2.07 1.08-2.8-.11-.26-.47-1.32.1-2.76 0 0 .88-.28 2.88 1.07a10.02 10.02 0 0 1 5.24 0c2-1.35 2.88-1.07 2.88-1.07.57 1.44.21 2.5.1 2.76.67.73 1.08 1.66 1.08 2.8 0 3.99-2.43 4.88-4.75 5.13.37.32.71.95.71 1.92v2.84c0 .27.19.6.72.5A10.5 10.5 0 0 0 12 1.5Z" />
    </svg>
  );
}

export function AuthModal({
  open,
  onOpenChange,
  initialMode = "login",
  onSuccessAuth,
  onEnterDemo,
}: AuthModalProps) {
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [oauthPending, setOauthPending] = useState<"google" | "github" | null>(
    null
  );
  const [step, setStep] = useState<"form" | "otp">("form");
  const [pendingSignup, setPendingSignup] = useState<{
    name: string;
    email: string;
    password: string;
    cooldownSeconds: number;
  } | null>(null);
  const verifiedTokenRef = React.useRef<string | undefined>(undefined);

  useEffect(() => {
    setMode(initialMode);
    if (!open) {
      setStep("form");
      setPendingSignup(null);
      verifiedTokenRef.current = undefined;
    }
  }, [initialMode, open]);

  const utils = trpc.useUtils();
  const providersQuery = trpc.auth.providers.useQuery(undefined, {
    retry: 1,
  });

  const loginMutation = trpc.auth.login.useMutation({
    onSuccess: async res => {
      persistSessionCookie(res.sessionToken);
      toast.success("Signed in");
      onOpenChange(false);
      await onSuccessAuth(res.sessionToken);
    },
    onError: err => toast.error(formatAuthError(err)),
  });

  const requestOtpMutation = trpc.auth.requestSignupOtp.useMutation({
    onError: err => toast.error(formatAuthError(err)),
  });

  const verifyOtpMutation = trpc.auth.verifySignupOtp.useMutation();

  const isPending =
    loginMutation.isPending || requestOtpMutation.isPending;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.replace(/[\u200B-\u200D\uFEFF]/g, "").trim();
    if (!trimmedEmail || !password) {
      toast.error("Enter email and password");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail)) {
      toast.error("Valid email is required (e.g. name@gmail.com)");
      return;
    }
    if (mode === "register") {
      if (!name.trim()) {
        toast.error("Enter your name");
        return;
      }
      if (password.length < 8) {
        toast.error("Password must be at least 8 characters");
        return;
      }
      try {
        const res = await requestOtpMutation.mutateAsync({
          name: name.trim(),
          email: trimmedEmail,
          password,
        });
        setPendingSignup({
          name: name.trim(),
          email: res.email,
          password,
          cooldownSeconds: res.resendAfterSeconds,
        });
        setStep("otp");
        toast.success(`Verification code sent to ${res.email}`);
      } catch {
        // surfaced via mutation onError toast
      }
    } else {
      loginMutation.mutate({ email: trimmedEmail, password });
    }
  };

  const handleOAuth = async (provider: "google" | "github") => {
    const label = provider === "google" ? "Google" : "GitHub";
    setOauthPending(provider);
    try {
      let providers = providersQuery.data;
      if (!providers) {
        providers = await utils.auth.providers.fetch();
      }
      if (providers?.[provider]) {
        window.location.assign(`/api/oauth/${provider}`);
        return;
      }
      if (providers?.portal && import.meta.env.VITE_OAUTH_PORTAL_URL) {
        startLogin();
        return;
      }
      toast.error(
        `${label} sign-in requires ${provider.toUpperCase()}_CLIENT_ID and ${provider.toUpperCase()}_CLIENT_SECRET in environment variables`
      );
    } catch {
      toast.error(
        "Auth server is unreachable right now. Verify backend deployment or use Open demo workspace."
      );
    } finally {
      setOauthPending(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={
          step === "otp" && pendingSignup
            ? "max-w-md border border-white/12 bg-[#0b0d14]/95 p-6 text-[#eef0f5] shadow-[0_24px_64px_rgba(0,0,0,0.55)] backdrop-blur-xl [&_[data-slot=dialog-close]]:text-[#9ca3af] [&_[data-slot=dialog-close]:hover]:bg-white/10 [&_[data-slot=dialog-close]:hover]:text-white"
            : "max-w-md p-6"
        }
      >
        {step === "otp" && pendingSignup ? (
          <>
            <DialogHeader className="sr-only">
              <DialogTitle>Verify OTP</DialogTitle>
              <DialogDescription>
                Enter the 4-digit security code sent to {pendingSignup.email}
              </DialogDescription>
            </DialogHeader>
            <OtpVerifyCard
              email={pendingSignup.email}
              initialCooldownSeconds={pendingSignup.cooldownSeconds}
              onBack={() => {
                setStep("form");
              }}
              onResendOtp={async () => {
                try {
                  const res = await requestOtpMutation.mutateAsync({
                    name: pendingSignup.name,
                    email: pendingSignup.email,
                    password: pendingSignup.password,
                  });
                  toast.success(`New code sent to ${res.email}`);
                } catch (err) {
                  throw new Error(formatAuthError(err));
                }
              }}
              onVerifyOtp={async otpCode => {
                try {
                  const res = await verifyOtpMutation.mutateAsync({
                    email: pendingSignup.email,
                    code: otpCode,
                  });
                  persistSessionCookie(res.sessionToken);
                  verifiedTokenRef.current = res.sessionToken;
                } catch (err) {
                  throw new Error(formatAuthError(err));
                }
              }}
              onVerifiedComplete={async () => {
                const token = verifiedTokenRef.current;
                setStep("form");
                setPendingSignup(null);
                onOpenChange(false);
                toast.success("Account verified and created");
                await onSuccessAuth(token);
              }}
            />
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>
                {mode === "register"
                  ? "Create an APIForge account"
                  : "Sign in to APIForge"}
              </DialogTitle>
              <DialogDescription>
                {mode === "register"
                  ? "Save API specifications, security audits, and backend scaffolds"
                  : "Access your saved API specifications and scaffolds"}
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "register" && (
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#4b5565]">
                Full name
              </label>
              <div className="relative">
                <User
                  className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#6b7487]"
                  strokeWidth={1.5}
                />
                <Input
                  type="text"
                  className="pl-9"
                  placeholder="Maya Lin"
                  value={name}
                  onChange={e => setName(e.target.value)}
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#4b5565]">
              Work email
            </label>
            <div className="relative">
              <Mail
                className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#6b7487]"
                strokeWidth={1.5}
              />
              <Input
                type="email"
                className="pl-9"
                placeholder="maya@ledgerpay.dev"
                value={email}
                onChange={e => setEmail(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#4b5565]">
              Password
            </label>
            <div className="relative">
              <Lock
                className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#6b7487]"
                strokeWidth={1.5}
              />
              <Input
                type={showPassword ? "text" : "password"}
                className="pr-10 pl-9"
                placeholder="Minimum 8 characters"
                value={password}
                onChange={e => setPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowPassword(v => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute top-1 right-1 flex h-7 w-7 items-center justify-center rounded-md text-[#6b7487] transition-colors duration-150 hover:bg-[#eceff4] hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#dc2626]/25"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" strokeWidth={1.5} />
                ) : (
                  <Eye className="h-4 w-4" strokeWidth={1.5} />
                )}
              </button>
            </div>
          </div>

          <Button
            type="submit"
            variant="accent"
            size="lg"
            className="w-full"
            disabled={isPending}
          >
            {isPending && (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
            )}
            {mode === "register" ? "Create account" : "Sign in"}
          </Button>
        </form>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-[#111827]/8" />
            <span className="mx-3 shrink-0 text-xs text-[#6b7487]">
              Or continue with
            </span>
            <div className="flex-grow border-t border-[#111827]/8" />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={oauthPending !== null}
              onClick={() => void handleOAuth("google")}
              className="w-full"
            >
              {oauthPending === "google" ? (
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
              ) : (
                <GoogleIcon />
              )}
              <span>Google</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={oauthPending !== null}
              onClick={() => void handleOAuth("github")}
              className="w-full"
            >
              {oauthPending === "github" ? (
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
              ) : (
                <GitHubIcon />
              )}
              <span>GitHub</span>
            </Button>
          </div>

          <div className="space-y-3 border-t border-[#111827]/8 pt-4">
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              onClick={() => {
                onOpenChange(false);
                onEnterDemo();
              }}
            >
              <Terminal className="h-4 w-4 text-[#6b7487]" strokeWidth={1.5} />
              Open demo workspace
            </Button>

            <div className="text-center">
              <button
                type="button"
                onClick={() =>
                  setMode(prev => (prev === "login" ? "register" : "login"))
                }
                className="text-xs text-[#4b5565] transition-colors hover:text-[#111827]"
              >
                {mode === "register"
                  ? "Already have an account? Sign in"
                  : "New to APIForge? Create an account"}
              </button>
            </div>
          </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
