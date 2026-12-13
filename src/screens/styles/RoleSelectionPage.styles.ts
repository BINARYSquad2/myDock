import { colors, themed } from '../../theme';
import { StyleSheet } from 'react-native';

const styles = themed(() => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  content: {
    paddingHorizontal: 24,
    paddingTop: 10,
  },
  backButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
    marginLeft: -8,
  },
  title: {
    color: colors.text,
    fontSize: 27,
    lineHeight: 34,
    fontWeight: '700',
  },
  subtitle: {
    marginTop: 8,
    marginBottom: 24,
    color: colors.muted,
    fontSize: 14,
    lineHeight: 21,
  },
  roleCard: {
    minHeight: 82,
    marginBottom: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
  },
  roleIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: colors.accentTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doctorIcon: {
    backgroundColor: colors.accentTint,
  },
  roleText: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  roleTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  roleDescription: {
    marginTop: 4,
    color: colors.muted,
    fontSize: 12,
    lineHeight: 17,
  },
  forwardArrow: {
    transform: [{ rotate: '180deg' }],
  },
  pressed: {
    opacity: 0.72,
  },
}));

export default styles;
