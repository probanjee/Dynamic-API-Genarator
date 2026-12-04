import React from "react";

export function BrandMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <img
      src="/app-icon.png"
      alt="APIForge"
      className={`shrink-0 object-contain select-none ${className}`}
    />
  );
}

export function BrandLogo({
  className = "h-8 w-auto sm:h-9",
}: {
  className?: string;
}) {
  return (
    <img
      src="/brand-logo.png"
      alt="APIForge — Dynamic API Generator"
      className={`shrink-0 object-contain select-none ${className}`}
    />
  );
}
