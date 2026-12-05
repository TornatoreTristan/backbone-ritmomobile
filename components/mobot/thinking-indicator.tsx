import { MobotAvatar, useLoop } from '@/components/mobot/cute-bot';
import { ThemedText } from '@/components/themed-text';
import { StyleSheet, View } from 'react-native';
import Animated, { interpolate, type SharedValue, useAnimatedStyle } from 'react-native-reanimated';

/** Couleurs du logo RITMODiag, comme sur le web. */
const DOT_COLORS = ['#F2D249', '#CC5744', '#56A681'];
const DOT_DELAY = 0.15;

function Dot({ progress, index }: { progress: SharedValue<number>; index: number }) {
  const style = useAnimatedStyle(() => {
    const phase = (progress.get() + 1 - index * DOT_DELAY) % 1;
    return { transform: [{ translateY: interpolate(phase, [0, 0.5, 1], [-4, 0, -4]) }] };
  });
  return <Animated.View style={[styles.dot, { backgroundColor: DOT_COLORS[index] }, style]} />;
}

/** Affiché tant que Mobot n'a encore rien écrit ni consulté. */
export function ThinkingIndicator() {
  const progress = useLoop(1000, true);

  return (
    <View style={styles.row} accessibilityRole="progressbar" accessibilityLabel="Mobot réfléchit">
      <MobotAvatar animation="thinking" />
      <View style={styles.dots}>
        {DOT_COLORS.map((color, index) => (
          <Dot key={color} progress={progress} index={index} />
        ))}
      </View>
      <ThemedText type="muted">Mobot réfléchit…</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dots: { flexDirection: 'row', gap: 4, paddingTop: 4 },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
