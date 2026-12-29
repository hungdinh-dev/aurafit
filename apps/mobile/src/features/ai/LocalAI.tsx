import { nutrition } from '@aurafit/core';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, View } from 'react-native';
import { z } from 'zod';

import { localToday } from '@/features/coach/lib/clock';
import { useAdminRole } from '@/features/admin/api';
import { useMealPlan, weekStartOf } from '@/features/mealplan/api';
import {
  AnalyzeResponseSchema,
  draftFromAnalysis,
  type MealDraft,
  type MealSlot,
} from '@/features/nutrition/analysis';
import { compressMealPhoto, pickMealPhoto } from '@/features/nutrition/draft';
import { type DayNutrition } from '@/features/nutrition/useDayNutrition';
import { Button, Text, TextField, spacing, SegmentedControl } from '@/ui';
import { REPORT_EDGE, checkFoodPhoto, identify, readReport, suggestions, topicOf } from './device';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { askRemote } from './relay.mjs';

type Props =
  | { onWeight: (kg: number) => void }
  | {
      day: DayNutrition;
      slot: MealSlot;
      goal: string | null;
      onFood: (draft: MealDraft) => void;
    };

function macros({
  kcal,
  protein_g,
  carb_g,
  fat_g,
}: {
  kcal: number;
  protein_g: number;
  carb_g: number;
  fat_g: number;
}) {
  return { kcal, protein_g, carb_g, fat_g };
}

