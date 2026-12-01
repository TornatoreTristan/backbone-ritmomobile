/**
 * Modèle du formulaire de modification d'un dossier : valeurs, diff envoyé au
 * backend, validation locale et messages liés aux prix.
 *
 * Fichier sans dépendance native ni appel réseau : il est testé par Jest.
 */
import type {
  EditableFolderStatus,
  FolderDetail,
  FolderPriceSync,
  FolderStatus,
  FolderUpdatePayload,
  MissionType,
  OwnershipType,
  TransactionType,
} from '@/services/folders';
import { parseDecimal, parseInteger } from '@/services/quote-wizard-numbers';

// ==========================================
// Champs
// ==========================================

export const BASE_TEXT_FIELDS = [
  'clientName',
  'clientEmail',
  'clientPhone',
  'clientAddress',
  'clientPostalCode',
  'clientCity',
  'address',
  'postalCode',
  'city',
  'residenceName',
  'floor',
  'door',
  'lotNumber',
  'onSiteContactName',
  'onSiteContactPhone',
  'accessConditions',
  'notes',
  'clientComments',
] as const;

export const BILLING_TEXT_FIELDS = [
  'billingCompanyName',
  'billingFirstName',
  'billingLastName',
  'billingEmail',
  'billingPhone',
  'billingAddress',
  'billingPostalCode',
  'billingCity',
  'billingSiret',
  'billingVatNumber',
] as const;

/** Saisis comme du texte, envoyés comme des nombres (`null` si vidés). */
export const NUMBER_FIELDS = ['surfaceArea', 'roomCount', 'constructionYear'] as const;

export const CHOICE_FIELDS = [
  'propertyType',
  'transactionType',
  'missionType',
  'ownershipType',
  'salesPersonId',
] as const;

export const TOGGLE_FIELDS = [
  'hasGas',
  'hasElectricity',
  'billingDifferent',
  'billingIsCompany',
] as const;

export type BaseTextField = (typeof BASE_TEXT_FIELDS)[number];
export type BillingTextField = (typeof BILLING_TEXT_FIELDS)[number];
export type TextField = BaseTextField | BillingTextField;
export type NumberField = (typeof NUMBER_FIELDS)[number];
export type ChoiceField = (typeof CHOICE_FIELDS)[number];
export type ToggleField = (typeof TOGGLE_FIELDS)[number];
export type InputField = TextField | NumberField;

export type FormValues = Record<InputField, string> &
  Record<ChoiceField, string | null> &
  Record<ToggleField, boolean> & { status: FolderStatus };

export type FormErrors = Partial<Record<InputField, string>>;

/** Champs que le backend refuse à null : une valeur vide n'est pas envoyée comme null. */
const REQUIRED_TEXT_FIELDS: readonly TextField[] = ['clientName', 'postalCode'];

/** Choix sans valeur « aucune » côté backend : on n'envoie jamais null. */
const NON_NULLABLE_CHOICES: readonly ChoiceField[] = [
  'propertyType',
  'transactionType',
  'missionType',
];

// ==========================================
// Options
// ==========================================

export type Option<T extends string = string> = { value: T; label: string };

export const STATUS_OPTIONS: (Option<EditableFolderStatus> & { hint: string })[] = [
  { value: 'lead', label: 'Prospect', hint: 'Devis en cours' },
  { value: 'deal', label: 'Conclu', hint: 'Commande confirmée' },
  { value: 'archived', label: 'Archivé', hint: 'Dossier clos ou abandonné' },
];

export const PROPERTY_TYPE_OPTIONS: Option[] = [
  { value: 'appartement', label: 'Appartement' },
  { value: 'maison', label: 'Maison' },
  { value: 'immeuble', label: 'Immeuble' },
  { value: 'local_commercial', label: 'Local commercial' },
  { value: 'local_bureau', label: 'Local bureau' },
  { value: 'terrain', label: 'Terrain' },
  { value: 'cave', label: 'Cave' },
  { value: 'grange', label: 'Grange' },
  { value: 'other', label: 'Autre' },
];

