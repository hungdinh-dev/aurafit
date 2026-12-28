import { health, nutrition, time } from '@aurafit/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { localToday } from '@/features/coach/lib/clock';
import { useFormat } from '@/features/coach/lib/format';
import { MeasureHistory, ToneLine } from '@/features/health/components/MeasureParts';
import { useAddMeasure, useDeleteMeasure, useExtrasItems, useMeasureSamples } from '@/features/health/tracking';
import { useMyProfile } from '@/features/profile/api';
import { useAuth } from '@/lib/auth';
import { useUnsavedChangesGuard } from '@/lib/useUnsavedChangesGuard';
import { sfx } from '@/lib/sfx';
import { Button, Card, Chip, Screen, SegmentedControl, Text, TextField, haptics, spacing } from '@/ui';

type Tab = 'bp' | 'waist' | 'labs';

const parseNum = (s: string): number | null => {
  const v = Number(s.trim().replace(',', '.'));
  return s.trim() && Number.isFinite(v) ? v : null;
};

/** Huyết áp, vòng eo, xét nghiệm máu (GĐ3 of health tracking v2). Orientation only, not a diagnosis. */
export default function MeasuresScreen() {
  const { t } = useTranslation(['health', 'common']);
  const [tab, setTab] = useState<Tab>('bp');
  return (
    <>
      <BackHeader />
      <Screen title={t('health:measures.title')}>
        <SegmentedControl
          accessibilityLabel={t('health:measures.title')}
          value={tab}
          onChange={setTab}
          options={[
            { value: 'bp', label: t('health:measures.tabs.bp') },
            { value: 'waist', label: t('health:measures.tabs.waist') },
            { value: 'labs', label: t('health:measures.tabs.labs') },
          ]}
        />
        <Text variant="footnote" color="secondary">
          {t('health:measures.disclaimer')}
        </Text>
        {tab === 'bp' ? <BloodPressure /> : tab === 'waist' ? <Waist /> : <Labs />}
      </Screen>
    </>
  );
}

// ---------------------------------------------------------------------------------------------

function useSaveFeedback() {
  const { t } = useTranslation('health');
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  // What is wrong with one input, shown at that input (`message` is for the save itself).
  const [invalid, setInvalid] = useState<{ field: string; text: string } | null>(null);
  return {
    message,
    /** `error` + `message` of the TextField named `field`. */
    field: (field: string) =>
      invalid?.field === field ? { error: true, message: invalid.text } : { error: false, message: undefined },
    reject: (field: string, text: string) => {
      haptics.error();
      setMessage(null);
      setInvalid({ field, text });
    },
    ok: () => {
      haptics.success();
      sfx.play('pop');
      setInvalid(null);
      setMessage({ text: t('measures.saved'), error: false });
    },
    fail: () => {
      haptics.error();
      setMessage({ text: t('measures.saveError'), error: true });
    },
    clear: () => {
      setMessage(null);
      setInvalid(null);
    },
  };
}

function Feedback({ message }: { message: { text: string; error: boolean } | null }) {
  if (!message) return null;
  return (
    <Text variant="footnote" color={message.error ? 'destructive' : 'tint'} accessibilityLiveRegion="polite">
      {message.text}
    </Text>
  );
}

