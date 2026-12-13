import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import { Database } from './database.types';
import { captureGoogleReturn, RETURN_PATH } from './google-return';

// Google's answer to the sign-in that also sets up the vault key comes back
// after /keys's `#` (google-return.web.ts). Taken out of the address before
// the client is made, so supabase-js never reads Google's tokens as its own.
captureGoogleReturn();

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

// Conditionally require AsyncStorage only on native to avoid SSR "window is not defined" error
let nativeStorage: any = undefined;
if (Platform.OS !== 'web') {
  nativeStorage = require('@react-native-async-storage/async-storage').default;
}

export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    ...(nativeStorage ? { storage: nativeStorage } : {}),
    autoRefreshToken: true,
    persistSession: true,
    // Supabase's own test for a sign-in in the address, but never on /keys,
    // whose address is Google's answer, not Supabase's.
    detectSessionInUrl: Platform.OS === 'web'
      ? (url: URL, params: Record<string, string>) => url.pathname !== RETURN_PATH
        && Boolean(params.access_token || params.error || params.error_description || params.error_code)
      : false,
    // PKCE: a sign-in comes back as ?code=, which only the browser that
    // started it can exchange (its verifier is in this device's storage). The
    // implicit flow took tokens from the address, so a link carrying someone
    // else's tokens signed whoever opened it into that account.
    flowType: 'pkce',
  },
});
