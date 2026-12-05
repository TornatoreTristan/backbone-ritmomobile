import {
  type FormValues,
  buildPayload,
  changedFields,
  changesAffectPricing,
  extractServerErrors,
  formatAmount,
  parseAmount,
  parsePercent,
  priceSyncNotice,
  supportsExtendedEdit,
  tabsOfFields,
  toAmount,
  toFormValues,
  validate,
  withCurrentOption,
} from '@/services/folder-edit-form';
import type { FolderDetail, FolderPriceSync } from '@/services/folders';

function makeFolder(overrides: Partial<FolderDetail> = {}): FolderDetail {
  return {
    id: 'folder-1',
    reference: 'D-2026-001',
    status: 'lead',
    clientName: 'Marie Durand',
    clientEmail: 'marie@example.test',
    finalPriceTtc: '240',
    propertyAddress: '12 rue des Lilas, 75002 Paris',
    prestations: [],
    paidAt: null,
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-01T10:00:00.000Z',
    clientPhone: null,
    clientAddress: null,
    clientCity: null,
    clientPostalCode: null,
    finalPriceHt: '200',
    originalPriceHt: 200,
    originalPriceTtc: 240,
    discountAmountHt: 0,
    discountAmountTtc: 0,
    discountPercent: null,
    partnerNotes: null,
    address: '12 rue des Lilas',
    postalCode: '75002',
    city: 'Paris',
    propertyType: 'appartement',
    transactionType: 'vente',
    missionType: 'diagnostic',
    ownershipType: null,
    surfaceArea: 85.5,
    roomCount: 4,
    constructionYear: 1975,
    hasGas: false,
    hasElectricity: true,
    originalPriceTtcIsManual: false,
    salesPersonId: null,
    billingDifferent: false,
    billingIsCompany: false,
    quotes: [],
    invoices: [],
    interventions: [],
    ...overrides,
  };
}

function edit(folder: FolderDetail, changes: Partial<FormValues>) {
  const initial = toFormValues(folder);
  return { initial, current: { ...initial, ...changes } };
}

const NO_SYNC: FolderPriceSync = {
  paymentLink: 'none',
  oldAmountTtc: null,
  newAmountTtc: 240,
  alreadyPaidTtc: null,
  remainingToPayTtc: null,
  newPaymentLinkUrl: null,
  issuedInvoiceKept: false,
  supplementaryInvoiceCreated: false,
  stripeError: null,
};

describe('toFormValues', () => {
  it('convertit les champs du dossier en saisies', () => {
    const values = toFormValues(makeFolder());
    expect(values.clientName).toBe('Marie Durand');
    expect(values.clientPhone).toBe('');
    expect(values.surfaceArea).toBe('85,5');
    expect(values.roomCount).toBe('4');
    expect(values.constructionYear).toBe('1975');
    expect(values.propertyType).toBe('appartement');
    expect(values.ownershipType).toBeNull();
    expect(values.hasElectricity).toBe(true);
    expect(values.hasGas).toBe(false);
  });

  it('accepte une surface renvoyée en chaîne décimale', () => {
    expect(toFormValues(makeFolder({ surfaceArea: '120.00' })).surfaceArea).toBe('120');
  });

  it('laisse vides les champs absents d’un backend antérieur', () => {
    const legacy = makeFolder({
      propertyType: undefined,
      surfaceArea: undefined,
      hasGas: undefined,
      originalPriceTtcIsManual: undefined,
    });
    const values = toFormValues(legacy);
    expect(values.propertyType).toBeNull();
    expect(values.surfaceArea).toBe('');
    expect(values.hasGas).toBe(false);
    expect(supportsExtendedEdit(legacy)).toBe(false);
  });
});

