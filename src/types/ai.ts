export type LearningMode =
  | 'EXPLAIN'
  | 'PRACTICE'
  | 'QUIZ'
  | 'DEBUG'
  | 'SUMMARIZE'
  | 'ASK_ANYTHING';

export type TutorLanguage = 'id' | 'en';

export type AiRequestLifecycleState =
  | 'idle'
  | 'connecting'
  | 'thinking'
  | 'streaming'
  | 'switching_provider'
  | 'retrying'
  | 'success'
  | 'error'
  | 'cancelled';

export interface AiAttachmentInput {
  id?: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  categoryLabel?: string;
  base64Data?: string;
  extractedText?: string;
}

export interface AiAttachmentMetadata {
  id: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  categoryLabel: string;
}

export interface AiMessageRecord {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  mode: LearningMode;
  providerId?: string;
  model?: string;
  failoverApplied?: boolean;
  attachments?: AiAttachmentMetadata[];
}

export interface AiConversationDocument {
  id: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  categoryLabel: string;
  extractedSnippet?: string;
  uploadedAt: string;
}

export interface AiConversationRecord {
  id: string;
  userId: string;
  title: string;
  courseKode: string;
  courseNama: string;
  mode: LearningMode;
  language: TutorLanguage;
  messages: AiMessageRecord[];
  documents?: AiConversationDocument[];
  createdAt: string;
  updatedAt: string;
}

export interface AiTutorPublicStatus {
  statusCode: 'READY' | 'DEGRADED' | 'UNAVAILABLE';
  statusLabel: string;
  activeProviderCount?: number;
}

export type ProviderId =
  | 'gemini'
  | 'groq'
  | 'nvidia'
  | 'mistral'
  | 'sambanova'
  | 'openrouter'
  | 'cohere'
  | 'cloudflare';

export type ProviderHealthStatus =
  | 'HEALTHY'
  | 'DEGRADED'
  | 'COOLDOWN'
  | 'CONFIGURATION_ERROR'
  | 'DISCONTINUED'
  | 'DISABLED'
  | 'UNAVAILABLE';

export type LiveProbeStatus =
  | 'VERIFIED_OK'
  | 'UNCONFIGURED'
  | 'RATE_LIMIT'
  | 'QUOTA_EXHAUSTED'
  | 'AUTH_ERROR'
  | 'TIMEOUT'
  | 'ERROR';

export interface ProviderLiveProbeResult {
  providerId: ProviderId;
  displayName: string;
  ok: boolean;
  status: LiveProbeStatus;
  httpStatus: number | null;
  latencyMs: number;
  testedAt: string;
  detail: string;
  modelTested?: string;
}

export interface ProviderDiscoveryEntry {
  id: ProviderId;
  displayName: string;
  ecosystem: string;
  officialDocsUrl: string;
  freeTierStatus: string;
  autoFallbackEligible: boolean;
  quotaPolicySummary: string;
  documentedCaps: {
    rpm: number | string;
    rpd: number | string;
  };
  capabilities: {
    maxContextTokens: number;
    supportsStreaming: boolean;
    supportsVision: boolean;
  };
  requiredEnvVars: string[];
  confidence: string;
  verifiedAt: string;
}

export interface ProviderRuntimeStatus {
  id: ProviderId;
  displayName: string;
  priority: number;
  enabled: boolean;
  configured: boolean;
  autoFallbackEligible: boolean;
  health: ProviderHealthStatus;
  circuitBreaker: 'CLOSED' | 'OPEN' | 'HALF_OPEN';
  activeModel: string;
  availableFreeModels: string[];
  cooldownRemainingSeconds: number;
  lastErrorCategory: string | null;
  lastErrorMessage: string | null;
  envVars: Array<{
    name: string;
    present: boolean;
    optional?: boolean;
  }>;
  usage: {
    successCount: number;
    failCount: number;
    rpmUsed: number;
    rpdUsed: number;
    avgLatencyMs: number;
    quotaSource: string;
    officialRemainingRequests: number | null;
  };
  lastProbe?: ProviderLiveProbeResult | null;
  discovery: ProviderDiscoveryEntry;
}

export interface ProviderErrorLogEntry {
  id: string;
  timestamp: string;
  providerId: ProviderId;
  model: string;
  category: string;
  httpStatus?: number | null;
  message: string;
  failedOverTo?: ProviderId | null;
}

export interface AdminAiOverviewResponse {
  summary: {
    healthyCount: number;
    configuredCount: number;
    degradedOrCooldownCount: number;
    totalRequests: number;
    totalFailovers: number;
    totalTokensEstimated: number;
  };
  config: {
    autoFallbackEnabled: boolean;
    maxFailoverAttempts: number;
    softQuotaThresholdRatio: number;
  };
  providers: ProviderRuntimeStatus[];
  errorLogs: ProviderErrorLogEntry[];
}
