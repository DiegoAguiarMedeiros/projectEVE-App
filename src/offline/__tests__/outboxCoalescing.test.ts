import {
  buildEntityStatusMap,
  coalesceOutboxOperation,
} from '../store/useOfflineSyncStore';
import { OutboxOperation, SyncConflictDTO } from '../types';

const makeOp = (overrides: Partial<OutboxOperation>): OutboxOperation => ({
  opId: 'op-1',
  entityType: 'transactions',
  entityId: 'tx-1',
  action: 'CREATE',
  payload: { description: 'Café', amount: 10 },
  clientTimestamp: 1000,
  ...overrides,
});

describe('Outbox Coalescing & Entity Status Map', () => {
  it('merges CREATE + UPDATE into a single CREATE with updated payload', () => {
    const initial = [makeOp({ opId: 'op-1', action: 'CREATE', payload: { description: 'Café', amount: 10 } })];
    const next = coalesceOutboxOperation(
      initial,
      makeOp({ opId: 'op-2', action: 'UPDATE', payload: { amount: 15 }, clientTimestamp: 2000 })
    );

    expect(next).toHaveLength(1);
    expect(next[0].action).toBe('CREATE');
    expect(next[0].payload).toEqual({ description: 'Café', amount: 15 });
  });

  it('cancels out CREATE + DELETE on the same offline entity', () => {
    const initial = [makeOp({ opId: 'op-1', action: 'CREATE' })];
    const next = coalesceOutboxOperation(
      initial,
      makeOp({ opId: 'op-2', action: 'DELETE', payload: null, clientTimestamp: 2000 })
    );

    expect(next).toHaveLength(0);
  });

  it('keeps original baseVersion and baseSnapshot on UPDATE + UPDATE', () => {
    const baseSnapshot = { id: 'tx-1', description: 'Original', amount: 50 };
    const initial = [
      makeOp({
        opId: 'op-1',
        action: 'UPDATE',
        baseVersion: 3,
        baseSnapshot,
        payload: { description: 'Edit 1' },
      }),
    ];
    const next = coalesceOutboxOperation(
      initial,
      makeOp({
        opId: 'op-2',
        action: 'UPDATE',
        baseVersion: 99, // should NOT overwrite original baseVersion
        baseSnapshot: { id: 'tx-1', description: 'Stale' },
        payload: { amount: 75 },
        clientTimestamp: 2000,
      })
    );

    expect(next).toHaveLength(1);
    expect(next[0].action).toBe('UPDATE');
    expect(next[0].baseVersion).toBe(3);
    expect(next[0].baseSnapshot).toEqual(baseSnapshot);
    expect(next[0].payload).toEqual({ description: 'Edit 1', amount: 75 });
  });

  it('converts UPDATE + DELETE into DELETE preserving original BASE ancestor', () => {
    const baseSnapshot = { id: 'tx-1', description: 'Original', amount: 50 };
    const initial = [
      makeOp({
        opId: 'op-1',
        action: 'UPDATE',
        baseVersion: 2,
        baseSnapshot,
        payload: { amount: 60 },
      }),
    ];
    const next = coalesceOutboxOperation(
      initial,
      makeOp({ opId: 'op-2', action: 'DELETE', payload: null, clientTimestamp: 2000 })
    );

    expect(next).toHaveLength(1);
    expect(next[0].action).toBe('DELETE');
    expect(next[0].baseVersion).toBe(2);
    expect(next[0].baseSnapshot).toEqual(baseSnapshot);
  });

  it('prioritizes conflict > syncing > pending in buildEntityStatusMap', () => {
    const outbox = [
      makeOp({ opId: 'op-1', entityId: 'tx-1' }),
      makeOp({ opId: 'op-2', entityId: 'tx-2' }),
      makeOp({ opId: 'op-3', entityId: 'tx-3' }),
    ];
    const conflicts: SyncConflictDTO[] = [
      {
        id: 'c-1',
        userId: 'u-1',
        opId: 'op-1',
        entityType: 'transactions',
        entityId: 'tx-1',
        action: 'UPDATE',
        conflictKind: 'FIELD_COLLISION',
        baseVersion: 1,
        remoteVersion: 2,
        baseSnapshot: null,
        localSnapshot: null,
        remoteSnapshot: null,
        autoMergedSnapshot: null,
        conflictingFields: ['amount'],
        errorCode: null,
        status: 'OPEN',
        resolution: null,
        resolvedAt: null,
        createdAt: new Date().toISOString(),
      },
    ];

    const statusMap = buildEntityStatusMap(
      outbox,
      conflicts,
      true,
      new Set(['op-2'])
    );

    expect(statusMap['tx-1']).toBe('conflict');
    expect(statusMap['tx-2']).toBe('syncing');
    expect(statusMap['tx-3']).toBe('pending');
  });
});
