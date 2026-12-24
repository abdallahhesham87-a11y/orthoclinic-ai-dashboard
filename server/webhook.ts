export interface RedFlagWebhookPayload {
  event_type: 'new_case';
  case_id: string;
  red_flag_status: 'YES';
  is_synthetic: boolean;
  dashboard_url: string;
}

export interface RedFlagWebhookResult {
  attempted: boolean;
  sent: boolean;
  status?: number;
  reason?: string;
}

export interface WebhookInput {
  caseId: string;
  redFlagStatus: string;
  isSynthetic: boolean;
  dashboardUrl: string;
}

export interface SendWebhookOptions {
  webhookUrl?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 5000;

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === 'localhost.localdomain' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }

  // IPv6 loopback, unspecified, link-local, and unique local ranges
  if (host.includes(':')) {
    if (
      host === '::1' ||
      host === '::' ||
      host.startsWith('fe80:') ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('::ffff:127.') ||
      host.startsWith('::ffff:10.') ||
      host.startsWith('::ffff:169.254.') ||
      host.startsWith('::ffff:192.168.')
    ) {
      return true;
    }
    const v4Mapped172 = host.match(/^::ffff:172\.(\d{1,3})\./);
    if (v4Mapped172) {
      const second = Number(v4Mapped172[1]);
      if (second >= 16 && second <= 31) return true;
    }
    return false;
  }

  // Dotted IPv4 checks
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }

  return false;
}

export function resolveRedFlagWebhookUrl(
  env: Record<string, string | undefined> = process.env
): string {
  return String(env.ORTHOCLINIC_RED_FLAG_WEBHOOK_URL ?? '').trim();
}

export function isRedFlagWebhookConfigured(
  env: Record<string, string | undefined> = process.env
): boolean {
  return resolveRedFlagWebhookUrl(env).length > 0;
}

export function validateWebhookUrl(
  rawUrl: string
): { ok: true; url: string } | { ok: false; reason: string } {
  const trimmed = String(rawUrl ?? '').trim();
  if (!trimmed) {
    return { ok: false, reason: 'webhook_not_configured' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: 'invalid_webhook_url' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, reason: 'webhook_must_use_https' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'webhook_credentials_not_allowed' };
  }
  if (isPrivateOrLocalHostname(parsed.hostname)) {
    return { ok: false, reason: 'webhook_host_not_allowed' };
  }

  return { ok: true, url: parsed.toString() };
}

export function buildDashboardUrl(appUrl?: string, fallbackOrigin?: string): string {
  const candidates = [appUrl, fallbackOrigin];
  for (const candidate of candidates) {
    const trimmed = String(candidate ?? '').trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        // Strip query/hash to avoid leaking arbitrary request params
        return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
      }
    } catch {
      // Try next candidate
    }
  }
  return '';
}

export function buildRedFlagWebhookPayload(input: WebhookInput): RedFlagWebhookPayload {
  const normalizedStatus = String(input.redFlagStatus ?? '').trim().toUpperCase();
  if (normalizedStatus !== 'YES') {
    throw new Error('Red-flag webhook payload requires explicit red_flag_status = YES.');
  }

  const caseId = String(input.caseId ?? '').trim();
  if (!caseId) {
    throw new Error('Red-flag webhook payload requires a non-empty case_id.');
  }

  return {
    event_type: 'new_case',
    case_id: caseId,
    red_flag_status: 'YES',
    is_synthetic: Boolean(input.isSynthetic),
    dashboard_url: String(input.dashboardUrl ?? '').trim(),
  };
}

export async function sendRedFlagWebhook(
  input: WebhookInput,
  options: SendWebhookOptions = {}
): Promise<RedFlagWebhookResult> {
  if (String(input.redFlagStatus ?? '').trim().toUpperCase() !== 'YES') {
    return { attempted: false, sent: false, reason: 'not_red_flag' };
  }

  const rawUrl =
    options.webhookUrl !== undefined ? String(options.webhookUrl).trim() : resolveRedFlagWebhookUrl();
  if (!rawUrl) {
    return { attempted: false, sent: false, reason: 'webhook_not_configured' };
  }

  const validation = validateWebhookUrl(rawUrl);
  if (!validation.ok) {
    return { attempted: false, sent: false, reason: validation.reason };
  }

  const payload = buildRedFlagWebhookPayload(input);
  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchFn(validation.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
      redirect: 'error',
    });

    if (!response.ok) {
      return {
        attempted: true,
        sent: false,
        status: response.status,
        reason: `webhook_http_${response.status}`,
      };
    }

    return {
      attempted: true,
      sent: true,
      status: response.status,
    };
  } catch (err) {
    const isAbort =
      err instanceof Error && (err.name === 'AbortError' || err.message.toLowerCase().includes('abort'));
    return {
      attempted: true,
      sent: false,
      reason: isAbort ? 'webhook_timeout' : 'webhook_network_error',
    };
  } finally {
    clearTimeout(timer);
  }
}
