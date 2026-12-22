import { nutrition } from '@aurafit/core';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, View } from 'react-native';
import { z } from 'zod';

import { localToday } from '@/features/coach/lib/clock';
import { useMealPlan, weekStartOf } from '@/features/mealplan/api';
import { AnalyzeResponseSchema, draftFromAnalysis, type MealDraft, type MealSlot } from '@/features/nutrition/analysis';
import { compressMealPhoto, pickMealPhoto } from '@/features/nutrition/draft';
import { type DayNutrition } from '@/features/nutrition/useDayNutrition';
import { Button, Text, TextField, spacing } from '@/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { askRemote } from './relay.mjs';

type Props = { onWeight: (kg: number) => void } | {
  day: DayNutrition;
  slot: MealSlot;
  goal: string | null;
  onFood: (draft: MealDraft) => void;
};

function macros({ kcal, protein_g, carb_g, fat_g }: { kcal: number; protein_g: number; carb_g: number; fat_g: number }) {
  return { kcal, protein_g, carb_g, fat_g };
}

async function encode(uri: string) {
  const small = await compressMealPhoto(uri, 1280);
  try {
    const blob = await (await fetch(small)).blob();
    if (blob.size > 1575000) throw Error('size');
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1]!);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } finally {
    if (small.startsWith('blob:')) URL.revokeObjectURL(small);
  }
}

const bodySchema = z.object({
  weightKg: z.number().min(25).max(350).nullable(),
  muscleKg: z.number().nullable(),
  fatPercent: z.number().nullable(),
});

export function LocalAI(props: Props) {
  const { user } = useAuth();
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !user || !window.isSecureContext) return null;
  return <Panel key={user.id} {...props} storageKey={'af-pair-' + user.id} />;
}

function Panel(props: Props & { storageKey: string }) {
  const { t } = useTranslation('common');
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState(() => window.sessionStorage.getItem(props.storageKey) ?? '');
  const [question, setQuestion] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [scan, setScan] = useState<z.infer<typeof bodySchema> | null>(null);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const body = 'onWeight' in props;
  const today = localToday();
  const plan = useMealPlan(weekStartOf(today), open && !body);
  const ready = !body && props.day.targets && props.day.remaining && !props.day.isError &&
    !props.day.isLoading && plan.isSuccess;
  const disabled = busy || pin.trim().length !== 24;

  async function ask(task: 'food' | 'body' | 'coach', source: 'camera' | 'library' = 'library') {
    if (active.current || disabled) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setMessage('');
    setScan(null);
    try {
      let payload;
      if (task === 'coach') {
        if (body || !ready || !props.day.targets || !props.day.remaining) return;
        const planned = (plan.data?.items ?? []).filter(i => i.date === today && !i.eaten)
          .slice(0, 10).flatMap(i => {
            const dish = nutrition.planDish(i.ref);
            return dish ? [{ slot: i.slot, name: dish.name.slice(0, 80), servings: i.servings }] : [];
          });
        payload = { task, question: question.trim(), slot: props.slot, goal: props.goal, planned,
          target: macros(props.day.targets), remaining: macros(props.day.remaining) };
      } else {
        const picked = await pickMealPhoto(source);
        if (!picked) return;
        if ('error' in picked) throw Error('photo');
        payload = { task, photo: await encode(picked.uri) };
      }
      const remote = window.location.protocol === 'https:';
      const res = remote ? await askRemote(supabase, pin, payload, controller.signal) : await fetch('http://127.0.0.1:48731/ask', {
        method: 'POST', signal: controller.signal,
        headers: { Authorization: 'Bearer ' + pin.trim(), 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        setMessage(t(res.status === 429 ? 'localAI.limit' : res.status === 403 ? 'localAI.pinError' : 'localAI.error'));
        return;
      }
      const result = await res.json();
      if (controller.signal.aborted) return;
      window.sessionStorage.setItem(props.storageKey, pin);
      if (body) setScan(bodySchema.parse(result));
      else if (task === 'coach') setMessage(z.string().parse(result.answer));
      else {
        const analysis = AnalyzeResponseSchema.parse({ analysis: {
          is_food: true, items: result.items, notes: t('localAI.estimate'),
        } });
        for (const item of analysis.analysis.items) item.portion_text = '≈ ' + item.grams + ' g';
        props.onFood(draftFromAnalysis(analysis, { source: 'photo', slot: props.slot }));
      }
    } catch (err) {
      if (!controller.signal.aborted) setMessage(t(err instanceof Error && err.message === 'offline' ? 'localAI.offline' : 'localAI.error'));
    } finally {
      active.current = null;
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: spacing.sm }}>
      <Button variant="tinted" size="small" disabled={busy}
        title={t(open ? 'localAI.close' : body ? 'localAI.body' : 'localAI.food')}
        onPress={() => { setOpen(!open); setScan(null); setMessage(''); setQuestion(''); }} />
      {open ? (
        <>
          <Text variant="footnote" color="secondary">{t('localAI.notice')}</Text>
          <TextField label={t('localAI.pin')} value={pin}
            onChangeText={v => setPin(v.toLowerCase().replace(/\s/g, '').slice(0, 24))}
            secureTextEntry autoCorrect={false} autoCapitalize="none" editable={!busy} />
          {pin ? <Button title={t('localAI.forget')} variant="plain" size="small" disabled={busy}
            onPress={() => { window.sessionStorage.removeItem(props.storageKey); setPin(''); setMessage(''); setScan(null); }} /> : null}
          <Button title={t('localAI.camera')} loading={busy} disabled={disabled} onPress={() => ask(body ? 'body' : 'food', 'camera')} />
          <Button title={t('localAI.photo')} variant="gray" disabled={disabled} onPress={() => ask(body ? 'body' : 'food')} />
          {!body ? (
            <>
              <TextField label={t('localAI.question')} editable={!busy} value={question} onChangeText={setQuestion} maxLength={400} />
              <Button variant="gray" title={t('localAI.ask')} disabled={disabled || !question.trim() || !ready} onPress={() => ask('coach')} />
              {!ready ? <Text variant="footnote">{t('localAI.noPlan')}</Text> : null}
            </>
          ) : null}
          {message ? <Text accessibilityLiveRegion="polite">{message}</Text> : null}
          {scan && body ? (
            <>
              <Text>{t('localAI.result', { kg: scan.weightKg ?? '—', muscle: scan.muscleKg ?? '—', fat: scan.fatPercent ?? '—' })}</Text>
              {scan.weightKg != null ? <Button title={t('localAI.apply')} onPress={() => {
                if (scan.weightKg != null) props.onWeight(Math.round(scan.weightKg * 10) / 10);
                setScan(null);
              }} /> : null}
            </>
          ) : null}
        </>
      ) : null}
    </View>
  );
}
