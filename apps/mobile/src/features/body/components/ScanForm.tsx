import { health, time } from '@aurafit/core';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { REPORT_EDGE, readReport } from '@/features/ai/device';
import { ThemedSwitch } from '@/features/appearance/components';
import { compressMealPhoto, pickMealPhoto } from '@/features/nutrition/draft';
import { Button, Chip, SegmentedControl, SymbolIcon, Text, dialog, radii, spacing, typography, useTheme } from '@/ui';

import {
  DEVICES,
  DEVICE_KEYS,
  MEALS,
  MORE_KEYS,
  PLACE_MAX,
  REGIONS,
  TRAININGS,
  deviceLabel,
  deviceOf,
  knownPlaces,
  readForm,
  seriesOf,
  waterUnit,
  type BodyForm,
  type BodyScan,
  type DeviceKey,
  type FormReading,
  type MoreKey,
} from '../model';
import type { BodyFormat } from '../useBodyFormat';

import { DisclosureRow, Group, GroupRow } from './bits';
import { DateSheet, TimeSheet } from './WhenSheet';

/** Reading a photo runs in the browser (`features/ai/device`); the photo never leaves the phone. */
const CREATINE = ['yes', 'no', 'unknown'] as const;
const CAN_READ_PHOTO = Platform.OS === 'web';

