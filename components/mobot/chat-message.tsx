import { MobotAvatar } from '@/components/mobot/cute-bot';
import { MarkdownText } from '@/components/mobot/markdown-text';
import { MessagePhoto } from '@/components/mobot/message-photo';
import { ThinkingIndicator } from '@/components/mobot/thinking-indicator';
import { ToolCallList } from '@/components/mobot/tool-call-list';
import { ThemedText } from '@/components/themed-text';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Radius } from '@/constants/theme';
import { useColors } from '@/hooks/use-theme-color';
import type { MobotFeedback, MobotPhotoSource, MobotSource, MobotToolCall } from '@/services/mobot';
import { isTrustedMobotLink } from '@/services/mobot-markdown';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

export type ChatEntry = {
  key: string;
  role: 'user' | 'assistant';
  content: string;
  /** Photo jointe à une question. */
  photo: MobotPhotoSource | null;
  messageId: string | null;
  sources: MobotSource[];
  toolCalls: MobotToolCall[];
  feedback: MobotFeedback | null;
  isStreaming: boolean;
  errorMessage: string | null;
};

type ChatMessageProps = {
  entry: ChatEntry;
  onFeedback: (entry: ChatEntry, feedback: MobotFeedback | null) => void;
};

function SourceChip({ source }: { source: MobotSource }) {
  const colors = useColors();
  const url = source.url && isTrustedMobotLink(source.url) ? source.url : null;
  const chip = (
    <View style={[styles.sourceChip, { borderColor: colors.border, backgroundColor: colors.background }]}>
      <IconSymbol size={13} name="doc.text" color={url ? colors.primary : colors.mutedForeground} />
      <ThemedText type="caption" tone="foreground" numberOfLines={1} style={styles.sourceTitle}>
        {source.title}
      </ThemedText>
      {source.page ? <ThemedText type="caption">p. {source.page}</ThemedText> : null}
    </View>
  );
  if (!url) return chip;
  return (
    <Pressable onPress={() => Linking.openURL(url)} accessibilityRole="link" accessibilityLabel={source.title}>
      {chip}
    </Pressable>
  );
}

function SourceList({ sources }: { sources: MobotSource[] }) {
  if (sources.length === 0) return null;
  return (
    <View style={styles.sources}>
      <ThemedText type="label">Sources</ThemedText>
      <View style={styles.sourceChips}>
        {sources.map((source, index) => (
          <SourceChip key={`${source.title}-${index}`} source={source} />
        ))}
      </View>
    </View>
  );
}

function FeedbackButtons({ entry, onFeedback }: ChatMessageProps) {
  const colors = useColors();
  const toggle = (value: MobotFeedback) => onFeedback(entry, entry.feedback === value ? null : value);

  return (
    <View style={styles.feedback}>
      <Pressable
        hitSlop={8}
        onPress={() => toggle('up')}
        accessibilityRole="button"
        accessibilityLabel="Réponse utile">
        <IconSymbol
          size={18}
          name={entry.feedback === 'up' ? 'hand.thumbsup.fill' : 'hand.thumbsup'}
          color={entry.feedback === 'up' ? colors.primary : colors.mutedForeground}
        />
      </Pressable>
      <Pressable
        hitSlop={8}
        onPress={() => toggle('down')}
        accessibilityRole="button"
        accessibilityLabel="Réponse à revoir">
        <IconSymbol
          size={18}
          name={entry.feedback === 'down' ? 'hand.thumbsdown.fill' : 'hand.thumbsdown'}
          color={entry.feedback === 'down' ? colors.destructive : colors.mutedForeground}
        />
      </Pressable>
    </View>
  );
}

function UserMessage({ entry }: { entry: ChatEntry }) {
  const colors = useColors();
  return (
    <View style={styles.user}>
      {entry.photo ? <MessagePhoto source={entry.photo} /> : null}
      {entry.content ? (
        <View style={[styles.userBubble, { backgroundColor: colors.primary }]}>
          <ThemedText style={[styles.userText, { color: colors.primaryForeground }]}>{entry.content}</ThemedText>
        </View>
      ) : null}
    </View>
  );
}

export function ChatMessage({ entry, onFeedback }: ChatMessageProps) {
  if (entry.role === 'user') return <UserMessage entry={entry} />;

  // Rien d'écrit ni de consulté pour l'instant : Mobot réfléchit.
  if (entry.isStreaming && !entry.content && entry.toolCalls.length === 0) return <ThinkingIndicator />;

  const showFeedback = !entry.isStreaming && entry.messageId !== null && !entry.errorMessage;

  return (
    <View style={styles.assistant}>
      <MobotAvatar animation={entry.isStreaming ? 'thinking' : 'none'} />
      <View style={styles.assistantBody}>
        <ToolCallList calls={entry.toolCalls} />
        {entry.content ? (
          <MarkdownText markdown={entry.isStreaming ? `${entry.content} ▍` : entry.content} />
        ) : null}
        {entry.errorMessage ? <ThemedText tone="destructive">{entry.errorMessage}</ThemedText> : null}
        <SourceList sources={entry.sources} />
        {showFeedback ? <FeedbackButtons entry={entry} onFeedback={onFeedback} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  user: { alignItems: 'flex-end', gap: 8 },
  userBubble: {
    maxWidth: '85%',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  userText: { fontSize: 15, lineHeight: 21 },
  assistant: { flexDirection: 'row', gap: 12 },
  assistantBody: { flex: 1, minWidth: 0, paddingTop: 5, gap: 8 },
  sources: { gap: 6, marginTop: 4 },
  sourceChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  sourceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: Radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  sourceTitle: { maxWidth: 220 },
  feedback: { flexDirection: 'row', gap: 18, marginTop: 2 },
});
