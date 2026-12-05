import { apiRequest } from '@/services/api';

export type OrganizationMember = {
  id: string;
  fullName: string | null;
  email: string;
};

type MembersResponse = {
  success: boolean;
  data: OrganizationMember[];
};

/** Membres de l'organisation (comptes utilisateurs), pour choisir un commercial. */
export async function getOrganizationMembers(orgId: string): Promise<OrganizationMember[]> {
  const response = await apiRequest<MembersResponse>(`/api/v1/organizations/${orgId}/users`);
  return response.data;
}
