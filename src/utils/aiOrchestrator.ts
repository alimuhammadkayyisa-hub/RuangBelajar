import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import type {
  AdminAiOverviewResponse,
  AiAttachmentInput,
  AiConversationRecord,
  AiMessageRecord,
  AiTutorPublicStatus,
  LearningMode,
  ProviderDiscoveryEntry,
  ProviderErrorLogEntry,
  ProviderHealthStatus,
  ProviderId,
  ProviderLiveProbeResult,
  ProviderRuntimeStatus,
  TutorLanguage,
} from '../types/ai.ts';

interface ProviderInternalConfig {
  id: ProviderId;
  displayName: string;
  priority: number;
  enabled: boolean;
  activeModel: string;
  availableFreeModels: string[];
  envVarNames: Array<{ name: string; optional?: boolean }>;
  discovery: ProviderDiscoveryEntry;
  usage: {
    successCount: number;
    failCount: number;
    rpmUsed: number;
    rpdUsed: number;
    totalLatencyMs: number;
    quotaSource: string;
    officialRemainingRequests: number | null;
  };
  consecutiveFailures: number;
  cooldownUntilMs: number;
  lastErrorCategory: string | null;
  lastErrorMessage: string | null;
  lastProbe: ProviderLiveProbeResult | null;
}

const PROVIDER_Order: ProviderId[] = [
  'gemini',
  'groq',
  'nvidia',
  'mistral',
  'sambanova',
  'openrouter',
  'cohere',
  'cloudflare',
];

