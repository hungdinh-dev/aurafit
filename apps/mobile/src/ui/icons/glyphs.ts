/**
 * Line icons of UI-01 "Icon sạch" (docs/05-tracking/features/UI-01-icon-sach.md): one outline set
 * on a 24-pt grid, drawn with a 1.8 stroke, round caps and joins – the same on iOS, Android and web.
 * Lists (`ListRow`), score rows, onboarding options, the web tab bar and bare header buttons use it.
 *
 * Keys are the SF Symbol names the app already passes (`icon="drop.fill"`), so call sites do not
 * change: `.fill` names draw the outline too. Several names share a glyph where the design merges
 * them (the "Icon sạch" canvas): `gearshape.fill` → sliders, `hand.raised.fill` → padlock, …
 * Paths come from the canvas icon set; the rest are drawn on the same grid.
 *
 * Adding one: use an SF name that is in src/ui/symbolMap.ts (the web fallback for `SymbolIcon`);
 * `src/ui/__tests__/lineIcons.test.ts` fails for icons used in app/ and src/ without a glyph.
 */
import type { SFSymbol } from 'expo-symbols';

export type LineGlyph = {
  /** Stroked outline (stroke 1.8 on the 24 grid, round caps and joins). */
  d?: string;
  /** Parts painted solid in the icon colour, without a stroke (dots, filled halves, tab glyphs). */
  solid?: string;
};

// --- Shared shapes ---------------------------------------------------------------------------

const CIRCLE = 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z';
const HEART = 'M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z';
const SHIELD = 'M12 3l7.5 3v5.5c0 4.5-3.2 8.1-7.5 9.5-4.3-1.4-7.5-5-7.5-9.5V6z';
const MOON = 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z';
const PHONE = 'M8 3h8a1.5 1.5 0 0 1 1.5 1.5v15A1.5 1.5 0 0 1 16 21H8a1.5 1.5 0 0 1-1.5-1.5v-15A1.5 1.5 0 0 1 8 3zM11 18h2';
const ROUNDED_SQUARE = 'M5.5 4h13A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-13A1.5 1.5 0 0 1 5.5 4z';

