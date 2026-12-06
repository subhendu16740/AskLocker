// Settings › Your vaults: every vault this person is in, family vaults and
// business vaults apart (the owner's ask, 18 October 2026), so Manage Family
// only manages the people in one. Tapping a vault opens it. An admin's
// actions sit under its row: Make it a business (054) and Delete — by the
// vault's owner only, family or business (057; the screen tells another
// admin who that is), a personal vault never, since it goes with the account.
//
// Above them, what the welcome question asked (welcome.tsx), as two switches,
// Family and Business (the owner's ask, 25 October 2026): both on puts the
// Family | Business switch in the menu.

import { useCallback, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, Platform } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFamily, otherMode, type AppMode, type Uses } from '../../lib/family-context';
import { isBusinessVault, isPersonalVault, vaultIcon, vaultName, vaultSubtitle } from '../../lib/vaults';
import { BUSINESS_THEME, FAMILY_THEME, type VaultTheme } from '../../lib/vault-theme';
import { track } from '../../lib/analytics';
import { useAuth } from '../../lib/auth';
import { fetchVaultOwners } from '../../lib/api';
import { isProduction } from '../../lib/environment';
import { fetchLockingAllowed } from '../../lib/e2e-api';
import { lockedVaults } from '../../lib/vault-lock';
import { ScreenHeader } from '../../components/screen-header';
import { Muted, Status, Toggle, screenStyles } from '../../components/settings-ui';
import { color, radius, shadow, size, space, type } from '../../constants/design';
import type { FamilyWithMembership } from '../../lib/database.types';

type Action = { label: string; icon: string; onPress: () => void; danger?: boolean };

