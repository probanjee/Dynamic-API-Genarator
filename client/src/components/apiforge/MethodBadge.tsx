import React from "react";
import { cn } from "@/lib/utils";

const METHOD_STYLES: Record<string, string> = {
  GET: "border-[#111827]/12 bg-[#eceff4] text-[#111827]",
  POST: "border-[#16a34a]/25 bg-[#16a34a]/10 text-[#15803d]",
  PUT: "border-[#b45309]/25 bg-[#b45309]/10 text-[#92400e]",
  PATCH: "border-[#b45309]/25 bg-[#b45309]/10 text-[#92400e]",
  DELETE: "border-[#dc2626]/25 bg-[#dc2626]/10 text-[#b91c1c]",
};

export function MethodBadge({
  method,
  className,
}: {
  method: string;
  className?: string;
}) {
  const key = method.toUpperCase();
  return (
    <span
      className={cn(
        "inline-flex w-16 items-center justify-center rounded-md border px-2 py-0.5 font-mono text-xs font-medium tabular-nums",
        METHOD_STYLES[key] ?? "border-[#111827]/10 bg-[#eceff4] text-[#4b5565]",
        className
      )}
    >
      {key}
    </span>
  );
}