export function ScanForm({
  form,
  setForm,
  today,
  others,
  linkWeight,
  setLinkWeight,
  nearWeighIn,
  fmt,
}: {
  form: BodyForm;
  setForm: (next: BodyForm | ((now: BodyForm) => BodyForm)) => void;
  today: time.LocalDate;
  /** Every other report, oldest first (not the one being edited). */
  others: readonly BodyScan[];
  linkWeight: boolean;
  setLinkWeight: (on: boolean) => void;
  /** Another weigh-in is near this date, so the switch starts off. */
  nearWeighIn: boolean;
  fmt: BodyFormat;
}) {
  const { t } = fmt;
  const { colors } = useTheme();
  const reading = readForm(form);
  /** Numbers the user confirmed as printed, although they look wrong. */
  const [confirmed, setConfirmed] = useState<ReadonlySet<string>>(new Set());
  const [full, setFull] = useState(
    () => MORE_KEYS.some((k) => form.more[k] !== '') || REGIONS.some((r) => form.segments[r].muscleKg !== '' || form.segments[r].fatKg !== ''),
  );
  const [picker, setPicker] = useState<'date' | 'time' | null>(null);
  const [photo, setPhoto] = useState<'idle' | 'busy' | 'done' | 'unclear' | 'failed'>('idle');
  /** Main numbers the photo did not give for sure. */
  const [unread, setUnread] = useState<health.BodyMainKey[]>([]);

  const device = deviceOf(form);
  const places = knownPlaces(others, form.place).slice(0, 4);
  const paperOf: DeviceKey = form.device;
  const previous = [...others].reverse().find((s) => seriesOf(s) === seriesOf(device) && s.date <= form.date) ?? null;
  const odd = confirmed.has('muscleKg') ? null : health.oddMuscle(reading.main.muscleKg, previous?.main.muscleKg ?? null);

  const missing = unread.filter((k) => form.main[k] === '');

  const setMain = (key: health.BodyMainKey, text: string) => {
    setConfirmed(new Set([...confirmed].filter((k) => k !== key)));
    setForm({ ...form, main: { ...form.main, [key]: text } });
  };

  const readPhoto = async () => {
    const from = await dialog.choose({
      title: t('photo.title'),
      options: [
        { label: t('photo.camera'), value: 'camera' as const },
        { label: t('photo.library'), value: 'library' as const },
      ],
      cancelLabel: t('form.cancel'),
    });
    if (!from) return;
    try {
      const picked = await pickMealPhoto(from);
      if (!picked) return;
      if ('error' in picked) return setPhoto('failed');
      setPhoto('busy');
      const uri = await compressMealPhoto(picked.uri, REPORT_EDGE);
      try {
        const found = await readReport(uri);
        // What the user typed, before or while reading, is never replaced.
        setForm((now) => {
          const main = { ...now.main };
          for (const k of health.BODY_MAIN_KEYS) if (main[k] === '' && found[k] !== null) main[k] = fmt.num(found[k], 2);
          return { ...now, method: 'photo', main };
        });
        setUnread(health.BODY_MAIN_KEYS.filter((k) => found[k] === null));
        setPhoto('done');
      } finally {
        if (uri.startsWith('blob:')) URL.revokeObjectURL(uri);
      }
    } catch (e) {
      setPhoto(e instanceof Error && e.message === 'unclear' ? 'unclear' : 'failed');
    }
  };

  return (
    <>
      {CAN_READ_PHOTO ? (
        <View style={{ gap: spacing.sm }}>
          <Button
            title={t(photo === 'busy' ? 'photo.busy' : 'photo.button')}
            symbol="camera"
            variant="tinted"
            loading={photo === 'busy'}
            onPress={() => void readPhoto()}
          />
          <Text
            variant="footnote"
            color={photo === 'unclear' || photo === 'failed' || (photo === 'done' && missing.length > 0) ? 'warning' : 'secondary'}
            style={styles.caption}
            accessibilityLiveRegion="polite">
            {photo === 'done' && missing.length > 0
              ? t('photo.partial', { names: missing.map((k) => t(`metric.${k}`)).join(', ') })
              : t(photo === 'done' ? 'photo.done' : photo === 'unclear' ? 'photo.unclear' : photo === 'failed' ? 'photo.failed' : 'photo.hint')}
          </Text>
        </View>
      ) : null}

      <View style={{ gap: spacing.sm }}>
        <Text variant="footnote" color="secondary" style={styles.caption} accessibilityRole="header">
          {t('form.device')}
        </Text>
        <View style={styles.chips}>
          {DEVICE_KEYS.map((k) => (
            <Chip
              key={k}
              label={k === 'other' ? t('form.other') : deviceLabel(DEVICES[k])}
              selected={form.device === k}
              onPress={() => setForm({ ...form, device: k })}
            />
          ))}
        </View>
        {form.device === 'other' ? (
          <View style={styles.pair}>
            {(['brand', 'model'] as const).map((k) => (
              <TextInput
                key={k}
                value={form[k]}
                onChangeText={(v) => setForm({ ...form, [k]: v })}
                maxLength={40}
                placeholder={t(`form.${k}Hint`)}
                placeholderTextColor={colors.tertiaryLabel}
                accessibilityLabel={t(`form.${k}`)}
                style={[typography.body, styles.text, { backgroundColor: colors.surface, color: colors.label }]}
              />
            ))}
          </View>
        ) : null}
      </View>

      <Group header={t('form.when')} footer={t('form.whenHint')}>
        <PickRow first label={t('form.date')} value={fmt.dayDate(form.date)} onPress={() => setPicker('date')} />
        <PickRow label={t('form.time')} value={time.formatTimeOfDay(form.minutes)} onPress={() => setPicker('time')} />
        <GroupRow column>
          <View style={styles.field}>
            <View style={styles.flex}>
              <Text>{t('place.label')}</Text>
              <Text variant="footnote" color="secondary">
                {t('place.hint')}
              </Text>
            </View>
            <TextInput
              value={form.place}
              onChangeText={(place) => setForm({ ...form, place })}
              maxLength={PLACE_MAX}
              placeholder={t('place.example')}
              placeholderTextColor={colors.tertiaryLabel}
              accessibilityLabel={t('place.label')}
              style={[typography.body, styles.input, styles.place, { backgroundColor: colors.fill, color: colors.label }]}
            />
          </View>
          {places.length > 0 ? (
            <View style={styles.chips} accessibilityLabel={t('place.known')}>
              {places.map((place) => (
                <Chip key={place} label={place} selected={false} onPress={() => setForm({ ...form, place })} />
              ))}
            </View>
          ) : null}
        </GroupRow>
        <GroupRow column>
          <NumberField
            label={t('height.label')}
            hint={t('height.hint')}
            unit={t('unit.waistCm')}
            value={form.height}
            placeholder={t('dash')}
            tone={reading.invalid.has('height') ? colors.destructive : null}
            onChange={(height) => setForm({ ...form, height })}
          />
          {reading.invalid.has('height') ? (
            <Text variant="footnote" color="destructive">
              {t('check.invalid')}
            </Text>
          ) : null}
        </GroupRow>
      </Group>

      <View style={{ gap: spacing.sm }}>
        <Group header={t('form.main')}>
          {health.BODY_MAIN_KEYS.map((key, i) => {
            const calculated = reading.calculated.includes(key);
            const unit = fmt.unit(key);
            const bad = reading.check.state === 'one' && reading.check.key === key && !confirmed.has(key) ? reading.check.expected : null;
            const invalid = reading.invalid.has(key);
            const isOdd = key === 'muscleKg' && odd !== null;
            const tone = invalid || bad !== null ? colors.destructive : isOdd ? colors.warning : null;
            const message = invalid
              ? t('check.invalid')
              : bad !== null
                ? t(`check.${key as Exclude<health.BodyMainKey, 'muscleKg'>}`, {
                    n: fmt.one(key === 'weightKg' ? (reading.main.fatKg ?? 0) + (reading.main.leanKg ?? 0) : bad),
                  })
                : isOdd
                  ? t('check.odd', { n: fmt.one(odd!), date: fmt.dm(previous!.date), old: fmt.one(previous!.main.muscleKg!) })
                  : null;
            return (
              <GroupRow key={key} first={i === 0} column>
                <NumberField
                  label={t(`metric.${key}`)}
                  hint={calculated ? t('form.calculated') : t(`paper.${paperOf}.${key}`)}
                  unit={unit}
                  value={form.main[key]}
                  placeholder={calculated && reading.main[key] !== null ? fmt.one(reading.main[key]) : t('dash')}
                  tone={tone}
                  onChange={(v) => setMain(key, v)}
                />
                {message && tone ? (
                  <View style={{ gap: 6 }} accessibilityRole="alert">
                    <Text variant="footnote" color={tone}>
                      {message}
                    </Text>
                    {invalid ? null : (
                      <View style={styles.fixes}>
                        <Button
                          size="medium"
                          variant="gray"
                          title={bad !== null ? t('check.use', { n: fmt.one(bad), unit }) : t('check.retype')}
                          onPress={() => setMain(key, bad !== null ? fmt.one(bad) : '')}
                        />
                        <Button
                          size="medium"
                          variant="plain"
                          title={t(bad !== null ? 'check.printed' : 'check.right')}
                          onPress={() => setConfirmed(new Set([...confirmed, key]))}
                        />
                      </View>
                    )}
                  </View>
                ) : null}
              </GroupRow>
            );
          })}
        </Group>
        <CheckLine reading={reading} confirmed={confirmed} odd={odd !== null} fmt={fmt} />
      </View>

      <Group>
        <DisclosureRow title={t('form.full')} hint={t('form.fullHint')} open={full} onToggle={() => setFull(!full)} />
        {full ? (
          <>
            {MORE_KEYS.map((key) => (
              <GroupRow key={key} column>
                <NumberField
                  label={t(`more.${key}`)}
                  hint={key === 'softLeanKg' && form.device === 'inbody' ? t('morePaper.softLeanInbody') : t(`morePaper.${key}`)}
                  unit={moreUnit(key, device.brand, fmt)}
                  value={form.more[key]}
                  placeholder={t('dash')}
                  tone={reading.invalid.has(key) ? colors.destructive : null}
                  onChange={(v) => setForm({ ...form, more: { ...form.more, [key]: v } })}
                />
                {reading.invalid.has(key) ? (
                  <Text variant="footnote" color="destructive">
                    {t('check.invalid')}
                  </Text>
                ) : null}
              </GroupRow>
            ))}
            {reading.extraIssues.length > 0 ? (
              <GroupRow column>
                {reading.extraIssues.map((issue) => (
                  <Text key={issue} variant="footnote" color="warning">
                    {t(`check.${issue}`)}
                  </Text>
                ))}
              </GroupRow>
            ) : null}
            <GroupRow column>
              <View style={styles.regionRow}>
                <Text weight="600" style={styles.flex}>
                  {t('regions.title')}
                </Text>
                <Text variant="footnote" color="secondary" align="right" style={styles.regionField}>
                  {t('form.regionMuscle')}
                </Text>
                <Text variant="footnote" color="secondary" align="right" style={styles.regionField}>
                  {t('form.regionFat')}
                </Text>
              </View>
              {REGIONS.map((r) => (
                <View key={r} style={styles.regionRow}>
                  <Text style={styles.flex}>{t(`region.${r}`)}</Text>
                  {(['muscleKg', 'fatKg'] as const).map((k) => (
                    <TextInput
                      key={k}
                      value={form.segments[r][k]}
                      onChangeText={(v) => setForm({ ...form, segments: { ...form.segments, [r]: { ...form.segments[r], [k]: v } } })}
                      keyboardType="decimal-pad"
                      maxLength={6}
                      selectTextOnFocus
                      placeholder={t('dash')}
                      placeholderTextColor={colors.tertiaryLabel}
                      accessibilityLabel={`${t(k === 'muscleKg' ? 'form.regionMuscle' : 'form.regionFat')}, ${t(`region.${r}`)}`}
                      style={[
                        typography.body,
                        styles.input,
                        styles.regionField,
                        { backgroundColor: colors.fill, color: colors.label },
                        reading.invalid.has(`${r}.${k}`) ? { borderColor: colors.destructive } : null,
                      ]}
                    />
                  ))}
                </View>
              ))}
            </GroupRow>
          </>
        ) : null}
      </Group>

      <Group header={t('conditions.title')} footer={t('conditions.hint')}>
        <GroupRow first column>
          <Text>{t('conditions.meal')}</Text>
          <SegmentedControl
            accessibilityLabel={t('conditions.meal')}
            options={MEALS.map((m) => ({ value: m, label: t(`conditions.meals.${m}`) }))}
            // Nothing is preselected: an answer nobody gave must not count as a condition.
            value={form.conditions.meal as (typeof MEALS)[number]}
            onChange={(meal) => setForm({ ...form, conditions: { ...form.conditions, meal } })}
          />
        </GroupRow>
        <GroupRow column>
          <Text>{t('conditions.training')}</Text>
          <SegmentedControl
            accessibilityLabel={t('conditions.training')}
            options={TRAININGS.map((m) => ({ value: m, label: t(`conditions.trainings.${m}`) }))}
            value={form.conditions.training as (typeof TRAININGS)[number]}
            onChange={(training) => setForm({ ...form, conditions: { ...form.conditions, training } })}
          />
        </GroupRow>
        <GroupRow column>
          <Text>{t('conditions.creatine')}</Text>
          <SegmentedControl
            accessibilityLabel={t('conditions.creatine')}
            options={CREATINE.map((c) => ({ value: c, label: t(`conditions.creatineChoice.${c}`) }))}
            value={form.conditions.creatine === null ? 'unknown' : form.conditions.creatine ? 'yes' : 'no'}
            onChange={(c) => setForm({ ...form, conditions: { ...form.conditions, creatine: c === 'unknown' ? null : c === 'yes' } })}
          />
        </GroupRow>
      </Group>

      <Group>
        <GroupRow first>
          <View style={styles.flex}>
            <Text>{t('weight.title')}</Text>
            <Text variant="footnote" color="secondary">
              {linkWeight
                ? reading.main.weightKg === null
                  ? t('weight.onEmpty')
                  : t('weight.on', { n: fmt.one(reading.main.weightKg), date: fmt.dm(form.date) })
                : t(nearWeighIn ? 'weight.offNear' : 'weight.off')}
            </Text>
          </View>
          <ThemedSwitch value={linkWeight} accessibilityLabel={t('weight.title')} onValueChange={setLinkWeight} />
        </GroupRow>
      </Group>

      <DateSheet
        visible={picker === 'date'}
        value={form.date}
        today={today}
        onChange={(date) => setForm({ ...form, date })}
        onClose={() => setPicker(null)}
        fmt={fmt}
      />
      <TimeSheet
        visible={picker === 'time'}
        value={form.minutes}
        onChange={(minutes) => setForm({ ...form, minutes })}
        onClose={() => setPicker(null)}
        fmt={fmt}
      />
    </>
  );
}

