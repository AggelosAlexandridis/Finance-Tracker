// The server is the source of truth. Each save names the revision it was based on and the server
// refuses it (409) if someone saved in between, so an old tab can never overwrite newer data.
// localStorage keeps a copy so edits survive the server being unreachable.

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { dataKey, rejectedKey, userFetch } from './api';
import { createId, normalizeDoc } from './calc';
import { samePlans } from './samePlans';
import type { Doc } from './types';

type StoredDoc = Doc & { dirty?: boolean };
type Status = 'loading' | 'saving' | 'saved' | 'local' | 'conflict' | 'error';

const RETRY_MS = 5000;
const UNDO_LIMIT = 100;
const TYPING_MERGE_MS = 1000;

// Lets this tab's final save (sent while it closes) follow its own unconfirmed save; see server/src/store.ts.
const CLIENT_ID = createId();
let saveCount = 0;

const saveBody = (doc: Doc, rev: number) => JSON.stringify({ ...doc, rev, client: CLIENT_ID, seq: ++saveCount });

class SignedOut extends Error {}

// Before accounts there was one copy per browser. It belongs to the first account, which took over the existing plans.
function adoptOldCopy(userId: number) {
  if (userId !== 1) return;
  for (const [oldKey, key] of [['tracker-data-v1', dataKey(userId)], ['tracker-rejected-change', rejectedKey(userId)]]) {
    const old = localStorage.getItem(oldKey);
    if (old == null) continue;
    if (localStorage.getItem(key) == null) localStorage.setItem(key, old);
    localStorage.removeItem(oldKey);
  }
}

function readLocal(userId: number): StoredDoc | null {
  try {
    adoptOldCopy(userId);
    return JSON.parse(localStorage.getItem(dataKey(userId)) || 'null');
  } catch {
    return null;
  }
}

