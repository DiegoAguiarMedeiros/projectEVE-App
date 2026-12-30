import { api } from 'src/api/client';
import {
  ConflictResolution,
  OutboxOperation,
  SyncConflictDTO,
  SyncPushResultItem,
} from 'src/offline/types';

export interface SyncPushResponse {
  results: SyncPushResultItem[];
  openConflicts: SyncConflictDTO[];
}

export const pushSyncBatch = (operations: OutboxOperation[]) =>
  api.post<SyncPushResponse>('/sync/push', { operations });

export const getOpenConflicts = () =>
  api.get<{ conflicts: SyncConflictDTO[] }>('/sync/conflicts');

export const resolveConflict = (
  id: string,
  payload: {
    resolution: ConflictResolution;
    customPayload?: Record<string, any> | null;
  }
) =>
  api.post<{
    conflict: SyncConflictDTO;
    updatedSnapshot?: Record<string, any> | null;
  }>(`/sync/conflicts/${id}/resolve`, payload);
