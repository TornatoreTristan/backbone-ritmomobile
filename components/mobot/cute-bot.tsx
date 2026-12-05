import { useColors } from '@/hooks/use-theme-color';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

/**
 * `blink` : cligne des yeux. `idle` : cligne et se balance. `thinking` :
 * regarde à gauche et à droite en agitant son antenne.
 */
export type CuteBotAnimation = 'none' | 'blink' | 'idle' | 'thinking';

type CuteBotProps = {
  size?: number;
  /** Couleur du trait ; par défaut celle du texte. */
  color?: string;
  animation?: CuteBotAnimation;
};

const STEPS = [0, 0.25, 0.5, 0.75, 1];

/** Valeur qui va de 0 à 1 en boucle tant que `isActive` est vrai. */
export function useLoop(durationMs: number, isActive: boolean): SharedValue<number> {
  const progress = useSharedValue(0);

  useEffect(() => {
    if (!isActive) return;
    progress.set(withRepeat(withTiming(1, { duration: durationMs, easing: Easing.linear }), -1));
    return () => {
      cancelAnimation(progress);
      progress.set(0);
    };
  }, [durationMs, isActive, progress]);

  return progress;
}

/**
 * Mascotte de Mobot, portée depuis le web
 * (backbone-ritmo/inertia/components/core/cute-bot-icon.tsx). Le dessin tient
 * dans une grille de 24 unités : les yeux et l'antenne sont posés par-dessus le
 * corps pour pouvoir être animés séparément.
 */
export function CuteBot({ size = 24, color, animation = 'none' }: CuteBotProps) {
  const colors = useColors();
  const stroke = color ?? colors.foreground;
  const unit = size / 24;
  const isThinking = animation === 'thinking';
  const isAnimated = animation !== 'none';

  const bob = useLoop(isThinking ? 900 : 2400, animation === 'idle' || isThinking);
  const eyes = useLoop(isThinking ? 1800 : 3000, isAnimated);
  const antenna = useLoop(isThinking ? 600 : 6000, isAnimated);

  const bobStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(bob.get(), STEPS, [0, -0.12 * size, 0, -0.12 * size, 0]) },
      { rotate: `${interpolate(bob.get(), STEPS, [0, -6, 0, 6, 0])}deg` },
    ],
  }));

  const eyesStyle = useAnimatedStyle(() => ({
    transform: isThinking
      ? [{ translateX: interpolate(eyes.get(), [0, 0.3, 0.7, 1], [0, -2 * unit, 2 * unit, 0]) }, { scaleY: 1 }]
      : [
          { translateX: 0 },
          { scaleY: interpolate(eyes.get(), [0, 0.42, 0.46, 0.5, 0.53, 0.56, 1], [1, 1, 0.1, 1, 0.1, 1, 1]) },
        ],
  }));

  const antennaStyle = useAnimatedStyle(() => {
    const angle = isThinking
      ? interpolate(antenna.get(), [0, 0.25, 0.75, 1], [0, -30, 30, 0])
      : interpolate(antenna.get(), [0, 0.8, 0.84, 0.88, 0.92, 1], [0, 0, -25, 20, -10, 0]);
    return { transform: [{ rotate: `${angle}deg` }] };
  });

  const eye = { width: 2 * unit, height: 3 * unit, borderRadius: unit, backgroundColor: stroke };

  return (
    <Animated.View style={[{ width: size, height: size, transformOrigin: 'bottom' }, bobStyle]}>
      <Svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={stroke}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round">
        <Rect x={3} y={7} width={18} height={13} rx={5} />
        <Path d="M1 12.5v2" />
        <Path d="M23 12.5v2" />
        <Path d="M9.5 16.5c1.4 1 3.6 1 5 0" />
      </Svg>

      <Animated.View
        style={[
          styles.part,
          { left: 10 * unit, top: 1.5 * unit, width: 4 * unit, height: 6.5 * unit, transformOrigin: '50% 85%' },
          antennaStyle,
        ]}>
        <Svg
          width={4 * unit}
          height={6.5 * unit}
          viewBox="10 1.5 4 6.5"
          fill="none"
          stroke={stroke}
          strokeWidth={2}
          strokeLinecap="round">
          <Path d="M12 7V5" />
          <Circle cx={12} cy={3.5} r={1} />
        </Svg>
      </Animated.View>

      <Animated.View
        style={[styles.part, styles.eyes, { left: 8 * unit, top: 11.5 * unit, width: 8 * unit }, eyesStyle]}>
        <View style={eye} />
        <View style={eye} />
      </Animated.View>
    </Animated.View>
  );
}

/** Mascotte dans sa pastille ronde, comme l'avatar des réponses sur le web. */
export function MobotAvatar({ size = 32, animation }: { size?: number; animation?: CuteBotAnimation }) {
  const colors = useColors();
  return (
    <View style={[styles.avatar, { width: size, height: size, backgroundColor: colors.muted }]}>
      <CuteBot size={size / 2} animation={animation} />
    </View>
  );
}

const styles = StyleSheet.create({
  part: { position: 'absolute' },
  eyes: { flexDirection: 'row', justifyContent: 'space-between' },
  avatar: { borderRadius: 9999, alignItems: 'center', justifyContent: 'center' },
});
