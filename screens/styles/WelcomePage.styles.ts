import { StyleSheet } from 'react-native';

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  content: {
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  title: {
    marginTop: 54,
    marginBottom: 30,
    color: '#1D2C46',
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
    backgroundColor: '#F5CED7',
  },
  primaryButtonText: {
    color: '#A12C48',
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryButton: {
    marginTop: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#AFCBFF',
  },
  secondaryButtonText: {
    color: '#3978DB',
    fontSize: 16,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.72,
  },
});

export default styles;
