export type BookingStep =
  | 'branch'
  | 'service'
  | 'staff'
  | 'slot'
  | 'patient'
  | 'confirm'
  | 'result';

export function getPreviousBookingStep(step: BookingStep): BookingStep {
  switch (step) {
    case 'service':
      return 'branch';
    case 'staff':
      return 'service';
    case 'slot':
      return 'staff';
    case 'patient':
      return 'slot';
    case 'confirm':
      return 'patient';
    default:
      return step;
  }
}
