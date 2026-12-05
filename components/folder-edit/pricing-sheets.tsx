import { BottomSheet } from '@/components/folder-edit/bottom-sheet';
import { FieldGroup, Segmented, TextRow } from '@/components/folder-edit/fields';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Radius } from '@/constants/theme';
import { useColors } from '@/hooks/use-theme-color';
import { formatAmount, parseAmount, parsePercent, toAmount } from '@/services/folder-edit-form';
import {
  type FolderItemUpdate,
  type FolderPrestation,
  type FolderProduct,
  type NewFolderItem,
  getFolderProducts,
} from '@/services/folders';
import { normalizeForSearch } from '@/services/search';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, View } from 'react-native';

/** Montant → texte de saisie (« 120 », « 85,5 »), vide pour 0. */
function amountInput(value: number | string | null | undefined): string {
  const amount = toAmount(value);
  return amount === 0 ? '' : String(amount).replace('.', ',');
}

// ==========================================
// Modifier une ligne
// ==========================================

const MAX_QUANTITY = 999;

function QuantityStepper(props: { value: number; disabled: boolean; onChange: (value: number) => void }) {
  const colors = useColors();
  const step = (delta: number) =>
    props.onChange(Math.min(MAX_QUANTITY, Math.max(1, props.value + delta)));

  return (
    <View style={styles.stepperRow}>
      <ThemedText>Quantité</ThemedText>
      <View style={styles.stepper}>
        <Pressable
          onPress={() => step(-1)}
          disabled={props.disabled || props.value <= 1}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Diminuer la quantité"
          style={[styles.stepButton, { borderColor: colors.border }, props.value <= 1 && styles.dimmed]}>
          <IconSymbol size={16} name="minus" color={colors.foreground} />
        </Pressable>
        <ThemedText type="defaultSemiBold" style={styles.stepValue} accessibilityLabel={`Quantité ${props.value}`}>
          {props.value}
        </ThemedText>
        <Pressable
          onPress={() => step(1)}
          disabled={props.disabled}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Augmenter la quantité"
          style={[styles.stepButton, { borderColor: colors.border }]}>
          <IconSymbol size={16} name="plus" color={colors.foreground} />
        </Pressable>
      </View>
    </View>
  );
}

export function PrestationSheet(props: {
  prestation: FolderPrestation;
  isBusy: boolean;
  onSave: (update: FolderItemUpdate) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const { prestation } = props;
  const [quantity, setQuantity] = useState(prestation.quantity ?? 1);
  const [unitPrice, setUnitPrice] = useState(amountInput(prestation.unitPriceTtc));
  const [supplement, setSupplement] = useState(amountInput(prestation.supplementTtc));
  const [supplementLabel, setSupplementLabel] = useState(prestation.supplementLabel ?? '');
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    const unitPriceTtc = unitPrice.trim() === '' ? 0 : parseAmount(unitPrice);
    const supplementTtc = supplement.trim() === '' ? 0 : parseAmount(supplement);
    if (unitPriceTtc === null || supplementTtc === null) {
      setError('Montant invalide (ex. 120 ou 85,50).');
      return;
    }
    const update: FolderItemUpdate = {};
    if (quantity !== (prestation.quantity ?? 1)) update.quantity = quantity;
    if (unitPriceTtc !== toAmount(prestation.unitPriceTtc)) update.unitPriceTtc = unitPriceTtc;
    if (supplementTtc !== toAmount(prestation.supplementTtc)) update.supplementTtc = supplementTtc;
    const label = supplementLabel.trim();
    if (label !== (prestation.supplementLabel ?? '')) update.supplementLabel = label || null;

    if (Object.keys(update).length === 0) props.onClose();
    else props.onSave(update);
  };

  const confirmRemove = () => {
    Alert.alert('Retirer cette prestation ?', `« ${prestation.name} » sera retirée du dossier.`, [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Retirer', style: 'destructive', onPress: props.onRemove },
    ]);
  };

  return (
    <BottomSheet title={prestation.name} subtitle="Prix TTC" onClose={props.onClose}>
      <FieldGroup
        hint={
          prestation.isGridPriced
            ? 'Prix issu de la grille tarifaire : il peut être recalculé si les diagnostics ou le bien changent.'
            : undefined
        }>
        {prestation.isGridPriced ? null : (
          <QuantityStepper value={quantity} disabled={props.isBusy} onChange={setQuantity} />
        )}
        <TextRow
          label="Prix unitaire"
          value={unitPrice}
          onChangeText={(text) => {
            setUnitPrice(text);
            setError(null);
          }}
          keyboardType="decimal-pad"
          placeholder="0"
          suffix="€"
          editable={!props.isBusy}
        />
      </FieldGroup>
      <FieldGroup title="Supplément">
        <TextRow
          label="Montant"
          value={supplement}
          onChangeText={(text) => {
            setSupplement(text);
            setError(null);
          }}
          keyboardType="decimal-pad"
          placeholder="0"
          suffix="€"
          editable={!props.isBusy}
        />
        <TextRow
          label="Libellé"
          value={supplementLabel}
          onChangeText={setSupplementLabel}
          placeholder="Ex. Déplacement, urgence…"
          maxLength={255}
          editable={!props.isBusy}
        />
      </FieldGroup>
      {error ? (
        <ThemedText type="caption" tone="destructive">
          {error}
        </ThemedText>
      ) : null}
      <View style={styles.actions}>
        <Button full onPress={save} loading={props.isBusy}>
          Enregistrer
        </Button>
        <Button full variant="ghost" onPress={confirmRemove} disabled={props.isBusy}>
          <ThemedText tone="destructive" type="defaultSemiBold">
            Retirer du dossier
          </ThemedText>
        </Button>
      </View>
    </BottomSheet>
  );
}

