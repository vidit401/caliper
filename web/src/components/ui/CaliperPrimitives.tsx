"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import type { VerdictStatus } from "@/types/caliper";

interface CaliperNotchProps {
  status:
    | VerdictStatus
    | "caught"
    | "escaped"
    | "running"
    | "drifted"
    | "stale"
    | "synced"
    | "unavailable";
  label?: string;
  exitCode?: number;
  className?: string;
}

const STATUS_STYLE: Record<
  CaliperNotchProps["status"],
  { bar: string; ink: string; defaultLabel: string }
> = {
  accepted: {
    bar: "bg-[#1D6342]",
    ink: "text-[#1D6342]",
    defaultLabel: "Proof passed",
  },
  synced: {
    bar: "bg-[#1D6342]",
    ink: "text-[#1D6342]",
    defaultLabel: "Synced",
  },
  caught: {
    bar: "bg-[#1D6342]",
    ink: "text-[#1D6342]",
    defaultLabel: "Refuted",
  },
  refused: {
    bar: "bg-[#A82E26]",
    ink: "text-[#A82E26]",
    defaultLabel: "Refused",
  },
  drifted: {
    bar: "bg-[#A82E26]",
    ink: "text-[#A82E26]",
    defaultLabel: "Drifted",
  },
  escaped: {
    bar: "bg-[#A82E26]",
    ink: "text-[#A82E26]",
    defaultLabel: "Escaped",
  },
  holes: {
    bar: "bg-[#8E5B13]",
    ink: "text-[#8E5B13]",
    defaultLabel: "Open goals",
  },
  stale: {
    bar: "bg-[#8E5B13]",
    ink: "text-[#8E5B13]",
    defaultLabel: "Stale",
  },
  limit: {
    bar: "bg-[#8E5B13]",
    ink: "text-[#8E5B13]",
    defaultLabel: "Step limit",
  },
  running: {
    bar: "bg-[#1E4D7B]",
    ink: "text-[#1E4D7B]",
    defaultLabel: "Checking",
  },
  error: {
    bar: "bg-[#A82E26]",
    ink: "text-[#A82E26]",
    defaultLabel: "Error",
  },
  unavailable: {
    bar: "bg-[#A6AFA5]",
    ink: "text-[#525B62]",
    defaultLabel: "Unavailable",
  },
  unchecked: {
    bar: "bg-[#A6AFA5]",
    ink: "text-[#525B62]",
    defaultLabel: "Unchecked",
  },
};

export function CaliperNotch({ status, label, exitCode, className }: CaliperNotchProps) {
  const cfg = STATUS_STYLE[status];
  return (
    <span className={clsx("inline-flex items-center gap-1.5 font-mono text-[11px] tabular-nums", className)}>
      <span className={clsx("inline-block h-3 w-[3px] shrink-0", cfg.bar)} aria-hidden="true" />
      <span className={clsx("font-medium", cfg.ink)}>{label ?? cfg.defaultLabel}</span>
      {exitCode !== undefined && (
        <span className="text-[#525B62]">[{exitCode}]</span>
      )}
    </span>
  );
}

interface ActionButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
}

export function ActionButton({
  variant = "secondary",
  size = "sm",
  className,
  ...props
}: ActionButtonProps) {
  return (
    <button
      {...props}
      className={clsx(
        "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[2px] font-medium transition-colors duration-150 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45",
        size === "sm" ? "h-7 px-2.5 text-[12px]" : "h-8 px-3 text-[12.5px]",
        variant === "primary" &&
          "border border-[#1E4D7B] bg-[#1E4D7B] text-[#F5F6F3] hover:bg-[#173D63]",
        variant === "secondary" &&
          "border border-[#C7CDC5] bg-[#F5F6F3] text-[#161A1D] hover:border-[#A6AFA5] hover:bg-[#EAECE8]",
        variant === "ghost" &&
          "border border-transparent bg-transparent text-[#3A4248] hover:bg-[#DFE2DC] hover:text-[#161A1D]",
        variant === "danger" &&
          "border border-[#A82E26] bg-[#F2DFDD] text-[#A82E26] hover:bg-[#E9CCC9]",
        className
      )}
    />
  );
}

function ActiveElapsedTicker() {
  const [ms, setMs] = useState(0);

  useEffect(() => {
    const start = performance.now();
    const id = window.setInterval(() => {
      setMs(Math.round(performance.now() - start));
    }, 37);
    return () => window.clearInterval(id);
  }, []);

  return <span className="font-mono text-[11px] text-[#1E4D7B] tabular-nums">{ms}ms</span>;
}

export function ElapsedTicker({ running }: { running: boolean }) {
  if (!running) return null;
  return <ActiveElapsedTicker />;
}

export function LinearProgressRule({ active }: { active: boolean }) {
  if (!active) return <div className="h-[2px] w-full bg-transparent" />;
  return (
    <div className="relative h-[2px] w-full overflow-hidden bg-[#DFE2DC]">
      <div className="animate-caliper-sweep absolute inset-y-0 left-0 w-1/4 bg-[#1E4D7B]" />
    </div>
  );
}

export function SkeletalLines({ count = 5 }: { count?: number }) {
  const widths = ["w-4/5", "w-3/5", "w-11/12", "w-2/3", "w-5/6", "w-1/2"];
  return (
    <div className="space-y-2 py-2" aria-busy="true">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className={clsx("animate-skeleton h-3 bg-[#DFE2DC]", widths[i % widths.length])}
        />
      ))}
    </div>
  );
}
