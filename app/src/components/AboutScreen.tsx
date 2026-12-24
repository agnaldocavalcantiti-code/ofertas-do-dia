import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, space } from '../theme';

const PRIVACY_URL = 'https://agnaldocavalcantiti-code.github.io/ofertas-do-dia/privacidade.html';

interface AboutScreenProps {
  onOpenLink: (url: string) => void;
  /** Controle do alerta; ausente onde o alerta não existe (web). */
  alerts?: ReactNode;
}

export function AboutScreen({ onOpenLink, alerts }: AboutScreenProps) {
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.brand} accessibilityRole="header">
        Sobre
      </Text>
      {alerts}
      <View style={styles.section}>
        <Text style={styles.title}>Como funciona</Text>
        <Text style={styles.text}>
          Reunimos promoções de lojas online e atualizamos a lista várias vezes ao dia. A compra é feita no site ou app
          da loja. Confira o preço final antes de pagar, porque ele pode mudar.
        </Text>
      </View>
      <View style={styles.section}>
        <Text style={styles.title}>Links de afiliado</Text>
        <Text style={styles.text}>
          Este app contém links de afiliado. Podemos receber comissão pelas compras, sem custo extra para você. O app
          não é oficial de nenhuma loja.
        </Text>
      </View>
      <Pressable style={styles.link} onPress={() => onOpenLink(PRIVACY_URL)} accessibilityRole="link">
        <Text style={styles.linkText}>Política de Privacidade</Text>
        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
      </Pressable>
      <Text style={styles.version}>Versão {Constants.expoConfig?.version ?? ''}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: space.xl },
  brand: {
    fontSize: 34,
    fontWeight: '800',
    color: colors.text,
    letterSpacing: -1,
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
    paddingBottom: space.md,
  },
  section: { paddingHorizontal: space.lg, paddingTop: space.lg },
  title: { fontSize: 17, fontWeight: '700', color: colors.text },
  text: { fontSize: 15, lineHeight: 22, color: colors.muted, marginTop: space.xs },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: space.xl,
    marginHorizontal: space.lg,
    minHeight: 52,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairline,
  },
  linkText: { fontSize: 15, fontWeight: '600', color: colors.text },
  version: { fontSize: 12, color: colors.muted, paddingHorizontal: space.lg, paddingTop: space.lg },
});
