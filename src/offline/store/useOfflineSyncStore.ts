import { create } from 'zustand';
import {
  clearUserOfflineStorage,
  getBootstrapStorage,
  getUserOfflineStorage,
} from '../storage/mmkvStorage';
import {
  OutboxOperation,
  SyncConflictDTO,
  SyncItemStatus,
} from '../types';

const OUTBOX_KEY = 'outbox:ops';
const CONFLICTS_KEY = 'sync:conflicts';

export function coalesceOutboxOperation(
  existing: OutboxOperation[],
  incoming: OutboxOperation
): OutboxOperation[] {
  const next = [...existing];
  const idx = next.findIndex(
    (op) =>
      op.entityType === incoming.entityType && op.entityId === incoming.entityId
  );

  if (idx === -1) {
    next.push(incoming);
    return next;
  }

  const prev = next[idx];

  // CREATE + UPDATE / PATCH_STATUS -> stay CREATE with merged payload
  if (
    prev.action === 'CREATE' &&
    (incoming.action === 'UPDATE' || incoming.action === 'PATCH_STATUS')
  ) {
    next[idx] = {
      ...prev,
      opId: incoming.opId,
      payload: { ...(prev.payload || {}), ...(incoming.payload || {}) },
      clientTimestamp: incoming.clientTimestamp,
      monthKey: incoming.monthKey ?? prev.monthKey,
    };
    return next;
  }

  // CREATE + DELETE -> cancel out completely
  if (prev.action === 'CREATE' && incoming.action === 'DELETE') {
    next.splice(idx, 1);
    return next;
  }

  // UPDATE / PATCH_STATUS + UPDATE / PATCH_STATUS -> keep original BASE ancestor
  if (
    (prev.action === 'UPDATE' || prev.action === 'PATCH_STATUS') &&
    (incoming.action === 'UPDATE' || incoming.action === 'PATCH_STATUS')
  ) {
    next[idx] = {
      ...prev,
      opId: incoming.opId,
      action: 'UPDATE',
      payload: { ...(prev.payload || {}), ...(incoming.payload || {}) },
      clientTimestamp: incoming.clientTimestamp,
      monthKey: incoming.monthKey ?? prev.monthKey,
    };
    return next;
  }

  // UPDATE / PATCH_STATUS + DELETE -> become DELETE keeping original BASE ancestor
  if (
    (prev.action === 'UPDATE' || prev.action === 'PATCH_STATUS') &&
    incoming.action === 'DELETE'
  ) {
    next[idx] = {
      ...prev,
      opId: incoming.opId,
      action: 'DELETE',
      payload: null,
      clientTimestamp: incoming.clientTimestamp,
      monthKey: incoming.monthKey ?? prev.monthKey,
    };
    return next;
  }

  // Default fallback: replace with latest op
  next[idx] = incoming;
  return next;
}

export function buildEntityStatusMap(
  outbox: OutboxOperation[],
  openConflicts: SyncConflictDTO[],
  isSyncing: boolean,
  syncingOpIds: Set<string> = new Set()
): Record<string, SyncItemStatus> {
  const map: Record<string, SyncItemStatus> = {};

  for (const op of outbox) {
    if (isSyncing && syncingOpIds.has(op.opId)) {
      map[op.entityId] = 'syncing';
    } else {
      map[op.entityId] = 'pending';
    }
  }

  // Conflict takes highest visual priority
  for (const conflict of openConflicts) {
    if (conflict.status === 'OPEN') {
      map[conflict.entityId] = 'conflict';
    }
  }

  return map;
}

function persistOutbox(userId: string | null, outbox: OutboxOperation[]): void {
  if (!userId) return;
  getUserOfflineStorage(userId).setJSON(OUTBOX_KEY, outbox);
}

function persistConflicts(
  userId: string | null,
  conflicts: SyncConflictDTO[]
): void {
  if (!userId) return;
  getUserOfflineStorage(userId).setJSON(CONFLICTS_KEY, conflicts);
}

interface OfflineSyncState {
  activeUserId: string | null;
  isOnline: boolean;
  isSyncing: boolean;
  syncingOpIds: string[];
  outbox: OutboxOperation[];
  openConflicts: SyncConflictDTO[];
  entityStatusMap: Record<string, SyncItemStatus>;
  hydrateForUser: (userId: string) => void;
  clearForLogout: () => void;
  setOnline: (online: boolean) => void;
  setSyncing: (syncing: boolean, opIds?: string[]) => void;
  enqueueOperation: (op: OutboxOperation) => void;
  markOperationsApplied: (opIds: string[]) => void;
  removeOutboxByEntityId: (entityId: string) => void;
  setOpenConflicts: (conflicts: SyncConflictDTO[]) => void;
  upsertConflicts: (incoming: SyncConflictDTO[]) => void;
  removeConflict: (conflictId: string) => void;
  getPendingMonthKeys: () => Set<string>;
  hasPendingOperationForEntity: (entityId: string) => boolean;
}

