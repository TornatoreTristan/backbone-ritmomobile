import Ionicons from '@expo/vector-icons/Ionicons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { StaleDataNotice } from '@/components/stale-data-notice';
import { API_URL } from '@/constants/api';
import { Radius } from '@/constants/theme';
import { useColors } from '@/hooks/use-theme-color';
import { useOrganization } from '@/contexts/organization-context';
import { FolderDock, type DockKey } from '@/components/folder-dock';
import { ApiError } from '@/services/api';
import { centeredContent } from '@/constants/layout';
import {
  FOLDER_STATUS_LABELS,
  FOLDER_STATUS_TONE,
  INTERVENTION_STATUS_LABELS,
  INTERVENTION_STATUS_TONE,
  INVOICE_STATUS_LABELS,
  INVOICE_STATUS_TONE,
  QUOTE_STATUS_LABELS,
  QUOTE_STATUS_TONE,
} from '@/constants/status-maps';
import { useScreenResource } from '@/hooks/use-screen-resource';
import { openDocumentUrl, openExternalUrl, telUrl } from '@/services/open-link';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  type FolderCategory,
  type FolderDetail,
  type FolderFile,
  type FolderFileCategory,
  type FolderInterventionSummary,
  type FolderInvoiceSummary,
  type FolderQuoteSummary,
  type FolderReport,
  getFolderById,
  getFolderFiles,
  getFolderReports,
  uploadFolderFile,
} from '@/services/folders';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { usePartnerBack } from '@/hooks/use-partner-back';
import { useState } from 'react';
import {
  ActionSheetIOS,
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

const CATEGORY_LABELS: Record<FolderCategory, string> = {
  document: 'Document',
  diagnostic: 'Diagnostic',
  photo: 'Photo',
  invoice: 'Facture',
  quote: 'Devis',
  contract: 'Contrat',
  other: 'Autre',
};

const CATEGORY_ICONS: Record<FolderCategory, string> = {
  document: 'DOC',
  diagnostic: 'DGN',
  photo: 'IMG',
  invoice: 'FAC',
  quote: 'DEV',
  contract: 'CTR',
  other: 'FIL',
};

const dateFormatter = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const dateTimeFormatter = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  day: '2-digit',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
});

function formatDateTime(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (isNaN(date.getTime())) return null;
  return dateTimeFormatter.format(date);
}

/**
 * Une date seule (`YYYY-MM-DD`, ex. date d'émission) est lue comme minuit UTC par
 * `new Date` : à l'ouest de Greenwich le jour affiché serait la veille. On la
 * construit donc en heure locale.
 */
function formatDate(iso: string | null): string | null {
  if (!iso) return null;
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  const date = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(iso);
  if (isNaN(date.getTime())) return null;
  return dateFormatter.format(date);
}

/** Montant en centimes entiers : évite les restes du type 1e-14 en flottant. */
function toCents(value: number | string | null | undefined): number {
  const num = Number(value ?? 0);
  return Number.isFinite(num) ? Math.round(num * 100) : 0;
}

function formatAmount(value: number): string {
  return priceFormatter.format(value);
}

function formatPercent(value: number): string {
  const rounded = Number.isInteger(value) ? String(value) : value.toFixed(1);
  return `${rounded}%`;
}

const priceFormatter = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
});

function formatPrice(raw: string | null): string | null {
  if (raw === null) return null;
  const num = Number(raw);
  if (isNaN(num)) return null;
  return priceFormatter.format(num);
}

function formatClientAddress(folder: FolderDetail): string | null {
  const cityPart = [folder.clientPostalCode, folder.clientCity].filter(Boolean).join(' ').trim();
  if (folder.clientAddress) {
    return cityPart ? `${folder.clientAddress}, ${cityPart}` : folder.clientAddress;
  }
  return cityPart || null;
}

function pickMainIntervention(
  interventions: FolderInterventionSummary[],
): FolderInterventionSummary | null {
  if (interventions.length === 0) return null;
  const completed = interventions.filter((i) => i.status === 'completed');
  if (completed.length > 0) return completed[completed.length - 1];
  const active = interventions.filter((i) => i.status !== 'cancelled');
  return active[0] ?? interventions[0];
}

function formatDuration(minutes: number): string | null {
  if (!minutes || minutes <= 0) return null;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours === 0) return `${mins} min`;
  if (mins === 0) return `${hours} h`;
  return `${hours} h ${mins}`;
}

type StepState = 'done' | 'current' | 'upcoming';

type ProgressStep = {
  key: string;
  label: string;
  date: string | null;
  reached: boolean;
};

/**
 * Suivi d'avancement — repris du portail web partenaire (Créé → Devis →
 * Intervention → Rapport → Réglé). On le dérive des données exposées au mobile :
 * devis, factures payées et rapports (fichiers diagnostic).
 */
