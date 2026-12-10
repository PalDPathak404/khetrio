export const colors = {
  forest900: '#143326',
  forest700: '#1B4332',
  ivory50: '#FBF9F4',
  ivory100: '#F4EFE6',
  sage200: '#DCE5DD',
  sage600: '#52725D',
  gold500: '#C58B2A',
  gold100: '#F8EED8',
  ink900: '#1C2420',
  statusSuccess: '#1E6B43',
  statusSuccessBg: '#E8F4ED',
  statusWarning: '#9A630A',
  statusWarningBg: '#FEF4E2',
  statusDanger: '#A62B21',
  statusDangerBg: '#FDECEA',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const radii = {
  sm: 6,
  md: 10,
  lg: 14,
  pill: 9999,
} as const;

export const typography = {
  captionMinPx: 14,
  bodyMinPx: 16,
  cardTitlePx: 18,
  sectionHeadingPx: 20,
  displayMobilePx: 24,
  displayWebPx: 28,
} as const;

export const touchTargets = {
  mobileMinDp: 48,
  webMinPx: 44,
  voiceButtonDp: 56,
} as const;

export const tokens = {
  colors,
  spacing,
  radii,
  typography,
  touchTargets,
} as const;

export type KhetrioTokens = typeof tokens;
export type KhetrioColorName = keyof typeof colors;
