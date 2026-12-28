import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { localNowMin } from '@/features/coach/lib/clock';
import { useFormat } from '@/features/coach/lib/format';
import { barcodeExtras, barcodeNutrients } from '@/features/nutrition/analysis';
import { useBarcodeProduct, useSaveMeal } from '@/features/nutrition/api';
import { useBarcodeDecoderReady } from '@/features/nutrition/barcodeDecoder';
import { normalizeBarcode } from '@/features/nutrition/barcodeInput';
import { Reveal, SCREEN_GAP, useWasLoading } from '@/features/nutrition/components/loading';
import { defaultLogSlot, withLogDate } from '@/features/nutrition/logDate';
import { useLogDate, useLogDayLabel } from '@/features/nutrition/useLogDate';
import { useAuth } from '@/lib/auth';
import { useGoBack } from '@/lib/useGoBack';
import {
  Button,
  Card,
  GroupedList,
  ListRow,
  MIN_TOUCH,
  Screen,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  Stepper,
  Text,
  TextField,
  haptics,
  radii,
  spacing,
  useTheme,
} from '@/ui';

const BARCODE_TYPES = ['ean13', 'ean8', 'upc_a', 'upc_e'] as const;
const CAMERA_H = 300;

/**
 * Web: `CameraView` scans with the browser's BarcodeDetector, or on Safari / Firefox with the
 * `barcode-detector` polyfill that expo-camera ships (ZXing WebAssembly, self-hosted under
 * public/zxing/ – see barcodeDecoder.web.ts; the camera mounts once it is configured).
 * The camera needs HTTPS (or localhost) and a device camera, so the web screen also lets the user
 * type the number printed under the barcode.
 */
const IS_WEB = Platform.OS === 'web';
const webCameraSupported = () => !!globalThis.navigator?.mediaDevices?.getUserMedia;

function ManualBarcodeEntry({ noCamera, onSubmit }: { noCamera: boolean; onSubmit: (code: string) => void }) {
  const { t } = useTranslation('nutrition');
  const [value, setValue] = useState('');
  const [invalid, setInvalid] = useState(false);
  const submit = () => {
    const code = normalizeBarcode(value);
    setInvalid(!code);
    if (code) onSubmit(code);
  };
  return (
    <View style={{ gap: spacing.md }}>
      {noCamera ? <Text variant="body">{t('barcode.manual.noCamera')}</Text> : null}
      <TextField
        label={noCamera ? t('barcode.manual.labelAlone') : t('barcode.manual.label')}
        placeholder={t('barcode.manual.placeholder')}
        value={value}
        onChangeText={(v) => {
          setValue(v);
          setInvalid(false);
        }}
        inputMode="numeric"
        keyboardType="number-pad"
        autoComplete="off"
        autoCorrect={false}
        maxLength={18}
        returnKeyType="search"
        onSubmitEditing={submit}
        error={invalid}
        message={invalid ? t('barcode.manual.invalid') : undefined}
      />
      <Button title={t('barcode.manual.submit')} variant="tinted" size="medium" disabled={!value.trim()} onPress={submit} />
    </View>
  );
}

