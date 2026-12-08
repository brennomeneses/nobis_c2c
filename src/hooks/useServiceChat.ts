import { useCallback, useEffect, useRef, useState } from 'react';
import { socket } from '../socket';
import { belongsToRoom, canSend, changeServiceStatus, ChatMessage, ChatRoom, displayName, isUuid, loadRoom, loadRooms, mergeMessages, normalizeMessages, otherParticipant } from '../chat/serviceChat';

export function useServiceRooms() {
  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    loadRooms(localStorage.getItem('authToken'), controller.signal).then((data) => { if (active) setRooms(data); }).catch((failure: Error) => {
      if (active && !controller.signal.aborted) setError(failure.message);
    });
    return () => { active = false; controller.abort(); };
  }, []);
  return { rooms, error };
}

export function useServiceChat(uuid: string) {
  const token = localStorage.getItem('authToken');
  const userUuid = localStorage.getItem('userUuid');
  const [room, setRoom] = useState<ChatRoom | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [error, setError] = useState('');
  const [socketError, setSocketError] = useState('');
  const [actionError, setActionError] = useState('');
  const [loading, setLoading] = useState(true);
  const [verified, setVerified] = useState(false);
  const [connected, setConnected] = useState(socket.connected);
  const [changingStatus, setChangingStatus] = useState(false);
  const [writeBlocked, setWriteBlocked] = useState(false);
  const alive = useRef(false);
  const revision = useRef(0);
  const pending = useRef<AbortController | null>(null);
  const mutating = useRef(false);
  const mutationRevision = useRef(0);

  const refresh = useCallback(async () => {
    if (!alive.current || mutating.current) return;
    const current = ++revision.current;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    try {
      if (!isUuid(uuid) || !userUuid) throw new Error('Conversa inválida ou sessão indisponível.');
      const data = await loadRoom(uuid, token, controller.signal);
      if (!data.user.some((user) => user.uuid === userUuid)) throw new Error('Você não participa desta conversa.');
      if (!alive.current || current !== revision.current) return;
      setRoom(data);
      setVerified(true);
      setError('');
    } catch (failure) {
      if (!alive.current || current !== revision.current) return;
      setVerified(false);
      setError((failure as Error).message);
    } finally {
      if (alive.current && current === revision.current) setLoading(false);
    }
  }, [uuid, token, userUuid]);

  useEffect(() => {
    alive.current = true;
    mutationRevision.current++;
    mutating.current = false;
    setChangingStatus(false);
    setRoom(null);
    setMessages([]);
    setVerified(false);
    setLoading(true);
    setWriteBlocked(false);
    void refresh();
    const interval = setInterval(() => { if (!document.hidden) void refresh(); }, 30_000);
    const onFocus = () => { if (!document.hidden) void refresh(); };
    window.addEventListener('focus', onFocus);
    return () => {
      alive.current = false;
      mutationRevision.current++;
      revision.current++;
      pending.current?.abort();
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [refresh]);

  const roomId = room?.id;
  const authorizedUuid = room?.uuid;
  const onPersisted = useCallback((saved: ChatMessage) => {
    if (authorizedUuid && belongsToRoom(saved, { uuid: authorizedUuid, id: roomId! })) {
      setMessages((current) => mergeMessages(current, [saved]));
    }
  }, [authorizedUuid, roomId]);

  useEffect(() => {
    if (!authorizedUuid) return;
    let active = true;
    const join = () => {
      setConnected(true);
      setSocketError('');
      socket.emit('user:chat', { userUuid, messageRoomUuid: authorizedUuid }, (history: unknown) => {
        if (active) setMessages((current) => mergeMessages(normalizeMessages(history), current));
      });
    };
    const onMessage = (saved: ChatMessage) => {
      if (active && normalizeMessages(saved).length) onPersisted(saved);
    };
    const onError = (failure: { event?: string; code?: string }) => {
      if (!active) return;
      setSocketError(failure?.event === 'message' ? 'Não foi possível enviar a mensagem. O texto foi mantido.' : 'Não foi possível acessar o histórico desta conversa.');
      if (['ROOM_READ_ONLY', 'SERVICE_NOT_FOUND', 'SERVICE_AMBIGUOUS', 'SERVICE_STATUS_INVALID', 'ROOM_ACCESS_DENIED', 'CHAT_STORAGE_UNSUPPORTED'].includes(failure?.code || '')) {
        setWriteBlocked(true);
        void refresh();
      }
    };
    const onConnectError = () => { setConnected(false); setSocketError('Não foi possível conectar ao chat.'); };
    const onDisconnect = () => { setConnected(false); };
    socket.on('connect', join);
    socket.on('message', onMessage);
    socket.on('chat:error', onError);
    socket.on('connect_error', onConnectError);
    socket.on('disconnect', onDisconnect);
    const auth = socket.auth as { token?: string };
    if (auth.token !== token) { socket.disconnect(); socket.auth = { token }; }
    if (socket.connected) join(); else socket.connect();
    return () => {
      active = false;
      socket.off('connect', join);
      socket.off('message', onMessage);
      socket.off('chat:error', onError);
      socket.off('connect_error', onConnectError);
      socket.off('disconnect', onDisconnect);
    };
  }, [authorizedUuid, roomId, userUuid, token, refresh, onPersisted]);

  const currentUser = room?.user.find((user) => user.uuid === userUuid);
  const canManage = verified && !!room?.service && currentUser?.id !== undefined && room.service.userId === currentUser.id;
  const changeStatus = async (status: 'active' | 'cancelled') => {
    if (!canManage || !room?.service || room.service.status !== 'pending' || mutating.current) return;
    mutating.current = true;
    const operation = ++mutationRevision.current;
    const serviceUuid = room.service.uuid;
    revision.current++;
    pending.current?.abort();
    setChangingStatus(true);
    setActionError('');
    try {
      await changeServiceStatus(room.service.uuid, status, token);
      if (alive.current && operation === mutationRevision.current) {
        setRoom((current) => current?.service?.uuid === serviceUuid ? { ...current, service: { ...current.service, status } } : current);
        setWriteBlocked(false);
      }
    } catch (failure) {
      if (alive.current && operation === mutationRevision.current) setActionError((failure as Error).message);
    } finally {
      if (operation === mutationRevision.current) {
        mutating.current = false;
        if (alive.current) { setChangingStatus(false); await refresh(); }
      }
    }
  };

  return {
    room, messages, userUuid, otherUser: room ? otherParticipant(room, userUuid) : null,
    ownName: displayName(currentUser), loading, error, socketError, actionError, refresh,
    status: room?.service?.status ?? null, canManage, changeStatus, changingStatus,
    writable: verified && connected && !writeBlocked && canSend(room?.service?.status), onPersisted,
  };
}
