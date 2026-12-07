import fs from "node:fs";
import path from "node:path";
import { ensureDir } from "./paths.js";

export function writeAtomic(file: string, contents: string): void {
  ensureDir(path.dirname(file));
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, contents, "utf8");
  fs.renameSync(tmp, file);
}

export function withFileLock<T>(lockPath: string, fn: () => T): T {
  let fd: number | null = null;
  try {
    fd = fs.openSync(lockPath, "wx");
    return fn();
  } finally {
    if (fd !== null) {
      fs.closeSync(fd);
      try {
        fs.unlinkSync(lockPath);
      } catch {
        // ignore
      }
    }
  }
}
