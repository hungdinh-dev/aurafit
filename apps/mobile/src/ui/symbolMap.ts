/**
 * SF Symbol → Material Symbols map, used by `SymbolIcon` on web (src/ui/Symbol.web.tsx).
 *
 * Apple's licence allows SF Symbols only on Apple platforms, so web never ships SF glyphs: it draws
 * the closest Material Symbols glyph (https://fonts.google.com/icons) from subsets of the fonts that
 * expo-symbols already depends on (`@expo-google-fonts/material-symbols`). iOS is unaffected.
 *
 * Adding an icon: keep using the SF name in code, then add an entry here – Material name, its code
 * point and, if the glyph is not ~20/24 of the em box, a `scale` – and run `npm run icons:subset`
 * (apps/mobile) to rebuild the web icon fonts in assets/fonts/icons/; scripts/subset-icons.mjs reads
 * the `outline(…)` / `filled(…)` calls below, so keep entries in that form.
 * `src/ui/__tests__/symbolMap.test.ts` checks names/code points, fails for SF names used in app/ or
 * src/ that have no entry, and fails while the fonts do not match this map.
 * Unmapped names render an empty box (dev: a dashed box + one console warning).
 */
import type { AndroidSymbol, SFSymbol } from 'expo-symbols';

export type WebSymbol = {
  /** Material Symbols name (type-checked against the list shipped with expo-symbols). */
  name: AndroidSymbol;
  /** Code point of `name` in the Material Symbols fonts. */
  codepoint: number;
  /** Draw with the Filled font (SF `.fill` variants). */
  fill: boolean;
  /**
   * Font size ÷ `size`. iOS draws SF Symbols "aspect fit" into the `size` box, so the glyph's
   * longest side equals `size`; Material glyphs sit inside padding, so they are drawn larger:
   * scale = 1 em ÷ longest side of the glyph's bounding box (400 weight).
   */
  scale: number;
};

/** Typical Material Symbols live area is 20/24 of the em box. */
const DEFAULT_SCALE = 1.2;

const outline = (name: AndroidSymbol, codepoint: number, scale = DEFAULT_SCALE): WebSymbol => ({
  name,
  codepoint,
  fill: false,
  scale,
});
const filled = (name: AndroidSymbol, codepoint: number, scale = DEFAULT_SCALE): WebSymbol => ({
  name,
  codepoint,
  fill: true,
  scale,
});

