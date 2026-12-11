import sharp from "sharp";
import { buildAvatarStorageKey, getAvatarInitials } from "@/lib/avatar-utils";
import { putMediaObject } from "@/lib/storage";

export type SeedMediaKind = "image" | "pdf";
export type SeedImageFormat = "webp" | "png" | "jpeg";

export interface GeneratedSeedAsset {
  storageKey: string;
  originalName: string;
  kind: SeedMediaKind;
  mimeType: "image/webp" | "image/png" | "image/jpeg" | "application/pdf";
  body: Buffer;
  byteSize: number;
  width: number | null;
  height: number | null;
}

export interface SeedImageSpec {
  key: string;
  originalName: string;
  format: SeedImageFormat;
  title: string;
  subtitle: string;
  badge: string;
  accentHex: string;
  bgHex: string;
  width?: number;
  height?: number;
}

export interface SeedPdfSpec {
  key: string;
  originalName: string;
  heading: string;
  lines: string[];
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function wrapLines(text: string, maxChars: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
      }
      current = word;
    }
  }
  if (current) {
    lines.push(current);
  }
  return lines.slice(0, 3);
}

function escapePdfText(value: string): string {
  return value
    .replaceAll("\\", "\\\\")
    .replaceAll("(", "\\(")
    .replaceAll(")", "\\)");
}

