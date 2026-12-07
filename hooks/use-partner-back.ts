import { useRouter } from 'expo-router';

/** Page d'où l'on vient, transmise dans le paramètre `from` : « partner:ID », etc. */
export type PartnerOrigin = `${'partner' | 'network' | 'agency'}:${string}`;

/**
 * Action du bouton retour pour un écran ouvert depuis les pages Partenaires.
 * Les onglets reviennent par défaut au premier onglet : on cible donc
 * explicitement la page d'origine, ou la liste des partenaires.
 * Renvoie `null` si `from` ne désigne pas une page Partenaires.
 */
export function usePartnerBack(from: string | undefined): (() => void) | null {
  const router = useRouter();
  const [kind, id] = (from ?? '').split(':');
  if (!id) return null;

  if (kind === 'partner') {
    return () => router.navigate({ pathname: '/partners/[id]', params: { id } });
  }
  if (kind === 'network') {
    return () => router.navigate({ pathname: '/partners/network/[id]', params: { id } });
  }
  if (kind === 'agency') {
    return () => router.navigate({ pathname: '/partners/agency/[id]', params: { id } });
  }
  return null;
}