// ==========================================
// Ajouter une prestation
// ==========================================

type AddMode = 'catalog' | 'custom';

const ADD_MODES: { value: AddMode; label: string }[] = [
  { value: 'catalog', label: 'Catalogue' },
  { value: 'custom', label: 'Ligne libre' },
];

function ProductList(props: {
  folderId: string;
  isBusy: boolean;
  onPick: (product: FolderProduct) => void;
}) {
  const colors = useColors();
  const [products, setProducts] = useState<FolderProduct[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    let isCurrent = true;
    getFolderProducts(props.folderId)
      .then((list) => {
        if (isCurrent) setProducts(list);
      })
      .catch(() => {
        if (isCurrent) setLoadError(true);
      });
    return () => {
      isCurrent = false;
    };
  }, [props.folderId]);

  if (loadError) {
    return (
      <ThemedText tone="destructive" style={styles.centered}>
        Impossible de charger le catalogue. Réessayez plus tard.
      </ThemedText>
    );
  }
  if (!products) return <ActivityIndicator style={styles.loader} />;

  const needle = normalizeForSearch(query.trim());
  const visible = needle
    ? products.filter((product) => normalizeForSearch(product.name).includes(needle))
    : products;

  return (
    <>
      <FieldGroup>
        <TextRow
          label="Rechercher"
          value={query}
          onChangeText={setQuery}
          placeholder="Nom de la prestation"
          autoCorrect={false}
        />
      </FieldGroup>
      <FlatList
        data={visible}
        keyExtractor={(product) => product.id}
        keyboardShouldPersistTaps="handled"
        style={styles.list}
        ItemSeparatorComponent={() => (
          <View style={[styles.separator, { backgroundColor: colors.border }]} />
        )}
        ListEmptyComponent={
          <ThemedText type="muted" style={styles.centered}>
            Aucune prestation ne correspond.
          </ThemedText>
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => props.onPick(item)}
            disabled={props.isBusy}
            accessibilityRole="button"
            accessibilityLabel={`Ajouter ${item.name}`}
            style={({ pressed }) => [styles.product, pressed && styles.dimmed]}>
            <View style={styles.productText}>
              <ThemedText numberOfLines={2}>{item.name}</ThemedText>
              {item.categoryName ? <ThemedText type="caption">{item.categoryName}</ThemedText> : null}
            </View>
            <ThemedText type="muted">
              {item.priceTtc === null ? 'Selon la grille' : formatAmount(item.priceTtc)}
            </ThemedText>
            <IconSymbol size={18} name="plus" color={colors.primary} />
          </Pressable>
        )}
      />
    </>
  );
}

