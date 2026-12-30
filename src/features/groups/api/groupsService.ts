import { api } from 'src/api/client';
import { generateUuid } from 'src/offline/utils/uuid';
import {
  CreateGroupPayload,
  GroupDTO,
  GroupInvitationDTO,
  GroupMemberDTO,
  GroupSplitTransactionDTO,
  GroupTransferDTO,
  TransferGroupFundsPayload,
  UpdateGroupPayload,
} from 'src/types';

export const listGroups = async (): Promise<GroupDTO[]> => {
  const res = await api.get<GroupDTO[]>('/groups');
  return res.data;
};

export const listGroupInvitations = async (): Promise<GroupInvitationDTO[]> => {
  const res = await api.get<GroupInvitationDTO[]>('/groups/invitations');
  return res.data;
};

export const respondGroupInvitation = async (payload: {
  memberId: string;
  accept: boolean;
}): Promise<void> => {
  await api.post(`/groups/invitations/${payload.memberId}/respond`, {
    accept: payload.accept,
  });
};

export const createGroup = async (
  payload: CreateGroupPayload
): Promise<GroupDTO> => {
  const res = await api.post<GroupDTO>('/groups', {
    ...payload,
    id: payload.id ?? generateUuid(),
  });
  return res.data;
};

export const updateGroup = async (payload: {
  groupId: string;
  data: UpdateGroupPayload;
}): Promise<GroupDTO> => {
  const res = await api.put<GroupDTO>(
    `/groups/${payload.groupId}`,
    payload.data
  );
  return res.data;
};

export const deleteGroup = async (groupId: string): Promise<void> => {
  await api.delete(`/groups/${groupId}`);
};

export const inviteGroupMember = async (payload: {
  groupId: string;
  email: string;
}): Promise<GroupMemberDTO> => {
  const res = await api.post<GroupMemberDTO>(
    `/groups/${payload.groupId}/invite`,
    { email: payload.email }
  );
  return res.data;
};

export const removeGroupMember = async (payload: {
  groupId: string;
  memberUserId: string;
}): Promise<void> => {
  await api.delete(
    `/groups/${payload.groupId}/members/${payload.memberUserId}`
  );
};

export const listGroupSplits = async (
  groupId: string
): Promise<GroupSplitTransactionDTO[]> => {
  const res = await api.get<GroupSplitTransactionDTO[]>(
    `/groups/${groupId}/splits`
  );
  return res.data;
};

export const transferGroupFunds = async (payload: {
  groupId: string;
  data: TransferGroupFundsPayload;
}): Promise<GroupTransferDTO> => {
  const res = await api.post<GroupTransferDTO>(
    `/groups/${payload.groupId}/transfers`,
    {
      ...payload.data,
      id: payload.data.id ?? generateUuid(),
    }
  );
  return res.data;
};

export const listGroupTransfers = async (
  groupId: string
): Promise<GroupTransferDTO[]> => {
  const res = await api.get<GroupTransferDTO[]>(`/groups/${groupId}/transfers`);
  return res.data;
};