function writeLocal(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

async function getServer(userId: number): Promise<Doc | null> {
  const response = await userFetch(userId, '/api/data', { cache: 'no-store' });
  if (response.status === 401) throw new SignedOut();
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

export function useTrackerData(userId: number) {
  const [data, setData] = useState<Doc | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [needsLogin, setNeedsLogin] = useState(false);
  const [loadKey, setLoadKey] = useState(0);
  const [epoch, setEpoch] = useState(0);
  const [undoCounts, setUndoCounts] = useState({ undo: 0, redo: 0 });

  const rev = useRef(0);
  const dataRef = useRef<Doc | null>(null);
  const skipSave = useRef(true);

  const pending = useRef<Doc | null>(null);
  const inflight = useRef<Doc | null>(null);
  const saving = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushRef = useRef<() => Promise<void>>(async () => {});

  const past = useRef<Doc[]>([]);
  const future = useRef<Doc[]>([]);
  const lastCommitAt = useRef(0);
  const lastWasTyping = useRef(false);

  const syncUndoCounts = () => setUndoCounts({ undo: past.current.length, redo: future.current.length });

  const adoptServer = useCallback((server: Doc | null) => {
    const doc = normalizeDoc(server);
    rev.current = Number(server?.rev) || 0;
    skipSave.current = true;
    pending.current = null;
    writeLocal(dataKey(userId), { ...doc, rev: rev.current });

    dataRef.current = doc;
    past.current = [];
    future.current = [];
    setUndoCounts({ undo: 0, redo: 0 });

    setData(doc);
    setEpoch((current) => current + 1);
  }, [userId]);

  const stopTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  const schedule = (delayMs: number) => {
    stopTimer();
    timer.current = setTimeout(() => {
      timer.current = null;
      flushRef.current();
    }, delayMs);
  };

  const flush = useCallback(async () => {
    stopTimer();
    if (saving.current || !pending.current) return;

    const doc = pending.current;
    saving.current = true;
    pending.current = null;
    inflight.current = doc;
    let stopRetrying = false;

    try {
      const response = await userFetch(userId, '/api/data', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: saveBody(doc, rev.current),
      });

      if (response.status === 409) {
        const { current } = await response.json();
        writeLocal(rejectedKey(userId), { at: new Date().toISOString(), data: pending.current ?? doc });
        adoptServer(current);
        setStatus('conflict');
        return;
      }

      if (response.status === 401) {
        pending.current ??= doc;
        stopRetrying = true;
        setNeedsLogin(true);
        return;
      }

      if (response.status >= 400 && response.status < 500) {
        pending.current ??= doc;
        stopRetrying = true;
        setStatus('error');
        return;
      }

      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      rev.current = (await response.json()).rev;
      writeLocal(dataKey(userId), { ...(pending.current || doc), rev: rev.current, ...(pending.current ? { dirty: true } : {}) });
      setStatus(pending.current ? 'saving' : 'saved');
    } catch {
      pending.current ??= doc;
      setStatus('local');
      schedule(RETRY_MS);
    } finally {
      saving.current = false;
      inflight.current = null;
      if (pending.current && !timer.current && !stopRetrying) schedule(300);
    }
  }, [adoptServer, userId]);

  flushRef.current = flush;

  useEffect(() => stopTimer, []);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const stored = readLocal(userId);
      const dirty = !!stored?.dirty;
      const local: StoredDoc | null = stored && { ...stored };
      if (local) delete local.dirty;

      let server: Doc | null = null;
      let serverOk = false;
      try {
        server = await getServer(userId);
        serverOk = true;
      } catch (error) {
        if (error instanceof SignedOut) {
          if (!cancelled) setNeedsLogin(true);
          return;
        }
      }
      if (cancelled) return;

      if (!serverOk) {
        rev.current = Number(local?.rev) || 0;
        skipSave.current = true;
        dataRef.current = normalizeDoc(local);
        setData(dataRef.current);
        setStatus('local');
        if (local && dirty) {
          pending.current = dataRef.current;
          schedule(RETRY_MS);
        }
        return;
      }

      // Keep this browser's copy when it has edits nobody has saved over, or when the server is empty.
      const serverRev = Number(server?.rev) || 0;
      const keepLocal =
        local && (!server || ((Number(local.rev) || 0) === serverRev && (dirty || (local.updatedAt || 0) > (server.updatedAt || 0))));

      if (keepLocal) {
        rev.current = server ? serverRev : 0;
        skipSave.current = false;
        dataRef.current = normalizeDoc(local);
        setData(dataRef.current);
        return;
      }

      const lostEdits = local && dirty && !samePlans(normalizeDoc(local).plans, normalizeDoc(server).plans);
      if (lostEdits) writeLocal(rejectedKey(userId), { at: new Date().toISOString(), data: local });
      adoptServer(server);
      setStatus('saved');
    })();

    return () => {
      cancelled = true;
    };
  }, [adoptServer, loadKey, userId]);

  useEffect(() => {
    if (!data) return;
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }

    writeLocal(dataKey(userId), { ...data, rev: rev.current, dirty: true });
    pending.current = data;
    setStatus('saving');
    if (!saving.current) schedule(500);
  }, [data, userId]);

  useEffect(() => {
    const refresh = async () => {
      if (document.visibilityState !== 'visible' || pending.current || saving.current) return;
      const revBefore = rev.current;

      try {
        const server = await getServer(userId);
        if (rev.current !== revBefore || pending.current || saving.current) return;
        if (server && (Number(server.rev) || 0) !== rev.current) {
          adoptServer(server);
          setStatus('saved');
        }
      } catch (error) {
        if (error instanceof SignedOut) setNeedsLogin(true);
      }
    };

    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [adoptServer, userId]);

  useEffect(() => {
    // keepalive outlives the page like sendBeacon, but can send JSON to another host (CORS); bodies are capped at 64 KB
    const saveOnClose = () => {
      const doc = pending.current || inflight.current;
      if (!doc) return;
      try {
        userFetch(userId, '/api/data', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: saveBody(doc, rev.current) }).catch(() => {});
      } catch {
        // too large for keepalive: the edit stays in this browser and is offered back on the next visit
      }
    };

    window.addEventListener('pagehide', saveOnClose);
    return () => window.removeEventListener('pagehide', saveOnClose);
  }, [userId]);

  const saveNow = useCallback(async () => {
    while (saving.current) await new Promise((resolve) => setTimeout(resolve, 50));
    await flushRef.current();
    return !pending.current;
  }, []);

  const signedIn = useCallback(() => {
    setNeedsLogin(false);
    if (!dataRef.current) setLoadKey((current) => current + 1);
    else if (pending.current) flushRef.current();
    else setStatus('saved');
  }, []);

  const commit = useCallback((next: Doc, { mergeTyping = true } = {}) => {
    const previous = dataRef.current;
    const now = Date.now();

    const typing = typeof window !== 'undefined' && window.event?.type === 'input';
    const merge = mergeTyping && typing && lastWasTyping.current && now - lastCommitAt.current < TYPING_MERGE_MS && past.current.length;
    if (previous && !merge) {
      past.current.push(previous);
      if (past.current.length > UNDO_LIMIT) past.current.shift();
    }

    lastWasTyping.current = typing;
    lastCommitAt.current = now;
    future.current = [];
    next.updatedAt = now;
    dataRef.current = next;
    setData(next);
    syncUndoCounts();
  }, []);

  const update = useCallback(
    (mutate: (doc: Doc) => unknown) => {
      if (!dataRef.current) return;
      const next = structuredClone(dataRef.current);
      mutate(next);
      commit(next);
    },
    [commit],
  );

  const replace = useCallback((doc: unknown) => commit(normalizeDoc(doc), { mergeTyping: false }), [commit]);

  const step = (from: RefObject<Doc[]>, to: RefObject<Doc[]>) => {
    const target = from.current.pop();
    if (!target || !dataRef.current) return null;

    const previous = dataRef.current;
    const next = { ...target, updatedAt: Date.now() };
    to.current.push(previous);
    lastCommitAt.current = 0;
    dataRef.current = next;
    setData(next);
    syncUndoCounts();
    return { previous, next };
  };

  const undo = useCallback(() => step(past, future), []);

  const redo = useCallback(() => step(future, past), []);

  const dismissConflict = useCallback(() => setStatus('saved'), []);

  return { data, status, epoch, update, replace, dismissConflict, undo, redo, canUndo: undoCounts.undo > 0, canRedo: undoCounts.redo > 0, needsLogin, signedIn, saveNow };
}
