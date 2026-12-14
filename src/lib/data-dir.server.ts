// Server-only helper for locating the runtime data directory.
// Supports DATA_DIR or Render's built-in RENDER_DISK_PATH so attaching a persistent
// disk preserves all runtime JSON files and uploads across code pushes/redeploys.
import path from "node:path";

export function dataDir(): string {
  const configured = process.env["DATA_DIR"]?.trim() || process.env["RENDER_DISK_PATH"]?.trim();
  return configured || path.join(process.cwd(), "data");
}

export function dataPath(...segments: string[]): string {
  return path.join(dataDir(), ...segments);
}
