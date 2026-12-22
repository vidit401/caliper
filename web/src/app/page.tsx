import { CaliperConsole } from "@/components/CaliperConsole";
import { getToolchainInfo } from "@/lib/antt-runner";
import { readAuditLedger } from "@/lib/audit-store";
import { getKernelDetail, listKernelSummaries } from "@/lib/kernel-store";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [kernels, toolchain, auditEntries] = await Promise.all([
    Promise.resolve(listKernelSummaries()),
    getToolchainInfo(),
    Promise.resolve(readAuditLedger()),
  ]);

  const initialKernel = kernels.length > 0 ? getKernelDetail(kernels[0].id) : null;

  return (
    <CaliperConsole
      initialKernels={kernels}
      initialToolchain={toolchain}
      initialKernel={initialKernel}
      initialAudit={auditEntries}
    />
  );
}