function BloodPressure() {
  const { t } = useTranslation(['health', 'common']);
  const f = useFormat();
  const { user } = useAuth();
  const today = localToday();
  const samples = useMeasureSamples('blood_pressure', time.addDays(today, -365));
  const add = useAddMeasure();
  const remove = useDeleteMeasure();
  const fb = useSaveFeedback();
  const [sys, setSys] = useState('');
  const [dia, setDia] = useState('');
  const [pulse, setPulse] = useState('');
  useUnsavedChangesGuard(!!(sys.trim() || dia.trim() || pulse.trim()));

  const readings = (samples.data ?? []).flatMap((s) => {
    const m = health.parseBpMetadata(s.metadata);
    return m ? [{ sample: s, systolic: s.value, diastolic: m.diastolic, pulse: m.pulse ?? null }] : [];
  });
  const latest = readings[0];
  const week = health.averageBp(
    readings
      .filter((r) => time.compareDates(r.sample.local_date, time.addDays(today, -6)) >= 0)
      .map((r) => ({ systolic: r.systolic, diastolic: r.diastolic, local_date: r.sample.local_date })),
  );

  const onSave = () => {
    const s = parseNum(sys);
    const d = parseNum(dia);
    const p = parseNum(pulse);
    if (s == null || d == null || !health.isPlausibleBp(s, d)) {
      fb.reject('bp', t('health:measures.bp.invalid'));
      return;
    }
    if (p != null && (p < 25 || p > 250)) {
      fb.reject('pulse', t('health:measures.bp.pulseInvalid'));
      return;
    }
    fb.clear();
    add.mutate(
      { type: 'blood_pressure', unit: 'mmHg', value: Math.round(s), metadata: health.bpMetadata({ diastolic: d, pulse: p }) },
      {
        onSuccess: () => {
          fb.ok();
          setSys('');
          setDia('');
          setPulse('');
        },
        onError: () => fb.fail(),
      },
    );
  };

  const latestCat = latest ? health.bpCategory(latest.systolic, latest.diastolic) : null;
  const bpError = fb.field('bp');
  /** Typing clears the red state. */
  const typed = (set: (v: string) => void) => (v: string) => {
    fb.clear();
    set(v);
  };

  return (
    <>
      <Card style={styles.stack}>
        <View style={styles.row}>
          <View style={styles.flex}>
            <TextField
              label={t('health:measures.bp.systolic')}
              placeholder={t('health:measures.bp.systolicHint')}
              value={sys}
              onChangeText={typed(setSys)}
              keyboardType="number-pad"
              maxLength={3}
              numeric
              error={bpError.error}
            />
          </View>
          <View style={styles.flex}>
            <TextField
              label={t('health:measures.bp.diastolic')}
              placeholder={t('health:measures.bp.diastolicHint')}
              value={dia}
              onChangeText={typed(setDia)}
              keyboardType="number-pad"
              maxLength={3}
              numeric
              error={bpError.error}
            />
          </View>
        </View>
        {/* One message for the pair, right under it. */}
        {bpError.message ? (
          <Text variant="footnote" color="destructive" role="alert" style={styles.caption}>
            {bpError.message}
          </Text>
        ) : null}
        <TextField
          label={t('health:measures.bp.pulse')}
          placeholder={t('health:measures.bp.pulseHint')}
          value={pulse}
          onChangeText={typed(setPulse)}
          keyboardType="number-pad"
          maxLength={3}
          {...fb.field('pulse')}
        />
        <Feedback message={fb.message} />
        <Button title={t('health:measures.save')} onPress={onSave} loading={add.isPending} disabled={!user} />
      </Card>

      {latest && latestCat ? (
        <Card style={styles.stack}>
          <Text variant="metric">
            {t('health:measures.bp.value', { sys: f.num(latest.systolic), dia: f.num(latest.diastolic) })}
          </Text>
          <ToneLine tone={health.bpTone(latestCat)} text={t(`health:measures.bp.cat.${latestCat}`)} />
          {week ? (
            <Text variant="subheadline" color="secondary">
              {t('health:measures.bp.avg7', { sys: f.num(week.systolic), dia: f.num(week.diastolic), count: week.count })}
            </Text>
          ) : null}
          <Text variant="caption" color="secondary">
            {t('health:measures.bp.basis')}
          </Text>
        </Card>
      ) : null}

      <MeasureHistory
        loading={!!user && samples.isPending}
        items={readings.map((r) => {
          const cat = health.bpCategory(r.systolic, r.diastolic);
          const value = t('health:measures.bp.value', { sys: f.num(r.systolic), dia: f.num(r.diastolic) });
          return {
            id: r.sample.id,
            date: r.sample.local_date,
            title: value,
            subtitle: [
              t(`health:measures.bp.cat.${cat}`),
              r.pulse != null ? t('health:measures.bp.pulseValue', { pulse: f.num(r.pulse) }) : null,
            ]
              .filter(Boolean)
              .join(' · '),
            value,
          };
        })}
        onDelete={(id) => remove.mutate(id, { onError: () => haptics.error() })}
      />
    </>
  );
}

