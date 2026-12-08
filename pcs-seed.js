const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL,
    },
  },
});

async function main() {
  // ─── Part A: Create PrintCutStick Organization ───────────────────────────
  console.log('Creating PrintCutStick organization...');

  const org = await prisma.organization.create({
    data: {
      name: 'PrintCutStick',
      slug: 'printcutstick',
      industry: 'other',
      phone: '+14706654132',
      website: 'https://printcutstick.net',
      city: 'Atlanta',
      state: 'GA',
      timezone: 'America/New_York',
      aiPersona: 'Sam',
      plan: 'STARTER',
      planStatus: 'TRIAL',
      trialEndsAt: new Date('2026-12-10T00:00:00.000Z'),
    },
  });

  console.log(`✅ Org created: ${org.id} — ${org.name}`);

  // ─── Part B: Seed KnowledgeItems ─────────────────────────────────────────
  const now = new Date();
  const approvedBy = 'owner-seed-2026-11-26';

  const knowledgeItems = [
    // ── PRICE items ──────────────────────────────────────────────────────
    {
      type: 'PRICE',
      scope: 'PERMANENT',
      body: 'Vinyl banners (13oz): $5.00 per square foot. Minimum order $70. Example sizes: 2x4ft = $70 (minimum applies), 3x6ft = $90, 4x8ft = $160, 4x10ft = $200.',
      structuredJson: { type: 'price', service: 'vinyl-banner-13oz', unit: 'per_sqft', amount: 5.00, minimum: 70, margin_pct: 52 },
    },
    {
      type: 'PRICE',
      scope: 'PERMANENT',
      body: 'Heavy-duty 20oz blockout banners: $6.00 per square foot. Minimum order $70. Best for high-traffic or outdoor events requiring extra durability.',
      structuredJson: { type: 'price', service: 'vinyl-banner-20oz-blockout', unit: 'per_sqft', amount: 6.00, minimum: 70, margin_pct: 55.3 },
    },
    {
      type: 'PRICE',
      scope: 'PERMANENT',
      body: 'Retractable banner stand kits (complete kit, print + hardware): $170.00 each. Ready to display, great for trade shows and events.',
      structuredJson: { type: 'price', service: 'retractable-banner-kit', unit: 'each', amount: 170.00, margin_pct: 42.7 },
    },
    {
      type: 'PRICE',
      scope: 'PERMANENT',
      body: 'Pro dye-sublimated table covers: 6ft = $207.00, 8ft = $244.00. Full-color custom print, professional finish.',
      structuredJson: { type: 'price', service: 'table-cover-dye-sub', variants: [{ size: '6ft', amount: 207.00 }, { size: '8ft', amount: 244.00 }], margin_pct: 40.1 },
    },
    {
      type: 'PRICE',
      scope: 'PERMANENT',
      body: 'Budget table covers (reship, solid color): 6ft = $58.00. Good for quick needs on a budget.',
      structuredJson: { type: 'price', service: 'table-cover-budget', variants: [{ size: '6ft', amount: 58.00 }], margin_pct: 40.1 },
    },
    {
      type: 'PRICE',
      scope: 'PERMANENT',
      body: 'Yard signs 18x24 inch — available in quantity orders only: 300-pack = $1,353.00; 500-pack = $2,246.00. Quantities under 300 are quote-only due to minimum vendor order requirements.',
      structuredJson: { type: 'price', service: 'yard-sign-18x24', variants: [{ qty: 300, amount: 1353.00 }, { qty: 500, amount: 2246.00 }], small_qty: 'QUOTE-ONLY', margin_pct: 40.0 },
    },
    {
      type: 'PRICE',
      scope: 'PERMANENT',
      body: 'Die-cut stickers 3x3 inch: 100-pack = $52.00; 500-pack = $272.00; 1000-pack = $416.00. Small quantities (under 100) are quote-only.',
      structuredJson: { type: 'price', service: 'die-cut-sticker-3x3', variants: [{ qty: 100, amount: 52.00 }, { qty: 500, amount: 272.00 }, { qty: 1000, amount: 416.00 }], small_qty: 'QUOTE-ONLY', margin_pct: 40.0 },
    },
    {
      type: 'PRICE',
      scope: 'PERMANENT',
      body: 'Self-adhesive vinyl, perforated window vinyl, floor decals, and wall graphics: $9.00 per square foot. Minimum order $70.',
      structuredJson: { type: 'price', service: 'adhesive-vinyl-and-graphics', unit: 'per_sqft', amount: 9.00, minimum: 70, margin_pct: 41.4 },
    },
    {
      type: 'PRICE',
      scope: 'PERMANENT',
      body: 'Coroplast rigid signs (4mm): $9.00 per square foot, minimum $70. PVC/Sintra 3mm rigid signs: $11.00 per square foot, minimum $70. ACM aluminum signs: $15.00 per square foot, minimum $90.',
      structuredJson: { type: 'price', service: 'rigid-signs', variants: [{ material: 'coroplast-4mm', per_sqft: 9.00, minimum: 70 }, { material: 'pvc-sintra-3mm', per_sqft: 11.00, minimum: 70 }, { material: 'acm-aluminum-3mm', per_sqft: 15.00, minimum: 90 }] },
    },
    {
      type: 'PRICE',
      scope: 'PERMANENT',
      body: 'Vehicle magnets (12x18 inch pair): $99.00 per pair. Great for temporary branding on company vehicles.',
      structuredJson: { type: 'price', service: 'vehicle-magnet-12x18-pair', unit: 'pair', amount: 99.00, margin_pct: 40.1 },
    },

    // ── SERVICE items ─────────────────────────────────────────────────────
    {
      type: 'SERVICE',
      scope: 'PERMANENT',
      body: 'PrintCutStick offers custom vinyl banners in any size — 13oz standard, 20oz heavy-duty blockout, or 8oz lightweight. Perfect for storefronts, events, grand openings, and outdoor advertising.',
      structuredJson: { service: 'vinyl-banners', category: 'signage', available_online: true },
    },
    {
      type: 'SERVICE',
      scope: 'PERMANENT',
      body: 'Custom vehicle wraps and fleet graphics — full wraps, partial wraps, and spot decals for cars, trucks, vans, trailers, and food trucks. This service is quote-only due to variable sizing and install complexity. Contact us for a quote.',
      structuredJson: { service: 'vehicle-wraps', category: 'custom-auto', requires_quote: true },
    },
    {
      type: 'SERVICE',
      scope: 'PERMANENT',
      body: 'Rigid signs in a variety of materials: Coroplast (yard signs), PVC/Sintra (indoor/outdoor signs), ACM aluminum (long-lasting outdoor panels), and foam board (indoor displays). Priced by square foot online; complex installs go to quote.',
      structuredJson: { service: 'rigid-signs', category: 'signage', available_online: true },
    },
    {
      type: 'SERVICE',
      scope: 'PERMANENT',
      body: 'Table covers in professional dye-sublimated or budget options. Perfect for trade shows, pop-up events, and branded tables. Available in 6ft and 8ft sizes.',
      structuredJson: { service: 'table-covers', category: 'signage', available_online: true },
    },
    {
      type: 'SERVICE',
      scope: 'PERMANENT',
      body: 'Custom window, wall, and floor graphics — perforated window decals for one-way vision, wall murals and graphics, floor decals for retail and event spaces. All priced at $9/sqft.',
      structuredJson: { service: 'window-wall-floor-graphics', category: 'signage', available_online: true },
    },
    {
      type: 'SERVICE',
      scope: 'PERMANENT',
      body: 'Custom yard signs (18x24) available in bulk quantities (300 and 500-packs). Great for political campaigns, real estate, construction, and events. Smaller quantities are quote-only.',
      structuredJson: { service: 'yard-signs', category: 'signage', bulk_only: true },
    },
    {
      type: 'SERVICE',
      scope: 'PERMANENT',
      body: 'Die-cut stickers in custom shapes and sizes. Quantities starting at 100. Great for branding, promotions, and retail.',
      structuredJson: { service: 'die-cut-stickers', category: 'signage', min_qty: 100 },
    },
    {
      type: 'SERVICE',
      scope: 'PERMANENT',
      body: 'Professional installation service is available for wraps and large-format graphics in the Atlanta metro area. Installation pricing is always quote-based — contact us to discuss your project.',
      structuredJson: { service: 'installation', category: 'custom-auto', requires_quote: true, service_area: 'Atlanta metro' },
    },

    // ── POLICY items ──────────────────────────────────────────────────────
    {
      type: 'POLICY',
      scope: 'PERMANENT',
      body: 'PrintCutStick serves the Atlanta metro area, including Griffin, south-metro, and surrounding counties. We offer local pickup and professional installation within our service area.',
      structuredJson: { policy: 'service-area', area: 'Atlanta metro / south metro Georgia', pickup_available: true },
    },
    {
      type: 'POLICY',
      scope: 'PERMANENT',
      body: 'Vehicle wrap and large-format installation services always require a quote. We do not list fixed installation prices online because every project is unique. Submit a quote request and we will respond within 1 business day.',
      structuredJson: { policy: 'wrap-install-quote-required', reason: 'Variable sizing and complexity' },
    },
    {
      type: 'POLICY',
      scope: 'PERMANENT',
      body: 'We never mention client names or brand names in our marketing, website, or communications. Our portfolio shows work types and results without identifying specific clients.',
      structuredJson: { policy: 'no-client-brand-names', scope: 'marketing, website, social, outreach' },
    },
    {
      type: 'POLICY',
      scope: 'PERMANENT',
      body: 'All custom print orders have a minimum order value. Standard minimum is $70. ACM aluminum signs have a $90 minimum. Yard signs are available in quantity packs (300 or 500 minimum). Items under these minimums require a quote.',
      structuredJson: { policy: 'minimum-order', standard_minimum: 70, acm_minimum: 90, yard_sign_min_qty: 300 },
    },
    {
      type: 'POLICY',
      scope: 'PERMANENT',
      body: 'No returns or exchanges on custom printed items. All sales are final once production begins. If there is a print defect or error on our part, we will reprint at no charge.',
      structuredJson: { policy: 'no-returns-custom-print', reprint_on_defect: true },
    },

    // ── FACT items ────────────────────────────────────────────────────────
    {
      type: 'FACT',
      scope: 'PERMANENT',
      body: 'PrintCutStick has 25+ years of experience in vehicle wraps, fleet graphics, and custom signage. Founded in Atlanta, Georgia, we bring deep trade expertise to every project.',
      structuredJson: { fact: 'experience', years: 25, specialty: 'vehicle wraps, fleet graphics, custom signage' },
    },
    {
      type: 'FACT',
      scope: 'PERMANENT',
      body: 'PrintCutStick is an Atlanta-based custom print and signage shop specializing in banners, vehicle wraps, table covers, yard signs, stickers, and rigid signs for businesses and events.',
      structuredJson: { fact: 'business-description', location: 'Atlanta, GA', products: ['banners', 'vehicle wraps', 'table covers', 'yard signs', 'stickers', 'rigid signs'] },
    },
    {
      type: 'FACT',
      scope: 'PERMANENT',
      body: 'All printing is handled by trusted vendors and professional-grade equipment. PrintCutStick manages the full process — design coordination, production, and delivery or installation — so you get a seamless experience.',
      structuredJson: { fact: 'operations', model: 'vendor-managed-print', value_prop: 'full-service end-to-end' },
    },
  ];

  console.log(`Seeding ${knowledgeItems.length} KnowledgeItems for org ${org.id}...`);

  let seeded = 0;
  for (const item of knowledgeItems) {
    await prisma.knowledgeItem.create({
      data: {
        organizationId: org.id,
        type: item.type,
        scope: item.scope,
        body: item.body,
        structuredJson: item.structuredJson,
        status: 'APPROVED',
        approvedBy: approvedBy,
        approvedAt: now,
      },
    });
    seeded++;
  }

  console.log(`✅ Seeded ${seeded} KnowledgeItems`);
  console.log(`\n=== SUMMARY ===`);
  console.log(`Org ID: ${org.id}`);
  console.log(`Org Name: ${org.name}`);
  console.log(`KnowledgeItems seeded: ${seeded}`);
  console.log(`  PRICE: ${knowledgeItems.filter(k => k.type === 'PRICE').length}`);
  console.log(`  SERVICE: ${knowledgeItems.filter(k => k.type === 'SERVICE').length}`);
  console.log(`  POLICY: ${knowledgeItems.filter(k => k.type === 'POLICY').length}`);
  console.log(`  FACT: ${knowledgeItems.filter(k => k.type === 'FACT').length}`);

  return { orgId: org.id, seeded };
}

main()
  .catch((e) => {
    console.error('Error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
