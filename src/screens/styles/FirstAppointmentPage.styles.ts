import { colors } from '../../theme';
import { StyleSheet } from 'react-native';

const styles = StyleSheet.create({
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
    marginBottom: 18,
    marginLeft: -8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    color: colors.text,
    fontSize: 27,
    lineHeight: 34,
    fontWeight: '700',
  },
  stepCount: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '600',
  },
  progressTrack: {
    height: 4,
    marginTop: 14,
    marginBottom: 16,
    overflow: 'hidden',
    borderRadius: 2,
    backgroundColor: colors.border,
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
    backgroundColor: colors.accent,
  },
  demoBanner: {
    marginBottom: 20,
    paddingVertical: 9,
    paddingHorizontal: 11,
    borderRadius: 10,
    backgroundColor: colors.warningSoft,
  },
  demoBannerText: {
    color: colors.warning,
    fontSize: 12,
    lineHeight: 17,
  },
  stepTitle: {
    marginBottom: 6,
    color: colors.text,
    fontSize: 19,
    fontWeight: '700',
  },
  stepDescription: {
    marginBottom: 16,
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
  },
  choiceCard: {
    minHeight: 68,
    marginBottom: 9,
    padding: 13,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  choiceCardSelected: {
    borderColor: colors.accent,
    backgroundColor: colors.accentTint,
  },
  choiceText: {
    flex: 1,
    marginRight: 12,
  },
  choiceTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  choiceDetail: {
    marginTop: 4,
    color: colors.muted,
    fontSize: 12,
    lineHeight: 17,
  },
  radio: {
    width: 19,
    height: 19,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioSelected: {
    borderColor: colors.accent,
  },
  radioDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.accent,
  },
  inputLabel: {
    marginBottom: 7,
    color: colors.text,
    fontSize: 13,
    fontWeight: '600',
  },
  textInput: {
    height: 50,
    marginBottom: 17,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 13,
    color: colors.text,
    fontSize: 15,
  },
  inlineOptions: {
    flexDirection: 'row',
    marginBottom: 17,
  },
  inlineOption: {
    minHeight: 42,
    marginRight: 8,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineOptionSelected: {
    borderColor: colors.accent,
    backgroundColor: colors.accentTint,
  },
  inlineOptionText: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: '500',
  },
  inlineOptionTextSelected: {
    color: colors.accent,
    fontWeight: '700',
  },
  privacyNote: {
    marginTop: -3,
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
  },
  summaryCard: {
    marginBottom: 6,
    padding: 15,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
  },
  summaryRow: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  summaryLabel: {
    color: colors.muted,
    fontSize: 12,
  },
  summaryValue: {
    marginTop: 4,
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  errorText: {
    marginTop: 10,
    color: colors.danger,
    fontSize: 13,
  },
  continueButton: {
    height: 54,
    marginTop: 18,
    borderRadius: 16,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  continueButtonText: {
    color: colors.accent,
    fontSize: 15,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.72,
  },
});

export default styles;
