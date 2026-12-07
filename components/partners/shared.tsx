import { StaleDataNotice } from '@/components/stale-data-notice';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { centeredContent } from '@/constants/layout';
import { type PartnerOrigin, usePartnerBack } from '@/hooks/use-partner-back';
import { useColors } from '@/hooks/use-theme-color';
import { openExternalUrl, telUrl } from '@/services/open-link';
import {
  PARTNER_TYPE_LABELS,
  dealStatusLabel,
  formatRevenue,
  initials,
  pluralize,
} from '@/services/partner-form';
import type { GroupStats, PartnerDeal, PartnerRow, PartnerType } from '@/services/partners';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

export const PARTNER_TYPE_TONE: Record<PartnerType, BadgeTone> = {
  independent: 'info',
  network: 'secondary',
  agency: 'warning',
  notary: 'success',
};

const dateFormatter = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

export function formatShortDate(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  return isNaN(date.getTime()) ? null : dateFormatter.format(date);
}

/**
 * Cadre d'une page de détail : bouton retour, action éventuelle, puis
 * chargement, erreur ou contenu défilant avec tirer-pour-rafraîchir.
 */
export function DetailScreen(props: {
  isLoading: boolean;
  error: string | null;
  isRefreshing: boolean;
  refreshFailed: boolean;
  onRefresh: () => void;
  onRetry: () => void;
  action?: { label: string; icon: IoniconName; onPress: () => void };
  /** Page d'origine (paramètre `from`) ; à défaut, retour à la liste. */
  from?: string;
  /** Absent tant que les données ne sont pas chargées. */
  children: ReactNode;
}) {
  const colors = useColors();
  const router = useRouter();
  const backToOrigin = usePartnerBack(props.from);
  const goBack = backToOrigin ?? (() => router.navigate('/partners'));
  const pill = { backgroundColor: colors.muted, borderColor: colors.border };

  return (
    <ThemedView style={styles.fill}>
      <SafeAreaView style={styles.fill} edges={['top']}>
        <View style={styles.topBar}>
          <Pressable
            onPress={goBack}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Retour"
            style={({ pressed }) => [styles.backButton, pill, pressed && styles.pressed]}>
            <ThemedText style={styles.backChevron}>‹</ThemedText>
          </Pressable>
          {props.action && !props.isLoading && !props.error ? (
            <Pressable
              onPress={props.action.onPress}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel={props.action.label}
              style={({ pressed }) => [styles.actionButton, pill, pressed && styles.pressed]}>
              <Ionicons name={props.action.icon} size={16} color={colors.foreground} />
              <ThemedText style={styles.actionLabel}>{props.action.label}</ThemedText>
            </Pressable>
          ) : null}
        </View>

        {props.isLoading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.foreground} />
          </View>
        ) : props.error ? (
          <View style={styles.center}>
            <ThemedText tone="destructive" style={styles.errorText}>
              {props.error}
            </ThemedText>
            <Button variant="outline" size="sm" onPress={props.onRetry}>
              Réessayer
            </Button>
          </View>
        ) : (
          <ScrollView
            contentContainerStyle={[styles.content, centeredContent]}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={props.isRefreshing}
                onRefresh={props.onRefresh}
                tintColor={colors.foreground}
              />
            }>
            <StaleDataNotice visible={props.refreshFailed} />
            {props.children}
          </ScrollView>
        )}
      </SafeAreaView>
    </ThemedView>
  );
}

export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  const colors = useColors();
  return (
    <View
      style={[
        styles.avatar,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.muted },
      ]}>
      <ThemedText style={{ fontSize: size * 0.36, fontWeight: '600' }}>{initials(name)}</ThemedText>
    </View>
  );
}