function Waist() {
  const { t } = useTranslation(['health', 'common']);
  const f = useFormat();
  const { user } = useAuth();
  const profile = useMyProfile();
  const today = localToday();
  const samples = useMeasureSamples('waist', time.addDays(today, -730));
  const add = useAddMeasure();
  const remove = useDeleteMeasure();
  const fb = useSaveFeedback();
  const [cm, setCm] = useState('');
  useUnsavedChangesGuard(cm.trim().length > 0);

  const sex = profile.data?.sex === 'male' || profile.data?.sex === 'female' ? profile.data.sex : null;
  const height = profile.data?.height_cm != null ? Number(profile.data.height_cm) : null;
  const latest = samples.data?.[0];

  const onSave = () => {
    const v = parseNum(cm);
    if (v == null || v < health.WAIST_INPUT_RANGE.min || v > health.WAIST_INPUT_RANGE.max) {
      fb.reject('waist', t('health:measures.waist.invalid'));
      return;
    }
    fb.clear();
    add.mutate(
      { type: 'waist', unit: 'cm', value: Math.round(v * 10) / 10, metadata: {} },
      {
        onSuccess: () => {
          fb.ok();
          setCm('');
        },
        onError: () => fb.fail(),
      },
    );
  };

  const status = latest ? health.waistStatus(latest.value, sex) : null;
  const ratio = latest ? health.waistToHeight(latest.value, height) : null;

  return (
    <>
      <Card style={styles.stack}>
        <TextField
          label={t('health:measures.waist.input')}
          placeholder={t('health:measures.waist.inputHint')}
          value={cm}
          onChangeText={(v) => {
            fb.clear();
            setCm(v);
          }}
          keyboardType="decimal-pad"
          maxLength={5}
          numeric
          {...fb.field('waist')}
        />
        <Feedback message={fb.message} />
        <Button title={t('health:measures.save')} onPress={onSave} loading={add.isPending} disabled={!user} />
      </Card>

      {latest ? (
        <Card style={styles.stack}>
          <Text variant="metric">{t('health:measures.waist.value', { cm: f.num(latest.value, 1) })}</Text>
          {status && sex ? (
            <ToneLine
              tone={status === 'above' ? 'warn' : 'good'}
              text={t(`health:measures.waist.${status}`, { cutoff: health.WAIST_CUTOFF_CM[sex] })}
            />
          ) : (
            <Text variant="subheadline" color="secondary">
              {t('health:measures.waist.noSex')}
            </Text>
          )}
          {ratio != null ? (
            <Text variant="subheadline" color="secondary">
              {t('health:measures.waist.ratio', { ratio: f.num(ratio, 2) })}
            </Text>
          ) : null}
          <Text variant="caption" color="secondary">
            {t('health:measures.waist.basis')}
          </Text>
        </Card>
      ) : null}

      <MeasureHistory
        loading={!!user && samples.isPending}
        items={(samples.data ?? []).map((s) => {
          const value = t('health:measures.waist.value', { cm: f.num(s.value, 1) });
          return { id: s.id, date: s.local_date, title: value, value };
        })}
        onDelete={(id) => remove.mutate(id, { onError: () => haptics.error() })}
      />
    </>
  );
}

const LIPIDS: readonly health.LabTest[] = ['total_cholesterol', 'ldl', 'hdl', 'triglycerides'];

function labUnitText(unit: health.LabEntryUnit): string {
  return unit === 'umol/L' ? 'µmol/L' : unit;
}

