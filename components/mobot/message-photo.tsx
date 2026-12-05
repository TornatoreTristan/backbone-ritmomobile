import { ThemedText } from '@/components/themed-text';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Radius } from '@/constants/theme';
import { useColors } from '@/hooks/use-theme-color';
import type { MobotPhotoSource } from '@/services/mobot';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const THUMBNAIL_WIDTH = 220;
/** Bornes du format de la vignette : ni bandeau, ni colonne. */
const MIN_RATIO = 0.8;
const MAX_RATIO = 1.8;

function PhotoViewer({ source, onClose }: { source: MobotPhotoSource; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Fermer la photo">
        <Image source={source} style={styles.fullPhoto} contentFit="contain" accessibilityLabel="Photo jointe à la question" />
        <View style={[styles.close, { top: insets.top + 12 }]}>
          <IconSymbol size={18} name="xmark" color="#ffffff" />
        </View>
      </Pressable>
    </Modal>
  );
}

/** Photo jointe à une question : vignette, agrandie en plein écran au toucher. */
export function MessagePhoto({ source }: { source: MobotPhotoSource }) {
  const colors = useColors();
  const [isBroken, setIsBroken] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [ratio, setRatio] = useState(1);

  if (isBroken) {
    return (
      <View style={[styles.unavailable, { borderColor: colors.border }]}>
        <IconSymbol size={16} name="exclamationmark.circle" color={colors.mutedForeground} />
        <ThemedText type="caption">Photo indisponible</ThemedText>
      </View>
    );
  }

  return (
    <>
      <Pressable onPress={() => setIsOpen(true)} accessibilityRole="imagebutton" accessibilityLabel="Agrandir la photo">
        <Image
          source={source}
          style={[styles.thumbnail, { aspectRatio: ratio, borderColor: colors.border, backgroundColor: colors.muted }]}
          contentFit="cover"
          transition={150}
          onLoad={({ source: loaded }) => {
            if (loaded.height > 0) setRatio(Math.min(MAX_RATIO, Math.max(MIN_RATIO, loaded.width / loaded.height)));
          }}
          onError={() => setIsBroken(true)}
        />
      </Pressable>
      {isOpen ? <PhotoViewer source={source} onClose={() => setIsOpen(false)} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  thumbnail: { width: THUMBNAIL_WIDTH, borderRadius: Radius.xl, borderWidth: 1 },
  unavailable: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: Radius.xl,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.92)', justifyContent: 'center' },
  fullPhoto: { width: '100%', height: '100%' },
  close: {
    position: 'absolute',
    right: 16,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },
});