export const useOfflineSyncStore = create<OfflineSyncState>((set, get) => ({
  activeUserId: null,
  isOnline: true,
  isSyncing: false,
  syncingOpIds: [],
  outbox: [],
  openConflicts: [],
  entityStatusMap: {},

  hydrateForUser: (userId) => {
    const current = get().activeUserId;
    if (current === userId) return;

    const storage = getUserOfflineStorage(userId);
    const outbox = storage.getJSON<OutboxOperation[]>(OUTBOX_KEY) ?? [];
    const openConflicts =
      storage.getJSON<SyncConflictDTO[]>(CONFLICTS_KEY) ?? [];
    const entityStatusMap = buildEntityStatusMap(outbox, openConflicts, false);

    set({
      activeUserId: userId,
      outbox,
      openConflicts,
      entityStatusMap,
      isSyncing: false,
      syncingOpIds: [],
    });
  },

  clearForLogout: () => {
    const userId = get().activeUserId;
    if (userId) {
      clearUserOfflineStorage(userId);
    }
    getBootstrapStorage().removeKey('last_user');
    set({
      activeUserId: null,
      isSyncing: false,
      syncingOpIds: [],
      outbox: [],
      openConflicts: [],
      entityStatusMap: {},
    });
  },

  setOnline: (isOnline) => set({ isOnline }),

  setSyncing: (isSyncing, opIds = []) =>
    set((state) => ({
      isSyncing,
      syncingOpIds: isSyncing ? opIds : [],
      entityStatusMap: buildEntityStatusMap(
        state.outbox,
        state.openConflicts,
        isSyncing,
        new Set(isSyncing ? opIds : [])
      ),
    })),

  enqueueOperation: (op) =>
    set((state) => {
      const nextOutbox = coalesceOutboxOperation(state.outbox, op);
      persistOutbox(state.activeUserId, nextOutbox);
      return {
        outbox: nextOutbox,
        entityStatusMap: buildEntityStatusMap(
          nextOutbox,
          state.openConflicts,
          state.isSyncing,
          new Set(state.syncingOpIds)
        ),
      };
    }),

  markOperationsApplied: (opIds) =>
    set((state) => {
      if (opIds.length === 0) return state;
      const applied = new Set(opIds);
      const nextOutbox = state.outbox.filter((op) => !applied.has(op.opId));
      persistOutbox(state.activeUserId, nextOutbox);
      return {
        outbox: nextOutbox,
        entityStatusMap: buildEntityStatusMap(
          nextOutbox,
          state.openConflicts,
          state.isSyncing,
          new Set(state.syncingOpIds)
        ),
      };
    }),

  removeOutboxByEntityId: (entityId) =>
    set((state) => {
      const nextOutbox = state.outbox.filter((op) => op.entityId !== entityId);
      persistOutbox(state.activeUserId, nextOutbox);
      return {
        outbox: nextOutbox,
        entityStatusMap: buildEntityStatusMap(
          nextOutbox,
          state.openConflicts,
          state.isSyncing,
          new Set(state.syncingOpIds)
        ),
      };
    }),

  setOpenConflicts: (conflicts) =>
    set((state) => {
      const onlyOpen = conflicts.filter((c) => c.status === 'OPEN');
      persistConflicts(state.activeUserId, onlyOpen);
      return {
        openConflicts: onlyOpen,
        entityStatusMap: buildEntityStatusMap(
          state.outbox,
          onlyOpen,
          state.isSyncing,
          new Set(state.syncingOpIds)
        ),
      };
    }),

  upsertConflicts: (incoming) =>
    set((state) => {
      const map = new Map<string, SyncConflictDTO>();
      for (const c of state.openConflicts) map.set(c.id, c);
      for (const c of incoming) {
        if (c.status === 'OPEN') {
          map.set(c.id, c);
        } else {
          map.delete(c.id);
        }
      }
      const next = Array.from(map.values());
      persistConflicts(state.activeUserId, next);
      return {
        openConflicts: next,
        entityStatusMap: buildEntityStatusMap(
          state.outbox,
          next,
          state.isSyncing,
          new Set(state.syncingOpIds)
        ),
      };
    }),

  removeConflict: (conflictId) =>
    set((state) => {
      const removed = state.openConflicts.find((c) => c.id === conflictId);
      const nextConflicts = state.openConflicts.filter(
        (c) => c.id !== conflictId
      );
      const nextOutbox = removed
        ? state.outbox.filter((op) => op.entityId !== removed.entityId)
        : state.outbox;
      persistConflicts(state.activeUserId, nextConflicts);
      persistOutbox(state.activeUserId, nextOutbox);
      return {
        openConflicts: nextConflicts,
        outbox: nextOutbox,
        entityStatusMap: buildEntityStatusMap(
          nextOutbox,
          nextConflicts,
          state.isSyncing,
          new Set(state.syncingOpIds)
        ),
      };
    }),

  getPendingMonthKeys: () => {
    const keys = new Set<string>();
    for (const op of get().outbox) {
      if (op.monthKey) keys.add(op.monthKey);
    }
    return keys;
  },

  hasPendingOperationForEntity: (entityId) =>
    get().outbox.some((op) => op.entityId === entityId),
}));
