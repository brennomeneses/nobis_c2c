import baseUrl from '../components/assets/schemas/baseUrl';

export interface ServicePolicyResponse {
  user: {
    uuid: string;
    fullName?: string | null;
    avatar?: string | null;
    role?: string | null;
    subscriptionId?: string | null;
    subscriptionType?: string | null;
  };
  servicesUnlimited?: boolean;
  tokens?: number | null;
}

export interface ExistingSubscription {
  status?: string;
  lastFourDigits?: string;
  brand?: string;
}

export interface SubscriptionCardUpdate {
  card: { holderName: string; number: string; expMonth: number; expYear: number; cvv: string };
  billing_address: { line1: string; line2?: string; zipCode: string; city: string; state: string; country: string };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const hasUnlimitedServices = (data: ServicePolicyResponse | null) => data?.servicesUnlimited === true;
export const hasExistingSubscription = (data: ServicePolicyResponse | null) =>
  typeof data?.user.subscriptionId === 'string' && data.user.subscriptionId.trim().length > 0;

async function request(path: string, token: string | null, options: RequestInit = {}): Promise<unknown> {
  if (!token) throw new Error('Sua sessão expirou. Entre novamente.');
  const controller = new AbortController();
  const abort = () => controller.abort();
  options.signal?.addEventListener('abort', abort, { once: true });
  if (options.signal?.aborted) controller.abort();
  const timer = setTimeout(abort, 10_000);
  try {
    const response = await fetch(`${baseUrl}${path}`, {
      ...options, signal: controller.signal, cache: 'no-store',
      headers: { Authorization: `Bearer ${token}`, ...options.headers },
    });
    if (!response.ok) {
      throw new Error(response.status === 401
        ? 'Sua sessão expirou. Entre novamente.'
        : 'Não foi possível concluir a solicitação. Tente novamente mais tarde.');
    }
    if (options.method === 'PUT' || options.method === 'DELETE') return;
    return await response.json();
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', abort);
  }
}

export async function loadServicePolicy(token: string | null, signal?: AbortSignal): Promise<ServicePolicyResponse> {
  const data = await request('/users', token, { signal });
  if (!isRecord(data) || !isRecord(data.user) || typeof data.user.uuid !== 'string') {
    throw new Error('Não foi possível consultar os dados da conta.');
  }
  return data as unknown as ServicePolicyResponse;
}

export async function loadExistingSubscription(token: string | null, signal?: AbortSignal): Promise<ExistingSubscription> {
  const data = await request('/payments', token, { signal });
  if (!isRecord(data)) throw new Error('Não foi possível consultar a assinatura.');
  const card = isRecord(data.card) ? data.card : {};
  return {
    status: typeof data.status === 'string' ? data.status : undefined,
    lastFourDigits: typeof card.last_four_digits === 'string' && /^\d{4}$/.test(card.last_four_digits)
      ? card.last_four_digits : undefined,
    brand: typeof card.brand === 'string' ? card.brand : undefined,
  };
}

export async function updateSubscriptionCard(token: string | null, payload: SubscriptionCardUpdate) {
  await request('/payments/0', token, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  });
}

export async function cancelExistingSubscription(token: string | null) {
  await request('/payments/0', token, { method: 'DELETE' });
}