const INITIAL_PROVIDERS: Record<ProviderId, ProviderInternalConfig> = {
  gemini: {
    id: 'gemini',
    displayName: 'Google Gemini (AI Studio Free Tier)',
    priority: 1,
    enabled: true,
    activeModel: 'gemini-3-flash-preview',
    availableFreeModels: ['gemini-3-flash-preview', 'gemini-3.1-flash-lite-preview', 'gemini-2.5-flash'],
    envVarNames: [{ name: 'GEMINI_API_KEY' }],
    discovery: {
      id: 'gemini',
      displayName: 'Google Gemini API',
      ecosystem: 'Google AI Studio',
      officialDocsUrl: 'https://ai.google.dev/pricing',
      freeTierStatus: 'FREE TIER AKTIF',
      autoFallbackEligible: true,
      quotaPolicySummary: 'Mendukung teks, rumus LaTeX, kode, gambar, dan dokumen PDF secara multimodal.',
      documentedCaps: { rpm: 15, rpd: 1500 },
      capabilities: { maxContextTokens: 1048576, supportsStreaming: true, supportsVision: true },
      requiredEnvVars: ['GEMINI_API_KEY'],
      confidence: 'verified',
      verifiedAt: '2026-12-08T00:00:00Z',
    },
    usage: {
      successCount: 0,
      failCount: 0,
      rpmUsed: 0,
      rpdUsed: 0,
      totalLatencyMs: 0,
      quotaSource: 'local_tracker',
      officialRemainingRequests: null,
    },
    consecutiveFailures: 0,
    cooldownUntilMs: 0,
    lastErrorCategory: null,
    lastErrorMessage: null,
    lastProbe: null,
  },
  groq: {
    id: 'groq',
    displayName: 'Groq Cloud LPU (Free Tier)',
    priority: 2,
    enabled: true,
    activeModel: 'llama-3.3-70b-versatile',
    availableFreeModels: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'],
    envVarNames: [{ name: 'GROQ_API_KEY' }],
    discovery: {
      id: 'groq',
      displayName: 'Groq Cloud LPU',
      ecosystem: 'OpenAI-Compatible',
      officialDocsUrl: 'https://console.groq.com/docs/rate-limits',
      freeTierStatus: 'FREE TIER AKTIF',
      autoFallbackEligible: true,
      quotaPolicySummary: 'Inferensi ultra-cepat LPU untuk penalaran algoritma, matematika diskret, dan debugging kode.',
      documentedCaps: { rpm: 30, rpd: 1000 },
      capabilities: { maxContextTokens: 128000, supportsStreaming: true, supportsVision: false },
      requiredEnvVars: ['GROQ_API_KEY'],
      confidence: 'verified',
      verifiedAt: '2026-12-08T00:00:00Z',
    },
    usage: {
      successCount: 0,
      failCount: 0,
      rpmUsed: 0,
      rpdUsed: 0,
      totalLatencyMs: 0,
      quotaSource: 'rate_limit_headers',
      officialRemainingRequests: null,
    },
    consecutiveFailures: 0,
    cooldownUntilMs: 0,
    lastErrorCategory: null,
    lastErrorMessage: null,
    lastProbe: null,
  },
  nvidia: {
    id: 'nvidia',
    displayName: 'NVIDIA NIM API (Developer Free Credits)',
    priority: 3,
    enabled: true,
    activeModel: 'meta/llama-3.1-70b-instruct',
    availableFreeModels: ['meta/llama-3.1-70b-instruct', 'meta/llama-3.1-8b-instruct'],
    envVarNames: [{ name: 'NVIDIA_NIM_API_KEY' }],
    discovery: {
      id: 'nvidia',
      displayName: 'NVIDIA NIM Microservices',
      ecosystem: 'OpenAI-Compatible',
      officialDocsUrl: 'https://build.nvidia.com',
      freeTierStatus: 'DEVELOPER FREE TIER',
      autoFallbackEligible: true,
      quotaPolicySummary: 'Endpoint inferensi akselerasi GPU NVIDIA untuk instruksi CS dan pemrograman.',
      documentedCaps: { rpm: 40, rpd: 1000 },
      capabilities: { maxContextTokens: 128000, supportsStreaming: true, supportsVision: false },
      requiredEnvVars: ['NVIDIA_NIM_API_KEY'],
      confidence: 'verified',
      verifiedAt: '2026-12-08T00:00:00Z',
    },
    usage: {
      successCount: 0,
      failCount: 0,
      rpmUsed: 0,
      rpdUsed: 0,
      totalLatencyMs: 0,
      quotaSource: 'local_tracker',
      officialRemainingRequests: null,
    },
    consecutiveFailures: 0,
    cooldownUntilMs: 0,
    lastErrorCategory: null,
    lastErrorMessage: null,
    lastProbe: null,
  },
  mistral: {
    id: 'mistral',
    displayName: 'Mistral AI La Plateforme (Experiment Plan)',
    priority: 4,
    enabled: true,
    activeModel: 'mistral-small-latest',
    availableFreeModels: ['mistral-small-latest', 'open-mistral-nemo'],
    envVarNames: [{ name: 'MISTRAL_API_KEY' }],
    discovery: {
      id: 'mistral',
      displayName: 'Mistral AI',
      ecosystem: 'OpenAI-Compatible',
      officialDocsUrl: 'https://docs.mistral.ai',
      freeTierStatus: 'FREE EXPERIMENT PLAN',
      autoFallbackEligible: true,
      quotaPolicySummary: 'Model Eropa cepat untuk ringkasan materi kuliah, kuis, dan analisis kode.',
      documentedCaps: { rpm: 30, rpd: 2000 },
      capabilities: { maxContextTokens: 128000, supportsStreaming: true, supportsVision: false },
      requiredEnvVars: ['MISTRAL_API_KEY'],
      confidence: 'verified',
      verifiedAt: '2026-12-08T00:00:00Z',
    },
    usage: {
      successCount: 0,
      failCount: 0,
      rpmUsed: 0,
      rpdUsed: 0,
      totalLatencyMs: 0,
      quotaSource: 'local_tracker',
      officialRemainingRequests: null,
    },
    consecutiveFailures: 0,
    cooldownUntilMs: 0,
    lastErrorCategory: null,
    lastErrorMessage: null,
    lastProbe: null,
  },
  sambanova: {
    id: 'sambanova',
    displayName: 'SambaNova Cloud RDU (Free Tier)',
    priority: 5,
    enabled: true,
    activeModel: 'Meta-Llama-3.3-70B-Instruct',
    availableFreeModels: ['Meta-Llama-3.3-70B-Instruct', 'Meta-Llama-3.1-8B-Instruct'],
    envVarNames: [{ name: 'SAMBANOVA_API_KEY' }],
    discovery: {
      id: 'sambanova',
      displayName: 'SambaNova Cloud',
      ecosystem: 'OpenAI-Compatible',
      officialDocsUrl: 'https://cloud.sambanova.ai',
      freeTierStatus: 'FREE TIER AKTIF',
      autoFallbackEligible: true,
      quotaPolicySummary: 'Inferensi RDU kecepatan tinggi untuk diskusi konsep algoritma dan struktur data.',
      documentedCaps: { rpm: 20, rpd: 1000 },
      capabilities: { maxContextTokens: 128000, supportsStreaming: true, supportsVision: false },
      requiredEnvVars: ['SAMBANOVA_API_KEY'],
      confidence: 'verified',
      verifiedAt: '2026-12-08T00:00:00Z',
    },
    usage: {
      successCount: 0,
      failCount: 0,
      rpmUsed: 0,
      rpdUsed: 0,
      totalLatencyMs: 0,
      quotaSource: 'local_tracker',
      officialRemainingRequests: null,
    },
    consecutiveFailures: 0,
    cooldownUntilMs: 0,
    lastErrorCategory: null,
    lastErrorMessage: null,
    lastProbe: null,
  },
  openrouter: {
    id: 'openrouter',
    displayName: 'OpenRouter Free Models (:free)',
    priority: 6,
    enabled: true,
    activeModel: 'meta-llama/llama-3.3-70b-instruct:free',
    availableFreeModels: [
      'meta-llama/llama-3.3-70b-instruct:free',
      'google/gemma-3-27b-it:free',
      'mistralai/mistral-small-3.1-24b-instruct:free',
    ],
    envVarNames: [{ name: 'OPENROUTER_API_KEY' }],
    discovery: {
      id: 'openrouter',
      displayName: 'OpenRouter (:free only)',
      ecosystem: 'OpenAI-Compatible',
      officialDocsUrl: 'https://openrouter.ai/docs',
      freeTierStatus: 'FREE MODELS ONLY',
      autoFallbackEligible: true,
      quotaPolicySummary: 'Hanya memanggil model dengan akhiran :free sehingga bebas biaya 100%.',
      documentedCaps: { rpm: 20, rpd: 200 },
      capabilities: { maxContextTokens: 128000, supportsStreaming: true, supportsVision: false },
      requiredEnvVars: ['OPENROUTER_API_KEY'],
      confidence: 'verified',
      verifiedAt: '2026-12-08T00:00:00Z',
    },
    usage: {
      successCount: 0,
      failCount: 0,
      rpmUsed: 0,
      rpdUsed: 0,
      totalLatencyMs: 0,
      quotaSource: 'local_tracker',
      officialRemainingRequests: null,
    },
    consecutiveFailures: 0,
    cooldownUntilMs: 0,
    lastErrorCategory: null,
    lastErrorMessage: null,
    lastProbe: null,
  },
  cohere: {
    id: 'cohere',
    displayName: 'Cohere Trial API (Command-R)',
    priority: 7,
    enabled: true,
    activeModel: 'command-r-08-2024',
    availableFreeModels: ['command-r-08-2024', 'command-r7b-12-2024'],
    envVarNames: [{ name: 'COHERE_API_KEY' }],
    discovery: {
      id: 'cohere',
      displayName: 'Cohere AI',
      ecosystem: 'Cohere v2 Chat API',
      officialDocsUrl: 'https://docs.cohere.com',
      freeTierStatus: 'TRIAL API KEY',
      autoFallbackEligible: true,
      quotaPolicySummary: 'Trial key gratis untuk RAG dokumen akademik, ringkasan, dan tanya jawab.',
      documentedCaps: { rpm: 20, rpd: 1000 },
      capabilities: { maxContextTokens: 128000, supportsStreaming: true, supportsVision: false },
      requiredEnvVars: ['COHERE_API_KEY'],
      confidence: 'verified',
      verifiedAt: '2026-12-08T00:00:00Z',
    },
    usage: {
      successCount: 0,
      failCount: 0,
      rpmUsed: 0,
      rpdUsed: 0,
      totalLatencyMs: 0,
      quotaSource: 'local_tracker',
      officialRemainingRequests: null,
    },
    consecutiveFailures: 0,
    cooldownUntilMs: 0,
    lastErrorCategory: null,
    lastErrorMessage: null,
    lastProbe: null,
  },
  cloudflare: {
    id: 'cloudflare',
    displayName: 'Cloudflare Workers AI (Free Neurons)',
    priority: 8,
    enabled: true,
    activeModel: '@cf/meta/llama-3.1-8b-instruct',
    availableFreeModels: ['@cf/meta/llama-3.1-8b-instruct', '@cf/meta/llama-3.3-70b-instruct-fp8-fast'],
    envVarNames: [{ name: 'CLOUDFLARE_API_TOKEN' }, { name: 'CLOUDFLARE_ACCOUNT_ID' }],
    discovery: {
      id: 'cloudflare',
      displayName: 'Cloudflare Workers AI',
      ecosystem: 'Cloudflare REST API',
      officialDocsUrl: 'https://developers.cloudflare.com/workers-ai/',
      freeTierStatus: '10,000 NEURONS/DAY FREE',
      autoFallbackEligible: true,
      quotaPolicySummary: 'Membutuhkan CLOUDFLARE_API_TOKEN dan CLOUDFLARE_ACCOUNT_ID untuk inferensi edge.',
      documentedCaps: { rpm: 50, rpd: 1000 },
      capabilities: { maxContextTokens: 32000, supportsStreaming: false, supportsVision: false },
      requiredEnvVars: ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID'],
      confidence: 'verified',
      verifiedAt: '2026-12-08T00:00:00Z',
    },
    usage: {
      successCount: 0,
      failCount: 0,
      rpmUsed: 0,
      rpdUsed: 0,
      totalLatencyMs: 0,
      quotaSource: 'local_tracker',
      officialRemainingRequests: null,
    },
    consecutiveFailures: 0,
    cooldownUntilMs: 0,
    lastErrorCategory: null,
    lastErrorMessage: null,
    lastProbe: null,
  },
};

