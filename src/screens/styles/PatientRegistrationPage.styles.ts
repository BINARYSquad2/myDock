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
    paddingBottom: 32,
  },
  backButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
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
    marginBottom: 22,
    color: colors.muted,
    fontSize: 14,
    lineHeight: 21,
  },
  label: {
    marginBottom: 7,
    color: colors.text,
    fontSize: 13,
    fontWeight: '600',
  },
  pickerButton: {
    minHeight: 50,
    marginBottom: 18,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pickerValue: {
    flex: 1,
    marginRight: 10,
    color: colors.text,
    fontSize: 15,
  },
  pickerPlaceholder: {
    flex: 1,
    marginRight: 10,
    color: colors.muted,
    fontSize: 15,
  },
  textInput: {
    minHeight: 50,
    marginBottom: 18,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 13,
    color: colors.text,
    fontSize: 15,
  },
  fieldHint: {
    marginTop: -12,
    marginBottom: 18,
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
  },
  segmentedControl: {
    marginBottom: 18,
    padding: 4,
    borderRadius: 12,
    backgroundColor: colors.input,
    flexDirection: 'row',
  },
  segment: {
    flex: 1,
    minHeight: 42,
    paddingHorizontal: 6,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentActive: {
    backgroundColor: colors.surface,
  },
  segmentText: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: '600',
  },
  segmentTextActive: {
    color: colors.text,
  },
  notice: {
    marginTop: 2,
    marginBottom: 16,
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
  },
  submitButton: {
    minHeight: 52,
    marginTop: 10,
    borderRadius: 15,
    backgroundColor: colors.solid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitButtonText: {
    color: colors.onAccent,
    fontSize: 15,
    fontWeight: '700',
  },
  loading: {
    minHeight: 120,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 10,
    color: colors.muted,
    fontSize: 14,
  },
  errorCard: {
    padding: 16,
    borderRadius: 14,
    backgroundColor: colors.warningSoft,
  },
  errorText: {
    marginBottom: 10,
    color: colors.warning,
    fontSize: 13,
    lineHeight: 19,
  },
  retryButton: {
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryButtonText: {
    color: colors.accent,
    fontWeight: '700',
  },
  successCard: {
    paddingTop: 12,
  },
  successId: {
    marginBottom: 12,
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(17, 24, 39, 0.42)',
  },
  modalDismiss: {
    ...StyleSheet.absoluteFill,
  },
  modalCard: {
    maxHeight: '75%',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 28,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: colors.surface,
  },
  modalTitle: {
    marginBottom: 14,
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  modalOption: {
    minHeight: 48,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    justifyContent: 'center',
  },
  modalOptionText: {
    color: colors.text,
    fontSize: 15,
  },
  pressed: {
    opacity: 0.72,
  },
}));

export default styles;
