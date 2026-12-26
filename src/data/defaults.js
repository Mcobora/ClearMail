/**
 * Default categories, auto-categorization rules, and curated sample inbox.
 * All sample unsubscribe URLs use RFC 2606 example domains so nothing accidental
 * is ever triggered while testing demo data.
 */

export const CATEGORY_PALETTE = [
  { key: 'work', label: 'Forest Teal', fg: 'var(--cat-work)', bg: 'var(--cat-work-bg)' },
  { key: 'newsletters', label: 'Steel Blue', fg: 'var(--cat-newsletters)', bg: 'var(--cat-newsletters-bg)' },
  { key: 'receipts', label: 'Warm Amber', fg: 'var(--cat-receipts)', bg: 'var(--cat-receipts-bg)' },
  { key: 'promotions', label: 'Terracotta', fg: 'var(--cat-promotions)', bg: 'var(--cat-promotions-bg)' },
  { key: 'social', label: 'Muted Rose', fg: 'var(--cat-social)', bg: 'var(--cat-social-bg)' },
  { key: 'notifications', label: 'Slate Stone', fg: 'var(--cat-notifications)', bg: 'var(--cat-notifications-bg)' },
  { key: 'personal', label: 'Sage Olive', fg: 'var(--cat-personal)', bg: 'var(--cat-personal-bg)' },
];

export const DEFAULT_CATEGORIES = [
  { id: 'work', name: 'Work & Priority', colorKey: 'work', system: true, description: 'Projects, teammates, and client threads' },
  { id: 'newsletters', name: 'Newsletters', colorKey: 'newsletters', system: true, description: 'Digests, essays, and recurring briefings' },
  { id: 'receipts', name: 'Receipts & Billing', colorKey: 'receipts', system: true, description: 'Invoices, renewals, and payment confirmations' },
  { id: 'promotions', name: 'Promotions', colorKey: 'promotions', system: true, description: 'Sales, coupons, and retail marketing' },
  { id: 'social', name: 'Social & Community', colorKey: 'social', system: true, description: 'Comments, mentions, and group updates' },
  { id: 'notifications', name: 'Notifications', colorKey: 'notifications', system: true, description: 'Security alerts, shipping, and system notices' },
  { id: 'personal', name: 'Personal', colorKey: 'personal', system: true, description: 'Friends, family, and direct conversations' },
];

export const DEFAULT_RULES = [
  { id: 'r-receipts-subject', label: 'Invoices & receipts', field: 'subject', pattern: 'invoice', categoryId: 'receipts', enabled: true },
  { id: 'r-receipts-pay', label: 'Payment confirmations', field: 'subject', pattern: 'receipt', categoryId: 'receipts', enabled: true },
  { id: 'r-receipts-renew', label: 'Renewal notices', field: 'subject', pattern: 'renewal', categoryId: 'receipts', enabled: true },
  { id: 'r-promo-off', label: 'Discount percentages', field: 'subject', pattern: '% off', categoryId: 'promotions', enabled: true },
  { id: 'r-promo-sale', label: 'Flash sales', field: 'subject', pattern: 'sale', categoryId: 'promotions', enabled: true },
  { id: 'r-news-digest', label: 'Weekly digests', field: 'subject', pattern: 'digest', categoryId: 'newsletters', enabled: true },
  { id: 'r-news-issue', label: 'Newsletter issues', field: 'subject', pattern: 'issue #', categoryId: 'newsletters', enabled: true },
  { id: 'r-news-brief', label: 'Morning briefings', field: 'subject', pattern: 'briefing', categoryId: 'newsletters', enabled: true },
  { id: 'r-social-comment', label: 'Community mentions', field: 'subject', pattern: 'mentioned you', categoryId: 'social', enabled: true },
  { id: 'r-notif-ship', label: 'Order shipping updates', field: 'subject', pattern: 'shipped', categoryId: 'notifications', enabled: true },
  { id: 'r-notif-sec', label: 'Security sign-in alerts', field: 'subject', pattern: 'security alert', categoryId: 'notifications', enabled: true },
  { id: 'r-work-domain', label: 'Internal team domain', field: 'domain', pattern: 'harborlabs.example', categoryId: 'work', enabled: true },
];

function hoursAgo(h) {
  return new Date(Date.now() - h * 60 * 60 * 1000).toISOString();
}

