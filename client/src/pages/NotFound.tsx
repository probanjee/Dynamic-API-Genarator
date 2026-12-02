import { Button } from "@/components/ui/button";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { useLocation } from "wouter";

export default function NotFound() {
  const [, setLocation] = useLocation();

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-[#f5f7fa] px-6">
      <div className="w-full max-w-md rounded-2xl border border-[#111827]/8 bg-white p-8 shadow-[0_8px_24px_rgba(17,24,39,0.06)]">
        <div className="mb-6 flex h-10 w-10 items-center justify-center rounded-lg border border-[#dc2626]/20 bg-[#dc2626]/10 text-[#b91c1c]">
          <AlertCircle className="h-4 w-4" strokeWidth={1.5} />
        </div>

        <p className="font-mono text-xs text-[#6b7487] tabular-nums mb-2">
          404
        </p>
        <h1 className="text-2xl font-medium tracking-[-0.02em] text-[#111827] mb-2">
          Page not found
        </h1>
        <p className="text-sm text-[#4b5565] leading-6 mb-6">
          The requested route does not exist or has moved. Return to the workspace to continue.
        </p>

        <Button onClick={() => setLocation("/")}>
          <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
          Back to APIForge
        </Button>
      </div>
    </div>
  );
}
