import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { ActionButton } from '../components/ActionButton';
import { AppIcon } from '../components/AppIcon';
import { AppText } from '../components/AppText';
import { ChoiceChip } from '../components/ChoiceChip';
import { FormField } from '../components/FormField';
import { PageHeader } from '../components/PageHeader';
import { ScreenLayout } from '../components/ScreenLayout';
import { SegmentedControl } from '../components/SegmentedControl';
import { SurfaceCard } from '../components/SurfaceCard';
import { useFinanceData } from '../hooks/useFinanceData';
import { listCategories } from '../repositories/categories';
import { saveCategory, setCategoryStatus } from '../services/finance';
import { colors, radii, swatchPalette, tintForDark } from '../theme';
import type { Category, MovementType } from '../types/finance';

const icons = ['paw', 'coffee-outline', 'school-outline', 'dumbbell', 'gift-outline', 'devices'];

export function CategoriesScreen() {
  const { revision, notifyChanged } = useFinanceData();
  const [categories, setCategories] = useState<Category[]>([]);
  const [kind, setKind] = useState<MovementType>('gasto');
  const [name, setName] = useState('');
  const [icon, setIcon] = useState(icons[0]);
  const [color, setColor] = useState<string>(swatchPalette[0]);
  const [editing, setEditing] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [retry, setRetry] = useState(0);
  const inFlight = useRef(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    listCategories().then((items) => {
      if (active) { setCategories(items); setLoading(false); setError(null); }
    }).catch((cause) => {
      if (active) { setLoading(false); setError(cause instanceof Error ? cause.message : 'No se pudieron cargar las categorías.'); }
    });
    return () => { active = false; };
  // Revision and retry deliberately re-run the focused query.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revision, retry]));

  const reset = () => {
    setEditing(null); setName(''); setKind('gasto'); setIcon(icons[0]); setColor(swatchPalette[0]);
  };

  const submit = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    try {
      await saveCategory({ name, type: kind, icon, color }, editing ?? undefined);
      reset();
      notifyChanged();
    } catch (cause) {
      Alert.alert('No se pudo guardar', cause instanceof Error ? cause.message : 'Inténtalo nuevamente.');
    } finally {
      inFlight.current = false; setSaving(false);
    }
  };

  const edit = (category: Category) => {
    setEditing(category.id);
    setName(category.name);
    setKind(category.type);
    setIcon(category.icon);
    setColor(category.color);
  };

  const toggle = (category: Category) => {
    const active = category.active === 1;
    Alert.alert(
      active ? 'Archivar categoría' : 'Reactivar categoría',
      active ? 'La categoría dejará de estar disponible para nuevos movimientos. Su historial permanecerá.' : 'La categoría volverá a estar disponible para nuevos movimientos.',
      [{ text: 'Cancelar', style: 'cancel' }, {
        text: active ? 'Archivar' : 'Reactivar',
        onPress: () => { void (async () => {
          try { await setCategoryStatus(category.id, !active); notifyChanged(); }
          catch (cause) { Alert.alert('No se pudo actualizar', cause instanceof Error ? cause.message : 'Inténtalo nuevamente.'); }
        })(); },
      }],
    );
  };

  return (
    <ScreenLayout>
      <PageHeader title="Categorías" back />
      <SurfaceCard style={styles.form}>
        <AppText variant="title">{editing ? 'Editar categoría' : 'Nueva categoría'}</AppText>
        {editing ? (
          <AppText variant="small" muted>El tipo de una categoría existente no se puede cambiar.</AppText>
        ) : (
          <SegmentedControl
            value={kind}
            onChange={setKind}
            options={[
              { value: 'gasto', label: 'Gasto' },
              { value: 'ingreso', label: 'Ingreso' },
            ]}
          />
        )}
        <FormField label="Nombre de la categoría" value={name} onChangeText={setName} placeholder="Ej. Mascotas o Café" />
        <View style={styles.fieldGroup}>
          <AppText variant="labelMd" style={styles.fieldLabel}>Icono</AppText>
          <View style={styles.row}>
            {icons.map((item) => (
              <ChoiceChip
                key={item}
                variant="icon"
                label={item}
                icon={item}
                selected={icon === item}
                onPress={() => setIcon(item)}
              />
            ))}
          </View>
        </View>
        <View style={styles.fieldGroup}>
          <AppText variant="labelMd" style={styles.fieldLabel}>Color</AppText>
          <View style={styles.swatchRow}>
            {swatchPalette.map((item) => (
              <Pressable
                accessibilityLabel={`Color ${item}`}
                accessibilityRole="button"
                accessibilityState={{ selected: color === item }}
                key={item}
                onPress={() => setColor(item)}
                style={[styles.swatchWrap, color === item && styles.selectedSwatchWrap]}
              >
                <View style={[styles.swatch, { backgroundColor: item }]} />
              </Pressable>
            ))}
          </View>
        </View>
        <ActionButton title={saving ? 'Guardando…' : editing ? 'Guardar cambios' : 'Guardar categoría'} disabled={saving} onPress={() => void submit()} />
        {editing ? <ActionButton compact title="Cancelar edición" variant="outline" onPress={reset} /> : null}
      </SurfaceCard>

      <AppText variant="title" style={styles.sectionTitle}>Categorías existentes</AppText>
      {loading ? <AppText muted>Cargando categorías…</AppText> : null}
      {error ? (
        <View style={styles.form}>
          <AppText style={{ color: colors.expense }}>{error}</AppText>
          <ActionButton title="Reintentar" onPress={() => setRetry((value) => value + 1)} />
        </View>
      ) : null}
      {!loading && !error ? (
        <View style={styles.list}>
          {categories.map((category) => {
            const visibleTint = tintForDark(category.color, 0.32);
            return (
              <SurfaceCard key={category.id} style={styles.existing}>
                <View style={[styles.existingIcon, { backgroundColor: category.type === 'ingreso' ? colors.incomeContainer : colors.expenseContainer }]}>
                  <AppIcon name={category.icon} color={visibleTint} size={18} />
                </View>
                <View style={styles.flex}>
                  <AppText variant="label">{category.name}</AppText>
                  <AppText variant="small" muted>
                    {category.type === 'gasto' ? 'Gasto' : 'Ingreso'} · {category.active ? 'Activa' : 'Archivada'}
                  </AppText>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={'Editar ' + category.name}
                  hitSlop={8}
                  onPress={() => edit(category)}
                  style={styles.actionIcon}
                >
                  <AppIcon name="pencil-outline" color={colors.muted} size={18} />
                </Pressable>
                {category.systemCode !== 'SUELDO' ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={(category.active ? 'Archivar ' : 'Reactivar ') + category.name}
                    hitSlop={8}
                    onPress={() => toggle(category)}
                    style={styles.actionIcon}
                  >
                    <AppIcon name={category.active ? 'archive-outline' : 'backup-restore'} color={colors.muted} size={18} />
                  </Pressable>
                ) : null}
              </SurfaceCard>
            );
          })}
        </View>
      ) : null}
    </ScreenLayout>
  );
}

const styles = StyleSheet.create({
  form: { gap: 16 },
  fieldGroup: { gap: 8 },
  fieldLabel: { color: colors.muted },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  swatchRow: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  swatchWrap: { alignItems: 'center', borderColor: 'transparent', borderRadius: 99, borderWidth: 2, height: 38, justifyContent: 'center', width: 38 },
  selectedSwatchWrap: { borderColor: colors.text },
  swatch: { borderRadius: 99, height: 30, width: 30 },
  sectionTitle: { marginBottom: 12, marginTop: 22 },
  list: { gap: 8 },
  existing: { alignItems: 'center', flexDirection: 'row', gap: 12, padding: 12 },
  existingIcon: { alignItems: 'center', borderRadius: 99, height: 36, justifyContent: 'center', width: 36 },
  actionIcon: { alignItems: 'center', borderRadius: radii.pill, height: 34, justifyContent: 'center', width: 34 },
  flex: { flex: 1 },
});
