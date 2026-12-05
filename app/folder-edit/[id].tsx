import { EditTabs, type EditTabItem } from '@/components/folder-edit/edit-tabs';
import {
  ChipsRow,
  FieldGroup,
  RowSplit,
  Segmented,
  SelectRow,
  TextRow,
  ToggleRow,
} from '@/components/folder-edit/fields';
import { PricingTab } from '@/components/folder-edit/pricing-tab';
import { SalesPersonSheet } from '@/components/folder-edit/sales-person-sheet';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button } from '@/components/ui/button';
import { centeredContent } from '@/constants/layout';
import { FOLDER_STATUS_LABELS } from '@/constants/status-maps';
import { useColors } from '@/hooks/use-theme-color';
import { ApiError } from '@/services/api';
import {
  type ChoiceField,
  type EditTab,
  type FormErrors,
  type FormValues,
  type InputField,
  type ToggleField,
  MISSION_TYPE_OPTIONS,
  OWNERSHIP_TYPE_OPTIONS,
  PROPERTY_TYPE_OPTIONS,
  STATUS_OPTIONS,
  TRANSACTION_TYPE_OPTIONS,
  buildPayload,
  changedFields,
  changesAffectPricing,
  extractServerErrors,
  formatAmount,
  supportsExtendedEdit,
  tabsOfFields,
  toAmount,
  toFormValues,
  validate,
  withCurrentOption,
} from '@/services/folder-edit-form';
import {
  type EditableFolderStatus,
  type FolderDetail,
  getFolderById,
  recalculateFolderPrices,
  updateFolder,
} from '@/services/folders';
import { usePreventRemove } from '@react-navigation/native';
import { Stack, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const TAB_LABELS: Record<EditTab, string> = {
  folder: 'Dossier',
  property: 'Bien',
  pricing: 'Prestations',
  billing: 'Facturation',
};

/** Message d'un échec d'enregistrement qui n'est pas une erreur de champ. */
function saveErrorMessage(err: unknown): string {
  if (err instanceof ApiError && err.status === 403) {
    return "Vous n'êtes pas autorisé à modifier ce dossier.";
  }
  return err instanceof Error ? err.message : 'Une erreur est survenue.';
}

export default function FolderEditScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const navigation = useNavigation();
  const colors = useColors();
  const insets = useSafeAreaInsets();

  const [folder, setFolder] = useState<FolderDetail | null>(null);
  const [initial, setInitial] = useState<FormValues | null>(null);
  const [values, setValues] = useState<FormValues | null>(null);
  const [salesPersonName, setSalesPersonName] = useState<string | null>(null);
  const [isPickingSalesPerson, setIsPickingSalesPerson] = useState(false);
  const [tab, setTab] = useState<EditTab>('folder');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);

  useEffect(() => {
    getFolderById(id)
      .then((loaded) => {
        if (loaded.canEdit === false) {
          setLoadError("Vous n'êtes pas autorisé à modifier ce dossier.");
          return;
        }
        const formValues = toFormValues(loaded);
        setFolder(loaded);
        setInitial(formValues);
        setValues(formValues);
        setSalesPersonName(loaded.salesPersonName ?? null);
      })
      .catch(() => setLoadError('Impossible de charger le dossier. Veuillez réessayer.'));
  }, [id]);

  const isExtended = folder ? supportsExtendedEdit(folder) : false;
  const changed = initial && values ? changedFields(initial, values, isExtended) : [];
  const isDirty = changed.length > 0;

  usePreventRemove(isDirty && !isSaved && !isSaving, ({ data }) => {
    Alert.alert('Abandonner les modifications ?', 'Vos changements ne seront pas enregistrés.', [
      { text: 'Continuer la saisie', style: 'cancel' },
      {
        text: 'Abandonner',
        style: 'destructive',
        onPress: () => navigation.dispatch(data.action),
      },
    ]);
  });

  useEffect(() => {
    if (isSaved) router.back();
  }, [isSaved, router]);

  // Verrou synchrone : `isSaving` n'est pas encore à jour entre deux appuis
  // rapprochés, et deux alertes de confirmation peuvent être ouvertes à la fois.
  // Un second PATCH rejouerait les automatismes de changement de statut.
  const isSubmittingRef = useRef(false);

  const headerLeft = () => (
    <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button">
      <ThemedText style={[styles.headerCancel, { color: colors.foreground }]}>Annuler</ThemedText>
    </Pressable>
  );
  const screenOptions = {
    title: folder ? `Modifier ${folder.reference}` : 'Modifier le dossier',
    headerLeft,
  };

  if (loadError) {
    return (
      <ThemedView style={styles.center}>
        <Stack.Screen options={screenOptions} />
        <ThemedText tone="destructive" style={styles.centerText}>
          {loadError}
        </ThemedText>
        <Button variant="outline" size="sm" onPress={() => router.back()} style={styles.back}>
          Retour
        </Button>
      </ThemedView>
    );
  }

  if (!folder || !values || !initial) {
    return (
      <ThemedView style={styles.center}>
        <Stack.Screen options={screenOptions} />
        <ActivityIndicator />
      </ThemedView>
    );
  }

  const set = <K extends keyof FormValues>(field: K, value: FormValues[K]) => {
    setValues((previous) => (previous ? { ...previous, [field]: value } : previous));
    if (errors[field as InputField]) {
      setErrors((previous) => ({ ...previous, [field]: undefined }));
    }
  };

  const text = (name: InputField) => ({
    value: values[name],
    onChangeText: (input: string) => set(name, input),
    error: errors[name] ?? null,
    editable: !isSaving,
  });
  const toggle = (name: ToggleField) => ({
    value: values[name],
    onChange: (value: boolean) => set(name, value),
    disabled: isSaving,
  });
  const choice = (name: ChoiceField) => ({
    value: values[name],
    onChange: (value: string | null) => set(name, value),
    disabled: isSaving,
  });

  const closeAfterRecalculation = async (previousTotal: number) => {
    setIsSaving(true);
    try {
      const result = await recalculateFolderPrices(id);
      const newTotal = toAmount(result.folder.finalPriceTtc);
      Alert.alert(
        'Prix recalculés',
        newTotal === previousTotal
          ? `Le total reste à ${formatAmount(newTotal)}.`
          : `Le total passe de ${formatAmount(previousTotal)} à ${formatAmount(newTotal)}.`,
        [{ text: 'OK', onPress: () => setIsSaved(true) }],
        { cancelable: false },
      );
    } catch {
      Alert.alert(
        'Recalcul impossible',
        'Le dossier est enregistré, mais les prix n’ont pas été recalculés. Vous pouvez relancer le recalcul depuis l’onglet Prestations.',
        [{ text: 'OK', onPress: () => setIsSaved(true) }],
        { cancelable: false },
      );
    } finally {
      setIsSaving(false);
    }
  };

  const submit = async () => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setIsSaving(true);
    const payload = buildPayload(initial, values, isExtended);
    try {
      const result = await updateFolder(id, payload);
      setFolder(result.folder);
      // Le formulaire n'a plus rien à enregistrer : le garde de sortie se lève.
      setInitial(values);

      if (isExtended && changesAffectPricing(payload) && result.folder.prestations.length > 0) {
        const total = toAmount(result.folder.finalPriceTtc);
        Alert.alert(
          'Recalculer les prix ?',
          'Les caractéristiques du bien ont changé. Voulez-vous retarifer les diagnostics selon la grille ?',
          [
            { text: 'Garder les prix', style: 'cancel', onPress: () => setIsSaved(true) },
            { text: 'Recalculer', onPress: () => closeAfterRecalculation(total) },
          ],
          { cancelable: false },
        );
        return;
      }
      // La fermeture se fait dans l'effet, une fois le garde usePreventRemove
      // désactivé par ce nouveau rendu.
      setIsSaved(true);
    } catch (err) {
      // Le verrou n'est relâché qu'en cas d'échec : après un succès l'écran se
      // ferme, et une seconde alerte encore ouverte ne doit pas renvoyer le PATCH.
      isSubmittingRef.current = false;
      const serverErrors =
        err instanceof ApiError && err.status === 422 ? extractServerErrors(err.data) : null;
      if (serverErrors) {
        setErrors(serverErrors);
        setTab([...tabsOfFields(Object.keys(serverErrors))][0]);
        Alert.alert('Enregistrement impossible', 'Certains champs sont invalides.');
      } else {
        Alert.alert('Enregistrement impossible', saveErrorMessage(err));
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = () => {
    if (!isDirty || isSaving) return;
    const localErrors = validate(initial, values);
    if (Object.keys(localErrors).length > 0) {
      setErrors(localErrors);
      setTab([...tabsOfFields(Object.keys(localErrors))][0]);
      return;
    }
    // Un changement de statut déclenche des automatismes côté backend
    // (référence définitive, création du lead / de l'affaire…) : on confirme.
    if (values.status !== initial.status && values.status !== 'draft') {
      Alert.alert(
        'Changer le statut ?',
        `Le dossier passera de « ${FOLDER_STATUS_LABELS[initial.status]} » à « ${FOLDER_STATUS_LABELS[values.status]} ». Les actions automatiques associées seront déclenchées.`,
        [
          { text: 'Annuler', style: 'cancel' },
          { text: 'Confirmer', onPress: submit },
        ],
      );
      return;
    }
    submit();
  };

  const dirtyTabs = tabsOfFields(changed);
  const errorTabs = tabsOfFields(
    Object.entries(errors)
      .filter(([, message]) => !!message)
      .map(([field]) => field),
  );
  const tabIds: EditTab[] = isExtended
    ? ['folder', 'property', 'pricing', 'billing']
    : ['folder', 'property'];
  const tabs: EditTabItem[] = tabIds.map((tabId) => ({
    id: tabId,
    label: TAB_LABELS[tabId],
    isDirty: dirtyTabs.has(tabId),
    hasError: errorTabs.has(tabId),
  }));
  const statusHint =
    STATUS_OPTIONS.find((option) => option.value === values.status)?.hint ??
    'Dossier actuellement en brouillon.';

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={screenOptions} />
      <EditTabs tabs={tabs} active={tab} onChange={setTab} />
      <KeyboardAwareScrollView
        key={tab}
        style={styles.container}
        contentContainerStyle={[styles.content, centeredContent]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        bottomOffset={24}
        showsVerticalScrollIndicator={false}>
        {tab === 'folder' ? (
          <>
            <FieldGroup title="Statut" hint={statusHint} bare>
              <Segmented
                options={STATUS_OPTIONS}
                value={values.status === 'draft' ? null : values.status}
                disabled={isSaving}
                onChange={(status: EditableFolderStatus) => set('status', status)}
              />
            </FieldGroup>

            <FieldGroup title="Client">
              <TextRow label="Nom" required {...text('clientName')} autoCapitalize="words" />
              <TextRow
                label="Email"
                {...text('clientEmail')}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TextRow label="Téléphone" {...text('clientPhone')} keyboardType="phone-pad" />
              <TextRow label="Adresse" {...text('clientAddress')} />
              <RowSplit>
                <TextRow
                  label="Code postal"
                  {...text('clientPostalCode')}
                  keyboardType="number-pad"
                  maxLength={10}
                />
                <TextRow label="Ville" {...text('clientCity')} />
              </RowSplit>
            </FieldGroup>

            {isExtended && folder.organizationId ? (
              <FieldGroup title="Suivi">
                <SelectRow
                  label="Commercial"
                  value={values.salesPersonId ? (salesPersonName ?? 'Commercial sélectionné') : null}
                  placeholder="Aucun commercial"
                  disabled={isSaving}
                  onPress={() => setIsPickingSalesPerson(true)}
                />
              </FieldGroup>
            ) : null}

            <FieldGroup title="Notes">
              <TextRow
                label="Notes"
                multiline
                {...text('notes')}
                placeholder="Visibles par le partenaire du dossier"
              />
              <TextRow label="Commentaires client" multiline {...text('clientComments')} />
            </FieldGroup>
          </>
        ) : null}

        {tab === 'property' ? (
          <>
            <FieldGroup title="Adresse du bien">
              <TextRow label="Adresse" {...text('address')} />
              <RowSplit>
                <TextRow
                  label="Code postal"
                  required
                  {...text('postalCode')}
                  keyboardType="number-pad"
                  maxLength={10}
                />
                <TextRow label="Ville" {...text('city')} />
              </RowSplit>
              <TextRow label="Résidence" {...text('residenceName')} />
              <RowSplit>
                <TextRow label="Étage" {...text('floor')} />
                <TextRow label="Porte" {...text('door')} />
                <TextRow label="Lot" {...text('lotNumber')} />
              </RowSplit>
            </FieldGroup>

            {isExtended ? (
              <>
                <FieldGroup title="Caractéristiques">
                  <ChipsRow
                    label="Type de bien"
                    options={withCurrentOption(PROPERTY_TYPE_OPTIONS, initial.propertyType)}
                    {...choice('propertyType')}
                  />
                  <RowSplit>
                    <TextRow
                      label="Surface"
                      {...text('surfaceArea')}
                      keyboardType="decimal-pad"
                      suffix="m²"
                    />
                    <TextRow label="Pièces" {...text('roomCount')} keyboardType="number-pad" />
                  </RowSplit>
                  <TextRow
                    label="Année de construction"
                    {...text('constructionYear')}
                    keyboardType="number-pad"
                    maxLength={4}
                  />
                  <ChipsRow
                    label="Type de propriété"
                    options={OWNERSHIP_TYPE_OPTIONS}
                    clearable
                    {...choice('ownershipType')}
                  />
                  <ToggleRow label="Gaz" {...toggle('hasGas')} />
                  <ToggleRow label="Électricité" {...toggle('hasElectricity')} />
                </FieldGroup>

                <FieldGroup title="Transaction" bare>
                  <Segmented
                    options={TRANSACTION_TYPE_OPTIONS}
                    value={values.transactionType as (typeof TRANSACTION_TYPE_OPTIONS)[number]['value'] | null}
                    disabled={isSaving}
                    onChange={(value) => set('transactionType', value)}
                  />
                </FieldGroup>

                <FieldGroup title="Mission">
                  <ChipsRow options={MISSION_TYPE_OPTIONS} {...choice('missionType')} />
                </FieldGroup>
              </>
            ) : null}

            <FieldGroup title="Accès">
              <TextRow label="Contact sur place" {...text('onSiteContactName')} />
              <TextRow
                label="Téléphone du contact"
                {...text('onSiteContactPhone')}
                keyboardType="phone-pad"
              />
              <TextRow
                label="Conditions d’accès"
                multiline
                {...text('accessConditions')}
                maxLength={1000}
              />
            </FieldGroup>
          </>
        ) : null}

        {tab === 'pricing' ? <PricingTab folder={folder} onFolderChange={setFolder} /> : null}

        {tab === 'billing' ? (
          <>
            <FieldGroup hint="Une facture déjà émise n’est pas modifiée par ces changements.">
              <ToggleRow
                label="Facturer une autre personne"
                hint="Sinon, la facture est adressée au client du dossier."
                {...toggle('billingDifferent')}
              />
              {values.billingDifferent ? (
                <ToggleRow label="C’est une société" {...toggle('billingIsCompany')} />
              ) : null}
            </FieldGroup>

            {values.billingDifferent ? (
              <>
                <FieldGroup title={values.billingIsCompany ? 'Société' : 'Destinataire'}>
                  {values.billingIsCompany ? (
                    <TextRow label="Raison sociale" {...text('billingCompanyName')} />
                  ) : null}
                  {values.billingIsCompany ? (
                    <TextRow
                      label="SIRET"
                      {...text('billingSiret')}
                      keyboardType="number-pad"
                      maxLength={14}
                    />
                  ) : null}
                  {values.billingIsCompany ? (
                    <TextRow
                      label="N° de TVA"
                      {...text('billingVatNumber')}
                      autoCapitalize="characters"
                      autoCorrect={false}
                      maxLength={20}
                    />
                  ) : null}
                  <RowSplit>
                    <TextRow label="Prénom" {...text('billingFirstName')} autoCapitalize="words" />
                    <TextRow label="Nom" {...text('billingLastName')} autoCapitalize="words" />
                  </RowSplit>
                </FieldGroup>

                <FieldGroup title="Coordonnées de facturation">
                  <TextRow
                    label="Email"
                    {...text('billingEmail')}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                  <TextRow label="Téléphone" {...text('billingPhone')} keyboardType="phone-pad" />
                  <TextRow label="Adresse" {...text('billingAddress')} />
                  <RowSplit>
                    <TextRow
                      label="Code postal"
                      {...text('billingPostalCode')}
                      keyboardType="number-pad"
                      maxLength={10}
                    />
                    <TextRow label="Ville" {...text('billingCity')} />
                  </RowSplit>
                </FieldGroup>
              </>
            ) : null}
          </>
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
            {isDirty
              ? `${changed.length} modification${changed.length > 1 ? 's' : ''} à enregistrer`
              : 'Aucune modification à enregistrer'}
          </ThemedText>
          <Button onPress={handleSave} disabled={!isDirty} loading={isSaving}>
            Enregistrer
          </Button>
        </View>
      </View>

      {isPickingSalesPerson && folder.organizationId ? (
        <SalesPersonSheet
          organizationId={folder.organizationId}
          selectedId={values.salesPersonId}
          onSelect={(member) => {
            set('salesPersonId', member?.id ?? null);
            setSalesPersonName(member?.name ?? null);
            setIsPickingSalesPerson(false);
          }}
          onClose={() => setIsPickingSalesPerson(false)}
        />
      ) : null}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 32, gap: 20 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  centerText: { textAlign: 'center' },
  back: { marginTop: 12 },
  headerCancel: { fontSize: 16 },
  saveBar: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16, paddingTop: 10 },
  saveBarContent: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  saveBarText: { flex: 1 },
});
