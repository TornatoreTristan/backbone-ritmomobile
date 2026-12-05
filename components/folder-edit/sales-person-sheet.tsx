import { BottomSheet } from '@/components/folder-edit/bottom-sheet';
import { ThemedText } from '@/components/themed-text';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { useColors } from '@/hooks/use-theme-color';
import { type OrganizationMember, getOrganizationMembers } from '@/services/organization-members';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';

type Choice = { id: string | null; name: string; detail: string | null };

/** Choix du commercial du dossier parmi les membres de l'organisation. */
export function SalesPersonSheet(props: {
  organizationId: string;
  selectedId: string | null;
  onSelect: (member: { id: string; name: string } | null) => void;
  onClose: () => void;
}) {
  const colors = useColors();
  const [members, setMembers] = useState<OrganizationMember[] | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    getOrganizationMembers(props.organizationId)
      .then((list) => {
        if (isCurrent) setMembers(list);
      })
      .catch(() => {
        if (isCurrent) setLoadError(true);
      });
    return () => {
      isCurrent = false;
    };
  }, [props.organizationId]);

  const choices: Choice[] = [
    { id: null, name: 'Aucun commercial', detail: null },
    ...(members ?? []).map((member) => ({
      id: member.id,
      name: member.fullName?.trim() || member.email,
      detail: member.fullName?.trim() ? member.email : null,
    })),
  ];

  return (
    <BottomSheet title="Commercial" onClose={props.onClose}>
      {loadError ? (
        <ThemedText tone="destructive" style={styles.centered}>
          Impossible de charger les membres. Réessayez plus tard.
        </ThemedText>
      ) : !members ? (
        <ActivityIndicator style={styles.loader} />
      ) : (
        <FlatList
          data={choices}
          keyExtractor={(choice) => choice.id ?? 'none'}
          style={styles.list}
          ItemSeparatorComponent={() => (
            <View style={[styles.separator, { backgroundColor: colors.border }]} />
          )}
          renderItem={({ item }) => {
            const selected = item.id === props.selectedId;
            return (
              <Pressable
                onPress={() => props.onSelect(item.id ? { id: item.id, name: item.name } : null)}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={item.name}
                style={({ pressed }) => [styles.choice, pressed && styles.pressed]}>
                <View style={styles.choiceText}>
                  <ThemedText type={selected ? 'defaultSemiBold' : 'default'} numberOfLines={1}>
                    {item.name}
                  </ThemedText>
                  {item.detail ? (
                    <ThemedText type="caption" numberOfLines={1}>
                      {item.detail}
                    </ThemedText>
                  ) : null}
                </View>
                {selected ? <IconSymbol size={18} name="checkmark" color={colors.primary} /> : null}
              </Pressable>
            );
          }}
        />
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  list: { flexGrow: 0, maxHeight: 420 },
  separator: { height: StyleSheet.hairlineWidth },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingVertical: 8 },
  choiceText: { flex: 1, gap: 2 },
  pressed: { opacity: 0.6 },
  loader: { paddingVertical: 32 },
  centered: { textAlign: 'center', paddingVertical: 24 },
});
