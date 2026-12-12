import { StyleSheet } from 'react-native';

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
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
    color: '#1D2C46',
    fontSize: 27,
    lineHeight: 34,
    fontWeight: '700',
  },
  subtitle: {
    marginTop: 8,
    marginBottom: 24,
    color: '#77869A',
    fontSize: 14,
    lineHeight: 21,
  },
  methodSwitch: {
    marginBottom: 22,
    padding: 4,
    borderRadius: 12,
    backgroundColor: '#F0F3F8',
    flexDirection: 'row',
  },
  methodOption: {
    flex: 1,
    minHeight: 40,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  methodOptionActive: {
    backgroundColor: '#FFFFFF',
  },
  methodText: {
    color: '#77869A',
    fontSize: 13,
    fontWeight: '600',
  },
  methodTextActive: {
    color: '#25334A',
  },
  inputLabel: {
    marginBottom: 7,
    color: '#25334A',
    fontSize: 13,
    fontWeight: '600',
  },
  textInput: {
    height: 50,
    marginBottom: 18,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#E1E7EF',
    borderRadius: 13,
    color: '#25334A',
    fontSize: 15,
  },
  helpText: {
    marginTop: -8,
    marginBottom: 8,
    color: '#77869A',
    fontSize: 13,
    lineHeight: 19,
  },
  secondaryAction: {
    height: 48,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#C9D9F4',
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryActionText: {
    color: '#3978DB',
    fontSize: 14,
    fontWeight: '600',
  },
  noticeText: {
    marginTop: -2,
    color: '#A14D20',
    fontSize: 13,
    lineHeight: 19,
  },
  continueButton: {
    height: 52,
    marginTop: 18,
    borderRadius: 15,
    backgroundColor: '#4A8BFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  continueButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.72,
  },
});

export default styles;
