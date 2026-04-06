import { useState, useRef, useEffect } from "react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { PROVIDERS } from "@/data/providers";
import {
  applyProviderConfig,
  stopSidecar,
  listProfiles,
  saveProfile,
  deleteProfile,
  applyProfile,
} from "@/lib/tauri-api";
import type { Profile } from "@/lib/tauri-api";
import type { ApplyConfigRequest } from "@/types/provider";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  ChevronDown,
  Zap,
  Globe,
  Server,
  Power,
  Bookmark,
  Trash2,
  Play,
} from "lucide-react";

const PROVIDER_ICONS: Record<string, React.ReactNode> = {
  anthropic: <Zap className="size-4" />,
  openai: <Globe className="size-4" />,
  deepseek: <Globe className="size-4" />,
  google: <Globe className="size-4" />,
  openrouter: <Server className="size-4" />,
  ollama: <Server className="size-4" />,
  volcengine: <Globe className="size-4" />,
  siliconflow: <Globe className="size-4" />,
  settings: <Server className="size-4" />,
};

export function ProviderSelector({ onApplied }: { onApplied: () => void }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState("");
  const [customBase, setCustomBase] = useState("");
  const [loading, setLoading] = useState(false);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [profileName, setProfileName] = useState("");
  const [showSaveInput, setShowSaveInput] = useState(false);

  const provider = PROVIDERS.find((p) => p.id === selected);

  // Load profiles on mount
  useEffect(() => {
    loadProfiles();
  }, []);

  async function loadProfiles() {
    try {
      const list = await listProfiles();
      setProfiles(list);
    } catch {
      // Tauri not available
    }
  }

  async function handleApply() {
    if (!provider) return;
    if (provider.requires_api_key && !apiKey) {
      toast.error("API Key is required");
      return;
    }
    if (!model) {
      toast.error("Please select a model");
      return;
    }

    setLoading(true);
    try {
      const request: ApplyConfigRequest = {
        provider_id: provider.id,
        api_key: apiKey || undefined,
        model,
        custom_api_base: customBase || provider.api_base || undefined,
        extra_params: {},
      };

      const result = await applyProviderConfig(request);
      toast.success(result);
      onApplied();
    } catch (e) {
      toast.error(`Failed: ${e}`);
    } finally {
      setLoading(false);
    }
  }

  async function handleStop() {
    try {
      await stopSidecar();
      toast.success("Proxy stopped");
      onApplied();
    } catch (e) {
      toast.error(`Failed to stop: ${e}`);
    }
  }

  async function handleSaveProfile() {
    if (!profileName.trim()) {
      toast.error("Please enter a profile name");
      return;
    }
    if (!provider) return;

    try {
      await saveProfile({
        name: profileName.trim(),
        provider_id: provider.id,
        api_key: apiKey || undefined,
        model,
        custom_api_base: customBase || provider.api_base || undefined,
      });
      toast.success(`Profile "${profileName}" saved`);
      setShowSaveInput(false);
      setProfileName("");
      loadProfiles();
    } catch (e) {
      toast.error(`Failed to save: ${e}`);
    }
  }

  async function handleApplyProfile(p: Profile) {
    setLoading(true);
    try {
      const result = await applyProfile(p.name);
      toast.success(result);
      setSelected(p.provider_id);
      setModel(p.model);
      setApiKey(p.api_key || "");
      setCustomBase(p.custom_api_base || "");
      onApplied();
    } catch (e) {
      toast.error(`Failed: ${e}`);
    } finally {
      setLoading(false);
    }
  }

  async function handleDeleteProfile(name: string) {
    try {
      await deleteProfile(name);
      toast.success(`Profile "${name}" deleted`);
      loadProfiles();
    } catch (e) {
      toast.error(`Failed to delete: ${e}`);
    }
  }

  return (
    <div className="space-y-5">
      {/* Saved Profiles — IC pin headers */}
      {profiles.length > 0 && (
        <div>
          <h2 className="text-[10px] font-mono uppercase tracking-[0.2em] text-[var(--silkscreen)]/60 mb-3 flex items-center gap-2">
            <span className="w-4 h-px bg-[var(--trace)]" />
            Saved Profiles
            <span className="flex-1 h-px bg-border/30" />
          </h2>
          <div className="flex flex-wrap gap-2">
            {profiles.map((p) => {
              const pvd = PROVIDERS.find((pr) => pr.id === p.provider_id);
              return (
                <div
                  key={p.name}
                  className="group flex items-center gap-1.5 rounded-md border border-border/40 bg-[var(--pcb-green)]/50 px-3 py-2 transition-all hover:border-[var(--trace)]/60 hover:bg-[var(--pcb-green)]/70"
                >
                  {/* Colored pin indicator */}
                  <div
                    className="w-1 h-3 rounded-full"
                    style={{ backgroundColor: pvd?.color || "var(--trace)" }}
                  />
                  <button
                    onClick={() => handleApplyProfile(p)}
                    disabled={loading}
                    className="flex items-center gap-2 text-left disabled:opacity-50"
                  >
                    <span className="text-xs font-medium text-[var(--silkscreen)]/90">
                      {p.name}
                    </span>
                    <span className="text-[10px] font-mono text-muted-foreground/60">
                      {p.model}
                    </span>
                  </button>
                  <button
                    onClick={() => handleDeleteProfile(p.name)}
                    className="ml-1 text-muted-foreground/40 hover:text-[var(--destructive)] transition-colors p-0.5 opacity-0 group-hover:opacity-100"
                    title="Delete profile"
                  >
                    <Trash2 className="size-3" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Provider Grid — PCB component pads */}
      <div>
        <h2 className="text-[10px] font-mono uppercase tracking-[0.2em] text-[var(--silkscreen)]/60 mb-3 flex items-center gap-2">
          <span className="w-4 h-px bg-[var(--trace)]" />
          Provider
          <span className="flex-1 h-px bg-border/30" />
        </h2>
        <div className="grid grid-cols-3 gap-2">
          {PROVIDERS.map((p, i) => {
            const isActive = selected === p.id;
            return (
              <button
                key={p.id}
                onClick={() => {
                  setSelected(p.id);
                  setModel("");
                  setApiKey("");
                  setCustomBase("");
                }}
                className={cn(
                  "provider-trace animate-fade-in-up",
                  `stagger-${Math.min(i + 1, 9)}`,
                  "group relative text-left rounded-md px-3 py-2.5 transition-all duration-200",
                  "border",
                  isActive
                    ? "border-[var(--trace)]/60 bg-[var(--pcb-green)]/70"
                    : "border-border/35 bg-[var(--pcb-green)]/30 hover:border-[var(--trace)]/40 hover:bg-[var(--pcb-green)]/50"
                )}
              >
                <div className="flex items-center gap-2.5">
                  {/* Component pad icon */}
                  <div
                    className={cn(
                      "flex items-center justify-center w-6 h-6 rounded transition-all",
                      isActive
                        ? "bg-[var(--trace)]/15 text-[var(--trace-bright)]"
                        : "bg-[var(--pcb-dark)] text-muted-foreground/70 group-hover:text-[var(--trace)]"
                    )}
                  >
                    {PROVIDER_ICONS[p.icon] || <Server className="size-3.5" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className={cn(
                      "text-xs font-medium leading-tight",
                      isActive ? "text-[var(--silkscreen)]/90" : "text-[var(--silkscreen)]/65"
                    )}>
                      {p.name}
                    </div>
                    <div className="text-[10px] text-muted-foreground/60 leading-tight mt-0.5">
                      {p.requires_proxy ? "Via Proxy" : "Direct"}
                    </div>
                  </div>
                  {/* LED active indicator */}
                  {isActive && (
                    <div
                      className="w-1.5 h-1.5 rounded-full bg-[var(--led-green)] animate-breathe"
                      style={{ boxShadow: "0 0 6px var(--led-green-glow)" }}
                    />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Configuration Panel — IC chip detail */}
      {provider && (
        <div className="animate-fade-in-up chip-panel rounded-lg overflow-hidden">
          {/* Panel Header */}
          <div className="px-4 py-3 border-b border-border/20 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div
                className="flex items-center justify-center w-7 h-7 rounded-md"
                style={{ background: `${provider.color}15`, color: provider.color }}
              >
                {PROVIDER_ICONS[provider.icon] || <Server className="size-4" />}
              </div>
              <div>
                <h3 className="text-xs font-semibold text-[var(--silkscreen)]/90">
                  Configure {provider.name}
                </h3>
                <p className="text-[10px] text-muted-foreground/60 mt-0.5">
                  {provider.description}
                </p>
              </div>
            </div>
            {provider.requires_proxy ? (
              <Badge
                variant="outline"
                className="text-[9px] font-mono border-[var(--led-amber)]/30 text-[var(--led-amber)]/70 bg-[var(--led-amber)]/5"
              >
                VIA PROXY
              </Badge>
            ) : (
              <Badge
                variant="outline"
                className="text-[9px] font-mono border-[var(--led-green)]/30 text-[var(--led-green)]/70 bg-[var(--led-green)]/5"
              >
                DIRECT
              </Badge>
            )}
          </div>

          {/* Form Fields */}
          <div className="p-4 space-y-3.5">
            {/* Custom API Base */}
            {(provider.protocol === "anthropic" || provider.id === "custom") && (
              <div className="space-y-1.5">
                <Label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/75">
                  API Base URL
                </Label>
                <Input
                  placeholder={provider.api_base || "https://api.example.com"}
                  value={customBase}
                  onChange={(e) => setCustomBase(e.target.value)}
                  className="bg-[var(--pcb-dark)]/70 border-border/40 font-mono text-sm text-foreground/90 placeholder:text-muted-foreground/40 focus:border-[var(--trace)]/60 focus:ring-[var(--trace)]/15"
                />
              </div>
            )}

            {/* API Key */}
            {provider.requires_api_key && (
              <div className="space-y-1.5">
                <Label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/75">
                  API Key
                </Label>
                <Input
                  type="password"
                  placeholder="sk-..."
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  className="bg-[var(--pcb-dark)]/70 border-border/40 font-mono text-sm text-foreground/90 placeholder:text-muted-foreground/40 focus:border-[var(--trace)]/60 focus:ring-[var(--trace)]/15"
                />
              </div>
            )}

            {/* Model */}
            <div className="space-y-1.5">
              <Label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50">
                Model
              </Label>
              <ModelCombobox
                value={model}
                onChange={setModel}
                suggestions={provider.available_models.map((m) => ({
                  id: m.id,
                  name: m.name,
                }))}
                placeholder={
                  provider.available_models.length > 0
                    ? "Select or type a model name..."
                    : "Enter model name (e.g. gpt-4o, deepseek-chat)"
                }
              />
            </div>

            {/* Actions */}
            <div className="flex gap-2.5 pt-1">
              <Button
                onClick={handleApply}
                disabled={loading}
                className="bg-[var(--trace)] text-[var(--pcb-dark)] hover:bg-[var(--trace-bright)] font-medium text-xs h-8"
                style={{ boxShadow: loading ? "none" : "0 0 12px var(--trace-glow)" }}
              >
                {loading ? (
                  <span className="flex items-center gap-2">
                    <span className="w-3 h-3 border-2 border-current/30 border-t-current rounded-full animate-spin" />
                    Applying...
                  </span>
                ) : (
                  <>
                    <Play className="size-3 mr-1.5" />
                    Apply
                  </>
                )}
              </Button>

              {/* Save as Profile */}
              {showSaveInput ? (
                <div className="flex items-center gap-2 flex-1">
                  <Input
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleSaveProfile();
                      if (e.key === "Escape") setShowSaveInput(false);
                    }}
                    placeholder="Profile name..."
                    autoFocus
                    className="h-8 text-xs bg-[var(--pcb-dark)]/60 border-border/30 font-mono placeholder:text-muted-foreground/30 focus:border-[var(--trace)]/50"
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleSaveProfile}
                    className="border-[var(--trace)]/40 text-[var(--trace-bright)] hover:bg-[var(--trace)]/10 h-8 text-xs"
                  >
                    Save
                  </Button>
                </div>
              ) : (
                <Button
                  variant="outline"
                  onClick={() => setShowSaveInput(true)}
                  className="border-border/40 text-muted-foreground/70 hover:text-[var(--silkscreen)]/80 hover:bg-[var(--pcb-green)]/40 text-xs h-8"
                >
                  <Bookmark className="size-3 mr-1.5" />
                  Save Profile
                </Button>
              )}

              <Button
                variant="outline"
                onClick={handleStop}
                className="border-border/40 text-muted-foreground/70 hover:text-[var(--destructive)] hover:bg-[var(--destructive)]/10 text-xs h-8"
              >
                <Power className="size-3 mr-1.5" />
                Stop
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Model combobox with circuit board styling
function ModelCombobox({
  value,
  onChange,
  suggestions,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  suggestions: { id: string; name: string }[];
  placeholder: string;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const filtered = suggestions.filter(
    (s) =>
      !value ||
      s.id.toLowerCase().includes(value.toLowerCase()) ||
      s.name.toLowerCase().includes(value.toLowerCase())
  );

  return (
    <div ref={wrapRef} className="relative">
      <div className="relative">
        <Input
          value={value}
          placeholder={placeholder}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          onFocus={() => {
            if (suggestions.length > 0) setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
          }}
          className="bg-[var(--pcb-dark)]/70 border-border/40 font-mono text-sm text-foreground/90 placeholder:text-muted-foreground/40 focus:border-[var(--trace)]/60 focus:ring-[var(--trace)]/15 pr-8"
        />
        {suggestions.length > 0 && (
          <button
            type="button"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground/50 hover:text-[var(--trace)] p-0.5 transition-colors"
            onClick={() => setOpen(!open)}
            tabIndex={-1}
          >
            <ChevronDown className={cn("size-3 transition-transform duration-200", open && "rotate-180")} />
          </button>
        )}
      </div>

      {open && filtered.length > 0 && (
        <div className="absolute z-50 mt-1 w-full rounded-md border border-[var(--trace)]/20 bg-[var(--pcb-dark)] backdrop-blur-xl shadow-2xl shadow-black/50 max-h-56 overflow-auto py-1 animate-fade-in">
          {filtered.map((s) => (
            <button
              key={s.id}
              type="button"
              className={cn(
                "w-full text-left px-3 py-1.5 text-xs transition-colors",
                value === s.id
                  ? "bg-[var(--trace)]/15 text-[var(--trace-bright)]"
                  : "text-[var(--silkscreen)]/75 hover:bg-[var(--pcb-green)]/40 hover:text-[var(--silkscreen)]"
              )}
              onClick={() => {
                onChange(s.id);
                setOpen(false);
              }}
            >
              <span className="font-medium">{s.name}</span>
              <span className="ml-2 font-mono text-[10px] text-muted-foreground/50">
                {s.id}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
