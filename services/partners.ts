import { apiRequest } from '@/services/api';

export type PartnerType = 'independent' | 'network' | 'agency' | 'notary';

export type NamedRef = { id: string; name: string };

export type PartnerRow = {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  mobile: string | null;
  type: PartnerType;
  network: NamedRef | null;
  agency: NamedRef | null;
  dealsCount: number;
  totalRevenue: number;
  lastDealAt: string | null;
};

/** Affaire d'un partenaire : un dossier, ou une ancienne affaire sans dossier. */
export type PartnerDeal = {
  id: string;
  clientName: string | null;
  /** Renseigné sur les fiches réseau et agence. */
  partnerName: string | null;
  priceTtc: number;
  status: string;
  folderId: string | null;
  folderNumber: string | null;
  interventionDate: string | null;
  createdAt: string | null;
};

export type FidProgramme = { id: string; name: string; type: 'points' | 'discount' };

export type PartnerDetail = {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  mobile: string | null;
  type: PartnerType;
  notes: string | null;
  score: number;
  points: number;
  network: NamedRef | null;
  agency: NamedRef | null;
  fidProgramme: FidProgramme | null;
  /** Compte du portail partenaire ; `activated` une fois l'invitation acceptée. */
  account: { email: string; activated: boolean } | null;
  createdAt: string;
  stats: { dealsCount: number; totalRevenue: number; lastDealAt: string | null };
  deals: PartnerDeal[];
};

export type GroupStats = { partnersCount: number; dealsCount: number; totalRevenue: number };

export type NetworkRow = NamedRef & GroupStats;
export type AgencyRow = NamedRef & GroupStats & { network: NamedRef | null };

type GroupDetail = NamedRef & {
  description: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  partners: PartnerRow[];
  deals: PartnerDeal[];
  stats: GroupStats;
};

export type NetworkDetail = GroupDetail & {
  agencies: (NamedRef & { partnersCount: number })[];
};
export type AgencyDetail = GroupDetail & { network: NamedRef | null };

export type PartnerSort = 'createdAt' | 'fullName' | 'dealsCount' | 'totalRevenue' | 'lastDealAt';

export type PartnerListParams = {
  query?: string;
  page?: number;
  sortBy?: PartnerSort;
  sortOrder?: 'asc' | 'desc';
  networkId?: string | null;
};

export type PartnerPage = {
  data: PartnerRow[];
  pagination: { total: number; page: number; limit: number; lastPage: number };
  countByType: Partial<Record<PartnerType, number>>;
};

export type PartnerFormOptions = {
  networks: NamedRef[];
  agencies: (NamedRef & { networkId: string | null })[];
  fidProgrammes: FidProgramme[];
};

export type PartnerPayload = {
  fullName?: string;
  type?: PartnerType;
  email?: string | null;
  phone?: string | null;
  mobile?: string | null;
  networkId?: string | null;
  agencyId?: string | null;
  fidProgrammeId?: string | null;
  notes?: string | null;
};

type Envelope<T> = { success: boolean; data: T };

const base = (organizationId: string) => `/api/v1/organizations/${organizationId}`;

export async function getPartners(
  organizationId: string,
  params: PartnerListParams = {},
): Promise<PartnerPage> {
  const search = new URLSearchParams();
  if (params.query) search.set('query', params.query);
  if (params.page) search.set('page', String(params.page));
  if (params.sortBy) search.set('sortBy', params.sortBy);
  if (params.sortOrder) search.set('sortOrder', params.sortOrder);
  if (params.networkId) search.set('networkId', params.networkId);
  const suffix = search.toString();
  return apiRequest<PartnerPage>(`${base(organizationId)}/partners${suffix ? `?${suffix}` : ''}`);
}

export async function getPartner(organizationId: string, partnerId: string): Promise<PartnerDetail> {
  const response = await apiRequest<Envelope<PartnerDetail>>(
    `${base(organizationId)}/partners/${partnerId}`,
  );
  return response.data;
}

export async function getPartnerFormOptions(organizationId: string): Promise<PartnerFormOptions> {
  const response = await apiRequest<Envelope<PartnerFormOptions>>(
    `${base(organizationId)}/partners/form-options`,
  );
  return response.data;
}

export async function createPartner(
  organizationId: string,
  payload: PartnerPayload & { fullName: string; type: PartnerType; sendInvitation: boolean },
): Promise<PartnerDetail> {
  const response = await apiRequest<Envelope<PartnerDetail>>(`${base(organizationId)}/partners`, {
    method: 'POST',
    body: payload,
  });
  return response.data;
}

export async function updatePartner(
  organizationId: string,
  partnerId: string,
  payload: PartnerPayload,
): Promise<PartnerDetail> {
  const response = await apiRequest<Envelope<PartnerDetail>>(
    `${base(organizationId)}/partners/${partnerId}`,
    { method: 'PATCH', body: payload },
  );
  return response.data;
}

/** Envoie (ou renvoie) l'e-mail d'invitation au portail partenaire. */
export async function resendPartnerInvitation(
  organizationId: string,
  partnerId: string,
): Promise<void> {
  await apiRequest(`${base(organizationId)}/partners/${partnerId}/resend-invitation`, {
    method: 'POST',
  });
}

export async function getPartnerNetworks(organizationId: string): Promise<NetworkRow[]> {
  const response = await apiRequest<Envelope<NetworkRow[]>>(
    `${base(organizationId)}/partner-networks`,
  );
  return response.data;
}

export async function getPartnerNetwork(
  organizationId: string,
  networkId: string,
): Promise<NetworkDetail> {
  const response = await apiRequest<Envelope<NetworkDetail>>(
    `${base(organizationId)}/partner-networks/${networkId}`,
  );
  return response.data;
}

export async function getPartnerAgencies(organizationId: string): Promise<AgencyRow[]> {
  const response = await apiRequest<Envelope<AgencyRow[]>>(
    `${base(organizationId)}/partner-agencies`,
  );
  return response.data;
}

export async function getPartnerAgency(
  organizationId: string,
  agencyId: string,
): Promise<AgencyDetail> {
  const response = await apiRequest<Envelope<AgencyDetail>>(
    `${base(organizationId)}/partner-agencies/${agencyId}`,
  );
  return response.data;
}
