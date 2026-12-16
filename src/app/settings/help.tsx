// Settings › Help & FAQ — short answers, a way to send feedback, and how to
// reach the team. Keep the answers true of the app as it is: what Family Plus
// costs and how to pay follow the payments function's answer (044).

import { useMemo, useState } from 'react';
import { ScrollView, View, Text, TouchableOpacity, Linking, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SUPPORT_EMAIL, SUPPORT_PHONE } from '../../lib/app-info';
import {
  DEFAULT_PLAN_LIMITS, FREE_PERSON_STORAGE_LABEL, businessPrice,
  MAX_FILE_BYTES, PLUS_FOR_SALE, formatBytes, freeVaultsText,
  plusPrice,
} from '../../lib/plans';
import { usePaymentsStatus } from '../../lib/family-plan';
import { lockAfterText } from '../../lib/app-lock';
import type { PaymentsStatus } from '../../lib/api';
import { ScreenHeader } from '../../components/screen-header';
import { Card, CardTitle, Body, PrimaryButton, screenStyles } from '../../components/settings-ui';
import { color, radius, shadow, space, type } from '../../constants/design';
import { useVaultTheme } from '../../lib/vault-theme';
import { sellsInApp } from '../../lib/selling';
import { emergencyCardsHere } from '../../lib/emergency-here';

