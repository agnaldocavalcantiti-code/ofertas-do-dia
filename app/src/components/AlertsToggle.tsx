import { StyleSheet, Switch, Text, View } from 'react-native';
import { colors, radius, space } from '../theme';

interface AlertsToggleProps {
  isOn: boolean;
  onChange: (isOn: boolean) => void;
}

export function AlertsToggle({ isOn, onChange }: AlertsToggleProps) {
  return (
    <View style={styles.row}>
      <View style={styles.texts}>
        <Text style={styles.title}>Alerta de queda de preço</Text>
        <Text style={styles.detail}>Avisa quando um favorito ficar mais barato.</Text>
      </View>
      <Switch
        value={isOn}
        onValueChange={onChange}
        trackColor={{ true: colors.primary, false: colors.subtle }}
        thumbColor={colors.onPrimary}
        accessibilityLabel="Alerta de queda de preço"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginHorizontal: space.lg,
    padding: space.md + 2,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  texts: { flex: 1 },
  title: { fontSize: 15, fontWeight: '600', color: colors.text },
  detail: { fontSize: 13, color: colors.muted, marginTop: 2 },
});
