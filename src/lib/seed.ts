// MULUADU PHARMACY — Idempotent database seed.
//
// Server-only module. Contains ALL the seed logic for the pharmacy:
//   - 2 users (owner + admin)
//   - 8 categories
//   - 4 suppliers
//   - 16 medicines
//   - sample sales, purchases, expenses, activity logs, notifications
//   - default settings
//
// The function is idempotent: running it twice will NOT create duplicates.
// Strategy:
//   - Users, categories, settings → upsert by @unique field (email / name / key)
//   - Suppliers, medicines → check-first pattern (findFirst by name, skip if exists)
//   - Time-series records (sales, purchases, expenses, logs, notifications) →
//     skipped entirely if any already exist (count > 0)
//
// Prisma-provider-agnostic: uses only standard Prisma API calls (no SQLite- or
// PostgreSQL-specific syntax), so the same module works in both the sandbox
// (SQLite) and production (PostgreSQL/Neon).
//
// Consumers:
//   - `prisma/seed.ts` — wraps runSeed() for the `bun run db:seed` CLI script.
//   - `src/app/api/setup/route.ts` — one-time HTTP endpoint to seed the
//     production database after the first Vercel deploy.

import bcrypt from "bcryptjs";
import { addDays, subDays, subMonths } from "date-fns";
import { db } from "@/lib/db";

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export interface SeedCounts {
  users: number;
  categories: number;
  suppliers: number;
  medicines: number;
  sales: number;
  purchases: number;
  expenses: number;
  activityLogs: number;
  notifications: number;
  settings: number;
}

export interface SeedResult {
  newlySeeded: boolean;
  message: string;
  counts: SeedCounts;
}

// ---------------------------------------------------------------------------
// Helper: count all entities (used for both the early-return path and the
// post-seed path so the response shape is identical).
// ---------------------------------------------------------------------------

async function getCounts(): Promise<SeedCounts> {
  const [
    users,
    categories,
    suppliers,
    medicines,
    sales,
    purchases,
    expenses,
    activityLogs,
    notifications,
    settings,
  ] = await Promise.all([
    db.user.count(),
    db.category.count(),
    db.supplier.count(),
    db.medicine.count(),
    db.sale.count(),
    db.purchase.count(),
    db.expense.count(),
    db.activityLog.count(),
    db.notification.count(),
    db.setting.count(),
  ]);
  return {
    users,
    categories,
    suppliers,
    medicines,
    sales,
    purchases,
    expenses,
    activityLogs,
    notifications,
    settings,
  };
}

// ---------------------------------------------------------------------------
// Main entry point
// ---------------------------------------------------------------------------

/**
 * Seeds the database with demo data. Idempotent — safe to call multiple times.
 *
 * Behavior:
 *   - If users already exist, the database is considered "already seeded" and
 *     the function returns the current counts WITHOUT modifying anything.
 *   - Otherwise, creates the owner + admin users (upserted by email) and all
 *     supporting demo data (categories, suppliers, medicines, sales, etc.).
 *   - Time-series records (sales/purchases/expenses/logs/notifications) are
 *     skipped if any already exist, so a partial seed state from a previous
 *     interrupted run won't be doubled up.
 */
