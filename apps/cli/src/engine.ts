import { configFromEnv, createEngine, defaultDataDir, type Engine, type EngineConfig } from "@tracker/core";
import { loadConfig } from "./config";

export function buildConfig(overrides: EngineConfig = {}): EngineConfig {
  const saved = loadConfig();
  return configFromEnv(process.env, {
    dataDir: defaultDataDir(),
    feeds: saved.feeds ?? "cache",
    keys: saved.keys,
    ...overrides,
  });
}

export function makeEngine(overrides: EngineConfig = {}): Engine {
  return createEngine(buildConfig(overrides));
}