function Labs() {
  const { t } = useTranslation(['health', 'common']);
  const f = useFormat();
  const { user } = useAuth();
  const today = localToday();
  const samples = useMeasureSamples('lab_result', time.addDays(today, -365 * 5));
  const add = useAddMeasure();
  const remove = useDeleteMeasure();
  const fb = useSaveFeedback();

  const [test, setTest] = useState<health.LabTest>('ldl');
  const [unit, setUnit] = useState<health.LabEntryUnit>('mmol/L');
  const [value, setValue] = useState('');
  const [refLow, setRefLow] = useState('');
  const [refHigh, setRefHigh] = useState('');
  const [date, setDate] = useState(today);
  const [lab, setLab] = useState('');
  useUnsavedChangesGuard(value.trim().length > 0);

  const pickTest = (next: health.LabTest) => {
    fb.clear();
    setTest(next);
    setUnit(health.LAB_ENTRY_UNITS[next][0]!);
  };

  const results = (samples.data ?? []).flatMap((s) => {
    const m = health.parseLabMetadata(s.metadata);
    return m ? [{ sample: s, meta: m }] : [];
  });
  const latestByTest = health.LAB_TESTS.flatMap((tt) => {
    const r = results.find((x) => x.meta.test === tt);
    return r ? [r] : [];
  });

  // Diet in the 30 days before the latest lipid test.
  const latestLipid = results.find((r) => LIPIDS.includes(r.meta.test));
  const lipidDay = latestLipid?.sample.local_date ?? today;
  const intakeItems = useExtrasItems(time.addDays(lipidDay, -30), time.addDays(lipidDay, -1));
  const intake = (() => {
    const items = intakeItems.data ?? [];
    const days = new Set(items.map((i) => i.local_date)).size;
    if (!latestLipid || days === 0) return null;
    const s = nutrition.sumExtras(items);
    return { sat: s.totals.sat_fat_g / days, chol: s.totals.cholesterol_mg / days, days };
  })();
  const sameDay = (tt: health.LabTest) =>
    results.find((r) => r.meta.test === tt && r.sample.local_date === latestLipid?.sample.local_date);
  const nonHdl = health.nonHdl(sameDay('total_cholesterol')?.sample.value, sameDay('hdl')?.sample.value);

  const onSave = () => {
    const v = parseNum(value);
    if (!time.isValidLocalDate(date) || time.compareDates(date, today) > 0) {
      fb.reject('date', t('health:measures.dateInvalid'));
      return;
    }
    const canonical = v != null ? health.toCanonicalLab(test, v, unit) : null;
    if (canonical == null || !health.isPlausibleLab(test, canonical)) {
      fb.reject('value', t('health:measures.labs.invalid'));
      return;
    }
    const low = parseNum(refLow);
    const high = parseNum(refHigh);
    fb.clear();
    add.mutate(
      {
        type: 'lab_result',
        unit: health.LAB_UNIT[test],
        value: canonical,
        localDate: date,
        metadata: health.labMetadata({
          test,
          entered_value: v!,
          entered_unit: unit,
          ref_low: low != null ? health.toCanonicalLab(test, low, unit) : null,
          ref_high: high != null ? health.toCanonicalLab(test, high, unit) : null,
          lab,
        }),
      },
      {
        onSuccess: () => {
          fb.ok();
          setValue('');
          setRefLow('');
          setRefHigh('');
        },
        onError: () => fb.fail(),
      },
    );
  };

  const display = (tt: health.LabTest, canonical: number) => {
    const u = health.LAB_UNIT[tt];
    return t('health:measures.labs.resultValue', { value: f.num(canonical, health.LAB_DECIMALS[tt]), unit: labUnitText(u) });
  };

  return (
    <>
      <Card style={styles.stack}>
        <Text variant="footnote" color="secondary">
          {t('health:measures.labs.test')}
        </Text>
        <View style={styles.chips}>
          {health.LAB_TESTS.map((tt) => (
            <Chip key={tt} label={t(`health:measures.labs.name.${tt}`)} selected={test === tt} onPress={() => pickTest(tt)} />
          ))}
        </View>
        <TextField
          label={t('health:measures.labs.value')}
          placeholder={t('health:measures.labs.valueHint')}
          value={value}
          onChangeText={(v) => {
            fb.clear();
            setValue(v);
          }}
          keyboardType="decimal-pad"
          maxLength={7}
          numeric
          {...fb.field('value')}
        />
        {health.LAB_ENTRY_UNITS[test].length > 1 ? (
          <SegmentedControl
            accessibilityLabel={t('health:measures.labs.unit')}
            value={unit}
            onChange={(u) => {
              fb.clear();
              setUnit(u);
            }}
            options={health.LAB_ENTRY_UNITS[test].map((u) => ({ value: u, label: labUnitText(u) }))}
          />
        ) : null}
        <View style={styles.row}>
          <View style={styles.flex}>
            <TextField
              label={t('health:measures.labs.refLow')}
              placeholder={t('health:measures.labs.refPlaceholder')}
              value={refLow}
              onChangeText={setRefLow}
              keyboardType="decimal-pad"
              maxLength={7}
            />
          </View>
          <View style={styles.flex}>
            <TextField
              label={t('health:measures.labs.refHigh')}
              placeholder={t('health:measures.labs.refPlaceholder')}
              value={refHigh}
              onChangeText={setRefHigh}
              keyboardType="decimal-pad"
              maxLength={7}
            />
          </View>
        </View>
        <Text variant="caption" color="secondary">
          {t('health:measures.labs.refHint')}
        </Text>
        <TextField
          label={t('health:measures.date')}
          value={date}
          onChangeText={(v) => {
            fb.clear();
            setDate(v);
          }}
          maxLength={10}
          keyboardType="numbers-and-punctuation"
          {...fb.field('date')}
        />
        <TextField
          label={t('health:measures.labs.lab')}
          placeholder={t('health:measures.labs.labHint')}
          value={lab}
          onChangeText={setLab}
          maxLength={80}
        />
        <Feedback message={fb.message} />
        <Button title={t('health:measures.save')} onPress={onSave} loading={add.isPending} disabled={!user} />
      </Card>

      {latestByTest.length > 0 ? (
        <Card style={styles.stack}>
          <Text variant="headline" accessibilityRole="header">
            {t('health:measures.labs.latest')}
          </Text>
          {latestByTest.map(({ sample, meta }) => {
            const cat = health.labCategory(meta.test, sample.value);
            const flag = health.labRangeFlag(sample.value, meta.ref_low, meta.ref_high);
            return (
              <View key={sample.id} style={styles.result}>
                <View style={styles.resultHead}>
                  <Text variant="subheadline" weight="600" style={styles.flex}>
                    {t(`health:measures.labs.name.${meta.test}`)}
                  </Text>
                  <Text variant="headline">{display(meta.test, sample.value)}</Text>
                </View>
                <Text variant="caption" color="secondary">
                  {f.dayMonth(sample.local_date)}
                </Text>
                {flag ? (
                  <ToneLine tone={flag === 'in_range' ? 'good' : 'warn'} text={t(`health:measures.labs.flag.${flag}`)} />
                ) : null}
                {cat ? <ToneLine tone={cat.tone} text={t(`health:measures.labs.level.${cat.level}`)} /> : null}
                {cat ? (
                  <Text variant="caption" color="tertiary">
                    {t(`health:measures.labs.basis.${cat.basis}`)}
                  </Text>
                ) : null}
              </View>
            );
          })}
          {nonHdl != null ? (
            <Text variant="subheadline" color="secondary">
              {t('health:measures.labs.nonHdl', { value: f.num(nonHdl, 2) })}
            </Text>
          ) : null}
          {latestLipid ? (
            <Text variant="footnote" color="secondary">
              {intake
                ? t('health:measures.labs.intake', { sat: f.num(intake.sat, 1), chol: f.num(intake.chol), days: intake.days })
                : t('health:measures.labs.intakeNone')}
            </Text>
          ) : null}
        </Card>
      ) : null}

      <MeasureHistory
        loading={!!user && samples.isPending}
        items={results.map(({ sample, meta }) => {
          const v = display(meta.test, sample.value);
          return {
            id: sample.id,
            date: sample.local_date,
            title: t(`health:measures.labs.name.${meta.test}`),
            subtitle: meta.lab ?? undefined,
            value: v,
          };
        })}
        onDelete={(id) => remove.mutate(id, { onError: () => haptics.error() })}
      />
    </>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  caption: { paddingHorizontal: spacing.xs },
  flex: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  result: { gap: 2, paddingVertical: spacing.xs },
  resultHead: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
});
