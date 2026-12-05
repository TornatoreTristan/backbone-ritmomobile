import { ThemedText } from '@/components/themed-text';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { MAX_CONTENT_WIDTH } from '@/constants/layout';
import { useColors } from '@/hooks/use-theme-color';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Feuille modale ancrée en bas de l'écran, pour une saisie courte ou un choix. */
export function BottomSheet(props: {
  title: string;
  subtitle?: string | null;
  onClose: () => void;
  children: ReactNode;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={props.onClose}>
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable
          style={styles.backdrop}
          onPress={props.onClose}
          accessibilityRole="button"
          accessibilityLabel="Fermer"
        />
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, 16) },
          ]}>
          <View style={[styles.grabber, { backgroundColor: colors.input }]} />
          <View style={styles.header}>
            <View style={styles.headerText}>
              <ThemedText type="h3">{props.title}</ThemedText>
              {props.subtitle ? <ThemedText type="muted">{props.subtitle}</ThemedText> : null}
            </View>
            <Pressable
              onPress={props.onClose}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Fermer"
              style={[styles.close, { backgroundColor: colors.muted }]}>
              <IconSymbol size={14} name="xmark" color={colors.foreground} />
            </Pressable>
          </View>
          {props.children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0, 0, 0, 0.45)' },
  sheet: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    maxHeight: '88%',
    alignSelf: 'center',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 8,
    gap: 14,
  },
  grabber: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  headerText: { flex: 1, gap: 2 },
  close: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
