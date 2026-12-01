import { ThemedText } from '@/components/themed-text';
import { Radius } from '@/constants/theme';
import { useColors } from '@/hooks/use-theme-color';
import type { EditTab } from '@/services/folder-edit-form';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

export type EditTabItem = {
  id: EditTab;
  label: string;
  /** Modifications non enregistrées dans l'onglet. */
  isDirty?: boolean;
  /** Au moins un champ en erreur dans l'onglet. */
  hasError?: boolean;
};

export function EditTabs(props: {
  tabs: EditTabItem[];
  active: EditTab;
  onChange: (tab: EditTab) => void;
}) {
  const colors = useColors();

  return (
    <View style={[styles.bar, { borderBottomColor: colors.border }]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
        accessibilityRole="tablist">
        {props.tabs.map((tab) => {
          const selected = tab.id === props.active;
          const marker = tab.hasError ? colors.destructive : tab.isDirty ? colors.warning : null;
          const state = tab.hasError ? ', à corriger' : tab.isDirty ? ', modifié' : '';
          return (
            <Pressable
              key={tab.id}
              onPress={() => props.onChange(tab.id)}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={`${tab.label}${state}`}
              style={[
                styles.tab,
                {
                  backgroundColor: selected ? colors.foreground : 'transparent',
                  borderColor: selected ? colors.foreground : colors.border,
                },
              ]}>
              <ThemedText
                style={[styles.label, { color: selected ? colors.background : colors.foreground }]}>
                {tab.label}
              </ThemedText>
              {marker ? <View style={[styles.marker, { backgroundColor: marker }]} /> : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { borderBottomWidth: StyleSheet.hairlineWidth },
  content: { paddingHorizontal: 16, paddingVertical: 10, gap: 8 },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  label: { fontSize: 14, fontWeight: '600' },
  marker: { width: 7, height: 7, borderRadius: 4 },
});