function faq(payments: PaymentsStatus | null): { q: string; a: string }[] {
  const forSale = payments?.available ?? PLUS_FOR_SALE;
  // The Android app names no price and no way to pay (src/lib/selling.ts).
  const familyPlans = sellsInApp
    ? `Family Plus is ${plusPrice('inr')} or ${plusPrice('inr', 'yearly')} in India (${plusPrice('usd')} or ${plusPrice('usd', 'yearly')} elsewhere), with ${DEFAULT_PLAN_LIMITS.members.plus} members and ${formatBytes(DEFAULT_PLAN_LIMITS.plus)}. Family Pro is ${plusPrice('inr', 'monthly', 'family_pro')} or ${plusPrice('inr', 'yearly', 'family_pro')} (${plusPrice('usd', 'monthly', 'family_pro')} or ${plusPrice('usd', 'yearly', 'family_pro')}), with ${DEFAULT_PLAN_LIMITS.familyPro.members} members and ${formatBytes(DEFAULT_PLAN_LIMITS.familyPro.storage)}.`
    : `Family Plus has ${DEFAULT_PLAN_LIMITS.members.plus} members and ${formatBytes(DEFAULT_PLAN_LIMITS.plus)}. Family Pro has ${DEFAULT_PLAN_LIMITS.familyPro.members} members and ${formatBytes(DEFAULT_PLAN_LIMITS.familyPro.storage)}.`;
  return [
    {
      q: 'How do I add a document?',
      a: 'Tap Upload, then Scan, Browse Files or Gallery. Browse Files takes PDFs, photos, Excel files (.xlsx) and CSVs. With ★ Family Plus, you can also add them From Gmail on a computer.',
    },
    {
      q: 'What is my personal vault?',
      a: 'Your own vault. Nobody else can join it. To share documents, create a family in Settings › Your vaults, or accept an invitation.',
    },
    {
      q: 'How do I see or delete documents?',
      a: 'On Home, tap the document count or See all. Tap the bin to delete one, or Select to delete several. You can only delete documents you added, and deleting can\'t be undone.',
    },
    {
      q: 'How do I find something?',
      a: 'Tap the round Ask button and ask in your own words, like "When does Mom\'s passport expire?". AskLocker searches all your vaults and shows which document the answer came from. For a faster answer, pick one vault under Search in.',
    },
    {
      q: 'How many questions can I ask?',
      a: `On Free, each person can ask ${DEFAULT_PLAN_LIMITS.questions.free} questions a month, typed or spoken. The count starts again on the 1st. ★ Family Plus gives the family ${count(DEFAULT_PLAN_LIMITS.familyQuestions)} a month to share, and Family Pro ${count(DEFAULT_PLAN_LIMITS.familyPro.questions)}. A question counts even when nothing is found, unless something went wrong on our side.`,
    },
    {
      q: 'Are there other limits?',
      a: `Files can be up to ${MAX_FILE_BYTES / (1024 * 1024)} MB. On Free, you can add ${DEFAULT_PLAN_LIMITS.uploadsPerDay.free} documents a day (${DEFAULT_PLAN_LIMITS.uploadsPerDay.plus} with ★ Family Plus) and create ${freeVaultsText(DEFAULT_PLAN_LIMITS)} besides your personal vault. Saved chats, the family tree, share links and invitations have caps too, and AskLocker tells you if you reach one.`,
    },
    {
      q: 'Can I ask by speaking?',
      a: 'Yes. Turn on Voice assistant in Settings › Accessibility, then tap the mic on Ask and speak. It works on every plan, in English, Hindi and the other languages there. Each answer uses one of your questions.',
    },
    {
      q: 'How do I sign in?',
      a: 'Tap Continue with Google. The first time, this creates your account. There\'s no AskLocker password to remember.',
    },
    {
      q: 'Can I sign in with my fingerprint or face?',
      a: `Yes, on the web app. Sign in with Google once, then turn on Fingerprint sign-in in Settings › Security on each device. AskLocker then locks when it opens and after ${lockAfterText} away, and your fingerprint unlocks it.`,
    },
    {
      q: 'Who can see my documents?',
      a: 'Your family, and anyone you send a share link to. Documents aren\'t end-to-end encrypted, so the people who run AskLocker can open them too. See Settings › Privacy.',
    },
    {
      q: 'How do I share with someone outside the family?',
      a: 'Open the document, tap Share, then Make a link. Anyone with the link can open that document for 1 or 7 days, or 30 with ★ Family Plus, until you turn it off. Sharing works on the web app for now.',
    },
    {
      q: 'How do I add someone to my family?',
      a: `If you're an admin, open Manage Family, tap Add and type the Google email they sign in with. They must have signed in to AskLocker once, and they join when they accept. A family can have ${DEFAULT_PLAN_LIMITS.members.free} members on Free, ${DEFAULT_PLAN_LIMITS.members.plus} with ★ Family Plus and ${DEFAULT_PLAN_LIMITS.familyPro.members} with Family Pro, counting pending invitations.`,
    },
    {
      q: 'Can I use AskLocker for my business?',
      a: `Yes. In Settings › Your vaults, turn on Business and tap Create a business. A business has its own plans: ${sellsInApp ? `Plus for ${DEFAULT_PLAN_LIMITS.business.business_plus.members} people, ${businessPrice('business_plus')}. Pro for ${DEFAULT_PLAN_LIMITS.business.business_pro.members}, ${businessPrice('business_pro')}. Enterprise for ${DEFAULT_PLAN_LIMITS.business.business_enterprise.members}, ${businessPrice('business_enterprise')}. Ask for one in Settings › Feedback.` : `Plus for ${DEFAULT_PLAN_LIMITS.business.business_plus.members} people, Pro for ${DEFAULT_PLAN_LIMITS.business.business_pro.members} and Enterprise for ${DEFAULT_PLAN_LIMITS.business.business_enterprise.members}.`} Started in a family vault? An admin can tap Make it a business there.`,
    },
    {
      q: 'How do I delete a vault?',
      a: 'Go to Settings › Your vaults and tap Delete under it. Only its owner, who created it, can delete a family or a business. Everyone in it loses it, so type its name to confirm.',
    },
    {
      q: 'I\'ve been invited to a family. What now?',
      a: 'You\'ll find the invitation on Home and in Manage Family. Tap Accept to join, or Decline. You can leave a family any time from Manage Family.',
    },
    {
      q: 'Who is in the family tree?',
      a: 'Everyone in your family, even people without an account. A green phone on someone\'s picture means they use AskLocker. Mark a document as someone\'s, then ask by relation or nickname, like "Nani\'s pension papers".',
    },
    {
      q: 'Someone in our tree just joined. How do I link them?',
      a: 'If you\'re an admin, open them in the family tree, tap Link to their AskLocker account and type their Google email. Once they accept, they keep their place and documents. If they show up twice, linking makes them one.',
    },
    {
      q: 'What is an emergency card?',
      a: 'It holds a person\'s blood group, allergies, medicines, doctor, insurance and people to call. Open Emergency cards from the menu to show a doctor, and tap any number to call it. Everyone in the family can see it, and an admin or the person can change it.',
    },
    {
      q: 'How much space do we get?',
      a: `On Free, each person can add ${FREE_PERSON_STORAGE_LABEL}, saved chats included. ★ Family Plus gives the vault you pay for ${formatBytes(DEFAULT_PLAN_LIMITS.plus)} and Family Pro ${formatBytes(DEFAULT_PLAN_LIMITS.familyPro.storage)}, shared by everyone in it. If a paid plan ends while a vault is over its free space, you have ${DEFAULT_PLAN_LIMITS.graceDays} days to renew or delete documents, or the newest ones above it are removed.`,
    },
    {
      q: 'How do reminders work?',
      a: 'On Free, whoever adds a document gets one reminder, 30 days before it expires. With ★ Family Plus or Pro, everyone in the family is reminded 90, 30 and 7 days before, and on the day, and on each birthday in the family tree. To get them on your phone or computer, turn them on in Settings › Notifications.',
    },
    {
      q: 'What does ★ Family Plus mean?',
      a: `It marks what the paid plans for the whole family add${forSale || !sellsInApp ? '' : ', coming soon'}. ${familyPlans} Both add more questions, 30-day share links, reminders for everyone, reading Hindi and other Indian languages, and Gmail import.`,
    },
    ...(forSale && sellsInApp ? [{
      q: 'How do I pay for Family Plus or Pro?',
      a: `Open Family Plus from the menu, choose Plus or Pro, then a month or a year. You pay through Razorpay by UPI, card or net banking, and AskLocker never sees your card or UPI details. Nothing renews by itself. For now, you can pay only on the web app${payments?.currencies.includes('USD') ? '' : ', in Indian rupees'}.`,
    }] : []),
    {
      q: 'How do I delete my account?',
      a: 'In Settings › Security, tap Delete account. It goes right away, with your personal vault and any family only you manage. Documents you added to other families stay there, so delete any you want gone first.',
    },
    {
      q: 'Can I rely on the answers?',
      a: 'Answers are written by AI and can be wrong, so check the document before you rely on one. AskLocker isn\'t a backup. Keep the originals of important papers.',
    },
    {
      q: 'Why can\'t AskLocker find something in my document?',
      a: 'Blurry or dark photos are hard to read. Retake the photo in good light. If your documents use another language, add it in Settings › Document languages (★ Family Plus). The Android app reads photos in English only.',
    },
  ];
}

