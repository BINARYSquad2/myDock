import { createContext } from 'react';
import type { Role } from '../screens/types';

export const Session = createContext<{ role: Role | null; setRole: (role: Role | null) => void }>({
  role: null, setRole: () => {},
});
