import crypto from "node:crypto";
import type { InferInsertModel } from "drizzle-orm";
import {
  comments,
  conversationParticipants,
  conversations,
  eventNewsPosts,
  familyConnectionRequests,
  familyEdges,
  familyNodes,
  jobPosts,
  lifeEvents,
  matrimonialPosts,
  messages,
  moderationLogs,
  postAttachments,
  postLikes,
  posts,
  reports,
  userBlocks,
} from "@/db/schema";
import { normalizePhoneE164 } from "@/lib/phone";
import { canonicalPair } from "@/modules/dm/queries";
import type { GeneratedSeedAsset } from "./seed-media";

export interface SeedPersona {
  key: string;
  phone: string;
  name: string;
  role: "ADMIN" | "MODERATOR" | "USER";
  phoneVisibility: "public" | "private";
  banned: boolean;
  banReason: string | null;
  banExpires: Date | null;
  gender: "male" | "female" | "other" | "unknown";
  birthYear: number | null;
}

export interface SeedDataset {
  posts: Array<InferInsertModel<typeof posts>>;
  jobPosts: Array<InferInsertModel<typeof jobPosts>>;
  eventNewsPosts: Array<InferInsertModel<typeof eventNewsPosts>>;
  matrimonialPosts: Array<InferInsertModel<typeof matrimonialPosts>>;
  lifeEvents: Array<InferInsertModel<typeof lifeEvents>>;
  postAttachments: Array<InferInsertModel<typeof postAttachments>>;
  comments: Array<InferInsertModel<typeof comments>>;
  postLikes: Array<InferInsertModel<typeof postLikes>>;
  placeholderFamilyNodes: Array<InferInsertModel<typeof familyNodes>>;
  familyEdges: Array<InferInsertModel<typeof familyEdges>>;
  familyConnectionRequests: Array<InferInsertModel<typeof familyConnectionRequests>>;
  conversations: Array<InferInsertModel<typeof conversations>>;
  conversationParticipants: Array<InferInsertModel<typeof conversationParticipants>>;
  messages: Array<InferInsertModel<typeof messages>>;
  userBlocks: Array<InferInsertModel<typeof userBlocks>>;
  reports: Array<InferInsertModel<typeof reports>>;
  moderationLogs: Array<InferInsertModel<typeof moderationLogs>>;
}