describe('buildPayload', () => {
  it('ne renvoie rien sans modification', () => {
    const { initial, current } = edit(makeFolder(), {});
    expect(buildPayload(initial, current)).toEqual({});
  });

  it('n’envoie que les champs modifiés, vidés en null', () => {
    const { initial, current } = edit(makeFolder(), { clientName: ' Marie Martin ', city: '' });
    expect(buildPayload(initial, current)).toEqual({ clientName: 'Marie Martin', city: null });
  });

  it('n’envoie jamais null pour un champ obligatoire', () => {
    const { initial, current } = edit(makeFolder(), { clientName: '', postalCode: '' });
    expect(buildPayload(initial, current)).toEqual({ clientName: '', postalCode: '' });
  });

  it('convertit les nombres, virgule comprise', () => {
    const { initial, current } = edit(makeFolder(), {
      surfaceArea: '92,25',
      roomCount: '5',
      constructionYear: '',
    });
    expect(buildPayload(initial, current)).toEqual({
      surfaceArea: 92.25,
      roomCount: 5,
      constructionYear: null,
    });
  });

  it('n’envoie pas un nombre illisible', () => {
    const { initial, current } = edit(makeFolder(), { surfaceArea: 'abc', roomCount: '3,5' });
    expect(buildPayload(initial, current)).toEqual({});
  });

  it('envoie choix, interrupteurs et commercial', () => {
    const { initial, current } = edit(makeFolder(), {
      propertyType: 'maison',
      ownershipType: 'individuel',
      hasGas: true,
      billingDifferent: true,
      salesPersonId: 'user-9',
    });
    expect(buildPayload(initial, current)).toEqual({
      propertyType: 'maison',
      ownershipType: 'individuel',
      hasGas: true,
      billingDifferent: true,
      salesPersonId: 'user-9',
    });
  });

  it('retire le commercial avec null mais jamais le type de bien', () => {
    const folder = makeFolder({ salesPersonId: 'user-9' });
    const { initial, current } = edit(folder, { salesPersonId: null, propertyType: null });
    expect(buildPayload(initial, current)).toEqual({ salesPersonId: null });
  });

  it('n’envoie pas le retour au statut brouillon', () => {
    const { initial, current } = edit(makeFolder({ status: 'draft' }), {});
    expect(buildPayload(initial, { ...current, status: 'deal' })).toEqual({ status: 'deal' });
    expect(buildPayload(toFormValues(makeFolder()), { ...current, status: 'draft' })).toEqual({});
  });

  it('se limite aux champs historiques avec un backend antérieur', () => {
    const { initial, current } = edit(makeFolder(), {
      clientPhone: '0600000000',
      propertyType: 'maison',
      surfaceArea: '10',
      billingCity: 'Lyon',
      hasGas: true,
    });
    expect(buildPayload(initial, current, false)).toEqual({ clientPhone: '0600000000' });
  });
});

describe('changedFields', () => {
  it('compte aussi une saisie invalide', () => {
    const { initial, current } = edit(makeFolder(), { surfaceArea: 'abc', clientName: 'Marie Durand ' });
    expect(changedFields(initial, current)).toEqual(['surfaceArea']);
  });

  it('ignore les champs étendus avec un backend antérieur', () => {
    const { initial, current } = edit(makeFolder(), { hasGas: true, notes: 'Appeler avant' });
    expect(changedFields(initial, current, false)).toEqual(['notes']);
  });
});

describe('validate', () => {
  const now = new Date('2026-12-01T00:00:00.000Z');

  it('ne valide que les champs modifiés', () => {
    const folder = makeFolder({ clientName: '', postalCode: '' });
    const { initial, current } = edit(folder, { notes: 'Appeler avant' });
    expect(validate(initial, current, now)).toEqual({});
  });

  it('signale nom vide, email et code postal invalides', () => {
    const { initial, current } = edit(makeFolder(), {
      clientName: ' ',
      clientEmail: 'marie@',
      postalCode: '750',
      billingEmail: 'compta',
    });
    expect(Object.keys(validate(initial, current, now)).sort()).toEqual([
      'billingEmail',
      'clientEmail',
      'clientName',
      'postalCode',
    ]);
  });

  it('signale les nombres illisibles et une année hors bornes', () => {
    const { initial, current } = edit(makeFolder(), {
      surfaceArea: '85 m2',
      roomCount: '3,5',
      constructionYear: '2031',
    });
    expect(Object.keys(validate(initial, current, now)).sort()).toEqual([
      'constructionYear',
      'roomCount',
      'surfaceArea',
    ]);
  });

  it('accepte une année jusqu’à deux ans dans le futur et des champs vidés', () => {
    const { initial, current } = edit(makeFolder(), {
      constructionYear: '2028',
      surfaceArea: '',
      roomCount: '',
    });
    expect(validate(initial, current, now)).toEqual({});
  });

  it('exige 14 chiffres pour le SIRET', () => {
    const invalid = edit(makeFolder(), { billingSiret: '1234' });
    expect(validate(invalid.initial, invalid.current, now).billingSiret).toBeDefined();
    const valid = edit(makeFolder(), { billingSiret: '732 829 320 00074' });
    expect(validate(valid.initial, valid.current, now)).toEqual({});
  });
});

