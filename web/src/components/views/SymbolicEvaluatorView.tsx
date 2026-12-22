"use client";

import { useState } from "react";
import { Play, RotateCcw } from "lucide-react";
import { ActionButton, CaliperNotch, ElapsedTicker, SkeletalLines } from "@/components/ui/CaliperPrimitives";
import type { EvaluateResult, KernelDetail } from "@/types/caliper";

interface SymbolicEvaluatorViewProps {
  kernel: KernelDetail;
  evalResult: EvaluateResult | null;
  isEvaluating: boolean;
  onEvaluate: (inputs: Record<string, number>) => void;
}

const PRESETS: Record<string, Array<{ label: string; values: Record<string, number> }>> = {
  clearing_ledger: [
    {
      label: "Nominal wire ($1,200 @ 175 bps)",
      values: { src_bal: 250000, dst_bal: 80000, fee_pool: 4500, amount: 120000, fee_bps: 175 },
    },
    {
      label: "Reserve breach (atomic rollback)",
      values: { src_bal: 50000, dst_bal: 80000, fee_pool: 4500, amount: 49500, fee_bps: 100 },
    },
    {
      label: "Zero-amount idempotency",
      values: { src_bal: 100000, dst_bal: 25000, fee_pool: 1200, amount: 0, fee_bps: 250 },
    },
  ],
  tier_pricing: [
    { label: "Tier 1 (20 seats)", values: { gross: 240000, qty: 20, rep_bps: 800 } },
    { label: "Tier 2 (120 seats)", values: { gross: 480000, qty: 120, rep_bps: 800 } },
    { label: "Enterprise Tier 3 (400 seats)", values: { gross: 1600000, qty: 400, rep_bps: 1000 } },
  ],
  rate_limiter: [
    { label: "Admit burst (180 of 640)", values: { tokens: 640, admitted: 412, rejected: 9, cost: 180 } },
    { label: "Reject over-quota (400 of 220)", values: { tokens: 220, admitted: 412, rejected: 9, cost: 400 } },
    { label: "Zero-cost health probe", values: { tokens: 0, admitted: 412, rejected: 9, cost: 0 } },
  ],
  rbac_gate: [
    {
      label: "Authorized same-tenant",
      values: { actor_tenant: 401, res_tenant: 401, actor_level: 4, req_level: 3, revoked: 0 },
    },
    {
      label: "Cross-tenant attempt",
      values: { actor_tenant: 401, res_tenant: 809, actor_level: 5, req_level: 2, revoked: 0 },
    },
    {
      label: "Revoked credential",
      values: { actor_tenant: 401, res_tenant: 401, actor_level: 5, req_level: 2, revoked: 1 },
    },
  ],
  equity_waterfall: [
    { label: "Pre-cliff (month 8)", values: { grant: 120000, elapsed: 8, pool: 18500, senior_pref: 12000 } },
    { label: "Mid-vest (month 30)", values: { grant: 120000, elapsed: 30, pool: 18500, senior_pref: 12000 } },
    { label: "Under-water exit pool", values: { grant: 120000, elapsed: 48, pool: 9000, senior_pref: 12000 } },
  ],
};

