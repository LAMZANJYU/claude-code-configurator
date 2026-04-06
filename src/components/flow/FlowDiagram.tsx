import { cn } from "@/lib/utils";

interface FlowDiagramProps {
  /** Whether the LiteLLM proxy is running */
  proxyRunning: boolean;
  /** Proxy port, if running */
  proxyPort: number | null;
  /** Currently configured provider name */
  providerName: string;
  /** Provider color for accent */
  providerColor: string;
  /** Current model name */
  modelName: string;
  /** Current endpoint URL */
  endpoint: string;
  /** Whether provider is direct (no proxy needed) */
  isDirect: boolean;
}

export function FlowDiagram({
  proxyRunning,
  proxyPort,
  providerName,
  providerColor,
  modelName,
  endpoint,
  isDirect,
}: FlowDiagramProps) {
  // In direct mode, we only show 2 nodes: Claude Code → Provider
  // In proxy mode, we show 3 nodes: Claude Code → Proxy → Provider
  const showProxy = !isDirect;

  return (
    <div className="relative w-full overflow-hidden rounded-xl chip-panel animate-fade-in-up">
      {/* PCB grid overlay */}
      <div className="absolute inset-0 opacity-30 pointer-events-none">
        <svg width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern id="pcb-grid" width="20" height="20" patternUnits="userSpaceOnUse">
              <path
                d="M 20 0 L 0 0 0 20"
                fill="none"
                stroke="oklch(0.18 0.03 155)"
                strokeWidth="0.5"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#pcb-grid)" />
        </svg>
      </div>

      {/* Main SVG flow */}
      <div className="relative z-10 p-6">
        <div className="flex items-center justify-between mb-3">
          <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/75">
            Signal Path
          </span>
          <span className="text-[10px] font-mono text-muted-foreground/60">
            {modelName || "No model selected"}
          </span>
        </div>

        <svg
          viewBox="0 0 600 120"
          className="w-full h-auto"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            {/* Glow filters */}
            <filter id="glow-green" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter id="glow-trace" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter id="glow-provider" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>

            {/* Copper trace gradient */}
            <linearGradient id="trace-gradient" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="oklch(0.65 0.12 45)" />
              <stop offset="50%" stopColor="oklch(0.72 0.14 45)" />
              <stop offset="100%" stopColor="oklch(0.65 0.12 45)" />
            </linearGradient>

            {/* Animated data flow gradient */}
            <linearGradient id="data-flow-grad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="oklch(0.78 0.14 45 / 0%)" />
              <stop offset="30%" stopColor="oklch(0.78 0.14 45)" />
              <stop offset="70%" stopColor="oklch(0.78 0.14 45)" />
              <stop offset="100%" stopColor="oklch(0.78 0.14 45 / 0%)" />
            </linearGradient>
          </defs>

          {showProxy ? (
            <ThreeNodeDiagram
              proxyRunning={proxyRunning}
              proxyPort={proxyPort}
              providerName={providerName}
              providerColor={providerColor}
              endpoint={endpoint}
            />
          ) : (
            <TwoNodeDiagram
              providerName={providerName}
              providerColor={providerColor}
              endpoint={endpoint}
            />
          )}
        </svg>

        {/* Bottom info strip */}
        <div className="flex items-center justify-between mt-3 pt-2 border-t border-border/20">
          <div className="flex items-center gap-4">
            <FlowStatus label="Source" value="Claude Code" active />
            <FlowStatus
              label="Proxy"
              value={showProxy ? (proxyRunning ? `:${proxyPort}` : "Standby") : "Bypass"}
              active={isDirect || proxyRunning}
            />
            <FlowStatus
              label="Target"
              value={providerName || "—"}
              active={!!providerName}
              color={providerColor}
            />
          </div>
          <span className="text-[10px] font-mono text-muted-foreground/55 truncate max-w-[200px]">
            {endpoint || "No endpoint"}
          </span>
        </div>
      </div>
    </div>
  );
}

