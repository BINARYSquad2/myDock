const light = {
  background: '#F4F8FC',
  surface: '#FFFFFF',
  text: '#102A43',
  muted: '#6B7C93',
  accent: '#0877F9',
  accentSoft: '#DCEEFF',
  accentTint: '#EEF6FF',
  accentBorder: '#B9D7FF',
  border: '#DDE7F2',
  borderSubtle: '#EAF0F6',
  input: '#F7FAFD',
  secondary: '#13B8A6',
  secondaryTint: '#E7F8F5',
  danger: '#D94A64',
  dangerSoft: '#FFF0F3',
  warning: '#F2A93B',
  warningSoft: '#FFF7E8',
  success: '#22A06B',
  successTint: '#EAF8F1',
  onAccent: '#FFFFFF',
  solid: '#0877F9',
};
const dark: typeof light = {
  background: '#0C1625', surface: '#152539', input: '#0E1C2D',
  text: '#F0F6FF', muted: '#B1C2D6', accent: '#78BBFF', solid: '#1168C7',
  onAccent: '#FFFFFF', accentSoft: '#23456B', accentTint: '#193655', accentBorder: '#37628C',
  border: '#334B63', borderSubtle: '#263A50', secondary: '#51DECB', secondaryTint: '#123D40',
  danger: '#FF94A7', dangerSoft: '#462437', warning: '#FFCA74', warningSoft: '#46351E',
  success: '#63DBAB', successTint: '#123E37',
};

export const colors = { ...light };
const rebuild = new Set<() => void>();

// Keep module-level style references stable when changing palettes.
export function themed<T extends object>(create: () => T): T {
  const styles = { ...create() };
  rebuild.add(() => Object.assign(styles, create()));
  return styles;
}

export function setPalette(isDark: boolean) {
  Object.assign(colors, isDark ? dark : light);
  rebuild.forEach(refresh => refresh());
}