export function createSampleEmails() {
  return [
    {
      id: 'em-01',
      fromName: 'Amara Osei',
      fromEmail: 'amara.osei@harborlabs.example',
      toEmail: 'you@harborlabs.example',
      subject: 'Q1 Roadmap review — need sign-off before Friday',
      date: hoursAgo(1.5),
      read: false,
      starred: true,
      archived: false,
      categoryId: 'work',
      priority: 'high',
      headers: {
        'Message-ID': '<q1-roadmap-01@harborlabs.example>',
      },
      body: `Hi team,

I uploaded the revised Q1 roadmap deck incorporating feedback from design and customer support. The main change is moving offline sync into Milestone 2 so we can stabilize onboarding latency in January first.

Please review slides 4 through 9 and leave your approval or blockers by Friday at 4:00 PM. We also need to confirm whether the analytics export ships behind a feature flag for enterprise workspaces.

Once signed off, engineering will lock the sprint plan on Monday morning.`,
    },
    {
      id: 'em-02',
      fromName: 'Morning Ledger',
      fromEmail: 'briefing@morningledger.example',
      toEmail: 'you@inbox.example',
      subject: 'Daily Briefing: Central banks pause rates, cloud spend shifts to inference',
      date: hoursAgo(3),
      read: false,
      starred: false,
      archived: false,
      categoryId: 'newsletters',
      priority: 'low',
      weeklyRate: 5.0,
      headers: {
        'List-ID': 'daily.morningledger.example',
        'List-Unsubscribe': '<https://morningledger.example/unsubscribe?token=ml-9102>, <mailto:unsub@morningledger.example?subject=unsubscribe>',
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        Precedence: 'bulk',
      },
      body: `Good morning, here are the three developments worth five minutes today.

Central banks across Europe and East Africa signaled a cautious hold on benchmark rates through Q1, giving mid-sized exporters steadier borrowing costs after eighteen months of volatility.

Enterprise cloud budgets are shifting rapidly from model training toward production inference. Surveys of 420 CTOs show inference now accounts for 61% of total AI infrastructure spend, up from 34% last year.

Small-format electric delivery vans crossed a 22% cost-per-mile advantage over diesel equivalents in dense metro corridors, pushing two major logistics fleets to accelerate depot upgrades.

You are receiving this email because you subscribed to Morning Ledger Daily.`,
    },
    {
      id: 'em-03',
      fromName: 'Northwind Apparel',
      fromEmail: 'deals@northwind-shop.example',
      toEmail: 'you@inbox.example',
      subject: '40% OFF winter essentials — final 12 hours!',
      date: hoursAgo(5),
      read: false,
      starred: false,
      archived: false,
      categoryId: 'promotions',
      priority: 'low',
      weeklyRate: 4.5,
      headers: {
        'List-ID': 'promos.northwind-shop.example',
        'List-Unsubscribe': '<https://northwind-shop.example/optout?u=4481>',
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        Precedence: 'bulk',
      },
      body: `Your winter favorites just dropped to our lowest price of the season. Take 40% off merino sweaters, waterproof shells, and travel packs through midnight tonight using code WARM40.

Free express shipping automatically applies on orders over $75, and holiday returns stay open until January 31.

Shop now before your size sells out!

Manage your email preferences or unsubscribe anytime below.`,
    },
    {
      id: 'em-04',
      fromName: 'CloudScale Billing',
      fromEmail: 'billing@cloudscale.example',
      toEmail: 'you@inbox.example',
      subject: 'Invoice #CS-2026-1184 for December usage ($48.00)',
      date: hoursAgo(7),
      read: false,
      starred: false,
      archived: false,
      categoryId: 'receipts',
      priority: 'normal',
      headers: {
        'Auto-Submitted': 'auto-generated',
      },
      body: `Your monthly CloudScale statement is ready. Total amount due is $48.00 for compute, object storage, and managed PostgreSQL usage between December 1 and December 25.

Payment will be charged automatically to Visa ending in 4829 on January 3. No action is needed unless you want to switch billing cards or update your VAT number before that date.

Download your itemized PDF invoice from the Billing Dashboard under Statements.`,
    },
    {
      id: 'em-05',
      fromName: 'Pixel & Type Weekly',
      fromEmail: 'editors@pixeltype.example',
      toEmail: 'you@inbox.example',
      subject: 'Issue #142: Designing calmer interfaces & variable serif pairings',
      date: hoursAgo(11),
      read: true,
      starred: true,
      archived: false,
      categoryId: 'newsletters',
      priority: 'low',
      weeklyRate: 1.0,
      headers: {
        'List-ID': 'weekly.pixeltype.example',
        'List-Unsubscribe': '<https://pixeltype.example/unsub/142-ab>',
        Precedence: 'list',
      },
      body: `This week we studied six high-utility tools that traded visual noise for crisp typographic hierarchy.

The biggest takeaway: editorial serif headlines paired with restrained sans-serif UI controls consistently improved reading comprehension and reduced perceived clutter in user testing.

We also collected 12 open-source spacing systems, a guide to accessible dark-mode contrast without harsh pure black, and a breakdown of micro-interactions under 180ms.

You're receiving this because you signed up for Pixel & Type Weekly.`,
    },
    {
      id: 'em-06',
      fromName: 'GitTrail Notifications',
      fromEmail: 'noreply@gittrail.example',
      toEmail: 'you@inbox.example',
      subject: 'David Kim mentioned you in PR #418 (Refactor parser retry logic)',
      date: hoursAgo(14),
      read: false,
      starred: false,
      archived: false,
      categoryId: 'social',
      priority: 'normal',
      weeklyRate: 6.0,
      headers: {
        'List-ID': 'activity.gittrail.example',
        'List-Unsubscribe': '<mailto:unsubscribe+pr418@gittrail.example?subject=mute-thread>',
        Precedence: 'list',
      },
      body: `David Kim (@dkim) left a review comment on Pull Request #418:

"Looks much cleaner after extracting the backoff helper. Could you please add a unit test covering HTTP 429 Retry-After headers before we merge?"

Two checks passed on Node 20 and Node 22. Please review the thread and reply when ready.`,
    },
    {
      id: 'em-07',
      fromName: 'Kora Outdoor Gear',
      fromEmail: 'hello@koragear.example',
      toEmail: 'you@inbox.example',
      subject: 'Weekend flash sale: save $60 on ultralight tents',
      date: hoursAgo(20),
      read: false,
      starred: false,
      archived: false,
      categoryId: 'promotions',
      priority: 'low',
      weeklyRate: 3.5,
      headers: {
        'List-ID': 'marketing.koragear.example',
        'List-Unsubscribe': '<https://koragear.example/unsubscribe?id=881>, <mailto:optout@koragear.example>',
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        Precedence: 'bulk',
      },
      body: `Trail season starts early. For the next 48 hours save $60 on all two-person ultralight tents and 25% on insulated sleeping pads.

Members earn double points on every purchase placed this weekend. No coupon required — discounts appear automatically at checkout.

To opt out of promotional emails, visit https://koragear.example/unsubscribe?id=881.`,
    },
    {
      id: 'em-08',
      fromName: 'Account Security',
      fromEmail: 'security@harborlabs.example',
      toEmail: 'you@harborlabs.example',
      subject: 'Security alert: new sign-in from Linux Chrome',
      date: hoursAgo(24),
      read: true,
      starred: false,
      archived: false,
      categoryId: 'notifications',
      priority: 'high',
      headers: {
        'Auto-Submitted': 'auto-generated',
      },
      body: `We detected a new sign-in to your HarborLabs account from Chrome on Linux on December 25 at 07:42 UTC.

If this was you, no further action is needed. If you do not recognize this activity, please reset your password immediately and review your active API tokens under Security Settings.`,
    },
    {
      id: 'em-09',
      fromName: 'Elena Alvarez',
      fromEmail: 'elena.alvarez@gmail.example',
      toEmail: 'you@inbox.example',
      subject: 'Coffee catch-up next Thursday?',
      date: hoursAgo(28),
      read: false,
      starred: false,
      archived: false,
      categoryId: 'personal',
      priority: 'normal',
      headers: {},
      body: `Hey! Hope your week has been calm and you're getting some rest around the holidays.

Are you free next Thursday around 10:30 AM to grab coffee at Java House or the new bakery near the park? I'd love to catch up and hear how your new project is coming along.

Let me know what time works best and I'll send a quick calendar invite.`,
    },
    {
      id: 'em-10',
      fromName: 'Stack Pulse Digest',
      fromEmail: 'digest@stackpulse.example',
      toEmail: 'you@inbox.example',
      subject: 'Weekly Digest: Zero-dependency tooling, WebGPU benchmarks & SQLite WAL tips',
      date: hoursAgo(32),
      read: false,
      starred: false,
      archived: false,
      categoryId: 'newsletters',
      priority: 'low',
      weeklyRate: 2.0,
      headers: {
        'List-ID': 'tech.stackpulse.example',
        'List-Unsubscribe': '<https://stackpulse.example/api/unsub?m=902>',
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        Precedence: 'bulk',
      },
      body: `Top engineering reads from the past seven days.

1. Why more small teams are shipping zero-dependency Node.js utilities using the built-in test runner, fetch API, and native ES modules — cutting CI install time by 78%.
2. Practical SQLite WAL tuning for single-node SaaS apps handling 5,000 reads/sec comfortably on commodity NVMe storage.
3. A clear benchmark of browser-side WebGPU inference vs WebAssembly for small summarization models running privately offline.

Unsubscribe from Stack Pulse Digest anytime.`,
    },
    {
      id: 'em-11',
      fromName: 'SwiftParcel Delivery',
      fromEmail: 'updates@swiftparcel.example',
      toEmail: 'you@inbox.example',
      subject: 'Your order #SP-77412 has shipped',
      date: hoursAgo(38),
      read: true,
      starred: false,
      archived: false,
      categoryId: 'notifications',
      priority: 'normal',
      headers: {
        'Auto-Submitted': 'auto-generated',
      },
      body: `Good news — your package (Mechanical Keycap Set) left the regional sorting hub and is now in transit.

Estimated delivery window is Monday, December 28 between 1:00 PM and 5:00 PM. Tracking number: SP-88412990-KE.

If you need to hold the delivery or leave drop-off instructions, update your delivery preferences before Sunday evening.`,
    },
    {
      id: 'em-12',
      fromName: 'DomainNest',
      fromEmail: 'billing@domainnest.example',
      toEmail: 'you@inbox.example',
      subject: 'Domain renewal notice: clearmail.app expires Jan 14',
      date: hoursAgo(44),
      read: false,
      starred: true,
      archived: false,
      categoryId: 'receipts',
      priority: 'high',
      headers: {
        'Auto-Submitted': 'auto-generated',
      },
      body: `This is a reminder that your domain clearmail.app is scheduled to renew in 19 days on January 14, 2027.

Auto-renew is currently OFF. To avoid interruption to your website or email routing, please confirm manual renewal ($18.00/year) before January 12.`,
    },
    {
      id: 'em-13',
      fromName: 'Bean & Roaster Club',
      fromEmail: 'newsletter@beanroaster.example',
      toEmail: 'you@inbox.example',
      subject: 'Fresh Ethiopian Guji drop + 15% off first bag',
      date: hoursAgo(49),
      read: false,
      starred: false,
      archived: false,
      categoryId: 'promotions',
      priority: 'low',
      weeklyRate: 3.0,
      headers: {
        'List-ID': 'club.beanroaster.example',
        'List-Unsubscribe': '<https://beanroaster.example/leave?c=55>',
        Precedence: 'bulk',
      },
      body: `This week's micro-lot roasted to order features bright bergamot, white peach, and honey sweetness from smallholders in Guji.

Only 120 bags remain in this roast batch. Use promo code FIRST15 for 15% off your first bag before Tuesday.

You can unsubscribe from roaster release alerts anytime.`,
    },
    {
      id: 'em-14',
      fromName: 'Morning Ledger',
      fromEmail: 'briefing@morningledger.example',
      toEmail: 'you@inbox.example',
      subject: 'Daily Briefing: Fiber expansion accelerates, semiconductor lead times ease',
      date: hoursAgo(52),
      read: false,
      starred: false,
      archived: false,
      categoryId: 'newsletters',
      priority: 'low',
      weeklyRate: 5.0,
      headers: {
        'List-ID': 'daily.morningledger.example',
        'List-Unsubscribe': '<https://morningledger.example/unsubscribe?token=ml-9102>, <mailto:unsub@morningledger.example?subject=unsubscribe>',
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        Precedence: 'bulk',
      },
      body: `Subsea cable operators announced two new regional landing stations scheduled for mid-2027, expected to cut latency by 18ms across major cloud regions.

Automotive and industrial chip lead times fell back to 11 weeks on average, easing pressure on hardware startups planning Q2 builds.

You are receiving this email because you subscribed to Morning Ledger Daily.`,
    },
    {
      id: 'em-15',
      fromName: 'Northwind Apparel',
      fromEmail: 'deals@northwind-shop.example',
      toEmail: 'you@inbox.example',
      subject: 'Early access: new linen travel shirts just landed',
      date: hoursAgo(61),
      read: false,
      starred: false,
      archived: false,
      categoryId: 'promotions',
      priority: 'low',
      weeklyRate: 4.5,
      headers: {
        'List-ID': 'promos.northwind-shop.example',
        'List-Unsubscribe': '<https://northwind-shop.example/optout?u=4481>',
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        Precedence: 'bulk',
      },
      body: `Be the first to explore our breathable wrinkle-resistant travel shirts in four earthy shades.

Free shipping applies automatically on orders over $75 all week long.`,
    },
    {
      id: 'em-16',
      fromName: 'Design Forum',
      fromEmail: 'updates@designforum.example',
      toEmail: 'you@inbox.example',
      subject: 'Weekly roundup: 9 threads you might have missed',
      date: hoursAgo(70),
      read: false,
      starred: false,
      archived: false,
      categoryId: 'social',
      priority: 'low',
      weeklyRate: 2.5,
      headers: {
        'List-ID': 'roundup.designforum.example',
        Precedence: 'bulk',
      },
      body: `Popular conversations from this week in the Design Forum community:

- Best practices for clean inbox triage without hiding urgent mail
- Keyboard-first navigation patterns for productivity web apps
- Balancing tabular density with calm editorial whitespace

<a href="https://designforum.example/settings/unsubscribe">Unsubscribe from weekly forum roundups</a>`,
    },
    {
      id: 'em-17',
      fromName: 'FitTrack Digest',
      fromEmail: 'no-reply@fittrack.example',
      toEmail: 'you@inbox.example',
      subject: 'Your weekly activity report & streak challenge',
      date: hoursAgo(80),
      read: false,
      starred: false,
      archived: false,
      categoryId: 'newsletters',
      priority: 'low',
      weeklyRate: 2.0,
      headers: {
        'List-Unsubscribe': '<https://fittrack.example/email/optout?k=774>',
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        Precedence: 'bulk',
      },
      body: `You logged 38,400 steps and 3 active workouts this week — up 12% compared to last week.

Join the January 20-minute daily walk challenge to keep your momentum going into the new year.

Manage your email preferences or unsubscribe anytime.`,
    },
    {
      id: 'em-18',
      fromName: 'Marco Bellini',
      fromEmail: 'marco@harborlabs.example',
      toEmail: 'you@harborlabs.example',
      subject: 'API latency numbers after caching update',
      date: hoursAgo(86),
      read: true,
      starred: false,
      archived: false,
      categoryId: 'work',
      priority: 'normal',
      headers: {
        'Message-ID': '<latency-86@harborlabs.example>',
      },
      body: `Quick update on the inbox search endpoint: after adding the in-memory prefix cache and tightening SQLite indexes, p95 latency dropped from 184ms to 29ms across 50k messages.

Memory usage only increased by 14MB per worker. I'm keeping an eye on eviction rates overnight and will share the final benchmark graph tomorrow morning.`,
    },
    {
      id: 'em-19',
      fromName: 'Readwise Queue',
      fromEmail: 'daily@readqueue.example',
      toEmail: 'you@inbox.example',
      subject: 'Daily Review: 5 highlights from your saved articles',
      date: hoursAgo(92),
      read: true,
      starred: false,
      archived: false,
      categoryId: 'newsletters',
      priority: 'low',
      weeklyRate: 7.0,
      headers: {
        'List-ID': 'highlights.readqueue.example',
        'List-Unsubscribe': '<https://readqueue.example/unsub?t=rq19>',
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        Precedence: 'bulk',
      },
      body: `Here are today's highlights from your reading archive:

"Simplicity is about subtracting the obvious and adding the meaningful." — John Maeda

"Write software that respects attention: fewer popups, clearer defaults, and faster exits."

Click any highlight to revisit the original note or unsubscribe from daily reminders.`,
    },
    {
      id: 'em-20',
      fromName: 'TransitPay',
      fromEmail: 'receipts@transitpay.example',
      toEmail: 'you@inbox.example',
      subject: 'Receipt for your monthly pass ($32.50)',
      date: hoursAgo(110),
      read: true,
      starred: false,
      archived: false,
      categoryId: 'receipts',
      priority: 'normal',
      headers: {
        'Auto-Submitted': 'auto-generated',
      },
      body: `Thank you for your payment of $32.50 for your January Monthly Commuter Pass.

Reference number: TP-2026-99301. Your pass activates automatically on January 1 and remains valid through January 31.`,
    },
    {
      id: 'em-21',
      fromName: 'StreamBox TV',
      fromEmail: 'marketing@streambox.example',
      toEmail: 'you@inbox.example',
      subject: 'Top 5 documentaries dropping this weekend + 30% off annual plan',
      date: hoursAgo(124),
      read: false,
      starred: false,
      archived: false,
      categoryId: 'promotions',
      priority: 'low',
      weeklyRate: 3.0,
      headers: {
        'List-ID': 'offers.streambox.example',
        'List-Unsubscribe': '<https://streambox.example/unsub/promo>, <mailto:unsub@streambox.example>',
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        Precedence: 'bulk',
      },
      body: `Five acclaimed science and architecture documentaries arrive on StreamBox this Friday.

Upgrade to the annual plan before Sunday night to save 30% on your first twelve months.

To stop receiving marketing emails, use the unsubscribe link below.`,
    },
    {
      id: 'em-22',
      fromName: 'Morning Ledger',
      fromEmail: 'briefing@morningledger.example',
      toEmail: 'you@inbox.example',
      subject: 'Daily Briefing: Open-weight models tighten gap, solar storage hits record',
      date: hoursAgo(130),
      read: false,
      starred: false,
      archived: false,
      categoryId: 'newsletters',
      priority: 'low',
      weeklyRate: 5.0,
      headers: {
        'List-ID': 'daily.morningledger.example',
        'List-Unsubscribe': '<https://morningledger.example/unsubscribe?token=ml-9102>, <mailto:unsub@morningledger.example?subject=unsubscribe>',
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        Precedence: 'bulk',
      },
      body: `Grid-scale battery installations climbed 44% year-over-year, smoothing evening peak demand in sunny industrial hubs.

Meanwhile, compact open-weight language models continue closing the gap on extraction and summarization tasks at a fraction of API cost.`,
    },
    {
      id: 'em-23',
      fromName: 'GitTrail Notifications',
      fromEmail: 'noreply@gittrail.example',
      toEmail: 'you@inbox.example',
      subject: 'Weekly repo summary: 14 commits merged, 2 open issues',
      date: hoursAgo(148),
      read: false,
      starred: false,
      archived: false,
      categoryId: 'social',
      priority: 'low',
      weeklyRate: 6.0,
      headers: {
        'List-ID': 'activity.gittrail.example',
        'List-Unsubscribe': '<mailto:unsubscribe+weekly@gittrail.example?subject=mute>',
        Precedence: 'list',
      },
      body: `Here is your weekly activity snapshot across harborlabs/core:

14 pull requests were merged, test coverage rose from 84% to 88%, and two low-priority documentation issues remain open for next sprint.`,
    },
    {
      id: 'em-24',
      fromName: 'Kora Outdoor Gear',
      fromEmail: 'hello@koragear.example',
      toEmail: 'you@inbox.example',
      subject: 'Last call: free shipping ends at midnight',
      date: hoursAgo(162),
      read: false,
      starred: false,
      archived: false,
      categoryId: 'promotions',
      priority: 'low',
      weeklyRate: 3.5,
      headers: {
        'List-ID': 'marketing.koragear.example',
        'List-Unsubscribe': '<https://koragear.example/unsubscribe?id=881>, <mailto:optout@koragear.example>',
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        Precedence: 'bulk',
      },
      body: `Don't miss free standard shipping on all packs, jackets, and camp cookware before midnight tonight.`,
    },
  ];
}

export const DEFAULT_SETTINGS = {
  summaryMode: 'balanced', // short | balanced | detailed
  showSummaryInList: true,
  llmEnabled: false,
  llmBaseUrl: 'https://api.openai.com/v1',
  llmModel: 'gpt-4o-mini',
  llmApiKey: '',
  gmailClientId: '',
  archiveOnUnsubscribe: true,
};