function VaultRow({ vault, open, theme, first, onOpen, actions }: {
  vault: FamilyWithMembership; open: boolean; theme: VaultTheme; first: boolean;
  onOpen: () => void; actions: Action[];
}) {
  const name = vaultName(vault.families);
  return (
    <View style={[!first && styles.rowBorder]}>
      <TouchableOpacity
        style={styles.row}
        onPress={onOpen}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${vaultSubtitle(vault)}${open ? ', open now' : ''}. Open`}
      >
        <View style={[styles.iconWrap, { backgroundColor: theme.tint }]}>
          <Feather name={vaultIcon(vault.families)} size={16} color={theme.primary} />
        </View>
        <View style={styles.text}>
          <Text style={styles.name} numberOfLines={1}>{name}</Text>
          <Text style={styles.sub} numberOfLines={1}>{vaultSubtitle(vault)}</Text>
        </View>
        {open
          ? <Text style={[styles.openTag, { color: theme.primary }]}>Open</Text>
          : <Feather name="chevron-right" size={16} color="#9CA3AF" />}
      </TouchableOpacity>
      {actions.length > 0 && (
        <View style={styles.actions}>
          {actions.map((a) => (
            <TouchableOpacity
              key={a.label}
              style={styles.action}
              onPress={a.onPress}
              accessibilityRole="button"
              accessibilityLabel={`${a.label}: ${name}`}
              hitSlop={6}
            >
              <Feather name={a.icon as any} size={14} color={a.danger ? color.danger : theme.primary} />
              <Text style={[styles.actionText, { color: a.danger ? color.danger : theme.primary }]}>{a.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
}

function CreateRow({ kind, theme }: { kind: 'family' | 'business'; theme: VaultTheme }) {
  return (
    <TouchableOpacity
      style={[styles.row, styles.rowBorder]}
      onPress={() => router.push(`/setup-family?kind=${kind}` as any)}
      activeOpacity={0.7}
      accessibilityRole="button"
    >
      <View style={[styles.iconWrap, { backgroundColor: theme.tint }]}>
        <Feather name="plus" size={16} color={theme.primary} />
      </View>
      <Text style={[styles.createText, { color: theme.primary }]}>
        {kind === 'business' ? 'Create a business' : 'Create a family'}
      </Text>
    </TouchableOpacity>
  );
}

const LABEL = { family: 'Family', business: 'Business' } as const;

const KINDS = [
  { mode: 'family', line: 'Your personal vault and family vaults', icon: 'users', theme: FAMILY_THEME },
  { mode: 'business', line: 'Business vaults for your work', icon: 'briefcase', theme: BUSINESS_THEME },
] as const;

// Family and Business, each On or Off, as the welcome question set them
// (Family, Business, or both for Both). One always stays on. Turning off the
// one AskLocker opens in makes the other the first.
function UsesCard() {
  const { uses, setUses, families } = useFamily();
  const [problem, setProblem] = useState(false);
  const isOn = (m: AppMode) => uses.both || uses.primary === m;
  const toggle = (m: AppMode, on: boolean) => {
    if (on === isOn(m)) return;
    const other = otherMode(m);
    if (!on && !isOn(other)) return;
    const next: Uses = on ? { primary: uses.primary, both: true } : { primary: other, both: false };
    setProblem(false);
    track('uses_chosen', { primary: next.primary, both: next.both, where: 'settings' });
    setUses(next).catch(() => setProblem(true));
    // Business mode needs a business: with Family off and none yet, make one.
    if (next.primary === 'business' && !next.both && !families.some((f) => isBusinessVault(f.families))) {
      router.push('/setup-family?kind=business' as any);
    }
  };
  return (
    <View style={styles.group}>
      <Text style={styles.groupTitle}>How you use AskLocker</Text>
      <View style={styles.groupCard}>
        {KINDS.map((k, i) => {
          const on = isOn(k.mode);
          const last = on && !isOn(otherMode(k.mode));
          return (
            <View key={k.mode} style={[styles.row, i > 0 && styles.rowBorder]}>
              <View style={[styles.iconWrap, { backgroundColor: k.theme.tint }]}>
                <Feather name={k.icon} size={16} color={k.theme.primary} />
              </View>
              <View style={styles.text}>
                <Text style={styles.name}>{LABEL[k.mode]}</Text>
                <Text style={styles.sub}>{last ? `Turn on ${LABEL[otherMode(k.mode)]} to turn this off` : k.line}</Text>
              </View>
              <Toggle value={on} onChange={(v) => toggle(k.mode, v)} disabled={last} track={k.theme.secondary} label={LABEL[k.mode]} />
            </View>
          );
        })}
        <View style={[styles.usesNote, styles.rowBorder]}>
          <Muted>With both on, the menu has a Family | Business switch.</Muted>
          {problem && <Status kind="error">Saved on this device. AskLocker saves it to your account next time it opens.</Status>}
        </View>
      </View>
    </View>
  );
}

export default function VaultsScreen() {
  const { families, currentFamily, switchFamily, refreshFamilies, uses } = useFamily();
  const { user } = useAuth();
  // Who owns each vault (068); null before 068, when every admin is offered the move.
  const [owners, setOwners] = useState<Record<string, string> | null>(null);
  // Locked vaults (071), test builds only: where locking is allowed, and which are locked.
  const [lockingAllowed, setLockingAllowed] = useState(false);
  const [locked, setLocked] = useState<Set<string>>(new Set());
  useFocusEffect(useCallback(() => {
    refreshFamilies().catch(() => {});
    fetchVaultOwners().then(setOwners).catch(() => setOwners(null));
    if (!isProduction) {
      fetchLockingAllowed().then(setLockingAllowed).catch(() => setLockingAllowed(false));
      lockedVaults(true).then(setLocked).catch(() => undefined);
    }
  }, [refreshFamilies]));

  const familyVaults = [
    ...families.filter((f) => isPersonalVault(f.families)),
    ...families.filter((f) => !isPersonalVault(f.families) && !isBusinessVault(f.families)),
  ];
  const businessVaults = families.filter((f) => isBusinessVault(f.families));

  const open = (id: string) => {
    switchFamily(id);
    router.replace('/home' as any);
  };

  const lockAction = (v: FamilyWithMembership): Action[] => {
    // Only the owner locks a vault (071), only in a test build where locking
    // is allowed, and only on the web: the phone app has no locked vaults yet.
    if (Platform.OS !== 'web' || isProduction || v.role !== 'admin' || !owners || owners[v.family_id] !== user?.id) return [];
    if (!lockingAllowed && !locked.has(v.family_id)) return [];
    return [{
      label: locked.has(v.family_id) ? 'Locked' : 'Lock it', icon: 'lock',
      onPress: () => router.push({ pathname: '/lock-vault', params: { family: v.family_id } } as any),
    }];
  };

  const actionsFor = (v: FamilyWithMembership): Action[] => [...lockAction(v), ...otherActions(v)];

  const otherActions = (v: FamilyWithMembership): Action[] => {
    if (isPersonalVault(v.families) || v.role !== 'admin') return [];
    const remove: Action = {
      label: 'Delete', icon: 'trash-2', danger: true,
      onPress: () => router.push({ pathname: '/delete-vault', params: { family: v.family_id } } as any),
    };
    if (isBusinessVault(v.families)) return [remove];
    // Only the owner makes a family a business (068).
    if (owners && owners[v.family_id] !== user?.id) return [remove];
    return [
      {
        label: 'Make it a business', icon: 'briefcase',
        onPress: () => router.push({ pathname: '/make-business', params: { family: v.family_id } } as any),
      },
      remove,
    ];
  };

  const section = (title: string, list: FamilyWithMembership[], kind: 'family' | 'business') => {
    const theme = kind === 'business' ? BUSINESS_THEME : FAMILY_THEME;
    return (
      <View key={kind} style={styles.group}>
        <Text style={[styles.groupTitle, { color: theme.primary }]}>{title}</Text>
        <View style={styles.groupCard}>
          {list.length === 0 && (
            <View style={styles.empty}>
              <Muted>{kind === 'business' ? 'No business vault yet.' : 'No family vault yet.'}</Muted>
            </View>
          )}
          {list.map((v, i) => (
            <VaultRow
              key={v.family_id}
              vault={v}
              first={i === 0}
              open={v.family_id === currentFamily?.id}
              theme={theme}
              onOpen={() => open(v.family_id)}
              actions={actionsFor(v)}
            />
          ))}
          <CreateRow kind={kind} theme={theme} />
        </View>
      </View>
    );
  };

  const sections = [
    section('Family vaults', familyVaults, 'family'),
    section('Business vaults', businessVaults, 'business'),
  ];

  return (
    <SafeAreaView style={screenStyles.safe} edges={['top']}>
      <ScreenHeader title="Your vaults" fallback="/settings" />
      <ScrollView contentContainerStyle={styles.body}>
        <UsesCard />
        {uses.primary === 'business' ? sections.reverse() : sections}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  body: { paddingVertical: space.lg, paddingBottom: 40 },
  group: { paddingHorizontal: space.lg, marginBottom: space.lg },
  groupTitle: { ...type.overline, marginBottom: space.sm, marginLeft: space.xs },
  groupCard: { backgroundColor: color.surface, borderRadius: radius.card, ...shadow.card },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: space.md,
    paddingHorizontal: space.lg, paddingVertical: 10, minHeight: size.row,
  },
  rowBorder: { borderTopWidth: 1, borderTopColor: color.divider },
  iconWrap: { width: size.iconBox, height: size.iconBox, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0 },
  name: type.label,
  sub: type.caption,
  openTag: { ...type.caption, fontWeight: '600' },
  actions: {
    flexDirection: 'row', flexWrap: 'wrap', gap: space.lg,
    paddingLeft: space.lg + size.iconBox + space.md, paddingRight: space.lg, paddingBottom: space.md, marginTop: -space.xs,
  },
  action: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 32 },
  actionText: { ...type.caption, fontWeight: '600' },
  createText: { ...type.label, fontWeight: '600' },
  empty: { paddingHorizontal: space.lg, paddingVertical: space.md },
  usesNote: { paddingHorizontal: space.lg, paddingVertical: space.md, gap: space.sm },
});
