import { useEffect, useState } from "react";
import { getSidecarStatus, readClaudeSettings } from "@/lib/tauri-api";
import { FlowDiagram } from "@/components/flow/FlowDiagram";
import { PROVIDERS } from "@/data/providers";
import { cn } from "@/lib/utils";

export function StatusPanel({ refreshKey }: { refreshKey: number }) {
  const [proxyState, setProxyState] = useState<string>("stopped");
  const [proxyPort, setProxyPort] = useState<number | null>(null);
  const [currentBaseUrl, setCurrentBaseUrl] = useState<string>("");
  const [currentModel, setCurrentModel] = useState<string>("");

  useEffect(() => {
    async function load() {
      try {
        const status = await getSidecarStatus();
        setProxyState(status.state);
        if (status.state === "running" && status.data?.port) {
          setProxyPort(status.data.port);
        }
      } catch {
        // Tauri not available in dev mode
      }

      try {
        const settings = (await readClaudeSettings()) as {
          env?: Record<string, string>;
        };
        if (settings.env) {
          setCurrentBaseUrl(settings.env.ANTHROPIC_BASE_URL || "");
          setCurrentModel(settings.env.ANTHROPIC_MODEL || "");
        }
      } catch {
        // ignore
      }
    }
    load();
  }, [refreshKey]);

  const isRunning = proxyState === "running";

  // Determine the current provider from the endpoint
  const isDirectEndpoint = currentBaseUrl && !currentBaseUrl.includes("127.0.0.1");
  const activeProvider = (() => {
    if (!currentBaseUrl && !currentModel) return null;
    if (isDirectEndpoint) {
      // Direct mode — find provider matching the base URL
      return (
        PROVIDERS.find((p) => p.api_base === currentBaseUrl) ||
        PROVIDERS.find((p) => p.id === "anthropic")
      );
    }
    // Proxy mode — try to detect from model name
    return null;
  })();

  const providerName = activeProvider?.name || "";
  const providerColor = activeProvider?.color || "oklch(0.55 0.08 155)";

  return (
    <div className="space-y-3 animate-fade-in-up">
      {/* Flow Diagram */}
      <FlowDiagram
        proxyRunning={isRunning}
        proxyPort={proxyPort}
        providerName={providerName}
        providerColor={providerColor}
        modelName={currentModel}
        endpoint={currentBaseUrl}
        isDirect={!!isDirectEndpoint}
      />

      {/* Status bar */}
      <div className="flex items-center gap-4 px-1">
        {/* Proxy status */}
        <div className="flex items-center gap-2">
          <div className="relative">
            <div
              className={cn(
                "w-2 h-2 rounded-full transition-colors",
                isRunning
                  ? "bg-[var(--led-green)]"
                  : "bg-muted-foreground/40"
              )}
              style={isRunning ? { boxShadow: "0 0 6px var(--led-green-glow)" } : undefined}
            />
            {isRunning && (
              <div className="absolute inset-0 w-2 h-2 rounded-full bg-[var(--led-green)] animate-ping opacity-30" />
            )}
          </div>
          <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/70">
            Proxy
          </span>
          <span
            className={cn(
              "text-[10px] font-mono font-medium px-1.5 py-0.5 rounded border",
              isRunning
                ? "text-[var(--led-green)] border-[var(--led-green)]/30 bg-[var(--led-green)]/5"
                : "text-muted-foreground/40 border-border/30 bg-muted/30"
            )}
          >
            {isRunning ? `:${proxyPort}` : "OFF"}
          </span>
        </div>

        <div className="h-3 w-px bg-border/30" />

        {/* Model */}
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50">
            Model
          </span>
          <span className="font-mono text-[11px] text-foreground/85">
            {currentModel || "—"}
          </span>
        </div>

        <div className="h-3 w-px bg-border/30" />

        {/* Endpoint */}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50 shrink-0">
            Endpoint
          </span>
          <span className="font-mono text-[11px] text-foreground/70 truncate">
            {currentBaseUrl || "—"}
          </span>
        </div>
      </div>
    </div>
  );
}