function CustomLineForm(props: { isBusy: boolean; onAdd: (item: NewFolderItem) => void }) {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [error, setError] = useState<string | null>(null);

  const add = () => {
    const unitPriceTtc = parseAmount(price);
    if (!name.trim()) return setError('Indiquez un intitulé.');
    if (unitPriceTtc === null) return setError('Montant invalide (ex. 120 ou 85,50).');
    props.onAdd({ name: name.trim(), unitPriceTtc });
  };

  return (
    <>
      <FieldGroup>
        <TextRow
          label="Intitulé"
          value={name}
          onChangeText={(text) => {
            setName(text);
            setError(null);
          }}
          placeholder="Ex. Frais de déplacement"
          maxLength={255}
          editable={!props.isBusy}
        />
        <TextRow
          label="Prix TTC"
          value={price}
          onChangeText={(text) => {
            setPrice(text);
            setError(null);
          }}
          keyboardType="decimal-pad"
          placeholder="0"
          suffix="€"
          editable={!props.isBusy}
        />
      </FieldGroup>
      {error ? (
        <ThemedText type="caption" tone="destructive">
          {error}
        </ThemedText>
      ) : null}
      <Button full onPress={add} loading={props.isBusy}>
        Ajouter au dossier
      </Button>
    </>
  );
}

export function AddPrestationSheet(props: {
  folderId: string;
  isBusy: boolean;
  onAdd: (item: NewFolderItem) => void;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<AddMode>('catalog');

  return (
    <BottomSheet title="Ajouter une prestation" onClose={props.onClose}>
      <Segmented options={ADD_MODES} value={mode} onChange={setMode} />
      {mode === 'catalog' ? (
        <ProductList
          folderId={props.folderId}
          isBusy={props.isBusy}
          onPick={(product) => props.onAdd({ productId: product.id })}
        />
      ) : (
        <CustomLineForm isBusy={props.isBusy} onAdd={props.onAdd} />
      )}
    </BottomSheet>
  );
}

// ==========================================
// Remise et prix final
// ==========================================

export function DiscountSheet(props: {
  discountPercent: number | null;
  isBusy: boolean;
  onApply: (discountPercent: number | null) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState(
    props.discountPercent ? String(props.discountPercent).replace('.', ',') : '',
  );
  const [error, setError] = useState<string | null>(null);

  const apply = () => {
    const percent = parsePercent(value);
    if (percent === null) return setError('Remise invalide (entre 0 et 100 %).');
    props.onApply(percent === 0 ? null : percent);
  };

  return (
    <BottomSheet
      title="Remise"
      subtitle="Appliquée aux diagnostics, hors prestations complémentaires."
      onClose={props.onClose}>
      <FieldGroup>
        <TextRow
          label="Pourcentage"
          value={value}
          onChangeText={(text) => {
            setValue(text);
            setError(null);
          }}
          keyboardType="decimal-pad"
          placeholder="0"
          suffix="%"
          error={error}
          autoFocus
          editable={!props.isBusy}
        />
      </FieldGroup>
      <View style={styles.actions}>
        <Button full onPress={apply} loading={props.isBusy}>
          Appliquer
        </Button>
        {props.discountPercent ? (
          <Button full variant="ghost" onPress={() => props.onApply(null)} disabled={props.isBusy}>
            Retirer la remise
          </Button>
        ) : null}
      </View>
    </BottomSheet>
  );
}

export function FinalPriceSheet(props: {
  finalPriceTtc: number;
  isBusy: boolean;
  onApply: (finalPriceTtc: number) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState(amountInput(props.finalPriceTtc));
  const [error, setError] = useState<string | null>(null);

  const apply = () => {
    const amount = parseAmount(value);
    if (amount === null || amount <= 0) {
      return setError('Montant invalide. Un dossier gratuit se déclare depuis le site.');
    }
    props.onApply(amount);
  };

  return (
    <BottomSheet
      title="Prix final TTC"
      subtitle="Le montant saisi remplace le total calculé et reste fixe si les diagnostics changent."
      onClose={props.onClose}>
      <FieldGroup>
        <TextRow
          label="Total TTC"
          value={value}
          onChangeText={(text) => {
            setValue(text);
            setError(null);
          }}
          keyboardType="decimal-pad"
          placeholder="0"
          suffix="€"
          error={error}
          autoFocus
          editable={!props.isBusy}
        />
      </FieldGroup>
      <Button full onPress={apply} loading={props.isBusy}>
        Appliquer
      </Button>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  actions: { gap: 4 },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    minHeight: 56,
  },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepButton: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepValue: { minWidth: 28, textAlign: 'center' },
  dimmed: { opacity: 0.4 },
  loader: { paddingVertical: 32 },
  centered: { textAlign: 'center', paddingVertical: 24 },
  list: { flexGrow: 0, maxHeight: 340 },
  separator: { height: StyleSheet.hairlineWidth },
  product: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingVertical: 8 },
  productText: { flex: 1, gap: 2 },
});