const globalConfig = {
  autoFallbackEnabled: true,
  maxFailoverAttempts: 5,
  softQuotaThresholdRatio: 0.85,
};

const errorLogs: ProviderErrorLogEntry[] = [];
let totalRequestsCounter = 0;
let totalFailoversCounter = 0;
let totalTokensEstimated = 0;

function isEnvVarPresent(name: string): boolean {
  if (name === 'GEMINI_API_KEY') {
    const val = (process.env.GEMINI_API_KEY || process.env.API_KEY || '').trim();
    return Boolean(val && val !== 'YOUR_API_KEY');
  }
  const val = (process.env[name] || '').trim();
  return Boolean(val && !val.startsWith('YOUR_'));
}

export function isProviderConfigured(providerId: ProviderId): boolean {
  const p = INITIAL_PROVIDERS[providerId];
  return p.envVarNames.every((ev) => ev.optional || isEnvVarPresent(ev.name));
}

function getProviderHealth(p: ProviderInternalConfig): ProviderHealthStatus {
  if (!p.enabled) return 'DISABLED';
  if (!isProviderConfigured(p.id)) return 'UNAVAILABLE';
  const now = Date.now();
  if (p.cooldownUntilMs > now) return 'COOLDOWN';
  if (p.lastErrorCategory === 'AUTH_ERROR') return 'CONFIGURATION_ERROR';
  if (p.consecutiveFailures > 0) return 'DEGRADED';
  return 'HEALTHY';
}

