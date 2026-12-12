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
  roleCard: {
    minHeight: 82,
    marginBottom: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E8EDF4',
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  roleIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: '#EDF4FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  doctorIcon: {
    backgroundColor: '#EAF8F3',
  },
  roleText: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  roleTitle: {
    color: '#25334A',
    fontSize: 16,
    fontWeight: '600',
  },
  roleDescription: {
    marginTop: 4,
    color: '#77869A',
    fontSize: 12,
    lineHeight: 17,
  },
  forwardArrow: {
    transform: [{ rotate: '180deg' }],
  },
  pressed: {
    opacity: 0.72,
  },
});

export default styles;