export function moreUnit(key: MoreKey, brand: string, fmt: BodyFormat): string {
  if (key === 'waistHipRatio' || key === 'score') return '';
  return key === 'waterKg' ? waterUnit(brand) : fmt.t(`moreUnit.${key}`);
}

/** One line under the main numbers: do they add up? */
function CheckLine({ reading, confirmed, odd, fmt }: { reading: FormReading; confirmed: ReadonlySet<string>; odd: boolean; fmt: BodyFormat }) {
  const { t } = fmt;
  const { check, calculated } = reading;
  const open = (check.state === 'one' && !confirmed.has(check.key) ? 1 : 0) + (odd ? 1 : 0);
  if (reading.invalid.size > 0) return null;
  if (check.state === 'incomplete' && !odd) return null;
  const good = open === 0 && check.state === 'ok';
  const text =
    check.state === 'many'
      ? t('check.many')
      : open > 0
        ? t('check.open', { count: open })
        : check.state === 'one'
          ? t('check.kept')
          : calculated.length > 0
            ? t('check.okCalculated', { count: calculated.length })
            : t('check.ok');
  return (
    <View style={[styles.check, styles.caption]} accessibilityLiveRegion="polite">
      <SymbolIcon name={good ? 'checkmark' : 'info.circle'} size={14} color={good ? 'tint' : check.state === 'many' ? 'destructive' : 'secondary'} />
      <Text variant="footnote" color={good ? 'tint' : check.state === 'many' ? 'destructive' : 'secondary'} style={styles.flex}>
        {text}
      </Text>
    </View>
  );
}

