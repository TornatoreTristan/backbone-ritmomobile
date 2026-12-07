import {
  type PartnerFormValues,
  EMPTY_PARTNER_FORM,
  agenciesForNetwork,
  buildPartnerCreation,
  buildPartnerPatch,
  changedPartnerFields,
  dealStatusLabel,
  extractPartnerServerErrors,
  formatRevenue,
  initials,
  pluralize,
  toPartnerFormValues,
  validatePartnerForm,
  withNetwork,
} from '@/services/partner-form';
import type { PartnerDetail } from '@/services/partners';

const partner: PartnerDetail = {
  id: 'p1',
  fullName: 'Marie Curie',
  email: 'marie@test.com',
  phone: null,
  mobile: '0601020304',
  type: 'network',
  notes: null,
  score: 0,
  points: 12,
  network: { id: 'n1', name: 'Orpi' },
  agency: { id: 'a1', name: 'Agence Centre' },
  fidProgramme: null,
  account: null,
  createdAt: '2026-01-10T10:00:00.000Z',
  stats: { dealsCount: 0, totalRevenue: 0, lastDealAt: null },
  deals: [],
};

const agencies = [
  { id: 'a1', name: 'Agence Centre', networkId: 'n1' },
  { id: 'a2', name: 'Agence Nord', networkId: 'n2' },
  { id: 'a3', name: 'Agence libre', networkId: null },
];

const form = (overrides: Partial<PartnerFormValues> = {}): PartnerFormValues => ({
  ...toPartnerFormValues(partner),
  ...overrides,
});

describe('affichage', () => {
  it('formate un total sans centimes, avec séparateur de milliers', () => {
    expect(formatRevenue(12450.6)).toBe('12 451 €');
    expect(formatRevenue(0)).toBe('0 €');
    expect(formatRevenue(null)).toBe('0 €');
    expect(formatRevenue(Number.NaN)).toBe('0 €');
  });

  it('accorde le pluriel', () => {
    expect(pluralize(0, 'affaire')).toBe('0 affaire');
    expect(pluralize(1, 'affaire')).toBe('1 affaire');
    expect(pluralize(2, 'affaire')).toBe('2 affaires');
    expect(pluralize(2, 'champ modifié', 'champs modifiés')).toBe('2 champs modifiés');
  });

  it('traduit les statuts connus et garde les autres tels quels', () => {
    expect(dealStatusLabel('deal')).toBe('Conclu');
    expect(dealStatusLabel('to_schedule')).toBe('À planifier');
    expect(dealStatusLabel('inconnu')).toBe('inconnu');
  });

  it('calcule des initiales même pour un nom vide ou en un mot', () => {
    expect(initials('Marie Curie')).toBe('MC');
    expect(initials('  jean  de la fontaine ')).toBe('JF');
    expect(initials('Orpi')).toBe('OR');
    expect(initials('   ')).toBe('?');
  });
});

describe('formulaire', () => {
  it('reprend la fiche, les champs absents devenant des textes vides', () => {
    expect(toPartnerFormValues(partner)).toEqual({
      fullName: 'Marie Curie',
      email: 'marie@test.com',
      phone: '',
      mobile: '0601020304',
      notes: '',
      type: 'network',
      networkId: 'n1',
      agencyId: 'a1',
      fidProgrammeId: null,
    });
  });

  it('exige un nom et refuse un e-mail mal formé', () => {
    expect(validatePartnerForm(form({ fullName: '   ' }))).toEqual({
      fullName: 'Le nom est obligatoire.',
    });
    expect(validatePartnerForm(form({ email: 'marie@' })).email).toBeDefined();
    expect(validatePartnerForm(form({ email: '' }))).toEqual({});
    expect(validatePartnerForm(form())).toEqual({});
  });

  it('ignore les espaces seuls dans le calcul des changements', () => {
    expect(changedPartnerFields(form(), form({ phone: '   ', fullName: 'Marie Curie ' }))).toEqual([]);
    expect(changedPartnerFields(form(), form({ phone: '01', type: 'agency' }))).toEqual([
      'phone',
      'type',
    ]);
  });

  it('n’envoie que les champs modifiés, un texte vidé devenant null', () => {
    expect(
      buildPartnerPatch(form(), form({ email: '', mobile: ' 0700000000 ', agencyId: null })),
    ).toEqual({ email: null, mobile: '0700000000', agencyId: null });
    expect(buildPartnerPatch(form(), form())).toEqual({});
  });

  it('prépare la création et n’invite pas sans adresse e-mail', () => {
    const created = buildPartnerCreation(
      { ...EMPTY_PARTNER_FORM, fullName: ' Paul ', email: ' ' },
      true,
    );
    expect(created).toMatchObject({
      fullName: 'Paul',
      type: 'independent',
      email: null,
      sendInvitation: false,
    });
    expect(
      buildPartnerCreation({ ...EMPTY_PARTNER_FORM, fullName: 'Paul', email: 'p@t.fr' }, true)
        .sendInvitation,
    ).toBe(true);
  });

  it('lit les erreurs de champ du serveur avec leur message', () => {
    expect(
      extractPartnerServerErrors({
        errors: [
          { field: 'email', message: 'Un partenaire utilise déjà cette adresse e-mail.' },
          { field: 'inconnu', message: 'x' },
          { field: 'networkId' },
        ],
      }),
    ).toEqual({
      email: 'Un partenaire utilise déjà cette adresse e-mail.',
      networkId: 'Valeur refusée par le serveur.',
    });
    expect(extractPartnerServerErrors({ error: 'x' })).toBeNull();
    expect(extractPartnerServerErrors(null)).toBeNull();
  });
});

describe('réseau et agence', () => {
  it('propose les agences du réseau choisi et celles sans réseau', () => {
    expect(agenciesForNetwork(agencies, 'n1').map((agency) => agency.id)).toEqual(['a1', 'a3']);
    expect(agenciesForNetwork(agencies, null)).toHaveLength(3);
  });

  it('retire l’agence quand elle appartient à un autre réseau', () => {
    expect(withNetwork(form(), 'n2', agencies)).toMatchObject({ networkId: 'n2', agencyId: null });
  });

  it('garde l’agence si elle reste cohérente', () => {
    expect(withNetwork(form(), null, agencies).agencyId).toBe('a1');
    expect(withNetwork(form({ agencyId: 'a3' }), 'n2', agencies).agencyId).toBe('a3');
    expect(withNetwork(form({ agencyId: null }), 'n2', agencies).agencyId).toBeNull();
  });
});