/** 3-node layout: Claude Code → Proxy → Provider */
function ThreeNodeDiagram({
  proxyRunning,
  proxyPort,
  providerName,
  providerColor,
  endpoint,
}: {
  proxyRunning: boolean;
  proxyPort: number | null;
  providerName: string;
  providerColor: string;
  endpoint: string;
}) {
  const flowActive = proxyRunning;

  return (
    <>
      {/* === Node 1: Claude Code === */}
      <FlowNode
        x={80}
        y={60}
        label="CLAUDE CODE"
        sublabel="Client"
        active={true}
        color="oklch(0.72 0.22 155)"
        icon="terminal"
      />

      {/* === Trace 1: Claude → Proxy === */}
      <FlowTrace
        x1={130}
        y1={60}
        x2={280}
        y2={60}
        active={flowActive}
        label="Anthropic API"
      />

      {/* Via pad at junction — solder point with pulse */}
      <circle
        cx={205}
        cy={60}
        r={4}
        fill={flowActive ? "oklch(0.65 0.12 45)" : "oklch(0.18 0.02 155)"}
        stroke={flowActive ? "oklch(0.78 0.14 45)" : "oklch(0.30 0.03 45)"}
        strokeWidth={1.5}
      >
        {flowActive && (
          <animate attributeName="r" values="3.5;4.5;3.5" dur="2s" repeatCount="indefinite" />
        )}
      </circle>

      {/* === Node 2: LiteLLM Proxy === */}
      <FlowNode
        x={330}
        y={60}
        label="LITELLM PROXY"
        sublabel={proxyRunning ? `Port :${proxyPort}` : "Idle"}
        active={flowActive}
        color={flowActive ? "oklch(0.78 0.16 75)" : "oklch(0.40 0.02 155)"}
        icon="proxy"
        breathing={flowActive}
      />

      {/* === Trace 2: Proxy → Provider === */}
      <FlowTrace
        x1={380}
        y1={60}
        x2={530}
        y2={60}
        active={flowActive}
        label={endpoint ? "OpenAI API" : ""}
      />

      {/* Via pad at junction — solder point with pulse */}
      <circle
        cx={455}
        cy={60}
        r={4}
        fill={flowActive ? "oklch(0.65 0.12 45)" : "oklch(0.18 0.02 155)"}
        stroke={flowActive ? "oklch(0.78 0.14 45)" : "oklch(0.30 0.03 45)"}
        strokeWidth={1.5}
      >
        {flowActive && (
          <animate attributeName="r" values="3.5;4.5;3.5" dur="2s" repeatCount="indefinite" />
        )}
      </circle>

      {/* === Node 3: Provider === */}
      <FlowNode
        x={530}
        y={60}
        label={providerName ? providerName.toUpperCase() : "PROVIDER"}
        sublabel={endpoint ? new URL(endpoint).hostname : "—"}
        active={!!providerName}
        color={providerColor || "oklch(0.55 0.08 155)"}
        icon="cloud"
      />
    </>
  );
}

/** 2-node layout: Claude Code → Provider (direct) */
function TwoNodeDiagram({
  providerName,
  providerColor,
  endpoint,
}: {
  providerName: string;
  providerColor: string;
  endpoint: string;
}) {
  return (
    <>
      {/* === Node 1: Claude Code === */}
      <FlowNode
        x={120}
        y={60}
        label="CLAUDE CODE"
        sublabel="Client"
        active={true}
        color="oklch(0.72 0.22 155)"
        icon="terminal"
      />

      {/* === Trace: Claude → Provider === */}
      <FlowTrace
        x1={180}
        y1={60}
        x2={420}
        y2={60}
        active={!!providerName}
        label="Anthropic API (Direct)"
      />

      {/* Via pad at midpoint — solder point with pulse */}
      <circle
        cx={300}
        cy={60}
        r={4}
        fill={!!providerName ? "oklch(0.65 0.12 45)" : "oklch(0.18 0.02 155)"}
        stroke={!!providerName ? "oklch(0.78 0.14 45)" : "oklch(0.30 0.03 45)"}
        strokeWidth={1.5}
      >
        {!!providerName && (
          <animate attributeName="r" values="3.5;4.5;3.5" dur="2s" repeatCount="indefinite" />
        )}
      </circle>

      {/* === Node 2: Provider === */}
      <FlowNode
        x={480}
        y={60}
        label={providerName ? providerName.toUpperCase() : "PROVIDER"}
        sublabel={endpoint ? new URL(endpoint).hostname : "—"}
        active={!!providerName}
        color={providerColor || "oklch(0.55 0.08 155)"}
        icon="cloud"
      />
    </>
  );
}

