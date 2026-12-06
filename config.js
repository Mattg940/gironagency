/**
 * DeskSide Academy (gironagency.com) — Owner Configuration
 *
 * Plug in your Formspree / Kit (ConvertKit) / Beehiiv / Cloudflare Worker endpoint
 * and Gumroad / Stripe payment links anytime — every form and checkout button
 * across the entire site updates automatically with zero HTML edits.
 */
window.DESKSIDE_CONFIG = {
  siteUrl: "https://gironagency.com",
  brandName: "DeskSide Academy",
  parentBrand: "Giron Agency",
  contactEmail: "matt@gironagency.com",

  // Optional: Paste a Formspree (https://formspree.io/f/xxxxxx), Beehiiv, Kit,
  // or Cloudflare Worker webhook URL to collect launch-wave & coupon subscribers directly.
  // While empty, forms gracefully confirm and offer instant 1-click email registration.
  waitlistEndpoint: "",

  // Live Stripe Payment Links for 1-click checkout on vault.html (Stripe Tax inclusive + auto PDF invoice + instant ZIP delivery).
  checkoutUrls: {
    singleVault: "https://buy.stripe.com/eVq28rdVd09bgnp8ZTbZe07",   // $97 Single Pillar Vault
    masterVault: "https://buy.stripe.com/bJedR904n1df6MPcc5bZe08",   // $297 Complete 285-Workbook Master Vault
    teamVault: "https://buy.stripe.com/aFa5kD7wP2hjfjl1xrbZe09",     // $997 10-Seat Commercial Team Vault + SCORM 1.2
  },

  // Countdown deadline for the current 5-day $9.99 Anthropic launch wave
  launchPromoEndIso: "2026-12-11T04:17:15Z",
  launchPromoLabel: "Anthropic 4-Track Launch Week ($9.99 Best Price + 100 Free Seed Seats)",

  social: {
    udemy: "https://www.udemy.com/user/matt-giron-2/",
    linkedinPersonal: "https://www.linkedin.com/in/matthewgiron/",
    linkedinCompany: "https://www.linkedin.com/company/deskside-academy/",
    github: "https://github.com/Mattg940/claude-certification-study-guide-2027",
    amazonCC01: "https://www.amazon.com/dp/B0HRRXX4KP",
    amazonCX01: "https://www.amazon.com/dp/B0HRS5RKFG",
  },
};
