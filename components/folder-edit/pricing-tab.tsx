import { FieldGroup } from '@/components/folder-edit/fields';
import {
  AddPrestationSheet,
  DiscountSheet,
  FinalPriceSheet,
  PrestationSheet,
} from '@/components/folder-edit/pricing-sheets';
import { ThemedText } from '@/components/themed-text';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { useColors } from '@/hooks/use-theme-color';
import { formatAmount, priceSyncNotice, toAmount } from '@/services/folder-edit-form';
import {
  type FolderDetail,
  type FolderMutationResult,
  type FolderPrestation,
  addFolderItem,
  recalculateFolderPrices,
  removeFolderItem,
  updateFolder,
  updateFolderItem,
} from '@/services/folders';
import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';

type OpenSheet =
  | { kind: 'line'; id: string }
  | { kind: 'add' }
  | { kind: 'discount' }
  | { kind: 'final' }
  | null;

function lineDetail(prestation: FolderPrestation): string {
  const parts = [`${prestation.quantity ?? 1} × ${formatAmount(prestation.unitPriceTtc)}`];
  const supplement = toAmount(prestation.supplementTtc);
  if (supplement > 0) {
    parts.push(`+ ${formatAmount(supplement)}${prestation.supplementLabel ? ` ${prestation.supplementLabel}` : ''}`);
  }
  return parts.join(' · ');
}

function PrestationRow(props: { prestation: FolderPrestation; disabled: boolean; onPress: () => void }) {
  const colors = useColors();
  const { prestation } = props;

  return (
    <Pressable
      onPress={props.onPress}
      disabled={props.disabled}
      accessibilityRole="button"
      accessibilityLabel={`Modifier ${prestation.name}, ${formatAmount(prestation.totalTtc)}`}
      style={({ pressed }) => [styles.line, pressed && styles.pressed]}>
      <View style={styles.lineText}>
        <ThemedText type="defaultSemiBold" numberOfLines={2}>
          {prestation.name}
        </ThemedText>
        <ThemedText type="caption">{lineDetail(prestation)}</ThemedText>
      </View>
      <ThemedText type="defaultSemiBold">{formatAmount(prestation.totalTtc)}</ThemedText>
      <IconSymbol size={14} name="chevron.right" color={colors.mutedForeground} />
    </Pressable>
  );
}

function TotalRow(props: {
  label: string;
  value: string;
  action?: string;
  strong?: boolean;
  disabled?: boolean;
  onPress?: () => void;
}) {
  const colors = useColors();

  return (
    <Pressable
      onPress={props.onPress}
      disabled={props.disabled || !props.onPress}
      accessibilityRole={props.onPress ? 'button' : 'text'}
      accessibilityLabel={`${props.label} : ${props.value}${props.action ? `. ${props.action}` : ''}`}
      style={({ pressed }) => [styles.total, pressed && styles.pressed]}>
      <View style={styles.lineText}>
        <ThemedText type={props.strong ? 'defaultSemiBold' : 'default'}>{props.label}</ThemedText>
        {props.action ? (
          <ThemedText type="caption" tone="primary">
            {props.action}
          </ThemedText>
        ) : null}
      </View>
      <ThemedText type={props.strong ? 'h3' : 'default'}>{props.value}</ThemedText>
      {props.onPress ? (
        <IconSymbol size={14} name="chevron.right" color={colors.mutedForeground} />
      ) : null}
    </Pressable>
  );
}

/**
 * Prestations et prix du dossier. Contrairement aux autres onglets, chaque
 * action est enregistrée immédiatement : le backend recalcule les totaux et
 * resynchronise devis et factures à chaque changement.
 */
