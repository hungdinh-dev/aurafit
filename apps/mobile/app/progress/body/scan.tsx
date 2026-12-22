import { health, time } from '@aurafit/core';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';

import { DuplicateSheetError, useBodyScans, useSaveBodyScan, useWeightLink } from '@/features/body/api';
import { SavedSheet } from '@/features/body/components/SavedSheet';
import { ScanForm } from '@/features/body/components/ScanForm';
import { deviceOf, emptyForm, formOf, measuredAtOf, readForm, type BodyForm, type BodyScan } from '@/features/body/model';
import { useBodyFormat } from '@/features/body/useBodyFormat';
import { localToday } from '@/features/coach/lib/clock';
import { useWeighIns } from '@/features/health/api';
import { useCanSync } from '@/features/workout/api';
import { ErrorCard, PreviewNote, PushedHeader } from '@/features/workout/components/common';
import { deviceTimeZone } from '@/lib/locale';
import { Button, Screen, SkeletonCard, SkeletonRows, Text, spacing } from '@/ui';

/** Thêm phiếu đo / Sửa phiếu (`?id=`): the five main numbers, checked while typing; the rest is optional. */
export default function BodyScanFormScreen() {
  const { t } = useBodyFormat();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const canSync = useCanSync();
  const query = useBodyScans();
  const link = useWeightLink(id ?? null);
  const scans = query.data ?? [];
  const editing = id ? (scans.find((s) => s.id === id) ?? null) : null;
  const loading = query.isLoading || (!!id && link.isLoading);
  const failed = query.isError || (!!id && (link.isError || (!loading && !editing)));

  return (
    <Screen title={t(id ? 'form.editTitle' : 'form.title')} scrollProps={{ keyboardShouldPersistTaps: 'handled' }}>
      <PushedHeader />
      {!canSync ? <PreviewNote text={t('preview')} /> : null}
      {failed ? (
        <ErrorCard message={t('loadError')} onRetry={() => void Promise.all([query.refetch(), link.refetch()])} />
      ) : loading ? (
        <>
          <SkeletonCard lines={2} />
          <SkeletonRows rows={5} subtitle value />
        </>
      ) : (
        <Editor key={id ?? 'new'} editing={editing} linked={link.data ?? null} scans={scans} canSave={canSync} />
      )}
    </Screen>
  );
}

function Editor({
  editing,
  linked,
  scans,
  canSave,
}: {
  editing: BodyScan | null;
  /** The report being edited already wrote its weight into the trend. */
  linked: boolean | null;
  scans: readonly BodyScan[];
  canSave: boolean;
}) {
  const fmt = useBodyFormat();
  const { t } = fmt;
  const today = localToday();
  const zone = deviceTimeZone();
  const [form, setForm] = useState<BodyForm>(() =>
    editing
      ? formOf(editing, zone, fmt.locale === 'vi-VN' ? ',' : '.')
      : emptyForm(today, time.localMinutesOfDay(new Date(), zone), scans[scans.length - 1] ?? null),
  );
  const [linkChoice, setLinkChoice] = useState<boolean | null>(editing ? linked : null);
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ id: string; weightFailed: boolean } | null>(null);
  const save = useSaveBodyScan();

  const weighIns = useWeighIns(Math.max(30, time.diffDays(form.date, today) + health.WEIGHT_LINK_DAYS + 1));
  const nearWeighIn = !health.linkWeightByDefault(form.date, (weighIns.data ?? []).map((w) => w.date));
  // Off until the weigh-ins are known: a wrong "on" would write a second weight by itself.
  const linkWeight = linkChoice ?? (weighIns.isSuccess && !nearWeighIn);

  // Opened from a link there is nothing to go back to.
  const leave = () =>
    router.canGoBack() ? router.back() : router.replace((editing ? `/progress/body/${editing.id}` : '/progress/body') as Href);

  const submit = async () => {
    const reading = readForm(form);
    const { weightKg, fatKg, fatPct, leanKg, muscleKg } = reading.main;
    const blocker =
      reading.invalid.size > 0
        ? 'invalid'
        : deviceOf(form).brand === ''
          ? 'brand'
          : weightKg === null || [fatKg, fatPct, leanKg, muscleKg].every((v) => v === null)
            ? 'numbers'
            : measuredAtOf(form, zone).getTime() > Date.now() + 60_000
              ? 'future'
              : null;
    if (blocker) return setProblem(t(`form.problem.${blocker}`));
    setProblem(null);
    try {
      const result = await save.mutateAsync({ id: editing?.id ?? null, form, reading, linkWeight });
      if (editing && !result.weightFailed) leave();
      else setSaved(result);
    } catch (e) {
      setProblem(t(e instanceof DuplicateSheetError ? 'form.problem.duplicate' : 'form.problem.failed'));
    }
  };

  const savedScan = saved ? scans.find((s) => s.id === saved.id) : null;
  return (
    <>
      <ScanForm
        form={form}
        setForm={(next) => {
          setForm(next);
          setProblem(null);
        }}
        today={today}
        others={editing ? scans.filter((s) => s.id !== editing.id) : scans}
        linkWeight={linkWeight}
        setLinkWeight={setLinkChoice}
        nearWeighIn={nearWeighIn}
        fmt={fmt}
      />
      {problem ? (
        <Text variant="footnote" color="destructive" accessibilityRole="alert" style={{ paddingHorizontal: spacing.lg }}>
          {problem}
        </Text>
      ) : null}
      <Button title={t('form.save', { date: fmt.dm(form.date) })} loading={save.isPending} disabled={!canSave || !!saved} onPress={() => void submit()} />
      {saved && savedScan ? (
        <SavedSheet
          scan={savedScan}
          scans={scans}
          weightFailed={saved.weightFailed}
          onClose={leave}
          fmt={fmt}
        />
      ) : null}
    </>
  );
}
