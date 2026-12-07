import {
  ContactActions,
  DealListRow,
  DetailScreen,
  GroupListRow,
  PartnerListRow,
  RowList,
  SectionTitle,
  StatTiles,
  groupStatTiles,
} from '@/components/partners/shared';
import { ThemedText } from '@/components/themed-text';
import type { PartnerOrigin } from '@/hooks/use-partner-back';
import { useOrganization } from '@/contexts/organization-context';
import { useScreenResource } from '@/hooks/use-screen-resource';
import { ApiError } from '@/services/api';
import { pluralize } from '@/services/partner-form';
import type { AgencyDetail, NamedRef, NetworkDetail } from '@/services/partners';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

type Kind = 'network' | 'agency';

const LABELS: Record<Kind, { eyebrow: string; notFound: string; loadError: string }> = {
  network: {
    eyebrow: 'RÉSEAU',
    notFound: 'Réseau introuvable.',
    loadError: 'Impossible de charger le réseau. Veuillez réessayer.',
  },
  agency: {
    eyebrow: 'AGENCE',
    notFound: 'Agence introuvable.',
    loadError: 'Impossible de charger l’agence. Veuillez réessayer.',
  },
};

type Group = (NetworkDetail | AgencyDetail) & {
  agencies?: NetworkDetail['agencies'];
  network?: NamedRef | null;
};

/** Fiche d'un réseau ou d'une agence : chiffres, partenaires rattachés, affaires. */
export function GroupDetailScreen(props: {
  kind: Kind;
  id: string;
  from?: string;
  load: (organizationId: string, id: string) => Promise<Group>;
}) {
  const { currentOrganization } = useOrganization();
  const organizationId = currentOrganization?.id ?? null;
  const labels = LABELS[props.kind];
  const resource = useScreenResource(
    organizationId && props.id ? `${props.kind}:${organizationId}:${props.id}` : null,
    () => props.load(organizationId!, props.id),
    (err) => {
      if (err instanceof ApiError && err.status === 403) {
        return "Votre profil n'a pas accès aux partenaires.";
      }
      return err instanceof ApiError && err.status === 404 ? labels.notFound : labels.loadError;
    },
  );
  const group = resource.data;

  return (
    <DetailScreen
      isLoading={resource.isLoading}
      error={resource.error}
      isRefreshing={resource.isRefreshing}
      refreshFailed={resource.refreshFailed}
      onRefresh={resource.refresh}
      onRetry={resource.reload}
      from={props.from}>
      {group ? (
        <GroupContent group={group} eyebrow={labels.eyebrow} origin={`${props.kind}:${group.id}`} />
      ) : null}
    </DetailScreen>
  );
}

function GroupContent(props: { group: Group; eyebrow: string; origin: PartnerOrigin }) {
  const { group, eyebrow, origin } = props;
  const router = useRouter();
  const parentNetwork = group.network ?? null;

  return (
    <>
      <View style={styles.header}>
        <ThemedText type="label" tone="primary">
          {eyebrow}
        </ThemedText>
        <ThemedText type="title">{group.name}</ThemedText>
        {parentNetwork ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Réseau ${parentNetwork.name}`}
            onPress={() =>
              router.push({ pathname: '/partners/network/[id]', params: { id: parentNetwork.id } })
            }>
            <ThemedText tone="primary">Réseau {parentNetwork.name}</ThemedText>
          </Pressable>
        ) : null}
        {group.description ? <ThemedText type="muted">{group.description}</ThemedText> : null}
      </View>

      <ContactActions phone={group.contactPhone} email={group.contactEmail} />
      <StatTiles items={groupStatTiles(group.stats)} />

      {group.agencies ? (
        <>
          <SectionTitle title="Agences" count={group.agencies.length} />
          <RowList emptyText="Aucune agence dans ce réseau.">
            {group.agencies.map((agency) => (
              <GroupListRow
                key={agency.id}
                name={agency.name}
                detail={pluralize(agency.partnersCount, 'partenaire')}
                onPress={() =>
                  router.push({
                    pathname: '/partners/agency/[id]',
                    params: { id: agency.id, from: origin },
                  })
                }
              />
            ))}
          </RowList>
        </>
      ) : null}

      <SectionTitle title="Partenaires" count={group.partners.length} />
      <RowList emptyText="Aucun partenaire rattaché.">
        {group.partners.map((partner) => (
          <PartnerListRow
            key={partner.id}
            partner={partner}
            onPress={() =>
              router.push({ pathname: '/partners/[id]', params: { id: partner.id, from: origin } })
            }
          />
        ))}
      </RowList>

      <SectionTitle title="Affaires" count={group.deals.length} />
      <RowList emptyText="Aucune affaire pour le moment.">
        {group.deals.map((deal) => (
          <DealListRow key={deal.id} deal={deal} from={origin} />
        ))}
      </RowList>
    </>
  );
}

const styles = StyleSheet.create({
  header: { gap: 4 },
});
