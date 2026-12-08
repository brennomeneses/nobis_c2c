import type { Socket } from 'socket.io-client';
import baseUrl from '../components/assets/schemas/baseUrl';

export interface ChatUser {
  id?: number;
  uuid: string;
  fullName?: string | null;
  full_name?: string | null;
  avatar?: string | null;
}

export interface ChatMessage {
  id: number;
  content?: string | null;
  filename?: string | null;
  sender?: ChatUser | null;
  rooms?: { uuid?: string } | null;
  room_id?: number;
  created_at?: string | null;
  createdAt?: string | null;
}

export interface ChatRoom {
  id: number;
  uuid: string;
  user: ChatUser[];
  service: {
    uuid: string;
    status?: string | null;
    userId?: number;
    ratingQuality?: number | string | null;
  } | null;
  messages?: ChatMessage | ChatMessage[] | null;
  updatedAt?: string | null;
  createdAt?: string | null;
}

export const isUuid = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export const canSend = (status: unknown) => status === 'pending' || status === 'active';
export const canViewAttachments = (status: unknown) => ['active', 'cancelled', 'completed'].includes(String(status));
export const displayName = (user?: ChatUser | null) => user?.full_name || user?.fullName || 'Usuário indisponível';
const statusLabels: Record<string, string> = {
  pending: 'Aguardando aceitação', active: 'Em andamento',
  cancelled: 'Solicitação recusada ou cancelada', completed: 'Serviço concluído',
};
export const statusLabel = (status: unknown) => Object.prototype.hasOwnProperty.call(statusLabels, String(status))
  ? statusLabels[String(status)] : 'Conversa em modo de leitura';

export function normalizeMessages(value: ChatRoom['messages'] | unknown): ChatMessage[] {
  const items = Array.isArray(value) ? value : value ? [value] : [];
  return items.filter((item): item is ChatMessage =>
    typeof item === 'object' && item !== null && typeof item.id === 'number');
}

export function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]) {
  const byId = new Map(current.map((item) => [item.id, item]));
  for (const item of incoming) byId.set(item.id, item);
  return [...byId.values()].sort((a, b) => a.id - b.id);
}

export function belongsToRoom(item: ChatMessage, room: Pick<ChatRoom, 'uuid' | 'id'>) {
  return item.rooms?.uuid ? item.rooms.uuid === room.uuid : item.room_id === room.id;
}

export function otherParticipant(room: ChatRoom, ownUuid: string | null) {
  if (!ownUuid || !room.user.some((user) => user.uuid === ownUuid)) return null;
  return room.user.find((user) => user.uuid !== ownUuid) || null;
}

export function roomDate(room: ChatRoom) {
  const last = normalizeMessages(room.messages)[0];
  const value = last?.created_at || last?.createdAt || room.updatedAt || room.createdAt;
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString('pt-BR') : '';
}

export class ChatHttpError extends Error {
  constructor(public status: number, text: string) { super(text); }
}

async function requestJson(path: string, token: string | null, options: RequestInit = {}): Promise<any> {
  if (!token) throw new ChatHttpError(401, 'Sua sessão expirou. Entre novamente.');
  const controller = new AbortController();
  const abort = () => controller.abort();
  options.signal?.addEventListener('abort', abort, { once: true });
  if (options.signal?.aborted) controller.abort();
  const timeout = setTimeout(abort, 10_000);
  try {
    const response = await fetch(`${baseUrl}${path}`, {
      ...options, signal: controller.signal,
      headers: { Authorization: `Bearer ${token}`, ...options.headers },
      cache: 'no-store',
    });
    if (!response.ok) {
      const messages: Record<number, string> = {
        401: 'Sua sessão expirou. Entre novamente.',
        403: 'Você não tem permissão para esta ação.',
        404: 'Conversa ou serviço não encontrado.',
        406: 'Não foi possível alterar esta solicitação. Atualize a página e tente novamente.',
        409: 'A solicitação mudou ou esta ação não está disponível. Atualize e tente novamente.',
      };
      throw new ChatHttpError(response.status, messages[response.status] || 'Não foi possível concluir a solicitação. Tente novamente.');
    }
    return await response.json();
  } catch (error) {
    if (error instanceof ChatHttpError) throw error;
    throw new Error('Não foi possível confirmar a resposta. Verifique sua conexão e tente novamente.');
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener('abort', abort);
  }
}

export function parseRoom(value: any): ChatRoom {
  if (!value || !isUuid(value.uuid) || !Array.isArray(value.user)) throw new Error('Resposta de conversa inválida.');
  return { ...value, user: value.user.filter((user: any) => user && isUuid(user.uuid)), service: value.service || null };
}

