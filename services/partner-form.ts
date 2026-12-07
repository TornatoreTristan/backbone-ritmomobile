/**
 * Logique du formulaire partenaire et libellés partagés par les écrans
 * Partenaires. Fichier sans dépendance native : il est testé par Jest.
 */
import type {
  PartnerDetail,
  PartnerFormOptions,
  PartnerPayload,
  PartnerSort,
  PartnerType,
} from '@/services/partners';

export const PARTNER_TYPE_LABELS: Record<PartnerType, string> = {
  independent: 'Indépendant',
  network: 'Réseau',
  agency: 'Agence',
  notary: 'Notaire',
};

export const PARTNER_TYPE_OPTIONS: { value: PartnerType; label: string }[] = (
  ['independent', 'network', 'agency', 'notary'] as const
).map((value) => ({ value, label: PARTNER_TYPE_LABELS[value] }));

export type SortChoice = { key: string; label: string; sortBy: PartnerSort; sortOrder: 'asc' | 'desc' };

export const SORT_CHOICES: SortChoice[] = [
  { key: 'recent', label: 'Plus récents', sortBy: 'createdAt', sortOrder: 'desc' },
  { key: 'name', label: 'Nom (A → Z)', sortBy: 'fullName', sortOrder: 'asc' },
  { key: 'revenue', label: 'Chiffre d’affaires', sortBy: 'totalRevenue', sortOrder: 'desc' },
  { key: 'deals', label: 'Nombre d’affaires', sortBy: 'dealsCount', sortOrder: 'desc' },
  { key: 'lastDeal', label: 'Dernière affaire', sortBy: 'lastDealAt', sortOrder: 'desc' },
];

/** « 12 450 € » : les totaux s'affichent sans centimes. */
export function formatRevenue(value: number | null | undefined): string {
  const rounded = Math.round(Number.isFinite(value) ? (value as number) : 0);
  const grouped = String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${rounded < 0 ? '-' : ''}${grouped} €`;
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count > 1 ? plural : singular}`;
}

const DEAL_STATUS_LABELS: Record<string, string> = {
  draft: 'Brouillon',
  lead: 'Prospect',
  deal: 'Conclu',
  archived: 'Archivé',
  to_schedule: 'À planifier',
  scheduled: 'Planifiée',
  completed: 'Réalisée',
  invoiced: 'Facturée',
  partially_paid: 'Paiement partiel',
  paid: 'Payée',
  refunded: 'Remboursée',
  cancelled: 'Annulée',
};

/** Une affaire est un dossier ou une ancienne affaire : les statuts diffèrent. */
export function dealStatusLabel(status: string): string {
  return DEAL_STATUS_LABELS[status] ?? status;
}

export function initials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

// ==========================================
// Formulaire
// ==========================================

const TEXT_FIELDS = ['fullName', 'email', 'phone', 'mobile', 'notes'] as const;
const LINK_FIELDS = ['networkId', 'agencyId', 'fidProgrammeId'] as const;

export type PartnerTextField = (typeof TEXT_FIELDS)[number];
export type PartnerLinkField = (typeof LINK_FIELDS)[number];
export type PartnerField = PartnerTextField | PartnerLinkField | 'type';

export type PartnerFormValues = Record<PartnerTextField, string> &
  Record<PartnerLinkField, string | null> & { type: PartnerType };

export type PartnerFormErrors = Partial<Record<PartnerField, string>>;

export const EMPTY_PARTNER_FORM: PartnerFormValues = {
  fullName: '',
  email: '',
  phone: '',
  mobile: '',
  notes: '',
  type: 'independent',
  networkId: null,
  agencyId: null,
  fidProgrammeId: null,
};

