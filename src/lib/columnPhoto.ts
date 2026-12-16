import catalog from "./column-photos.json";

const overrides: Record<string, string> = catalog.overrides;
const descriptions: Record<string, string> = catalog.alt;
const rules = catalog.rules.map(([id, pattern]) => ({ id, pattern: new RegExp(pattern) }));

export function columnPhoto(slug: string) {
  const id = overrides[slug] ?? rules.find(({ pattern }) => pattern.test(slug))?.id ?? catalog.default;
  return photo(id);
}

function photo(id: string) {
  const base = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/assets/column-photos/${id}`;
  return { image: base + "-1200.webp?v=1", thumbnail: base + "-480.webp?v=1", alt: descriptions[id] };
}

const blogRules: [RegExp, string][] = [
  [/employment-certificate|separation-certificate|new-hire-documents/, "legal"],
  [/maternity-leave-90-days|daily-worker-three|registration-timing/, "planning"],
  [/mail-order-business/, "commerce"],
  [/shutdown-allowance|business-closure/, "storefront"],
  [/business-credit-card/, "online-filing"],
  [/severance-pay-calculation/, "tax"],
  [/daily-worker-withholding/, "pay-envelope"],
  [/maternity|parental|childcare|paternity/, "family-leave"],
  [/commercial-lease|rent-arrears|key-money|lease-restoration|building-use|premises/, "lease-keys"],
  [/rent-vat|holiday-gift|expense|receipt|vat-input|bookkeeping|credit-card/, "tax-receipts"],
  [/night-|night$|overtime|52-hours|working-time|standby/, "night-hours"],
  [/break-time|hours-worker|weekly-holiday|lateness|compensatory|annual-leave-calculation/, "shift-plan"],
  [/leave|filing-schedule|enrollment-deadline|invoice-issuance|public-holiday/, "planning"],
  [/shutdown|advance-request|minimum-wage|payment-rules|pay-calculation|payslip|deduction|bonus|tax-free|ordinary-wage|dismissal-notice-pay/, "pay-envelope"],
  [/privacy|cctv|records-retention/, "security"],
  [/workplace-injury|work-rules|dismissal|labor-contract|fire-liability|unfair|fixed-term|arrears|claim|scam/, "legal"],
  [/employment-certificate|harassment|workplace|hiring|new-hire|resignation-notice|freelancer-vs|probation|part-time/, "staff-meeting"],
  [/withholding-rate|tax-filing|interim-return|business-.*report|registration|bank-account|correction|taxpayer-threshold|mail-order|wage-report|settlement-employer/, "online-filing"],
  [/four-insurance-rates|withholding|tax|settlement|vat|card-fee|pension-choice|late-filing/, "tax"],
  [/restaurant|food-handler/, "restaurant"],
  [/baemin|delivery/, "commerce"],
  [/rent-to-sales|breakeven|sales-ratio/, "analytics"],
  [/promotion-channels/, "shop-marketing"],
  [/place-ranking/, "local-search"],
  [/experience-group/, "reviews"],
  [/marketing-agency/, "ads"],
  [/insurance|resignation|separation|severance|unemployment/, "consultation"],
];

export function blogPhoto(slug: string) {
  const id = blogRules.find(([pattern]) => pattern.test(slug))?.[1];
  return id ? photo(id) : columnPhoto(slug);
}
