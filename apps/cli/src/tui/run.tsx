import { render } from "ink";
import { NAME, VERSION, type Engine } from "@tracker/core";
import { App } from "./App";

export async function runTui(engine: Engine, defaults: { strategy?: "local" | "fallback" | "merge"; lang?: string }): Promise<void> {
  process.stdout.write("\u001b[?1049h\u001b[2J\u001b[H");
  const app = render(<App engine={engine} defaults={defaults} name={NAME} version={VERSION} />, { exitOnCtrlC: false });
  try {
    await app.waitUntilExit();
  } finally {
    process.stdout.write("\u001b[?1049l");
  }
}
