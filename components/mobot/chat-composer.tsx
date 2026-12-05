import { ThemedText } from '@/components/themed-text';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Radius } from '@/constants/theme';
import { type MobotPhotoOrigin, useMobotPhoto } from '@/hooks/use-mobot-photo';
import { useColors } from '@/hooks/use-theme-color';
import type { MobotPhoto } from '@/services/mobot-photo';
import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';

const MAX_QUESTION_LENGTH = 2000;
const MIN_QUESTION_LENGTH = 2;

type ChatComposerProps = {
  isStreaming: boolean;
  /** Résout `false` si l'envoi a échoué : texte et photo sont alors restitués. */
  onSend: (question: string, photo: MobotPhoto | null) => Promise<boolean>;
  onStop: () => void;
};

function PhotoPreview(props: { photo: MobotPhoto | null; isPreparing: boolean; onRemove: () => void }) {
  const colors = useColors();
  const frame = [styles.preview, { borderColor: colors.border, backgroundColor: colors.muted }];

  if (props.isPreparing) {
    return (
      <View style={[frame, styles.previewLoading]} accessibilityLabel="Préparation de la photo">
        <ActivityIndicator size="small" color={colors.mutedForeground} />
      </View>
    );
  }
  if (!props.photo) return null;

  return (
    <View style={styles.previewBox}>
      <Image
        source={{ uri: props.photo.uri }}
        style={frame}
        contentFit="cover"
        accessibilityLabel="Photo jointe à la question"
      />
      <Pressable
        hitSlop={10}
        onPress={props.onRemove}
        style={[styles.remove, { borderColor: colors.border, backgroundColor: colors.background }]}
        accessibilityRole="button"
        accessibilityLabel="Retirer la photo">
        <IconSymbol size={12} name="xmark" color={colors.foreground} />
      </Pressable>
    </View>
  );
}

function PhotoButton(props: { origin: MobotPhotoOrigin; disabled: boolean; onPick: (origin: MobotPhotoOrigin) => void }) {
  const colors = useColors();
  const isCamera = props.origin === 'camera';
  return (
    <Pressable
      hitSlop={4}
      disabled={props.disabled}
      onPress={() => props.onPick(props.origin)}
      style={[styles.iconButton, props.disabled && styles.disabled]}
      accessibilityRole="button"
      accessibilityLabel={isCamera ? 'Prendre une photo' : 'Joindre une photo'}>
      <IconSymbol size={20} name={isCamera ? 'camera' : 'photo'} color={colors.foreground} />
    </Pressable>
  );
}

export function ChatComposer({ isStreaming, onSend, onStop }: ChatComposerProps) {
  const colors = useColors();
  const [question, setQuestion] = useState('');
  const attachment = useMobotPhoto();
  const hasPhoto = attachment.photo !== null;
  const canSend =
    !isStreaming && !attachment.isPreparing && (hasPhoto || question.trim().length >= MIN_QUESTION_LENGTH);

  const send = async () => {
    if (!canSend) return;
    const sent = { text: question.trim(), photo: attachment.photo };
    setQuestion('');
    attachment.setPhoto(null);
    if (await onSend(sent.text, sent.photo)) return;
    setQuestion((current) => current || sent.text);
    attachment.setPhoto((current) => current ?? sent.photo);
  };

  return (
    <View style={styles.container}>
      <View style={[styles.box, { borderColor: colors.border, backgroundColor: colors.card }]}>
        {hasPhoto || attachment.isPreparing ? (
          <View style={styles.attachment}>
            <PhotoPreview
              photo={attachment.photo}
              isPreparing={attachment.isPreparing}
              onRemove={() => attachment.setPhoto(null)}
            />
          </View>
        ) : null}
        <View style={styles.row}>
          <PhotoButton origin="camera" disabled={isStreaming || attachment.isPreparing} onPick={attachment.pick} />
          <PhotoButton origin="gallery" disabled={isStreaming || attachment.isPreparing} onPick={attachment.pick} />
          <TextInput
            value={question}
            onChangeText={setQuestion}
            placeholder="Demandez à Mobot…"
            placeholderTextColor={colors.mutedForeground}
            multiline
            maxLength={MAX_QUESTION_LENGTH}
            style={[styles.input, { color: colors.foreground }]}
          />
          {isStreaming ? (
            <Pressable
              onPress={onStop}
              style={[styles.sendButton, { backgroundColor: colors.foreground }]}
              accessibilityRole="button"
              accessibilityLabel="Arrêter la réponse">
              <IconSymbol size={14} name="stop.fill" color={colors.background} />
            </Pressable>
          ) : (
            <Pressable
              onPress={send}
              disabled={!canSend}
              style={[styles.sendButton, { backgroundColor: canSend ? colors.primary : colors.muted }]}
              accessibilityRole="button"
              accessibilityLabel="Envoyer la question">
              <IconSymbol
                size={18}
                name="arrow.up"
                color={canSend ? colors.primaryForeground : colors.mutedForeground}
              />
            </Pressable>
          )}
        </View>
      </View>
      {attachment.error ? (
        <ThemedText type="caption" tone="destructive" style={styles.hint}>
          {attachment.error}
        </ThemedText>
      ) : null}
      {hasPhoto ? (
        <ThemedText type="caption" style={styles.hint}>
          Les photos peuvent être relues par l’équipe RITMODiag pour améliorer Mobot.
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, gap: 6 },
  box: { borderWidth: 1, borderRadius: 16, padding: 8 },
  attachment: { paddingHorizontal: 8, paddingTop: 6, paddingBottom: 10, alignItems: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: Radius.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.4 },
  input: {
    flex: 1,
    minHeight: 36,
    maxHeight: 140,
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 8,
    fontSize: 15,
  },
  sendButton: {
    width: 36,
    height: 36,
    borderRadius: Radius.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hint: { textAlign: 'center' },
  previewBox: { width: 64, height: 64 },
  preview: { width: 64, height: 64, borderRadius: Radius.md, borderWidth: 1 },
  previewLoading: { alignItems: 'center', justifyContent: 'center' },
  remove: {
    position: 'absolute',
    top: -8,
    right: -8,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