export const TRANSACTION_TYPE_OPTIONS: Option<TransactionType>[] = [
  { value: 'vente', label: 'Vente' },
  { value: 'location', label: 'Location' },
  { value: 'travaux', label: 'Travaux' },
];

export const MISSION_TYPE_OPTIONS: Option<MissionType>[] = [
  { value: 'diagnostic', label: 'Diagnostic' },
  { value: 'audit', label: 'Audit' },
  { value: 'formation', label: 'Formation' },
  { value: 'conseil', label: 'Conseil' },
  { value: 'custom_quote', label: 'Devis personnalisé' },
  { value: 'other', label: 'Autre' },
];

export const OWNERSHIP_TYPE_OPTIONS: Option<OwnershipType>[] = [
  { value: 'copropriete', label: 'Copropriété' },
  { value: 'individuel', label: 'Individuel' },
];

/** Ajoute la valeur du dossier si elle n'est pas dans la liste (type de bien personnalisé). */
export function withCurrentOption(options: Option[], current: string | null): Option[] {
  if (!current || options.some((option) => option.value === current)) return options;
  return [...options, { value: current, label: current }];
}

// ==========================================
// Capacités du backend
// ==========================================

/**
 * Le backend expose-t-il l'édition étendue (bien, facturation, commercial,
 * prestations, prix) ? Les versions antérieures ne renvoient pas ce champ, et
 * ignoreraient silencieusement les nouveaux champs envoyés.
 */
export function supportsExtendedEdit(folder: FolderDetail): boolean {
  return typeof folder.originalPriceTtcIsManual === 'boolean';
}

// ==========================================
// Valeurs, diff, validation
// ==========================================

function numberToInput(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return '';
  // Virgule décimale, comme le clavier français.
  return String(parsed).replace('.', ',');
}

export function toFormValues(folder: FolderDetail): FormValues {
  const raw = folder as Record<string, unknown>;
  const values = { status: folder.status } as FormValues;
  for (const field of [...BASE_TEXT_FIELDS, ...BILLING_TEXT_FIELDS]) {
    values[field] = typeof raw[field] === 'string' ? (raw[field] as string) : '';
  }
  for (const field of NUMBER_FIELDS) {
    values[field] = numberToInput(raw[field] as number | string | null | undefined);
  }
  for (const field of CHOICE_FIELDS) {
    values[field] = typeof raw[field] === 'string' && raw[field] !== '' ? (raw[field] as string) : null;
  }
  for (const field of TOGGLE_FIELDS) {
    values[field] = raw[field] === true;
  }
  return values;
}

function parseNumberField(field: NumberField, input: string): number | null {
  return field === 'surfaceArea' ? parseDecimal(input) : parseInteger(input.trim());
}

/**
 * Diff entre l'état initial et le formulaire : seuls les champs modifiés sont
 * envoyés. `extended: false` (backend antérieur) limite le diff aux champs
 * historiques.
 */
export function buildPayload(
  initial: FormValues,
  current: FormValues,
  extended = true,
): FolderUpdatePayload {
  const payload: Record<string, unknown> = {};

  const textFields: readonly TextField[] = extended
    ? [...BASE_TEXT_FIELDS, ...BILLING_TEXT_FIELDS]
    : BASE_TEXT_FIELDS;
  for (const field of textFields) {
    const before = initial[field].trim();
    // Le backend refuse un SIRET de plus de 14 caractères : les espaces d'un
    // numéro collé (« 732 829 320 00074 ») sont retirés.
    const after =
      field === 'billingSiret' ? current[field].replace(/\s/g, '') : current[field].trim();
    if (before === after) continue;
    payload[field] = after === '' && !REQUIRED_TEXT_FIELDS.includes(field) ? null : after;
  }

  if (current.status !== initial.status && current.status !== 'draft') {
    payload.status = current.status;
  }
  if (!extended) return payload as FolderUpdatePayload;

  for (const field of NUMBER_FIELDS) {
    const before = initial[field].trim();
    const after = current[field].trim();
    if (before === after) continue;
    const parsed = after === '' ? null : parseNumberField(field, after);
    // Une saisie illisible est signalée par `validate` : on ne l'envoie pas.
    if (after !== '' && parsed === null) continue;
    payload[field] = parsed;
  }
  for (const field of CHOICE_FIELDS) {
    if (initial[field] === current[field]) continue;
    if (current[field] === null && NON_NULLABLE_CHOICES.includes(field)) continue;
    payload[field] = current[field];
  }
  for (const field of TOGGLE_FIELDS) {
    if (initial[field] !== current[field]) payload[field] = current[field];
  }
  return payload as FolderUpdatePayload;
}

