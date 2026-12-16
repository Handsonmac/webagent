export interface ProviderConfig {
  id: string;
  name: string;
  shortName: string;
  url: string;
  builtin: boolean;
  inputSelectors: string[];
  sendSelectors: string[];
  /** false = WebAgent content.js has no adapter for this platform (honest UI label). */
  injectSupported?: boolean;
  /** Cached site favicon as data URL (custom providers; auto-resolved). */
  icon?: string;
}

export interface AccountSlot {
  id: string;
  providerId: string;
  slotIndex: number;
  label: string;
  partition: string;
  createdAt: number;
}

export type ShortcutAction =
  | 'collapseLeft'
  | 'toggleRightPanel'
  | 'openSettings'
  | 'refreshPage'
  | 'nextSlot'
  | 'prevSlot'
  | 'injectPrompt'
  | 'rename'
  | 'slotSearch';

export const DEFAULT_SHORTCUTS: Record<ShortcutAction, string> = {
  collapseLeft: 'Ctrl+B',
  toggleRightPanel: 'Ctrl+Shift+B',
  openSettings: 'Ctrl+,',
  refreshPage: 'Ctrl+R',
  nextSlot: 'Ctrl+Tab',
  prevSlot: 'Ctrl+Shift+Tab',
  injectPrompt: 'Ctrl+Shift+W',
  rename: 'F2',
  slotSearch: 'Ctrl+K'
};

export interface PromptTemplate {
  id: string;
  name: string;
  content: string;
  /** The built-in exact prompt; undeletable and uneditable. */
  isDefault?: boolean;
}

export type SlotStatusKind = 'crashed' | 'confirm' | 'running' | 'login-expired' | 'ready' | 'idle';

export interface SlotRuntimeState {
  status: SlotStatusKind;
  loading: boolean;
  crashCount: number;
}

export interface WindowBoundsState {
  x: number;
  y: number;
  width: number;
  height: number;
  maximized: boolean;
}

export interface LiteSettings {
  theme: 'dark' | 'light' | 'system';
  promptTemplates: PromptTemplate[];
  webagentEnabled: boolean;
  autoExecute: boolean;
  workspaceDir: string;
  maxSteps: number;
  confirmDangerous: boolean;
  promptInjectEnabled: boolean;
  sidebarCollapsed: boolean;
  rightPanelOpen: boolean;
  slotListMode: 'list' | 'card';
  foldProcess: boolean;
  autoRetry: boolean;
  reviewSafeMode: boolean;
  silentMemory: boolean;
  desensitization: boolean;
  sendDelay: number;
  protocolReminder: boolean;
  defaultRealBrowser: boolean;
  exclusiveMcpPath: string;
  skillsPath: string;
  language: 'system' | 'zh-CN' | 'en-US' | 'ja-JP' | 'de-DE';
  shortcuts: Record<ShortcutAction, string>;
}

export interface ExecCard {
  id: string;
  accountId: string | null;
  tool: string;
  argsSummary: string;
  state: 'confirm' | 'running' | 'done' | 'failed' | 'rejected';
  resultSummary: string;
  at: number;
  updatedAt: number;
}

export interface ExecStatus {
  state: 'idle' | 'running' | 'done' | 'failed' | 'confirm';
  tool: string;
  at: number;
}

export interface BridgeStatus {
  port: number;
  listening: boolean;
  occupied: boolean;
  error: string | null;
}

export interface LiteSnapshot {
  version: string;
  resolvedLanguage: 'zh' | 'en';
  providers: ProviderConfig[];
  accounts: AccountSlot[];
  activeProviderId: string;
  activeAccountId: string | null;
  settings: LiteSettings;
  nexusOnline: boolean;
  coreOnline: boolean;
  bridge: BridgeStatus;
  exec: ExecStatus;
  execHistory: ExecStatus[];
  execCards: ExecCard[];
  chromeEmbedded: boolean;
  injectedSlots: string[];
  skills: { count: number | null; names: string[]; error: string | null };
  loadedAccountIds: string[];
  slotStates: Record<string, SlotRuntimeState>;
  windowBounds: WindowBoundsState | null;
  lastNotification: { title: string; body: string; at: number; accountId: string | null } | null;
}

export interface WebViewBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

