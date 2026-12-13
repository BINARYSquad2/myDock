import { colors, themed } from '../../theme';
import { StyleSheet } from 'react-native';

const styles = themed(() => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 10,
    paddingBottom: 32,
  },
  backButton: {
    width: 44,
    height: 44,
    marginLeft: -8,
    marginBottom: 24,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: {
    marginBottom: 28,
  },
  eyebrow: {
    marginBottom: 8,
    color: colors.accent,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  title: {
    color: colors.text,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
  },
  subtitle: {
    marginTop: 8,
    color: colors.muted,
    fontSize: 14,
    lineHeight: 21,
  },
  form: {
    marginBottom: 16,
  },
  loginMethod: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 20,
  },
  loginMethodButton: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginMethodActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accentBorder,
  },
  loginMethodText: {
    color: colors.muted,
    fontSize: 14,
    fontWeight: '600',
  },
  loginMethodTextActive: {
    color: colors.accent,
  },
  inputLabel: {
    marginBottom: 8,
    color: colors.text,
    fontSize: 13,
    fontWeight: '600',
  },
  textInput: {
    minHeight: 56,
    marginBottom: 20,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    backgroundColor: colors.input,
    color: colors.text,
    fontSize: 16,
  },
  forgotPassword: {
    alignSelf: 'flex-end',
    paddingVertical: 8,
    marginTop: -12,
  },
  forgotPasswordText: {
    color: colors.accent,
    fontSize: 14,
    fontWeight: '600',
  },
  secondaryAction: {
    minHeight: 50,
    marginTop: -4,
    marginBottom: 22,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryActionText: {
    color: colors.accent,
    fontSize: 14,
    fontWeight: '600',
  },
  noticeText: {
    marginBottom: 14,
    color: colors.warning,
    fontSize: 13,
    lineHeight: 20,
  },
  primaryButton: {
    minHeight: 56,
    borderRadius: 16,
    backgroundColor: colors.solid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledButton: {
    opacity: 0.6,
  },
  primaryButtonText: {
    color: colors.onAccent,
    fontSize: 16,
    fontWeight: '700',
  },
  registerLink: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  registerLinkText: {
    color: colors.accent,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.72,
  },
}));

export default styles;
