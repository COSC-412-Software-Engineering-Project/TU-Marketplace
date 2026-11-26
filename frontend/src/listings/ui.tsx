import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

export function Action({ label, onPress, secondary = false, danger = false, disabled = false }: {
  label: string; onPress: () => void; secondary?: boolean; danger?: boolean; disabled?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={[ui.button, secondary && ui.secondary, disabled && { opacity: 0.5 }]}>
    <Text style={[ui.buttonText, danger && { color: '#a51d20' }]}>{label}</Text>
  </Pressable>;
}

export function ListingPhoto({ uri, label, style }: { uri: string; label: string; style: StyleProp<ViewStyle> }) {
  const [failedUri, setFailedUri] = useState<string | null>(null);
  return <View style={[{ overflow: 'hidden', backgroundColor: '#eeeae2' }, style]}>
    {failedUri === uri ? <View style={ui.fallback}><Text>Photo unavailable</Text></View> :
      <Image source={{ uri }} accessibilityLabel={label} style={StyleSheet.absoluteFill} resizeMode="cover" onError={() => setFailedUri(uri)} />}
  </View>;
}

export const ui = StyleSheet.create({
  button: { backgroundColor: '#F5BE32', borderRadius: 10, padding: 13, alignItems: 'center', minHeight: 44 },
  secondary: { backgroundColor: '#efefeb' },
  buttonText: { fontSize: 13, fontWeight: '700', color: '#191919' },
  card: { backgroundColor: '#fff', borderRadius: 13, padding: 16, gap: 12, marginBottom: 16 },
  field: { gap: 7, marginBottom: 18 },
  label: { fontSize: 13, fontWeight: '700', color: '#191919' },
  input: { borderWidth: 1, borderColor: '#d8d8d3', borderRadius: 10, backgroundColor: '#fff', padding: 13, fontSize: 14, color: '#191919', minHeight: 46 },
  error: { color: '#a51d20', fontSize: 12, lineHeight: 18 },
  hint: { color: '#666', fontSize: 12, lineHeight: 19 },
  notice: { backgroundColor: '#fff4ce', padding: 14, borderRadius: 10, marginBottom: 16 },
  fallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
