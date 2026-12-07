import { ChipsRow, FieldGroup, SelectRow, TextRow, ToggleRow } from '@/components/folder-edit/fields';
import { ChoiceSheet } from '@/components/partners/choice-sheet';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button } from '@/components/ui/button';
import { centeredContent } from '@/constants/layout';
import { useOrganization } from '@/contexts/organization-context';
import { useColors } from '@/hooks/use-theme-color';
import { ApiError } from '@/services/api';
import {
  type PartnerFormErrors,
  type PartnerFormValues,
  type PartnerLinkField,
  type PartnerTextField,
  EMPTY_PARTNER_FORM,
  PARTNER_TYPE_OPTIONS,
  agenciesForNetwork,
  buildPartnerCreation,
  buildPartnerPatch,
  changedPartnerFields,
  extractPartnerServerErrors,
  pluralize,
  toPartnerFormValues,
  validatePartnerForm,
  withNetwork,
} from '@/services/partner-form';
import {
  type PartnerFormOptions,
  createPartner,
  getPartner,
  getPartnerFormOptions,
  updatePartner,
} from '@/services/partners';
import { usePreventRemove } from '@react-navigation/native';
import { Stack, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const LINK_SHEETS: Record<PartnerLinkField, { title: string; none: string }> = {
  networkId: { title: 'Réseau', none: 'Aucun réseau' },
  agencyId: { title: 'Agence', none: 'Aucune agence' },
  fidProgrammeId: { title: 'Programme de fidélité', none: 'Aucun programme' },
};

function saveErrorMessage(err: unknown): string {
  if (err instanceof ApiError && err.status === 403) {
    return "Vous n'êtes pas autorisé à modifier les partenaires.";
  }
  return err instanceof Error ? err.message : 'Une erreur est survenue.';
}

/** Création (`id` = « new ») ou modification d'un partenaire. */
export default function PartnerEditScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isCreation = id === 'new';
  const router = useRouter();
  const navigation = useNavigation();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { currentOrganization } = useOrganization();
  const organizationId = currentOrganization?.id ?? null;

  const [options, setOptions] = useState<PartnerFormOptions | null>(null);
  const [initial, setInitial] = useState<PartnerFormValues | null>(null);
  const [values, setValues] = useState<PartnerFormValues | null>(null);
  // Comme sur le web : l'invitation ne part que si elle est demandée.
  const [sendInvitation, setSendInvitation] = useState(false);
  const [sheet, setSheet] = useState<PartnerLinkField | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [errors, setErrors] = useState<PartnerFormErrors>({});
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  // Verrou synchrone : `isSaving` n'est pas encore à jour entre deux appuis
  // rapprochés, et un second POST créerait un doublon.
  const isSubmittingRef = useRef(false);

  useEffect(() => {
    if (!organizationId) return;
    let isCurrent = true;
    Promise.all([
      getPartnerFormOptions(organizationId),
      isCreation ? null : getPartner(organizationId, id),
    ])
      .then(([loadedOptions, partner]) => {
        if (!isCurrent) return;
        const formValues = partner ? toPartnerFormValues(partner) : EMPTY_PARTNER_FORM;
        setOptions(loadedOptions);
        setInitial(formValues);
        setValues(formValues);
      })
      .catch((err) => {
        if (!isCurrent) return;
        setLoadError(
          err instanceof ApiError && err.status === 403
            ? "Votre profil n'a pas accès aux partenaires."
            : 'Impossible de charger le formulaire. Veuillez réessayer.',
        );
      });
    return () => {
      isCurrent = false;
    };
  }, [organizationId, id, isCreation]);

  const changed = initial && values ? changedPartnerFields(initial, values) : [];
  const isDirty = changed.length > 0;

  usePreventRemove(isDirty && !isSaved && !isSaving, ({ data }) => {
    Alert.alert('Abandonner les modifications ?', 'Vos changements ne seront pas enregistrés.', [
      { text: 'Continuer la saisie', style: 'cancel' },
      { text: 'Abandonner', style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });

  // La fermeture attend le rendu qui désactive le garde usePreventRemove.
  useEffect(() => {
    if (isSaved) router.back();
  }, [isSaved, router]);

  const headerLeft = () => (
    <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button">
      <ThemedText style={styles.headerCancel}>Annuler</ThemedText>
    </Pressable>
  );
  const screenOptions = {
    title: isCreation ? 'Nouveau partenaire' : 'Modifier le partenaire',
    headerLeft,
  };

  if (loadError) {
    return (
      <ThemedView style={styles.center}>
        <Stack.Screen options={screenOptions} />
        <ThemedText tone="destructive" style={styles.centerText}>
          {loadError}
        </ThemedText>
        <Button variant="outline" size="sm" onPress={() => router.back()}>
          Retour
        </Button>
      </ThemedView>
    );
  }

  if (!organizationId || !options || !values || !initial) {
    return (
      <ThemedView style={styles.center}>
        <Stack.Screen options={screenOptions} />
        <ActivityIndicator />
      </ThemedView>
    );
  }

  const update = (next: PartnerFormValues, ...fields: (keyof PartnerFormErrors)[]) => {
    setValues(next);
    if (fields.some((field) => errors[field])) {
      setErrors((previous) => {
        const remaining = { ...previous };
        for (const field of fields) delete remaining[field];
        return remaining;
      });
    }
  };
  const text = (name: PartnerTextField) => ({
    value: values[name],
    onChangeText: (input: string) => update({ ...values, [name]: input }, name),
    error: errors[name] ?? null,
    editable: !isSaving,
  });

  const agencies = agenciesForNetwork(options.agencies, values.networkId);
  const linkChoices: Record<PartnerLinkField, { id: string; name: string; detail?: string }[]> = {
    networkId: options.networks,
    agencyId: agencies.map((agency) => ({
      id: agency.id,
      name: agency.name,
      detail: options.networks.find((network) => network.id === agency.networkId)?.name,
    })),
    fidProgrammeId: options.fidProgrammes,
  };
  const linkName = (field: PartnerLinkField) => {
    const source = field === 'agencyId' ? options.agencies : linkChoices[field];
    return source.find((item) => item.id === values[field])?.name ?? null;
  };
  const link = (field: PartnerLinkField) => ({
    label: LINK_SHEETS[field].title,
    value: linkName(field),
    placeholder: LINK_SHEETS[field].none,
    disabled: isSaving,
    onPress: () => setSheet(field),
  });
  const pickLink = (field: PartnerLinkField, picked: string | null) => {
    const next =
      field === 'networkId'
        ? withNetwork(values, picked, options.agencies)
        : { ...values, [field]: picked };
    update(next, field);
    setSheet(null);
  };

  const hasEmail = values.email.trim() !== '';

  const handleSave = async () => {
    if (!isDirty || isSubmittingRef.current) return;
    const localErrors = validatePartnerForm(values);
    if (Object.keys(localErrors).length > 0) {
      setErrors(localErrors);
      return;
    }
    isSubmittingRef.current = true;
    setIsSaving(true);
    try {
      if (isCreation) {
        await createPartner(organizationId, buildPartnerCreation(values, sendInvitation));
      } else {
        await updatePartner(organizationId, id, buildPartnerPatch(initial, values));
      }
      setIsSaved(true);
    } catch (err) {
      // Relâché seulement en cas d'échec : après un succès l'écran se ferme.
      isSubmittingRef.current = false;
      const serverErrors =
        err instanceof ApiError && err.status === 422 ? extractPartnerServerErrors(err.data) : null;
      if (serverErrors) {
        setErrors(serverErrors);
        Alert.alert('Enregistrement impossible', Object.values(serverErrors)[0]);
      } else {
        Alert.alert('Enregistrement impossible', saveErrorMessage(err));
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={screenOptions} />
      <KeyboardAwareScrollView
        style={styles.container}
        contentContainerStyle={[styles.content, centeredContent]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        bottomOffset={24}
        showsVerticalScrollIndicator={false}>
        <FieldGroup title="Identité">
          <TextRow label="Nom complet" required {...text('fullName')} autoCapitalize="words" />
          <ChipsRow
            label="Type"
            options={PARTNER_TYPE_OPTIONS}
            value={values.type}
            disabled={isSaving}
            onChange={(type) => type && update({ ...values, type }, 'type')}
          />
        </FieldGroup>

        <FieldGroup title="Coordonnées">
          <TextRow
            label="E-mail"
            {...text('email')}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <TextRow label="Mobile" {...text('mobile')} keyboardType="phone-pad" />
          <TextRow label="Téléphone" {...text('phone')} keyboardType="phone-pad" />
        </FieldGroup>

        <FieldGroup title="Rattachement">
          <SelectRow {...link('networkId')} />
          <SelectRow {...link('agencyId')} />
          <SelectRow {...link('fidProgrammeId')} />
        </FieldGroup>

        <FieldGroup title="Notes">
          <TextRow label="Notes internes" {...text('notes')} multiline />
        </FieldGroup>

        {isCreation ? (
          <FieldGroup
            title="Portail partenaire"
            hint={
              hasEmail
                ? undefined
                : 'Renseignez une adresse e-mail pour pouvoir inviter le partenaire.'
            }>
            <ToggleRow
              label="Envoyer l’invitation"
              hint="Le partenaire reçoit un e-mail pour activer son compte."
              value={sendInvitation && hasEmail}
              disabled={!hasEmail || isSaving}
              onChange={setSendInvitation}
            />
          </FieldGroup>
        ) : null}
      </KeyboardAwareScrollView>

      <View
        style={[
          styles.saveBar,
          {
            borderTopColor: colors.border,
            backgroundColor: colors.background,
            paddingBottom: Math.max(insets.bottom, 12),
          },
        ]}>
        <View style={[styles.saveBarContent, centeredContent]}>
          <ThemedText type="muted" style={styles.saveBarText} numberOfLines={2}>
            {isCreation
              ? 'Le nom est obligatoire.'
              : isDirty
                ? `${pluralize(changed.length, 'champ modifié', 'champs modifiés')}`
                : 'Aucune modification'}
          </ThemedText>
          <Button onPress={handleSave} disabled={!isDirty} loading={isSaving}>
            {isCreation ? 'Créer' : 'Enregistrer'}
          </Button>
        </View>
      </View>

      {sheet ? (
        <ChoiceSheet<string | null>
          title={LINK_SHEETS[sheet].title}
          choices={[
            { value: null, label: LINK_SHEETS[sheet].none },
            ...linkChoices[sheet].map((item) => ({
              value: item.id,
              label: item.name,
              detail: item.detail,
            })),
          ]}
          selected={values[sheet]}
          onSelect={(picked) => pickLink(sheet, picked)}
          onClose={() => setSheet(null)}
        />
      ) : null}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 32, gap: 20 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  centerText: { textAlign: 'center' },
  headerCancel: { fontSize: 16 },
  saveBar: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16, paddingTop: 10 },
  saveBarContent: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  saveBarText: { flex: 1 },
});
