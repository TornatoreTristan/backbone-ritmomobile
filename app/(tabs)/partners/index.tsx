import { Segmented } from '@/components/folder-edit/fields';
import { OrganizationGate } from '@/components/organization-gate';
import { ChoiceSheet } from '@/components/partners/choice-sheet';
import { GroupListRow, PartnerListRow } from '@/components/partners/shared';
import { ScreenHeader } from '@/components/screen-header';
import { StaleDataNotice } from '@/components/stale-data-notice';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button } from '@/components/ui/button';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { SearchBar } from '@/components/ui/search-bar';
import { centeredContent } from '@/constants/layout';
import { useOrganization } from '@/contexts/organization-context';
import { usePartnerPages } from '@/hooks/use-partner-pages';
import { useScreenResource } from '@/hooks/use-screen-resource';
import { useColors } from '@/hooks/use-theme-color';
import { SORT_CHOICES, pluralize } from '@/services/partner-form';
import {
  type AgencyRow,
  type NetworkRow,
  getPartnerAgencies,
  getPartnerNetworks,
} from '@/services/partners';
import { useRouter } from 'expo-router';
import { type ReactElement, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type PartnersView = 'partners' | 'networks' | 'agencies';

const VIEW_OPTIONS: { value: PartnersView; label: string }[] = [
  { value: 'partners', label: 'Partenaires' },
  { value: 'networks', label: 'Réseaux' },
  { value: 'agencies', label: 'Agences' },
];

const SEARCH_DELAY_MS = 300;

export default function PartnersScreen() {
  const router = useRouter();
  const colors = useColors();
  const { currentOrganization } = useOrganization();
  const [view, setView] = useState<PartnersView>('partners');
  const organizationId = currentOrganization?.id ?? null;

  return (
    <ThemedView style={styles.fill}>
      <SafeAreaView style={styles.fill} edges={['top']}>
        <ScreenHeader
          title="Partenaires"
          trailing={
            <Pressable
              onPress={() => router.push({ pathname: '/partner-edit/[id]', params: { id: 'new' } })}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Ajouter un partenaire"
              style={styles.addButton}>
              <IconSymbol name="plus" size={24} color={colors.foreground} />
            </Pressable>
          }
        />
        <OrganizationGate partnerOnly={false}>
          <View style={[styles.switcher, centeredContent]}>
            <Segmented options={VIEW_OPTIONS} value={view} onChange={setView} />
          </View>
          {!organizationId ? null : view === 'partners' ? (
            <PartnerList organizationId={organizationId} />
          ) : view === 'networks' ? (
            <NetworkList organizationId={organizationId} />
          ) : (
            <AgencyList organizationId={organizationId} />
          )}
        </OrganizationGate>
      </SafeAreaView>
    </ThemedView>
  );
}

function PartnerList({ organizationId }: { organizationId: string }) {
  const router = useRouter();
  const colors = useColors();
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState(SORT_CHOICES[0].key);
  const [network, setNetwork] = useState<{ id: string; name: string } | null>(null);
  const [sheet, setSheet] = useState<'sort' | 'network' | null>(null);
  const [networks, setNetworks] = useState<NetworkRow[] | null>(null);

  // La recherche part quand la saisie marque une pause.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [search]);

  // Les réseaux ne servent qu'au filtre : un échec le laisse simplement vide.
  useEffect(() => {
    let isCurrent = true;
    getPartnerNetworks(organizationId)
      .then((list) => {
        if (isCurrent) setNetworks(list);
      })
      .catch(() => {
        if (isCurrent) setNetworks([]);
      });
    return () => {
      isCurrent = false;
    };
  }, [organizationId]);

  const sort = SORT_CHOICES.find((choice) => choice.key === sortKey) ?? SORT_CHOICES[0];
  const list = usePartnerPages(organizationId, {
    query,
    sortBy: sort.sortBy,
    sortOrder: sort.sortOrder,
    networkId: network?.id ?? null,
  });
  const isFiltered = query !== '' || network !== null;

  return (
    <>
      <View style={[styles.toolbar, centeredContent]}>
        <SearchBar
          value={search}
          onChangeText={setSearch}
          onClear={() => setSearch('')}
          placeholder="Rechercher un partenaire"
        />
        <View style={styles.filters}>
          <FilterPill
            label={network?.name ?? 'Tous les réseaux'}
            active={network !== null}
            onPress={() => setSheet('network')}
          />
          {/* Une recherche est classée par pertinence : le tri ne s'applique pas. */}
          {query === '' ? (
            <FilterPill label={sort.label} active={false} onPress={() => setSheet('sort')} />
          ) : null}
        </View>
      </View>

      <ListState
        isLoading={list.isLoading}
        error={list.error}
        onRetry={list.reload}
        render={() => (
          <FlatList
            data={list.items}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={[styles.listContent, centeredContent]}
            onEndReached={list.loadMore}
            onEndReachedThreshold={0.4}
            refreshControl={
              <RefreshControl
                refreshing={list.isRefreshing}
                onRefresh={list.refresh}
                tintColor={colors.foreground}
              />
            }
            ListHeaderComponent={
              <View style={styles.listHeader}>
                <StaleDataNotice visible={list.refreshFailed} />
                {list.items.length > 0 ? (
                  <ThemedText type="caption">{pluralize(list.total, 'partenaire')}</ThemedText>
                ) : null}
              </View>
            }
            ItemSeparatorComponent={() => (
              <View style={[styles.divider, { backgroundColor: colors.border }]} />
            )}
            ListEmptyComponent={
              <EmptyState
                text={
                  isFiltered
                    ? 'Aucun partenaire ne correspond.'
                    : 'Aucun partenaire pour le moment. Ajoutez-en un avec le bouton +.'
                }
              />
            }
            ListFooterComponent={
              list.isLoadingMore ? <ActivityIndicator style={styles.footer} /> : null
            }
            renderItem={({ item }) => (
              <PartnerListRow
                partner={item}
                onPress={() => router.push({ pathname: '/partners/[id]', params: { id: item.id } })}
              />
            )}
          />
        )}
      />

      {sheet === 'sort' ? (
        <ChoiceSheet
          title="Trier par"
          choices={SORT_CHOICES.map((choice) => ({ value: choice.key, label: choice.label }))}
          selected={sort.key}
          onSelect={(key) => {
            setSortKey(key);
            setSheet(null);
          }}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet === 'network' ? (
        <ChoiceSheet<string | null>
          title="Réseau"
          choices={[
            { value: null, label: 'Tous les réseaux' },
            ...(networks ?? []).map((item) => ({
              value: item.id,
              label: item.name,
              detail: pluralize(item.partnersCount, 'partenaire'),
            })),
          ]}
          selected={network?.id ?? null}
          onSelect={(id) => {
            const picked = (networks ?? []).find((item) => item.id === id);
            setNetwork(picked ? { id: picked.id, name: picked.name } : null);
            setSheet(null);
          }}
          onClose={() => setSheet(null)}
        />
      ) : null}
    </>
  );
}

function NetworkList({ organizationId }: { organizationId: string }) {
  const router = useRouter();
  const resource = useScreenResource(
    `networks:${organizationId}`,
    () => getPartnerNetworks(organizationId),
    'Impossible de charger les réseaux.',
  );

  return (
    <GroupList<NetworkRow>
      resource={resource}
      emptyText="Aucun réseau pour le moment."
      detail={(network) =>
        `${pluralize(network.partnersCount, 'partenaire')} · ${pluralize(network.dealsCount, 'affaire')}`
      }
      onPress={(network) =>
        router.push({ pathname: '/partners/network/[id]', params: { id: network.id } })
      }
    />
  );
}

function AgencyList({ organizationId }: { organizationId: string }) {
  const router = useRouter();
  const resource = useScreenResource(
    `agencies:${organizationId}`,
    () => getPartnerAgencies(organizationId),
    'Impossible de charger les agences.',
  );

  return (
    <GroupList<AgencyRow>
      resource={resource}
      emptyText="Aucune agence pour le moment."
      detail={(agency) =>
        [agency.network?.name, pluralize(agency.partnersCount, 'partenaire')]
          .filter(Boolean)
          .join(' · ')
      }
      onPress={(agency) =>
        router.push({ pathname: '/partners/agency/[id]', params: { id: agency.id } })
      }
    />
  );
}

type GroupResource<T> = {
  data: T[] | null;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  refreshFailed: boolean;
  reload: () => void;
  refresh: () => void;
};

function GroupList<T extends { id: string; name: string; totalRevenue: number }>(props: {
  resource: GroupResource<T>;
  emptyText: string;
  detail: (item: T) => string;
  onPress: (item: T) => void;
}) {
  const colors = useColors();
  const { resource } = props;

  return (
    <ListState
      isLoading={resource.isLoading}
      error={resource.error}
      onRetry={resource.reload}
      render={() => (
        <FlatList
          data={resource.data ?? []}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.listContent, centeredContent]}
          refreshControl={
            <RefreshControl
              refreshing={resource.isRefreshing}
              onRefresh={resource.refresh}
              tintColor={colors.foreground}
            />
          }
          ListHeaderComponent={<StaleDataNotice visible={resource.refreshFailed} />}
          ItemSeparatorComponent={() => (
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
          )}
          ListEmptyComponent={<EmptyState text={props.emptyText} />}
          renderItem={({ item }) => (
            <GroupListRow
              name={item.name}
              detail={props.detail(item)}
              totalRevenue={item.totalRevenue}
              onPress={() => props.onPress(item)}
            />
          )}
        />
      )}
    />
  );
}

