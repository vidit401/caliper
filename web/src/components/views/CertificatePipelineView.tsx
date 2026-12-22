"use client";

import { useState } from "react";
import clsx from "clsx";
import { Check, Copy, Download, FileKey2 } from "lucide-react";
import { ActionButton, CaliperNotch, SkeletalLines } from "@/components/ui/CaliperPrimitives";
import { getExportUrl } from "@/lib/caliper.api";
import type { CertificateResult, KernelDetail } from "@/types/caliper";

interface CertificatePipelineViewProps {
  kernel: KernelDetail;
  certificate: CertificateResult | null;
  isLoadingCertificate: boolean;
  onLoadCertificate: (theorem: string) => void;
}

export function CertificatePipelineView({
  kernel,
  certificate,
  isLoadingCertificate,
  onLoadCertificate,
}: CertificatePipelineViewProps) {
  const [selectedTheorem, setSelectedTheorem] = useState<string>(
    kernel.clauses[0]?.theorem ?? ""
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // clipboard unavailable
    }
  }

  const dockerCmd = `tar -xzf ${kernel.id}-rattle-crate.tar.gz && cd ${kernel.id} && docker build --platform=linux/amd64 -f Dockerfile.x86_64 -t caliper-${kernel.id} .`;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#C7CDC5] pb-3">
        <div className="flex items-center gap-3">
          <h2 className="text-[14px] font-semibold tracking-[-0.015em] text-[#161A1D]">
            Standalone certificate & x86-64 pipeline
          </h2>
          {certificate && (
            <CaliperNotch
              status={certificate.exitCode === 0 ? "accepted" : "error"}
              exitCode={certificate.exitCode}
            />
          )}
        </div>

        <a
          href={getExportUrl(kernel.id)}
          className="inline-flex h-7 items-center gap-1.5 rounded-[2px] border border-[#1E4D7B] bg-[#1E4D7B] px-3 text-[12px] font-medium text-[#F5F6F3] transition-colors hover:bg-[#173D63]"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Download {kernel.crateName}.tar.gz</span>
        </a>
      </div>

      <div className="mt-4 border border-[#C7CDC5] bg-[#F5F6F3] p-3">
        <div className="mb-2 font-mono text-[11px] font-semibold text-[#3A4248]">
          Rattle compilation & verification pipeline
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              stage: "Stage 1",
              title: "Rattle surface (.rt)",
              detail: `${kernel.rtLines} lines / ${kernel.clauseCount} contracts / #[total]`,
              bar: "bg-[#1E4D7B]",
            },
            {
              stage: "Stage 2",
              title: "MIR proof obligations",
              detail: "Polonius borrow safety + requires/ensures VC lift",
              bar: "bg-[#1E4D7B]",
            },
            {
              stage: "Stage 3",
              title: "AnTT cubical kernel",
              detail: "Verified live locally via native antt binary",
              bar: "bg-[#1D6342]",
            },
            {
              stage: "Stage 4",
              title: "x86-64 Linux ELF",
              detail: "Exportable Bazel + Dockerfile.x86_64 target",
              bar: "bg-[#525B62]",
            },
          ].map((item) => (
            <div
              key={item.stage}
              className="relative border border-[#C7CDC5] bg-[#EAECE8]/55 py-2 pr-2.5 pl-3.5"
            >
              <span
                className={clsx("absolute inset-y-0 left-0 w-[3px]", item.bar)}
                aria-hidden="true"
              />
              <div className="font-mono text-[10px] text-[#525B62]">{item.stage}</div>
              <div className="mt-0.5 text-[12px] font-semibold text-[#161A1D]">{item.title}</div>
              <div className="mt-0.5 font-mono text-[10.5px] text-[#3A4248]">{item.detail}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Standalone certificate extractor */}
      <div className="mt-4 border border-[#C7CDC5] bg-[#F5F6F3]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#C7CDC5] bg-[#EAECE8] px-3 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <label
              htmlFor="cert-theorem-select"
              className="font-mono text-[11px] font-semibold text-[#3A4248]"
            >
              Theorem:
            </label>
            <select
              id="cert-theorem-select"
              value={selectedTheorem}
              onChange={(e) => setSelectedTheorem(e.target.value)}
              className="h-7 rounded-[2px] border border-[#C7CDC5] bg-[#F5F6F3] px-2 font-mono text-[11.5px] text-[#161A1D]"
            >
              {kernel.clauses.map((c) => (
                <option key={c.theorem} value={c.theorem}>
                  {c.theorem} ({c.tactic})
                </option>
              ))}
            </select>
            <ActionButton
              type="button"
              variant="primary"
              onClick={() => selectedTheorem && onLoadCertificate(selectedTheorem)}
              disabled={isLoadingCertificate || !selectedTheorem}
            >
              <FileKey2 className="h-3 w-3" />
              <span>
                {isLoadingCertificate ? "Extracting" : "Extract standalone term"}
              </span>
            </ActionButton>
          </div>

          {certificate && (
            <span className="font-mono text-[11px] text-[#525B62] tabular-nums">
              {certificate.durationMs}ms / {certificate.standaloneTerm.length.toLocaleString()} bytes
            </span>
          )}
        </div>

        <div className="p-3">
          {isLoadingCertificate ? (
            <SkeletalLines count={7} />
          ) : certificate ? (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-2 border border-[#C7CDC5] bg-[#EAECE8]/50 p-2.5 font-mono text-[11px] md:grid-cols-2">
                <div>
                  <div className="text-[10px] text-[#525B62]">SHA-256 certificate digest</div>
                  <div className="mt-0.5 flex items-center gap-2 text-[#161A1D]">
                    <span className="truncate">{certificate.sha256}</span>
                    <button
                      type="button"
                      onClick={() => copyText("sha", certificate.sha256)}
                      className="cursor-pointer text-[#1E4D7B] hover:text-[#173D63]"
                      aria-label="Copy SHA-256 digest"
                    >
                      {copiedKey === "sha" ? (
                        <Check className="h-3.5 w-3.5 text-[#1D6342]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#525B62]">Verified type signature</div>
                  <div className="mt-0.5 break-words text-[#1E4D7B]">
                    {certificate.typeSignature}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#525B62]">Source / spec provenance hashes</div>
                  <div className="mt-0.5 text-[10.5px] text-[#3A4248]">
                    rt:{certificate.rtSha256.slice(0, 12)} / antt:{certificate.anttSha256.slice(0, 12)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#525B62]">Source / spec sync at extraction</div>
                  <div className="mt-0.5">
                    <CaliperNotch status={certificate.syncStatus} />
                  </div>
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="font-mono text-[10.5px] text-[#525B62]">
                    $ antt print --no-cache --standalone src/Lib.antt {certificate.theorem}
                  </span>
                  <ActionButton
                    type="button"
                    variant="secondary"
                    onClick={() => copyText("term", certificate.standaloneTerm)}
                  >
                    {copiedKey === "term" ? (
                      <Check className="h-3 w-3 text-[#1D6342]" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    <span>{copiedKey === "term" ? "Copied" : "Copy proof term"}</span>
                  </ActionButton>
                </div>
                <pre className="max-h-[300px] overflow-auto border border-[#C7CDC5] bg-[#EAECE8]/45 p-3 font-mono text-[11px] leading-[1.5] text-[#161A1D]">
                  {certificate.standaloneTerm || certificate.stderr}
                </pre>
              </div>
            </div>
          ) : (
            <div className="py-8 text-center font-mono text-[11.5px] text-[#525B62]">
              Select a theorem above and run{" "}
              <span className="font-semibold text-[#1E4D7B]">Extract standalone term</span> to emit
              a self-contained AnTT proof certificate.
            </div>
          )}
        </div>
      </div>

      {/* x86-64 Linux Bazel verification command */}
      <div className="mt-4 border border-[#C7CDC5] bg-[#F5F6F3] p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[11px] font-semibold text-[#3A4248]">
            x86-64 Linux Bazel machine-code build command
          </span>
          <ActionButton
            type="button"
            variant="secondary"
            onClick={() => copyText("docker", dockerCmd)}
          >
            {copiedKey === "docker" ? (
              <Check className="h-3 w-3 text-[#1D6342]" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
            <span>{copiedKey === "docker" ? "Copied" : "Copy command"}</span>
          </ActionButton>
        </div>
        <pre className="mt-2 overflow-x-auto border border-[#C7CDC5] bg-[#EAECE8]/60 p-2.5 font-mono text-[11px] text-[#161A1D]">
          {dockerCmd}
        </pre>
      </div>
    </div>
  );
}