/** 2000 → "2,000"; null (no number) → "no limit". */
function count(n: number | null): string {
  return n == null ? 'no limit' : String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

// In Business mode the answers are a business's: its plans (Plus, Pro and
// Enterprise), its team and records, never Family Plus or the family tree.
function businessFaq(): { q: string; a: string }[] {
  const L = DEFAULT_PLAN_LIMITS;
  const plus = L.business.business_plus;
  const pro = L.business.business_pro;
  const ent = L.business.business_enterprise;
  return [
    {
      q: 'How do I add a record?',
      a: 'Tap Upload, then Scan, Browse Files or Gallery. Browse Files takes PDFs, photos, Excel files (.xlsx) and CSVs. If you have more than one business, you choose which one it goes to. With ★ Plus, you can also bring records in From Gmail on a computer.',
    },
    {
      q: 'How do I see or delete records?',
      a: 'On Home, tap the document count or See all. Admins can delete any record, and everyone else only what they added. Deleting can\'t be undone.',
    },
    {
      q: 'How do I find something?',
      a: 'Tap the round Ask button and ask in your own words, like "When is the shop licence due for renewal?". AskLocker searches your business records and shows which document the answer came from.',
    },
    {
      q: 'How many questions can I ask?',
      a: `On Free, each person can ask ${L.questions.free} questions a month, typed or spoken. ★ Plus gives the business ${count(plus.questions)} a month to share, Pro ${count(pro.questions)} and Enterprise ${ent.questions == null ? 'no monthly limit' : count(ent.questions)}. A question counts even when nothing is found, unless something went wrong on our side.`,
    },
    {
      q: 'Are there other limits?',
      a: `Files can be up to ${MAX_FILE_BYTES / (1024 * 1024)} MB. Each person can add ${L.uploadsPerDay.free} documents a day on Free and ${plus.uploadsPerDay} on a paid plan. On Free, you can create ${freeVaultsText(L)} besides your personal vault.`,
    },
    {
      q: 'Can I ask by speaking?',
      a: 'Yes. Turn on Voice assistant in Settings › Accessibility, then tap the mic on Ask and speak. It works on every plan, in English, Hindi and the other languages there. Each answer uses one of your questions.',
    },
    {
      q: 'How do I add someone to my team?',
      a: `If you're an admin, open Manage team, tap Add and type the Google email they sign in with. They must have signed in to AskLocker once, and they join when they accept. Free has room for ${L.freeBusinessMembers} people, Plus ${plus.members}, Pro ${pro.members} and Enterprise ${ent.members}.`,
    },
    {
      q: 'How much space do we get?',
      a: `On Free, each person can add ${FREE_PERSON_STORAGE_LABEL}. ★ Plus gives the business ${formatBytes(plus.storage)}, Pro ${formatBytes(pro.storage)} and Enterprise ${formatBytes(ent.storage)}, shared by everyone in it. If a paid plan ends, nothing is removed, but you can't add records until you renew.`,
    },
    {
      q: 'How do reminders work?',
      a: 'With ★ Plus, Pro or Enterprise, everyone in the business is reminded 90, 30 and 7 days before a record expires, and on the day. To get them on your phone or computer, turn them on in Settings › Notifications.',
    },
    {
      q: 'What does ★ Plus mean?',
      a: sellsInApp
        ? `It marks what the paid plans add. Plus is ${businessPrice('business_plus')}, Pro ${businessPrice('business_pro')} and Enterprise ${businessPrice('business_enterprise')}. Every paid plan also reads Hindi and other Indian languages. To get one, open Plans from the menu and tap Ask us.`
        : 'It marks what the paid plans add: more people, more space, more questions, renewals and bills due, and reading Hindi and other Indian languages. Plans shows them side by side.',
    },
    {
      q: 'How do I share with someone outside the business?',
      a: 'Open the document, tap Share, then Make a link. Anyone with the link can open that document for 1 or 7 days, or 30 with ★ Plus, until you turn it off. Sharing works on the web app for now.',
    },
    {
      q: 'Who can see our records?',
      a: 'Your team, and anyone you send a share link to. Records aren\'t end-to-end encrypted, so the people who run AskLocker can open them too. See Settings › Privacy.',
    },
    {
      q: 'How do I delete a business?',
      a: 'Go to Settings › Your vaults and tap Delete under it. Only its owner, who created it, can delete it. Everyone in it loses it, so type its name to confirm.',
    },
    {
      q: 'How do I delete my account?',
      a: 'In Settings › Security, tap Delete account. If you\'re the last admin of a business, make someone else an admin or delete the business first. A business never goes with an account.',
    },
    {
      q: 'Can I rely on the answers?',
      a: 'Answers are written by AI and can be wrong, so check the record before you rely on one. AskLocker isn\'t a backup. Keep the originals of important papers.',
    },
    {
      q: 'Why can\'t AskLocker find something in my record?',
      a: 'Blurry or dark photos are hard to read. Retake the photo in good light. If your records use another language, add it in Settings › Document languages (★ Plus). The Android app reads photos in English only.',
    },
  ];
}

export default function HelpScreen() {
  // Settings follows the mode, Family or Business (the drawer's switch).
  const theme = useVaultTheme();
  const [open, setOpen] = useState<number | null>(null);
  const payments = usePaymentsStatus();
  const items = useMemo(() => (theme.business ? businessFaq() : faq(payments))
    // Emergency cards are not in the Android app's first release (emergency-here.ts).
    .filter((x) => emergencyCardsHere || !/emergency card/i.test(x.q)), [payments, theme.business]);

  return (
    <SafeAreaView style={screenStyles.safe} edges={['top']}>
      <ScreenHeader title="Help & FAQ" fallback="/settings" />
      <ScrollView contentContainerStyle={screenStyles.body}>
        <Text style={styles.sectionTitle}>Questions people ask</Text>
        <View style={styles.faqCard}>
          {items.map((item, i) => {
            const expanded = open === i;
            return (
              <View key={item.q} style={[styles.faqItem, i > 0 && styles.faqBorder]}>
                <TouchableOpacity
                  style={styles.faqQuestion}
                  onPress={() => setOpen(expanded ? null : i)}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                >
                  <Text style={styles.faqQ}>{item.q}</Text>
                  <Feather name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={theme.secondary} />
                </TouchableOpacity>
                {expanded && <Text style={styles.faqA}>{item.a}</Text>}
              </View>
            );
          })}
        </View>

        <Card>
          <CardTitle icon="send">Send us feedback</CardTitle>
          <Body>Something wrong, or an idea? Tell us.</Body>
          <PrimaryButton label="Send feedback" icon="edit-3" onPress={() => router.push('/settings/feedback' as any)} />
        </Card>

        {/* Only when there is somewhere else to reach us: otherwise it is Send feedback again. */}
        {(!!SUPPORT_EMAIL || !!SUPPORT_PHONE) && (
        <Card>
          <CardTitle icon="phone">Contact us</CardTitle>
          {!!SUPPORT_EMAIL && (
            <TouchableOpacity
              style={styles.contactRow}
              onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)}
              accessibilityRole="link"
            >
              <Feather name="mail" size={16} color={theme.primary} />
              <Text style={[styles.contactText, { color: theme.primary }]}>{SUPPORT_EMAIL}</Text>
            </TouchableOpacity>
          )}
          {!!SUPPORT_PHONE && (
            <TouchableOpacity
              style={styles.contactRow}
              onPress={() => Linking.openURL(`tel:${SUPPORT_PHONE.replace(/[^\d+]/g, '')}`)}
              accessibilityRole="link"
            >
              <Feather name="phone" size={16} color={theme.primary} />
              <Text style={[styles.contactText, { color: theme.primary }]}>{SUPPORT_PHONE}</Text>
            </TouchableOpacity>
          )}
        </Card>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  sectionTitle: { ...type.overline, marginLeft: space.xs },
  faqCard: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    ...shadow.card,
  },
  faqItem: { paddingHorizontal: space.lg },
  faqBorder: { borderTopWidth: 1, borderTopColor: color.divider },
  faqQuestion: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingVertical: 10 },
  faqQ: { ...type.label, flex: 1 },
  faqA: { ...type.body, paddingBottom: space.lg },
  contactRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 44 },
  contactText: { ...type.label, color: color.primary },
});