function PickRow({ first, label, value, onPress }: { first?: boolean; label: string; value: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <GroupRow first={first}>
      <Text style={styles.flex}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${value}`}
        onPress={onPress}
        style={[styles.pick, { backgroundColor: colors.fill }]}>
        <Text weight="600" style={styles.tabular}>
          {value}
        </Text>
      </Pressable>
    </GroupRow>
  );
}

function NumberField({
  label,
  hint,
  unit,
  value,
  placeholder,
  tone,
  onChange,
}: {
  label: string;
  hint: string;
  unit: string;
  value: string;
  placeholder: string;
  tone: string | null;
  onChange: (text: string) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.field}>
      <View style={styles.flex}>
        <Text>{label}</Text>
        <Text variant="footnote" color="secondary">
          {hint}
        </Text>
      </View>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType="decimal-pad"
        maxLength={7}
        selectTextOnFocus
        placeholder={placeholder}
        placeholderTextColor={colors.tertiaryLabel}
        accessibilityLabel={unit ? `${label}, ${unit}` : label}
        style={[
          typography.title,
          styles.input,
          styles.number,
          { backgroundColor: colors.fill, color: colors.label },
          tone ? { borderColor: tone } : null,
        ]}
      />
      <Text variant="footnote" color="secondary" style={styles.unit}>
        {unit}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  caption: { paddingHorizontal: spacing.lg },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  pair: { flexDirection: 'row', gap: 10 },
  text: { flex: 1, minWidth: 0, height: 50, borderRadius: 14, paddingHorizontal: 14 },
  flex: { flex: 1, minWidth: 0 },
  fixes: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  field: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  input: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: 'transparent',
    paddingVertical: 0,
    paddingHorizontal: 10,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  place: { width: 172, textAlign: 'left' },
  number: { width: 92, fontSize: 19, lineHeight: 24, fontWeight: '600' },
  unit: { width: 28 },
  regionRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  regionField: { width: 80 },
  check: { flexDirection: 'row', gap: 6, alignItems: 'flex-start' },
  pick: { minHeight: 44, borderRadius: radii.inner, paddingHorizontal: spacing.md, justifyContent: 'center' },
  tabular: { fontVariant: ['tabular-nums'] },
});