async function encode(uri: string, food: boolean) {
  const small = await compressMealPhoto(uri, 1280);
  try {
    if (food) await checkFoodPhoto(small);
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

type Mode = 'device' | 'gemini' | 'chatgpt';
const cache = new Map<string, { until: number; value: unknown }>();
async function cloud(input: object, user: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(user + JSON.stringify(input)));
  const key = Array.from(new Uint8Array(digest)).join('.');
  for (const [id, item] of cache) if (item.until < Date.now()) cache.delete(id);
  const hit = cache.get(key);
  if (hit) return Response.json(hit.value, { headers: { 'X-AuraFit-Cache': 'hit' } });
  const { data, error } = await supabase.functions.invoke('aurafit-free', { body: input });
  if (error) return new Response(null, { status: error.context?.status ?? 502 });
  cache.set(key, { value: data, until: Date.now() + 300000 });
  return Response.json(data);
}

export async function analyzeGeminiMeal(uri: string, userId: string, slot: MealSlot) {
  const photo = await encode(uri, true);
  const response = await cloud({ task: 'food', photo, publicFoodOnly: true }, 'af-pair-' + userId);
  if (!response.ok) throw Error(String(response.status));
  const result = await response.json();
  const parsed = AnalyzeResponseSchema.parse({ analysis: { is_food: true, items: result.items } });
  for (const item of parsed.analysis.items) item.portion_text = '≈ ' + item.grams + ' g';
  return {
    draft: draftFromAnalysis(parsed, { source: 'photo', slot }),
    cached: response.headers.get('X-AuraFit-Cache') === 'hit',
  };
}

function Panel(props: Props & { storageKey: string }) {
  const { t, i18n } = useTranslation('common');
  const en = i18n.language.startsWith('en');
  const role = useAdminRole();
  const [selection, setMode] = useState<Mode>('device');
  const mode = selection === 'gemini' && role.data !== 'owner' ? 'device' : selection;
  const [matches, setMatches] = useState<string[]>([]);
  const [search, setSearch] = useState('');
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
  const ready =
    !body &&
    props.day.targets &&
    props.day.remaining &&
    !props.day.isError &&
    !props.day.isLoading &&
    plan.isSuccess;
  const disabled = busy || (mode === 'chatgpt' && pin.trim().length !== 24);
  function reset() {
    setMessage('');
    setScan(null);
    setQuestion('');
    setSearch('');
    setMatches([]);
  }
  function review(items: unknown, note: string) {
    if (body) return;
    const analysis = AnalyzeResponseSchema.parse({ analysis: { is_food: true, items, notes: note } });
    for (const item of analysis.analysis.items) item.portion_text = '≈ ' + item.grams + ' g';
    props.onFood(draftFromAnalysis(analysis, { source: 'photo', slot: props.slot }));
  }

  async function ask(task: 'food' | 'body' | 'coach', source: 'camera' | 'library' = 'library') {
    if (active.current || disabled) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setMessage('');
    setScan(null);
    setMatches([]);
    setSearch('');
    try {
      let payload;
      let summary = '';
      if (task === 'coach') {
        if (body || !ready || !props.day.targets || !props.day.remaining) return;
        const planned = (plan.data?.items ?? [])
          .filter((i) => i.date === today && !i.eaten)
          .slice(0, 10)
          .flatMap((i) => {
            const dish = nutrition.planDish(i.ref);
            return dish ? [{ slot: i.slot, name: dish.name.slice(0, 80), servings: i.servings }] : [];
          });
        const topic = topicOf(question);
        if (mode !== 'chatgpt') {
          const left = props.day.remaining;
          const foods = suggestions(left, topic).map(
            (f) =>
              (en ? f.nameEn : f.name) +
              ' · ' +
              f.serving.grams +
              ' g · ' +
              f.kcal +
              ' kcal · ' +
              f.protein_g +
              ' g protein',
          );
          summary = t('localAI.balance', {
            kcal: Math.round(left.kcal),
            protein: Math.round(left.protein_g),
            carb: Math.round(left.carb_g),
            fat: Math.round(left.fat_g),
          });
          if (planned.length)
            summary +=
              '\n' + t('localAI.planned') + ' ' + planned.map((p) => p.name + ' × ' + p.servings).join(', ');
          if (foods.length) summary += '\n' + t('localAI.choices') + '\n' + foods.join('\n');
          setMessage(summary);
          if (mode === 'device') return;
          payload = { task, topic, language: en ? 'en' : 'vi' };
        } else
          payload = {
            task,
            question: question.trim(),
            slot: props.slot,
            goal: props.goal,
            planned,
            target: macros(props.day.targets),
            remaining: macros(props.day.remaining),
          };
      } else {
        const picked = await pickMealPhoto(source);
        if (!picked) return;
        if ('error' in picked) throw Error('photo');
        if (mode === 'device') {
          const uri = await compressMealPhoto(picked.uri, body ? REPORT_EDGE : 640);
          try {
            if (body) {
              const { weightKg, muscleKg, fatPct } = await readReport(uri);
              setScan({ weightKg, muscleKg, fatPercent: fatPct });
            }
            else {
              const names = await identify(uri);
              setMatches(names);
              setSearch(names[0] ?? '');
            }
          } finally {
            if (uri.startsWith('blob:')) URL.revokeObjectURL(uri);
          }
          return;
        }
        payload = {
          task,
          photo: await encode(picked.uri, task === 'food'),
          ...(mode === 'gemini' ? { publicFoodOnly: true } : {}),
        };
      }
      const remote = window.location.protocol === 'https:';
      const res =
        mode === 'gemini'
          ? await cloud(payload, props.storageKey)
          : remote
            ? await askRemote(supabase, pin, payload, controller.signal)
            : await fetch('http://127.0.0.1:48731/ask', {
                method: 'POST',
                signal: controller.signal,
                headers: { Authorization: 'Bearer ' + pin.trim(), 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
              });
      if (!res.ok) {
        setMessage(
          summary +
            '\n' +
            (mode === 'gemini'
              ? t(
                  res.status === 429
                    ? 'localAI.quota'
                    : res.status === 401 || res.status === 403
                      ? 'localAI.access'
                      : 'localAI.unavailable',
                ) +
                ' (' +
                res.status +
                ')'
              : t(
                  res.status === 429 ? 'localAI.limit' : res.status === 403 ? 'localAI.pinError' : 'localAI.error',
                )),
        );
        return;
      }
      const result = await res.json();
      if (controller.signal.aborted) return;
      if (mode === 'chatgpt') window.sessionStorage.setItem(props.storageKey, pin);
      const sourceLabel =
        mode === 'gemini'
          ? t(res.headers.get('X-AuraFit-Cache') === 'hit' ? 'localAI.cached' : 'localAI.live')
          : '';
      if (body) setScan(bodySchema.parse(result));
      else if (task === 'coach')
        setMessage([summary, sourceLabel, z.string().parse(result.answer)].filter(Boolean).join('\n\n'));
      else review(result.items, [sourceLabel, t('localAI.estimate')].filter(Boolean).join(' · '));
    } catch (err) {
      if (err instanceof Error && err.message === 'document') {
        setMessage(t('localAI.document'));
        return;
      }
      if (!controller.signal.aborted)
        setMessage(
          t(
            mode === 'gemini'
              ? 'localAI.unavailable'
              : mode === 'device'
                ? 'localAI.unclear'
                : err instanceof Error && err.message === 'offline'
                  ? 'localAI.offline'
                  : 'localAI.error',
          ),
        );
    } finally {
      active.current = null;
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: spacing.sm }}>
      <Button
        variant="tinted"
        size="small"
        disabled={busy}
        title={t(open ? 'localAI.close' : body ? 'localAI.body' : 'localAI.food')}
        onPress={() => {
          setOpen(!open);
          reset();
        }}
      />
      {open ? (
        <>
          {!busy ? (
            <SegmentedControl<Mode>
              accessibilityLabel={t('localAI.provider')}
              value={mode}
              onChange={(v) => {
                reset();
                setMode(v);
              }}
              options={[
                { value: 'device', label: t('localAI.device') },
                ...(!body && role.data === 'owner' ? [{ value: 'gemini' as const, label: 'Gemini' }] : []),
                { value: 'chatgpt', label: 'ChatGPT' },
              ]}
            />
          ) : null}
          <Text variant="footnote" color="secondary">
            {t(
              mode === 'device'
                ? body
                  ? 'localAI.ocr'
                  : 'localAI.local'
                : mode === 'gemini'
                  ? 'localAI.gemini'
                  : 'localAI.notice',
            )}
          </Text>
          {mode === 'chatgpt' ? (
            <>
              <TextField
                label={t('localAI.pin')}
                value={pin}
                onChangeText={(v) => setPin(v.toLowerCase().replace(/\s/g, '').slice(0, 24))}
                secureTextEntry
                autoCorrect={false}
                autoCapitalize="none"
                editable={!busy}
              />
              {pin ? (
                <Button
                  title={t('localAI.forget')}
                  variant="plain"
                  size="small"
                  disabled={busy}
                  onPress={() => {
                    window.sessionStorage.removeItem(props.storageKey);
                    setPin('');
                    setMessage('');
                    setScan(null);
                  }}
                />
              ) : null}
            </>
          ) : null}
          <Button
            title={t(mode === 'device' ? 'localAI.capture' : 'localAI.camera')}
            loading={busy}
            disabled={disabled}
            onPress={() => ask(body ? 'body' : 'food', 'camera')}
          />
          <Button
            title={t(mode === 'device' ? 'localAI.pick' : 'localAI.photo')}
            variant="gray"
            disabled={disabled}
            onPress={() => ask(body ? 'body' : 'food')}
          />
          {matches.length ? (
            <>
              <Text variant="footnote">{t('localAI.standard')}</Text>
              {matches.map((name) => (
                <Button key={name} variant="plain" size="small" title={name} onPress={() => setSearch(name)} />
              ))}
              <TextField label={t('localAI.find')} value={search} onChangeText={setSearch} />
              {nutrition
                .searchBuiltinFoods(search)
                .slice(0, 4)
                .map((f) => (
                  <Button
                    key={f.id}
                    variant="tinted"
                    size="small"
                    title={(en ? f.nameEn : f.name) + ' · ' + f.serving.grams + ' g · ' + f.kcal + ' kcal'}
                    onPress={() =>
                      review(
                        [{ ...f, name: en ? f.nameEn : f.name, grams: f.serving.grams }],
                        t('localAI.standard'),
                      )
                    }
                  />
                ))}
            </>
          ) : null}
          {!body ? (
            <>
              <TextField
                label={t('localAI.question')}
                editable={!busy}
                value={question}
                onChangeText={setQuestion}
                maxLength={400}
              />
              <Button
                variant="gray"
                title={t('localAI.ask')}
                disabled={disabled || !question.trim() || !ready}
                onPress={() => ask('coach')}
              />
              {!ready ? <Text variant="footnote">{t('localAI.noPlan')}</Text> : null}
            </>
          ) : null}
          {message ? <Text accessibilityLiveRegion="polite">{message}</Text> : null}
          {scan && body ? (
            <>
              <Text>
                {t('localAI.result', {
                  kg: scan.weightKg ?? '—',
                  muscle: scan.muscleKg ?? '—',
                  fat: scan.fatPercent ?? '—',
                })}
              </Text>
              {scan.weightKg != null ? (
                <Button
                  title={t('localAI.apply')}
                  onPress={() => {
                    if (scan.weightKg != null) props.onWeight(Math.round(scan.weightKg * 10) / 10);
                    setScan(null);
                  }}
                />
              ) : null}
            </>
          ) : null}
        </>
      ) : null}
    </View>
  );
}
