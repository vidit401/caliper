"use client";

import { Bug, Play, ShieldAlert } from "lucide-react";
import { ActionButton, CaliperNotch, ElapsedTicker } from "@/components/ui/CaliperPrimitives";
import type { KernelDetail, MutationResult } from "@/types/caliper";

interface MutationRefuterViewProps {
  kernel: KernelDetail;
  mutationResults: Record<string, MutationResult>;
  runningMutationId: string | null;
  onRunMutation: (mutationId: string) => void;
  onRunAllMutations: () => void;
}

export function MutationRefuterView({
  kernel,
  mutationResults,
  runningMutationId,
  onRunMutation,
  onRunAllMutations,
}: MutationRefuterViewProps) {
  const completedForKernel = kernel.mutations
    .map((m) => mutationResults[`${kernel.id}:${m.id}`])
    .filter((r): r is MutationResult => Boolean(r));
  const caughtCount = completedForKernel.filter((r) => r.caughtByKernel).length;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#C7CDC5] pb-3">
        <div className="flex items-center gap-3">
          <h2 className="text-[14px] font-semibold tracking-[-0.015em] text-[#161A1D]">
            Adversarial fault refuter
          </h2>
          <span className="font-mono text-[11px] text-[#525B62] tabular-nums">
            {completedForKernel.length > 0
              ? `${caughtCount}/${completedForKernel.length} faults refuted by AnTT`
              : `${kernel.mutations.length} fault scenarios ready`}
          </span>
        </div>

        <ActionButton
          type="button"
          variant="primary"
          onClick={onRunAllMutations}
          disabled={runningMutationId !== null}
        >
          <Play className="h-3 w-3 fill-current" />
          <span>{runningMutationId ? "Injecting fault" : "Run all refutations"}</span>
        </ActionButton>
      </div>

      <div className="mt-4 space-y-3">
        {kernel.mutations.map((mutation) => {
          const result = mutationResults[`${kernel.id}:${mutation.id}`];
          const isRunning = runningMutationId === mutation.id;

          return (
            <article
              key={mutation.id}
              className="border border-[#C7CDC5] bg-[#F5F6F3]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#C7CDC5] bg-[#EAECE8] px-3 py-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <ShieldAlert
                    className={
                      mutation.severity === "critical"
                        ? "h-3.5 w-3.5 shrink-0 text-[#A82E26]"
                        : "h-3.5 w-3.5 shrink-0 text-[#8E5B13]"
                    }
                  />
                  <span className="font-semibold text-[#161A1D]">{mutation.name}</span>
                  <span className="font-mono text-[10.5px] text-[#525B62]">
                    target: {mutation.targetTheorem}
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  {isRunning ? (
                    <span className="flex items-center gap-2">
                      <CaliperNotch status="running" label="Sabotaging" />
                      <ElapsedTicker running={true} />
                    </span>
                  ) : result ? (
                    <span className="flex items-center gap-2.5">
                      <CaliperNotch
                        status={result.caughtByKernel ? "caught" : "escaped"}
                        label={result.caughtByKernel ? "Refuted by AnTT" : "Contract escaped"}
                        exitCode={result.exitCode}
                      />
                      <span className="font-mono text-[11px] text-[#525B62] tabular-nums">
                        {result.durationMs}ms
                      </span>
                    </span>
                  ) : (
                    <CaliperNotch status="unchecked" label="Untested" />
                  )}

                  <ActionButton
                    type="button"
                    variant="secondary"
                    onClick={() => onRunMutation(mutation.id)}
                    disabled={runningMutationId !== null}
                  >
                    <Bug className="h-3 w-3 text-[#A82E26]" />
                    <span>Inject fault</span>
                  </ActionButton>
                </div>
              </div>

              <div className="space-y-2.5 p-3">
                <p className="m-0 text-[12px] text-[#3A4248]">{mutation.description}</p>

                {/* Exact injected diff */}
                <div className="border border-[#C7CDC5] bg-[#EAECE8]/55 font-mono text-[11px]">
                  <div className="border-b border-[#C7CDC5]/70 bg-[#DFECE5]/55 px-2.5 py-1 text-[#1D6342]">
                    - {mutation.find.replaceAll("\n", " ↵ ")}
                  </div>
                  <div className="bg-[#F2DFDD]/70 px-2.5 py-1 text-[#A82E26]">
                    + {mutation.replace.replaceAll("\n", " ↵ ")}
                  </div>
                </div>

                {/* Live AnTT refusal & counterexample witness */}
                {result && (
                  <div className="border-l-[3px] border-[#A82E26] bg-[#F2DFDD]/45 p-2.5 font-mono text-[11px]">
                    <div className="mb-1 flex items-center justify-between text-[10.5px] text-[#525B62]">
                      <span>AnTT kernel diagnostic / counterexample witness</span>
                      <span>audit {result.auditId}</span>
                    </div>
                    <pre className="m-0 max-h-44 overflow-auto whitespace-pre-wrap text-[#161A1D]">
                      {(result.counterexampleLines.length > 0
                        ? result.counterexampleLines.join("\n")
                        : result.stderr || result.stdout
                      ).trim()}
                    </pre>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