function buildSteps(folder: FolderDetail, reports: FolderReport[]): ProgressStep[] {
  const hasQuote = folder.quotes.length > 0;
  const hasReport = reports.length > 0;
  const isPaid =
    folder.paidAt != null || folder.invoices.some((invoice) => invoice.status === 'paid');

  const interventions = folder.interventions ?? [];
  const mainIntervention = pickMainIntervention(interventions);
  const interventionDone = interventions.some((i) => i.status === 'completed');
  const interventionReached =
    interventions.length > 0 && (interventionDone || hasReport || isPaid);
  const interventionDate = formatDate(
    mainIntervention?.completedAt ?? mainIntervention?.scheduledAt ?? null,
  );

  return [
    { key: 'created', label: 'Créé', date: formatDate(folder.createdAt), reached: true },
    {
      key: 'quote',
      label: 'Devis',
      date: hasQuote ? formatDate(folder.quotes[0].issueDate) : null,
      reached: hasQuote,
    },
    {
      key: 'intervention',
      label: 'Intervention',
      date: interventionDate,
      reached: interventionReached,
    },
    {
      key: 'report',
      label: 'Rapport',
      date: hasReport ? formatDate(reports[0].createdAt) : null,
      reached: hasReport,
    },
    { key: 'paid', label: 'Réglé', date: null, reached: isPaid },
  ];
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

function categoryFromMime(mimeType: string): FolderFileCategory {
  if (mimeType.startsWith('image/')) return 'photo';
  return 'document';
}

type PickedFile = {
  uri: string;
  name: string;
  mimeType: string;
  /** Taille en octets, quand le sélecteur la fournit. */
  size: number | null;
};

type PickSource = 'document' | 'gallery' | 'camera';

/** Au-delà, l'envoi a peu de chances d'aboutir sur réseau mobile. */
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

const SETTINGS_HINT = "dans les réglages de votre appareil";

async function pickDocument(): Promise<PickedFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled) return null;
  const asset = result.assets[0];
  return {
    uri: asset.uri,
    name: asset.name,
    mimeType: asset.mimeType ?? 'application/octet-stream',
    size: asset.size ?? null,
  };
}

function fromImageAsset(asset: ImagePicker.ImagePickerAsset): PickedFile {
  return {
    uri: asset.uri,
    name: asset.fileName ?? `photo-${Date.now()}.jpg`,
    mimeType: asset.mimeType ?? 'image/jpeg',
    size: asset.fileSize ?? null,
  };
}

async function pickFromGallery(): Promise<PickedFile | null> {
  const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (status !== 'granted') {
    Alert.alert(
      'Permission refusée',
      `Autorisez l'accès à la galerie ${SETTINGS_HINT} pour joindre des photos.`,
    );
    return null;
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.85,
    allowsMultipleSelection: false,
  });
  if (result.canceled) return null;
  return fromImageAsset(result.assets[0]);
}

async function pickFromCamera(): Promise<PickedFile | null> {
  const { status } = await ImagePicker.requestCameraPermissionsAsync();
  if (status !== 'granted') {
    Alert.alert(
      'Permission refusée',
      `Autorisez l'accès à l'appareil photo ${SETTINGS_HINT} pour prendre des photos.`,
    );
    return null;
  }
  const result = await ImagePicker.launchCameraAsync({
    quality: 0.85,
  });
  if (result.canceled) return null;
  return fromImageAsset(result.assets[0]);
}

const PICKERS: Record<PickSource, () => Promise<PickedFile | null>> = {
  document: pickDocument,
  gallery: pickFromGallery,
  camera: pickFromCamera,
};

type ScreenData = {
  folder: FolderDetail;
  files: FolderFile[];
  reports: FolderReport[];
  /** Les rapports n'ont pas pu être chargés : à ne pas confondre avec « aucun rapport ». */
  reportsFailed: boolean;
};

async function fetchScreenData(id: string): Promise<ScreenData> {
  const [folder, files, reports] = await Promise.all([
    getFolderById(id),
    getFolderFiles(id),
    // Les rapports sont secondaires : un échec (ou backend non déployé) ne
    // doit pas bloquer l'affichage du dossier.
    getFolderReports(id).catch(() => null),
  ]);
  return { folder, files, reports: reports ?? [], reportsFailed: reports === null };
}

function describeLoadError(err: unknown): string {
  if (err instanceof ApiError && err.status === 403) {
    return "Accès refusé. Vous n'êtes pas autorisé à consulter ce dossier.";
  }
  if (err instanceof ApiError && err.status === 404) return 'Dossier introuvable.';
  return 'Impossible de charger le dossier. Veuillez réessayer.';
}

