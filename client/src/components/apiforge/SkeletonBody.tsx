import React from "react";
import { Skeleton } from "@/components/ui/skeleton";

export function PageSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading page"
      className="min-h-screen bg-[#f5f7fa]"
    >
      {/* Header Skeleton */}
      <header className="border-b border-[#111827]/8 bg-[#f5f7fa]">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6 lg:px-8">
          <div className="flex items-center gap-8">
            <div className="flex items-center gap-2.5">
              <Skeleton className="h-6 w-6 rounded-md" />
              <Skeleton className="h-4 w-20" />
            </div>
            <div className="hidden items-center gap-6 md:flex">
              <Skeleton className="h-3.5 w-16" />
              <Skeleton className="h-3.5 w-14" />
              <Skeleton className="h-3.5 w-20" />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Skeleton className="h-4 w-12" />
            <Skeleton className="h-9 w-28 rounded-lg" />
          </div>
        </div>
      </header>

      {/* Hero + Workbench Skeleton */}
      <main className="mx-auto max-w-7xl px-6 pt-14 lg:px-8 lg:pt-20">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-end">
          <div className="space-y-3 lg:col-span-7">
            <Skeleton className="h-11 w-11/12 rounded-lg" />
            <Skeleton className="h-11 w-9/12 rounded-lg" />
            <Skeleton className="h-11 w-5/12 rounded-lg" />
          </div>
          <div className="space-y-3 lg:col-span-5">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-3/4" />
            <div className="flex items-center gap-3 pt-3">
              <Skeleton className="h-11 w-36 rounded-lg" />
              <Skeleton className="h-11 w-44 rounded-lg" />
            </div>
          </div>
        </div>

        {/* 3-Pane Workbench Frame Skeleton */}
        <div className="mt-12 overflow-hidden rounded-t-2xl border border-b-0 border-[#111827]/10 bg-white">
          <div className="flex items-center justify-between border-b border-[#111827]/8 bg-[#f8fafc] px-5 py-3">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-[#ff5f57]/60" />
                <span className="h-3 w-3 rounded-full bg-[#febc2e]/60" />
                <span className="h-3 w-3 rounded-full bg-[#28c840]/60" />
              </div>
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-5 w-14" />
            </div>
            <Skeleton className="h-8 w-28 rounded-lg" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="space-y-2.5 border-b border-[#111827]/8 bg-[#f5f7fa]/70 p-4 lg:col-span-3 lg:border-r lg:border-b-0">
              <Skeleton className="h-3.5 w-20" />
              <Skeleton className="h-9 w-full rounded-lg" />
              <Skeleton className="h-9 w-full rounded-lg" />
              <Skeleton className="h-9 w-full rounded-lg" />
              <Skeleton className="h-9 w-full rounded-lg" />
            </div>
            <div className="space-y-4 border-b border-[#111827]/8 p-5 lg:col-span-5 lg:border-r lg:border-b-0">
              <div className="flex items-center justify-between">
                <Skeleton className="h-6 w-48" />
                <Skeleton className="h-8 w-24 rounded-lg" />
              </div>
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-36 w-full rounded-xl" />
            </div>
            <div className="space-y-3 bg-[#0b0d14] p-4 lg:col-span-4">
              <div className="flex gap-2">
                <div className="apiforge-skeleton-dark h-6 w-16 rounded-md" />
                <div className="apiforge-skeleton-dark h-6 w-16 rounded-md" />
                <div className="apiforge-skeleton-dark h-6 w-16 rounded-md" />
              </div>
              <div className="apiforge-skeleton-dark h-48 w-full rounded-lg" />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export function OverviewSkeleton() {
  return (
    <div aria-busy="true" className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-72" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-8 w-24 rounded-md" />
          <Skeleton className="h-8 w-28 rounded-md" />
        </div>
      </div>

      <div className="grid grid-cols-2 divide-y divide-[#111827]/8 overflow-hidden rounded-xl border border-[#111827]/8 bg-white lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="space-y-2.5 p-5">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-7 w-16" />
            <Skeleton className="h-3.5 w-32" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-[#111827]/8 bg-white p-5 lg:col-span-8">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="mt-2 h-3.5 w-72" />
          <Skeleton className="mt-5 h-[280px] w-full rounded-lg" />
        </div>
        <div className="space-y-4 lg:col-span-4">
          <div className="space-y-3 rounded-xl border border-[#111827]/8 bg-white p-5">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
          <div className="space-y-3 rounded-xl border border-[#111827]/8 bg-white p-5">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function WorkspaceShellSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading workspace"
      className="flex min-h-screen bg-[#f5f7fa]"
    >
      <aside className="hidden w-64 shrink-0 border-r border-[#111827]/8 bg-[#f0f3f7] p-4 lg:block">
        <div className="flex h-10 items-center gap-2.5 px-2">
          <Skeleton className="h-6 w-6 rounded-md" />
          <Skeleton className="h-4 w-20" />
        </div>
        <div className="mt-4 space-y-2">
          <Skeleton className="h-9 w-full rounded-lg" />
          <Skeleton className="h-8 w-full rounded-md" />
        </div>
        <div className="mt-6 space-y-1.5">
          <Skeleton className="mb-2 h-3 w-20" />
          {Array.from({ length: 9 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-full rounded-lg" />
          ))}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b border-[#111827]/8 bg-white px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-5 w-14" />
          </div>
          <Skeleton className="h-8 w-28 rounded-md" />
        </header>
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-6 lg:p-8">
          <OverviewSkeleton />
        </main>
      </div>
    </div>
  );
}

export function TableBodySkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div
      aria-busy="true"
      className="overflow-hidden rounded-xl border border-[#111827]/8 bg-white"
    >
      <div className="border-b border-[#111827]/8 bg-[#f5f7fa] px-5 py-3">
        <Skeleton className="h-3.5 w-48" />
      </div>
      <div className="divide-y divide-[#111827]/6">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center justify-between gap-4 px-5 py-3.5">
            <div className="flex items-center gap-3">
              <Skeleton className="h-6 w-16 rounded-md" />
              <Skeleton className="h-4 w-44" />
            </div>
            <Skeleton className="hidden h-4 w-48 sm:block" />
            <Skeleton className="h-6 w-16 rounded-md" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function CardGridSkeleton({ cards = 2 }: { cards?: number }) {
  return (
    <div aria-busy="true" className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {Array.from({ length: cards }).map((_, i) => (
        <div
          key={i}
          className="space-y-4 rounded-xl border border-[#111827]/8 bg-white p-5"
        >
          <div className="flex items-start justify-between">
            <div className="space-y-2">
              <Skeleton className="h-5 w-36" />
              <Skeleton className="h-3.5 w-52" />
            </div>
            <Skeleton className="h-8 w-16 rounded-md" />
          </div>
          <Skeleton className="h-36 w-full rounded-lg" />
        </div>
      ))}
    </div>
  );
}

export function SecuritySkeleton() {
  return (
    <div aria-busy="true" className="space-y-6">
      <div className="space-y-4 rounded-xl border border-[#111827]/8 bg-white p-6">
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <Skeleton className="h-3.5 w-32" />
            <Skeleton className="h-10 w-28" />
          </div>
          <div className="flex gap-3">
            <Skeleton className="h-8 w-20 rounded-lg" />
            <Skeleton className="h-8 w-24 rounded-lg" />
            <Skeleton className="h-8 w-20 rounded-lg" />
          </div>
        </div>
        <Skeleton className="h-2 w-full rounded-full" />
      </div>
      <div className="space-y-3">
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-28 w-full rounded-xl" />
      </div>
    </div>
  );
}