function buildCardSvg(spec: SeedImageSpec): string {
  const width = spec.width ?? 1200;
  const height = spec.height ?? 750;
  const badge = escapeXml(spec.badge.toUpperCase());
  const titleLines = wrapLines(spec.title, 30).map(escapeXml);
  const subtitleLines = wrapLines(spec.subtitle, 54).map(escapeXml);

  const titleMarkup = titleLines
    .map(
      (line, idx) =>
        `<text x="88" y="${260 + idx * 66}" font-family="DejaVu Sans, Arial, sans-serif" font-size="52" font-weight="700" fill="#F8FAFC">${line}</text>`
    )
    .join("");

  const subtitleStartY = 260 + titleLines.length * 66 + 24;
  const subtitleMarkup = subtitleLines
    .map(
      (line, idx) =>
        `<text x="88" y="${subtitleStartY + idx * 38}" font-family="DejaVu Sans, Arial, sans-serif" font-size="26" font-weight="400" fill="#CBD5E1">${line}</text>`
    )
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${spec.bgHex}" />
      <stop offset="100%" stop-color="#0F172A" />
    </linearGradient>
    <linearGradient id="accentGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${spec.accentHex}" />
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0.35" />
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#bgGrad)" />
  <circle cx="${width - 120}" cy="130" r="210" fill="${spec.accentHex}" fill-opacity="0.16" />
  <circle cx="${width - 240}" cy="${height - 80}" r="150" fill="${spec.accentHex}" fill-opacity="0.12" />
  <rect x="64" y="64" width="${width - 128}" height="${height - 128}" rx="28" fill="#0B1220" fill-opacity="0.45" stroke="${spec.accentHex}" stroke-opacity="0.4" stroke-width="2" />
  <rect x="88" y="108" width="${Math.max(180, badge.length * 14 + 44)}" height="44" rx="22" fill="${spec.accentHex}" />
  <text x="110" y="137" font-family="DejaVu Sans, Arial, sans-serif" font-size="18" font-weight="700" letter-spacing="1.5" fill="#0F172A">${badge}</text>
  ${titleMarkup}
  ${subtitleMarkup}
  <rect x="88" y="${height - 124}" width="160" height="4" rx="2" fill="url(#accentGrad)" />
  <text x="88" y="${height - 88}" font-family="DejaVu Sans, Arial, sans-serif" font-size="20" font-weight="600" fill="#94A3B8">Community X</text>
  <text x="${width - 88}" y="${height - 88}" text-anchor="end" font-family="DejaVu Sans, Arial, sans-serif" font-size="18" fill="#64748B">Bay Area Chapter</text>
</svg>`;
}

export function getSeedAssetCatalog(): {
  images: SeedImageSpec[];
  pdfs: SeedPdfSpec[];
} {
  return {
    images: [
      {
        key: "event-gala-1",
        originalName: "spring-community-gala-banner.webp",
        format: "webp",
        badge: "Community Event",
        title: "Annual Spring Community Gala 2026",
        subtitle: "Cultural showcase, dinner, and youth recognition awards at Mission Cultural Center.",
        accentHex: "#F59E0B",
        bgHex: "#1E293B",
      },
      {
        key: "event-gala-2",
        originalName: "gala-seating-floorplan.png",
        format: "png",
        badge: "Venue Map",
        title: "Main Hall Seating & Stage Layout",
        subtitle: "Family tables, kids activity zone, and wheelchair-accessible front seating.",
        accentHex: "#38BDF8",
        bgHex: "#172554",
      },
      {
        key: "event-gala-3",
        originalName: "gala-menu-highlights.jpeg",
        format: "jpeg",
        badge: "Dinner Menu",
        title: "Catered Vegetarian & Heritage Buffet",
        subtitle: "Prepared by Spice Route Kitchen with allergen-labeled stations.",
        accentHex: "#34D399",
        bgHex: "#064E3B",
      },
      {
        key: "event-picnic",
        originalName: "summer-picnic-flyer.webp",
        format: "webp",
        badge: "Outdoor Gathering",
        title: "Bayfront Family Picnic & Cricket Cup",
        subtitle: "Bring picnic blankets for friendly matches, potluck snacks, and chai.",
        accentHex: "#4ADE80",
        bgHex: "#14532D",
      },
      {
        key: "job-frontend",
        originalName: "senior-frontend-role-card.webp",
        format: "webp",
        badge: "Hiring • Hybrid",
        title: "Senior Frontend Engineer — Redwood Health",
        subtitle: "TypeScript, Next.js, and accessible patient portals in San Francisco.",
        accentHex: "#60A5FA",
        bgHex: "#1E1B4B",
      },
      {
        key: "job-clinic",
        originalName: "clinic-coordinator-banner.png",
        format: "png",
        badge: "Hiring • Onsite",
        title: "Pediatric Clinic Coordinator — Fremont",
        subtitle: "Full-time bilingual front-office and scheduling specialist role.",
        accentHex: "#2DD4BF",
        bgHex: "#134E4A",
      },
      {
        key: "news-hall",
        originalName: "community-center-renovation.webp",
        format: "webp",
        badge: "Community News",
        title: "Library & Youth Study Wing Reopens",
        subtitle: "New quiet desks, high-speed fiber, and weekend tutoring hours.",
        accentHex: "#A78BFA",
        bgHex: "#2E1065",
      },
      {
        key: "news-scholarship-1",
        originalName: "scholarship-recipients-2026.jpeg",
        format: "jpeg",
        badge: "Scholarship",
        title: "2026 Merit Scholarship Applications Open",
        subtitle: "Six $2,500 grants supporting college freshmen and trade school apprentices.",
        accentHex: "#FBBF24",
        bgHex: "#451A03",
      },
      {
        key: "news-scholarship-2",
        originalName: "mentorship-cohort-schedule.webp",
        format: "webp",
        badge: "Mentorship",
        title: "Career Mentorship Kickoff Cohort",
        subtitle: "Small-group resume reviews and mock interviews every Saturday morning.",
        accentHex: "#F472B6",
        bgHex: "#500724",
      },
      {
        key: "newborn-welcome",
        originalName: "newborn-announcement-card.webp",
        format: "webp",
        badge: "New Arrival",
        title: "Warm Welcome to Baby Zayd Patel",
        subtitle: "Congratulations to the Patel-Mehta family on their newest member.",
        accentHex: "#FB7185",
        bgHex: "#4C0519",
      },
      {
        key: "comment-parking",
        originalName: "venue-parking-entrance.png",
        format: "png",
        badge: "Helpful Tip",
        title: "Bartlett Garage Level 2 Access",
        subtitle: "Closest elevator exit to the Mission Cultural Center main lobby.",
        accentHex: "#38BDF8",
        bgHex: "#0C4A6E",
        width: 960,
        height: 600,
      },
      {
        key: "comment-chai",
        originalName: "picnic-chai-station.webp",
        format: "webp",
        badge: "Volunteer Setup",
        title: "Chai & Snacks Table — Grove #4",
        subtitle: "Look for the blue canopy beside the cricket pitch scoreboard.",
        accentHex: "#F59E0B",
        bgHex: "#422006",
        width: 960,
        height: 600,
      },
      {
        key: "comment-whiteboard",
        originalName: "study-wing-hours-board.jpeg",
        format: "jpeg",
        badge: "Weekend Hours",
        title: "Tutoring Schedule Snapshot",
        subtitle: "Math & Science drop-in hours posted outside Room 2B.",
        accentHex: "#A78BFA",
        bgHex: "#1E1B4B",
        width: 960,
        height: 600,
      },
      {
        key: "comment-pending-flyer",
        originalName: "community-bake-sale-snapshot.webp",
        format: "webp",
        badge: "Member Photo",
        title: "Youth Fundraiser Bake Table",
        subtitle: "Fresh cardamom cookies and mango lassi cups ready.",
        accentHex: "#34D399",
        bgHex: "#064E3B",
        width: 960,
        height: 600,
      },
      {
        key: "job-data-analyst",
        originalName: "data-analyst-opportunity.webp",
        format: "webp",
        badge: "Hiring • Hybrid",
        title: "Healthcare Operations Analyst — Oakland",
        subtitle: "SQL, dbt, and dashboard reporting for community clinics.",
        accentHex: "#38BDF8",
        bgHex: "#0F172A",
      },
      {
        key: "job-cpa-tax",
        originalName: "small-business-tax-clinic.png",
        format: "png",
        badge: "Seeking Projects",
        title: "Small Business Bookkeeping & Tax Prep",
        subtitle: "QuickBooks cleanup, payroll setup, and quarterly filings.",
        accentHex: "#FBBF24",
        bgHex: "#3B0764",
      },
      {
        key: "job-dental-hygienist",
        originalName: "dental-practice-hiring.jpeg",
        format: "jpeg",
        badge: "Hiring • Part-Time",
        title: "Dental Hygienist — Pleasanton Family Care",
        subtitle: "Flexible Tue/Thu/Sat schedule with competitive hourly pay.",
        accentHex: "#2DD4BF",
        bgHex: "#042F2E",
      },
      {
        key: "event-coding-bootcamp-1",
        originalName: "youth-stem-hackathon-cover.webp",
        format: "webp",
        badge: "Youth Workshop",
        title: "Bay Area Youth STEM & Career Hackathon",
        subtitle: "Saturday coding mentors, robotics demos, and college prep panels.",
        accentHex: "#818CF8",
        bgHex: "#1E1B4B",
      },
      {
        key: "event-coding-bootcamp-2",
        originalName: "youth-stem-schedule-card.png",
        format: "png",
        badge: "Track Schedule",
        title: "Beginner Web, Hardware & College Q&A Tracks",
        subtitle: "Open to grades 7–12; laptops available to borrow on site.",
        accentHex: "#A78BFA",
        bgHex: "#312E81",
      },
      {
        key: "event-diwali-mela",
        originalName: "autumn-lantern-fair-banner.jpeg",
        format: "jpeg",
        badge: "Cultural Fair",
        title: "Autumn Lantern & Artisan Market",
        subtitle: "Local food stalls, henna artists, and classical music ensemble.",
        accentHex: "#FB923C",
        bgHex: "#431407",
      },
      {
        key: "news-food-pantry",
        originalName: "weekend-pantry-harvest.webp",
        format: "webp",
        badge: "Community Impact",
        title: "1,400 Pounds of Fresh Produce Distributed",
        subtitle: "Thank you to local orchards and 26 weekend volunteers.",
        accentHex: "#4ADE80",
        bgHex: "#052E16",
      },
      {
        key: "news-health-camp",
        originalName: "free-vision-health-fair.png",
        format: "png",
        badge: "Wellness Update",
        title: "Free Vision & Glucose Screening Recap",
        subtitle: "112 community elders checked at the Fremont center.",
        accentHex: "#F472B6",
        bgHex: "#4A044E",
      },
      {
        key: "comment-cricket-score",
        originalName: "cricket-cup-bracket.webp",
        format: "webp",
        badge: "Match Bracket",
        title: "Friendly Cup Round-Robin Groups",
        subtitle: "Group A starts 10:00 AM, Group B starts 11:15 AM.",
        accentHex: "#4ADE80",
        bgHex: "#14532D",
        width: 960,
        height: 600,
      },
      {
        key: "comment-transit-map",
        originalName: "bart-shuttle-pickup.png",
        format: "png",
        badge: "Transit Note",
        title: "Fremont BART Volunteer Carpool Spot",
        subtitle: "Pickups run every 20 minutes from the east kiss-and-ride lane.",
        accentHex: "#60A5FA",
        bgHex: "#172554",
        width: 960,
        height: 600,
      },
    ],
    pdfs: [
      {
        key: "pdf-gala-schedule",
        originalName: "spring-gala-schedule.pdf",
        heading: "Community X - Annual Spring Gala 2026 Program",
        lines: [
          "5:30 PM - Doors Open & Welcome Reception",
          "6:15 PM - Community Updates & Scholarship Awards",
          "7:00 PM - Youth Cultural Performances",
          "7:45 PM - Heritage Dinner Buffet",
          "9:00 PM - Family Photos & Closing Remarks",
        ],
      },
      {
        key: "pdf-annual-bulletin",
        originalName: "community-annual-bulletin.pdf",
        heading: "Community X - 2026 Annual Bulletin & Directory Notes",
        lines: [
          "1. Library & Youth Study Wing hours: Tue-Sun 10 AM - 7 PM",
          "2. Merit Scholarship deadline: April 30, 2026",
          "3. Volunteer committee contacts available in the member feed",
          "4. Emergency family support fund inquiries: contact moderators",
        ],
      },
    ],
  };
}

export async function renderSeedImage(
  spec: SeedImageSpec
): Promise<GeneratedSeedAsset> {
  const svgBuffer = Buffer.from(buildCardSvg(spec), "utf8");
  const pipeline = sharp(svgBuffer);

  const encoded =
    spec.format === "png"
      ? await pipeline
          .png({ compressionLevel: 9 })
          .toBuffer({ resolveWithObject: true })
      : spec.format === "jpeg"
        ? await pipeline
            .jpeg({ quality: 85, mozjpeg: true })
            .toBuffer({ resolveWithObject: true })
        : await pipeline
            .webp({ quality: 82 })
            .toBuffer({ resolveWithObject: true });

  const mimeType =
    spec.format === "png"
      ? "image/png"
      : spec.format === "jpeg"
        ? "image/jpeg"
        : "image/webp";

  const scope = spec.key.startsWith("comment-") ? "comment" : "post";

  return {
    storageKey: `media/seed/${scope}/${spec.originalName}`,
    originalName: spec.originalName,
    kind: "image",
    mimeType,
    body: encoded.data,
    byteSize: encoded.data.byteLength,
    width: encoded.info.width,
    height: encoded.info.height,
  };
}

export function renderSeedPdf(spec: SeedPdfSpec): GeneratedSeedAsset {
  const textCommands = [
    "BT",
    "/F1 16 Tf",
    "54 740 Td",
    `(${escapePdfText(spec.heading)}) Tj`,
    "/F1 11 Tf",
    ...spec.lines.flatMap((line) => ["0 -24 Td", `(${escapePdfText(line)}) Tj`]),
    "ET",
  ].join("\n");

  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
    `4 0 obj\n<< /Length ${Buffer.byteLength(textCommands, "utf8")} >>\nstream\n${textCommands}\nendstream\nendobj\n`,
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];

  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  const body = Buffer.from(pdf, "utf8");

  return {
    storageKey: `media/seed/post/${spec.originalName}`,
    originalName: spec.originalName,
    kind: "pdf",
    mimeType: "application/pdf",
    body,
    byteSize: body.byteLength,
    width: null,
    height: null,
  };
}

export async function generateAndStoreSeedMedia(): Promise<
  Map<string, GeneratedSeedAsset>
> {
  const catalog = getSeedAssetCatalog();
  const assets = new Map<string, GeneratedSeedAsset>();

  for (const imageSpec of catalog.images) {
    const asset = await renderSeedImage(imageSpec);
    await putMediaObject({
      storageKey: asset.storageKey,
      body: asset.body,
      mimeType: asset.mimeType,
      originalName: asset.originalName,
      kind: "image",
    });
    assets.set(imageSpec.key, asset);
  }

  for (const pdfSpec of catalog.pdfs) {
    const asset = renderSeedPdf(pdfSpec);
    await putMediaObject({
      storageKey: asset.storageKey,
      body: asset.body,
      mimeType: asset.mimeType,
      originalName: asset.originalName,
      kind: "pdf",
    });
    assets.set(pdfSpec.key, asset);
  }

  return assets;
}

const SEED_AVATAR_PALETTES = [
  ["#0f766e", "#14b8a6"],
  ["#b45309", "#f59e0b"],
  ["#be123c", "#fb7185"],
  ["#0369a1", "#38bdf8"],
  ["#047857", "#34d399"],
  ["#4338ca", "#818cf8"],
  ["#c2410c", "#fb923c"],
  ["#6d28d9", "#a78bfa"],
] as const;

export async function renderAndStoreSeedAvatar({
  userId,
  name,
  versionUuid,
  paletteIndex,
}: {
  userId: string;
  name: string;
  versionUuid: string;
  paletteIndex: number;
}): Promise<string> {
  const [from, to] =
    SEED_AVATAR_PALETTES[paletteIndex % SEED_AVATAR_PALETTES.length];
  const initials = escapeXml(getAvatarInitials(name));
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
  <defs>
    <linearGradient id="avatarGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${from}" />
      <stop offset="100%" stop-color="${to}" />
    </linearGradient>
  </defs>
  <rect width="256" height="256" fill="url(#avatarGrad)" />
  <circle cx="210" cy="46" r="64" fill="#ffffff" fill-opacity="0.1" />
  <circle cx="48" cy="212" r="54" fill="#000000" fill-opacity="0.08" />
  <circle cx="128" cy="128" r="112" fill="none" stroke="#ffffff" stroke-opacity="0.22" stroke-width="3" />
  <text x="128" y="148" text-anchor="middle" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="88" font-weight="700" letter-spacing="-2" fill="#ffffff">${initials}</text>
</svg>`;

  const body = await sharp(Buffer.from(svg, "utf8"))
    .resize(256, 256)
    .webp({ quality: 86 })
    .toBuffer();

  const storageKey = buildAvatarStorageKey(userId, versionUuid);
  await putMediaObject({
    storageKey,
    body,
    mimeType: "image/webp",
    originalName: "avatar.webp",
    kind: "image",
  });

  return storageKey;
}
