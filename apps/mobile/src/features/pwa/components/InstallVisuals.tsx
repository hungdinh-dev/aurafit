/**
 * Small drawings of the browser UI for the install steps (InstallGuide.dc.html). Decorative: the
 * step text says the same, so each visual is hidden from screen readers. Drawn with tokens, so they
 * follow light / dark and the text size.
 */
import { useTranslation } from 'react-i18next';
import { Image, Platform, StyleSheet, View } from 'react-native';

import { SymbolIcon, Text, radii, spacing, useTheme, type SFSymbol } from '@/ui';

/** The iOS switch knob is white in both themes (same as ThemedSwitch). */
const KNOB = '#FFFFFF';

function host(): string {
  return Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.host : 'aurafit';
}

/** Tint outline + soft fill around the control to tap. */
function Highlight({ children, round = false }: { children: React.ReactNode; round?: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.highlight,
        { borderColor: colors.tint, backgroundColor: colors.tintSoft, borderRadius: round ? radii.pill : 10 },
      ]}>
      {children}
    </View>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View aria-hidden style={[styles.frame, { backgroundColor: colors.surfaceNested }]}>
      {children}
    </View>
  );
}

function AddressBar({ trailing }: { trailing: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.bar}>
      <View style={[styles.address, { backgroundColor: colors.surface }]}>
        <Text variant="footnote" color="secondary" numberOfLines={1}>
          {host()}
        </Text>
      </View>
      {trailing}
    </View>
  );
}

function MenuRow({ symbol, label, active = false }: { symbol: SFSymbol; label: string; active?: boolean }) {
  const { colors } = useTheme();
  const row = (
    <View style={styles.menuRow}>
      <Text variant="subheadline" style={styles.flex} numberOfLines={1}>
        {label}
      </Text>
      <SymbolIcon name={symbol} size={18} color={active ? colors.tintText : colors.secondaryLabel} />
    </View>
  );
  return active ? <Highlight>{row}</Highlight> : <View style={styles.menuRowIdle}>{row}</View>;
}

function Menu({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  return <View style={[styles.menu, { backgroundColor: colors.surface }]}>{children}</View>;
}

/** iOS step 1: Safari's bottom bar – ••• then Share. */
export function SafariShareVisual() {
  const { t } = useTranslation('pwa');
  const { colors } = useTheme();
  return (
    <Frame>
      <Menu>
        <MenuRow symbol="square.and.arrow.up" label={t('guide.visual.share')} active />
      </Menu>
      <AddressBar
        trailing={
          <Highlight round>
            <View style={styles.roundButton}>
              <SymbolIcon name="ellipsis" size={18} color={colors.tintText} />
            </View>
          </Highlight>
        }
      />
    </Frame>
  );
}

/** iOS step 2: the Share sheet – "Add to Home Screen", "Open as Web App" on. */
export function ShareSheetVisual() {
  const { t } = useTranslation('pwa');
  const { colors } = useTheme();
  return (
    <Frame>
      <Menu>
        <MenuRow symbol="doc.on.doc" label={t('guide.visual.copy')} />
        <MenuRow symbol="plus.square" label={t('guide.visual.addToHome')} active />
      </Menu>
      <Menu>
        <View style={styles.menuRowIdle}>
          <View style={styles.menuRow}>
            <Text variant="subheadline" style={styles.flex} numberOfLines={2}>
              {t('guide.visual.webApp')}
            </Text>
            <View style={[styles.switchTrack, { backgroundColor: colors.success }]}>
              <View style={styles.switchKnob} />
            </View>
          </View>
        </View>
      </Menu>
    </Frame>
  );
}

/** iOS step 3: the AuraFit icon on the Home Screen. */
export function HomeScreenVisual() {
  const { t } = useTranslation('common');
  const { colors } = useTheme();
  return (
    <Frame>
      <View style={styles.homeRow}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={styles.homeCell}>
            <View style={[styles.appTile, { backgroundColor: colors.fill }]} />
            <View style={[styles.appLabel, { backgroundColor: colors.fill }]} />
          </View>
        ))}
        <View style={styles.homeCell}>
          <Highlight>
            <Image source={{ uri: '/icons/icon-192.png' }} style={styles.appTile} />
          </Highlight>
          <Text variant="caption" numberOfLines={1}>
            {t('appName')}
          </Text>
        </View>
      </View>
    </Frame>
  );
}

/** Android: Chrome's ⋮ menu – "Install app". */
export function ChromeMenuVisual() {
  const { t } = useTranslation('pwa');
  const { colors } = useTheme();
  return (
    <Frame>
      <AddressBar
        trailing={
          <Highlight round>
            <View style={[styles.roundButton, styles.vertical]}>
              <SymbolIcon name="ellipsis" size={18} color={colors.tintText} />
            </View>
          </Highlight>
        }
      />
      <Menu>
        <MenuRow symbol="plus" label={t('guide.visual.newTab')} />
        <MenuRow symbol="plus.app" label={t('guide.visual.installApp')} active />
      </Menu>
    </Frame>
  );
}

/** In-app browser: ••• / compass → "Open in browser". */
export function InAppMenuVisual() {
  const { t } = useTranslation('pwa');
  const { colors } = useTheme();
  return (
    <Frame>
      <AddressBar
        trailing={
          <Highlight round>
            <View style={styles.roundButton}>
              <SymbolIcon name="ellipsis" size={18} color={colors.tintText} />
            </View>
          </Highlight>
        }
      />
      <Menu>
        <MenuRow symbol="doc.on.doc" label={t('guide.visual.copy')} />
        <MenuRow symbol="safari" label={t('guide.visual.openInBrowser')} active />
      </Menu>
    </Frame>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: radii.inner, padding: spacing.md, gap: spacing.sm },
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  address: {
    flex: 1,
    minWidth: 0,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  roundButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  vertical: { transform: [{ rotate: '90deg' }] },
  highlight: { borderWidth: 2 },
  menu: { borderRadius: 12, overflow: 'hidden', paddingVertical: 2 },
  menuRowIdle: { borderWidth: 2, borderColor: 'transparent' },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 36, paddingHorizontal: spacing.md },
  flex: { flex: 1, minWidth: 0 },
  switchTrack: { width: 40, height: 24, borderRadius: 12, padding: 2, alignItems: 'flex-end' },
  switchKnob: { width: 20, height: 20, borderRadius: 10, backgroundColor: KNOB },
  homeRow: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'flex-start', paddingVertical: spacing.xs },
  homeCell: { alignItems: 'center', gap: 6, width: 64 },
  appTile: { width: 48, height: 48, borderRadius: 12 },
  appLabel: { width: 36, height: 8, borderRadius: 4 },
});