export default function FolderDetailScreen() {
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();
  // Ouvert depuis une fiche partenaire : le retour y ramène, pas à l'accueil.
  const backToPartner = usePartnerBack(from);
  const colors = useColors();
  const router = useRouter();
  const goBack = backToPartner ?? (() => router.back());
  const { isStaff } = useOrganization();

  // Clé = id du dossier. L'écran reste monté d'un dossier à l'autre (il vit dans
  // les Tabs) : la fiche précédente n'est jamais affichée sous le nouvel id, et
  // une réponse tardive (chargement, rafraîchissement, fin d'envoi de fichier)
  // pour un autre dossier est ignorée. Dossier, fichiers et rapports sont
  // rechargés silencieusement à chaque retour sur l'écran.
  const { data, isLoading, isRefreshing, error, refreshFailed, reload, refresh } =
    useScreenResource(id || null, fetchScreenData, describeLoadError);
  // L'envoi en cours est rattaché à son dossier : en ouvrant un autre dossier
  // pendant l'envoi, le bouton « Ajouter un fichier » de celui-ci reste libre.
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const isUploading = uploadingId === id;

  async function pickAndUpload(source: PickSource) {
    if (isUploading) return;
    let picked: PickedFile | null;
    try {
      picked = await PICKERS[source]();
    } catch {
      Alert.alert(
        'Sélection impossible',
        source === 'camera'
          ? "L'appareil photo n'est pas disponible sur cet appareil."
          : "Le fichier n'a pas pu être sélectionné. Réessayez.",
      );
      return;
    }
    if (!picked) return;
    if (picked.size !== null && picked.size > MAX_UPLOAD_BYTES) {
      Alert.alert(
        'Fichier trop volumineux',
        `Ce fichier pèse ${formatBytes(picked.size)}. La taille maximale est de ${formatBytes(MAX_UPLOAD_BYTES)}.`,
      );
      return;
    }

    setUploadingId(id);
    const clearUploading = () => setUploadingId((current) => (current === id ? null : current));
    try {
      await uploadFolderFile(id, picked, categoryFromMime(picked.mimeType));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Une erreur est survenue.';
      Alert.alert('Envoi impossible', message);
      clearUploading();
      return;
    }
    clearUploading();
    // Si ce rechargement échoue, le bandeau « Actualisation impossible » s'affiche :
    // l'utilisateur sait que le fichier est envoyé mais que la liste n'est pas à jour.
    await reload();
  }

  function openFilePicker() {
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ['Annuler', 'Document', 'Photo de la galerie', 'Prendre une photo'],
          cancelButtonIndex: 0,
        },
        (buttonIndex) => {
          if (buttonIndex === 1) pickAndUpload('document');
          else if (buttonIndex === 2) pickAndUpload('gallery');
          else if (buttonIndex === 3) pickAndUpload('camera');
        },
      );
    } else {
      Alert.alert('Ajouter un fichier', 'Choisissez une source', [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Document', onPress: () => pickAndUpload('document') },
        { text: 'Photo de la galerie', onPress: () => pickAndUpload('gallery') },
        { text: 'Prendre une photo', onPress: () => pickAndUpload('camera') },
      ]);
    }
  }

  if (isLoading) {
    return (
      <ThemedView style={styles.container}>
        <SafeAreaView style={styles.safeArea} edges={['top']}>
          <BackBar onBack={goBack} />
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.foreground} />
          </View>
        </SafeAreaView>
      </ThemedView>
    );
  }

  if (error || !data) {
    return (
      <ThemedView style={styles.container}>
        <SafeAreaView style={styles.safeArea} edges={['top']}>
          <BackBar onBack={goBack} />
          <View style={styles.center}>
            <ThemedText tone="destructive" style={styles.errorText}>
              {error ?? 'Dossier introuvable.'}
            </ThemedText>
            {error ? (
              <Button size="sm" onPress={reload} style={{ marginTop: 12 }}>
                Réessayer
              </Button>
            ) : null}
            <Button variant="outline" size="sm" onPress={goBack} style={{ marginTop: 12 }}>
              Retour
            </Button>
          </View>
        </SafeAreaView>
      </ThemedView>
    );
  }

  const { folder, files, reports, reportsFailed } = data;
  // `canEdit` vient du backend (staff de l'org du dossier). Absent = backend antérieur
  // sans PATCH /api/v1/folders/:id → pas de bouton.
  const canEdit = folder.canEdit === true;
  const priceHt = formatPrice(folder.finalPriceHt);
  const priceTtc = formatPrice(folder.finalPriceTtc);
  const discountCents = toCents(folder.discountAmountTtc);
  const discountPercent = Number(folder.discountPercent ?? 0);
  const hasDiscount = discountCents > 0 || discountPercent > 0;

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <BackBar
          onBack={goBack}
          onEdit={
            canEdit
              ? () => router.push({ pathname: '/folder-edit/[id]', params: { id: folder.id } })
              : undefined
          }
        />
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            centeredContent,
            isStaff && styles.scrollContentStaff,
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={refresh}
              tintColor={colors.foreground}
            />
          }>
        <StaleDataNotice visible={refreshFailed} />

        <FolderHeader folder={folder} />

        <ProgressTimeline folder={folder} reports={reports} />

        {(folder.interventions?.length ?? 0) > 0 ? (
          <Section title="Intervention">
            {folder.interventions.map((intervention, idx) => (
              <View key={intervention.id}>
                {idx > 0 ? <Separator /> : null}
                <InterventionRow intervention={intervention} />
              </View>
            ))}
          </Section>
        ) : null}

        {priceHt || priceTtc || hasDiscount ? (
          <Section title="Montants">
            {hasDiscount && folder.originalPriceTtc != null ? (
              <InfoRow
                label="Prix initial TTC"
                value={formatAmount(Number(folder.originalPriceTtc))}
                muted
              />
            ) : null}
            {hasDiscount ? (
              <DiscountRow amountCents={discountCents} percent={discountPercent} />
            ) : null}
            {priceHt ? <InfoRow label="Prix HT" value={priceHt} /> : null}
            {priceTtc ? <InfoRow label="Prix TTC" value={priceTtc} /> : null}
          </Section>
        ) : null}

        {folder.prestations.length > 0 ? (
          <Section title="Prestations">
            <View style={styles.prestationList}>
              {folder.prestations.map((prestation) => (
                <PrestationBadge key={prestation.id} prestation={prestation} />
              ))}
            </View>
          </Section>
        ) : null}

        <Section title="Bien immobilier">
          {folder.propertyAddress ? (
            <InfoRow label="Adresse" value={folder.propertyAddress} />
          ) : (
            <ThemedText type="muted">Adresse non renseignée</ThemedText>
          )}
        </Section>

        <Section title="Informations client">
          <InfoRow label="Nom" value={folder.clientName} />
          {folder.clientEmail ? <InfoRow label="Email" value={folder.clientEmail} /> : null}
          {folder.clientPhone ? <InfoRow label="Téléphone" value={folder.clientPhone} /> : null}
          {formatClientAddress(folder) ? (
            <InfoRow label="Adresse" value={formatClientAddress(folder)!} />
          ) : null}
        </Section>

        {folder.partnerNotes ? (
          <Section title="Notes">
            <ThemedText style={styles.notes}>{folder.partnerNotes}</ThemedText>
          </Section>
        ) : null}

        <Section title="Devis">
          {folder.quotes.length === 0 ? (
            <ThemedText type="muted" style={styles.emptyFiles}>
              Aucun devis
            </ThemedText>
          ) : (
            folder.quotes.map((quote, idx) => (
              <View key={quote.id}>
                {idx > 0 ? <Separator /> : null}
                <QuoteRow quote={quote} />
              </View>
            ))
          )}
        </Section>

        <Section title="Factures">
          {folder.invoices.length === 0 ? (
            <ThemedText type="muted" style={styles.emptyFiles}>
              Aucune facture
            </ThemedText>
          ) : (
            folder.invoices.map((invoice, idx) => (
              <View key={invoice.id}>
                {idx > 0 ? <Separator /> : null}
                <InvoiceRow invoice={invoice} />
              </View>
            ))
          )}
        </Section>

        <Section title="Rapports">
          {reportsFailed ? (
            <ThemedText type="muted" style={styles.emptyFiles}>
              Rapports indisponibles pour le moment. Tirez vers le bas pour réessayer.
            </ThemedText>
          ) : reports.length === 0 ? (
            <ThemedText type="muted" style={styles.emptyFiles}>
              Aucun rapport
            </ThemedText>
          ) : (
            <View>
              {reports.map((report, idx) => (
                <View key={report.id}>
                  {idx > 0 ? <Separator /> : null}
                  <ReportRow report={report} />
                </View>
              ))}
            </View>
          )}
        </Section>

        <Section title="Fichiers">
          <ThemedText type="muted" style={styles.fileHelp}>
            Ajoutez des documents clients comme les anciens diagnostics, factures de rénovation, etc.
          </ThemedText>
          <AddFileButton onPress={openFilePicker} isUploading={isUploading} />
          {files.length === 0 ? (
            <ThemedText type="muted" style={styles.emptyFiles}>
              Aucun fichier
            </ThemedText>
          ) : (
            <View style={{ marginTop: 4 }}>
              {files.map((file, idx) => (
                <View key={file.id}>
                  {idx > 0 ? <Separator /> : null}
                  <FileRow file={file} />
                </View>
              ))}
            </View>
          )}
        </Section>
        </ScrollView>
        {isStaff ? (
          <FolderDock
            active="infos"
            onSelect={(key: DockKey) => {
              if (key !== 'infos') {
                router.push({
                  pathname: '/folders/activities',
                  params: { folderId: folder.id, tab: key },
                });
              }
            }}
          />
        ) : null}
      </SafeAreaView>
    </ThemedView>
  );
}

