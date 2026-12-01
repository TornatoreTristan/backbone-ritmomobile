import { apiRequest, apiUpload } from '@/services/api';
import type { InvoiceStatus } from '@/services/invoices';
import { normalizeForSearch } from '@/services/search';
import type { InterventionStatus } from '@/services/technician';

export type FolderStatus = 'draft' | 'lead' | 'deal' | 'archived';

export type FolderCategory =
  | 'document'
  | 'diagnostic'
  | 'photo'
  | 'invoice'
  | 'quote'
  | 'contract'
  | 'other';

export type FolderPrestation = {
  id: string;
  name: string;
  iconUrl: string | null;
  // Prix de la ligne : renvoyés au staff uniquement, par les backends qui
  // exposent l'édition des prestations. Absents sinon.
  productId?: string | null;
  quantity?: number;
  unitPriceTtc?: number | string;
  supplementTtc?: number | string;
  supplementLabel?: string | null;
  totalTtc?: number | string;
  /** Diagnostic au prix de la grille : son prix dépend du pack, pas de la ligne seule. */
  isGridPriced?: boolean;
};

export type Folder = {
  id: string;
  reference: string;
  status: FolderStatus;
  clientName: string;
  clientEmail: string | null;
  finalPriceTtc: string | null;
  propertyAddress: string | null;
  prestations: FolderPrestation[];
  /** Date de règlement (paiement enregistré). null tant que non payé. */
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export function folderMatchesQuery(folder: Folder, normalizedQuery: string): boolean {
  if (!normalizedQuery) return true;
  return (
    normalizeForSearch(folder.reference).includes(normalizedQuery) ||
    normalizeForSearch(folder.clientName).includes(normalizedQuery) ||
    normalizeForSearch(folder.propertyAddress).includes(normalizedQuery)
  );
}

export type QuoteStatus =
  | 'draft'
  | 'pending'
  | 'sent'
  | 'accepted'
  | 'rejected'
  | 'expired'
  | 'converted'
  | 'canceled';

export type { InvoiceStatus } from '@/services/invoices';
export type { InterventionStatus } from '@/services/technician';

export type FolderInterventionSummary = {
  id: string;
  status: InterventionStatus;
  scheduledAt: string | null;
  durationMinutes: number;
  completedAt: string | null;
  technicianName: string | null;
  technicianEmail: string | null;
  technicianPhone: string | null;
  technicianAvatarUrl: string | null;
};

export type FolderQuoteSummary = {
  id: string;
  reference: string;
  status: QuoteStatus;
  amountTtc: number;
  issueDate: string | null;
  validUntil: string | null;
  publicToken: string | null;
};

export type FolderInvoiceSummary = {
  id: string;
  reference: string;
  status: InvoiceStatus;
  amountTtc: number;
  amountPaid: number;
  issueDate: string | null;
  dueDate: string | null;
  /** URL signée pour ouvrir le PDF, ou null si non disponible. */
  url: string | null;
};

export type TransactionType = 'vente' | 'location' | 'travaux';
export type OwnershipType = 'copropriete' | 'individuel';
export type MissionType =
  | 'diagnostic'
  | 'audit'
  | 'formation'
  | 'conseil'
  | 'custom_quote'
  | 'other';

export type FolderDetail = Folder & {
  clientPhone: string | null;
  clientAddress: string | null;
  clientCity: string | null;
  clientPostalCode: string | null;
  finalPriceHt: string | null;
  originalPriceHt: number | null;
  originalPriceTtc: number | null;
  discountAmountHt: number | null;
  discountAmountTtc: number | null;
  discountPercent: number | null;
  partnerNotes: string | null;
  // Champs bruts éditables (adresse du bien décomposée, accès, notes).
  // Optionnels : absents des backends antérieurs à PATCH /api/v1/folders/:id.
  address?: string | null;
  postalCode?: string | null;
  city?: string | null;
  residenceName?: string | null;
  floor?: string | null;
  door?: string | null;
  lotNumber?: string | null;
  onSiteContactName?: string | null;
  onSiteContactPhone?: string | null;
  accessConditions?: string | null;
  notes?: string | null;
  clientComments?: string | null;
  // Caractéristiques du bien et mission. Absents des backends antérieurs à
  // l'édition étendue (prestations, prix, facturation).
  propertyType?: string | null;
  ownershipType?: OwnershipType | null;
  transactionType?: TransactionType | null;
  missionType?: MissionType | null;
  surfaceArea?: number | string | null;
  roomCount?: number | null;
  constructionYear?: number | null;
  hasGas?: boolean;
  hasElectricity?: boolean;
  // Réservés au staff (présents si `canEdit` et backend à jour).
  organizationId?: string;
  /** Défini (true/false) dès que le backend sait éditer prestations et prix. */
  originalPriceTtcIsManual?: boolean;
  salesPersonId?: string | null;
  salesPersonName?: string | null;
  billingDifferent?: boolean;
  billingIsCompany?: boolean;
  billingCompanyName?: string | null;
  billingFirstName?: string | null;
  billingLastName?: string | null;
  billingEmail?: string | null;
  billingPhone?: string | null;
  billingAddress?: string | null;
  billingPostalCode?: string | null;
  billingCity?: string | null;
  billingSiret?: string | null;
  billingVatNumber?: string | null;
  /** true si l'utilisateur (staff de l'org) peut modifier le dossier. */
  canEdit?: boolean;
  quotes: FolderQuoteSummary[];
  invoices: FolderInvoiceSummary[];
  interventions: FolderInterventionSummary[];
};

export type FolderFile = {
  id: string;
  name: string;
  originalName: string;
  mimeType: string;
  size: number;
  category: FolderCategory;
  createdAt: string;
  /** URL signée pour ouvrir/télécharger le fichier. */
  url: string;
};

type FoldersResponse = {
  success: boolean;
  data: Folder[];
};

type FolderDetailResponse = {
  success: boolean;
  data: FolderDetail;
};

type FolderFilesResponse = {
  success: boolean;
  data: FolderFile[];
};

export async function getMyFolders(): Promise<Folder[]> {
  const response = await apiRequest<FoldersResponse>('/api/v1/me/folders');
  return response.data;
}

export async function getFolderById(id: string): Promise<FolderDetail> {
  const response = await apiRequest<FolderDetailResponse>(`/api/v1/folders/${id}`);
  return response.data;
}

/** Statuts qu'un membre staff peut appliquer depuis le mobile (pas de retour en brouillon). */
export type EditableFolderStatus = Exclude<FolderStatus, 'draft'>;

export type FolderUpdatePayload = {
  clientName?: string;
  clientEmail?: string | null;
  clientPhone?: string | null;
  clientAddress?: string | null;
  clientCity?: string | null;
  clientPostalCode?: string | null;
  address?: string | null;
  postalCode?: string;
  city?: string | null;
  residenceName?: string | null;
  floor?: string | null;
  door?: string | null;
  lotNumber?: string | null;
  onSiteContactName?: string | null;
  onSiteContactPhone?: string | null;
  accessConditions?: string | null;
  notes?: string | null;
  clientComments?: string | null;
  status?: EditableFolderStatus;
  propertyType?: string;
  ownershipType?: OwnershipType | null;
  transactionType?: TransactionType;
  missionType?: MissionType;
  surfaceArea?: number | null;
  roomCount?: number | null;
  constructionYear?: number | null;
  hasGas?: boolean;
  hasElectricity?: boolean;
  salesPersonId?: string | null;
  billingDifferent?: boolean;
  billingIsCompany?: boolean;
  billingCompanyName?: string | null;
  billingFirstName?: string | null;
  billingLastName?: string | null;
  billingEmail?: string | null;
  billingPhone?: string | null;
  billingAddress?: string | null;
  billingPostalCode?: string | null;
  billingCity?: string | null;
  billingSiret?: string | null;
  billingVatNumber?: string | null;
  /** Remise en % ; `null` retire la remise. Jamais envoyée avec `finalPriceTtc`. */
  discountPercent?: number | null;
  /** Prix final TTC saisi à la main (> 0). */
  finalPriceTtc?: number;
};

/** Effet d'un changement de prix sur la facturation du dossier. */
export type FolderPriceSync = {
  /** `caseA` / `caseB` : le lien de paiement a été régénéré. */
  paymentLink: 'none' | 'caseA' | 'caseB';
  oldAmountTtc: number | null;
  newAmountTtc: number;
  alreadyPaidTtc: number | null;
  remainingToPayTtc: number | null;
  newPaymentLinkUrl: string | null;
  /** Une facture déjà émise garde son ancien montant. */
  issuedInvoiceKept: boolean;
  supplementaryInvoiceCreated: boolean;
  stripeError: string | null;
};

export type FolderMutationResult = {
  folder: FolderDetail;
  /** `null` avec un backend antérieur à l'édition des prix. */
  priceSync: FolderPriceSync | null;
};

type FolderMutationResponse = FolderDetailResponse & { priceSync?: FolderPriceSync | null };

async function mutateFolder(
  endpoint: string,
  method: 'POST' | 'PATCH' | 'DELETE',
  body?: unknown,
): Promise<FolderMutationResult> {
  const response = await apiRequest<FolderMutationResponse>(endpoint, { method, body });
  return { folder: response.data, priceSync: response.priceSync ?? null };
}

/** PATCH partiel : n'envoyer que les champs modifiés. Renvoie le dossier à jour. */
export function updateFolder(
  id: string,
  payload: FolderUpdatePayload,
): Promise<FolderMutationResult> {
  return mutateFolder(`/api/v1/folders/${id}`, 'PATCH', payload);
}

// ==========================================
// Prestations & prix (staff)
// ==========================================

export type FolderProduct = {
  id: string;
  name: string;
  iconUrl: string | null;
  categoryName: string | null;
  pricingType: string;
  /** `null` pour une prestation tarifée par la grille. */
  priceTtc: number | string | null;
};

/** Catalogue des prestations ajoutables au dossier. */
export async function getFolderProducts(folderId: string): Promise<FolderProduct[]> {
  const response = await apiRequest<{ success: boolean; data: FolderProduct[] }>(
    `/api/v1/folders/${folderId}/products`,
  );
  return response.data;
}

export type NewFolderItem =
  | { productId: string }
  | { name: string; unitPriceTtc: number; quantity?: number };

export function addFolderItem(folderId: string, item: NewFolderItem): Promise<FolderMutationResult> {
  return mutateFolder(`/api/v1/folders/${folderId}/items`, 'POST', item);
}

export type FolderItemUpdate = {
  quantity?: number;
  unitPriceTtc?: number;
  supplementTtc?: number;
  supplementLabel?: string | null;
};

export function updateFolderItem(
  folderId: string,
  itemId: string,
  update: FolderItemUpdate,
): Promise<FolderMutationResult> {
  return mutateFolder(`/api/v1/folders/${folderId}/items/${itemId}`, 'PATCH', update);
}

export function removeFolderItem(folderId: string, itemId: string): Promise<FolderMutationResult> {
  return mutateFolder(`/api/v1/folders/${folderId}/items/${itemId}`, 'DELETE');
}

/** Retarifie les prestations selon la grille (après un changement du bien). */
export function recalculateFolderPrices(folderId: string): Promise<FolderMutationResult> {
  return mutateFolder(`/api/v1/folders/${folderId}/recalculate-prices`, 'POST');
}

export async function getFolderFiles(folderId: string): Promise<FolderFile[]> {
  const response = await apiRequest<FolderFilesResponse>(`/api/v1/folders/${folderId}/files`);
  return response.data;
}

export type FolderReport = {
  id: string;
  filename: string;
  size: number;
  createdAt: string | null;
  /** URL signée temporaire pour ouvrir le PDF (sans auth). */
  url: string;
};

type FolderReportsResponse = {
  success: boolean;
  data: FolderReport[];
};

export async function getFolderReports(folderId: string): Promise<FolderReport[]> {
  const response = await apiRequest<FolderReportsResponse>(
    `/api/v1/folders/${folderId}/reports`,
  );
  return response.data;
}

export type FolderFileCategory = FolderCategory;

type FolderFileUploadResponse = {
  success: boolean;
  data: FolderFile;
};

export async function uploadFolderFile(
  folderId: string,
  file: { uri: string; name: string; mimeType: string },
  category?: FolderFileCategory,
): Promise<FolderFile> {
  const formData = new FormData();
  formData.append('file', {
    uri: file.uri,
    name: file.name,
    type: file.mimeType,
  } as any);
  if (category) {
    formData.append('category', category);
  }
  const response = await apiUpload<FolderFileUploadResponse>(
    `/api/v1/folders/${folderId}/files`,
    formData,
  );
  return response.data;
}
