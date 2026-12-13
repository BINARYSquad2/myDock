import { StyleSheet } from 'react-native';
import { colors } from '../../theme';

export default StyleSheet.create({
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  icon: {
    width: 64,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    backgroundColor: colors.accentTint,
  },
  title: {
    marginTop: 16,
    color: colors.text,
    fontSize: 20,
    fontWeight: '800',
  },
  message: {
    marginTop: 8,
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
});
