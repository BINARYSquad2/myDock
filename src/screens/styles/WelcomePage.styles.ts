import { colors, themed } from '../../theme';
import { StyleSheet } from 'react-native';

const styles = themed(() => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: 16,
    paddingBottom: 22,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  brandIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.solid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: {
    color: colors.text,
    fontSize: 21,
    fontWeight: '800',
    marginLeft: 10,
  },
  hero: {
    minHeight: 210,
    marginTop: 22,
    marginBottom: 12,
    borderRadius: 26,
    backgroundColor: colors.solid,
    padding: 24,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  heroDecoration: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    right: -70,
    top: -80,
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  eyebrow: {
    color: '#DCEAFF',
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 10,
  },
  title: {
    color: colors.onAccent,
    fontSize: 28,
    lineHeight: 35,
    fontWeight: '800',
  },
  subtitle: {
    color: '#E8F2FF',
    fontSize: 14,
    lineHeight: 21,
    marginTop: 12,
  },
  featureRow: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
  },
  featureIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.accentTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureText: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
    marginLeft: 11,
  },
  actions: {
    marginTop: 'auto', paddingTop: 14,
  },
  button: {
    width: '100%',
    height: 54,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButton: {
    flexDirection: 'row', gap: 10,
    backgroundColor: colors.solid,
  },
  primaryButtonText: {
    color: colors.onAccent,
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryButton: {
    marginTop: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.accentBorder,
  },
  secondaryButtonText: {
    color: colors.accent,
    fontSize: 16,
    fontWeight: '600',
  },
  registerLink: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  registerLinkText: {
    color: colors.accent,
    fontSize: 14,
    fontWeight: '700',
  },
  guestButton: {
    marginTop: 12,
    backgroundColor: colors.background,
  },
  guestButtonText: {
    color: colors.muted,
    fontSize: 15,
    fontWeight: '600',
  },
  guestNotice: {
    marginTop: 6,
    color: colors.muted,
    fontSize: 11,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.8, transform: [{ scale: 0.985 }],
  },
}));

export default styles;