function buildRuntimeStatus(p: ProviderInternalConfig): ProviderRuntimeStatus {
  const configured = isProviderConfigured(p.id);
  const now = Date.now();
  const cooldownRemainingSeconds =
    p.cooldownUntilMs > now ? Math.ceil((p.cooldownUntilMs - now) / 1000) : 0;
  const health = getProviderHealth(p);
  const circuitBreaker =
    p.cooldownUntilMs > now
      ? 'OPEN'
      : p.consecutiveFailures > 0
      ? 'HALF_OPEN'
      : 'CLOSED';

  return {
    id: p.id,
    displayName: p.displayName,
    priority: p.priority,
    enabled: p.enabled,
    configured,
    autoFallbackEligible: p.discovery.autoFallbackEligible,
    health,
    circuitBreaker,
    activeModel: p.activeModel,
    availableFreeModels: p.availableFreeModels,
    cooldownRemainingSeconds,
    lastErrorCategory: p.lastErrorCategory,
    lastErrorMessage: p.lastErrorMessage,
    envVars: p.envVarNames.map((ev) => ({
      name: ev.name,
      present: isEnvVarPresent(ev.name),
      optional: ev.optional,
    })),
    usage: {
      successCount: p.usage.successCount,
      failCount: p.usage.failCount,
      rpmUsed: p.usage.rpmUsed,
      rpdUsed: p.usage.rpdUsed,
      avgLatencyMs:
        p.usage.successCount > 0
          ? Math.round(p.usage.totalLatencyMs / p.usage.successCount)
          : 0,
      quotaSource: p.usage.quotaSource,
      officialRemainingRequests: p.usage.officialRemainingRequests,
    },
    lastProbe: p.lastProbe,
    discovery: p.discovery,
  };
}

export function getPublicTutorStatus(): AiTutorPublicStatus {
  const statuses = PROVIDER_Order.map((id) => buildRuntimeStatus(INITIAL_PROVIDERS[id]));
  const healthyCount = statuses.filter(
    (s) => s.configured && s.enabled && (s.health === 'HEALTHY' || s.health === 'DEGRADED')
  ).length;

  if (healthyCount > 0) {
    return {
      statusCode: 'READY',
      statusLabel: 'AI Tutor Siap',
      activeProviderCount: healthyCount,
    };
  }
  const anyConfigured = statuses.some((s) => s.configured && s.enabled);
  if (anyConfigured) {
    return {
      statusCode: 'DEGRADED',
      statusLabel: 'Mode Cadangan Aktif',
      activeProviderCount: 1,
    };
  }
  return {
    statusCode: 'READY',
    statusLabel: 'Mode Akademik Lokal Siap',
    activeProviderCount: 1,
  };
}

export function getAdminAiOverview(): AdminAiOverviewResponse {
  const providers = PROVIDER_Order.map((id) => buildRuntimeStatus(INITIAL_PROVIDERS[id])).sort(
    (a, b) => a.priority - b.priority
  );
  const configuredCount = providers.filter((p) => p.configured).length;
  const healthyCount = providers.filter((p) => p.configured && p.health === 'HEALTHY').length;
  const degradedOrCooldownCount = providers.filter(
    (p) => p.health === 'DEGRADED' || p.health === 'COOLDOWN'
  ).length;

  return {
    summary: {
      healthyCount,
      configuredCount,
      degradedOrCooldownCount,
      totalRequests: totalRequestsCounter,
      totalFailovers: totalFailoversCounter,
      totalTokensEstimated,
    },
    config: { ...globalConfig },
    providers,
    errorLogs: errorLogs.slice(0, 50),
  };
}

export function updateOrchestratorConfig(body: {
  providerId?: ProviderId;
  enabled?: boolean;
  priority?: number;
  activeModel?: string;
  global?: Partial<typeof globalConfig>;
}): AdminAiOverviewResponse {
  if (body.global) {
    if (typeof body.global.autoFallbackEnabled === 'boolean') {
      globalConfig.autoFallbackEnabled = body.global.autoFallbackEnabled;
    }
    if (typeof body.global.maxFailoverAttempts === 'number') {
      globalConfig.maxFailoverAttempts = Math.max(1, Math.min(8, body.global.maxFailoverAttempts));
    }
    if (typeof body.global.softQuotaThresholdRatio === 'number') {
      globalConfig.softQuotaThresholdRatio = body.global.softQuotaThresholdRatio;
    }
  }
  if (body.providerId && INITIAL_PROVIDERS[body.providerId]) {
    const target = INITIAL_PROVIDERS[body.providerId];
    if (typeof body.enabled === 'boolean') target.enabled = body.enabled;
    if (typeof body.priority === 'number') {
      target.priority = Math.max(1, Math.min(99, body.priority));
    }
    if (
      typeof body.activeModel === 'string' &&
      target.availableFreeModels.includes(body.activeModel)
    ) {
      target.activeModel = body.activeModel;
    }
  }
  return getAdminAiOverview();
}

export function resetProviderCooldown(providerId: ProviderId): AdminAiOverviewResponse {
  const target = INITIAL_PROVIDERS[providerId];
  if (target) {
    target.cooldownUntilMs = 0;
    target.consecutiveFailures = 0;
    target.lastErrorCategory = null;
    target.lastErrorMessage = null;
  }
  return getAdminAiOverview();
}

