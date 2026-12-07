import {
  Avatar,
  ContactActions,
  DealListRow,
  DetailScreen,
  RowList,
  SectionTitle,
  StatTiles,
  TypeBadge,
  formatShortDate,
} from '@/components/partners/shared';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { useOrganization } from '@/contexts/organization-context';
import { useScreenResource } from '@/hooks/use-screen-resource';
import { useColors } from '@/hooks/use-theme-color';
import { ApiError } from '@/services/api';
import { formatRevenue } from '@/services/partner-form';
import { type PartnerDetail, getPartner, resendPartnerInvitation } from '@/services/partners';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

function describeError(err: unknown): string {
  if (err instanceof ApiError && err.status === 403) {
    return "Votre profil n'a pas accès aux partenaires.";
  }
  if (err instanceof ApiError && err.status === 404) return 'Partenaire introuvable.';
  return 'Impossible de charger le partenaire. Veuillez réessayer.';
}

export default function PartnerScreen() {
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();
  const router = useRouter();
  const { currentOrganization } = useOrganization();
  const organizationId = currentOrganization?.id ?? null;
  const resource = useScreenResource(
    organizationId && id ? `${organizationId}:${id}` : null,
    () => getPartner(organizationId!, id),
    describeError,
  );
  const partner = resource.data;

  return (
    <DetailScreen
      isLoading={resource.isLoading}
      error={resource.error}
      isRefreshing={resource.isRefreshing}
      refreshFailed={resource.refreshFailed}
      onRefresh={resource.refresh}
      onRetry={resource.reload}
      from={from}
      action={{
        label: 'Modifier',
        icon: 'create-outline',
        onPress: () => router.push({ pathname: '/partner-edit/[id]', params: { id } }),
      }}>
      {partner && organizationId ? (
        <PartnerContent partner={partner} organizationId={organizationId} />
      ) : null}
    </DetailScreen>
  );
}

function PartnerContent({
  partner,
  organizationId,
}: {
  partner: PartnerDetail;
  organizationId: string;
}) {
  const router = useRouter();
  const phone = partner.mobile ?? partner.phone;

  return (
    <>
      <View style={styles.identity}>
        <Avatar name={partner.fullName} size={56} />
        <View style={styles.identityText}>
          <ThemedText type="h2">{partner.fullName}</ThemedText>
          <TypeBadge type={partner.type} />
        </View>
      </View>

      <ContactActions phone={phone} email={partner.email} />

      <StatTiles
        items={[
          {
            label: partner.stats.dealsCount > 1 ? 'Affaires' : 'Affaire',
            value: String(partner.stats.dealsCount),
          },
          { label: 'Chiffre d’affaires', value: formatRevenue(partner.stats.totalRevenue) },
          { label: 'Dernière affaire', value: formatShortDate(partner.stats.lastDealAt) ?? '—' },
        ]}
      />

      <SectionTitle title="Coordonnées" />
      <RowList emptyText="">
        {[
          <InfoLine key="email" label="E-mail" value={partner.email} />,
          <InfoLine key="mobile" label="Mobile" value={partner.mobile} />,
          <InfoLine key="phone" label="Téléphone" value={partner.phone} />,
          <InfoLine
            key="network"
            label="Réseau"
            value={partner.network?.name ?? null}
            onPress={
              partner.network
                ? () =>
                    router.push({
                      pathname: '/partners/network/[id]',
                      params: { id: partner.network!.id },
                    })
                : undefined
            }
          />,
          <InfoLine
            key="agency"
            label="Agence"
            value={partner.agency?.name ?? null}
            onPress={
              partner.agency
                ? () =>
                    router.push({
                      pathname: '/partners/agency/[id]',
                      params: { id: partner.agency!.id },
                    })
                : undefined
            }
          />,
          <InfoLine key="created" label="Partenaire depuis" value={formatShortDate(partner.createdAt)} />,
        ]}
      </RowList>

      <SectionTitle title="Fidélité" />
      <RowList emptyText="">
        {[
          <InfoLine key="programme" label="Programme" value={partner.fidProgramme?.name ?? null} />,
          <InfoLine key="points" label="Points" value={String(partner.points)} />,
        ]}
      </RowList>

      <SectionTitle title="Portail partenaire" />
      <PortalAccount partner={partner} organizationId={organizationId} />

      {partner.notes ? (
        <>
          <SectionTitle title="Notes" />
          <ThemedText style={styles.notes}>{partner.notes}</ThemedText>
        </>
      ) : null}

      <SectionTitle title="Affaires" count={partner.deals.length} />
      <RowList emptyText="Aucune affaire pour ce partenaire.">
        {partner.deals.map((deal) => (
          <DealListRow key={deal.id} deal={deal} from={`partner:${partner.id}`} />
        ))}
      </RowList>
    </>
  );
}

function InfoLine(props: { label: string; value: string | null; onPress?: () => void }) {
  const colors = useColors();
  return (
    <Pressable
      disabled={!props.onPress}
      onPress={props.onPress}
      accessibilityRole={props.onPress ? 'button' : undefined}
      style={({ pressed }) => [styles.infoLine, pressed && styles.pressed]}>
      <ThemedText type="muted">{props.label}</ThemedText>
      <ThemedText
        numberOfLines={1}
        style={[
          styles.infoValue,
          props.onPress ? { color: colors.primary } : null,
          props.value ? null : { color: colors.mutedForeground },
        ]}>
        {props.value ?? '—'}
      </ThemedText>
    </Pressable>
  );
}

/** État du compte du portail et envoi de l'invitation. */
function PortalAccount({
  partner,
  organizationId,
}: {
  partner: PartnerDetail;
  organizationId: string;
}) {
  const [isSending, setIsSending] = useState(false);

  if (!partner.email) {
    return (
      <ThemedText type="muted" style={styles.portalText}>
        Ajoutez une adresse e-mail pour inviter ce partenaire sur son portail.
      </ThemedText>
    );
  }
  if (partner.account?.activated) {
    return (
      <ThemedText type="muted" style={styles.portalText}>
        Compte activé avec {partner.account.email}.
      </ThemedText>
    );
  }

  const send = async () => {
    setIsSending(true);
    try {
      await resendPartnerInvitation(organizationId, partner.id);
      Alert.alert('Invitation envoyée', `Un e-mail a été envoyé à ${partner.email}.`);
    } catch (err) {
      Alert.alert(
        'Envoi impossible',
        err instanceof Error ? err.message : 'Une erreur est survenue.',
      );
    } finally {
      setIsSending(false);
    }
  };

  const confirm = () =>
    Alert.alert('Envoyer l’invitation ?', `Un e-mail sera envoyé à ${partner.email}.`, [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Envoyer', onPress: send },
    ]);

  return (
    <View style={styles.portal}>
      <ThemedText type="muted" style={styles.portalText}>
        Ce partenaire n’a pas encore activé son compte.
      </ThemedText>
      <Button variant="outline" onPress={confirm} loading={isSending}>
        Envoyer l’invitation
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  identity: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  identityText: { flex: 1, gap: 6 },
  infoLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    minHeight: 46,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  infoValue: { flex: 1, textAlign: 'right' },
  pressed: { opacity: 0.6 },
  notes: { paddingHorizontal: 4, lineHeight: 22 },
  portal: { gap: 10 },
  portalText: { paddingHorizontal: 4 },
});