const G = {
  house: { d: 'M3.5 10.5 12 3.5l8.5 7M5.5 9v11h4.5v-6h4v6h4.5V9' },
  book: { d: 'M5 5a2 2 0 0 1 2-2h12v15H7a2 2 0 0 0-2 2zM5 20a2 2 0 0 0 2 1h12M9 7.5h6' },
  dumbbell: { d: 'M7 6.5v11M17 6.5v11M4 9v6M20 9v6M7 12h10' },
  person: { d: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 21a7.5 7.5 0 0 1 15 0' },
  personCircle: { d: CIRCLE + 'M12 12.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6.6 18.4a6.5 6.5 0 0 1 10.8 0' },
  users: {
    d: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14a6 6 0 0 1 3.5 6',
  },
  plus: { d: 'M12 5v14M5 12h14' },
  plusSquare: { d: ROUNDED_SQUARE + 'M12 8.5v7M8.5 12h7' },
  xmark: { d: 'M6 6l12 12M18 6 6 18' },
  check: { d: 'M5 12.5l4.5 4.5L19 7.5' },
  chevronRight: { d: 'M9 6l6 6-6 6' },
  chevronLeft: { d: 'M15 6l-6 6 6 6' },
  chevronDown: { d: 'M6 9l6 6 6-6' },
  search: { d: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.3 15.3 20 20' },
  drop: { d: 'M12 3.5s6 6.4 6 11a6 6 0 0 1-12 0c0-4.6 6-11 6-11z' },
  moon: { d: MOON },
  moonZzz: { d: MOON + 'M15.5 4.5h3l-3 3.5h3' },
  sunrise: { d: 'M3 19h18M7 19a5 5 0 0 1 10 0M12 6v4M6.3 11.3l1.4 1.4M17.7 11.3l-1.4 1.4M3.5 15.5h2M18.5 15.5h2' },
  bed: { d: 'M3 18.5V7M3 13.5h18v5M21 13.5a3 3 0 0 0-3-3h-6.5v3M7 12a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z' },
  pulse: { d: 'M3 12h4l2.5-6 5 12 2.5-6H21' },
  checklist: { d: 'M10 6h10M10 12h10M10 18h10M4 6l1.2 1.2L7.5 5M4 12l1.2 1.2 2.3-2.2M4 18l1.2 1.2 2.3-2.2' },
  leaf: { d: 'M5 19C5 10.5 10 5 20 4c0 9-5 15-13 15zM5 19l8-8' },
  chart: { d: 'M4 4v16h16M8 15l3.5-4 3 2.5L19 8' },
  bars: { d: 'M4 20h16M7 16.5V12M12 16.5V7M17 16.5V10' },
  heart: { d: HEART },
  heartPulse: { d: HEART + 'M7.5 12h2.5l1.2-2 2 4 1.3-2h2' },
  pill: { d: 'M4.9 12.1l7.2-7.2a5 5 0 0 1 7.1 7.1l-7.2 7.2a5 5 0 0 1-7.1-7.1zM8.5 8.5l7 7' },
  seal: {
    d:
      'M12 3l2.1 1.6 2.6-.3 1 2.4 2.4 1-.3 2.6L21 12l-1.6 2.1.3 2.6-2.4 1-1 2.4-2.6-.3L12 21l-2.1-1.6-2.6.3-1-2.4-2.4-1 .3-2.6L3 12l1.6-2.1-.3-2.6 2.4-1 1-2.4 2.6.3z' +
      'M8.5 12.2l2.3 2.3 4.7-4.7',
  },
  calc: {
    d: 'M6.5 3h11A1.5 1.5 0 0 1 19 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-15A1.5 1.5 0 0 1 6.5 3zM8.5 7h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01',
  },
  sliders: { d: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4' },
  help: { d: CIRCLE + 'M9.6 9.4a2.5 2.5 0 1 1 3.4 2.4c-.6.3-1 .8-1 1.5v.4M12 17h.01' },
  info: { d: CIRCLE + 'M12 11v5.5M12 7.8h.01' },
  flame: {
    d: 'M12 21a6 6 0 0 0 6-6c0-4-3-6-4-9.5-1.5 1.5-2 3-2 4.5-1-.8-2-2-2.5-3C7.5 9 6 11.5 6 15a6 6 0 0 0 6 6z',
  },
  scale: { d: ROUNDED_SQUARE + 'M8 9.5a5.6 5.6 0 0 1 8 0L13.5 12h-3z' },
  shield: { d: SHIELD },
  shieldHalf: { d: SHIELD, solid: 'M12 3 4.5 6v5.5c0 4.5 3.2 8.1 7.5 9.5z' },
  lockShield: { d: SHIELD + 'M9.5 12.5h5v3.5h-5zM10.5 12.5v-1a1.5 1.5 0 0 1 3 0v1' },
  lock: { d: 'M6.5 11h11v9.5h-11zM8.5 11V8a3.5 3.5 0 0 1 7 0v3' },
  key: { d: 'M8 20a4.5 4.5 0 1 1 4-6.5M12 13.5L20 5.5M16.5 9l2.5 2.5M18.5 7l2 2' },
  trophy: { d: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20.5h7M10 17h4v3.5h-4z' },
  rosette: { d: 'M12 15a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11zM8.6 13.8 7.5 21l4.5-2.3 4.5 2.3-1.1-7.2' },
  sparkles: {
    d: 'M11 4l1.6 4.4L17 10l-4.4 1.6L11 16l-1.6-4.4L5 10l4.4-1.6zM18 14.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z',
  },
  star: { d: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z' },
  clock: { d: CIRCLE + 'M12 7.5V12l3 2' },
  calendar: {
    d: 'M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM4 10h16M8 3v4M16 3v4M8 14h.01M12 14h.01M16 14h.01',
  },
  target: { d: CIRCLE + 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01' },
  history: { d: 'M4 12a8 8 0 1 0 2.34-5.66M6.3 2.8v3.5h3.5M12 8v4l2.8 2' },
  smile: { d: CIRCLE + 'M8.5 14a4 4 0 0 0 7 0M9 9.5h.01M15 9.5h.01' },
  bell: { d: 'M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4' },
  food: { d: 'M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 3c-2 0-3 2.5-3 6s1.5 4 3 4v8' },
  camera: { d: 'M4 8h3l1.5-2.5h7L17 8h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z' },
  circle: { d: CIRCLE },
  // Status dot (recovery heads): lighter than the selected `radio` ring, not a 20-pt disc.
  dot: { solid: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z' },
  radio: { d: CIRCLE, solid: 'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z' },
  checkCircle: { d: CIRCLE + 'M8 12.5l2.7 2.5L16 9.5' },
  alert: { d: 'M12 4l9 16H3zM12 10v4M12 17h.01' },
  alertCircle: { d: CIRCLE + 'M12 7.5v5.5M12 16.5h.01' },
  party: { d: 'M4 20l4.5-12 7.5 7.5zM14 3.5v2M19.5 9h1.5M17.5 5.5l1.5-1.5M14.5 9.5l3-3' },
  mail: { d: 'M4 6h16v12H4zM4 7l8 6 8-6' },
  doc: { d: 'M6.5 3H14l5 5v11.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-15A1.5 1.5 0 0 1 6.5 3zM14 3v5h5M8.5 13h7M8.5 16.5h5' },
  books: { d: 'M4.5 4h4v16h-4zM8.5 4h4v16h-4zM14 5.4l3.8-1 3.7 14.5-3.8 1z' },
  list: {
    d: 'M4.5 4h15A1.5 1.5 0 0 1 21 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5v-13A1.5 1.5 0 0 1 4.5 4zM10.5 9H17M10.5 12H17M10.5 15H17M7 9h.01M7 12h.01M7 15h.01',
  },
  logout: { d: 'M10 4H5v16h5M14.5 8l4 4-4 4M18.5 12H9' },
  refresh: { d: 'M19.5 10A8 8 0 0 0 5 7M4.5 3.5V7.5h4M4.5 14A8 8 0 0 0 19 17M19.5 20.5v-4h-4' },
  // Tab "Kế hoạch" and the weekly tasks (PRG-07).
  flag: { d: 'M6 21V4M6 5h11l-2.2 3.5L17 12H6' },
  ruler: { d: 'M4 15L15 4l5 5L9 20zM8 11l2 2M11 8l2 2M14 5l2 2' },
  swap: { d: 'M7 7h12l-3-3M17 17H5l3 3' },
  trash: { d: 'M4 7h16M9.5 7V4h5v3M6 7l1 13.5h10L18 7' },
  bug: {
    d: 'M12 20.5a5 5 0 0 1-5-5V12a5 5 0 0 1 10 0v3.5a5 5 0 0 1-5 5zM12 12v8.5M9.5 7.5 8 5M14.5 7.5 16 5M7 13H4M20 13h-3M7.4 17.2l-2.6 1.6M16.6 17.2l2.6 1.6',
  },
  tshirt: { d: 'M9 3.5 4.5 5.5 2.5 10l3.5 1.5v9h12v-9l3.5-1.5-2-4.5L15 3.5a3 3 0 0 1-6 0z' },
  figure: { d: 'M12 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM4.5 9.5l7.5 1 7.5-1M12 10.5V15M12 15l-3 5.5M12 15l3 5.5' },
  walk: { d: 'M13.5 5a1.5 1.5 0 1 0-3 0a1.5 1.5 0 1 0 3 0M10 21l2-6 2.5 2.5V21M8.5 12l3-4 3 2.5 2.5.5M11.5 8l-1 6' },
  note: { d: 'M6.5 3.5h11a2 2 0 0 1 2 2V15l-5.5 5.5h-7.5a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2zM14 20.5V17a2 2 0 0 1 2-2h3.5M8.5 8.5h7M8.5 12h4.5' },
  phone: { d: PHONE },
  tablet: { d: 'M5.5 3h13A1.5 1.5 0 0 1 20 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19.5v-15A1.5 1.5 0 0 1 5.5 3zM11 18h2' },
  laptop: { d: 'M5.5 5h13A1.5 1.5 0 0 1 20 6.5V16H4V6.5A1.5 1.5 0 0 1 5.5 5zM2.5 19h19' },
  desktop: { d: 'M4.5 4h15A1.5 1.5 0 0 1 21 5.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 14.5v-9A1.5 1.5 0 0 1 4.5 4zM12 16v4M8.5 20h7' },
  devices: { d: 'M3 5.5h14v9H3zM1.5 17.5h17M18.5 9h3.5v10h-3.5z' },
  // Quick settings (UI-08): sound on / off, language, colour.
  speaker: { d: 'M4 9.5v5h3.5l4.5 4v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11' },
  speakerOff: { d: 'M4 9.5v5h3.5l4.5 4v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5' },
  globe: { d: CIRCLE + 'M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z' },
  palette: {
    d: 'M12 3a9 9 0 0 0 0 18c1.4 0 2-.9 2-1.8 0-1.3-1-1.5-1-2.6 0-.9.7-1.6 1.7-1.6H17a4 4 0 0 0 4-4C21 6.5 17 3 12 3zM7.5 12h.01M9.5 8h.01M14.5 8h.01',
  },
  // Account row "Google": a G inside a circle, in the line style (no brand colours).
  google: { d: CIRCLE + 'M16 11.5h-4M16 11.5a4 4 0 1 1-1.2-2.8' },
} satisfies Record<string, LineGlyph>;

/** Outline glyph per SF Symbol name. */
export const LINE_GLYPHS = {
  // Tabs (outline = not selected)
  house: G.house,
  'house.fill': G.house,
  book: G.book,
  'book.fill': G.book,
  flag: G.flag,
  'flag.fill': G.flag,
  dumbbell: G.dumbbell,
  'dumbbell.fill': G.dumbbell,
  person: G.person,
  'person.fill': G.person,

  // People & account
  'person.crop.circle.fill': G.personCircle,
  'person.2.fill': G.users,
  'envelope.fill': G.mail,
  'key.fill': G.key,
  'g.circle.fill': G.google,
  'lock.fill': G.lock,
  // Privacy rows: a padlock, as on the canvas ("Dữ liệu & quyền riêng tư").
  'hand.raised.fill': G.lock,
  'lock.shield.fill': G.lockShield,
  'rectangle.portrait.and.arrow.right': G.logout,
  'clock.arrow.circlepath': G.history,
  iphone: G.phone,
  ipad: G.tablet,
  laptopcomputer: G.laptop,
  desktopcomputer: G.desktop,
  'laptopcomputer.and.iphone': G.devices,
  // "Install the app": a phone, as on the canvas.
  'plus.app': G.phone,

  // Health & day
  'drop.fill': G.drop,
  'moon.fill': G.moon,
  'moon.zzz.fill': G.moonZzz,
  'sunrise.fill': G.sunrise,
  'bed.double.fill': G.bed,
  // Training row of Today / score pillar: the canvas draws a pulse line (readiness).
  'figure.strengthtraining.traditional': G.pulse,
  'figure.arms.open': G.figure,
  'figure.walk': G.walk,
  'note.text': G.note,
  'heart.fill': G.heart,
  'heart.text.square.fill': G.heart,
  'bolt.heart.fill': G.heartPulse,
  'pills.fill': G.pill,
  'checkmark.seal.fill': G.seal,
  'leaf.fill': G.leaf,
  'fork.knife': G.food,
  'flame.fill': G.flame,
  scalemass: G.scale,
  'scalemass.fill': G.scale,
  'face.smiling': G.smile,
  'camera.fill': G.camera,
  ruler: G.ruler,

  // Progress & rewards
  checklist: G.checklist,
  'chart.xyaxis.line': G.chart,
  'chart.line.uptrend.xyaxis': G.chart,
  'chart.bar.fill': G.bars,
  'trophy.fill': G.trophy,
  rosette: G.rosette,
  star: G.star,
  'star.fill': G.star,
  sparkles: G.sparkles,
  'party.popper.fill': G.party,
  'shield.fill': G.shield,
  'shield.lefthalf.filled': G.shieldHalf,
  'tshirt.fill': G.tshirt,

  // Status
  circle: G.circle,
  'circle.fill': G.dot,
  'largecircle.fill.circle': G.radio,
  checkmark: G.check,
  'checkmark.circle.fill': G.checkCircle,
  'exclamationmark.triangle.fill': G.alert,
  'exclamationmark.circle': G.alertCircle,
  'info.circle': G.info,
  'questionmark.circle': G.help,
  'questionmark.circle.fill': G.help,
  clock: G.clock,
  calendar: G.calendar,
  target: G.target,
  bell: G.bell,
  'bell.fill': G.bell,

  // Tools, documents, actions
  'gearshape.fill': G.sliders,
  // Filter button of Thêm món (nutrient filter sheet).
  'slider.horizontal.3': G.sliders,
  'speaker.wave.2.fill': G.speaker,
  'speaker.slash.fill': G.speakerOff,
  globe: G.globe,
  paintpalette: G.palette,
  magnifyingglass: G.search,
  'plus.forwardslash.minus': G.calc,
  'doc.text.fill': G.doc,
  'books.vertical.fill': G.books,
  'list.bullet.rectangle': G.list,
  'ladybug.fill': G.bug,
  plus: G.plus,
  'plus.square': G.plusSquare,
  xmark: G.xmark,
  'chevron.left': G.chevronLeft,
  'chevron.right': G.chevronRight,
  'chevron.down': G.chevronDown,
  'arrow.clockwise': G.refresh,
  'arrow.triangle.2.circlepath': G.refresh,
  'arrow.left.arrow.right': G.swap,
  trash: G.trash,
  'trash.fill': G.trash,
} satisfies Partial<Record<SFSymbol, LineGlyph>>;

/**
 * Solid glyphs for the selected tab ("icon đặc"): filled shapes without a stroke, the same size as
 * their outline. Names without an entry fall back to the outline.
 */
export const FILLED_GLYPHS = {
  'house.fill': { solid: 'M3.5 11L12 3.5l8.5 7.5V20a1 1 0 0 1-1 1H15v-6H9v6H4.5a1 1 0 0 1-1-1z' },
  'book.fill': { solid: 'M5 5a2 2 0 0 1 2-2h12v15H7a2 2 0 0 0-2 2z', d: 'M5 20a2 2 0 0 0 2 1h12' },
  'dumbbell.fill': {
    solid:
      'M5.5 6.5a1.5 1.5 0 0 1 3 0v11a1.5 1.5 0 0 1-3 0zM15.5 6.5a1.5 1.5 0 0 1 3 0v11a1.5 1.5 0 0 1-3 0zM2.5 9.5a1.5 1.5 0 0 1 3 0v5a1.5 1.5 0 0 1-3 0zM18.5 9.5a1.5 1.5 0 0 1 3 0v5a1.5 1.5 0 0 1-3 0zM8 11h8v2H8z',
  },
  'flag.fill': { solid: 'M6 5h11l-2.2 3.5L17 12H6z', d: 'M6 21V4' },
  'person.fill': { solid: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 21a7.5 7.5 0 0 1 15 0z' },
} satisfies Partial<Record<SFSymbol, LineGlyph>>;