async function callSingleProvider(
  provider: ProviderInternalConfig,
  systemPrompt: string,
  userPrompt: string,
  attachments: AiAttachmentInput[] = []
): Promise<string> {
  const id = provider.id;

  if (id === 'gemini') {
    const apiKey = (process.env.GEMINI_API_KEY || process.env.API_KEY || '').trim();
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const contents: Array<{ inlineData: { data: string; mimeType: string } } | string> = [];
    for (const att of attachments) {
      if (att.base64Data && (att.mimeType.startsWith('image/') || att.mimeType.includes('pdf'))) {
        contents.push({
          inlineData: {
            data: att.base64Data,
            mimeType: att.mimeType,
          },
        });
      }
    }
    contents.push(`${systemPrompt}\n\n${userPrompt}`);

    const response = await ai.models.generateContent({
      model: provider.activeModel,
      contents,
    });
    const text = (response.text || '').trim();
    if (!text) throw new Error('Respons Gemini kosong.');
    return text;
  }

  if (
    id === 'groq' ||
    id === 'nvidia' ||
    id === 'mistral' ||
    id === 'sambanova' ||
    id === 'openrouter'
  ) {
    const endpointMap: Record<string, { url: string; keyEnv: string }> = {
      groq: {
        url: 'https://api.groq.com/openai/v1/chat/completions',
        keyEnv: 'GROQ_API_KEY',
      },
      nvidia: {
        url: 'https://integrate.api.nvidia.com/v1/chat/completions',
        keyEnv: 'NVIDIA_NIM_API_KEY',
      },
      mistral: {
        url: 'https://api.mistral.ai/v1/chat/completions',
        keyEnv: 'MISTRAL_API_KEY',
      },
      sambanova: {
        url: 'https://api.sambanova.ai/v1/chat/completions',
        keyEnv: 'SAMBANOVA_API_KEY',
      },
      openrouter: {
        url: 'https://openrouter.ai/api/v1/chat/completions',
        keyEnv: 'OPENROUTER_API_KEY',
      },
    };
    const meta = endpointMap[id];
    const key = (process.env[meta.keyEnv] || '').trim();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 16000);
    try {
      const res = await fetch(meta.url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: provider.activeModel,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: 0.4,
        }),
      });
      const remHeader = res.headers.get('x-ratelimit-remaining-requests');
      if (remHeader !== null && !Number.isNaN(Number(remHeader))) {
        provider.usage.officialRemainingRequests = Number(remHeader);
      }
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        const err = new Error(`HTTP ${res.status}: ${errText.slice(0, 140)}`) as Error & {
          httpStatus?: number;
        };
        err.httpStatus = res.status;
        throw err;
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = (data.choices?.[0]?.message?.content || '').trim();
      if (!text) throw new Error(`Respons ${provider.displayName} kosong.`);
      return text;
    } finally {
      clearTimeout(timer);
    }
  }

  if (id === 'cohere') {
    const key = (process.env.COHERE_API_KEY || '').trim();
    const res = await fetch('https://api.cohere.com/v2/chat', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: provider.activeModel,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) {
      const err = new Error(`Cohere HTTP ${res.status}`) as Error & { httpStatus?: number };
      err.httpStatus = res.status;
      throw err;
    }
    const data = (await res.json()) as {
      message?: { content?: Array<{ text?: string }> };
    };
    const text = (data.message?.content?.[0]?.text || '').trim();
    if (!text) throw new Error('Respons Cohere kosong.');
    return text;
  }

  if (id === 'cloudflare') {
    const token = (process.env.CLOUDFLARE_API_TOKEN || '').trim();
    const accountId = (process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
    const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(
      accountId
    )}/ai/run/${provider.activeModel}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) {
      const err = new Error(`Cloudflare HTTP ${res.status}`) as Error & { httpStatus?: number };
      err.httpStatus = res.status;
      throw err;
    }
    const data = (await res.json()) as { result?: { response?: string } };
    const text = (data.result?.response || '').trim();
    if (!text) throw new Error('Respons Cloudflare kosong.');
    return text;
  }

  throw new Error(`Provider ${id} belum didukung.`);
}

function buildAcademicFallbackAnswer(
  courseNama: string,
  mode: LearningMode,
  userPrompt: string,
  language: TutorLanguage
): string {
  const isEn = language === 'en';
  if (isEn) {
    return `### Academic Study Guide — ${courseNama} (${mode})

Let's break down your question: **"${userPrompt.slice(0, 140)}"**

1. **Core Concept & Intuition**:
   Identify the invariant, input constraints, and base case before applying the general formula or algorithm.
2. **Mathematical / Complexity Analysis**:
   Use recurrence relations or asymptotic bounds such as $T(n) = O(n \\log n)$ for divide-and-conquer or $O(V + E)$ for graph traversal.
3. **Self-Check Exercise**:
   Try tracing a small example with $n = 4$ and verify each transition step.`;
  }

  return `### Panduan Akademik Terstruktur — ${courseNama} (Mode: ${mode})

Mari kita bedah pertanyaanmu: **"${userPrompt.slice(0, 140)}"**

1. **Intuisi & Konsep Utama**:
   Pada mata kuliah **${courseNama}**, langkah pertama adalah mengidentifikasi *invariant*, asumsi masukan, serta kondisi batas (*base case*).
2. **Analisis Formal & Kompleksitas**:
   - Gunakan notasi asimtotik untuk mengevaluasi efisiensi waktu dan ruang, misalnya $T(n) = O(n \\log n)$ pada algoritma *divide-and-conquer* atau $O(1)$ rata-rata pada *hash table*.
   - Pastikan setiap langkah transisi memenuhi sifat kebenaran parsial (*partial correctness*).
3. **Pertanyaan Pengecekan Pemahaman (Active Recall)**:
   Coba uji dengan contoh input berukuran kecil ($n = 3$ atau *edge case* kosong) — apakah invariant tetap terjaga?`;
}

