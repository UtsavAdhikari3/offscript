import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { defaultSettings, type Broadcast, type Control, type Health } from '../../../shared/schema';
import { api, setToken } from '../services/api';
export const emptyBroadcast: Broadcast = {
  revision: 0,
  match: null,
  settings: defaultSettings,
  visible: true,
  frozen: false,
  delayed: false,
  lastSuccess: null,
  publishedAt: null,
};
export function useBroadcast() {
  const [state, setState] = useState<Broadcast>(emptyBroadcast);
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    const socket = io();
    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('broadcast:state', (next: Broadcast) =>
      setState((prev) => (next.revision >= prev.revision ? next : prev)),
    );
    return () => {
      socket.disconnect();
    };
  }, []);
  return { state, connected };
}
export function useStudio() {
  const { state: broadcast, connected } = useBroadcast();
  const [control, setControl] = useState<Control>({
    revision: 0,
    draft: null,
    settings: defaultSettings,
    overrides: [],
    selectedSport: 'cricket',
    undoCount: 0,
  });
  const ref = useRef(control);
  ref.current = control;
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [notice, setNotice] = useState('');
  const [health, setHealth] = useState<Health[]>([]);
  const accept = useCallback((next: Control) => {
    setControl((prev) => (next.revision >= prev.revision ? next : prev));
    if (next.revision >= ref.current.revision) ref.current = next;
  }, []);
  useEffect(() => {
    let disposed = false;
    let cleanup = () => {};
    api<{ token: string; control: Control }>('/session')
      .then((session) => {
        if (disposed) return;
        setToken(session.token);
        accept(session.control);
        setReady(true);
        const socket = io('/control', { auth: { token: session.token } });
        socket.on('control:state', accept);
        cleanup = () => socket.disconnect();
      })
      .catch((e) => setNotice(e.message));
    return () => {
      disposed = true;
      cleanup();
    };
  }, [accept]);
  const refreshHealth = useCallback(
    () =>
      api<Health[]>('/providers/status')
        .then(setHealth)
        .catch(() => {}),
    [],
  );
  useEffect(() => {
    void refreshHealth();
    const timer = setInterval(refreshHealth, 15000);
    return () => clearInterval(timer);
  }, [refreshHealth]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 6000);
    return () => clearTimeout(timer);
  }, [notice]);
  const command = async (
    path: string,
    body: Record<string, unknown> = {},
    message = '',
    method = 'POST',
  ) => {
    if (busyRef.current || !ready) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const r = await api<{ control: Control }>(
        '/broadcast/' + path,
        { ...body, revision: ref.current.revision },
        method,
      );
      accept(r.control);
      if (message) setNotice(message);
      return true;
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Unable to complete action');
      await api<{ control: Control }>('/session')
        .then((r) => accept(r.control))
        .catch(() => {});
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
  return {
    broadcast,
    connected,
    control,
    ready,
    busy,
    command,
    notice,
    setNotice,
    health,
    refreshHealth,
  };
}