describe('extractServerErrors', () => {
  it('garde les champs connus du formulaire', () => {
    const errors = extractServerErrors({
      errors: [{ field: 'billingSiret' }, { field: 'surfaceArea' }, { field: 'inconnu' }],
    });
    expect(Object.keys(errors ?? {}).sort()).toEqual(['billingSiret', 'surfaceArea']);
  });

  it('renvoie null sans erreur exploitable', () => {
    expect(extractServerErrors(null)).toBeNull();
    expect(extractServerErrors({ error: 'Refusé' })).toBeNull();
    expect(extractServerErrors({ errors: [{ field: 'inconnu' }] })).toBeNull();
  });
});

describe('onglets', () => {
  it('range chaque champ dans son onglet', () => {
    expect([...tabsOfFields(['clientName', 'status', 'salesPersonId'])]).toEqual(['folder']);
    expect([...tabsOfFields(['surfaceArea', 'postalCode', 'hasGas'])]).toEqual(['property']);
    expect([...tabsOfFields(['billingSiret', 'billingDifferent'])]).toEqual(['billing']);
    expect(tabsOfFields(['clientPostalCode', 'postalCode']).size).toBe(2);
  });
});

describe('prix', () => {
  it('repère les changements qui touchent la grille tarifaire', () => {
    expect(changesAffectPricing({ surfaceArea: 90 })).toBe(true);
    expect(changesAffectPricing({ propertyType: 'maison' })).toBe(true);
    expect(changesAffectPricing({ postalCode: '69001' })).toBe(true);
    expect(changesAffectPricing({ clientName: 'X', floor: '2', hasGas: true })).toBe(false);
  });

  it('lit les montants de l’API', () => {
    expect(toAmount('120.50')).toBe(120.5);
    expect(toAmount(90)).toBe(90);
    expect(toAmount(null)).toBe(0);
    expect(toAmount('abc')).toBe(0);
  });

  it('formate les montants à la française', () => {
    expect(formatAmount(1250.5)).toBe('1 250,50 €');
    expect(formatAmount('90')).toBe('90,00 €');
    expect(formatAmount(-30)).toBe('-30,00 €');
    expect(formatAmount(null)).toBe('0,00 €');
  });

  it('lit un montant saisi', () => {
    expect(parseAmount('120')).toBe(120);
    expect(parseAmount('85,505')).toBe(85.51);
    expect(parseAmount('1 250,50 €')).toBe(1250.5);
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('-5')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
  });

  it('lit une remise entre 0 et 100', () => {
    expect(parsePercent('10')).toBe(10);
    expect(parsePercent('12,5 %')).toBe(12.5);
    expect(parsePercent('0')).toBe(0);
    expect(parsePercent('101')).toBeNull();
    expect(parsePercent('')).toBeNull();
  });
});

describe('priceSyncNotice', () => {
  it('ne signale rien sans effet sur la facturation', () => {
    expect(priceSyncNotice(null)).toBeNull();
    expect(priceSyncNotice(NO_SYNC)).toBeNull();
  });

  it('signale une facture émise conservée', () => {
    expect(priceSyncNotice({ ...NO_SYNC, issuedInvoiceKept: true })).toContain('facture déjà émise');
  });

  it('signale le lien de paiement régénéré avec le reste à payer', () => {
    const notice = priceSyncNotice({
      ...NO_SYNC,
      paymentLink: 'caseA',
      newPaymentLinkUrl: 'https://pay.example.test/x',
      remainingToPayTtc: 180,
    });
    expect(notice).toContain('lien de paiement a été régénéré');
    expect(notice).toContain('180,00');
  });

  it('cumule les avertissements', () => {
    const notice = priceSyncNotice({
      ...NO_SYNC,
      supplementaryInvoiceCreated: true,
      stripeError: 'boom',
    });
    expect(notice).toContain('facture complémentaire');
    expect(notice).toContain('n’a pas pu être mis à jour');
    expect(notice).not.toContain('boom');
  });
});

describe('withCurrentOption', () => {
  const options = [{ value: 'maison', label: 'Maison' }];

  it('ajoute un type de bien personnalisé absent de la liste', () => {
    expect(withCurrentOption(options, 'chalet')).toEqual([
      ...options,
      { value: 'chalet', label: 'chalet' },
    ]);
  });

  it('laisse la liste telle quelle sinon', () => {
    expect(withCurrentOption(options, 'maison')).toBe(options);
    expect(withCurrentOption(options, null)).toBe(options);
  });
});