function ListState(props: {
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  render: () => ReactElement;
}) {
  const colors = useColors();
  if (props.isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.foreground} />
      </View>
    );
  }
  if (props.error) {
    return (
      <View style={styles.center}>
        <ThemedText tone="destructive" style={styles.centerText}>
          {props.error}
        </ThemedText>
        <Button variant="outline" size="sm" onPress={props.onRetry}>
          Réessayer
        </Button>
      </View>
    );
  }
  return props.render();
}

function EmptyState({ text }: { text: string }) {
  return (
    <View style={styles.empty}>
      <ThemedText type="muted" style={styles.centerText}>
        {text}
      </ThemedText>
    </View>
  );
}

function FilterPill(props: { label: string; active: boolean; onPress: () => void }) {
  const colors = useColors();
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityLabel={props.label}
      style={({ pressed }) => [
        styles.pill,
        {
          borderColor: props.active ? colors.primary : colors.border,
          backgroundColor: colors.card,
        },
        pressed && styles.pressed,
      ]}>
      <ThemedText
        numberOfLines={1}
        style={[styles.pillLabel, { color: props.active ? colors.primary : colors.foreground }]}>
        {props.label}
      </ThemedText>
      <ThemedText style={[styles.pillCaret, { color: colors.mutedForeground }]}>▾</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  addButton: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  switcher: { paddingHorizontal: 20, paddingBottom: 12 },
  toolbar: { paddingHorizontal: 20, paddingBottom: 8, gap: 10 },
  filters: { flexDirection: 'row', gap: 8 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 17,
    borderWidth: 1,
    flexShrink: 1,
  },
  pillLabel: { fontSize: 13, fontWeight: '500', flexShrink: 1 },
  pillCaret: { fontSize: 12 },
  pressed: { opacity: 0.6 },
  listContent: { paddingHorizontal: 6, paddingBottom: 32, flexGrow: 1 },
  listHeader: { paddingHorizontal: 14, paddingBottom: 4, gap: 6 },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 14 },
  footer: { paddingVertical: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  centerText: { textAlign: 'center' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
});