export function toPartnerFormValues(partner: PartnerDetail): PartnerFormValues {
  return {
    fullName: partner.fullName,
    email: partner.email ?? '',
    phone: partner.phone ?? '',
    mobile: partner.mobile ?? '',
    notes: partner.notes ?? '',
    type: partner.type,
    networkId: partner.network?.id ?? null,
    agencyId: partner.agency?.id ?? null,
    fidProgrammeId: partner.fidProgramme?.id ?? null,
  };
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validatePartnerForm(values: PartnerFormValues): PartnerFormErrors {
  const errors: PartnerFormErrors = {};
  const fullName = values.fullName.trim();
  if (!fullName) errors.fullName = 'Le nom est obligatoire.';
  else if (fullName.length > 255) errors.fullName = '255 caractères maximum.';

  const email = values.email.trim();
  if (email && !EMAIL_PATTERN.test(email)) errors.email = 'Adresse e-mail invalide.';
  if (values.phone.trim().length > 50) errors.phone = '50 caractères maximum.';
  if (values.mobile.trim().length > 50) errors.mobile = '50 caractères maximum.';
  if (values.notes.trim().length > 5000) errors.notes = '5 000 caractères maximum.';
  return errors;
}

const normalizeText = (value: string) => value.trim() || null;

/** Champs dont la valeur diffère de l'état initial. */
export function changedPartnerFields(
  initial: PartnerFormValues,
  current: PartnerFormValues,
): PartnerField[] {
  const changed: PartnerField[] = [];
  for (const field of TEXT_FIELDS) {
    if (normalizeText(initial[field]) !== normalizeText(current[field])) changed.push(field);
  }
  for (const field of LINK_FIELDS) {
    if (initial[field] !== current[field]) changed.push(field);
  }
  if (initial.type !== current.type) changed.push('type');
  return changed;
}

/** Corps du PATCH : uniquement les champs modifiés, un texte vidé devient `null`. */
export function buildPartnerPatch(
  initial: PartnerFormValues,
  current: PartnerFormValues,
): PartnerPayload {
  const payload: PartnerPayload = {};
  for (const field of changedPartnerFields(initial, current)) {
    if (field === 'type') payload.type = current.type;
    else if (field === 'fullName') payload.fullName = current.fullName.trim();
    else if (field === 'networkId' || field === 'agencyId' || field === 'fidProgrammeId') {
      payload[field] = current[field];
    } else payload[field] = normalizeText(current[field]);
  }
  return payload;
}

/** Corps du POST : tous les champs, les textes vides sont omis. */
export function buildPartnerCreation(values: PartnerFormValues, sendInvitation: boolean) {
  const email = normalizeText(values.email);
  return {
    fullName: values.fullName.trim(),
    type: values.type,
    email,
    phone: normalizeText(values.phone),
    mobile: normalizeText(values.mobile),
    notes: normalizeText(values.notes),
    networkId: values.networkId,
    agencyId: values.agencyId,
    fidProgrammeId: values.fidProgrammeId,
    // Sans adresse, il n'y a personne à inviter.
    sendInvitation: sendInvitation && email !== null,
  };
}

const FIELDS: readonly string[] = [...TEXT_FIELDS, ...LINK_FIELDS, 'type'];

/** Erreurs de champ renvoyées par le serveur (422), avec leur message s'il est fourni. */
export function extractPartnerServerErrors(data: unknown): PartnerFormErrors | null {
  const list = (data as { errors?: { field?: string; message?: string }[] } | null)?.errors;
  if (!Array.isArray(list)) return null;
  const errors: PartnerFormErrors = {};
  for (const item of list) {
    if (item.field && FIELDS.includes(item.field)) {
      errors[item.field as PartnerField] = item.message || 'Valeur refusée par le serveur.';
    }
  }
  return Object.keys(errors).length > 0 ? errors : null;
}

/** Agences proposées : celles du réseau choisi, ou toutes sans réseau choisi. */
export function agenciesForNetwork(
  agencies: PartnerFormOptions['agencies'],
  networkId: string | null,
): PartnerFormOptions['agencies'] {
  if (!networkId) return agencies;
  return agencies.filter((agency) => agency.networkId === networkId || agency.networkId === null);
}

/**
 * Changer de réseau retire l'agence si elle appartient à un autre réseau :
 * sinon la fiche garderait une agence incohérente, invisible dans le sélecteur.
 */
export function withNetwork(
  values: PartnerFormValues,
  networkId: string | null,
  agencies: PartnerFormOptions['agencies'],
): PartnerFormValues {
  const agency = agencies.find((item) => item.id === values.agencyId);
  const keepsAgency = !agency || !networkId || !agency.networkId || agency.networkId === networkId;
  return { ...values, networkId, agencyId: keepsAgency ? values.agencyId : null };
}