export function seedUuid(slug: string): string {
  const bytes = crypto
    .createHash("sha256")
    .update(`community-x-seed:${slug}`)
    .digest()
    .subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function getSeedPersonas(
  env: Record<string, string | undefined> = process.env
): SeedPersona[] {
  const rawAdminPhone = env.SEED_ADMIN_PHONE ?? "+14155550100";
  const adminPhone = normalizePhoneE164(rawAdminPhone);
  if (!adminPhone) {
    throw new Error(`Invalid SEED_ADMIN_PHONE: ${rawAdminPhone}`);
  }
  const adminName = env.SEED_ADMIN_NAME ?? "Community Admin";
  const now = Date.now();
  const expiredBanAt = new Date(now - 14 * 24 * 60 * 60 * 1000);

  return [
    {
      key: "admin",
      phone: adminPhone,
      name: adminName,
      role: "ADMIN",
      phoneVisibility: "private",
      banned: false,
      banReason: null,
      banExpires: null,
      gender: "male",
      birthYear: 1978,
    },
    {
      key: "moderator",
      phone: "+14155550101",
      name: "Farah Siddiqui",
      role: "MODERATOR",
      phoneVisibility: "public",
      banned: false,
      banReason: null,
      banExpires: null,
      gender: "female",
      birthYear: 1984,
    },
    {
      key: "hub_user",
      phone: "+14155550102",
      name: "Aarav Patel",
      role: "USER",
      phoneVisibility: "private",
      banned: false,
      banReason: null,
      banExpires: null,
      gender: "male",
      birthYear: 1991,
    },
    {
      key: "family_spouse",
      phone: "+14155550103",
      name: "Meera Patel",
      role: "USER",
      phoneVisibility: "private",
      banned: false,
      banReason: null,
      banExpires: null,
      gender: "female",
      birthYear: 1992,
    },
    {
      key: "family_parent",
      phone: "+14155550104",
      name: "Rajesh Patel",
      role: "USER",
      phoneVisibility: "public",
      banned: false,
      banReason: null,
      banExpires: null,
      gender: "male",
      birthYear: 1962,
    },
    {
      key: "family_cousin",
      phone: "+14155550105",
      name: "Nisha Desai",
      role: "USER",
      phoneVisibility: "private",
      banned: false,
      banReason: null,
      banExpires: null,
      gender: "female",
      birthYear: 1994,
    },
    {
      key: "member_public",
      phone: "+14155550106",
      name: "Tariq Mahmood",
      role: "USER",
      phoneVisibility: "public",
      banned: false,
      banReason: null,
      banExpires: null,
      gender: "male",
      birthYear: 1988,
    },
    {
      key: "member_private",
      phone: "+14155550107",
      name: "Kavita Nair",
      role: "USER",
      phoneVisibility: "private",
      banned: false,
      banReason: null,
      banExpires: null,
      gender: "female",
      birthYear: 1990,
    },
    {
      key: "banned_user",
      phone: "+14155550108",
      name: "Rohan Verma",
      role: "USER",
      phoneVisibility: "private",
      banned: true,
      banReason: "Repeated unsolicited commercial spam in community threads.",
      banExpires: null,
      gender: "male",
      birthYear: 1995,
    },
    {
      key: "expired_ban_user",
      phone: "+14155550109",
      name: "Sana Qureshi",
      role: "USER",
      phoneVisibility: "public",
      banned: true,
      banReason: "Temporary 7-day cooldown for off-topic promotional links.",
      banExpires: expiredBanAt,
      gender: "female",
      birthYear: 1993,
    },
  ];
}

function canonicalEdgeNodes(
  a: string,
  b: string,
  relationType: "parent_of" | "spouse_of" | "sibling_of"
): { fromNodeId: string; toNodeId: string; relationType: "parent_of" | "spouse_of" | "sibling_of" } {
  if (relationType === "parent_of") {
    return { fromNodeId: a, toNodeId: b, relationType };
  }
  return a.toLowerCase() < b.toLowerCase()
    ? { fromNodeId: a, toNodeId: b, relationType }
    : { fromNodeId: b, toNodeId: a, relationType };
}

function hoursAgo(baseMs: number, hours: number): Date {
  return new Date(baseMs - hours * 60 * 60 * 1000);
}

function hoursFromNow(baseMs: number, hours: number): Date {
  return new Date(baseMs + hours * 60 * 60 * 1000);
}

function formatDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function mustGet(map: Map<string, string>, key: string): string {
  const value = map.get(key);
  if (!value) {
    throw new Error(`Missing user/node mapping for seed key: ${key}`);
  }
  return value;
}

function mustGetMedia(
  map: Map<string, GeneratedSeedAsset>,
  key: string
): GeneratedSeedAsset {
  const asset = map.get(key);
  if (!asset) {
    throw new Error(`Missing generated media asset for key: ${key}`);
  }
  return asset;
}

export function buildSeedDataset({
  userIdByKey,
  userNodeIdByKey,
  mediaByKey,
  now = new Date(),
}: {
  userIdByKey: Map<string, string>;
  userNodeIdByKey: Map<string, string>;
  mediaByKey: Map<string, GeneratedSeedAsset>;
  now?: Date;
}): SeedDataset {
  const baseMs = now.getTime();
  const uid = (key: string) => mustGet(userIdByKey, key);
  const nid = (key: string) => mustGet(userNodeIdByKey, key);
  const media = (key: string) => mustGetMedia(mediaByKey, key);

  const postsRows: SeedDataset["posts"] = [];
  const jobRows: SeedDataset["jobPosts"] = [];
  const eventNewsRows: SeedDataset["eventNewsPosts"] = [];
  const matrimonialRows: SeedDataset["matrimonialPosts"] = [];
  const lifeEventRows: SeedDataset["lifeEvents"] = [];
  const attachmentRows: SeedDataset["postAttachments"] = [];

  const attachMedia = (
    slug: string,
    postId: string,
    uploaderKey: string,
    assetKeys: string[]
  ) => {
    assetKeys.forEach((assetKey, idx) => {
      const asset = media(assetKey);
      attachmentRows.push({
        id: seedUuid(`attachment:${slug}:${idx}`),
        postId,
        uploaderId: uid(uploaderKey),
        kind: asset.kind,
        storageKey: asset.storageKey,
        originalName: asset.originalName,
        mimeType: asset.mimeType,
        byteSize: asset.byteSize,
        width: asset.width,
        height: asset.height,
        sortOrder: idx,
        createdAt: hoursAgo(baseMs, 1),
      });
    });
  };

  const jobSeeds: Array<{
    slug: string;
    authorKey: string;
    hoursOld: number;
    title: string;
    body: string;
    externalUrl: string | null;
    intent: "hiring" | "seeking";
    companyOrPerson: string;
    location: string;
    workMode: "onsite" | "remote" | "hybrid";
    employmentType: "full_time" | "part_time" | "contract" | "freelance" | "internship";
    compensation: string;
    contactNote: string;
    isClosed: boolean;
    mediaKeys?: string[];
  }> = [
    {
      slug: "job-frontend-redwood",
      authorKey: "member_public",
      hoursOld: 3,
      title: "Senior Frontend Engineer — Accessible Patient Portal",
      body: "Our San Francisco health-tech team is hiring a senior engineer experienced in Next.js, TypeScript, and WCAG AA design systems. Happy to refer community members directly to the hiring manager.",
      externalUrl: "https://example.org/careers/senior-frontend",
      intent: "hiring",
      companyOrPerson: "Redwood Health Systems",
      location: "San Francisco, CA",
      workMode: "hybrid",
      employmentType: "full_time",
      compensation: "$165k - $190k + equity",
      contactNote: "Send a DM here or apply via the careers portal and mention Tariq.",
      isClosed: false,
      mediaKeys: ["job-frontend"],
    },
    {
      slug: "job-clinic-fremont",
      authorKey: "family_spouse",
      hoursOld: 14,
      title: "Bilingual Pediatric Clinic Coordinator",
      body: "Busy community pediatric clinic near Lake Elizabeth is looking for an organized front-desk coordinator to manage patient check-ins, insurance verification, and follow-up calls.",
      externalUrl: null,
      intent: "hiring",
      companyOrPerson: "Fremont Family Pediatrics",
      location: "Fremont, CA",
      workMode: "onsite",
      employmentType: "full_time",
      compensation: "$31 - $36 / hr + benefits",
      contactNote: "Message Meera in DMs for the clinic email.",
      isClosed: false,
      mediaKeys: ["job-clinic"],
    },
    {
      slug: "job-seeking-cpa",
      authorKey: "hub_user",
      hoursOld: 28,
      title: "Seeking Fractional Bookkeeping & Tax Prep Projects",
      body: "Licensed CPA with 9 years supporting Bay Area small businesses, medical practices, and family-owned restaurants. Available for Q2 cleanups, payroll setup, and monthly close.",
      externalUrl: "https://example.org/aarav-advisory",
      intent: "seeking",
      companyOrPerson: "Aarav Patel, CPA",
      location: "San Jose & Remote",
      workMode: "remote",
      employmentType: "freelance",
      compensation: "$95 / hr or monthly retainer",
      contactNote: "DM or call during business hours.",
      isClosed: false,
    },
    {
      slug: "job-summer-intern",
      authorKey: "moderator",
      hoursOld: 46,
      title: "Summer Software & Operations Internship for College Sophomores/Juniors",
      body: "Twelve-week paid internship paired with senior mentors from our community network. Great fit for students studying computer science, industrial engineering, or analytics.",
      externalUrl: "https://example.org/internships/2026",
      intent: "hiring",
      companyOrPerson: "CivicGrid Labs",
      location: "Oakland, CA",
      workMode: "hybrid",
      employmentType: "internship",
      compensation: "$32 / hr",
      contactNote: "Applications close May 1; reach out for resume feedback.",
      isClosed: false,
    },
    {
      slug: "job-closed-tutor",
      authorKey: "member_private",
      hoursOld: 92,
      title: "Part-Time AP Calculus & Physics Tutor (Filled)",
      body: "Looking for a weekend tutor in Cupertino for two high-school juniors preparing for May AP exams. Update: we have matched with a wonderful tutor from the community, thank you!",
      externalUrl: null,
      intent: "hiring",
      companyOrPerson: "Nair Household",
      location: "Cupertino, CA",
      workMode: "onsite",
      employmentType: "part_time",
      compensation: "$55 / hr",
      contactNote: "Position filled.",
      isClosed: true,
    },
    {
      slug: "job-data-analyst",
      authorKey: "family_cousin",
      hoursOld: 8,
      title: "Healthcare Operations & SQL Analyst — Community Clinics",
      body: "Our Oakland analytics group is hiring an operations analyst comfortable with PostgreSQL, dbt, and clinic capacity dashboards. Mentorship available for early-career analysts.",
      externalUrl: "https://example.org/careers/ops-analyst",
      intent: "hiring",
      companyOrPerson: "East Bay Community Clinics",
      location: "Oakland, CA",
      workMode: "hybrid",
      employmentType: "full_time",
      compensation: "$105k - $125k",
      contactNote: "Reach out to Nisha via DM for an internal referral.",
      isClosed: false,
      mediaKeys: ["job-data-analyst"],
    },
    {
      slug: "job-cpa-q3-audit",
      authorKey: "hub_user",
      hoursOld: 19,
      title: "Available for Nonprofit & Temple/Center Annual Audit Prep",
      body: "Supporting local community organizations with 990 readiness, donor ledger reconciliation, and clean board financial packets. Discounted community rates.",
      externalUrl: null,
      intent: "seeking",
      companyOrPerson: "Aarav Patel, CPA",
      location: "Fremont & Remote",
      workMode: "remote",
      employmentType: "contract",
      compensation: "Flat nonprofit package",
      contactNote: "Message me directly to review scope.",
      isClosed: false,
      mediaKeys: ["job-cpa-tax"],
    },
    {
      slug: "job-dental-pleasanton",
      authorKey: "family_spouse",
      hoursOld: 32,
      title: "Registered Dental Hygienist (Tue / Thu / Sat)",
      body: "Friendly family dental office in Pleasanton seeking a warm, thorough RDH for three days a week. Modern digital charting and supportive clinical team.",
      externalUrl: "https://example.org/careers/pleasanton-dental",
      intent: "hiring",
      companyOrPerson: "Valley Smile Dental",
      location: "Pleasanton, CA",
      workMode: "onsite",
      employmentType: "part_time",
      compensation: "$64 - $70 / hr",
      contactNote: "DM Meera for Dr. Shah's direct email.",
      isClosed: false,
      mediaKeys: ["job-dental-hygienist"],
    },
    {
      slug: "job-supply-chain-mentor",
      authorKey: "family_parent",
      hoursOld: 44,
      title: "Hardware Supply Chain & Vendor Operations Lead",
      body: "Looking for an experienced buyer or operations lead in Milpitas to oversee EMS partners, tariff planning, and quarterly forecast reviews.",
      externalUrl: null,
      intent: "hiring",
      companyOrPerson: "Pacific Micro Devices",
      location: "Milpitas, CA",
      workMode: "onsite",
      employmentType: "full_time",
      compensation: "$140k - $160k + bonus",
      contactNote: "Happy to chat by phone with family-connected or local candidates.",
      isClosed: false,
    },
    {
      slug: "job-ios-contractor",
      authorKey: "member_public",
      hoursOld: 54,
      title: "SwiftUI / iOS Contractor for 10-Week Accessibility Sprint",
      body: "Seeking an iOS engineer to help bring VoiceOver labels, Dynamic Type, and offline caching to a neighborhood transit companion app.",
      externalUrl: "https://example.org/contracts/swiftui",
      intent: "hiring",
      companyOrPerson: "TransitPulse Studio",
      location: "San Francisco / Remote",
      workMode: "remote",
      employmentType: "contract",
      compensation: "$90 - $110 / hr",
      contactNote: "Send App Store links or GitHub via DM.",
      isClosed: false,
    },
    {
      slug: "job-ux-research-seeking",
      authorKey: "member_private",
      hoursOld: 62,
      title: "Seeking Product Designer / UX Research Roles (B2B & Health)",
      body: "Seven years running usability studies, Figma design systems, and multilingual onboarding flows. Open to full-time Bay Area hybrid or remote teams.",
      externalUrl: "https://example.org/kavita-ux",
      intent: "seeking",
      companyOrPerson: "Kavita Nair",
      location: "Cupertino / Remote",
      workMode: "hybrid",
      employmentType: "full_time",
      compensation: "Open to discussion",
      contactNote: "DM for portfolio password and availability.",
      isClosed: false,
    },
    {
      slug: "job-event-av-help",
      authorKey: "family_parent",
      hoursOld: 82,
      title: "Weekend Sound & AV Technician for Community Programs",
      body: "Our hall committee is looking for an experienced technician to run wireless mics, projector slides, and livestream audio for Sunday cultural gatherings.",
      externalUrl: null,
      intent: "hiring",
      companyOrPerson: "Community X Hall Committee",
      location: "Fremont, CA",
      workMode: "onsite",
      employmentType: "part_time",
      compensation: "$40 / hr",
      contactNote: "Reply on this post or message Rajesh.",
      isClosed: false,
    },
    {
      slug: "job-grad-research-assistant",
      authorKey: "expired_ban_user",
      hoursOld: 102,
      title: "Seeking Summer Biotech Lab or Regulatory Affairs Internship",
      body: "First-year M.S. Biotechnology student at SJSU with wet-lab PCR and FDA 510(k) documentation coursework looking for a summer placement in South Bay.",
      externalUrl: null,
      intent: "seeking",
      companyOrPerson: "Sana Qureshi",
      location: "San Jose, CA",
      workMode: "onsite",
      employmentType: "internship",
      compensation: "$28 - $34 / hr",
      contactNote: "Happy to send CV by DM.",
      isClosed: false,
    },
  ];

  for (const job of jobSeeds) {
    const id = seedUuid(`post:${job.slug}`);
    const createdAt = hoursAgo(baseMs, job.hoursOld);
    postsRows.push({
      id,
      authorId: uid(job.authorKey),
      type: "job",
      status: "published",
      title: job.title,
      body: job.body,
      externalUrl: job.externalUrl,
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
    });
    jobRows.push({
      postId: id,
      intent: job.intent,
      companyOrPerson: job.companyOrPerson,
      location: job.location,
      workMode: job.workMode,
      employmentType: job.employmentType,
      compensation: job.compensation,
      contactNote: job.contactNote,
      isClosed: job.isClosed,
    });
    if (job.mediaKeys) {
      attachMedia(job.slug, id, job.authorKey, job.mediaKeys);
    }
  }

  const eventNewsSeeds: Array<{
    slug: string;
    type: "event" | "news";
    authorKey: string;
    hoursOld: number;
    title: string;
    body: string;
    venue: string | null;
    startsAt: Date | null;
    endsAt: Date | null;
    externalUrl: string | null;
    isPinned: boolean;
    mediaKeys?: string[];
  }> = [
    {
      slug: "event-spring-gala",
      type: "event",
      authorKey: "admin",
      hoursOld: 2,
      title: "Annual Spring Community Gala & Youth Awards",
      body: "Join neighbors and extended families for an evening celebrating our high-school graduates, cultural performances, and a full heritage buffet. Attached below are the floorplan, menu highlights, and printable evening schedule PDF.",
      venue: "Mission Cultural Center, 2868 Mission St, San Francisco",
      startsAt: hoursFromNow(baseMs, 240),
      endsAt: hoursFromNow(baseMs, 245),
      externalUrl: "https://example.org/events/spring-gala-rsvp",
      isPinned: true,
      mediaKeys: ["event-gala-1", "event-gala-2", "event-gala-3", "pdf-gala-schedule"],
    },
    {
      slug: "event-family-picnic",
      type: "event",
      authorKey: "moderator",
      hoursOld: 18,
      title: "Bayfront Family Picnic & Friendly Cricket Cup",
      body: "All ages welcome! Morning 8-over friendly matches start at 10 AM followed by potluck picnic lunch, kids relay races, and hot chai by Grove #4.",
      venue: "Shoreline Park Grove #4, Mountain View",
      startsAt: hoursFromNow(baseMs, 408),
      endsAt: hoursFromNow(baseMs, 414),
      externalUrl: "https://example.org/events/bayfront-picnic",
      isPinned: false,
      mediaKeys: ["event-picnic"],
    },
    {
      slug: "event-elders-chai",
      type: "event",
      authorKey: "admin",
      hoursOld: 40,
      title: "Senior Citizens Wellness & Chai Morning",
      body: "Monthly blood-pressure screening, Medicare Q&A with Dr. Patel, and social hour with warm samosas and masala chai. Volunteer drivers are available—comment below if you need a ride.",
      venue: "Community X Center — Room 1A, Fremont",
      startsAt: hoursFromNow(baseMs, 96),
      endsAt: hoursFromNow(baseMs, 99),
      externalUrl: null,
      isPinned: false,
    },
    {
      slug: "event-career-workshop",
      type: "event",
      authorKey: "moderator",
      hoursOld: 76,
      title: "Recent Archive: Resume Clinic & Mock Interviews Recap",
      body: "Thank you to the 14 volunteer hiring managers and 38 job seekers who attended last weekend's clinic. Notes and follow-up mentorship slots are linked below.",
      venue: "Community X Center — Study Wing, Fremont",
      startsAt: hoursAgo(baseMs, 120),
      endsAt: hoursAgo(baseMs, 116),
      externalUrl: "https://example.org/events/career-recap",
      isPinned: false,
    },
    {
      slug: "news-study-wing",
      type: "news",
      authorKey: "admin",
      hoursOld: 6,
      title: "Renovated Library & Youth Study Wing Now Open",
      body: "After three months of acoustic upgrades and electrical rewiring, our second-floor study wing is open Tuesday through Sunday. Download the 2026 Annual Bulletin PDF for hours, room booking rules, and volunteer directory notes.",
      venue: null,
      startsAt: null,
      endsAt: null,
      externalUrl: "https://example.org/news/study-wing",
      isPinned: true,
      mediaKeys: ["news-hall", "pdf-annual-bulletin"],
    },
    {
      slug: "news-scholarships",
      type: "news",
      authorKey: "moderator",
      hoursOld: 22,
      title: "2026 Merit Scholarships & Career Mentorship Cohort Open",
      body: "Six $2,500 scholarships are open to graduating seniors entering college or accredited trade programs, alongside our Saturday mentorship cohort for young professionals.",
      venue: null,
      startsAt: null,
      endsAt: null,
      externalUrl: "https://example.org/scholarships",
      isPinned: false,
      mediaKeys: ["news-scholarship-1", "news-scholarship-2"],
    },
    {
      slug: "news-blood-drive",
      type: "news",
      authorKey: "admin",
      hoursOld: 58,
      title: "Community Blood Drive Collected 64 Pints This Quarter",
      body: "Huge gratitude to everyone who donated and staffed the recovery snacks table. The Red Cross confirmed our drive covered nearly 190 local hospital transfusions.",
      venue: null,
      startsAt: null,
      endsAt: null,
      externalUrl: null,
      isPinned: false,
    },
    {
      slug: "news-volunteer-board",
      type: "news",
      authorKey: "moderator",
      hoursOld: 110,
      title: "New Neighborhood Ride-Share & Meal Train Coordinators",
      body: "We have appointed regional coordinators across San Francisco, East Bay, and South Bay to support families with newborns or hospital stays. Reach out via Messages if you want to join the volunteer roster.",
      venue: null,
      startsAt: null,
      endsAt: null,
      externalUrl: "https://example.org/volunteers",
      isPinned: false,
    },
    {
      slug: "event-youth-hackathon",
      type: "event",
      authorKey: "moderator",
      hoursOld: 12,
      title: "Bay Area Youth STEM & Career Hackathon",
      body: "Students in grades 7–12 team up with community engineers for a hands-on Saturday build day covering web apps, microcontrollers, and college admissions Q&A.",
      venue: "Community X Center — Study Wing & Hall B, Fremont",
      startsAt: hoursFromNow(baseMs, 168),
      endsAt: hoursFromNow(baseMs, 176),
      externalUrl: "https://example.org/events/youth-hackathon",
      isPinned: false,
      mediaKeys: ["event-coding-bootcamp-1", "event-coding-bootcamp-2"],
    },
    {
      slug: "event-autumn-lantern",
      type: "event",
      authorKey: "admin",
      hoursOld: 26,
      title: "Autumn Lantern & Local Artisan Market",
      body: "Evening outdoor courtyard market featuring 22 neighborhood food stalls, pottery & textile makers, henna art, and an acoustic classical set at dusk.",
      venue: "Plaza Courtyard, Palo Alto",
      startsAt: hoursFromNow(baseMs, 312),
      endsAt: hoursFromNow(baseMs, 318),
      externalUrl: "https://example.org/events/lantern-market",
      isPinned: false,
      mediaKeys: ["event-diwali-mela"],
    },
    {
      slug: "news-weekend-pantry",
      type: "news",
      authorKey: "admin",
      hoursOld: 15,
      title: "Weekend Pantry Distributed 1,400 lbs of Fresh Orchard Produce",
      body: "Twenty-six volunteers packed and delivered seasonal citrus, greens, and pantry staples across 95 households in Fremont, Hayward, and San Jose.",
      venue: null,
      startsAt: null,
      endsAt: null,
      externalUrl: "https://example.org/news/pantry-impact",
      isPinned: false,
      mediaKeys: ["news-food-pantry"],
    },
    {
      slug: "news-vision-health-fair",
      type: "news",
      authorKey: "moderator",
      hoursOld: 36,
      title: "Free Vision & Glucose Screening Served 112 Community Elders",
      body: "Huge thanks to our volunteer optometrists, nurses, and translation helpers who made Sunday's health fair welcoming and smooth for every family.",
      venue: null,
      startsAt: null,
      endsAt: null,
      externalUrl: null,
      isPinned: false,
      mediaKeys: ["news-health-camp"],
    },
  ];

  for (const item of eventNewsSeeds) {
    const id = seedUuid(`post:${item.slug}`);
    const createdAt = hoursAgo(baseMs, item.hoursOld);
    postsRows.push({
      id,
      authorId: uid(item.authorKey),
      type: item.type,
      status: "published",
      title: item.title,
      body: item.body,
      externalUrl: item.externalUrl,
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
    });
    eventNewsRows.push({
      postId: id,
      startsAt: item.startsAt,
      endsAt: item.endsAt,
      venue: item.venue,
      externalUrl: item.externalUrl,
      isPinned: item.isPinned,
    });
    if (item.mediaKeys) {
      attachMedia(item.slug, id, item.authorKey, item.mediaKeys);
    }
  }

  const matrimonialSeeds: Array<{
    slug: string;
    authorKey: string;
    status: "published" | "pending";
    hoursOld: number;
    title: string;
    body: string;
    lookingFor: "bride" | "groom";
    postedFor: "self" | "son" | "daughter" | "sibling" | "relative";
    age: number;
    maritalStatus: "never_married" | "divorced" | "widowed";
    city: string;
    education: string;
    occupation: string;
    preferences: string;
    isClosed: boolean;
  }> = [
    {
      slug: "matrimonial-1",
      authorKey: "family_parent",
      status: "published",
      hoursOld: 10,
      title: "Well-settled Data Scientist in San Jose (Posted for Daughter)",
      body: "Warm, family-oriented household looking for a compatible match for our daughter. She enjoys classical music, weekend hiking around Half Moon Bay, and volunteering at youth robotics clubs.",
      lookingFor: "groom",
      postedFor: "daughter",
      age: 28,
      maritalStatus: "never_married",
      city: "San Jose, CA",
      education: "M.S. Statistics, UC Berkeley",
      occupation: "Senior Data Scientist",
      preferences: "Kind, communicative professional in the Bay Area or willing to relocate.",
      isClosed: false,
    },
    {
      slug: "matrimonial-2",
      authorKey: "member_public",
      status: "published",
      hoursOld: 34,
      title: "Architect & Urban Planner Seeking Partner",
      body: "Posting for myself after settling into my studio practice in Oakland. I value humor, close ties with extended family, and thoughtful conversation over coffee.",
      lookingFor: "bride",
      postedFor: "self",
      age: 31,
      maritalStatus: "never_married",
      city: "Oakland, CA",
      education: "M.Arch, Cal Poly",
      occupation: "Licensed Architect",
      preferences: "Someone independent, curious, and family-minded.",
      isClosed: false,
    },
    {
      slug: "matrimonial-3",
      authorKey: "family_cousin",
      status: "published",
      hoursOld: 64,
      title: "Pediatric Physical Therapist in Fremont (Posted for Sibling)",
      body: "Our younger brother is calm, grounded, and active in local community sports. Looking for an educated, warm-hearted match who appreciates a balanced home life.",
      lookingFor: "bride",
      postedFor: "sibling",
      age: 29,
      maritalStatus: "never_married",
      city: "Fremont, CA",
      education: "D.P.T., UCSF",
      occupation: "Pediatric Physical Therapist",
      preferences: "Northern California preferred; open to all educational backgrounds.",
      isClosed: false,
    },
    {
      slug: "matrimonial-4",
      authorKey: "expired_ban_user",
      status: "published",
      hoursOld: 84,
      title: "Product Manager in Seattle (Posted for Relative)",
      body: "Posting on behalf of my aunt's son who is an empathetic listener, loves cooking regional dishes, and travels between Seattle and the Bay Area monthly.",
      lookingFor: "bride",
      postedFor: "relative",
      age: 35,
      maritalStatus: "divorced",
      city: "Seattle, WA",
      education: "MBA, University of Washington",
      occupation: "Principal Product Manager",
      preferences: "Looking for a mature, supportive partnership; open to divorced or widowed matches.",
      isClosed: false,
    },
    {
      slug: "matrimonial-pending-1",
      authorKey: "member_private",
      status: "pending",
      hoursOld: 4,
      title: "Resident Physician in Sacramento (Posted for Son)",
      body: "Our son is finishing his internal medicine residency and hopes to meet a caring partner who values community service and outdoor weekends.",
      lookingFor: "bride",
      postedFor: "son",
      age: 30,
      maritalStatus: "never_married",
      city: "Sacramento, CA",
      education: "M.D., UC Davis",
      occupation: "Resident Physician",
      preferences: "West Coast preferred.",
      isClosed: false,
    },
    {
      slug: "matrimonial-pending-2",
      authorKey: "family_cousin",
      status: "pending",
      hoursOld: 7,
      title: "High School Counselor Seeking Match (Self)",
      body: "Compassionate counselor who loves baking, mentoring first-gen college applicants, and spending Sundays with grandparents.",
      lookingFor: "groom",
      postedFor: "self",
      age: 33,
      maritalStatus: "widowed",
      city: "Sunnyvale, CA",
      education: "M.Ed., San Jose State",
      occupation: "School Counselor",
      preferences: "Values kindness, patience, and strong family bonds.",
      isClosed: false,
    },
    {
      slug: "matrimonial-5",
      authorKey: "hub_user",
      status: "published",
      hoursOld: 20,
      title: "Mechanical Design Engineer in Palo Alto (Posted for Relative)",
      body: "Posting for my wife's cousin who builds medical robotics hardware, enjoys weekend cycling on Skyline Blvd, and loves family board-game nights.",
      lookingFor: "bride",
      postedFor: "relative",
      age: 30,
      maritalStatus: "never_married",
      city: "Palo Alto, CA",
      education: "M.S. Mechanical Engineering, Stanford",
      occupation: "Senior Mechanical Engineer",
      preferences: "Bay Area based or open to Northern California.",
      isClosed: false,
    },
    {
      slug: "matrimonial-6",
      authorKey: "family_spouse",
      status: "published",
      hoursOld: 42,
      title: "Clinical Pharmacist in Sacramento (Posted for Sibling)",
      body: "My younger sister works at a community hospital in Sacramento, volunteers with mobile health clinics, and enjoys watercolor painting.",
      lookingFor: "groom",
      postedFor: "sibling",
      age: 27,
      maritalStatus: "never_married",
      city: "Sacramento, CA",
      education: "Pharm.D., University of the Pacific",
      occupation: "Clinical Pharmacist",
      preferences: "Kind, family-oriented professional anywhere in Northern California.",
      isClosed: false,
    },
    {
      slug: "matrimonial-7",
      authorKey: "family_parent",
      status: "published",
      hoursOld: 72,
      title: "Civil Structural Engineer in San Francisco (Posted for Son)",
      body: "Our nephew-like close family friend's son is well-settled designing seismic retrofits for public schools. Calm, respectful, and loves cooking.",
      lookingFor: "bride",
      postedFor: "son",
      age: 32,
      maritalStatus: "never_married",
      city: "San Francisco, CA",
      education: "M.S. Structural Engineering, UCLA",
      occupation: "Lead Structural Engineer",
      preferences: "Looking for an educated, warm partner in California.",
      isClosed: false,
    },
    {
      slug: "matrimonial-8",
      authorKey: "member_private",
      status: "published",
      hoursOld: 88,
      title: "Dentist Practicing in Sunnyvale (Posted for Daughter)",
      body: "Our daughter runs a growing pediatric dental practice, enjoys classical dance, and hopes to meet a grounded, compassionate life partner.",
      lookingFor: "groom",
      postedFor: "daughter",
      age: 29,
      maritalStatus: "never_married",
      city: "Sunnyvale, CA",
      education: "D.D.S., UCSF",
      occupation: "Pediatric Dentist",
      preferences: "South Bay / Peninsula preferred.",
      isClosed: false,
    },
    {
      slug: "matrimonial-9",
      authorKey: "member_public",
      status: "published",
      hoursOld: 108,
      title: "Senior Cloud Security Architect (Posted for Sibling — Closed)",
      body: "Update: our family connected through a community gathering last month and we are gratefully closing this listing.",
      lookingFor: "bride",
      postedFor: "sibling",
      age: 34,
      maritalStatus: "never_married",
      city: "Santa Clara, CA",
      education: "M.S. Computer Science, Georgia Tech",
      occupation: "Principal Security Architect",
      preferences: "Closed — match finalized.",
      isClosed: true,
    },
  ];

  for (const mat of matrimonialSeeds) {
    const id = seedUuid(`post:${mat.slug}`);
    const createdAt = hoursAgo(baseMs, mat.hoursOld);
    postsRows.push({
      id,
      authorId: uid(mat.authorKey),
      type: "matrimonial",
      status: mat.status,
      title: mat.title,
      body: mat.body,
      externalUrl: null,
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
    });
    matrimonialRows.push({
      postId: id,
      lookingFor: mat.lookingFor,
      postedFor: mat.postedFor,
      age: mat.age,
      maritalStatus: mat.maritalStatus,
      city: mat.city,
      education: mat.education,
      occupation: mat.occupation,
      preferences: mat.preferences,
      adultConsentConfirmed: true,
      isClosed: mat.isClosed,
    });
  }

  const lifeEventSeeds: Array<{
    slug: string;
    type: "newborn" | "obituary";
    authorKey: string;
    hoursOld: number;
    daysOldEvent: number;
    title: string;
    body: string;
    honoreeName: string;
    familyName: string;
    location: string;
    memorialDetails: string | null;
    mediaKeys?: string[];
  }> = [
    {
      slug: "newborn-zayd",
      type: "newborn",
      authorKey: "admin",
      hoursOld: 5,
      daysOldEvent: 3,
      title: "Welcome Baby Zayd Patel!",
      body: "Warmest congratulations to Aarav and Meera Patel on the healthy arrival of their son Zayd. Both mom and baby are resting comfortably at home in Fremont.",
      honoreeName: "Zayd Patel",
      familyName: "Patel-Mehta Family",
      location: "Fremont, CA",
      memorialDetails: null,
      mediaKeys: ["newborn-welcome"],
    },
    {
      slug: "newborn-alina",
      type: "newborn",
      authorKey: "moderator",
      hoursOld: 30,
      daysOldEvent: 8,
      title: "Joyful Arrival of Baby Alina Mahmood",
      body: "Tariq and Nadia joyfully announce the birth of their daughter Alina. Big brother Yusuf is already thrilled to share his storybooks.",
      honoreeName: "Alina Mahmood",
      familyName: "Mahmood Family",
      location: "San Francisco, CA",
      memorialDetails: null,
    },
    {
      slug: "newborn-dev",
      type: "newborn",
      authorKey: "admin",
      hoursOld: 68,
      daysOldEvent: 15,
      title: "Celebrating Baby Dev Desai",
      body: "Congratulations to the Desai family on welcoming little Dev at El Camino Hospital. Meal train sign-ups are open through the end of the month.",
      honoreeName: "Dev Desai",
      familyName: "Desai Family",
      location: "Mountain View, CA",
      memorialDetails: null,
    },
    {
      slug: "newborn-maya",
      type: "newborn",
      authorKey: "moderator",
      hoursOld: 115,
      daysOldEvent: 21,
      title: "Warm Welcome to Baby Maya Nair",
      body: "Sending blessings to Kavita and Vikram Nair on the arrival of baby Maya.",
      honoreeName: "Maya Nair",
      familyName: "Nair Family",
      location: "Cupertino, CA",
      memorialDetails: null,
    },
    {
      slug: "obituary-harish",
      type: "obituary",
      authorKey: "admin",
      hoursOld: 16,
      daysOldEvent: 4,
      title: "In Loving Memory of Shri Harishchandra Patel (1936–2026)",
      body: "With heavy hearts we share the peaceful passing of community elder Harishchandra Patel, founding trustee of our youth library fund and beloved grandfather to many.",
      honoreeName: "Harishchandra Patel",
      familyName: "Patel Family",
      location: "Fremont, CA",
      memorialDetails: "Prayer gathering this Sunday 2:00 PM – 4:00 PM at Community X Main Hall.",
    },
    {
      slug: "obituary-zainab",
      type: "obituary",
      authorKey: "moderator",
      hoursOld: 50,
      daysOldEvent: 11,
      title: "Remembering Begum Zainab Siddiqui (1941–2026)",
      body: "Retired educator Zainab Siddiqui touched hundreds of students across Oakland schools and organized our earliest weekend literacy circles.",
      honoreeName: "Zainab Siddiqui",
      familyName: "Siddiqui Family",
      location: "Oakland, CA",
      memorialDetails: "Condolence visits daily 4:00 PM – 6:30 PM at the Siddiqui residence; donations in lieu of flowers to the Youth Literacy Fund.",
    },
    {
      slug: "obituary-gopal",
      type: "obituary",
      authorKey: "admin",
      hoursOld: 98,
      daysOldEvent: 19,
      title: "In Memory of Dr. Gopalakrishnan Iyer (1945–2026)",
      body: "Dr. Iyer served neighborhood families as a family physician for 42 years and volunteered weekly at free health camps.",
      honoreeName: "Dr. Gopalakrishnan Iyer",
      familyName: "Iyer Family",
      location: "Sunnyvale, CA",
      memorialDetails: "Memorial tribute video and scholarship endowment notes available upon request.",
    },
    {
      slug: "obituary-shanta",
      type: "obituary",
      authorKey: "moderator",
      hoursOld: 140,
      daysOldEvent: 26,
      title: "Honoring Shantaben Desai (1939–2026)",
      body: "Beloved matriarch, classical vocalist, and dedicated supporter of our senior wellness mornings.",
      honoreeName: "Shantaben Desai",
      familyName: "Desai Family",
      location: "San Jose, CA",
      memorialDetails: "Memorial bhajan and family remembrance held privately with close relatives.",
    },
    {
      slug: "newborn-kiran",
      type: "newborn",
      authorKey: "admin",
      hoursOld: 145,
      daysOldEvent: 29,
      title: "Joyful Welcome to Baby Kiran Shah!",
      body: "Congratulations to the Shah household in Pleasanton on welcoming baby girl Kiran.",
      honoreeName: "Kiran Shah",
      familyName: "Shah Family",
      location: "Pleasanton, CA",
      memorialDetails: null,
    },
    {
      slug: "obituary-amina",
      type: "obituary",
      authorKey: "moderator",
      hoursOld: 170,
      daysOldEvent: 34,
      title: "Remembering Amina Begum Rahman (1942–2026)",
      body: "Beloved grandmother, community seamstress, and generous mentor to newly arrived families in Hayward.",
      honoreeName: "Amina Begum Rahman",
      familyName: "Rahman Family",
      location: "Hayward, CA",
      memorialDetails: "Community dua and tea gathering scheduled this Saturday at 4:00 PM.",
    },
  ];

  for (const life of lifeEventSeeds) {
    const id = seedUuid(`post:${life.slug}`);
    const createdAt = hoursAgo(baseMs, life.hoursOld);
    const eventDate = formatDateOnly(new Date(baseMs - life.daysOldEvent * 24 * 60 * 60 * 1000));
    postsRows.push({
      id,
      authorId: uid(life.authorKey),
      type: life.type,
      status: "published",
      title: life.title,
      body: life.body,
      externalUrl: null,
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
    });
    lifeEventRows.push({
      postId: id,
      honoreeName: life.honoreeName,
      familyName: life.familyName,
      eventDate,
      location: life.location,
      memorialDetails: life.memorialDetails,
    });
    if (life.mediaKeys) {
      attachMedia(life.slug, id, life.authorKey, life.mediaKeys);
    }
  }

  const hiddenPostId = seedUuid("post:hidden-crypto-promo");
  postsRows.push({
    id: hiddenPostId,
    authorId: uid("expired_ban_user"),
    type: "job",
    status: "hidden",
    title: "Guaranteed Weekly Trading Signals Group",
    body: "Join our private chat for guaranteed 30% weekly returns with zero risk—limited spots available today.",
    externalUrl: "https://example.org/promo",
    createdAt: hoursAgo(baseMs, 150),
    updatedAt: hoursAgo(baseMs, 148),
    deletedAt: null,
  });
  jobRows.push({
    postId: hiddenPostId,
    intent: "hiring",
    companyOrPerson: "FastSignals LLC",
    location: "Remote",
    workMode: "remote",
    employmentType: "contract",
    compensation: "Commission only",
    contactNote: null,
    isClosed: false,
  });

  const bannedAuthorPostId = seedUuid("post:banned-author-listing");
  postsRows.push({
    id: bannedAuthorPostId,
    authorId: uid("banned_user"),
    type: "job",
    status: "published",
    title: "Bulk Wholesale Electronics Reseller Wanted",
    body: "Contact me immediately for wholesale pallets and fast cash turnaround without invoices.",
    externalUrl: null,
    createdAt: hoursAgo(baseMs, 160),
    updatedAt: hoursAgo(baseMs, 160),
    deletedAt: null,
  });
  jobRows.push({
    postId: bannedAuthorPostId,
    intent: "hiring",
    companyOrPerson: "Verma Trading",
    location: "Hayward, CA",
    workMode: "onsite",
    employmentType: "contract",
    compensation: "Cash payout",
    contactNote: null,
    isClosed: false,
  });

  const postId = (slug: string) => seedUuid(`post:${slug}`);

  const commentSeeds: Array<{
    slug: string;
    postSlug: string;
    authorKey: string;
    body: string;
    externalUrl?: string | null;
    imageKey?: string | null;
    status?: "published" | "pending" | "hidden";
    hoursOld: number;
  }> = [
    {
      slug: "c-gala-1",
      postSlug: "event-spring-gala",
      authorKey: "hub_user",
      body: "Count our family in for four seats! Here is the easiest garage entrance if anyone is driving with grandparents.",
      imageKey: "comment-parking",
      hoursOld: 1.5,
    },
    {
      slug: "c-gala-2",
      postSlug: "event-spring-gala",
      authorKey: "family_spouse",
      body: "Menu looks wonderful—thank you for labeling nut-free and dairy-free dishes clearly.",
      hoursOld: 1.2,
    },
    {
      slug: "c-gala-3",
      postSlug: "event-spring-gala",
      authorKey: "member_public",
      body: "Shared the volunteer check-in sheet here for anyone helping at the welcome desk.",
      externalUrl: "https://example.org/events/gala-volunteers",
      hoursOld: 0.9,
    },
    {
      slug: "c-picnic-1",
      postSlug: "event-family-picnic",
      authorKey: "family_cousin",
      body: "We are setting up the chai and snacks table right beside Grove #4.",
      imageKey: "comment-chai",
      hoursOld: 12,
    },
    {
      slug: "c-picnic-2",
      postSlug: "event-family-picnic",
      authorKey: "member_private",
      body: "Bringing extra folding chairs and two boxes of Alphonso mangoes!",
      hoursOld: 10,
    },
    {
      slug: "c-study-1",
      postSlug: "news-study-wing",
      authorKey: "moderator",
      body: "",
      imageKey: "comment-whiteboard",
      hoursOld: 4,
    },
    {
      slug: "c-study-2",
      postSlug: "news-study-wing",
      authorKey: "family_parent",
      body: "Booked the quiet study table for Saturday morning tutoring—the new lighting is night and day.",
      hoursOld: 3.5,
    },
    {
      slug: "c-job-fe-1",
      postSlug: "job-frontend-redwood",
      authorKey: "hub_user",
      body: "Sent my cousin's portfolio link—she worked on accessible health forms at Kaiser.",
      externalUrl: "https://example.org/portfolio/nisha",
      hoursOld: 2.5,
    },
    {
      slug: "c-job-fe-2",
      postSlug: "job-frontend-redwood",
      authorKey: "expired_ban_user",
      body: "Is the team open to candidates graduating from CS Master's programs this June?",
      hoursOld: 2.1,
    },
    {
      slug: "c-job-clinic-1",
      postSlug: "job-clinic-fremont",
      authorKey: "member_private",
      body: "Sent you a DM with my sister's resume—she has 4 years of Epic scheduling experience.",
      hoursOld: 11,
    },
    {
      slug: "c-mat-1",
      postSlug: "matrimonial-1",
      authorKey: "member_public",
      body: "Warm wishes to your family! Passing this along to close family friends in Palo Alto.",
      hoursOld: 8,
    },
    {
      slug: "c-newborn-1",
      postSlug: "newborn-zayd",
      authorKey: "family_parent",
      body: "Our hearts are so full—welcome little Zayd!",
      hoursOld: 4.5,
    },
    {
      slug: "c-newborn-2",
      postSlug: "newborn-zayd",
      authorKey: "member_public",
      body: "Mubarak Aarav and Meera! Dropping off dinner on Thursday evening.",
      hoursOld: 4.1,
    },
    {
      slug: "c-obituary-1",
      postSlug: "obituary-harish",
      authorKey: "moderator",
      body: "Deepest condolences to the entire Patel family. Uncle Harish's library vision shaped an entire generation here.",
      hoursOld: 13,
    },
    {
      slug: "c-obituary-2",
      postSlug: "obituary-harish",
      authorKey: "member_private",
      body: "Sending strength and prayers. We will be at Sunday's remembrance.",
      hoursOld: 11.5,
    },
    {
      slug: "c-scholarship-1",
      postSlug: "news-scholarships",
      authorKey: "hub_user",
      body: "Here is the official FAFSA checklist for students applying this month.",
      externalUrl: "https://example.org/scholarships/checklist",
      hoursOld: 19,
    },
    {
      slug: "c-elders-1",
      postSlug: "event-elders-chai",
      authorKey: "family_parent",
      body: "I can pick up two elders from the Mission Warm Springs area around 9:30 AM.",
      hoursOld: 32,
    },
    {
      slug: "c-cpa-1",
      postSlug: "job-seeking-cpa",
      authorKey: "member_public",
      body: "Highly recommend Aarav—he helped our clinic clean up three years of payroll filings smoothly.",
      hoursOld: 22,
    },
    {
      slug: "c-pending-1",
      postSlug: "event-spring-gala",
      authorKey: "member_private",
      body: "Our youth bake table will also be raising funds for the scholarship endowment near the west foyer.",
      imageKey: "comment-pending-flyer",
      status: "pending",
      hoursOld: 0.4,
    },
    {
      slug: "c-pending-2",
      postSlug: "job-summer-intern",
      authorKey: "family_cousin",
      body: "Do community-college transfer students qualify for the CivicGrid internship track too?",
      status: "pending",
      hoursOld: 0.3,
    },
    {
      slug: "c-hidden-1",
      postSlug: "news-scholarships",
      authorKey: "banned_user",
      body: "DM me for paid essay writing service guaranteed scholarship approval.",
      status: "hidden",
      hoursOld: 18,
    },
    {
      slug: "c-report-target",
      postSlug: "job-summer-intern",
      authorKey: "expired_ban_user",
      body: "Check out this unrelated external referral link for quick freelance gigs.",
      externalUrl: "https://example.org/ref-signup",
      status: "published",
      hoursOld: 6,
    },
    {
      slug: "c-picnic-3",
      postSlug: "event-family-picnic",
      authorKey: "member_public",
      body: "Posted the friendly 8-over bracket so captains know tee-off times.",
      imageKey: "comment-cricket-score",
      hoursOld: 9.5,
    },
    {
      slug: "c-gala-4",
      postSlug: "event-spring-gala",
      authorKey: "family_parent",
      body: "For anyone arriving by BART, volunteers are running shuttle pickups from Fremont station every 20 minutes.",
      imageKey: "comment-transit-map",
      hoursOld: 0.7,
    },
    {
      slug: "c-hackathon-1",
      postSlug: "event-youth-hackathon",
      authorKey: "hub_user",
      body: "I can mentor two high-school teams on budgeting and pitching their project demos.",
      hoursOld: 10,
    },
    {
      slug: "c-hackathon-2",
      postSlug: "event-youth-hackathon",
      authorKey: "member_private",
      body: "My daughter is joining the beginner web track—thank you for providing loaner laptops!",
      hoursOld: 8.5,
    },
    {
      slug: "c-lantern-1",
      postSlug: "event-autumn-lantern",
      authorKey: "family_spouse",
      body: "Will there be dedicated stall tables for teen craft makers too?",
      hoursOld: 21,
    },
    {
      slug: "c-lantern-2",
      postSlug: "event-autumn-lantern",
      authorKey: "admin",
      body: "Yes! Four youth craft booths are reserved near the central fountain.",
      hoursOld: 20,
    },
    {
      slug: "c-pantry-1",
      postSlug: "news-weekend-pantry",
      authorKey: "family_cousin",
      body: "Packing crates with this crew was the highlight of my Sunday morning.",
      hoursOld: 13,
    },
    {
      slug: "c-pantry-2",
      postSlug: "news-weekend-pantry",
      authorKey: "member_public",
      body: "Count me in for next month's citrus pickup run from Brentwood.",
      hoursOld: 11,
    },
    {
      slug: "c-health-1",
      postSlug: "news-vision-health-fair",
      authorKey: "family_parent",
      body: "My mother appreciated having Gujarati and Hindi translators right at the intake desk.",
      hoursOld: 30,
    },
    {
      slug: "c-analyst-1",
      postSlug: "job-data-analyst",
      authorKey: "member_public",
      body: "Great team—I know two data analysts from UC Davis who would love this role.",
      hoursOld: 6.5,
    },
    {
      slug: "c-analyst-2",
      postSlug: "job-data-analyst",
      authorKey: "hub_user",
      body: "Shared with our mentorship group; SQL + dbt experience fits several grads.",
      hoursOld: 5.5,
    },
    {
      slug: "c-audit-1",
      postSlug: "job-cpa-q3-audit",
      authorKey: "admin",
      body: "Aarav helped our hall committee streamline donor receipts last year—highly recommend.",
      hoursOld: 16,
    },
    {
      slug: "c-dental-1",
      postSlug: "job-dental-pleasanton",
      authorKey: "member_private",
      body: "Forwarding this to my cousin who recently relocated to Dublin.",
      hoursOld: 27,
    },
    {
      slug: "c-supply-1",
      postSlug: "job-supply-chain-mentor",
      authorKey: "moderator",
      body: "Great opportunity for experienced hardware ops folks in the South Bay.",
      hoursOld: 39,
    },
    {
      slug: "c-ios-1",
      postSlug: "job-ios-contractor",
      authorKey: "family_cousin",
      body: "Shared the contract listing on our alum Slack channel.",
      externalUrl: "https://example.org/contracts/swiftui",
      hoursOld: 48,
    },
    {
      slug: "c-ux-1",
      postSlug: "job-ux-research-seeking",
      authorKey: "member_public",
      body: "Kavita, our Redwood Health design team is opening a staff UX researcher req next week—let's chat!",
      hoursOld: 56,
    },
    {
      slug: "c-ux-2",
      postSlug: "job-ux-research-seeking",
      authorKey: "hub_user",
      body: "Sent you a connection intro via DM as well.",
      hoursOld: 52,
    },
    {
      slug: "c-mat5-1",
      postSlug: "matrimonial-5",
      authorKey: "family_parent",
      body: "Sending best wishes—wonderful profile and very clear details.",
      hoursOld: 17,
    },
    {
      slug: "c-mat6-1",
      postSlug: "matrimonial-6",
      authorKey: "member_private",
      body: "Wishing your sister all the best from our family in Cupertino!",
      hoursOld: 35,
    },
    {
      slug: "c-mat7-1",
      postSlug: "matrimonial-7",
      authorKey: "admin",
      body: "Verified listing—may this connect two kind households.",
      hoursOld: 66,
    },
    {
      slug: "c-mat8-1",
      postSlug: "matrimonial-8",
      authorKey: "family_spouse",
      body: "Lovely write-up, Kavita! Passing along to relatives in San Mateo.",
      hoursOld: 79,
    },
    {
      slug: "c-av-1",
      postSlug: "job-event-av-help",
      authorKey: "member_public",
      body: "My nephew runs sound for local theater productions and might be free Sundays.",
      hoursOld: 74,
    },
    {
      slug: "c-biotech-1",
      postSlug: "job-grad-research-assistant",
      authorKey: "moderator",
      body: "Check out the Bay Area biotech mentorship list in our pinned Career post too.",
      hoursOld: 94,
    },
    {
      slug: "c-newborn-kiran-1",
      postSlug: "newborn-kiran",
      authorKey: "hub_user",
      body: "Warmest congratulations to the Shah family!",
      hoursOld: 138,
    },
    {
      slug: "c-obituary-amina-1",
      postSlug: "obituary-amina",
      authorKey: "family_parent",
      body: "May her memory be a blessing. We will always remember her warmth at center events.",
      hoursOld: 162,
    },
  ];

  const commentRows: SeedDataset["comments"] = commentSeeds.map((c) => {
    const img = c.imageKey ? media(c.imageKey) : null;
    const createdAt = hoursAgo(baseMs, c.hoursOld);
    return {
      id: seedUuid(`comment:${c.slug}`),
      postId: postId(c.postSlug),
      authorId: uid(c.authorKey),
      body: c.body,
      externalUrl: c.externalUrl ?? null,
      imageStorageKey: img ? img.storageKey : null,
      imageMimeType: img ? img.mimeType : null,
      imageByteSize: img ? img.byteSize : null,
      imageWidth: img ? img.width : null,
      imageHeight: img ? img.height : null,
      status: c.status ?? "published",
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
    };
  });

  const likePairs: Array<[string, string]> = [
    ["event-spring-gala", "admin"],
    ["event-spring-gala", "moderator"],
    ["event-spring-gala", "hub_user"],
    ["event-spring-gala", "family_spouse"],
    ["event-spring-gala", "member_public"],
    ["event-spring-gala", "member_private"],
    ["job-frontend-redwood", "admin"],
    ["job-frontend-redwood", "hub_user"],
    ["job-frontend-redwood", "family_cousin"],
    ["job-frontend-redwood", "moderator"],
    ["news-study-wing", "admin"],
    ["news-study-wing", "hub_user"],
    ["news-study-wing", "family_parent"],
    ["news-study-wing", "member_public"],
    ["news-scholarships", "hub_user"],
    ["news-scholarships", "moderator"],
    ["news-scholarships", "family_cousin"],
    ["newborn-zayd", "admin"],
    ["newborn-zayd", "moderator"],
    ["newborn-zayd", "family_parent"],
    ["newborn-zayd", "member_public"],
    ["newborn-zayd", "member_private"],
    ["obituary-harish", "admin"],
    ["obituary-harish", "moderator"],
    ["obituary-harish", "member_public"],
    ["matrimonial-1", "hub_user"],
    ["matrimonial-1", "moderator"],
    ["event-family-picnic", "hub_user"],
    ["event-family-picnic", "family_spouse"],
    ["job-clinic-fremont", "hub_user"],
    ["job-data-analyst", "admin"],
    ["job-data-analyst", "hub_user"],
    ["job-data-analyst", "member_public"],
    ["job-data-analyst", "moderator"],
    ["job-cpa-q3-audit", "admin"],
    ["job-cpa-q3-audit", "family_parent"],
    ["job-cpa-q3-audit", "member_public"],
    ["job-dental-pleasanton", "member_private"],
    ["job-dental-pleasanton", "hub_user"],
    ["job-supply-chain-mentor", "hub_user"],
    ["job-supply-chain-mentor", "moderator"],
    ["job-ios-contractor", "family_cousin"],
    ["job-ios-contractor", "hub_user"],
    ["job-ux-research-seeking", "member_public"],
    ["job-ux-research-seeking", "family_spouse"],
    ["job-ux-research-seeking", "moderator"],
    ["event-youth-hackathon", "admin"],
    ["event-youth-hackathon", "hub_user"],
    ["event-youth-hackathon", "family_cousin"],
    ["event-youth-hackathon", "member_private"],
    ["event-youth-hackathon", "member_public"],
    ["event-autumn-lantern", "moderator"],
    ["event-autumn-lantern", "family_spouse"],
    ["event-autumn-lantern", "member_public"],
    ["news-weekend-pantry", "hub_user"],
    ["news-weekend-pantry", "family_cousin"],
    ["news-weekend-pantry", "member_public"],
    ["news-weekend-pantry", "member_private"],
    ["news-vision-health-fair", "family_parent"],
    ["news-vision-health-fair", "hub_user"],
    ["news-vision-health-fair", "admin"],
    ["matrimonial-5", "family_parent"],
    ["matrimonial-5", "moderator"],
    ["matrimonial-6", "member_private"],
    ["matrimonial-6", "hub_user"],
    ["matrimonial-7", "admin"],
    ["matrimonial-8", "family_spouse"],
    ["newborn-kiran", "hub_user"],
    ["newborn-kiran", "moderator"],
    ["obituary-amina", "family_parent"],
    ["obituary-amina", "admin"],
  ];

  const likeRows: SeedDataset["postLikes"] = likePairs.map(([postSlug, userKey], idx) => ({
    postId: postId(postSlug),
    userId: uid(userKey),
    createdAt: hoursAgo(baseMs, idx * 0.5 + 0.2),
  }));

  const placeholderIds = {
    greatGrandfather: seedUuid("family-placeholder:great-grandfather"),
    grandfather: seedUuid("family-placeholder:grandfather"),
    grandmother: seedUuid("family-placeholder:grandmother"),
    mother: seedUuid("family-placeholder:mother"),
    uncle: seedUuid("family-placeholder:uncle"),
    childZayd: seedUuid("family-placeholder:child-zayd"),
  };

  const placeholderFamilyNodes: SeedDataset["placeholderFamilyNodes"] = [
    {
      id: placeholderIds.greatGrandfather,
      kind: "placeholder",
      userId: null,
      managedByUserId: uid("hub_user"),
      displayName: "Govindbhai Patel",
      gender: "male",
      birthYear: 1910,
      deathYear: 1988,
      isDeceased: true,
      notes: "Great-grandfather (depth-4 boundary node from Aarav/Zayd).",
      createdAt: hoursAgo(baseMs, 200),
      updatedAt: hoursAgo(baseMs, 200),
    },
    {
      id: placeholderIds.grandfather,
      kind: "placeholder",
      userId: null,
      managedByUserId: uid("hub_user"),
      displayName: "Harishchandra Patel",
      gender: "male",
      birthYear: 1936,
      deathYear: 2026,
      isDeceased: true,
      notes: "Community library founder and family patriarch.",
      createdAt: hoursAgo(baseMs, 195),
      updatedAt: hoursAgo(baseMs, 195),
    },
    {
      id: placeholderIds.grandmother,
      kind: "placeholder",
      userId: null,
      managedByUserId: uid("hub_user"),
      displayName: "Kamlaben Patel",
      gender: "female",
      birthYear: 1940,
      deathYear: null,
      isDeceased: false,
      notes: "Lives in Fremont with Rajesh and family.",
      createdAt: hoursAgo(baseMs, 190),
      updatedAt: hoursAgo(baseMs, 190),
    },
    {
      id: placeholderIds.mother,
      kind: "placeholder",
      userId: null,
      managedByUserId: uid("hub_user"),
      displayName: "Sunita Patel",
      gender: "female",
      birthYear: 1965,
      deathYear: null,
      isDeceased: false,
      notes: "Mother of Aarav and retired pharmacist.",
      createdAt: hoursAgo(baseMs, 185),
      updatedAt: hoursAgo(baseMs, 185),
    },
    {
      id: placeholderIds.uncle,
      kind: "placeholder",
      userId: null,
      managedByUserId: uid("family_cousin"),
      displayName: "Mahesh Desai",
      gender: "male",
      birthYear: 1967,
      deathYear: null,
      isDeceased: false,
      notes: "Nisha's father (branch connecting Patel & Desai households).",
      createdAt: hoursAgo(baseMs, 180),
      updatedAt: hoursAgo(baseMs, 180),
    },
    {
      id: placeholderIds.childZayd,
      kind: "placeholder",
      userId: null,
      managedByUserId: uid("hub_user"),
      displayName: "Zayd Patel",
      gender: "male",
      birthYear: 2026,
      deathYear: null,
      isDeceased: false,
      notes: "Newborn son of Aarav and Meera.",
      createdAt: hoursAgo(baseMs, 5),
      updatedAt: hoursAgo(baseMs, 5),
    },
  ];

  const rawEdges: Array<{
    slug: string;
    a: string;
    b: string;
    relationType: "parent_of" | "spouse_of" | "sibling_of";
    creatorKey: string;
  }> = [
    {
      slug: "ggf-to-gf",
      a: placeholderIds.greatGrandfather,
      b: placeholderIds.grandfather,
      relationType: "parent_of",
      creatorKey: "hub_user",
    },
    {
      slug: "gf-spouse-gm",
      a: placeholderIds.grandfather,
      b: placeholderIds.grandmother,
      relationType: "spouse_of",
      creatorKey: "hub_user",
    },
    {
      slug: "gf-to-rajesh",
      a: placeholderIds.grandfather,
      b: nid("family_parent"),
      relationType: "parent_of",
      creatorKey: "hub_user",
    },
    {
      slug: "gm-to-rajesh",
      a: placeholderIds.grandmother,
      b: nid("family_parent"),
      relationType: "parent_of",
      creatorKey: "hub_user",
    },
    {
      slug: "gf-to-uncle",
      a: placeholderIds.grandfather,
      b: placeholderIds.uncle,
      relationType: "parent_of",
      creatorKey: "hub_user",
    },
    {
      slug: "rajesh-sibling-uncle",
      a: nid("family_parent"),
      b: placeholderIds.uncle,
      relationType: "sibling_of",
      creatorKey: "family_parent",
    },
    {
      slug: "rajesh-spouse-sunita",
      a: nid("family_parent"),
      b: placeholderIds.mother,
      relationType: "spouse_of",
      creatorKey: "hub_user",
    },
    {
      slug: "rajesh-to-aarav",
      a: nid("family_parent"),
      b: nid("hub_user"),
      relationType: "parent_of",
      creatorKey: "hub_user",
    },
    {
      slug: "sunita-to-aarav",
      a: placeholderIds.mother,
      b: nid("hub_user"),
      relationType: "parent_of",
      creatorKey: "hub_user",
    },
    {
      slug: "uncle-to-nisha",
      a: placeholderIds.uncle,
      b: nid("family_cousin"),
      relationType: "parent_of",
      creatorKey: "family_cousin",
    },
    {
      slug: "aarav-spouse-meera",
      a: nid("hub_user"),
      b: nid("family_spouse"),
      relationType: "spouse_of",
      creatorKey: "hub_user",
    },
    {
      slug: "aarav-to-zayd",
      a: nid("hub_user"),
      b: placeholderIds.childZayd,
      relationType: "parent_of",
      creatorKey: "hub_user",
    },
    {
      slug: "meera-to-zayd",
      a: nid("family_spouse"),
      b: placeholderIds.childZayd,
      relationType: "parent_of",
      creatorKey: "family_spouse",
    },
  ];

  const familyEdgeRows: SeedDataset["familyEdges"] = rawEdges.map((edge) => {
    const canonical = canonicalEdgeNodes(edge.a, edge.b, edge.relationType);
    return {
      id: seedUuid(`family-edge:${edge.slug}`),
      fromNodeId: canonical.fromNodeId,
      toNodeId: canonical.toNodeId,
      relationType: canonical.relationType,
      createdByUserId: uid(edge.creatorKey),
      createdAt: hoursAgo(baseMs, 150),
    };
  });

  const rawFamilyRequests: Array<{
    slug: string;
    requesterKey: string;
    recipientKey: string;
    aNode: string;
    bNode: string;
    relationType: "parent_of" | "spouse_of" | "sibling_of";
    status: "pending" | "accepted" | "declined";
    message: string;
    hoursOld: number;
  }> = [
    {
      slug: "req-incoming-hub",
      requesterKey: "member_public",
      recipientKey: "hub_user",
      aNode: nid("member_public"),
      bNode: nid("hub_user"),
      relationType: "sibling_of",
      status: "pending",
      message: "Hi Aarav! Linking our families through the Fremont youth group.",
      hoursOld: 6,
    },
    {
      slug: "req-outgoing-hub",
      requesterKey: "hub_user",
      recipientKey: "admin",
      aNode: nid("hub_user"),
      bNode: nid("admin"),
      relationType: "sibling_of",
      status: "pending",
      message: "Connecting our cousin branch so we appear on the same tree.",
      hoursOld: 10,
    },
    {
      slug: "req-accepted-history",
      requesterKey: "hub_user",
      recipientKey: "family_spouse",
      aNode: nid("hub_user"),
      bNode: nid("family_spouse"),
      relationType: "spouse_of",
      status: "accepted",
      message: "Added you to the Patel-Mehta tree.",
      hoursOld: 160,
    },
    {
      slug: "req-declined-history",
      requesterKey: "expired_ban_user",
      recipientKey: "family_cousin",
      aNode: nid("expired_ban_user"),
      bNode: nid("family_cousin"),
      relationType: "sibling_of",
      status: "declined",
      message: "I think I clicked the wrong cousin profile—sorry!",
      hoursOld: 120,
    },
  ];

  const familyRequestRows: SeedDataset["familyConnectionRequests"] = rawFamilyRequests.map(
    (req) => {
      const canonical = canonicalEdgeNodes(req.aNode, req.bNode, req.relationType);
      const createdAt = hoursAgo(baseMs, req.hoursOld);
      return {
        id: seedUuid(`family-req:${req.slug}`),
        requesterUserId: uid(req.requesterKey),
        recipientUserId: uid(req.recipientKey),
        fromNodeId: canonical.fromNodeId,
        toNodeId: canonical.toNodeId,
        relationType: canonical.relationType,
        status: req.status,
        message: req.message,
        createdAt,
        respondedAt: req.status === "pending" ? null : hoursAgo(baseMs, req.hoursOld - 1),
      };
    }
  );

  const conversationRows: SeedDataset["conversations"] = [];
  const participantRows: SeedDataset["conversationParticipants"] = [];
  const messageRows: SeedDataset["messages"] = [];

  const dmSeeds: Array<{
    slug: string;
    userAKey: string;
    userBKey: string;
    status: "accepted" | "pending" | "declined";
    requestedByKey: string;
    readByKey: Record<string, number>;
    messages: Array<{ senderKey: string; body: string; hoursOld: number }>;
  }> = [
    {
      slug: "dm-hub-spouse",
      userAKey: "hub_user",
      userBKey: "family_spouse",
      status: "accepted",
      requestedByKey: "hub_user",
      readByKey: { hub_user: 3, family_spouse: 5 },
      messages: [
        {
          senderKey: "hub_user",
          body: "Did we RSVP for 4 seats at Saturday's Spring Gala?",
          hoursOld: 12,
        },
        {
          senderKey: "family_spouse",
          body: "Yes! I requested front-row wheelchair seating for Dad and Grandma.",
          hoursOld: 11.5,
        },
        {
          senderKey: "hub_user",
          body: "Perfect. Let's bring the stroller for Zayd just in case.",
          hoursOld: 11,
        },
        {
          senderKey: "family_spouse",
          body: "Also, Tariq said he is bringing mangoes to the Bayfront picnic next weekend.",
          hoursOld: 2.5,
        },
        {
          senderKey: "family_spouse",
          body: "Can you pick up extra chai cups on your way home from San Jose?",
          hoursOld: 1.5,
        },
      ],
    },
    {
      slug: "dm-hub-admin",
      userAKey: "hub_user",
      userBKey: "admin",
      status: "accepted",
      requestedByKey: "admin",
      readByKey: { hub_user: 4, admin: 2 },
      messages: [
        {
          senderKey: "admin",
          body: "Hi Aarav, thanks for posting the newborn announcement photo and helping with the study wing lighting.",
          hoursOld: 24,
        },
        {
          senderKey: "hub_user",
          body: "Happy to help! Let me know if the treasurer committee needs Q2 review.",
          hoursOld: 23,
        },
        {
          senderKey: "hub_user",
          body: "I also uploaded the FAFSA checklist link under the scholarship thread.",
          hoursOld: 5,
        },
        {
          senderKey: "hub_user",
          body: "Whenever you get a chance, could you review the family tree link request I sent?",
          hoursOld: 2,
        },
      ],
    },
    {
      slug: "dm-mod-public",
      userAKey: "moderator",
      userBKey: "member_public",
      status: "accepted",
      requestedByKey: "member_public",
      readByKey: { moderator: 3, member_public: 3 },
      messages: [
        {
          senderKey: "member_public",
          body: "Hi Farah, thanks for approving our Redwood Health job banner so quickly.",
          hoursOld: 36,
        },
        {
          senderKey: "moderator",
          body: "Anytime! Community engineering roles get lots of interest from new grads here.",
          hoursOld: 35,
        },
        {
          senderKey: "member_public",
          body: "Already had two great candidates reach out from the post.",
          hoursOld: 34,
        },
      ],
    },
    {
      slug: "dm-pending-incoming-hub",
      userAKey: "member_private",
      userBKey: "hub_user",
      status: "pending",
      requestedByKey: "member_private",
      readByKey: { member_private: 1, hub_user: 0 },
      messages: [
        {
          senderKey: "member_private",
          body: "Hi Aarav, I saw your CPA post—could we schedule a 20-minute call next week about small-clinic bookkeeping?",
          hoursOld: 3,
        },
      ],
    },
    {
      slug: "dm-pending-outgoing-hub",
      userAKey: "hub_user",
      userBKey: "member_public",
      status: "pending",
      requestedByKey: "hub_user",
      readByKey: { hub_user: 1, member_public: 0 },
      messages: [
        {
          senderKey: "hub_user",
          body: "Hey Tariq, passing along my cousin's resume for your frontend team!",
          hoursOld: 4,
        },
      ],
    },
    {
      slug: "dm-declined-old",
      userAKey: "expired_ban_user",
      userBKey: "family_cousin",
      status: "declined",
      requestedByKey: "expired_ban_user",
      readByKey: { expired_ban_user: 1, family_cousin: 1 },
      messages: [
        {
          senderKey: "expired_ban_user",
          body: "Hey, check out this side-hustle affiliate webinar!",
          hoursOld: 96,
        },
      ],
    },
    {
      slug: "dm-hub-parent",
      userAKey: "hub_user",
      userBKey: "family_parent",
      status: "accepted",
      requestedByKey: "family_parent",
      readByKey: { hub_user: 3, family_parent: 2 },
      messages: [
        {
          senderKey: "family_parent",
          body: "Beta, are you bringing Grandma's folding chair for the Spring Gala?",
          hoursOld: 18,
        },
        {
          senderKey: "hub_user",
          body: "Already loaded in the trunk! We will pick you up at 5:00 PM.",
          hoursOld: 17.5,
        },
        {
          senderKey: "family_parent",
          body: "Great, Mom made fresh gajar halwa for after dinner.",
          hoursOld: 17,
        },
      ],
    },
    {
      slug: "dm-cousin-spouse",
      userAKey: "family_cousin",
      userBKey: "family_spouse",
      status: "accepted",
      requestedByKey: "family_cousin",
      readByKey: { family_cousin: 4, family_spouse: 3 },
      messages: [
        {
          senderKey: "family_cousin",
          body: "Meera di, thank you for sharing the Pleasanton hygienist post—my friend applied today!",
          hoursOld: 28,
        },
        {
          senderKey: "family_spouse",
          body: "Awesome! Let me know when she sends her resume so I can flag Dr. Shah.",
          hoursOld: 27,
        },
        {
          senderKey: "family_cousin",
          body: "She sent it an hour ago. Also bringing extra paper cups for the picnic chai station!",
          hoursOld: 15,
        },
        {
          senderKey: "family_cousin",
          body: "Are you free Sunday morning to carpool to Grove #4?",
          hoursOld: 14,
        },
      ],
    },
    {
      slug: "dm-public-private",
      userAKey: "member_public",
      userBKey: "member_private",
      status: "accepted",
      requestedByKey: "member_public",
      readByKey: { member_public: 2, member_private: 1 },
      messages: [
        {
          senderKey: "member_public",
          body: "Hi Kavita, saw your UX research post—our Redwood Health product lead is opening a staff role next week.",
          hoursOld: 45,
        },
        {
          senderKey: "member_private",
          body: "Thank you Tariq! Would love to learn more about the team and patient portal roadmap.",
          hoursOld: 44,
        },
      ],
    },
  ];

  for (const dm of dmSeeds) {
    const convId = seedUuid(`conversation:${dm.slug}`);
    const userAId = uid(dm.userAKey);
    const userBId = uid(dm.userBKey);
    const [userLowId, userHighId] = canonicalPair(userAId, userBId);
    const lastMessage = dm.messages[dm.messages.length - 1];
    const firstMessage = dm.messages[0];
    const createdAt = hoursAgo(baseMs, firstMessage.hoursOld);
    const lastMessageAt = hoursAgo(baseMs, lastMessage.hoursOld);

    conversationRows.push({
      id: convId,
      userLowId,
      userHighId,
      status: dm.status,
      requestedById: uid(dm.requestedByKey),
      respondedAt: dm.status === "pending" ? null : createdAt,
      lastMessageSeq: dm.messages.length,
      lastMessageAt,
      lastMessageSenderId: uid(lastMessage.senderKey),
      createdAt,
      updatedAt: lastMessageAt,
    });

    participantRows.push(
      {
        conversationId: convId,
        userId: userAId,
        lastReadSeq: dm.readByKey[dm.userAKey] ?? 0,
        joinedAt: createdAt,
      },
      {
        conversationId: convId,
        userId: userBId,
        lastReadSeq: dm.readByKey[dm.userBKey] ?? 0,
        joinedAt: createdAt,
      }
    );

    dm.messages.forEach((msg, idx) => {
      messageRows.push({
        id: seedUuid(`message:${dm.slug}:${idx + 1}`),
        conversationId: convId,
        seq: idx + 1,
        senderId: uid(msg.senderKey),
        body: msg.body,
        createdAt: hoursAgo(baseMs, msg.hoursOld),
        deletedAt: null,
      });
    });
  }

  const userBlockRows: SeedDataset["userBlocks"] = [
    {
      blockerId: uid("hub_user"),
      blockedId: uid("banned_user"),
      createdAt: hoursAgo(baseMs, 72),
    },
  ];

  const reportRows: SeedDataset["reports"] = [
    {
      id: seedUuid("report:post-mat-1"),
      targetType: "post",
      targetId: postId("matrimonial-4"),
      reporterId: uid("hub_user"),
      reason: "inappropriate",
      details: "Please double-check contact consent note on behalf of the relative.",
      status: "open",
      resolvedById: null,
      resolutionNote: null,
      createdAt: hoursAgo(baseMs, 5),
      resolvedAt: null,
    },
    {
      id: seedUuid("report:post-mat-2"),
      targetType: "post",
      targetId: postId("matrimonial-4"),
      reporterId: uid("member_private"),
      reason: "other",
      details: "Duplicate inquiry—listing was also shared in another neighborhood group.",
      status: "open",
      resolvedById: null,
      resolutionNote: null,
      createdAt: hoursAgo(baseMs, 3.5),
      resolvedAt: null,
    },
    {
      id: seedUuid("report:comment-ext"),
      targetType: "comment",
      targetId: seedUuid("comment:c-report-target"),
      reporterId: uid("member_public"),
      reason: "spam",
      details: "Off-topic promotional referral link pasted in internship thread.",
      status: "open",
      resolvedById: null,
      resolutionNote: null,
      createdAt: hoursAgo(baseMs, 4),
      resolvedAt: null,
    },
    {
      id: seedUuid("report:user-expired-ban"),
      targetType: "user",
      targetId: uid("expired_ban_user"),
      reporterId: uid("family_cousin"),
      reason: "harassment",
      details: "Repeated unsolicited DMs after declining conversation request.",
      status: "open",
      resolvedById: null,
      resolutionNote: null,
      createdAt: hoursAgo(baseMs, 2),
      resolvedAt: null,
    },
    {
      id: seedUuid("report:dm-message"),
      targetType: "message",
      targetId: seedUuid("message:dm-declined-old:1"),
      reporterId: uid("family_cousin"),
      reason: "scam",
      details: "Unsolicited side-hustle affiliate link sent via direct message.",
      status: "open",
      resolvedById: null,
      resolutionNote: null,
      createdAt: hoursAgo(baseMs, 1.8),
      resolvedAt: null,
    },
    {
      id: seedUuid("report:resolved-hidden-post"),
      targetType: "post",
      targetId: hiddenPostId,
      reporterId: uid("member_public"),
      reason: "scam",
      details: "Guaranteed trading signals promotion.",
      status: "resolved",
      resolvedById: uid("moderator"),
      resolutionNote: "Post hidden and author given temporary cooldown.",
      createdAt: hoursAgo(baseMs, 149),
      resolvedAt: hoursAgo(baseMs, 148),
    },
    {
      id: seedUuid("report:dismissed-job"),
      targetType: "post",
      targetId: postId("job-frontend-redwood"),
      reporterId: uid("expired_ban_user"),
      reason: "misinformation",
      details: "Thought salary band looked outdated.",
      status: "dismissed",
      resolvedById: uid("admin"),
      resolutionNote: "Verified directly with hiring manager; salary band is accurate.",
      createdAt: hoursAgo(baseMs, 2.8),
      resolvedAt: hoursAgo(baseMs, 2.4),
    },
  ];

  const moderationLogRows: SeedDataset["moderationLogs"] = [
    {
      id: seedUuid("modlog:role-mod"),
      actorId: uid("admin"),
      action: "role_changed",
      targetType: "user",
      targetId: uid("moderator"),
      reason: "Appointed Bay Area chapter community moderator.",
      metadata: { previousRole: "USER", nextRole: "MODERATOR" },
      createdAt: hoursAgo(baseMs, 240),
    },
    {
      id: seedUuid("modlog:user-banned"),
      actorId: uid("admin"),
      action: "user_banned",
      targetType: "user",
      targetId: uid("banned_user"),
      reason: "Repeated unsolicited commercial spam in community threads.",
      metadata: { banExpires: null },
      createdAt: hoursAgo(baseMs, 155),
    },
    {
      id: seedUuid("modlog:post-hidden"),
      actorId: uid("moderator"),
      action: "post_hidden",
      targetType: "post",
      targetId: hiddenPostId,
      reason: "Unsolicited financial trading scheme violates community guidelines.",
      metadata: { previousStatus: "published", nextStatus: "hidden" },
      createdAt: hoursAgo(baseMs, 148),
    },
    {
      id: seedUuid("modlog:report-resolved"),
      actorId: uid("moderator"),
      action: "report_resolved",
      targetType: "report",
      targetId: seedUuid("report:resolved-hidden-post"),
      reason: "Post hidden and author notified.",
      metadata: { targetType: "post", targetId: hiddenPostId },
      createdAt: hoursAgo(baseMs, 148),
    },
    {
      id: seedUuid("modlog:comment-hidden"),
      actorId: uid("moderator"),
      action: "comment_hidden",
      targetType: "comment",
      targetId: seedUuid("comment:c-hidden-1"),
      reason: "Commercial essay-writing solicitation removed.",
      metadata: { previousStatus: "published", nextStatus: "hidden" },
      createdAt: hoursAgo(baseMs, 17.5),
    },
    {
      id: seedUuid("modlog:post-approved-mat-1"),
      actorId: uid("moderator"),
      action: "post_approved",
      targetType: "post",
      targetId: postId("matrimonial-1"),
      reason: "Verified family consent and details.",
      metadata: { previousStatus: "pending", nextStatus: "published" },
      createdAt: hoursAgo(baseMs, 9.5),
    },
    {
      id: seedUuid("modlog:post-approved-mat-2"),
      actorId: uid("admin"),
      action: "post_approved",
      targetType: "post",
      targetId: postId("matrimonial-2"),
      reason: "Approved self-posted matrimonial profile.",
      metadata: { previousStatus: "pending", nextStatus: "published" },
      createdAt: hoursAgo(baseMs, 33),
    },
    {
      id: seedUuid("modlog:report-dismissed"),
      actorId: uid("admin"),
      action: "report_dismissed",
      targetType: "report",
      targetId: seedUuid("report:dismissed-job"),
      reason: "Confirmed job compensation range with employer.",
      metadata: { targetType: "post", targetId: postId("job-frontend-redwood") },
      createdAt: hoursAgo(baseMs, 2.4),
    },
  ];

  return {
    posts: postsRows,
    jobPosts: jobRows,
    eventNewsPosts: eventNewsRows,
    matrimonialPosts: matrimonialRows,
    lifeEvents: lifeEventRows,
    postAttachments: attachmentRows,
    comments: commentRows,
    postLikes: likeRows,
    placeholderFamilyNodes,
    familyEdges: familyEdgeRows,
    familyConnectionRequests: familyRequestRows,
    conversations: conversationRows,
    conversationParticipants: participantRows,
    messages: messageRows,
    userBlocks: userBlockRows,
    reports: reportRows,
    moderationLogs: moderationLogRows,
  };
}
