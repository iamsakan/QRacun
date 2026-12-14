import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, spacing } from '../theme';

// Prazen zaslon; vsebina pride v naslednjih korakih.
export default function CustomerEditScreen() {
  return (
    <View style={styles.screen}>
      <Text style={styles.text}>Stranka</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: spacing, backgroundColor: colors.background },
  text: { fontFamily: fonts.medium, fontSize: 16, color: colors.muted },
});
