/** Runs render.py in Blender. */
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";

const MAC_APP = "/Applications/Blender.app/Contents/MacOS/Blender";
const command = process.env.BLENDER ?? (process.platform === "darwin" ? MAC_APP : "blender");

export async function blender(job: { dir: string; [key: string]: unknown }): Promise<void> {
  const file = path.join(job.dir, "job.json");
  writeFileSync(file, JSON.stringify(job));
  const script = path.join(__dirname, "render.py");
  for (let attempt = 1; ; attempt++) {
    const { code, log } = await start([
      "-b",
      "--factory-startup",
      "--python-exit-code",
      "1",
      "-P",
      script,
      "--",
      file,
    ]);
    if (code === 0) return;
    // No exit code means it was killed: the GPU driver gives up now and then on a busy machine.
    if (code !== null || attempt === 3) throw new Error(`Blender failed\n${log.slice(-3000)}`);
  }
}

function start(args: string[]): Promise<{ code: number | null; log: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args);
    let log = "";
    child.stdout.on("data", (chunk) => (log += chunk));
    child.stderr.on("data", (chunk) => (log += chunk));
    child.on("error", (err) => reject(new Error(`Blender did not start (${command}): ${err.message}`)));
    child.on("close", (code) => resolve({ code, log }));
  });
}