export function PricingTab(props: {
  folder: FolderDetail;
  onFolderChange: (folder: FolderDetail) => void;
}) {
  const colors = useColors();
  const { folder } = props;
  const [sheet, setSheet] = useState<OpenSheet>(null);
  const [isBusy, setIsBusy] = useState(false);
  // Verrou synchrone : deux appuis rapprochés ne doivent pas ajouter deux lignes.
  const isRunningRef = useRef(false);

  const run = async (action: () => Promise<FolderMutationResult>, announceTotal = false) => {
    if (isRunningRef.current) return;
    isRunningRef.current = true;
    setIsBusy(true);
    const previousTotal = toAmount(folder.finalPriceTtc);
    try {
      const result = await action();
      props.onFolderChange(result.folder);
      setSheet(null);
      const notice = priceSyncNotice(result.priceSync);
      const newTotal = toAmount(result.folder.finalPriceTtc);
      if (notice) {
        Alert.alert('Facturation', notice);
      } else if (announceTotal) {
        Alert.alert(
          'Prix recalculés',
          newTotal === previousTotal
            ? `Le total reste à ${formatAmount(newTotal)}.`
            : `Le total passe de ${formatAmount(previousTotal)} à ${formatAmount(newTotal)}.`,
        );
      }
    } catch (error) {
      Alert.alert(
        'Modification impossible',
        error instanceof Error ? error.message : 'Une erreur est survenue.',
      );
    } finally {
      isRunningRef.current = false;
      setIsBusy(false);
    }
  };

  const confirmRecalculate = () => {
    Alert.alert(
      'Recalculer les prix ?',
      'Les diagnostics sont retarifés selon la grille et les caractéristiques du bien. Un prix modifié à la main sur un diagnostic peut être remplacé.',
      [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Recalculer', onPress: () => run(() => recalculateFolderPrices(folder.id), true) },
      ],
    );
  };

  const editedLine =
    sheet?.kind === 'line' ? folder.prestations.find((line) => line.id === sheet.id) : undefined;
  const discountPercent = folder.discountPercent ? toAmount(folder.discountPercent) : null;
  const discountAmount = toAmount(folder.discountAmountTtc);

  return (
    <>
      <FieldGroup title="Prestations">
        {folder.prestations.map((prestation) => (
          <PrestationRow
            key={prestation.id}
            prestation={prestation}
            disabled={isBusy}
            onPress={() => setSheet({ kind: 'line', id: prestation.id })}
          />
        ))}
        <Pressable
          onPress={() => setSheet({ kind: 'add' })}
          disabled={isBusy}
          accessibilityRole="button"
          accessibilityLabel="Ajouter une prestation"
          style={({ pressed }) => [styles.add, pressed && styles.pressed]}>
          <IconSymbol size={18} name="plus" color={colors.primary} />
          <ThemedText type="defaultSemiBold" tone="primary">
            Ajouter une prestation
          </ThemedText>
        </Pressable>
      </FieldGroup>

      <FieldGroup title="Total">
        <TotalRow label="Avant remise" value={formatAmount(folder.originalPriceTtc)} />
        <TotalRow
          label={discountPercent ? `Remise (${String(discountPercent).replace('.', ',')} %)` : 'Remise'}
          value={discountAmount > 0 ? `− ${formatAmount(discountAmount)}` : 'Aucune'}
          action={discountPercent ? 'Modifier' : 'Ajouter une remise'}
          disabled={isBusy}
          onPress={() => setSheet({ kind: 'discount' })}
        />
        <TotalRow
          strong
          label="Total TTC"
          value={formatAmount(folder.finalPriceTtc)}
          action="Saisir un prix final"
          disabled={isBusy}
          onPress={() => setSheet({ kind: 'final' })}
        />
      </FieldGroup>

      <View style={styles.footer}>
        {folder.originalPriceTtcIsManual ? (
          <Badge tone="warning" style={styles.badge}>
            Prix saisi à la main
          </Badge>
        ) : null}
        <Button
          variant="outline"
          onPress={confirmRecalculate}
          disabled={isBusy}
          leftIcon={<IconSymbol size={16} name="arrow.triangle.2.circlepath" color={colors.foreground} />}>
          Recalculer selon la grille
        </Button>
        <View style={styles.status}>
          {isBusy ? <ActivityIndicator size="small" color={colors.mutedForeground} /> : null}
          <ThemedText type="caption" style={styles.statusText}>
            {isBusy
              ? 'Enregistrement…'
              : 'Chaque modification de prestation ou de prix est enregistrée immédiatement.'}
          </ThemedText>
        </View>
      </View>

      {editedLine ? (
        <PrestationSheet
          prestation={editedLine}
          isBusy={isBusy}
          onSave={(update) => run(() => updateFolderItem(folder.id, editedLine.id, update))}
          onRemove={() => run(() => removeFolderItem(folder.id, editedLine.id))}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet?.kind === 'add' ? (
        <AddPrestationSheet
          folderId={folder.id}
          isBusy={isBusy}
          onAdd={(item) => run(() => addFolderItem(folder.id, item))}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet?.kind === 'discount' ? (
        <DiscountSheet
          discountPercent={discountPercent}
          isBusy={isBusy}
          onApply={(percent) => run(() => updateFolder(folder.id, { discountPercent: percent }))}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet?.kind === 'final' ? (
        <FinalPriceSheet
          finalPriceTtc={toAmount(folder.finalPriceTtc)}
          isBusy={isBusy}
          onApply={(amount) => run(() => updateFolder(folder.id, { finalPriceTtc: amount }))}
          onClose={() => setSheet(null)}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
  lineText: { flex: 1, gap: 2 },
  pressed: { opacity: 0.6 },
  add: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, minHeight: 52 },
  total: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, minHeight: 52, paddingVertical: 8 },
  footer: { gap: 12 },
  badge: { alignSelf: 'flex-start' },
  status: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  statusText: { textAlign: 'center', flexShrink: 1 },
});
