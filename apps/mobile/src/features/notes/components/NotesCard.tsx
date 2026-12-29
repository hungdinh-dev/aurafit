import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card, LineIcon, MIN_TOUCH, Skeleton, SkeletonCard, SkeletonText, Text, radii, spacing, useTheme, type SFSymbol } from '@/ui';
import { useFocusRing } from '@/ui/glass';

import { useNotes } from '../api';
import { NEW_VISIT, cardView, isLate, type Visit } from '../groups';
import { useNoteNow } from '../now';
import type { Note } from '../rows';
import { useNoteChanges } from '../useNoteChanges';
import { useNoteLine } from '../useNoteLine';
import { useNoteText } from '../useNoteText';
import { cardWhen } from '../when';

import { NoteInput } from './NoteInput';
import { NoteRow } from './NoteRow';
import { NoteSheet, type NoteSheetTarget } from './NoteSheet';

/** "Ghi chú" on Today (NOT-01, board GC1): type a line, tick it off. Hidden while the server has no notes. */
export function NotesCard(): React.JSX.Element | null {
  const { notes: list, ready, missing, isLoading } = useNotes();
  if (ready && !missing) return <LoadedCard list={list} />;
  return isLoading ? <CardSkeleton /> : null;
}

/** Keeps the place of the card, so what is below does not jump when the notes arrive. */
function CardSkeleton() {
  return (
    <SkeletonCard style={{ ...CARD_PADDING, paddingBottom: spacing.lg, gap: 0 }}>
      <View style={styles.head}>
        <SkeletonText variant="title" width={96} />
      </View>
      <Skeleton height={48} radius={radii.inner} style={styles.input} />
    </SkeletonCard>
  );
}

function LoadedCard({ list }: { list: readonly Note[] }) {
  const { t } = useTranslation('notes');
  const router = useRouter();
  const now = useNoteNow();
  const words = useNoteText();
  const { setDone } = useNoteChanges();
  const [visit, setVisit] = useState<Visit>(NEW_VISIT);
  const [target, setTarget] = useState<NoteSheetTarget | null>(null);
  // Leaving Today ends the visit: next time the rows are sorted again and the ticked ones are gone.
  useFocusEffect(useCallback(() => () => setVisit(NEW_VISIT), []));

  const openAll = () => router.push('/notes' as Href);
  const { line, input } = useNoteLine({ now, onAdd: (addedAt) => setVisit((v) => ({ ...v, addedAt })), onSeeAll: openAll });
  const { rows, sub } = cardView(list, now, visit);

  const toggle = (note: Note) => {
    const isDone = note.doneAt === null;
    if (isDone) setVisit((v) => ({ ...v, ticked: new Set(v.ticked).add(note.id) }));
    setDone(note, isDone);
  };
  return (
    <View role="region" aria-label={t('title')}>
      <Card padding={0} style={{ ...CARD_PADDING, paddingBottom: rows.length > 0 ? 6 : spacing.lg }}>
        <View style={styles.head}>
          <View style={styles.title}>
            <Text variant="title" accessibilityRole="header">
              {t('title')}
            </Text>
            {sub ? (
              <Text variant="footnote" color="secondary" accessibilityLiveRegion="polite">
                {sub.key === 'allDone' ? t('card.allDone') : t(`card.${sub.key}`, { count: sub.count })}
              </Text>
            ) : null}
          </View>
          <HeadLink symbol="calendar" label={t('calendar')} onPress={() => router.push('/calendar' as Href)} />
          {list.length > 0 ? <HeadLink label={t('all')} a11yLabel={t('allA11y')} hasChevron onPress={openAll} /> : null}
        </View>
        <View style={styles.input}>
          <NoteInput input={input} line={line} now={now} place="card" />
        </View>
        {rows.length > 0 ? (
          <View style={styles.rows}>
            {rows.map((note, i) => (
              <NoteRow
                key={note.id}
                note={note}
                when={words.when(cardWhen(note, now.today), now.today)}
                isLate={isLate(note, now)}
                isFirst={i === 0}
                onToggle={() => toggle(note)}
                onOpen={() => setTarget({ kind: 'edit', note })}
              />
            ))}
          </View>
        ) : null}
      </Card>
      <NoteSheet target={target} onClose={() => setTarget(null)} />
    </View>
  );
}

function HeadLink({ symbol, label, a11yLabel, hasChevron = false, onPress }: {
  symbol?: SFSymbol;
  label: string;
  a11yLabel?: string;
  hasChevron?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const ring = useFocusRing(colors.tint, -2);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      onPress={onPress}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      style={({ pressed }) => [styles.link, { opacity: pressed ? 0.6 : 1 }, ring.style]}>
      {symbol ? <LineIcon name={symbol} size={18} color="tint" /> : null}
      <Text variant="subheadline" weight="600" color="tint">
        {label}
      </Text>
      {hasChevron ? <LineIcon name="chevron.right" size={14} strokeWidth={2.4} color="tint" /> : null}
    </Pressable>
  );
}

// Not in `styles`: on web the card's own inline padding beats a class.
const CARD_PADDING = { paddingTop: spacing.md, paddingHorizontal: spacing.lg };

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', minHeight: MIN_TOUCH, gap: spacing.sm },
  title: { flex: 1, minWidth: 0 },
  link: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: MIN_TOUCH, minWidth: MIN_TOUCH, borderRadius: spacing.sm },
  input: { marginTop: spacing.sm },
  rows: { marginTop: spacing.xs },
});