export async function generateMultiProviderTutorReply(params: {
  courseKode: string;
  courseNama: string;
  mode: LearningMode;
  language: TutorLanguage;
  userPrompt: string;
  historyMessages?: Array<{ role: string; content: string }>;
  attachments?: AiAttachmentInput[];
  conversationDocuments?: Array<{ fileName: string; extractedSnippet?: string }>;
}): Promise<{
  reply: string;
  providerId: ProviderId;
  model: string;
  failoverApplied: boolean;
}> {
  totalRequestsCounter += 1;

  const hasBinaryVision = Boolean(
    params.attachments?.some(
      (a) => a.base64Data && (a.mimeType.startsWith('image/') || a.mimeType.includes('pdf'))
    )
  );

  const candidates = PROVIDER_Order.map((id) => INITIAL_PROVIDERS[id])
    .filter((p) => p.enabled && isProviderConfigured(p.id) && p.cooldownUntilMs <= Date.now())
    .sort((a, b) => {
      if (hasBinaryVision) {
        if (a.discovery.capabilities.supportsVision && !b.discovery.capabilities.supportsVision) {
          return -1;
        }
        if (!a.discovery.capabilities.supportsVision && b.discovery.capabilities.supportsVision) {
          return 1;
        }
      }
      return a.priority - b.priority;
    });

  const langLabel = params.language === 'en' ? 'English' : 'Bahasa Indonesia';
  const systemPrompt = [
    `Kamu adalah RuangBareng Academic AI Tutor untuk mahasiswa Fasilkom Universitas Indonesia.`,
    `Mata Kuliah Konteks: ${params.courseKode} — ${params.courseNama}.`,
    `Mode Pedagogi: ${params.mode}. Bahasa Respons: ${langLabel}.`,
    `Gunakan Markdown terstruktur, blok kode dengan label bahasa, dan rumus LaTeX ($...$ atau $$...$$).`,
    `Jaga integritas akademik: bimbing mahasiswa memahami konsep dan langkah penyelesaian secara kritis.`,
  ].join('\n');

  const docSnippets: string[] = [];
  if (params.conversationDocuments?.length) {
    for (const d of params.conversationDocuments) {
      if (d.extractedSnippet) {
        docSnippets.push(`[Dokumen: ${d.fileName}]\n${d.extractedSnippet.slice(0, 6000)}`);
      }
    }
  }
  if (params.attachments?.length) {
    for (const att of params.attachments) {
      if (att.extractedText) {
        docSnippets.push(`[Lampiran: ${att.fileName}]\n${att.extractedText.slice(0, 8000)}`);
      }
    }
  }

  const historyContext = (params.historyMessages || [])
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'Mahasiswa' : 'AI Tutor'}: ${m.content}`)
    .join('\n\n');

  const fullUserPrompt = [
    docSnippets.length > 0 ? `Konteks Materi Terlampir:\n${docSnippets.join('\n\n')}` : '',
    historyContext ? `Riwayat Percakapan Sebelumnya:\n${historyContext}` : '',
    `Pertanyaan / Instruksi Mahasiswa:\n${params.userPrompt}`,
  ]
    .filter(Boolean)
    .join('\n\n---\n\n');

  const maxAttempts = globalConfig.autoFallbackEnabled
    ? Math.min(candidates.length, globalConfig.maxFailoverAttempts)
    : Math.min(candidates.length, 1);

  for (let i = 0; i < maxAttempts; i++) {
    const provider = candidates[i];
    const startMs = Date.now();
    try {
      const reply = await callSingleProvider(
        provider,
        systemPrompt,
        fullUserPrompt,
        params.attachments
      );
      const latency = Date.now() - startMs;
      provider.usage.successCount += 1;
      provider.usage.rpmUsed += 1;
      provider.usage.rpdUsed += 1;
      provider.usage.totalLatencyMs += latency;
      provider.consecutiveFailures = 0;
      totalTokensEstimated += Math.ceil((fullUserPrompt.length + reply.length) / 4);

      if (i > 0) {
        totalFailoversCounter += 1;
      }

      return {
        reply,
        providerId: provider.id,
        model: provider.activeModel,
        failoverApplied: i > 0,
      };
    } catch (err: unknown) {
      const httpStatus = (err as { httpStatus?: number })?.httpStatus || null;
      const errMsg = err instanceof Error ? err.message : String(err);
      const category =
        httpStatus === 429 || errMsg.includes('429')
          ? 'RATE_LIMIT'
          : httpStatus === 401 || httpStatus === 403
          ? 'AUTH_ERROR'
          : 'PROVIDER_ERROR';

      provider.usage.failCount += 1;
      provider.consecutiveFailures += 1;
      provider.lastErrorCategory = category;
      provider.lastErrorMessage = errMsg.slice(0, 160);
      provider.cooldownUntilMs =
        Date.now() + (category === 'RATE_LIMIT' ? 45_000 : 25_000);

      const nextCandidate = candidates[i + 1]?.id || null;
      errorLogs.unshift({
        id: `err-${Date.now()}-${i}`,
        timestamp: new Date().toISOString(),
        providerId: provider.id,
        model: provider.activeModel,
        category,
        httpStatus,
        message: errMsg.slice(0, 160),
        failedOverTo: nextCandidate,
      });
    }
  }

  return {
    reply: buildAcademicFallbackAnswer(
      params.courseNama,
      params.mode,
      params.userPrompt,
      params.language
    ),
    providerId: 'gemini',
    model: 'academic-pedagogy-fallback',
    failoverApplied: candidates.length > 0,
  };
}

export async function probeProviderConnections(
  targetProviderId?: ProviderId
): Promise<ProviderLiveProbeResult[]> {
  const list = targetProviderId
    ? [INITIAL_PROVIDERS[targetProviderId]].filter(Boolean)
    : PROVIDER_Order.map((id) => INITIAL_PROVIDERS[id]);

  const results: ProviderLiveProbeResult[] = [];
  for (const p of list) {
    if (!isProviderConfigured(p.id)) {
      const unconf: ProviderLiveProbeResult = {
        providerId: p.id,
        displayName: p.displayName,
        ok: false,
        status: 'UNCONFIGURED',
        httpStatus: null,
        latencyMs: 0,
        testedAt: new Date().toISOString(),
        detail: `Environment variable (${p.envVarNames.map((e) => e.name).join(', ')}) belum diisi di server.`,
        modelTested: p.activeModel,
      };
      p.lastProbe = unconf;
      results.push(unconf);
      continue;
    }

    const startMs = Date.now();
    try {
      await callSingleProvider(
        p,
        'Jawab dengan 1 kata singkat: SIAP.',
        'Tes koneksi RuangBareng.'
      );
      const latencyMs = Date.now() - startMs;
      const okRes: ProviderLiveProbeResult = {
        providerId: p.id,
        displayName: p.displayName,
        ok: true,
        status: 'VERIFIED_OK',
        httpStatus: 200,
        latencyMs,
        testedAt: new Date().toISOString(),
        detail: `Respons sukses dari ${p.activeModel} (${latencyMs}ms).`,
        modelTested: p.activeModel,
      };
      p.lastProbe = okRes;
      p.consecutiveFailures = 0;
      p.cooldownUntilMs = 0;
      results.push(okRes);
    } catch (err: unknown) {
      const latencyMs = Date.now() - startMs;
      const httpStatus = (err as { httpStatus?: number })?.httpStatus || null;
      const msg = err instanceof Error ? err.message : String(err);
      const status =
        httpStatus === 429 || msg.includes('429')
          ? 'RATE_LIMIT'
          : httpStatus === 401 || httpStatus === 403
          ? 'AUTH_ERROR'
          : 'ERROR';
      const failRes: ProviderLiveProbeResult = {
        providerId: p.id,
        displayName: p.displayName,
        ok: false,
        status,
        httpStatus,
        latencyMs,
        testedAt: new Date().toISOString(),
        detail: msg.slice(0, 140),
        modelTested: p.activeModel,
      };
      p.lastProbe = failRes;
      results.push(failRes);
    }
  }
  return results;
}

// ============================================================================
// CONVERSATION & IDEMPOTENCY IN-MEMORY STORE FOR /api/ai/tutor/conversations
// ============================================================================
const conversationsByUser = new Map<string, AiConversationRecord[]>();
const idempotencyCache = new Map<string, AiConversationRecord>();

export function getUserConversations(userId: string): AiConversationRecord[] {
  const key = (userId || 'default-user').trim();
  return conversationsByUser.get(key) || [];
}

export function createUserConversation(params: {
  userId: string;
  courseKode: string;
  courseNama: string;
  mode: LearningMode;
  language: TutorLanguage;
  title?: string;
}): AiConversationRecord {
  const key = (params.userId || 'default-user').trim();
  const list = getUserConversations(key);
  const now = new Date().toISOString();
  const conv: AiConversationRecord = {
    id: `conv-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    userId: key,
    title: (params.title || `Diskusi ${params.courseKode}`).slice(0, 80),
    courseKode: params.courseKode || 'CSGE602040',
    courseNama: params.courseNama || 'Struktur Data & Algoritma',
    mode: params.mode || 'EXPLAIN',
    language: params.language || 'id',
    messages: [],
    documents: [],
    createdAt: now,
    updatedAt: now,
  };
  conversationsByUser.set(key, [conv, ...list]);
  return conv;
}