function FolderHeader({ folder }: { folder: FolderDetail }) {
  const colors = useColors();
  const interventionAddress = folder.propertyAddress ?? formatClientAddress(folder);

  return (
    <View style={styles.header}>
      <View style={styles.headerTop}>
        <ThemedText type="label" tone="primary" style={styles.headerReference}>
          DOSSIER {folder.reference}
        </ThemedText>
        <Badge tone={FOLDER_STATUS_TONE[folder.status]}>
          {FOLDER_STATUS_LABELS[folder.status]}
        </Badge>
      </View>
      <ThemedText type="title" style={styles.headerTitle}>
        {folder.clientName}
      </ThemedText>
      {interventionAddress ? (
        <View style={styles.headerSubtitle}>
          <View style={[styles.pin, { borderColor: colors.mutedForeground }]} />
          <ThemedText type="muted" style={styles.headerAddress}>
            {interventionAddress}
          </ThemedText>
        </View>
      ) : null}
    </View>
  );
}

function ProgressTimeline({
  folder,
  reports,
}: {
  folder: FolderDetail;
  reports: FolderReport[];
}) {
  const colors = useColors();
  const steps = buildSteps(folder, reports);
  const lastReached = steps.reduce((acc, step, index) => (step.reached ? index : acc), 0);
  const currentLabel = steps[lastReached]?.label ?? '—';

  return (
    <Card style={styles.timelineCard}>
      <View style={styles.timelineHeader}>
        <ThemedText type="label" tone="primary" style={styles.sectionTitle}>
          AVANCEMENT
        </ThemedText>
        <Badge tone="success">{currentLabel}</Badge>
      </View>

      <View style={styles.timeline}>
        {steps.map((step, index) => {
          const state: StepState =
            index < lastReached ? 'done' : index === lastReached ? 'current' : 'upcoming';
          const isLast = index === steps.length - 1;
          const lineColor = index < lastReached ? colors.primary : colors.border;

          return (
            <View key={step.key} style={styles.tlRow}>
              <View style={styles.tlRail}>
                <StepDot state={state} />
                {!isLast ? (
                  <View style={[styles.tlLine, { backgroundColor: lineColor }]} />
                ) : null}
              </View>
              <View style={[styles.tlContent, isLast && styles.tlContentLast]}>
                <ThemedText
                  type="defaultSemiBold"
                  style={{
                    color: state === 'upcoming' ? colors.mutedForeground : colors.foreground,
                  }}>
                  {step.label}
                </ThemedText>
                {step.date ? (
                  <ThemedText type="caption" tone="mutedForeground">
                    {step.date}
                  </ThemedText>
                ) : state === 'current' ? (
                  <ThemedText type="caption" tone="primary">
                    En cours
                  </ThemedText>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>
    </Card>
  );
}

function StepDot({ state }: { state: StepState }) {
  const colors = useColors();

  if (state === 'done') {
    return (
      <View style={[styles.dot, { backgroundColor: colors.primary, borderColor: colors.primary }]}>
        <ThemedText style={[styles.dotCheck, { color: colors.primaryForeground }]}>✓</ThemedText>
      </View>
    );
  }

  if (state === 'current') {
    return (
      <View
        style={[
          styles.dot,
          { backgroundColor: colors.primary + '1A', borderColor: colors.primary },
        ]}>
        <View style={[styles.dotInner, { backgroundColor: colors.primary }]} />
      </View>
    );
  }

  return <View style={[styles.dot, { backgroundColor: colors.card, borderColor: colors.border }]} />;
}

interface SectionProps {
  title: string;
  children: React.ReactNode;
}

function Section({ title, children }: SectionProps) {
  return (
    <Card style={styles.section}>
      <ThemedText
        type="label"
        tone="primary"
        style={styles.sectionTitle}
        accessibilityRole="header">
        {title.toUpperCase()}
      </ThemedText>
      {children}
    </Card>
  );
}

function InfoRow({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <View style={styles.row}>
      <ThemedText type="muted">{label}</ThemedText>
      <ThemedText type={muted ? 'muted' : undefined} style={muted ? styles.infoValueMuted : styles.infoValue}>
        {value}
      </ThemedText>
    </View>
  );
}

function DiscountRow({ amountCents, percent }: { amountCents: number; percent: number }) {
  const colors = useColors();
  const hasAmount = amountCents > 0;
  const percentLabel = percent > 0 ? `−${formatPercent(percent)}` : null;
  // Sans montant connu, on affiche le pourcentage plutôt qu'un « −0,00 € » trompeur.
  const label = hasAmount && percentLabel ? `Remise partenaire (${percentLabel})` : 'Remise partenaire';
  const value = hasAmount ? `−${formatAmount(amountCents / 100)}` : (percentLabel ?? '');
  return (
    <View style={styles.row}>
      <ThemedText type="muted" style={{ color: colors.primary }}>
        {label}
      </ThemedText>
      <ThemedText style={[styles.infoValue, { color: colors.primary }]}>{value}</ThemedText>
    </View>
  );
}

function AddFileButton({ onPress, isUploading }: { onPress: () => void; isUploading: boolean }) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={isUploading}
      accessibilityRole="button"
      accessibilityLabel={isUploading ? 'Envoi du fichier en cours' : 'Ajouter un fichier'}
      accessibilityState={{ disabled: isUploading, busy: isUploading }}
      style={({ pressed }) => [
        styles.addFile,
        { borderColor: colors.border },
        (pressed || isUploading) && { opacity: 0.5 },
      ]}>
      {isUploading ? (
        <>
          <ActivityIndicator size="small" color={colors.mutedForeground} />
          <ThemedText type="muted">Envoi en cours…</ThemedText>
        </>
      ) : (
        <ThemedText type="muted" style={{ fontWeight: '500' }}>
          + Ajouter un fichier
        </ThemedText>
      )}
    </Pressable>
  );
}

function BackBar({ onBack, onEdit }: { onBack: () => void; onEdit?: () => void }) {
  const colors = useColors();
  return (
    <View style={[styles.backBar, styles.backBarRow]}>
      <Pressable
        onPress={onBack}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel="Retour"
        style={({ pressed }) => [
          styles.backButton,
          { backgroundColor: colors.muted, borderColor: colors.border },
          pressed && { opacity: 0.7 },
        ]}>
        <ThemedText style={[styles.backChevron, { color: colors.foreground }]}>‹</ThemedText>
      </Pressable>
      {onEdit ? (
        <Pressable
          onPress={onEdit}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Modifier le dossier"
          style={({ pressed }) => [
            styles.editButton,
            { backgroundColor: colors.muted, borderColor: colors.border },
            pressed && { opacity: 0.7 },
          ]}>
          <Ionicons name="create-outline" size={16} color={colors.foreground} />
          <ThemedText style={[styles.editLabel, { color: colors.foreground }]}>Modifier</ThemedText>
        </Pressable>
      ) : null}
    </View>
  );
}

function PrestationBadge({
  prestation,
}: {
  prestation: FolderDetail['prestations'][number];
}) {
  const colors = useColors();
  return (
    <View
      style={[
        styles.prestationBadge,
        { backgroundColor: colors.muted, borderColor: colors.border },
      ]}>
      {prestation.iconUrl ? (
        <Image
          source={{ uri: prestation.iconUrl }}
          style={styles.prestationIcon}
          accessibilityIgnoresInvertColors
        />
      ) : null}
      <ThemedText style={[styles.prestationLabel, { color: colors.foreground }]}>
        {prestation.name}
      </ThemedText>
    </View>
  );
}

function QuoteRow({ quote }: { quote: FolderQuoteSummary }) {
  const colors = useColors();
  const date = formatDate(quote.issueDate);
  const canOpen = quote.publicToken !== null;

  function handleOpen() {
    if (quote.publicToken) {
      openExternalUrl(`${API_URL}/quote/${quote.publicToken}`);
    }
  }

  return (
    <Pressable
      onPress={canOpen ? handleOpen : undefined}
      disabled={!canOpen}
      accessibilityRole={canOpen ? 'button' : undefined}
      accessibilityLabel={canOpen ? `Ouvrir le devis ${quote.reference}` : undefined}
      style={({ pressed }) => [
        canOpen ? styles.docRowTappable : styles.docRow,
        pressed && canOpen && { backgroundColor: colors.surfaceOverlay },
      ]}>
      <View style={styles.docInfo}>
        <View style={styles.docTopRow}>
          <ThemedText
            style={[styles.docReference, canOpen && { color: colors.primary }]}
            numberOfLines={1}>
            {quote.reference}
          </ThemedText>
          <Badge tone={QUOTE_STATUS_TONE[quote.status]}>
            {QUOTE_STATUS_LABELS[quote.status]}
          </Badge>
        </View>
        <View style={styles.docBottomRow}>
          <ThemedText type="caption" tone="mutedForeground">
            {date ?? '—'}
          </ThemedText>
          <ThemedText type="defaultSemiBold" style={{ color: colors.foreground }}>
            {formatAmount(quote.amountTtc)}
          </ThemedText>
        </View>
        {canOpen ? (
          <ThemedText type="caption" tone="primary" style={styles.openHint}>
            Ouvrir le devis ↗
          </ThemedText>
        ) : null}
      </View>
      {canOpen ? <RowChevron /> : null}
    </Pressable>
  );
}

function RowChevron() {
  const colors = useColors();
  return (
    <ThemedText
      style={[styles.chevron, { color: colors.mutedForeground }]}
      accessibilityElementsHidden
      importantForAccessibility="no">
      ›
    </ThemedText>
  );
}

function InvoiceRow({ invoice }: { invoice: FolderInvoiceSummary }) {
  const colors = useColors();
  const date = formatDate(invoice.issueDate);
  const paidCents = toCents(invoice.amountPaid);
  const remainingCents = toCents(invoice.amountTtc) - paidCents;
  const canOpen = invoice.url !== null;

  return (
    <Pressable
      onPress={canOpen ? () => openDocumentUrl(invoice.url!) : undefined}
      disabled={!canOpen}
      accessibilityRole={canOpen ? 'button' : undefined}
      accessibilityLabel={canOpen ? `Ouvrir la facture ${invoice.reference}` : undefined}
      style={({ pressed }) => [
        canOpen ? styles.docRowTappable : styles.docRow,
        pressed && canOpen && { backgroundColor: colors.surfaceOverlay },
      ]}>
      <View style={styles.docInfo}>
        <View style={styles.docTopRow}>
          <ThemedText
            style={[styles.docReference, canOpen && { color: colors.primary }]}
            numberOfLines={1}>
            {invoice.reference}
          </ThemedText>
          <Badge tone={INVOICE_STATUS_TONE[invoice.status]}>
            {INVOICE_STATUS_LABELS[invoice.status]}
          </Badge>
        </View>
        <View style={styles.docBottomRow}>
          <ThemedText type="caption" tone="mutedForeground">
            {date ?? '—'}
            {paidCents > 0 && remainingCents > 0
              ? ` · Reste ${formatAmount(remainingCents / 100)}`
              : ''}
          </ThemedText>
          <ThemedText type="defaultSemiBold" style={{ color: colors.foreground }}>
            {formatAmount(invoice.amountTtc)}
          </ThemedText>
        </View>
        {canOpen ? (
          <ThemedText type="caption" tone="primary" style={styles.openHint}>
            Ouvrir la facture ↗
          </ThemedText>
        ) : null}
      </View>
      {canOpen ? <RowChevron /> : null}
    </Pressable>
  );
}

function InterventionRow({ intervention }: { intervention: FolderInterventionSummary }) {
  const rawDate = formatDateTime(intervention.scheduledAt);
  const dateLabel = rawDate ? rawDate.charAt(0).toUpperCase() + rawDate.slice(1) : 'Date à définir';
  const duration = formatDuration(intervention.durationMinutes);
  const hasTechnician =
    !!intervention.technicianName ||
    !!intervention.technicianEmail ||
    !!intervention.technicianPhone ||
    !!intervention.technicianAvatarUrl;

  return (
    <View style={styles.interventionRow}>
      <View style={styles.interventionTop}>
        <ThemedText type="defaultSemiBold" style={styles.interventionDate}>
          {dateLabel}
        </ThemedText>
        <Badge tone={INTERVENTION_STATUS_TONE[intervention.status]}>
          {INTERVENTION_STATUS_LABELS[intervention.status]}
        </Badge>
      </View>
      {duration ? (
        <ThemedText type="caption" tone="mutedForeground">
          {duration}
        </ThemedText>
      ) : null}
      {hasTechnician ? <TechnicianBlock intervention={intervention} /> : null}
    </View>
  );
}

function TechnicianBlock({ intervention }: { intervention: FolderInterventionSummary }) {
  const colors = useColors();
  const name = intervention.technicianName ?? 'Technicien';
  const email = intervention.technicianEmail;
  const phone = intervention.technicianPhone;

  return (
    <View style={[styles.techRow, { borderTopColor: colors.border }]}>
      {intervention.technicianAvatarUrl ? (
        <Image
          source={{ uri: intervention.technicianAvatarUrl }}
          style={styles.techAvatar}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <View style={[styles.techAvatar, styles.techAvatarFallback, { backgroundColor: colors.muted }]}>
          <ThemedText type="caption" tone="mutedForeground" style={styles.techInitials}>
            {getInitials(name)}
          </ThemedText>
        </View>
      )}
      <View style={styles.techInfo}>
        <ThemedText type="defaultSemiBold" numberOfLines={1}>
          {name}
        </ThemedText>
        {email ? (
          <Pressable
            onPress={() => openExternalUrl(`mailto:${email}`)}
            hitSlop={6}
            accessibilityRole="link"
            accessibilityLabel={`Envoyer un email à ${name}`}>
            <ThemedText type="caption" tone="primary" numberOfLines={1}>
              {email}
            </ThemedText>
          </Pressable>
        ) : null}
        {phone ? (
          <ThemedText type="caption" tone="mutedForeground">
            {phone}
          </ThemedText>
        ) : null}
      </View>
      {phone ? (
        <Button
          size="sm"
          onPress={() => openExternalUrl(telUrl(phone))}
          accessibilityLabel={`Appeler ${name}`}
          style={styles.techCallButton}>
          Appeler
        </Button>
      ) : null}
    </View>
  );
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}

function ReportRow({ report }: { report: FolderReport }) {
  const colors = useColors();
  const date = formatDate(report.createdAt);
  const meta = [date, formatBytes(report.size)].filter(Boolean).join(' · ');

  return (
    <Pressable
      onPress={() => openDocumentUrl(report.url)}
      accessibilityRole="button"
      accessibilityLabel={`Ouvrir le rapport ${report.filename}`}
      style={({ pressed }) => [
        styles.docRowTappable,
        pressed && { backgroundColor: colors.surfaceOverlay },
      ]}>
      <View style={styles.docInfo}>
        <ThemedText style={[styles.docReference, { color: colors.primary }]} numberOfLines={1}>
          {report.filename}
        </ThemedText>
        <ThemedText type="caption" tone="mutedForeground">
          {meta || 'PDF'}
        </ThemedText>
        <ThemedText type="caption" tone="primary" style={styles.openHint}>
          Ouvrir le rapport ↗
        </ThemedText>
      </View>
      <RowChevron />
    </Pressable>
  );
}

function FileRow({ file }: { file: FolderFile }) {
  const colors = useColors();
  return (
    <Pressable
      onPress={() => openDocumentUrl(file.url)}
      style={({ pressed }) => [
        styles.fileRow,
        pressed && { backgroundColor: colors.surfaceOverlay },
      ]}
      accessibilityRole="button"
      accessibilityLabel={`Ouvrir ${file.originalName}`}>
      <View style={[styles.fileIcon, { backgroundColor: colors.muted }]}>
        <ThemedText type="caption" tone="mutedForeground" style={styles.fileIconLabel}>
          {CATEGORY_ICONS[file.category]}
        </ThemedText>
      </View>
      <View style={styles.fileInfo}>
        <ThemedText style={styles.fileName} numberOfLines={1}>
          {file.originalName}
        </ThemedText>
        <ThemedText type="caption" tone="mutedForeground">
          {CATEGORY_LABELS[file.category]} · {formatBytes(file.size)}
        </ThemedText>
      </View>
      <RowChevron />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1 },
  backBar: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 4,
  },
  backBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  editLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backChevron: {
    fontSize: 24,
    fontWeight: '500',
    lineHeight: 28,
    marginTop: -2,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  errorText: {
    textAlign: 'center',
    fontSize: 15,
    lineHeight: 22,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 40,
    gap: 12,
  },
  scrollContentStaff: {
    paddingBottom: 110,
  },
  header: {
    paddingTop: 4,
    paddingBottom: 4,
    gap: 6,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerReference: {
    letterSpacing: 1,
  },
  headerTitle: {
    fontSize: 26,
    lineHeight: 32,
  },
  headerSubtitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  pin: {
    width: 9,
    height: 9,
    borderRadius: 5,
    borderWidth: 2,
  },
  headerAddress: {
    flex: 1,
  },
  timelineCard: {
    gap: 14,
  },
  timelineHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  timeline: {
    gap: 0,
  },
  tlRow: {
    flexDirection: 'row',
    gap: 12,
  },
  tlRail: {
    width: 28,
    alignItems: 'center',
  },
  tlLine: {
    width: 2,
    flex: 1,
    marginTop: 2,
    borderRadius: 1,
  },
  tlContent: {
    flex: 1,
    paddingBottom: 18,
    gap: 1,
  },
  tlContentLast: {
    paddingBottom: 0,
  },
  dot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotCheck: {
    fontSize: 14,
    lineHeight: 16,
    fontWeight: '700',
  },
  dotInner: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  section: {
    gap: 12,
  },
  sectionTitle: {
    letterSpacing: 0.6,
    marginBottom: 4,
    fontWeight: '700',
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  infoValue: {
    fontWeight: '500',
    textAlign: 'right',
    flex: 1,
  },
  infoValueMuted: {
    textAlign: 'right',
    flex: 1,
    textDecorationLine: 'line-through',
  },
  notes: {
    lineHeight: 21,
  },
  emptyFiles: {
    textAlign: 'center',
    paddingVertical: 8,
  },
  fileHelp: {
    marginBottom: 4,
    lineHeight: 19,
  },
  addFile: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 10,
    marginHorizontal: -10,
    borderRadius: Radius.md,
  },
  fileIcon: {
    width: 38,
    height: 38,
    borderRadius: Radius.sm,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  fileIconLabel: {
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  fileInfo: {
    flex: 1,
    gap: 2,
  },
  fileName: {
    fontSize: 14,
    fontWeight: '500',
  },
  prestationList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  prestationBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  prestationIcon: {
    width: 16,
    height: 16,
    resizeMode: 'contain',
  },
  prestationLabel: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  interventionRow: {
    paddingVertical: 8,
    gap: 4,
  },
  interventionTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  interventionDate: {
    flex: 1,
  },
  techRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  techAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    flexShrink: 0,
  },
  techAvatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  techInitials: {
    fontWeight: '700',
  },
  techInfo: {
    flex: 1,
    gap: 2,
  },
  techCallButton: {
    flexShrink: 0,
  },
  docRow: {
    paddingVertical: 10,
    gap: 4,
  },
  docRowTappable: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 10,
    marginHorizontal: -10,
    borderRadius: Radius.md,
  },
  chevron: {
    fontSize: 26,
    lineHeight: 26,
    fontWeight: '400',
    marginTop: -2,
    flexShrink: 0,
  },
  openHint: {
    fontWeight: '600',
    marginTop: 1,
  },
  docInfo: {
    flex: 1,
    gap: 6,
  },
  docTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  docReference: {
    fontWeight: '600',
    flex: 1,
  },
  docBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
});