/** Trois chiffres clés côte à côte. */
export function StatTiles({ items }: { items: { label: string; value: string }[] }) {
  const colors = useColors();
  return (
    <View style={styles.tiles}>
      {items.map((item) => (
        <View
          key={item.label}
          style={[styles.tile, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <ThemedText style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>
            {item.value}
          </ThemedText>
          <ThemedText type="caption" numberOfLines={1}>
            {item.label}
          </ThemedText>
        </View>
      ))}
    </View>
  );
}

export function groupStatTiles(stats: GroupStats) {
  return [
    { label: stats.partnersCount > 1 ? 'Partenaires' : 'Partenaire', value: String(stats.partnersCount) },
    { label: stats.dealsCount > 1 ? 'Affaires' : 'Affaire', value: String(stats.dealsCount) },
    { label: 'Chiffre d’affaires', value: formatRevenue(stats.totalRevenue) },
  ];
}

export function SectionTitle({ title, count }: { title: string; count?: number }) {
  return (
    <ThemedText type="label" tone="primary" style={styles.sectionTitle} accessibilityRole="header">
      {title.toUpperCase()}
      {count !== undefined ? ` · ${count}` : ''}
    </ThemedText>
  );
}

/** Liste encadrée dont les lignes sont séparées par un filet. */
export function RowList({ children, emptyText }: { children: ReactNode[]; emptyText: string }) {
  const colors = useColors();
  if (children.length === 0) {
    return (
      <ThemedText type="muted" style={styles.emptyList}>
        {emptyText}
      </ThemedText>
    );
  }
  return (
    <View style={[styles.rowList, { backgroundColor: colors.card, borderColor: colors.border }]}>
      {children.map((child, index) => (
        <View key={index}>
          {index > 0 ? <View style={[styles.divider, { backgroundColor: colors.border }]} /> : null}
          {child}
        </View>
      ))}
    </View>
  );
}

function Chevron() {
  const colors = useColors();
  return <IconSymbol size={18} name="chevron.right" color={colors.mutedForeground} />;
}

/** Ligne d'un partenaire dans une liste : identité à gauche, activité à droite. */
export function PartnerListRow({ partner, onPress }: { partner: PartnerRow; onPress: () => void }) {
  const context = [partner.network?.name, partner.agency?.name].filter(Boolean).join(' · ');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${partner.fullName}, ${PARTNER_TYPE_LABELS[partner.type]}`}
      style={({ pressed }) => [styles.listRow, pressed && styles.pressed]}>
      <Avatar name={partner.fullName} size={40} />
      <View style={styles.listRowText}>
        <ThemedText type="defaultSemiBold" numberOfLines={1}>
          {partner.fullName}
        </ThemedText>
        <ThemedText type="caption" numberOfLines={1}>
          {context || PARTNER_TYPE_LABELS[partner.type]}
        </ThemedText>
      </View>
      <View style={styles.listRowTrailing}>
        <ThemedText type="defaultSemiBold" style={styles.amount}>
          {formatRevenue(partner.totalRevenue)}
        </ThemedText>
        <ThemedText type="caption">{pluralize(partner.dealsCount, 'affaire')}</ThemedText>
      </View>
      <Chevron />
    </Pressable>
  );
}

/** Ligne d'un réseau ou d'une agence. */
export function GroupListRow(props: {
  name: string;
  detail: string;
  totalRevenue?: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityLabel={props.name}
      style={({ pressed }) => [styles.listRow, pressed && styles.pressed]}>
      <View style={styles.listRowText}>
        <ThemedText type="defaultSemiBold" numberOfLines={1}>
          {props.name}
        </ThemedText>
        <ThemedText type="caption" numberOfLines={1}>
          {props.detail}
        </ThemedText>
      </View>
      {props.totalRevenue !== undefined ? (
        <ThemedText type="defaultSemiBold" style={styles.amount}>
          {formatRevenue(props.totalRevenue)}
        </ThemedText>
      ) : null}
      <Chevron />
    </Pressable>
  );
}

/** Affaire : ouvre le dossier quand il existe. */
export function DealListRow({ deal, from }: { deal: PartnerDeal; from: PartnerOrigin }) {
  const router = useRouter();
  const folderId = deal.folderId;
  const date = formatShortDate(deal.interventionDate ?? deal.createdAt);
  const meta = [deal.folderNumber, deal.partnerName, date].filter(Boolean).join(' · ');

  return (
    <Pressable
      disabled={!folderId}
      onPress={() =>
        folderId && router.push({ pathname: '/folders/[id]', params: { id: folderId, from } })
      }
      accessibilityRole={folderId ? 'button' : undefined}
      accessibilityLabel={`Affaire ${deal.clientName ?? 'sans nom'}, ${dealStatusLabel(deal.status)}`}
      style={({ pressed }) => [styles.listRow, pressed && styles.pressed]}>
      <View style={styles.listRowText}>
        <ThemedText type="defaultSemiBold" numberOfLines={1}>
          {deal.clientName || 'Client non renseigné'}
        </ThemedText>
        {meta ? (
          <ThemedText type="caption" numberOfLines={1}>
            {meta}
          </ThemedText>
        ) : null}
      </View>
      <View style={styles.listRowTrailing}>
        <ThemedText type="defaultSemiBold" style={styles.amount}>
          {formatRevenue(deal.priceTtc)}
        </ThemedText>
        <ThemedText type="caption">{dealStatusLabel(deal.status)}</ThemedText>
      </View>
      {folderId ? <Chevron /> : null}
    </Pressable>
  );
}

/** Boutons Appeler / E-mail ; rien si aucune coordonnée. */
export function ContactActions({ phone, email }: { phone: string | null; email: string | null }) {
  if (!phone && !email) return null;
  return (
    <View style={styles.actions}>
      {phone ? (
        <Button variant="outline" style={styles.action} onPress={() => openExternalUrl(telUrl(phone))}>
          Appeler
        </Button>
      ) : null}
      {email ? (
        <Button
          variant="outline"
          style={styles.action}
          onPress={() => openExternalUrl(`mailto:${email}`)}>
          E-mail
        </Button>
      ) : null}
    </View>
  );
}

export function TypeBadge({ type }: { type: PartnerType }) {
  return <Badge tone={PARTNER_TYPE_TONE[type]}>{PARTNER_TYPE_LABELS[type]}</Badge>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 4,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backChevron: { fontSize: 24, lineHeight: 28, fontWeight: '500' },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  actionLabel: { fontSize: 14, fontWeight: '500' },
  pressed: { opacity: 0.6 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  errorText: { textAlign: 'center' },
  content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 40, gap: 16 },
  avatar: { alignItems: 'center', justifyContent: 'center' },
  tiles: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, borderWidth: 1, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 10, gap: 2 },
  tileValue: { fontSize: 20, lineHeight: 26, fontWeight: '700', fontVariant: ['tabular-nums'] },
  sectionTitle: { paddingHorizontal: 4, marginBottom: -8 },
  rowList: { borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 14 },
  emptyList: { paddingHorizontal: 4 },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  listRowText: { flex: 1, gap: 2 },
  listRowTrailing: { alignItems: 'flex-end', gap: 2 },
  amount: { fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', gap: 10 },
  action: { flex: 1 },
});
