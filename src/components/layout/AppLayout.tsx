interface AppLayoutProps {
  children: React.ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  return (
    <div className="flex flex-col h-screen bg-background circuit-bg">
      {/* Title bar — PCB silkscreen style */}
      <div
        className="relative z-10 flex items-center h-11 px-5 border-b border-border/50 bg-background/80 backdrop-blur-sm"
        data-tauri-drag-region
      >
        <div className="flex items-center gap-2.5" data-tauri-drag-region>
          {/* LED indicators */}
          <div className="flex gap-1.5 items-center">
            <div className="w-2 h-2 rounded-full bg-[var(--led-green)] shadow-[0_0_6px_var(--led-green-glow)]" />
            <div className="w-2 h-2 rounded-full bg-[var(--led-amber)] opacity-60 shadow-[0_0_4px_var(--led-amber-glow)]" />
            <div className="w-2 h-2 rounded-full bg-[var(--pcb-green)] opacity-40" />
          </div>
          <div className="w-px h-3 bg-border/30" />
          <span className="text-[10px] font-mono font-medium tracking-[0.2em] text-[var(--silkscreen)]/70">
            CLAUDE CODE CONFIGURATOR
          </span>
        </div>

        {/* Right side: board revision */}
        <div className="ml-auto flex items-center gap-2">
          <span className="text-[9px] font-mono text-muted-foreground/50 tracking-wider">
            REV 2.0
          </span>
        </div>
      </div>

      {/* Main content */}
      <div className="relative z-10 flex-1 overflow-auto px-6 py-5">
        {children}
      </div>
    </div>
  );
}