/** Single flow node — like an IC chip on a PCB */
function FlowNode({
  x,
  y,
  label,
  sublabel,
  active,
  color,
  icon,
  breathing,
}: {
  x: number;
  y: number;
  label: string;
  sublabel: string;
  active: boolean;
  color: string;
  icon: "terminal" | "proxy" | "cloud";
  breathing?: boolean;
}) {
  const w = 90;
  const h = 48;
  const left = x - w / 2;
  const top = y - h / 2;

  return (
    <g
      className={cn(
        "transition-opacity duration-500",
        active ? "opacity-100" : "opacity-50"
      )}
    >
      {/* Chip body */}
      <rect
        x={left}
        y={top}
        width={w}
        height={h}
        rx={4}
        fill="oklch(0.10 0.015 155 / 90%)"
        stroke={active ? color : "oklch(0.22 0.02 155 / 50%)"}
        strokeWidth={active ? 1.5 : 1}
        filter={active && breathing ? "url(#glow-green)" : active ? "url(#glow-provider)" : undefined}
      />

      {/* IC pins — left side */}
      <rect x={left - 3} y={top + 8} width={3} height={4} rx={0.5}
        fill={active ? color : "oklch(0.25 0.02 155)"} />
      <rect x={left - 3} y={top + 18} width={3} height={4} rx={0.5}
        fill={active ? color : "oklch(0.25 0.02 155)"} />
      <rect x={left - 3} y={top + 28} width={3} height={4} rx={0.5}
        fill={active ? color : "oklch(0.25 0.02 155)"} />
      <rect x={left - 3} y={top + 36} width={3} height={4} rx={0.5}
        fill={active ? color : "oklch(0.25 0.02 155)"} />

      {/* IC pins — right side */}
      <rect x={left + w} y={top + 8} width={3} height={4} rx={0.5}
        fill={active ? color : "oklch(0.25 0.02 155)"} />
      <rect x={left + w} y={top + 18} width={3} height={4} rx={0.5}
        fill={active ? color : "oklch(0.25 0.02 155)"} />
      <rect x={left + w} y={top + 28} width={3} height={4} rx={0.5}
        fill={active ? color : "oklch(0.25 0.02 155)"} />
      <rect x={left + w} y={top + 36} width={3} height={4} rx={0.5}
        fill={active ? color : "oklch(0.25 0.02 155)"} />

      {/* Indicator LED — always breathing, brighter when active */}
      <circle
        cx={left + w - 8}
        cy={top + 8}
        r={2.5}
        fill={active ? color : "oklch(0.30 0.03 155)"}
        filter={active ? "url(#glow-green)" : undefined}
      >
        <animate
          attributeName="opacity"
          values={active ? "0.6;1;0.6" : "0.3;0.6;0.3"}
          dur={active ? "2s" : "4s"}
          repeatCount="indefinite"
        />
      </circle>

      {/* Icon area */}
      <text
        x={left + 10}
        y={top + 16}
        fill={active ? color : "oklch(0.35 0.02 155)"}
        fontSize="8"
        fontFamily="monospace"
      >
        {icon === "terminal" ? ">_" : icon === "proxy" ? "⇄" : "☁"}
      </text>

      {/* Label */}
      <text
        x={x}
        y={y + 2}
        textAnchor="middle"
        fill={active ? "oklch(0.92 0.005 155)" : "oklch(0.60 0.02 155)"}
        fontSize="7.5"
        fontWeight="600"
        fontFamily="monospace"
        letterSpacing="0.5"
      >
        {label}
      </text>

      {/* Sublabel */}
      <text
        x={x}
        y={y + 14}
        textAnchor="middle"
        fill={active ? "oklch(0.65 0.02 155)" : "oklch(0.45 0.02 155)"}
        fontSize="6"
        fontFamily="monospace"
      >
        {sublabel}
      </text>

      {/* Pin 1 marker */}
      <circle cx={left + 6} cy={top + 6} r={1.5} fill={active ? color : "oklch(0.20 0.02 155)"}>
        {active && (
          <animate
            attributeName="opacity"
            values="0.7;1;0.7"
            dur="3s"
            repeatCount="indefinite"
          />
        )}
      </circle>
    </g>
  );
}