export async function runSeed(): Promise<SeedResult> {
  console.log("🌱 runSeed() — checking existing state...");

  // --- Idempotency guard ----------------------------------------------------
  // If the database already has users, treat it as already-seeded and return
  // the current counts. The setup endpoint relies on this so it can be safely
  // called multiple times.
  const existingUserCount = await db.user.count();
  if (existingUserCount > 0) {
    console.log(`  ℹ️  Database already has ${existingUserCount} user(s). Skipping seed.`);
    return {
      newlySeeded: false,
      message: "Database already seeded — no changes made.",
      counts: await getCounts(),
    };
  }

  console.log("  ✓ No users found — running full seed.");

  // --- Users (upsert by unique email) ---------------------------------------
  const ownerHash = await bcrypt.hash("mulu@122122", 10);
  const adminHash = await bcrypt.hash("admin123", 10);

  const owner = await db.user.upsert({
    where: { email: "muluadupharmacy@gmail.com" },
    update: {
      name: "Muluadu Owner",
      passwordHash: ownerHash,
      role: "OWNER",
      phone: "+251 911 000 000",
      active: true,
      lastLoginAt: new Date(),
    },
    create: {
      email: "muluadupharmacy@gmail.com",
      name: "Muluadu Owner",
      passwordHash: ownerHash,
      role: "OWNER",
      phone: "+251 911 000 000",
      active: true,
      lastLoginAt: new Date(),
    },
  });

  const admin = await db.user.upsert({
    where: { email: "admin@pharmacy.com" },
    update: {
      name: "Head Pharmacist",
      passwordHash: adminHash,
      role: "ADMIN",
      phone: "+251 911 000 099",
      active: true,
      lastLoginAt: subDays(new Date(), 1),
    },
    create: {
      email: "admin@pharmacy.com",
      name: "Head Pharmacist",
      passwordHash: adminHash,
      role: "ADMIN",
      phone: "+251 911 000 099",
      active: true,
      lastLoginAt: subDays(new Date(), 1),
    },
  });

  console.log(`  ✓ Created users: ${owner.email}, ${admin.email}`);

  // --- Categories (upsert by unique name) -----------------------------------
  const categoryData = [
    { name: "Antibiotics", description: "Bacterial infection treatments" },
    { name: "Painkillers", description: "Analgesics and anti-inflammatory" },
    { name: "Vitamins", description: "Supplements and vitamins" },
    { name: "Syrups", description: "Liquid medications" },
    { name: "Injection", description: "Injectable medications" },
    { name: "Baby Products", description: "Infant and baby care" },
    { name: "Medical Equipment", description: "Devices and supplies" },
    { name: "Antacids", description: "Digestive and stomach relief" },
  ];
  const categories = await Promise.all(
    categoryData.map((c) =>
      db.category.upsert({
        where: { name: c.name },
        update: { description: c.description },
        create: c,
      }),
    ),
  );
  console.log(`  ✓ Created ${categories.length} categories`);

  const catByName = Object.fromEntries(categories.map((c) => [c.name, c]));

  // --- Suppliers (check-first — name is not @unique) ------------------------
  const supplierData = [
    {
      name: "MediSource Distributors",
      company: "MediSource Inc.",
      phone: "+251 11 200 1000",
      email: "orders@medisource.com",
      address: "120 Industrial Pkwy, Addis Ababa",
      outstandingBalance: 1250.0,
    },
    {
      name: "PharmaPlus Wholesale",
      company: "PharmaPlus LLC",
      phone: "+251 11 200 1100",
      email: "sales@pharmaplus.com",
      address: "85 Commerce St, Dire Dawa",
      outstandingBalance: 0,
    },
    {
      name: "GlobalMed Supplies",
      company: "GlobalMed Corp",
      phone: "+251 11 200 1200",
      email: "contact@globalmed.com",
      address: "9 Trade Center Blvd, Adama",
      outstandingBalance: 540.75,
    },
    {
      name: "HealthFirst Pharma",
      company: "HealthFirst Ltd",
      phone: "+251 11 200 1300",
      email: "support@healthfirst.com",
      address: "44 Medical Way, Bahir Dar",
      outstandingBalance: 0,
    },
  ];
  const suppliers: Awaited<ReturnType<typeof db.supplier.create>>[] = [];
  for (const s of supplierData) {
    const existing = await db.supplier.findFirst({ where: { name: s.name } });
    if (existing) {
      suppliers.push(existing);
      continue;
    }
    suppliers.push(await db.supplier.create({ data: s }));
  }
  console.log(`  ✓ Ensured ${suppliers.length} suppliers`);

  // --- Medicines (check-first by name + batchNumber) ------------------------
  const now = new Date();
  const medicineData: Array<{
    name: string;
    genericName?: string;
    brand?: string;
    category: string;
    supplierIdx: number;
    batchNumber?: string;
    purchasePrice: number;
    sellingPrice: number;
    quantity: number;
    unit?: string;
    expirationDate?: Date;
    manufacturingDate?: Date;
    status?: string;
    reorderLevel?: number;
  }> = [
    { name: "Paracetamol 500mg", genericName: "Paracetamol", brand: "Tylenol", category: "Painkillers", supplierIdx: 0, batchNumber: "PCM-2024-A", purchasePrice: 0.08, sellingPrice: 0.25, quantity: 540, unit: "tablet", expirationDate: addDays(now, 540), manufacturingDate: subMonths(now, 6), reorderLevel: 100 },
    { name: "Ibuprofen 400mg", genericName: "Ibuprofen", brand: "Advil", category: "Painkillers", supplierIdx: 1, batchNumber: "IBU-2024-B", purchasePrice: 0.12, sellingPrice: 0.35, quantity: 8, unit: "tablet", expirationDate: addDays(now, 380), manufacturingDate: subMonths(now, 4), reorderLevel: 80 },
    { name: "Amoxicillin 500mg", genericName: "Amoxicillin", brand: "Amoxil", category: "Antibiotics", supplierIdx: 0, batchNumber: "AMX-2024-C", purchasePrice: 0.22, sellingPrice: 0.60, quantity: 220, unit: "capsule", expirationDate: addDays(now, 280), manufacturingDate: subMonths(now, 3), reorderLevel: 60 },
    { name: "Azithromycin 250mg", genericName: "Azithromycin", brand: "Zithromax", category: "Antibiotics", supplierIdx: 2, batchNumber: "AZI-2024-D", purchasePrice: 0.45, sellingPrice: 1.10, quantity: 0, unit: "tablet", expirationDate: addDays(now, 200), manufacturingDate: subMonths(now, 5), reorderLevel: 50 },
    { name: "Vitamin C 1000mg", genericName: "Ascorbic Acid", brand: "Redoxon", category: "Vitamins", supplierIdx: 1, batchNumber: "VTC-2024-E", purchasePrice: 0.10, sellingPrice: 0.40, quantity: 320, unit: "tablet", expirationDate: addDays(now, 720), manufacturingDate: subMonths(now, 2), reorderLevel: 100 },
    { name: "Vitamin D3 5000IU", genericName: "Cholecalciferol", brand: "D-Cure", category: "Vitamins", supplierIdx: 3, batchNumber: "VTD-2024-F", purchasePrice: 0.15, sellingPrice: 0.55, quantity: 6, unit: "capsule", expirationDate: addDays(now, 25), manufacturingDate: subMonths(now, 8), reorderLevel: 50 },
    { name: "Omeprazole 20mg", genericName: "Omeprazole", brand: "Prilosec", category: "Antacids", supplierIdx: 0, batchNumber: "OMP-2024-G", purchasePrice: 0.18, sellingPrice: 0.50, quantity: 180, unit: "capsule", expirationDate: addDays(now, 360), manufacturingDate: subMonths(now, 6), reorderLevel: 80 },
    { name: "Cetirizine 10mg", genericName: "Cetirizine", brand: "Zyrtec", category: "Antacids", supplierIdx: 1, batchNumber: "CTZ-2024-H", purchasePrice: 0.09, sellingPrice: 0.30, quantity: 145, unit: "tablet", expirationDate: addDays(now, 12), manufacturingDate: subMonths(now, 10), reorderLevel: 60 },
    { name: "Metformin 850mg", genericName: "Metformin", brand: "Glucophage", category: "Antacids", supplierIdx: 2, batchNumber: "MTF-2024-I", purchasePrice: 0.07, sellingPrice: 0.28, quantity: 95, unit: "tablet", expirationDate: addDays(now, 400), manufacturingDate: subMonths(now, 4), reorderLevel: 70 },
    { name: "Cough Syrup 100ml", genericName: "Dextromethorphan", brand: "Robitussin", category: "Syrups", supplierIdx: 0, batchNumber: "CSY-2024-J", purchasePrice: 1.80, sellingPrice: 4.50, quantity: 42, unit: "bottle", expirationDate: addDays(now, 220), manufacturingDate: subMonths(now, 5), reorderLevel: 20 },
    { name: "Antacid Suspension 200ml", genericName: "Aluminium Hydroxide", brand: "Mylanta", category: "Syrups", supplierIdx: 1, batchNumber: "ANT-2024-K", purchasePrice: 2.10, sellingPrice: 5.20, quantity: 3, unit: "bottle", expirationDate: addDays(now, 180), manufacturingDate: subMonths(now, 7), reorderLevel: 15 },
    { name: "Insulin Pen 100IU", genericName: "Insulin Glargine", brand: "Lantus", category: "Injection", supplierIdx: 3, batchNumber: "INS-2024-L", purchasePrice: 12.50, sellingPrice: 28.00, quantity: 28, unit: "pen", expirationDate: addDays(now, 90), manufacturingDate: subMonths(now, 2), reorderLevel: 10 },
    { name: "Heparin Injection 5000IU", genericName: "Heparin", brand: "Hep-Lock", category: "Injection", supplierIdx: 2, batchNumber: "HEP-2024-M", purchasePrice: 3.40, sellingPrice: 8.20, quantity: 65, unit: "vial", expirationDate: subDays(now, 5), manufacturingDate: subMonths(now, 14), reorderLevel: 20 },
    { name: "Baby Formula 400g", genericName: "Infant Formula", brand: "Similac", category: "Baby Products", supplierIdx: 0, batchNumber: "BFO-2024-N", purchasePrice: 8.00, sellingPrice: 14.50, quantity: 36, unit: "tin", expirationDate: addDays(now, 480), manufacturingDate: subMonths(now, 3), reorderLevel: 15 },
    { name: "Digital Thermometer", brand: "Omron", category: "Medical Equipment", supplierIdx: 1, batchNumber: "THM-2024-O", purchasePrice: 6.50, sellingPrice: 15.00, quantity: 24, unit: "piece", expirationDate: undefined, manufacturingDate: undefined, reorderLevel: 10 },
    { name: "Blood Pressure Monitor", brand: "Omron", category: "Medical Equipment", supplierIdx: 3, batchNumber: "BPM-2024-P", purchasePrice: 32.00, sellingPrice: 65.00, quantity: 12, unit: "piece", reorderLevel: 5 },
  ];

  const meds: Awaited<ReturnType<typeof db.medicine.create>>[] = [];
  for (const m of medicineData) {
    const existing = await db.medicine.findFirst({
      where: { name: m.name, batchNumber: m.batchNumber ?? null },
    });
    if (existing) {
      meds.push(existing);
      continue;
    }
    meds.push(
      await db.medicine.create({
        data: {
          name: m.name,
          genericName: m.genericName,
          brand: m.brand,
          categoryId: catByName[m.category].id,
          supplierId: suppliers[m.supplierIdx].id,
          batchNumber: m.batchNumber,
          purchasePrice: m.purchasePrice,
          sellingPrice: m.sellingPrice,
          quantity: m.quantity,
          unit: m.unit ?? "piece",
          expirationDate: m.expirationDate,
          manufacturingDate: m.manufacturingDate,
          status: m.status ?? "ACTIVE",
          reorderLevel: m.reorderLevel ?? 10,
        },
      }),
    );
  }
  console.log(`  ✓ Ensured ${meds.length} medicines`);

  // --- Sample sales (skip if any already exist) -----------------------------
  const existingSales = await db.sale.count();
  if (existingSales === 0) {
    const invoicePrefix = "INV";
    let invCounter = 1000;
    const salesToCreate: Array<{
      createdAt: Date;
      customerName?: string;
      items: Array<{
        medicineId: string;
        medicineName: string;
        quantity: number;
        unitPrice: number;
        purchasePrice: number;
        total: number;
      }>;
      paymentMethod: string;
      userId: string;
    }> = [];

    // Helper to pick a random medicine that is in stock
    const pickMed = (n: number) => {
      const available = meds.filter((m) => m.quantity > 5);
      const out: typeof meds = [];
      for (let i = 0; i < n && available.length > 0; i++) {
        const idx = Math.floor(Math.random() * available.length);
        out.push(available[idx]);
        available.splice(idx, 1);
      }
      return out;
    };

    for (let d = 6; d >= 0; d--) {
      const numSales = d === 0 ? 2 : Math.floor(Math.random() * 2) + 1;
      for (let s = 0; s < numSales; s++) {
        const picked = pickMed(Math.floor(Math.random() * 3) + 1);
        if (picked.length === 0) continue;
        const items = picked.map((m) => {
          const qty = Math.floor(Math.random() * 4) + 1;
          return {
            medicineId: m.id,
            medicineName: m.name,
            quantity: qty,
            unitPrice: m.sellingPrice,
            purchasePrice: m.purchasePrice,
            total: Number((m.sellingPrice * qty).toFixed(2)),
          };
        });
        salesToCreate.push({
          createdAt: subDays(now, d),
          customerName: ["Walk-in Customer", "John Smith", "Maria Garcia", "Walk-in Customer"][s % 4],
          items,
          paymentMethod: ["CASH", "CARD", "MOBILE"][s % 3],
          userId: s % 2 === 0 ? owner.id : admin.id,
        });
      }
    }

    for (const s of salesToCreate) {
      const subtotal = Number(s.items.reduce((a, b) => a + b.total, 0).toFixed(2));
      const tax = Number((subtotal * 0.0).toFixed(2));
      const total = Number((subtotal + tax).toFixed(2));
      invCounter++;
      const sale = await db.sale.create({
        data: {
          invoiceNumber: `${invoicePrefix}-${invCounter}`,
          userId: s.userId,
          customerName: s.customerName,
          subtotal,
          discount: 0,
          tax,
          total,
          paymentMethod: s.paymentMethod,
          status: "COMPLETED",
          createdAt: s.createdAt,
          items: {
            create: s.items.map((it) => ({
              medicineId: it.medicineId,
              medicineName: it.medicineName,
              quantity: it.quantity,
              unitPrice: it.unitPrice,
              purchasePrice: it.purchasePrice,
              total: it.total,
            })),
          },
        },
      });

      for (const it of s.items) {
        const med = await db.medicine.findUnique({ where: { id: it.medicineId } });
        if (!med) continue;
        const newQty = Math.max(0, med.quantity - it.quantity);
        await db.medicine.update({
          where: { id: it.medicineId },
          data: { quantity: newQty },
        });
        await db.stockMovement.create({
          data: {
            medicineId: it.medicineId,
            type: "SALE",
            quantity: -it.quantity,
            balance: newQty,
            reference: sale.invoiceNumber,
            note: `Sale ${sale.invoiceNumber}`,
          },
        });
      }
    }
    console.log(`  ✓ Created ${salesToCreate.length} sales`);
  } else {
    console.log(`  ℹ️  ${existingSales} sales already exist — skipping sales creation.`);
  }

  // --- Sample purchases (skip if any already exist) -------------------------
  const existingPurchases = await db.purchase.count();
  if (existingPurchases === 0) {
    const purchaseItems = [
      { medIdx: 0, qty: 200, unitPrice: 0.08 },
      { medIdx: 4, qty: 150, unitPrice: 0.10 },
      { medIdx: 6, qty: 100, unitPrice: 0.18 },
      { medIdx: 8, qty: 80, unitPrice: 0.07 },
      { medIdx: 13, qty: 20, unitPrice: 8.00 },
      { medIdx: 14, qty: 15, unitPrice: 6.50 },
    ];

    let poCounter = 5000;
    for (let i = 0; i < 3; i++) {
      const slice = purchaseItems.slice(i * 2, i * 2 + 2);
      if (slice.length === 0) break;
      poCounter++;
      const total = Number(slice.reduce((a, b) => a + b.qty * b.unitPrice, 0).toFixed(2));
      const status = i === 0 ? "RECEIVED" : i === 1 ? "RECEIVED" : "PENDING";
      const purchase = await db.purchase.create({
        data: {
          invoiceNumber: `PO-${poCounter}`,
          supplierId: suppliers[i % suppliers.length].id,
          userId: owner.id,
          total,
          status,
          createdAt: subDays(now, (i + 1) * 3),
          items: {
            create: slice.map((it) => ({
              medicineId: meds[it.medIdx].id,
              medicineName: meds[it.medIdx].name,
              quantity: it.qty,
              unitPrice: it.unitPrice,
              total: Number((it.qty * it.unitPrice).toFixed(2)),
            })),
          },
        },
      });

      if (status === "RECEIVED") {
        for (const it of slice) {
          const med = await db.medicine.findUnique({ where: { id: meds[it.medIdx].id } });
          if (!med) continue;
          const newQty = med.quantity + it.qty;
          await db.medicine.update({
            where: { id: med.id },
            data: { quantity: newQty },
          });
          await db.stockMovement.create({
            data: {
              medicineId: med.id,
              type: "PURCHASE",
              quantity: it.qty,
              balance: newQty,
              reference: purchase.invoiceNumber,
              note: `Purchase ${purchase.invoiceNumber}`,
            },
          });
        }
      }
    }
    console.log(`  ✓ Created 3 purchases`);
  } else {
    console.log(`  ℹ️  ${existingPurchases} purchases already exist — skipping purchase creation.`);
  }

  // --- Sample expenses (skip if any already exist) --------------------------
  const existingExpenses = await db.expense.count();
  if (existingExpenses === 0) {
    const expenseData = [
      { category: "RENT", amount: 1200, description: "Monthly store rent", daysAgo: 5 },
      { category: "ELECTRICITY", amount: 180.5, description: "Electricity bill", daysAgo: 4 },
      { category: "INTERNET", amount: 60, description: "Monthly internet", daysAgo: 3 },
      { category: "SALARY", amount: 2400, description: "Staff salary", daysAgo: 2 },
      { category: "TRANSPORT", amount: 75.25, description: "Delivery fuel", daysAgo: 1 },
    ];
    for (const e of expenseData) {
      await db.expense.create({
        data: {
          category: e.category,
          amount: e.amount,
          description: e.description,
          date: subDays(now, e.daysAgo),
          userId: owner.id,
        },
      });
    }
    console.log(`  ✓ Created 5 expenses`);
  } else {
    console.log(`  ℹ️  ${existingExpenses} expenses already exist — skipping expense creation.`);
  }

  // --- Activity logs (skip if any already exist) ----------------------------
  const existingLogs = await db.activityLog.count();
  if (existingLogs === 0) {
    const logEntries = [
      { userId: owner.id, userName: owner.name, action: "LOGIN", module: "Auth", description: "Owner signed in" },
      { userId: admin.id, userName: admin.name, action: "CREATE_SALE", module: "Sales", description: "Created sale INV-1001" },
      { userId: admin.id, userName: admin.name, action: "UPDATE_STOCK", module: "Inventory", description: "Adjusted stock for Paracetamol" },
      { userId: owner.id, userName: owner.name, action: "CREATE_PURCHASE", module: "Purchases", description: "Created purchase PO-5001" },
      { userId: owner.id, userName: owner.name, action: "CREATE_EXPENSE", module: "Expenses", description: "Recorded rent expense" },
    ];
    for (let i = 0; i < logEntries.length; i++) {
      const l = logEntries[i];
      await db.activityLog.create({
        data: {
          ...l,
          createdAt: subDays(now, i),
        },
      });
    }
    console.log(`  ✓ Created ${logEntries.length} activity logs`);
  } else {
    console.log(`  ℹ️  ${existingLogs} activity logs already exist — skipping log creation.`);
  }

  // --- Notifications (skip if any already exist) ----------------------------
  const existingNotifications = await db.notification.count();
  if (existingNotifications === 0) {
    const lowStock = meds.filter((m) => m.quantity > 0 && m.quantity <= m.reorderLevel);
    const outOfStock = meds.filter((m) => m.quantity === 0);
    const expiringSoon = meds.filter(
      (m) => m.expirationDate && m.expirationDate > now && m.expirationDate < addDays(now, 30),
    );
    const expired = meds.filter((m) => m.expirationDate && m.expirationDate < now);

    for (const m of lowStock) {
      await db.notification.create({
        data: {
          type: "LOW_STOCK",
          title: "Low Stock Alert",
          message: `${m.name} is running low (${m.quantity} ${m.unit} left, reorder level ${m.reorderLevel}).`,
          priority: "MEDIUM",
          entityId: m.id,
        },
      });
    }
    for (const m of outOfStock) {
      await db.notification.create({
        data: {
          type: "OUT_OF_STOCK",
          title: "Out of Stock",
          message: `${m.name} is out of stock. Please reorder immediately.`,
          priority: "HIGH",
          entityId: m.id,
        },
      });
    }
    for (const m of expiringSoon) {
      await db.notification.create({
        data: {
          type: "EXPIRING_SOON",
          title: "Expiring Soon",
          message: `${m.name} expires on ${m.expirationDate?.toISOString().slice(0, 10)}.`,
          priority: "MEDIUM",
          entityId: m.id,
        },
      });
    }
    for (const m of expired) {
      await db.notification.create({
        data: {
          type: "EXPIRED",
          title: "Expired Medicine",
          message: `${m.name} has expired. Please remove from inventory.`,
          priority: "HIGH",
          entityId: m.id,
        },
      });
    }
    console.log(
      `  ✓ Created notifications: ${lowStock.length} low-stock, ${outOfStock.length} out-of-stock, ${expiringSoon.length} expiring-soon, ${expired.length} expired`,
    );
  } else {
    console.log(`  ℹ️  ${existingNotifications} notifications already exist — skipping notification creation.`);
  }

  // --- Settings (upsert by unique key) --------------------------------------
  // Keys must match SETTING_KEYS in src/lib/settings.ts so the app actually
  // reads them (falls back to defaults otherwise).
  const settingsData: Array<{ key: string; value: string }> = [
    { key: "pharmacy.name", value: "MULUADU PHARMACY" },
    { key: "pharmacy.address", value: "Bole Road, Addis Ababa, Ethiopia" },
    { key: "pharmacy.phone", value: "+251 11 200 0100" },
    { key: "pharmacy.email", value: "muluadupharmacy@gmail.com" },
    { key: "pharmacy.currency", value: "ETB" },
    { key: "pharmacy.taxRate", value: "0" },
    { key: "pharmacy.lowStockThreshold", value: "10" },
    // Keep legacy snake_case keys in sync in case anything still reads them.
    { key: "pharmacy_name", value: "MULUADU PHARMACY" },
    { key: "pharmacy_address", value: "Bole Road, Addis Ababa, Ethiopia" },
    { key: "pharmacy_phone", value: "+251 11 200 0100" },
    { key: "currency", value: "ETB" },
    { key: "tax_rate", value: "0" },
    { key: "low_stock_threshold", value: "10" },
  ];
  await Promise.all(
    settingsData.map((s) =>
      db.setting.upsert({
        where: { key: s.key },
        update: { value: s.value },
        create: s,
      }),
    ),
  );
  console.log(`  ✓ Upserted ${settingsData.length} settings`);

  const counts = await getCounts();
  console.log("\n✅ Seed complete.");
  console.log("   Owner: muluadupharmacy@gmail.com / mulu@122122");
  console.log("   Admin: admin@pharmacy.com / admin123");

  return {
    newlySeeded: true,
    message: "Database seeded successfully.",
    counts,
  };
}
