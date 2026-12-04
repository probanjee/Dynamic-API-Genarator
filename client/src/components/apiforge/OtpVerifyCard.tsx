import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  KeyRound,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";

type OtpPhase = "idle" | "verifying" | "converging" | "verified";

interface OtpVerifyCardProps {
  email: string;
  initialCooldownSeconds?: number;
  backLabel?: string;
  titleText?: string;
  subtitlePrefix?: string;
  verifiedTitle?: string;
  verifiedSubtitle?: string;
  verifiedFooterText?: string;
  verifyButtonLabel?: string;
  verifiedButtonLabel?: string;
  onBack: () => void;
  onResendOtp: () => Promise<void>;
  onVerifyOtp: (code: string) => Promise<void>;
  onVerifiedComplete: () => Promise<void> | void;
}

const IDLE_OFFSETS = [
  { x: -96, y: 0 },
  { x: -32, y: 0 },
  { x: 32, y: 0 },
  { x: 96, y: 0 },
];

const ORBIT_OFFSETS = [
  { x: 0, y: -38 },
  { x: 38, y: 0 },
  { x: 0, y: 38 },
  { x: -38, y: 0 },
];

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

function formatCountdown(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function OtpVerifyCard({
  email,
  initialCooldownSeconds = 60,
  backLabel = "Change email",
  titleText = "Verify your email",
  subtitlePrefix = "Enter the 4-digit security code sent to",
  verifiedTitle = "Verified Successfully",
  verifiedSubtitle = "Your account is confirmed. A confirmation email has been sent.",
  verifiedFooterText = "Opening your workspace...",
  verifyButtonLabel = "Verify & Proceed",
  verifiedButtonLabel = "Verified & Secured",
  onBack,
  onResendOtp,
  onVerifyOtp,
  onVerifiedComplete,
}: OtpVerifyCardProps) {
  const [digits, setDigits] = useState<string[]>(["", "", "", ""]);
  const [phase, setPhase] = useState<OtpPhase>("idle");
  const [cooldown, setCooldown] = useState(initialCooldownSeconds);
  const [resending, setResending] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [shakeCount, setShakeCount] = useState(0);
  const [focusedIndex, setFocusedIndex] = useState<number>(0);

  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    const focusTimer = setTimeout(() => {
      inputRefs.current[0]?.focus();
    }, 60);
    return () => {
      mountedRef.current = false;
      clearTimeout(focusTimer);
    };
  }, []);

  useEffect(() => {
    if (cooldown <= 0 || phase !== "idle") return;
    const timer = setInterval(() => {
      setCooldown(prev => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown, phase]);

  const code = digits.join("");
  const isComplete = code.length === 4 && /^\d{4}$/.test(code);

  const handleDigitChange = (index: number, raw: string) => {
    if (phase !== "idle") return;
    const cleaned = raw.replace(/\D/g, "");
    setErrorText(null);

    if (!cleaned) {
      setDigits(prev => {
        const next = [...prev];
        next[index] = "";
        return next;
      });
      return;
    }

    if (cleaned.length > 1) {
      const next = ["", "", "", ""];
      const chars = cleaned.slice(0, 4).split("");
      chars.forEach((ch, idx) => {
        next[idx] = ch;
      });
      setDigits(next);
      const focusTarget = Math.min(chars.length, 3);
      inputRefs.current[focusTarget]?.focus();
      return;
    }

    setDigits(prev => {
      const next = [...prev];
      next[index] = cleaned;
      return next;
    });
    if (index < 3) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (phase !== "idle") return;
    if (e.key === "Backspace") {
      if (!digits[index] && index > 0) {
        e.preventDefault();
        setDigits(prev => {
          const next = [...prev];
          next[index - 1] = "";
          return next;
        });
        inputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < 3) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
    } else if (e.key === "Enter" && isComplete) {
      e.preventDefault();
      void submitOtp();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    if (phase !== "idle") return;
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "");
    if (!pasted) return;
    e.preventDefault();
    const chars = pasted.slice(0, 4).split("");
    const next = ["", "", "", ""];
    chars.forEach((ch, idx) => {
      next[idx] = ch;
    });
    setDigits(next);
    setErrorText(null);
    inputRefs.current[Math.min(chars.length, 3)]?.focus();
  };

  const submitOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (phase !== "idle" || !isComplete) return;

    setErrorText(null);
    setPhase("verifying");

    try {
      await Promise.all([onVerifyOtp(code), wait(900)]);
      if (!mountedRef.current) return;

      setPhase("converging");
      await wait(280);
      if (!mountedRef.current) return;

      setPhase("verified");
      await wait(950);
      if (!mountedRef.current) return;

      await onVerifiedComplete();
    } catch (err) {
      if (!mountedRef.current) return;
      const message =
        err instanceof Error ? err.message : "Invalid verification code";
      setPhase("idle");
      setErrorText(message);
      setShakeCount(c => c + 1);
      setTimeout(() => {
        inputRefs.current[3]?.focus();
      }, 60);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || resending || phase !== "idle") return;
    setResending(true);
    setErrorText(null);
    try {
      await onResendOtp();
      if (!mountedRef.current) return;
      setDigits(["", "", "", ""]);
      setCooldown(60);
      inputRefs.current[0]?.focus();
    } catch (err) {
      if (!mountedRef.current) return;
      setErrorText(
        err instanceof Error ? err.message : "Failed to resend verification code"
      );
    } finally {
      if (mountedRef.current) {
        setResending(false);
      }
    }
  };

  return (
    <form
      onSubmit={submitOtp}
      className="relative flex flex-col items-center text-center"
    >
      {phase === "idle" && (
        <button
          type="button"
          onClick={onBack}
          className="mb-1 inline-flex items-center gap-1.5 self-start text-xs text-[#6b7487] transition-colors hover:text-[#111827]"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
          <span>{backLabel}</span>
        </button>
      )}

      {/* Top Status Icon */}
      <motion.div
        animate={{
          scale: phase === "verified" ? [0.9, 1.08, 1] : 1,
        }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className={`mt-2 flex h-12 w-12 items-center justify-center rounded-xl border transition-colors duration-300 ${
          phase === "verified"
            ? "border-[#16a34a]/25 bg-[#16a34a]/10 text-[#16a34a]"
            : "border-[#dc2626]/20 bg-[#dc2626]/8 text-[#dc2626]"
        }`}
      >
        <AnimatePresence mode="wait">
          {phase === "verified" ? (
            <motion.div
              key="shield"
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.6 }}
              transition={{ duration: 0.25 }}
            >
              <ShieldCheck className="h-5 w-5" strokeWidth={1.75} />
            </motion.div>
          ) : (
            <motion.div
              key="key"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.6 }}
              transition={{ duration: 0.2 }}
            >
              <KeyRound className="h-5 w-5" strokeWidth={1.75} />
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* Heading & Subtitle */}
      <AnimatePresence mode="wait">
        {phase === "verified" ? (
          <motion.div
            key="heading-verified"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.25 }}
            className="mt-4"
          >
            <h2 className="text-lg font-semibold tracking-[-0.015em] text-[#111827]">
              {verifiedTitle}
            </h2>
            <p className="mt-1 text-xs text-[#4b5565]">
              {verifiedSubtitle}
            </p>
          </motion.div>
        ) : (
          <motion.div
            key="heading-otp"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2 }}
            className="mt-4"
          >
            <h2 className="text-lg font-semibold tracking-[-0.015em] text-[#111827]">
              {titleText}
            </h2>
            <p className="mt-1 text-xs text-[#4b5565]">
              {subtitlePrefix}{" "}
              <span className="font-medium text-[#111827]">{email}</span>
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 4-Digit Animated OTP Stage */}
      <motion.div
        key={`shake-${shakeCount}`}
        animate={
          shakeCount > 0 && phase === "idle"
            ? { x: [0, -7, 7, -5, 5, 0] }
            : { x: 0 }
        }
        transition={{ duration: 0.35 }}
        className="relative my-5 flex h-28 w-full max-w-[280px] items-center justify-center"
      >
        {/* Orbital Container */}
        <motion.div
          animate={phase === "verifying" ? { rotate: 360 } : { rotate: 0 }}
          transition={
            phase === "verifying"
              ? { duration: 1.05, repeat: Infinity, ease: "linear" }
              : { duration: 0.35, ease: [0.22, 1, 0.36, 1] }
          }
          className="relative flex items-center justify-center"
        >
          {[0, 1, 2, 3].map(idx => {
            const target =
              phase === "idle"
                ? IDLE_OFFSETS[idx]
                : phase === "verifying"
                  ? ORBIT_OFFSETS[idx]
                  : { x: 0, y: 0 };

            const hidden = phase === "converging" || phase === "verified";

            return (
              <motion.div
                key={idx}
                initial={false}
                animate={{
                  x: target.x,
                  y: target.y,
                  scale: hidden ? 0.65 : 1,
                  opacity: hidden ? 0 : 1,
                }}
                transition={{
                  type: "spring",
                  stiffness: 260,
                  damping: 22,
                }}
                className="absolute"
              >
                <motion.div
                  animate={
                    phase === "verifying" ? { rotate: -360 } : { rotate: 0 }
                  }
                  transition={
                    phase === "verifying"
                      ? { duration: 1.05, repeat: Infinity, ease: "linear" }
                      : { duration: 0.35 }
                  }
                >
                  <input
                    ref={el => {
                      inputRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={idx === 0 ? 4 : 1}
                    autoComplete={idx === 0 ? "one-time-code" : "off"}
                    aria-label={`Verification digit ${idx + 1}`}
                    disabled={phase !== "idle"}
                    value={digits[idx]}
                    onFocus={() => setFocusedIndex(idx)}
                    onChange={e => handleDigitChange(idx, e.target.value)}
                    onKeyDown={e => handleKeyDown(idx, e)}
                    onPaste={handlePaste}
                    className={`h-14 w-12 rounded-xl border bg-[#f8fafc] text-center font-mono text-xl font-semibold text-[#111827] caret-[#dc2626] shadow-[0_1px_2px_rgba(17,24,39,0.04)] outline-none transition-all duration-150 tabular-nums ${
                      focusedIndex === idx && phase === "idle"
                        ? "border-[#dc2626] bg-white ring-2 ring-[#dc2626]/20"
                        : digits[idx]
                          ? "border-[#111827]/25 bg-white"
                          : "border-[#111827]/12 hover:border-[#111827]/25"
                    }`}
                  />
                </motion.div>
              </motion.div>
            );
          })}
        </motion.div>

        {/* Converged Center Square + Checkmark */}
        <AnimatePresence>
          {(phase === "converging" || phase === "verified") && (
            <motion.div
              initial={{ opacity: 0, scale: 0.65 }}
              animate={{
                opacity: 1,
                scale: 1,
              }}
              exit={{ opacity: 0, scale: 0.7 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className={`absolute flex h-14 w-14 items-center justify-center rounded-xl border transition-colors duration-300 ${
                phase === "verified"
                  ? "border-[#16a34a]/45 bg-[#16a34a]/10"
                  : "border-[#dc2626]/35 bg-[#dc2626]/5"
              }`}
            >
              {phase === "verified" ? (
                <motion.div
                  initial={{ scale: 0, rotate: -25 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{
                    type: "spring",
                    stiffness: 340,
                    damping: 20,
                  }}
                >
                  <Check
                    className="h-6 w-6 text-[#16a34a]"
                    strokeWidth={2.5}
                  />
                </motion.div>
              ) : (
                <Loader2
                  className="h-5 w-5 animate-spin text-[#dc2626]"
                  strokeWidth={2}
                />
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* Error Message */}
      {errorText && phase === "idle" && (
        <p className="mb-3 max-w-xs text-xs text-[#b91c1c]">{errorText}</p>
      )}

      {/* Resend Timer */}
      <div className="mb-5 text-xs text-[#4b5565]">
        {phase === "verified" ? (
          <span className="text-[#4b5565]">{verifiedFooterText}</span>
        ) : (
          <>
            <span>Didn&apos;t receive the code? </span>
            {cooldown > 0 ? (
              <span className="font-mono font-medium text-[#dc2626] tabular-nums">
                Resend in {formatCountdown(cooldown)}
              </span>
            ) : (
              <button
                type="button"
                disabled={resending || phase !== "idle"}
                onClick={() => void handleResend()}
                className="font-medium text-[#dc2626] underline-offset-4 hover:underline disabled:opacity-50"
              >
                {resending ? "Sending..." : "Resend code"}
              </button>
            )}
          </>
        )}
      </div>

      {/* Primary Action Button */}
      <Button
        type="submit"
        variant={phase === "verified" ? "default" : "accent"}
        size="lg"
        disabled={phase !== "idle" ? phase !== "verified" : !isComplete}
        onClick={phase === "verified" ? e => e.preventDefault() : undefined}
        className={`w-full transition-colors duration-300 ${
          phase === "verified"
            ? "bg-[#16a34a] text-white hover:bg-[#16a34a]"
            : ""
        }`}
      >
        {phase === "idle" && (
          <>
            <span>{verifyButtonLabel}</span>
            <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
          </>
        )}
        {(phase === "verifying" || phase === "converging") && (
          <>
            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
            <span>Verifying Code...</span>
          </>
        )}
        {phase === "verified" && (
          <>
            <ShieldCheck className="h-4 w-4" strokeWidth={1.75} />
            <span>{verifiedButtonLabel}</span>
          </>
        )}
      </Button>
    </form>
  );
}
