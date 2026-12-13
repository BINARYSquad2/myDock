import { useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { colors } from '../theme';
import { ui } from './VisitTools';

type Props = { title: string; subtitle?: string; children: ReactNode; initial?: boolean };

export default function Disclosure({ title, subtitle, children, initial = false }: Props) {
  const [open, setOpen] = useState(initial);
  const Icon = open ? ChevronUp : ChevronDown;
  return <View style={[ui.card, { paddingVertical: 0 }]}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }}
      onPress={() => setOpen(value => !value)}
      style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1, minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 })}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={[ui.title, { fontSize: 16 }]}>{title}</Text>
        {!!subtitle && <Text style={ui.meta}>{subtitle}</Text>}
      </View>
      <Icon size={20} color={colors.accent}/>
    </Pressable>
    {open && <View style={{ gap: 8, borderTopWidth: 1, borderColor: colors.border, paddingVertical: 12 }}>{children}</View>}
  </View>;
}
