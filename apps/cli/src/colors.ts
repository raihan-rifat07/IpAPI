import pc from "picocolors";
import type { Colors } from "picocolors/types";

export let c: Colors = pc;

export function setColor(enabled: boolean): void {
  c = pc.createColors(enabled);
}