/** Champs dont la valeur diffère de l'état initial (y compris une saisie invalide). */
export function changedFields(
  initial: FormValues,
  current: FormValues,
  extended = true,
): (keyof FormValues)[] {
  const fields: readonly (keyof FormValues)[] = extended
    ? [
        ...BASE_TEXT_FIELDS,
        ...BILLING_TEXT_FIELDS,
        ...NUMBER_FIELDS,
        ...CHOICE_FIELDS,
        ...TOGGLE_FIELDS,
        'status',
      ]
    : [...BASE_TEXT_FIELDS, 'status'];
  return fields.filter((field) => {
    const before = initial[field];
    const after = current[field];
    return typeof before === 'string' && typeof after === 'string'
      ? before.trim() !== after.trim()
      : before !== after;
  });
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CURRENT_YEAR_MARGIN = 2;

/**
 * Valide uniquement les champs modifiés : un dossier créé en « quick-create » peut
 * avoir un nom ou un code postal vide, ce qui ne doit pas bloquer l'édition du reste.
 */
export function validate(initial: FormValues, values: FormValues, now = new Date()): FormErrors {
  const errors: FormErrors = {};
  const changed = (field: InputField) => initial[field].trim() !== values[field].trim();

  if (changed('clientName') && !values.clientName.trim()) {
    errors.clientName = 'Le nom du client est obligatoire.';
  }
  for (const field of ['clientEmail', 'billingEmail'] as const) {
    const email = values[field].trim();
    if (changed(field) && email && !EMAIL_RE.test(email)) {
      errors[field] = 'Adresse email invalide.';
    }
  }
  if (changed('postalCode') && values.postalCode.trim().length < 5) {
    errors.postalCode = 'Code postal du bien obligatoire (5 caractères min.).';
  }

  const surface = values.surfaceArea.trim();
  if (changed('surfaceArea') && surface && parseDecimal(surface) === null) {
    errors.surfaceArea = 'Surface invalide (ex. 85,5).';
  }
  const rooms = values.roomCount.trim();
  if (changed('roomCount') && rooms && parseInteger(rooms) === null) {
    errors.roomCount = 'Nombre de pièces invalide.';
  }
  const year = values.constructionYear.trim();
  if (changed('constructionYear') && year) {
    const parsed = parseInteger(year);
    const maxYear = now.getFullYear() + CURRENT_YEAR_MARGIN;
    if (parsed === null || parsed < 1000 || parsed > maxYear) {
      errors.constructionYear = `Année invalide (entre 1000 et ${maxYear}).`;
    }
  }

  const siret = values.billingSiret.replace(/\s/g, '');
  if (changed('billingSiret') && siret && !/^\d{14}$/.test(siret)) {
    errors.billingSiret = 'Le SIRET comporte 14 chiffres.';
  }
  return errors;
}

/** Erreurs de validation Vine renvoyées par le backend (422 `{ errors: [{ field }] }`). */
export function extractServerErrors(data: unknown): FormErrors | null {
  const list = (data as { errors?: { field?: string }[] } | null)?.errors;
  if (!Array.isArray(list)) return null;
  const known: readonly string[] = [...BASE_TEXT_FIELDS, ...BILLING_TEXT_FIELDS, ...NUMBER_FIELDS];
  const errors: FormErrors = {};
  for (const item of list) {
    if (item.field && known.includes(item.field)) {
      errors[item.field as InputField] = 'Valeur refusée par le serveur.';
    }
  }
  return Object.keys(errors).length > 0 ? errors : null;
}

// ==========================================
// Onglets
// ==========================================

export type EditTab = 'folder' | 'property' | 'pricing' | 'billing';

const PROPERTY_FIELDS: readonly string[] = [
  'address',
  'postalCode',
  'city',
  'residenceName',
  'floor',
  'door',
  'lotNumber',
  'onSiteContactName',
  'onSiteContactPhone',
  'accessConditions',
  'surfaceArea',
  'roomCount',
  'constructionYear',
  'propertyType',
  'transactionType',
  'missionType',
  'ownershipType',
  'hasGas',
  'hasElectricity',
];

export function tabOfField(field: string): EditTab {
  if (field.startsWith('billing')) return 'billing';
  if (PROPERTY_FIELDS.includes(field)) return 'property';
  return 'folder';
}

/** Onglets contenant au moins un des champs donnés (modifiés ou en erreur). */
export function tabsOfFields(fields: readonly string[]): Set<EditTab> {
  return new Set(fields.map(tabOfField));
}

// ==========================================
// Prix
// ==========================================

/** Champs du bien dont dépend le prix de la grille tarifaire. */
const PRICING_FIELDS: readonly (keyof FolderUpdatePayload)[] = [
  'propertyType',
  'transactionType',
  'surfaceArea',
  'roomCount',
  'constructionYear',
  'postalCode',
];

export function changesAffectPricing(payload: FolderUpdatePayload): boolean {
  return PRICING_FIELDS.some((field) => payload[field] !== undefined);
}

/** Montant renvoyé par l'API (nombre ou chaîne décimale) → nombre, 0 si illisible. */
export function toAmount(value: number | string | null | undefined): number {
  if (value === null || value === undefined || value === '') return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** « 1 250,50 € » — espaces insécables normalisés pour l'affichage et les tests. */
export function formatAmount(value: number | string | null | undefined): string {
  const amount = toAmount(value);
  const [integer, decimals] = Math.abs(amount).toFixed(2).split('.');
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${amount < 0 ? '-' : ''}${grouped},${decimals} €`;
}

/** Saisie d'un montant en euros : nombre ≥ 0 arrondi au centime, sinon `null`. */
export function parseAmount(input: string): number | null {
  const parsed = parseDecimal(input.replace('€', ''));
  if (parsed === null || parsed < 0) return null;
  return Math.round(parsed * 100) / 100;
}

/** Saisie d'une remise : pourcentage entre 0 et 100, sinon `null`. */
export function parsePercent(input: string): number | null {
  const parsed = parseDecimal(input.replace('%', ''));
  if (parsed === null || parsed < 0 || parsed > 100) return null;
  return Math.round(parsed * 100) / 100;
}

/**
 * Avertissement à afficher après un changement de prix, ou `null` s'il n'y a
 * rien à signaler. Reprend les cas signalés par le web.
 */
export function priceSyncNotice(sync: FolderPriceSync | null): string | null {
  if (!sync) return null;
  const notices: string[] = [];
  if (sync.issuedInvoiceKept) {
    notices.push(
      'Une facture déjà émise conserve son ancien montant. Régularisez-la depuis le site (« Mettre à jour le prix »).',
    );
  }
  if (sync.supplementaryInvoiceCreated) {
    notices.push(
      'Un paiement était déjà encaissé : l’écart est porté par une facture complémentaire.',
    );
  }
  if (sync.paymentLink !== 'none') {
    const remaining =
      sync.remainingToPayTtc !== null ? ` Reste à payer : ${formatAmount(sync.remainingToPayTtc)}.` : '';
    notices.push(
      sync.newPaymentLinkUrl
        ? `Le lien de paiement a été régénéré pour le nouveau montant.${remaining}`
        : `Le montant de la facture a changé : pensez à renvoyer le lien de paiement.${remaining}`,
    );
  }
  if (sync.stripeError) {
    notices.push('Le lien de paiement n’a pas pu être mis à jour. Vérifiez-le depuis le site.');
  }
  return notices.length > 0 ? notices.join('\n\n') : null;
}
