import { Play, Terminal } from "lucide-react";
import { useMemo, useState } from "react";
import { ENDPOINTS } from "@tracker/core/endpoints";
import { Btn, Card, Chip, CopyBtn, Input, PageHead, Segmented } from "../components/ui";
import { apiBase } from "../lib/api";
import { cn } from "../lib/utils";

type Lang = "curl" | "fetch" | "python";

export default function Api() {
  const [index, setIndex] = useState(1);
  const endpoint = ENDPOINTS[index];
  const [path, setPath] = useState(ENDPOINTS[1].example);
  const [lang, setLang] = useState<Lang>("curl");
  const [output, setOutput] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [image, setImage] = useState<string>();
  const base = apiBase();
  const body = endpoint.method === "POST" ? (endpoint.path.endsWith("batch") ? '["8.8.8.8","1.1.1.1"]' : '{"raw":"Received: from mail.example.com ([203.0.113.9]) by mx.example.net"}') : undefined;

  const snippet = useMemo(() => {
    const url = `${base}${path}`;
    if (lang === "curl") return body ? `curl -X POST ${url} \\\n  -H 'content-type: application/json' \\\n  -d '${body}'` : `curl ${url}`;
    if (lang === "fetch") return body ? `const res = await fetch("${url}", {\n  method: "POST",\n  headers: { "content-type": "application/json" },\n  body: JSON.stringify(${body}),\n});\nconsole.log(await res.json());` : `const res = await fetch("${url}");\nconsole.log(await res.json());`;
    return body ? `import requests\n\nres = requests.post("${url}", json=${body})\nprint(res.json())` : `import requests\n\nprint(requests.get("${url}").json())`;
  }, [base, path, lang, body]);

  const send = async () => {
    setBusy(true);
    setImage(undefined);
    try {
      if (/\.png(\?|$)/.test(path)) {
        setImage(path);
        setOutput(undefined);
      } else if (endpoint.stream) {
        setOutput("Streaming endpoints are consumed with EventSource. Open the URL in a terminal with curl -N.");
      } else {
        const res = await fetch(path, body ? { method: "POST", headers: { "content-type": "application/json" }, body } : undefined);
        const text = await res.text();
        setOutput(`HTTP ${res.status}\n\n${text.length > 6000 ? `${text.slice(0, 6000)}\n…` : (() => { try { return JSON.stringify(JSON.parse(text), null, 2); } catch { return text; } })()}`);
      }
    } catch (error) {
      setOutput((error as Error).message);
    }
    setBusy(false);
  };

  return (
    <div>
      <PageHead title="API" sub="Everything the interface does is available over plain HTTP. No key needed. JSON everywhere, with plain-text shortcuts for scripts." />
      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-2" pad={false}>
          <ul className="max-h-[640px] overflow-y-auto p-2">
            {ENDPOINTS.map((e, i) => (
              <li key={e.path}>
                <button type="button" onClick={() => { setIndex(i); setPath(e.example); setOutput(undefined); setImage(undefined); }} className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition hover:bg-card2", i === index && "bg-card2")}>
                  <Chip tone={e.method === "POST" ? "warn" : "neutral"} className="w-14 justify-center font-mono text-[10px]">{e.method}</Chip>
                  <span className="min-w-0 truncate font-mono text-[12.5px]">{e.path}</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
        <div className="space-y-4 lg:col-span-3">
          <Card icon={Terminal} title={endpoint.method + " " + endpoint.path}>
            <p className="text-[15px]">{endpoint.summary}</p>
            {endpoint.params && (
              <ul className="mt-4 divide-y divide-line text-sm">
                {endpoint.params.map((p) => (
                  <li key={p.name} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2">
                    <code className="font-mono text-[13px]">{p.name}</code>
                    <Chip className="text-[10px]">{p.in}</Chip>
                    {p.required && <Chip tone="warn" className="text-[10px]">required</Chip>}
                    <span className="text-muted">{p.description}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Try it" action={<Segmented id="snip" value={lang} onChange={setLang} options={[{ value: "curl", label: "curl" }, { value: "fetch", label: "fetch" }, { value: "python", label: "python" }]} />}>
            <div className="flex gap-2">
              <Input value={path} onChange={(e) => setPath(e.target.value)} className="font-mono text-[13px]" />
              <Btn variant="solid" icon={Play} disabled={busy} onClick={send}>Send</Btn>
            </div>
            <div className="relative mt-4">
              <pre className="overflow-x-auto rounded-xl border border-line bg-card p-4 pr-12 font-mono text-xs leading-relaxed">{snippet}</pre>
              <CopyBtn text={snippet} className="absolute right-2 top-2" />
            </div>
            {image && <img src={image} alt="" className="mt-4 w-full rounded-xl border border-line" />}
            {output && <pre className="mt-4 max-h-96 overflow-auto rounded-xl border border-line bg-card p-4 font-mono text-xs leading-relaxed">{output}</pre>}
          </Card>
        </div>
      </div>
    </div>
  );
}
