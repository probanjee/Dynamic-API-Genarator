import React, { useState } from "react";
import { motion, useMotionValue, useSpring } from "framer-motion";

interface LayerSpec {
  id: string;
  index: string;
  label: string;
  title: string;
  detail: string;
  meta: string;
}

const LAYERS: LayerSpec[] = [
  {
    id: "contract",
    index: "01",
    label: "Contract",
    title: "POST /api/v1/charges",
    detail: "ChargeRequest -> amount_cents, currency, customer_id",
    meta: "OpenAPI 3.0.3 · 201 Created",
  },
  {
    id: "policy",
    index: "02",
    label: "Gateway policy",
    title: "JWT Bearer + Rate Limiter",
    detail: "HS256 token verification · 60 req/min sliding window",
    meta: "Posture 90 / 100",
  },
  {
    id: "storage",
    index: "03",
    label: "Persistence & code",
    title: "MongoDB + FastAPI / Express",
    detail: "Synced collections · deterministic Pydantic models",
    meta: "MongoDB · YAML · .py",
  },
];

export function Hero3DStack() {
  const [activeLayer, setActiveLayer] = useState<string>("contract");
  const rotateXRaw = useMotionValue(12);
  const rotateYRaw = useMotionValue(-14);

  const rotateX = useSpring(rotateXRaw, { stiffness: 180, damping: 28 });
  const rotateY = useSpring(rotateYRaw, { stiffness: 180, damping: 28 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    rotateXRaw.set(12 - py * 12);
    rotateYRaw.set(-14 + px * 16);
  };

  const handleMouseLeave = () => {
    rotateXRaw.set(12);
    rotateYRaw.set(-14);
  };

  const selected = LAYERS.find(l => l.id === activeLayer) ?? LAYERS[0];

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative rounded-2xl border border-[#111827]/10 bg-[#0b0d14] p-5 text-[#eef0f5] shadow-[0_20px_50px_rgba(17,24,39,0.14)]"
    >
      {/* Top Window Chrome */}
      <div className="flex items-center justify-between border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
          </div>
          <span className="ml-2 font-mono text-xs text-[#a3a9b8]">
            architecture.3d
          </span>
        </div>
        <span className="font-mono text-[11px] text-[#7a8296]">
          Hover to tilt · Click layer
        </span>
      </div>

      {/* 3D Perspective Stage */}
      <div
        className="relative flex h-[230px] items-center justify-center py-4"
        style={{ perspective: 1100 }}
      >
        <motion.div
          initial={{ opacity: 0, rotateX: 28, rotateY: -26, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          style={{
            rotateX,
            rotateY,
            transformStyle: "preserve-3d",
          }}
          className="relative w-full max-w-[360px]"
        >
          <div
            className="space-y-2.5"
            style={{ transformStyle: "preserve-3d" }}
          >
            {LAYERS.map((layer, idx) => {
              const isSelected = layer.id === activeLayer;
              const baseZ = (2 - idx) * 26;
              return (
                <motion.button
                  key={layer.id}
                  type="button"
                  onClick={() => setActiveLayer(layer.id)}
                  initial={{ opacity: 0, y: 24 + idx * 10 }}
                  animate={{
                    opacity: 1,
                    y: 0,
                    z: isSelected ? baseZ + 18 : baseZ,
                  }}
                  transition={{
                    duration: 0.5,
                    delay: idx * 0.08,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  style={{
                    transformStyle: "preserve-3d",
                    boxShadow: isSelected
                      ? "inset 0 1px 0 rgba(255,255,255,0.16), 0 14px 28px rgba(0,0,0,0.45)"
                      : "inset 0 1px 0 rgba(255,255,255,0.08), 0 8px 18px rgba(0,0,0,0.3)",
                  }}
                  className={`block w-full rounded-xl border px-4 py-3 text-left transition-colors duration-150 ${
                    isSelected
                      ? "border-[#dc2626]/70 bg-[#1a1e28]"
                      : "border-white/10 bg-[#11141c] hover:border-white/20"
                  }`}
                >
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="flex items-center gap-2">
                      <span
                        className={
                          isSelected ? "text-[#f87171]" : "text-[#7a8296]"
                        }
                      >
                        {layer.index}
                      </span>
                      <span className="text-[#a3a9b8]">{layer.label}</span>
                    </span>
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isSelected ? "bg-[#dc2626]" : "bg-white/25"
                      }`}
                    />
                  </div>
                  <p className="mt-1 truncate font-mono text-xs font-medium text-white">
                    {layer.title}
                  </p>
                </motion.button>
              );
            })}
          </div>
        </motion.div>
      </div>

      {/* Selected Layer Readout */}
      <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-3 font-mono text-[11px]">
        <span className="truncate text-[#eef0f5]">{selected.detail}</span>
        <span className="shrink-0 text-[#7a8296]">{selected.meta}</span>
      </div>
    </div>
  );
}