/** Every SF Symbol used in app/ and src/, with its closest Material Symbol. */
export const WEB_SYMBOLS = {
  'arrow.clockwise': outline('refresh', 0xe5d5, 1.5),
  'arrow.down.app': outline('system_update', 0xe62a, 1.09),
  'arrow.left.arrow.right': outline('swap_horiz', 0xe8d4, 1.33),
  'arrow.triangle.2.circlepath': outline('sync', 0xe627, 1.5),
  'arrow.up.left.and.arrow.down.right': outline('fullscreen', 0xe5d0, 1.33),
  'arrow.uturn.backward': outline('undo', 0xe166, 1.5),
  'barcode.viewfinder': outline('barcode_scanner', 0xe70c, 1.09),
  'bed.double.fill': filled('bed', 0xefdf),
  bell: outline('notifications', 0xe7f4),
  'bell.fill': filled('notifications', 0xe7f4),
  'bolt.heart.fill': filled('ecg_heart', 0xf6e9),
  book: outline('menu_book', 0xea19, 1.09),
  'book.fill': filled('menu_book', 0xea19, 1.09),
  'books.vertical.fill': filled('library_books', 0xe02f),
  calendar: outline('calendar_today', 0xe935),
  camera: outline('photo_camera', 0xe412),
  'camera.fill': filled('photo_camera', 0xe412),
  'chart.bar.fill': filled('bar_chart', 0xe26b, 1.5),
  'chart.line.uptrend.xyaxis': outline('monitoring', 0xf190, 1.33),
  'chart.xyaxis.line': outline('monitoring', 0xf190, 1.33),
  checklist: outline('checklist', 0xe6b1),
  checkmark: outline('check', 0xe5ca, 1.47),
  'checkmark.circle.fill': filled('check_circle', 0xe86c),
  'checkmark.seal.fill': filled('verified', 0xef76),
  'chevron.down': outline('keyboard_arrow_down', 0xe313, 2),
  'chevron.left': outline('chevron_left', 0xe5cb, 2),
  'chevron.right': outline('chevron_right', 0xe5cc, 2),
  'chevron.up': outline('keyboard_arrow_up', 0xe316, 2),
  circle: outline('circle', 0xef4a),
  'circle.fill': filled('circle', 0xef4a),
  clock: outline('schedule', 0xe8b5),
  'clock.arrow.circlepath': outline('history', 0xe889, 1.33),
  'cloud.rain.fill': filled('rainy', 0xf176),
  desktopcomputer: outline('desktop_windows', 0xe30c, 1.09),
  'doc.on.doc': outline('content_copy', 0xe14d),
  'doc.text.fill': filled('description', 0xe873),
  'drop.fill': filled('water_drop', 0xe798),
  dumbbell: outline('fitness_center', 0xeb43),
  'dumbbell.fill': filled('fitness_center', 0xeb43),
  ellipsis: outline('more_horiz', 0xe5d3, 1.5),
  'envelope.fill': filled('mail', 0xe158),
  'exclamationmark.circle': outline('error', 0xe000),
  'exclamationmark.triangle.fill': filled('warning', 0xe002, 1.09),
  eye: outline('visibility', 0xe8f4, 1.09),
  'face.smiling': outline('sentiment_satisfied', 0xe813),
  'figure.arms.open': outline('accessibility_new', 0xe92c),
  'figure.strengthtraining.traditional': outline('exercise', 0xf6e6),
  'figure.walk': outline('directions_walk', 0xe536, 1.09),
  flag: outline('flag', 0xe153, 1.33),
  'flag.checkered': outline('sports_score', 0xf06e, 1.5),
  'flag.fill': filled('flag', 0xe153, 1.33),
  'flame.fill': filled('local_fire_department', 0xef55, 1.33),
  'fork.knife': outline('restaurant', 0xe56c),
  // Google sign-in button: Material has no "G" mark; a neutral account glyph instead.
  'g.circle.fill': filled('account_circle', 0xe853),
  globe: outline('language', 0xe894),
  'gearshape.fill': filled('settings', 0xe8b8),
  'hand.raised.fill': filled('front_hand', 0xe769),
  // No clapping hands in Material Symbols; closest two-hands glyph.
  'hands.clap.fill': filled('sign_language', 0xebe5, 1.08),
  heart: outline('favorite', 0xe87d),
  'heart.fill': filled('favorite', 0xe87d),
  'heart.text.square.fill': filled('monitor_heart', 0xeaa2),
  house: outline('home', 0xe88a, 1.33),
  'house.fill': filled('home', 0xe88a, 1.33),
  'info.circle': outline('info', 0xe88e),
  ipad: outline('tablet', 0xe32f, 1.09),
  iphone: outline('smartphone', 0xe32c, 1.09),
  'key.fill': filled('key', 0xe73c, 1.09),
  'ladybug.fill': filled('bug_report', 0xe868),
  laptopcomputer: outline('laptop', 0xe31e, 1.09),
  'laptopcomputer.and.iphone': outline('devices', 0xe1b1, 1.09),
  'largecircle.fill.circle': outline('radio_button_checked', 0xe837),
  'leaf.fill': filled('eco', 0xea35, 1.41),
  'list.bullet.rectangle': outline('list_alt', 0xe0ee, 1.33),
  'note.text': outline('sticky_note_2', 0xf1fc, 1.2),
  'lock.fill': filled('lock', 0xe897, 1.14),
  'lock.shield.fill': filled('shield_lock', 0xf686),
  magnifyingglass: outline('search', 0xe8b6, 1.33),
  minus: outline('remove', 0xe15b, 1.71),
  'minus.circle': outline('do_not_disturb_on', 0xe644),
  'moon.fill': filled('bedtime', 0xef44),
  'moon.zzz.fill': filled('nights_stay', 0xea46, 1.14),
  'party.popper.fill': filled('celebration', 0xea65, 1.11),
  'pause.fill': filled('pause', 0xe034, 1.71),
  person: outline('person', 0xe7fd, 1.5),
  'person.2.fill': filled('group', 0xe7ef, 1.09),
  'person.crop.circle.fill': filled('account_circle', 0xe853),
  'person.fill': filled('person', 0xe7fd, 1.5),
  paintpalette: outline('palette', 0xe40a),
  'photo.on.rectangle': outline('photo_library', 0xe413),
  // Supplements (UI-01 line set draws a pill; this is the SymbolIcon fallback on web).
  'pills.fill': filled('pill', 0xe11f),
  'play.fill': filled('play_arrow', 0xe037, 1.71),
  'play.rectangle.fill': filled('smart_display', 0xf06a),
  plus: outline('add', 0xe145, 1.71),
  'plus.app': outline('add_to_home_screen', 0xe1fe, 1.09),
  'plus.circle.fill': filled('add_circle', 0xe147),
  'plus.forwardslash.minus': outline('calculate', 0xea5f),
  'plus.square': outline('add_box', 0xe146, 1.33),
  'questionmark.circle': outline('help', 0xe887),
  'questionmark.circle.fill': filled('help', 0xe887),
  'rectangle.portrait.and.arrow.right': outline('logout', 0xe9ba, 1.33),
  ruler: outline('straighten', 0xe41c, 1.09),
  rosette: outline('workspace_premium', 0xe7af, 1.14),
  safari: outline('explore', 0xe87a),
  scalemass: outline('weight', 0xe13d, 1.33),
  'scalemass.fill': filled('weight', 0xe13d, 1.33),
  'shield.fill': filled('shield', 0xe9e0),
  'shield.lefthalf.filled': outline('security', 0xe32a),
  'slider.horizontal.3': outline('tune', 0xe429, 1.33),
  'speaker.slash.fill': filled('volume_off', 0xe04f, 1.33),
  'speaker.wave.2.fill': filled('volume_up', 0xe050, 1.33),
  sparkles: filled('auto_awesome', 0xe65f, 1.09),
  'square.and.arrow.down': outline('download', 0xf090, 1.5),
  'square.and.arrow.up': outline('ios_share', 0xe6b8, 1.14),
  star: outline('star', 0xe838),
  'star.fill': filled('star', 0xe838),
  'sunrise.fill': filled('wb_twilight', 0xe1c6),
  target: outline('target', 0xe719),
  'text.bubble.fill': filled('chat', 0xe0b7),
  trash: outline('delete', 0xe872, 1.33),
  'trash.fill': filled('delete', 0xe872, 1.33),
  'tray.and.arrow.down.fill': filled('move_to_inbox', 0xe168, 1.33),
  'trophy.fill': filled('trophy', 0xe71a, 1.33),
  'tshirt.fill': filled('apparel', 0xef7b, 1.14),
  'wifi.slash': outline('wifi_off', 0xe648, 1),
  xmark: outline('close', 0xe5cd, 1.71),
} satisfies Partial<Record<SFSymbol, WebSymbol>>;

export type MappedSFSymbol = keyof typeof WEB_SYMBOLS;

const lookup: Partial<Record<string, WebSymbol>> = WEB_SYMBOLS;

/** Material Symbol drawn on web for an SF Symbol name, or `undefined` when unmapped. */
export function webSymbolFor(name: SFSymbol): WebSymbol | undefined {
  return Object.prototype.hasOwnProperty.call(lookup, name) ? lookup[name] : undefined;
}
