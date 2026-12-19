import { api } from 'src/api/client';
import {
  CreateGroupPayload,
  GroupDTO,
  GroupInvitationDTO,
  GroupMemberDTO,
  GroupShareDTO,
  GroupSharesResponseDTO,
  GroupTransferDTO,
  SharedResourceType,
  ShareResourcePayload,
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
  const res = await api.post<GroupDTO>('/groups', payload);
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

export const shareResourceWithGroup = async (payload: {
  groupId: string;
  data: ShareResourcePayload;
}): Promise<GroupShareDTO[]> => {
  const res = await api.post<GroupShareDTO[]>(
    `/groups/${payload.groupId}/shares`,
    payload.data
  );
  return res.data;
};

export const listGroupShares = async (
  groupId: string,
  year: number,
  month: number
): Promise<GroupSharesResponseDTO> => {
  const res = await api.get<GroupSharesResponseDTO>(
    `/groups/${groupId}/shares`,
    { params: { year, month } }
  );
  return res.data;
};

export const listSharesByResource = async (
  resourceType: SharedResourceType,
  resourceId: string
): Promise<GroupShareDTO[]> => {
  const res = await api.get<GroupShareDTO[]>('/groups/shares/by-resource', {
    params: { resourceType, resourceId },
  });
  return res.data;
};

export const revokeGroupShare = async (payload: {
  groupId: string;
  shareId: string;
}): Promise<void> => {
  await api.delete(`/groups/${payload.groupId}/shares/${payload.shareId}`);
};

export const transferGroupFunds = async (payload: {
  groupId: string;
  data: TransferGroupFundsPayload;
}): Promise<GroupTransferDTO> => {
  const res = await api.post<GroupTransferDTO>(
    `/groups/${payload.groupId}/transfers`,
    payload.data
  );
  return res.data;
};

export const listGroupTransfers = async (
  groupId: string
): Promise<GroupTransferDTO[]> => {
  const res = await api.get<GroupTransferDTO[]>(`/groups/${groupId}/transfers`);
  return res.data;
};
