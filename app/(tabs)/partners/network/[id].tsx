import { GroupDetailScreen } from '@/components/partners/group-detail';
import { getPartnerNetwork } from '@/services/partners';
import { useLocalSearchParams } from 'expo-router';

export default function PartnerNetworkScreen() {
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();
  return <GroupDetailScreen kind="network" id={id} from={from} load={getPartnerNetwork} />;
}
