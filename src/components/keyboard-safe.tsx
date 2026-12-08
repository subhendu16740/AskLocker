// Keeps a screen's fields and buttons above the keyboard in the phone app.
//
// Android draws the app behind the keyboard (edge-to-edge, Expo SDK 55), so
// the window no longer shrinks when the keyboard opens and a field near the
// foot of a screen ends up under it. This pads the screen by the keyboard's
// height instead. On the web the browser does it, so it adds nothing there.

import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

export function KeyboardSafe({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  if (Platform.OS === 'web') return <>{children}</>;
  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.fill, style]}>
      {children}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
