import { c } from "./colors";

const FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

export interface Spinner {
  text(value: string): void;
  stop(): void;
}

export function spinner(label: string, enabled: boolean): Spinner {
  if (!enabled || !process.stderr.isTTY) return { text: () => undefined, stop: () => undefined };
  let text = label;
  let i = 0;
  const draw = () => process.stderr.write(`\r\u001b[2K${c.cyan(FRAMES[i++ % FRAMES.length])} ${c.dim(text)}`);
  draw();
  const timer = setInterval(draw, 80);
  return {
    text: (value) => {
      text = value;
    },
    stop: () => {
      clearInterval(timer);
      process.stderr.write("\r\u001b[2K");
    },
  };
}
