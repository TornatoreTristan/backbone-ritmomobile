import { ThemedText } from '@/components/themed-text';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Radius } from '@/constants/theme';
import { useColors } from '@/hooks/use-theme-color';
import type { Option } from '@/services/folder-edit-form';
import { Children, Fragment, type ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  Switch,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

/**
 * Bloc de champs : un titre discret, puis une carte dont les lignes sont
 * séparées par un filet. Remplace les champs encadrés un par un.
 */
export function FieldGroup(props: {
  title?: string;
  hint?: string;
  /** Sans carte : pour un contrôle qui porte déjà son propre fond (sélecteur segmenté). */
  bare?: boolean;
  children: ReactNode;
}) {
  const colors = useColors();
  const rows = Children.toArray(props.children);

  return (
    <View style={styles.group}>
      {props.title ? (
        <ThemedText style={[styles.groupTitle, { color: colors.mutedForeground }]}>
          {props.title}
        </ThemedText>
      ) : null}
      {props.bare ? (
        props.children
      ) : (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {rows.map((row, index) => (
            <Fragment key={index}>
              {index > 0 ? (
                <View style={[styles.divider, { backgroundColor: colors.border }]} />
              ) : null}
              {row}
            </Fragment>
          ))}
        </View>
      )}
      {props.hint ? (
        <ThemedText type="caption" style={styles.groupHint}>
          {props.hint}
        </ThemedText>
      ) : null}
    </View>
  );
}

export type TextRowProps = Omit<TextInputProps, 'style'> & {
  label: string;
  required?: boolean;
  error?: string | null;
  /** Unité affichée à droite de la saisie (« m² », « € »). */
  suffix?: string;
  style?: ViewStyle;
};

export function TextRow({ label, required, error, suffix, style, multiline, ...input }: TextRowProps) {
  const colors = useColors();

  return (
    <View style={[styles.row, style]}>
      <ThemedText style={[styles.rowLabel, { color: error ? colors.destructive : colors.mutedForeground }]}>
        {label}
        {required ? ' *' : ''}
      </ThemedText>
      <View style={styles.inputLine}>
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={colors.mutedForeground}
          multiline={multiline}
          {...input}
          style={[styles.input, multiline && styles.inputMultiline, { color: colors.foreground }]}
        />
        {suffix ? <ThemedText type="muted">{suffix}</ThemedText> : null}
      </View>
      {error ? (
        <ThemedText type="caption" tone="destructive">
          {error}
        </ThemedText>
      ) : null}
    </View>
  );
}

/** Deux à trois champs courts côte à côte, séparés par un filet vertical. */
export function RowSplit({ children }: { children: ReactNode }) {
  const colors = useColors();
  const cells = Children.toArray(children);

  return (
    <View style={styles.split}>
      {cells.map((cell, index) => (
        <Fragment key={index}>
          {index > 0 ? <View style={[styles.splitDivider, { backgroundColor: colors.border }]} /> : null}
          <View style={styles.splitCell}>{cell}</View>
        </Fragment>
      ))}
    </View>
  );
}

export function ToggleRow(props: {
  label: string;
  hint?: string;
  value: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  const colors = useColors();

  return (
    <View style={[styles.row, styles.inlineRow]}>
      <View style={styles.inlineText}>
        <ThemedText>{props.label}</ThemedText>
        {props.hint ? <ThemedText type="caption">{props.hint}</ThemedText> : null}
      </View>
      <Switch
        accessibilityLabel={props.label}
        value={props.value}
        disabled={props.disabled}
        onValueChange={props.onChange}
        trackColor={{ true: colors.primary, false: colors.input }}
      />
    </View>
  );
}

/** Ligne « libellé — valeur › » qui ouvre un choix. */
export function SelectRow(props: {
  label: string;
  value: string | null;
  placeholder: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const colors = useColors();

  return (
    <Pressable
      onPress={props.onPress}
      disabled={props.disabled}
      accessibilityRole="button"
      accessibilityLabel={`${props.label} : ${props.value ?? props.placeholder}`}
      style={({ pressed }) => [styles.row, styles.inlineRow, pressed && styles.pressed]}>
      <View style={styles.inlineText}>
        <ThemedText style={[styles.rowLabel, { color: colors.mutedForeground }]}>{props.label}</ThemedText>
        <ThemedText tone={props.value ? 'foreground' : 'mutedForeground'} numberOfLines={1}>
          {props.value ?? props.placeholder}
        </ThemedText>
      </View>
      <IconSymbol size={16} name="chevron.right" color={colors.mutedForeground} />
    </Pressable>
  );
}

type ChoiceProps<T extends string> = {
  label?: string;
  options: Option<T>[];
  value: T | null;
  disabled?: boolean;
  /** Reçoit `null` quand `clearable` et que l'option active est touchée à nouveau. */
  onChange: (value: T | null) => void;
  clearable?: boolean;
};

/** Choix unique parmi quelques valeurs : des pastilles qui passent à la ligne. */
export function ChipsRow<T extends string>(props: ChoiceProps<T>) {
  const colors = useColors();

  return (
    <View style={styles.row}>
      {props.label ? (
        <ThemedText style={[styles.rowLabel, { color: colors.mutedForeground }]}>{props.label}</ThemedText>
      ) : null}
      <View style={styles.chips} accessibilityRole="radiogroup">
        {props.options.map((option) => {
          const selected = option.value === props.value;
          return (
            <Pressable
              key={option.value}
              disabled={props.disabled}
              onPress={() => props.onChange(selected && props.clearable ? null : option.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={option.label}
              style={[
                styles.chip,
                {
                  backgroundColor: selected ? colors.primary : colors.surfaceSubtle,
                  borderColor: selected ? colors.primary : colors.border,
                },
              ]}>
              <ThemedText
                style={[
                  styles.chipLabel,
                  { color: selected ? colors.primaryForeground : colors.foreground },
                ]}>
                {option.label}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Choix unique entre deux ou trois valeurs, sur toute la largeur. */
export function Segmented<T extends string>(props: {
  options: Option<T>[];
  value: T | null;
  disabled?: boolean;
  onChange: (value: T) => void;
}) {
  const colors = useColors();

  return (
    <View
      accessibilityRole="radiogroup"
      style={[styles.segmented, { backgroundColor: colors.muted, borderColor: colors.border }]}>
      {props.options.map((option) => {
        const selected = option.value === props.value;
        return (
          <Pressable
            key={option.value}
            disabled={props.disabled}
            onPress={() => props.onChange(option.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={option.label}
            style={[
              styles.segment,
              selected && { backgroundColor: colors.card, borderColor: colors.border },
            ]}>
            <ThemedText
              numberOfLines={1}
              style={[
                styles.segmentLabel,
                { color: selected ? colors.foreground : colors.mutedForeground },
              ]}>
              {option.label}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  groupTitle: { fontSize: 13, fontWeight: '600', paddingHorizontal: 4 },
  groupHint: { paddingHorizontal: 4 },
  card: { borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 14 },
  row: { paddingHorizontal: 14, paddingVertical: 10, gap: 2 },
  rowLabel: { fontSize: 12, lineHeight: 16 },
  inputLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  input: { flex: 1, fontSize: 16, paddingVertical: 2, minHeight: 26 },
  inputMultiline: { minHeight: 72, textAlignVertical: 'top' },
  split: { flexDirection: 'row' },
  splitCell: { flex: 1 },
  splitDivider: { width: StyleSheet.hairlineWidth },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 },
  inlineText: { flex: 1, gap: 2 },
  pressed: { opacity: 0.6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: 6, paddingBottom: 4 },
  chip: {
    paddingHorizontal: 12,
    minHeight: 34,
    justifyContent: 'center',
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  chipLabel: { fontSize: 14, lineHeight: 18 },
  segmented: { flexDirection: 'row', borderRadius: 12, borderWidth: 1, padding: 3, gap: 3 },
  segment: {
    flex: 1,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'transparent',
    paddingHorizontal: 6,
  },
  segmentLabel: { fontSize: 14, fontWeight: '600' },
});
