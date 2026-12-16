// The launch offer (079): the first month of a paid plan, free, until the end
// of 28 February 2027, India time. A family vault (or a personal vault) gets
// Family Plus, a business Business Plus; once per person and once per vault,
// started by an admin. The database keeps the rules (start_launch_trial());
// these are the date and the words, shared by the app and the public site.
// The QA self-test checks the date is the one 079 inserts.
//
// Pure: no imports, so the site's build and the self-test read it in Node.

/** The offer's last day, India time. */
export const LAUNCH_OFFER_LAST_DAY = '2027-02-28';

/** When it closes: midnight at the end of the last day, India time. */
export const LAUNCH_OFFER_ENDS_AT = '2027-02-28T18:30:00Z';

/** "28 February", for the words. */
export const LAUNCH_OFFER_LAST_DAY_TEXT = '28 February';

/** Open at this moment, by the clock. The database has the last word. */
export function launchOfferOpen(now: Date = new Date()): boolean {
  return now.getTime() < Date.parse(LAUNCH_OFFER_ENDS_AT);
}

/** What the trial is called for a vault of this kind. */
export function launchTrialPlanName(business: boolean): string {
  return business ? 'Business Plus' : 'Family Plus';
}

/** The offer in one line: "Launch offer: your first month of Family Plus free, until 28 February." */
export function launchOfferLine(business = false): string {
  return `Launch offer: your first month of ${launchTrialPlanName(business)} free, until ${LAUNCH_OFFER_LAST_DAY_TEXT}.`;
}