/** Animated copper trace between two points */
function FlowTrace({
  x1,
  y1,
  x2,
  y2,
  active,
  label,
}: {
  x1: number;
  y1: number;
  y2: number;
  x2: number;
  active: boolean;
  label?: string;
}) {
  const midX = (x1 + x2) / 2;
  const midY = (y1 + y2) / 2;

  return (
    <g>
      {/* Base copper trace */}
      <line
        x1={x1} y1={y1} x2={x2} y2={y2}
        stroke={active ? "oklch(0.50 0.08 45 / 70%)" : "oklch(0.35 0.04 45 / 40%)"}
        strokeWidth={2}
        strokeLinecap="round"
      />

      {/* Idle breathing pulse — slow glow on the trace */}
      {!active && (
        <line
          x1={x1} y1={y1} x2={x2} y2={y2}
          stroke="oklch(0.55 0.10 45 / 15%)"
          strokeWidth={4}
          strokeLinecap="round"
        >
          <animate
            attributeName="stroke-opacity"
            values="0.05;0.25;0.05"
            dur="4s"
            repeatCount="indefinite"
          />
          <animate
            attributeName="stroke-width"
            values="3;5;3"
            dur="4s"
            repeatCount="indefinite"
          />
        </line>
      )}

      {/* Active: outer glow halo */}
      {active && (
        <line
          x1={x1} y1={y1} x2={x2} y2={y2}
          stroke="oklch(0.78 0.14 45 / 35%)"
          strokeWidth={8}
          strokeLinecap="round"
          filter="url(#glow-trace)"
        >
          <animate
            attributeName="stroke-opacity"
            values="0.2;0.5;0.2"
            dur="2s"
            repeatCount="indefinite"
          />
        </line>
      )}

      {/* Active: fast data flow particles */}
      {active && (
        <line
          x1={x1} y1={y1} x2={x2} y2={y2}
          stroke="oklch(0.82 0.16 45)"
          strokeWidth={2}
          strokeLinecap="round"
          strokeDasharray="8 4"
          filter="url(#glow-trace)"
        >
          <animate
            attributeName="stroke-dashoffset"
            from="24"
            to="0"
            dur="0.6s"
            repeatCount="indefinite"
          />
        </line>
      )}

      {/* Secondary slower pulse layer when active */}
      {active && (
        <line
          x1={x1} y1={y1} x2={x2} y2={y2}
          stroke="oklch(0.72 0.12 45 / 50%)"
          strokeWidth={1}
          strokeLinecap="round"
          strokeDasharray="16 8"
        >
          <animate
            attributeName="stroke-dashoffset"
            from="48"
            to="0"
            dur="1.2s"
            repeatCount="indefinite"
          />
        </line>
      )}

      {/* Protocol label */}
      {label && (
        <text
          x={midX}
          y={midY - 12}
          textAnchor="middle"
          fill={active ? "oklch(0.65 0.03 45)" : "oklch(0.45 0.02 155 / 60%)"}
          fontSize="5.5"
          fontFamily="monospace"
          letterSpacing="0.3"
        >
          {label}
        </text>
      )}
    </g>
  );
}

/** Status indicator in the bottom strip */
function FlowStatus({
  label,
  value,
  active,
  color,
}: {
  label: string;
  value: string;
  active: boolean;
  color?: string;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <div
        className={cn(
          "w-1.5 h-1.5 rounded-full transition-colors",
          active ? (color ? "" : "bg-[oklch(0.72_0.22_155)]") : "bg-muted-foreground/30"
        )}
        style={active && color ? { backgroundColor: color } : undefined}
      />
      <span className="text-[10px] font-mono text-muted-foreground/70">{label}</span>
      <span className={cn(
        "text-[10px] font-mono",
        active ? "text-foreground/85" : "text-muted-foreground/55"
      )}>
        {value}
      </span>
    </div>
  );
}