/** Quét mã vạch (NUT-07): camera → barcode_products (open food DB cache, no AI) → servings → save. */
export default function BarcodeScreen() {
  const { t } = useTranslation(['nutrition', 'common', 'today']);
  const router = useRouter();
  const goBack = useGoBack();
  const { colors } = useTheme();
  const f = useFormat();
  const { user } = useAuth();
  const params = useLocalSearchParams<{ slot?: string; date?: string }>();
  // Past day from "Ghi bù" (null = today): saved with the meal, shown under the title.
  const logDate = useLogDate(params.date);
  const dayLabel = useLogDayLabel(logDate);
  const slot = defaultLogSlot(params.slot, logDate, localNowMin());
  const [permission, requestPermission] = useCameraPermissions();
  const decoderReady = useBarcodeDecoderReady();
  const [code, setCode] = useState<string | null>(null);
  /** Web only: no camera API (insecure context) or the camera failed to start (none, blocked). */
  const [cameraFailed, setCameraFailed] = useState(() => IS_WEB && !webCameraSupported());
  const [servings, setServings] = useState(1);
  const product = useBarcodeProduct(code);
  const lookingUp = !!code && product.isLoading;
  const fade = useWasLoading(lookingUp);
  const save = useSaveMeal();
  const meal = t(`nutrition:mealsLower.${slot}`);

  const onScanned = (r: BarcodeScanningResult) => {
    if (code || !r.data) return;
    haptics.success();
    setCode(r.data);
  };

  const p = product.data;
  const grams = (p?.serving_g ?? 100) * servings;
  const n = p ? barcodeNutrients(p, grams) : null;

  const onSave = () => {
    if (!p || !n) return;
    save.mutate(
      {
        slot,
        source: 'barcode',
        date: logDate,
        items: [
          {
            name: [p.brand, p.name].filter(Boolean).join(' ').slice(0, 120) || p.name,
            portionText: t('nutrition:grams', { g: f.num(grams) }),
            nutrients: n,
            final: n,
            extras: barcodeExtras(p, grams),
            finalExtras: barcodeExtras(p, grams),
            confidence: null,
            barcode: p.barcode,
            clarifications: [],
            quantity: 1,
          },
        ],
      },
      {
        onSuccess: () => {
          haptics.success();
          goBack();
        },
        onError: () => haptics.error(),
      },
    );
  };

  const nutrientRows = n
    ? [
        { k: t('nutrition:kcal'), v: f.num(n.kcal) },
        { k: t('today:macros.protein'), v: t('nutrition:grams', { g: f.num(n.protein_g, 1) }) },
        { k: t('today:macros.carb'), v: t('nutrition:grams', { g: f.num(n.carb_g, 1) }) },
        { k: t('today:macros.fat'), v: t('nutrition:grams', { g: f.num(n.fat_g, 1) }) },
        { k: t('today:macros.sugar'), v: t('nutrition:grams', { g: f.num(n.sugar_g, 1) }) },
      ]
    : [];

  return (
    <>
      <BackHeader />
      <Screen title={t('nutrition:barcode.title')}>
        {dayLabel ? (
          <Text variant="footnote" color="secondary">
            {dayLabel}
          </Text>
        ) : null}
        {cameraFailed ? null : !permission ? (
          // Web: the permission read can fail for good (no navigator.permissions), so no endless pulse there.
          code || Platform.OS === 'web' ? null : <CameraSkeleton />
        ) : !permission.granted ? (
          <Card style={{ gap: spacing.md }}>
            <Text variant="body">{t('nutrition:barcode.permission')}</Text>
            <Button title={t('nutrition:barcode.grant')} size="medium" onPress={() => void requestPermission()} />
          </Card>
        ) : code ? null : !decoderReady ? (
          <CameraSkeleton />
        ) : (
          <View style={[styles.camera, { backgroundColor: colors.surfaceNested }]}>
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: [...BARCODE_TYPES] }}
              onBarcodeScanned={onScanned}
              onMountError={IS_WEB ? () => setCameraFailed(true) : undefined}
            />
            <View pointerEvents="none" style={[styles.frame, { borderColor: colors.tint }]} />
            <Text variant="subheadline" weight="600" color="#FFFFFF" style={styles.hint}>
              {t('nutrition:barcode.hint')}
            </Text>
          </View>
        )}

        {IS_WEB && !code ? <ManualBarcodeEntry noCamera={cameraFailed} onSubmit={setCode} /> : null}

        {lookingUp ? <ProductSkeleton /> : null}

        {code && !product.isLoading && !p ? (
          <Card style={{ gap: spacing.md }}>
            <Text variant="body">{product.isError ? t('common:errors.generic') : t('nutrition:barcode.notFound')}</Text>
            <View style={styles.row}>
              <Button title={t('nutrition:barcode.scanAgain')} variant="gray" size="medium" onPress={() => setCode(null)} />
              <Button
                title={t('nutrition:barcode.describe')}
                variant="tinted"
                size="medium"
                onPress={() => router.replace({ pathname: '/food/text', params: withLogDate({ slot }, logDate) })}
              />
            </View>
          </Card>
        ) : null}

        {p && n ? (
          <Reveal fade={fade} style={styles.stack}>
            <View style={{ gap: spacing.xs }}>
              <Text variant="title">{p.name}</Text>
              <Text variant="footnote" color="secondary">
                {[p.brand, t('nutrition:barcode.servingMeta', { grams: f.num(p.serving_g ?? 100) })].filter(Boolean).join(' · ')}
              </Text>
            </View>
            <GroupedList>
              {nutrientRows.map((r) => (
                <ListRow key={r.k} title={r.k} value={r.v} />
              ))}
            </GroupedList>
            <GroupedList>
              <ListRow
                title={t('nutrition:barcode.servings')}
                trailing={
                  <Stepper
                    value={servings}
                    onChange={setServings}
                    min={0.5}
                    max={5}
                    step={0.5}
                    format={(v) => f.num(v, 1)}
                    accessibilityLabel={t('nutrition:barcode.servings')}
                    decrementLabel={t('common:actions.decrease')}
                    incrementLabel={t('common:actions.increase')}
                  />
                }
              />
            </GroupedList>
            <Button
              title={t('nutrition:barcode.add', { meal })}
              loading={save.isPending}
              disabled={!user}
              onPress={onSave}
            />
            {save.isError ? (
              <Text variant="footnote" color="destructive">
                {t('nutrition:confirm.saveError')}
              </Text>
            ) : null}
            <Button title={t('nutrition:barcode.scanAgain')} variant="plain" size="medium" onPress={() => setCode(null)} />
          </Reveal>
        ) : null}

        <Text variant="caption" color="tertiary" align="center">
          {t('nutrition:barcode.source')}
        </Text>
      </Screen>
    </>
  );
}

/** Holds the camera's place while the permission is read / the web scanner is set up. */
function CameraSkeleton() {
  return (
    <SkeletonGroup>
      <Skeleton height={CAMERA_H} radius={radii.group} />
    </SkeletonGroup>
  );
}

/** Product lookup: the product view's shape (static row labels real) under the "looking up" line. */
function ProductSkeleton() {
  const { t } = useTranslation(['nutrition', 'today']);
  const labels = [
    t('nutrition:kcal'),
    t('today:macros.protein'),
    t('today:macros.carb'),
    t('today:macros.fat'),
    t('today:macros.sugar'),
  ];
  return (
    <SkeletonGroup style={styles.stack}>
      <View style={{ gap: spacing.xs }}>
        <SkeletonText variant="title" width="65%" />
        <Text variant="footnote" color="secondary">
          {t('nutrition:barcode.looking')}
        </Text>
      </View>
      <GroupedList>
        {labels.map((label) => (
          <ListRow key={label} title={label} trailing={<SkeletonText variant="subheadline" width={52} />} />
        ))}
      </GroupedList>
      <GroupedList>
        <ListRow
          title={t('nutrition:barcode.servings')}
          trailing={<Skeleton width={160} height={MIN_TOUCH} radius={radii.pill} />}
        />
      </GroupedList>
      <Skeleton height={56} radius={radii.pill} />
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SCREEN_GAP },
  camera: { height: CAMERA_H, borderRadius: radii.group, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  frame: { width: '78%', height: 120, borderWidth: 3, borderRadius: radii.inner },
  hint: { position: 'absolute', bottom: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flexWrap: 'wrap' },
});
