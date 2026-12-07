import { GroupDetailScreen } from '@/components/partners/group-detail';
import { getPartnerAgency } from '@/services/partners';
import { useLocalSearchParams } from 'expo-router';

export default function PartnerAgencyScreen() {
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();
  return <GroupDetailScreen kind="agency" id={id} from={from} load={getPartnerAgency} />;
}
