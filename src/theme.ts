export const colors = {
  background: '#F3F6F8',
  surface: '#FFFFFF',
  surfaceMuted: '#EDF3F5',
  ink: '#173042',
  inkMuted: '#6C7E8C',
  inkSoft: '#9AABB5',
  primary: '#087F7B',
  primaryDark: '#075A63',
  primarySoft: '#DDF3F0',
  navy: '#18344D',
  blue: '#2879B9',
  blueSoft: '#E6F1FA',
  coral: '#E36F5C',
  coralSoft: '#FBEAE6',
  amber: '#D98B31',
  amberSoft: '#FFF3DF',
  success: '#3C8A63',
  successSoft: '#E6F3EB',
  line: '#E3EAEE',
  white: '#FFFFFF',
  black: '#0C1721',
  overlay: 'rgba(12, 23, 33, 0.48)',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radius = {
  sm: 10,
  md: 16,
  lg: 22,
  xl: 28,
  pill: 999,
} as const;

export const shadow = {
  card: {
    shadowColor: '#173042',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.07,
    shadowRadius: 18,
    elevation: 3,
  },
} as const;

export const typography = {
  title: {
    fontSize: 28,
    fontWeight: '800' as const,
    letterSpacing: -0.6,
    color: colors.ink,
  },
  heading: {
    fontSize: 20,
    fontWeight: '700' as const,
    letterSpacing: -0.3,
    color: colors.ink,
  },
  subheading: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: colors.ink,
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.ink,
  },
  caption: {
    fontSize: 12,
    lineHeight: 18,
    color: colors.inkMuted,
  },
} as const;
