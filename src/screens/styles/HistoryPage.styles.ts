import { StyleSheet } from 'react-native';
import { colors, themed } from '../../theme';

export default themed(() => StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 32 },
  title: { color: colors.text, fontSize: 28, lineHeight: 34, fontWeight: '800' },
  subtitle: { color: colors.muted, fontSize: 14, marginTop: 5, marginBottom: 20 },
  summaryCard: {
    minHeight: 94,
    borderRadius: 18,
    backgroundColor: colors.accentTint,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  summaryIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryText: { flex: 1, paddingHorizontal: 12 },
  summaryTitle: { color: colors.text, fontSize: 15, fontWeight: '800' },
  summarySubtitle: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 4 },
  documentRow: {
    minHeight: 78,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    flexDirection: 'row',
    alignItems: 'center',
  },
  documentIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  documentText: { flex: 1, paddingHorizontal: 12 },
  documentTitle: { color: colors.text, fontSize: 15, fontWeight: '800' },
  documentSubtitle: { color: colors.muted, fontSize: 12, marginTop: 4 },
}));
