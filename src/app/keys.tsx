// Where Google sends the page back after "Continue with Google" on the login
// (google-return.web.ts): signs the person in with Google's ID token, then,
// with the Drive permission Google gave in the same step, sets up their
// vault key the first time, or brings it to this device, with nothing to
// tap. Then Home. A key that cannot be set up here never stops the sign-in:
// Home and Settings › Security › Encryption keys offer Continue with Google.

import { useEffect, useRef, useState } from 'react';
import { View, Text, ActivityIndicator, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { driveGranted, takeGoogleReturn } from '../lib/google-return';
import { holdGoogleKeyToken } from '../lib/google-key';
import { continueWithGoogle } from '../lib/vault-keys';
import { color, radius, size, space, type } from '../constants/design';

/** How long setting up the key may hold the person here before Home. */
const KEY_WAIT_MS = 25_000;

export default function GoogleReturnScreen() {
  const router = useRouter();
  const { signInWithGoogleToken } = useAuth();
  const [step, setStep] = useState<'signing_in' | 'key'>('signing_in');
  const [problem, setProblem] = useState<string | null>(null);
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    (async () => {
      const back = takeGoogleReturn();
      if (!back) {
        router.replace('/login' as any);
        return;
      }
      const { answer, nonce } = back;
      if (answer.error || !answer.idToken) {
        setProblem(answer.error === 'access_denied'
          ? 'Google sign-in was cancelled.'
          : `Google sign-in didn't finish${answer.error ? ` (${answer.error})` : ''}.`);
        return;
      }
      const { error } = await signInWithGoogleToken(answer.idToken, nonce);
      if (error) {
        setProblem(`Google sign-in didn't work: ${error}`);
        return;
      }
      const { data } = await supabase.auth.getSession();
      const user = data.session?.user;
      if (user?.email && driveGranted(answer)) {
        setStep('key');
        holdGoogleKeyToken(user.email, answer.accessToken!, answer.expiresIn);
        try {
          await Promise.race([
            continueWithGoogle(user.id, user.email),
            new Promise((_, reject) => setTimeout(() => reject(new Error('took too long')), KEY_WAIT_MS)),
          ]);
        } catch (err) {
          // Home's card and Encryption keys offer it again.
          console.warn('[Google sign-in] The vault key was not set up at sign-in:', (err as Error)?.message ?? err);
        }
      }
      router.replace('/home' as any);
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <SafeAreaView style={styles.page} edges={['top']}>
      <View style={styles.box}>
        {problem ? (
          <>
            <Text style={styles.problem} accessibilityRole="alert">{problem}</Text>
            <TouchableOpacity style={styles.button} onPress={() => router.replace('/login' as any)} accessibilityRole="button">
              <Text style={styles.buttonText}>Back to sign in</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <ActivityIndicator color={color.primary} />
            <Text style={styles.line}>{step === 'key' ? 'Setting up your vault key…' : 'Signing you in…'}</Text>
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.background },
  box: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md, padding: space.lg },
  line: { ...type.body, color: color.textBody },
  problem: { ...type.body, color: color.danger, textAlign: 'center' },
  button: {
    minHeight: size.control, paddingHorizontal: space.lg, borderRadius: radius.control,
    backgroundColor: color.primary, alignItems: 'center', justifyContent: 'center',
  },
  buttonText: { ...type.button, color: '#FFFFFF' },
});
