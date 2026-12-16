// Emergency cards (032) are left out of the Android app's first release.
//
// They hold blood groups, allergies, conditions and medicines, and Google
// Play treats an app with personal health records as a health app, which it
// wants published by an organisation's developer account. AskLocker's is a
// personal account (16 December 2026), so the Android app shows no
// emergency cards: no menu entry, no card on a person's page, no answer in
// Help, and their screens send anyone who reaches them Home. The website
// keeps them, and cards made there stay in the family's data. Bring them
// back with an organisation account, and the Play Console's health
// declarations (docs/google-play.md).

import { useEffect } from 'react';
import { Platform } from 'react-native';
import { router } from 'expo-router';

/** Whether this build shows emergency cards. */
export const emergencyCardsHere = Platform.OS !== 'android';

/** Sends anyone away from an emergency card screen where they are not shown. */
export function useEmergencyCardsHere(): boolean {
  useEffect(() => {
    if (!emergencyCardsHere) router.replace('/home' as any);
  }, []);
  return emergencyCardsHere;
}