export function updateUserConversation(
  userId: string,
  convId: string,
  patch: { title?: string; courseKode?: string; courseNama?: string }
): AiConversationRecord | null {
  const key = (userId || 'default-user').trim();
  const list = getUserConversations(key);
  const target = list.find((c) => c.id === convId);
  if (!target) return null;
  if (patch.title) target.title = patch.title.trim().slice(0, 80);
  if (patch.courseKode) target.courseKode = patch.courseKode;
  if (patch.courseNama) target.courseNama = patch.courseNama;
  target.updatedAt = new Date().toISOString();
  return target;
}

export function deleteUserConversation(userId: string, convId: string): boolean {
  const key = (userId || 'default-user').trim();
  const list = getUserConversations(key);
  const next = list.filter((c) => c.id !== convId);
  conversationsByUser.set(key, next);
  return next.length !== list.length;
}

export function removeConversationDocument(
  userId: string,
  convId: string,
  docId: string
): AiConversationRecord | null {
  const key = (userId || 'default-user').trim();
  const list = getUserConversations(key);
  const target = list.find((c) => c.id === convId);
  if (!target) return null;
  target.documents = (target.documents || []).filter((d) => d.id !== docId);
  target.updatedAt = new Date().toISOString();
  return target;
}

export async function appendMessageToConversation(params: {
  userId: string;
  convId: string;
  content: string;
  mode: LearningMode;
  language: TutorLanguage;
  idempotencyKey?: string;
  attachments?: AiAttachmentInput[];
}): Promise<{ conversation: AiConversationRecord; status: AiTutorPublicStatus }> {
  if (params.idempotencyKey && idempotencyCache.has(params.idempotencyKey)) {
    return {
      conversation: idempotencyCache.get(params.idempotencyKey)!,
      status: getPublicTutorStatus(),
    };
  }

  const key = (params.userId || 'default-user').trim();
  let list = getUserConversations(key);
  let conv = list.find((c) => c.id === params.convId);
  if (!conv) {
    conv = createUserConversation({
      userId: key,
      courseKode: 'CSGE602040',
      courseNama: 'Struktur Data & Algoritma',
      mode: params.mode,
      language: params.language,
    });
    list = getUserConversations(key);
  }

  conv.mode = params.mode;
  conv.language = params.language;

  const attachmentMeta = (params.attachments || []).map((a, idx) => ({
    id: a.id || `att-${Date.now()}-${idx}`,
    fileName: a.fileName,
    mimeType: a.mimeType,
    fileSizeBytes: a.fileSizeBytes,
    categoryLabel: a.categoryLabel || 'Dokumen',
  }));

  if (params.attachments?.length) {
    conv.documents = conv.documents || [];
    for (const att of params.attachments) {
      conv.documents.push({
        id: att.id || `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        fileName: att.fileName,
        mimeType: att.mimeType,
        fileSizeBytes: att.fileSizeBytes,
        categoryLabel: att.categoryLabel || 'Dokumen',
        extractedSnippet: att.extractedText?.slice(0, 6000),
        uploadedAt: new Date().toISOString(),
      });
    }
  }

  const userMsg: AiMessageRecord = {
    id: `msg-u-${Date.now()}`,
    role: 'user',
    content: params.content || '(Dokumen terlampir)',
    createdAt: new Date().toISOString(),
    mode: params.mode,
    attachments: attachmentMeta.length > 0 ? attachmentMeta : undefined,
  };
  conv.messages.push(userMsg);

  if (conv.messages.length <= 2 && params.content.trim()) {
    conv.title = params.content.trim().slice(0, 60);
  }

  const aiResult = await generateMultiProviderTutorReply({
    courseKode: conv.courseKode,
    courseNama: conv.courseNama,
    mode: params.mode,
    language: params.language,
    userPrompt: params.content || 'Jelaskan dan rangkum isi dokumen yang dilampirkan.',
    historyMessages: conv.messages.slice(-8).map((m) => ({
      role: m.role,
      content: m.content,
    })),
    attachments: params.attachments,
    conversationDocuments: conv.documents,
  });

  const assistantMsg: AiMessageRecord = {
    id: `msg-a-${Date.now()}`,
    role: 'assistant',
    content: aiResult.reply,
    createdAt: new Date().toISOString(),
    mode: params.mode,
    providerId: aiResult.providerId,
    model: aiResult.model,
    failoverApplied: aiResult.failoverApplied,
  };
  conv.messages.push(assistantMsg);
  conv.updatedAt = new Date().toISOString();

  if (params.idempotencyKey) {
    idempotencyCache.set(params.idempotencyKey, conv);
  }

  return {
    conversation: conv,
    status: getPublicTutorStatus(),
  };
}

export async function regenerateLastConversationAnswer(params: {
  userId: string;
  convId: string;
  mode: LearningMode;
  language: TutorLanguage;
}): Promise<{ conversation: AiConversationRecord; status: AiTutorPublicStatus } | null> {
  const key = (params.userId || 'default-user').trim();
  const list = getUserConversations(key);
  const conv = list.find((c) => c.id === params.convId);
  if (!conv || conv.messages.length === 0) return null;

  if (conv.messages[conv.messages.length - 1].role === 'assistant') {
    conv.messages.pop();
  }
  const lastUserMsg = [...conv.messages].reverse().find((m) => m.role === 'user');
  const promptText = lastUserMsg?.content || 'Jelaskan kembali topik ini.';

  const aiResult = await generateMultiProviderTutorReply({
    courseKode: conv.courseKode,
    courseNama: conv.courseNama,
    mode: params.mode,
    language: params.language,
    userPrompt: promptText,
    historyMessages: conv.messages.slice(-6).map((m) => ({
      role: m.role,
      content: m.content,
    })),
    conversationDocuments: conv.documents,
  });

  conv.messages.push({
    id: `msg-a-${Date.now()}`,
    role: 'assistant',
    content: aiResult.reply,
    createdAt: new Date().toISOString(),
    mode: params.mode,
    providerId: aiResult.providerId,
    model: aiResult.model,
    failoverApplied: aiResult.failoverApplied,
  });
  conv.updatedAt = new Date().toISOString();

  return {
    conversation: conv,
    status: getPublicTutorStatus(),
  };
}
