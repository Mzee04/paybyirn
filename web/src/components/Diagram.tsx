"use client";
import { useEffect, useId, useState } from "react";

export function Diagram({ source, label }: { source: string; label: string }) {
  const id = "diagram" + useId().replace(/[^a-z0-9]/gi, "");
  const [svg, setSvg] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let ignore = false;
    void import("mermaid").then(async ({ default: mermaid }) => {
      mermaid.initialize({
        startOnLoad: false, securityLevel: "strict", theme: "base",
        themeVariables: { primaryColor: "#ecf2e7", primaryTextColor: "#102015", lineColor: "#426052", fontFamily: "system-ui" },
      });
      const { svg } = await mermaid.render(id, source);
      if (!ignore) setSvg(svg);
    }).catch(() => { if (!ignore) setFailed(true); });
    return () => { ignore = true; };
  }, [id, source]);
  if (failed) return <pre>{source}</pre>;
  return svg ? <div className="diagram" role="img" aria-label={label} dangerouslySetInnerHTML={{ __html: svg }} /> : <p className="fine muted">Loading diagram…</p>;
}
