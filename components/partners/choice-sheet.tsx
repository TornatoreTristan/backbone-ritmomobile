import { BottomSheet } from '@/components/folder-edit/bottom-sheet';
import { ThemedText } from '@/components/themed-text';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { useColors } from '@/hooks/use-theme-color';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

export type Choice<T> = { value: T; label: string; detail?: string | null };

/** Feuille de choix unique dans une liste courte (réseau, agence, tri…). */
export function ChoiceSheet<T extends string | null>(props: {
  title: string;
  choices: Choice<T>[];
  selected: T;
  emptyText?: string;
  onSelect: (value: T) => void;
  onClose: () => void;
}) {
  const colors = useColors();

  return (
    <BottomSheet title={props.title} onClose={props.onClose}>
      <FlatList
        data={props.choices}
        keyExtractor={(choice) => choice.value ?? 'none'}
        style={styles.list}
        ItemSeparatorComponent={() => (
          <View style={[styles.separator, { backgroundColor: colors.border }]} />
        )}
        ListEmptyComponent={
          <ThemedText type="muted" style={styles.empty}>
            {props.emptyText ?? 'Aucun choix disponible.'}
          </ThemedText>
        }
        renderItem={({ item }) => {
          const selected = item.value === props.selected;
          return (
            <Pressable
              onPress={() => props.onSelect(item.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={item.label}
              style={({ pressed }) => [styles.choice, pressed && styles.pressed]}>
              <View style={styles.choiceText}>
                <ThemedText type={selected ? 'defaultSemiBold' : 'default'} numberOfLines={1}>
                  {item.label}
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
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  list: { flexGrow: 0, maxHeight: 420 },
  separator: { height: StyleSheet.hairlineWidth },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingVertical: 8 },
  choiceText: { flex: 1, gap: 2 },
  pressed: { opacity: 0.6 },
  empty: { textAlign: 'center', paddingVertical: 24 },
});
