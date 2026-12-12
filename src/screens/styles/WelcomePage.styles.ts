import { colors } from '../../theme';
import { StyleSheet } from 'react-native';

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  title: {
    width: '100%',
    marginBottom: 30,
    color: colors.text,
    fontSize: 30,
    lineHeight: 38,
    fontWeight: '700',
  },
  button: {
    width: '100%',
    height: 54,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButton: {
    backgroundColor: colors.accentSoft,
  },
  primaryButtonText: {
    color: colors.accent,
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
    opacity: 0.72,
  },
});

export default styles;
