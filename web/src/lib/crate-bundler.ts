import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { getKernelDir } from "./kernel-store";

const execFileAsync = promisify(execFile);

export async function createCrateArchiveBuffer(kernelId: string): Promise<Buffer> {
  const kernelDir = getKernelDir(kernelId);
  const parentDir = path.dirname(kernelDir);
  const tmpFile = path.join(os.tmpdir(), `caliper-${kernelId}-${Date.now()}.tar.gz`);
  try {
    await execFileAsync(
      "tar",
      [
        "-czf",
        tmpFile,
        "--exclude=meta.json",
        "--exclude=.antt-cache",
        "-C",
        parentDir,
        kernelId,
      ],
      { timeout: 15_000 }
    );
    return fs.readFileSync(tmpFile);
  } finally {
    if (fs.existsSync(tmpFile)) {
      fs.rmSync(tmpFile, { force: true });
    }
  }
}