export async function loadRoom(uuid: string, token: string | null, signal?: AbortSignal) {
  const room = parseRoom(await requestJson(`/services/room/${uuid}/status`, token, { signal }));
  if (room.uuid.toLowerCase() !== uuid.toLowerCase()) throw new Error('Resposta de conversa inválida.');
  return room;
}

export async function loadRooms(token: string | null, signal?: AbortSignal) {
  const rooms = await requestJson('/services/rooms/all', token, { signal });
  if (!Array.isArray(rooms)) throw new Error('Não foi possível carregar as conversas.');
  return rooms.map(parseRoom);
}

export async function requestService(providerUuid: string, token: string | null, key: string) {
  const data = await requestJson(`/services/${providerUuid}`, token, { headers: { 'Idempotency-Key': key } });
  if (!isUuid(data?.room)) throw new Error('A solicitação não retornou uma sala válida. Tente novamente com a mesma solicitação.');
  return data.room as string;
}

export async function changeServiceStatus(uuid: string, status: 'active' | 'cancelled', token: string | null) {
  const data = await requestJson(`/services/${uuid}/status`, token, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }),
  });
  if (data?.uuid !== uuid || data.status !== status) throw new Error('Não foi possível confirmar a alteração. Atualize a conversa.');
  return data;
}

function newUuid() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const intentStorageKey = (user: string, provider: string) => `nobis:service-intent:${user}:${provider}`;
export function requestIntent(user: string, provider: string, fresh = false) {
  try {
    const existing = sessionStorage.getItem(intentStorageKey(user, provider));
    if (!fresh && isUuid(existing)) return existing;
  } catch { /* Private browsing may disable storage; the component also retains its key. */ }
  const key = newUuid();
  try { sessionStorage.setItem(intentStorageKey(user, provider), key); } catch { /* Retain in memory. */ }
  return key;
}
export function finishRequestIntent(user: string, provider: string) {
  try { sessionStorage.removeItem(intentStorageKey(user, provider)); } catch { /* No stored intent. */ }
}

interface MessagePayload { message: string; filename: string | null; messageRoomUuid: string; userUuid: string }
export function sendConfirmedMessage(socket: Socket, payload: MessagePayload, signal: AbortSignal): Promise<ChatMessage> {
  return new Promise((resolve, reject) => {
    if (!socket.connected) { reject(new Error('O chat está desconectado. Seu texto foi mantido.')); return; }
    let settled = false;
    let broadcast: ChatMessage | undefined;
    const finish = (error?: Error, saved?: ChatMessage) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.off('message', onMessage);
      socket.off('chat:error', onError);
      socket.off('disconnect', onDisconnect);
      signal.removeEventListener('abort', onAbort);
      if (error) reject(error); else resolve(saved!);
    };
    const onMessage = (item: ChatMessage) => {
      if (normalizeMessages(item).length && item?.rooms?.uuid === payload.messageRoomUuid && item.sender?.uuid === payload.userUuid &&
          (item.content || '') === payload.message && (item.filename || null) === payload.filename) broadcast = item;
    };
    const onError = (error: { event?: string }) => {
      if (error?.event === 'message') finish(new Error('A mensagem não foi enviada. Seu texto foi mantido. Atualize o status da conversa.'));
    };
    const onDisconnect = () => finish(new Error('A conexão foi interrompida. Confira o histórico antes de tentar novamente.'));
    const onAbort = () => finish(new Error('Envio interrompido.'));
    const timer = setTimeout(() => {
      // Legacy servers may broadcast a persisted message without acknowledging.
      // Never retry automatically: the server has no message idempotency contract.
      if (broadcast) finish(undefined, broadcast);
      else finish(new Error('Não foi possível confirmar o envio. Seu texto foi mantido; confira o histórico antes de tentar novamente.'));
    }, 10_000);
    socket.on('message', onMessage);
    socket.on('chat:error', onError);
    socket.on('disconnect', onDisconnect);
    signal.addEventListener('abort', onAbort, { once: true });
    if (signal.aborted) { onAbort(); return; }
    try {
      socket.emit('message', payload, (ack: { ok?: boolean; message?: ChatMessage }) => {
        const saved = normalizeMessages(ack?.message)[0];
        if (ack?.ok && saved && saved.rooms?.uuid === payload.messageRoomUuid) finish(undefined, saved);
        else finish(new Error('A mensagem não foi confirmada. Seu texto foi mantido.'));
      });
    } catch { finish(new Error('Não foi possível enviar a mensagem. Seu texto foi mantido.')); }
  });
}