export function SymbolicEvaluatorView({
  kernel,
  evalResult,
  isEvaluating,
  onEvaluate,
}: SymbolicEvaluatorViewProps) {
  const [values, setValues] = useState<Record<string, number>>(() =>
    Object.fromEntries(kernel.evaluator.inputs.map((inp) => [inp.key, inp.defaultValue]))
  );

  const presets = PRESETS[kernel.id] ?? [];

  function resetDefaults() {
    setValues(
      Object.fromEntries(kernel.evaluator.inputs.map((inp) => [inp.key, inp.defaultValue]))
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#C7CDC5] pb-3">
        <div className="flex items-center gap-3">
          <h2 className="text-[14px] font-semibold tracking-[-0.015em] text-[#161A1D]">
            Symbolic evaluator (antt nf)
          </h2>
          {isEvaluating ? (
            <span className="flex items-center gap-2">
              <CaliperNotch status="running" label="Reducing" />
              <ElapsedTicker running={true} />
            </span>
          ) : evalResult ? (
            <CaliperNotch
              status={evalResult.exitCode === 0 ? "accepted" : "error"}
              label={evalResult.exitCode === 0 ? "Normal form" : "Failed"}
              exitCode={evalResult.exitCode}
            />
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <ActionButton type="button" variant="secondary" onClick={resetDefaults}>
            <RotateCcw className="h-3 w-3" />
            <span>Defaults</span>
          </ActionButton>
          <ActionButton
            type="button"
            variant="primary"
            onClick={() => onEvaluate(values)}
            disabled={isEvaluating}
          >
            <Play className="h-3 w-3 fill-current" />
            <span>{isEvaluating ? "Reducing" : "Reduce in AnTT"}</span>
          </ActionButton>
        </div>
      </div>

      {/* Scenario preset strip */}
      {presets.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="font-mono text-[11px] text-[#525B62]">Scenarios:</span>
          {presets.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setValues(p.values);
                onEvaluate(p.values);
              }}
              className="h-6 cursor-pointer rounded-[2px] border border-[#C7CDC5] bg-[#F5F6F3] px-2 font-mono text-[11px] text-[#3A4248] transition-colors hover:border-[#1E4D7B] hover:text-[#1E4D7B]"
            >
              {p.label}
            </button>
          ))}
        </div>
      )}

      {/* Split panel: Inputs (left) | Kernel Normal Form Output (right) */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="border border-[#C7CDC5] bg-[#F5F6F3] lg:col-span-5">
          <div className="border-b border-[#C7CDC5] bg-[#EAECE8] px-3 py-2 text-[11px] font-semibold text-[#3A4248]">
            Symbolic term inputs
          </div>
          <div className="divide-y divide-[#EAECE8]">
            {kernel.evaluator.inputs.map((inp) => {
              const current = values[inp.key] ?? inp.defaultValue;
              return (
                <div key={inp.key} className="space-y-1.5 px-3 py-2.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <label
                      htmlFor={`eval-${inp.key}`}
                      className="text-[12px] font-medium text-[#161A1D]"
                    >
                      {inp.label}
                    </label>
                    <span className="font-mono text-[10.5px] text-[#525B62]">{inp.key}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      id={`eval-${inp.key}`}
                      type="number"
                      min={inp.min}
                      max={inp.max}
                      step={inp.step}
                      value={current}
                      onChange={(e) =>
                        setValues((prev) => ({ ...prev, [inp.key]: Number(e.target.value) }))
                      }
                      className="h-7 w-full rounded-[2px] border border-[#C7CDC5] bg-[#EAECE8]/45 px-2 font-mono text-[12px] text-[#161A1D] tabular-nums focus:bg-[#F5F6F3]"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col border border-[#C7CDC5] bg-[#F5F6F3] lg:col-span-7">
          <div className="flex items-center justify-between border-b border-[#C7CDC5] bg-[#EAECE8] px-3 py-2">
            <span className="text-[11px] font-semibold text-[#3A4248]">
              AnTT kernel normal-form reduction
            </span>
            {evalResult && (
              <span className="font-mono text-[11px] text-[#525B62] tabular-nums">
                {evalResult.durationMs}ms / {evalResult.auditId}
              </span>
            )}
          </div>

          <div className="flex-1 space-y-4 p-4">
            {isEvaluating ? (
              <SkeletalLines count={6} />
            ) : evalResult ? (
              <>
                <div className="space-y-1.5">
                  <div className="font-mono text-[11px] text-[#525B62]">
                    Primary expression ({kernel.evaluator.probeType})
                  </div>
                  <pre className="overflow-x-auto border border-[#C7CDC5] bg-[#EAECE8]/60 p-2.5 font-mono text-[11.5px] text-[#3A4248]">
                    {evalResult.primaryExpr}
                  </pre>
                  <div className="border-l-[3px] border-[#1D6342] bg-[#DFECE5]/60 p-3 font-mono text-[13px] font-semibold text-[#161A1D]">
                    {evalResult.primaryNormalForm || "(empty output)"}
                  </div>
                </div>

                <div className="space-y-1.5 border-t border-[#C7CDC5] pt-3">
                  <div className="font-mono text-[11px] text-[#525B62]">
                    Invariant projection (ℕ)
                  </div>
                  <pre className="overflow-x-auto border border-[#C7CDC5] bg-[#EAECE8]/60 p-2.5 font-mono text-[11px] text-[#3A4248]">
                    {evalResult.secondaryExpr}
                  </pre>
                  <div className="border-l-[3px] border-[#1E4D7B] bg-[#DCE6F0]/60 p-3 font-mono text-[13px] font-semibold text-[#1E4D7B] tabular-nums">
                    {evalResult.secondaryNormalForm || "(empty output)"}
                  </div>
                </div>

                {evalResult.stderr && (
                  <pre className="border-t border-[#C7CDC5] pt-2 font-mono text-[10.5px] whitespace-pre-wrap text-[#525B62]">
                    {evalResult.stderr}
                  </pre>
                )}
              </>
            ) : (
              <div className="py-10 text-center">
                <div className="font-mono text-[12px] text-[#3A4248]">
                  Run <span className="font-semibold text-[#1E4D7B]">Reduce in AnTT</span> or pick a
                  scenario above to compute exact kernel normal forms.
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
