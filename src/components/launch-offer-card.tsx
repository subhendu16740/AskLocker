// Home's launch offer (079): the first month of a paid plan, free, until 28
// February 2027. Shown on a vault the person is an admin of that is on Free,
// while the offer is open and they have not had theirs; Start asks the
// server, which keeps every rule (once per person, once per vault). Not now
// hides it on this device. A vault made after the offer opened gets it
// without asking (setup-family.tsx), so this is for the personal vault and
// for vaults made before. While Home asks someone new to set up the family
// or business they said they would use (use-for-offer.tsx), the personal
// vault does not offer it: the vault they are about to make gets it.
//
// No price in the words: the Android app may not point anyone to pay.

import { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useAuth } from '../lib/auth';
import { useFamily } from '../lib/family-context';
import { forgetOnPlus, useFamilyPlan } from '../lib/family-plan';
import { fetchLaunchOffer, startLaunchTrial, type LaunchOfferStatus } from '../lib/api';
import { isBusinessVault, isPersonalVault, vaultName } from '../lib/vaults';
import { vaultTheme } from '../lib/vault-theme';
import { accountKey, storageGet, storageSet } from '../lib/storage';
import { longDate } from '../lib/dates';
import { track } from '../lib/analytics';
import { LAUNCH_OFFER_LAST_DAY_TEXT, launchTrialPlanName } from '../../supabase/functions/_shared/launch-offer';
import { color, radius, shadow, size, space, type } from '../constants/design';

export function LaunchOfferCard({ style, where = 'home' }: { style?: StyleProp<ViewStyle>; where?: 'home' | 'plans' }) {
  const { user } = useAuth();
  const { currentFamily, membership, families, uses, usesChosen } = useFamily();
  const { isFree, refresh } = useFamilyPlan();
  const [offer, setOffer] = useState<LaunchOfferStatus | null>(null);
  const [later, setLater] = useState<string | null | undefined>(undefined);
  const [setupLater, setSetupLater] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    fetchLaunchOffer().then((o) => { if (!cancelled) setOffer(o); });
    storageGet(accountKey.launchLater(user.id)).then((v) => { if (!cancelled) setLater(v); }).catch(() => setLater(null));
    storageGet(accountKey.setupLater(user.id)).then((v) => { if (!cancelled) setSetupLater(v); }).catch(() => setSetupLater(null));
    return () => { cancelled = true; };
  }, [user?.id]);

  if (!user || !currentFamily) return null;
  const business = isBusinessVault(currentFamily);
  const plan = launchTrialPlanName(business);
  const theme = vaultTheme(currentFamily);

  if (started) {
    return (
      <View style={style}>
        <View style={styles.card}>
          <Text style={styles.title}>Your free month has started</Text>
          <Text style={styles.sub}>{plan} until {started}.</Text>
          <TouchableOpacity style={styles.secondary} onPress={() => setStarted(null)} accessibilityRole="button">
            <Text style={styles.secondaryText}>OK</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // Someone new, in their personal vault, still to make the family or
  // business they chose: that vault gets the month when it is made.
  const firstKind = uses.primary;
  const madeFirst = families.some((f) => !isPersonalVault(f.families)
    && (firstKind === 'business' ? isBusinessVault(f.families) : !isBusinessVault(f.families)));
  const holding = isPersonalVault(currentFamily) && usesChosen && !madeFirst
    && (setupLater === undefined || setupLater !== firstKind);
  // On Plans it shows whatever Not now said on Home: that is where they came to look.
  const shown = offer?.open && !offer.used && membership?.role === 'admin' && isFree && !holding
    && (where === 'plans' || (later !== undefined && later !== 'later'));
  if (!shown) return null;

  const forWhom = isPersonalVault(currentFamily) ? 'your personal vault' : vaultName(currentFamily);

  const start = async () => {
    setBusy(true);
    setProblem(null);
    const result = await startLaunchTrial(currentFamily.id);
    setBusy(false);
    if (result.started) {
      forgetOnPlus();
      refresh(true).catch(() => {});
      track('launch_trial_started', { kind: business ? 'business' : 'family', where });
      setStarted(longDate(new Date(result.endsAt)));
      setOffer({ ...offer!, used: true });
      return;
    }
    if (result.reason === 'unavailable') {
      setProblem("Couldn't start it. Check your connection and try again.");
      return;
    }
    // used, has_plan, closed, not_admin: nothing to offer here any more.
    setOffer({ ...offer!, used: true });
  };

  return (
    <View style={style}>
      <View style={[styles.card, { borderColor: theme.business ? '#F3D9A4' : '#FDE68A' }]}>
        <Text style={styles.badge}>★ Launch offer</Text>
        <Text style={styles.title}>A month of {plan}, free</Text>
        <Text style={styles.sub}>For {forWhom}. No card needed. Until {LAUNCH_OFFER_LAST_DAY_TEXT}.</Text>
        {problem && <Text style={styles.problem}>{problem}</Text>}
        <View style={styles.buttons}>
          <TouchableOpacity
            style={[styles.primary, { backgroundColor: theme.primary }]}
            onPress={start}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={`Start a free month of ${plan}`}
          >
            {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryText}>Start free month</Text>}
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.secondary}
            onPress={() => { setLater('later'); storageSet(accountKey.launchLater(user.id), 'later'); }}
            accessibilityRole="button"
          >
            <Text style={styles.secondaryText}>Not now</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: color.surface, borderRadius: radius.card, padding: space.lg, gap: space.md,
    borderWidth: 1, borderColor: '#FDE68A', ...shadow.card,
  },
  badge: { ...type.overline, color: '#B45309' },
  title: type.heading,
  sub: type.caption,
  problem: { ...type.caption, color: '#B91C1C' },
  buttons: { flexDirection: 'row', gap: space.sm },
  primary: { flex: 1, minHeight: size.control, borderRadius: radius.control, backgroundColor: color.primary, alignItems: 'center', justifyContent: 'center' },
  primaryText: { ...type.button, color: '#FFFFFF' },
  secondary: {
    flex: 1, minHeight: size.control, borderRadius: radius.control, borderWidth: 1, borderColor: color.border,
    alignItems: 'center', justifyContent: 'center', backgroundColor: color.surface,
  },
  secondaryText: { ...type.button, color: color.textBody },
});
