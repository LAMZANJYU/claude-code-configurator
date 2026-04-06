export interface ClaudeSettings {
  env: Record<string, string>;
  model?: string;
  [key: string]: unknown;
}

export type SidecarStatus =
  | { state: 'stopped' }
  | { state: 'starting' }
  | { state: 'running'; data: { port: number } }
  | { state: 'error'; data: { message: string } };
