import { describeLoadError } from '@/hooks/use-screen-resource';
import { type PartnerListParams, type PartnerRow, getPartners } from '@/services/partners';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

type State = {
  key: string | null;
  items: PartnerRow[];
  page: number;
  lastPage: number;
  total: number;
  error: string | null;
  refreshFailed: boolean;
  isLoading: boolean;
  isLoadingMore: boolean;
};

const EMPTY: State = {
  key: null,
  items: [],
  page: 0,
  lastPage: 0,
  total: 0,
  error: null,
  refreshFailed: false,
  isLoading: true,
  isLoadingMore: false,
};

const LOAD_ERROR = 'Impossible de charger les partenaires.';

/**
 * Liste paginée des partenaires. La première page est rechargée à chaque retour
 * sur l'écran et à chaque changement de recherche, de filtre ou de tri ; les
 * pages suivantes s'ajoutent au défilement. Une réponse arrivée après une
 * requête plus récente est ignorée.
 */
export function usePartnerPages(organizationId: string | null, params: PartnerListParams) {
  const { query = '', sortBy, sortOrder, networkId = null } = params;
  const key = organizationId
    ? [organizationId, query, sortBy, sortOrder, networkId].join('|')
    : null;
  const [state, setState] = useState<State>(EMPTY);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const requestRef = useRef(0);

  const loadFirstPage = useCallback(async () => {
    const requestId = ++requestRef.current;
    if (!organizationId || key === null) {
      setIsRefreshing(false);
      return;
    }
    setState((prev) => (prev.key === key ? prev : { ...EMPTY, key }));
    try {
      const result = await getPartners(organizationId, { query, sortBy, sortOrder, networkId });
      if (requestId !== requestRef.current) return;
      setState({
        ...EMPTY,
        key,
        items: result.data,
        page: result.pagination.page,
        lastPage: result.pagination.lastPage,
        total: result.pagination.total,
        isLoading: false,
      });
    } catch (err) {
      if (requestId !== requestRef.current) return;
      setState((prev) =>
        prev.key === key && prev.items.length > 0
          ? { ...prev, refreshFailed: true, isLoading: false, isLoadingMore: false }
          : { ...EMPTY, key, error: describeLoadError(err, LOAD_ERROR), isLoading: false },
      );
    } finally {
      if (requestId === requestRef.current) setIsRefreshing(false);
    }
  }, [organizationId, key, query, sortBy, sortOrder, networkId]);

  useFocusEffect(
    useCallback(() => {
      loadFirstPage();
    }, [loadFirstPage]),
  );

  const isCurrent = state.key === key;
  const hasMore = isCurrent && state.page < state.lastPage;

  async function loadMore() {
    if (!organizationId || !hasMore || state.isLoading || state.isLoadingMore) return;
    // Sans incrémenter le compteur : un rechargement de la première page lancé
    // entre-temps doit l'emporter, et rend cette page suivante caduque.
    const requestId = requestRef.current;
    setState((prev) => ({ ...prev, isLoadingMore: true }));
    try {
      const result = await getPartners(organizationId, {
        query,
        sortBy,
        sortOrder,
        networkId,
        page: state.page + 1,
      });
      if (requestId !== requestRef.current) return;
      setState((prev) => {
        const known = new Set(prev.items.map((item) => item.id));
        return {
          ...prev,
          items: [...prev.items, ...result.data.filter((item) => !known.has(item.id))],
          page: result.pagination.page,
          lastPage: result.pagination.lastPage,
          total: result.pagination.total,
          isLoadingMore: false,
        };
      });
    } catch {
      // La liste déjà affichée reste utilisable : le défilement réessaiera.
      if (requestId === requestRef.current) {
        setState((prev) => ({ ...prev, isLoadingMore: false }));
      }
    }
  }

  function refresh() {
    setIsRefreshing(true);
    loadFirstPage();
  }

  return {
    items: isCurrent ? state.items : [],
    total: isCurrent ? state.total : 0,
    error: isCurrent ? state.error : null,
    refreshFailed: isCurrent && state.refreshFailed,
    isLoading: key !== null && (!isCurrent || state.isLoading),
    isLoadingMore: isCurrent && state.isLoadingMore,
    isRefreshing,
    reload: loadFirstPage,
    refresh,
    loadMore,
  };
}
