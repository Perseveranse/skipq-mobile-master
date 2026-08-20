import crypto from "crypto";
import { PrismaClient } from "@prisma/client";
import cors from "cors";
import dotenv from "dotenv";
import express, { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import rateLimit from "express-rate-limit";
import { sendSms, bookingConfirmationSms, departureReminderSms } from "./lib/sms.js";
import { verifyGhanaCardWithSmileID } from "./lib/smileIdentity.js";

dotenv.config();

const app = express();
const prisma = new PrismaClient();
const port = Number(process.env.PORT ?? 5000);
const jwtSecret = process.env.JWT_SECRET ?? "skipq-dev-secret";

type UserRole = "passenger" | "agent" | "super_admin";

type AuthUser = {
  phone: string;
  role: UserRole;
};

type AuthenticatedRequest = Request & {
  user?: AuthUser;
  rawBody?: Buffer;
};

type BusState = {
  activeBus: {
    id: number;
    name: string;
    driver: string;
    carNumber: string | null;
    carType: string | null;
    seatsLeft: number;
    totalSeats: number;
  };
  queuedBuses: Array<{
    id: number;
    name: string;
    driver: string | null;
    carNumber: string | null;
    carType: string | null;
    seatsLeft: number;
    totalSeats: number;
  }>;
  agentMessage: string;
  agentNote: string;
  fare: number;
  pendingRegistrations: Array<{
    id: string;
    type: "vehicle" | "driver";
    title: string;
    subtitle: string;
  }>;
};

app.use(cors());

// Capture raw body for cryptographic HMAC verification (Paystack Webhooks)
app.use(express.json({
  verify: (req: any, _res, buf) => {
    req.rawBody = buf;
  },
}));

// Rate limiting for public and sensitive endpoints
const otpSendLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 6, // max 6 OTP requests per 15 min per IP
  message: { message: "Too many OTP requests. Please wait a few minutes before trying again." },
  standardHeaders: true,
  legacyHeaders: false,
});

const authVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15, // max 15 verification attempts per 15 min per IP
  message: { message: "Too many authentication attempts. Please try again later." },
  standardHeaders: true,
  legacyHeaders: false,
});

app.use((req: Request, _res: Response, next: NextFunction) => {
  if (req.url.startsWith('/api/')) {
    req.url = req.url.slice(4);
  }
  next();
});

function normalizePhone(phone: unknown): string {
  return String(phone ?? "").replace(/[^\d+]/g, "").trim();
}

function normalizeRole(role: unknown): UserRole {
  if (role === "agent" || role === "super_admin") {
    return role;
  }
  // Backward compatibility: old "driver" tokens map to "agent"
  if (role === "driver") {
    return "agent";
  }
  return "passenger";
}

function createOtp(): string {
  if (process.env.DEV_OTP) {
    return process.env.DEV_OTP;
  }

  return String(Math.floor(100000 + Math.random() * 900000));
}

function hashOtp(phone: string, code: string): string {
  return crypto.createHmac("sha256", jwtSecret).update(`${phone}:${code.trim()}`).digest("hex");
}

function sendError(res: Response, status: number, message: string) {
  return res.status(status).json({ message });
}

function authenticateRequest(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = typeof header === "string" && header.startsWith("Bearer ")
    ? header.slice(7)
    : null;

  if (!token) {
    return sendError(res, 401, "Authentication required.");
  }

  try {
    const decoded = jwt.verify(token, jwtSecret) as { phone?: string; role?: string };

    if (!decoded.phone) {
      return sendError(res, 401, "Invalid authentication token.");
    }

    req.user = {
      phone: String(decoded.phone),
      role: normalizeRole(decoded.role),
    };

    return next();
  } catch {
    return sendError(res, 401, "Invalid or expired token.");
  }
}

function authorizeRoles(allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return sendError(res, 403, "Forbidden.");
    }

    return next();
  };
}

async function ensureColumn(table: string, columnName: string, definition: string) {
  const columns = await prisma.$queryRawUnsafe<Array<{ name: string }>>(`PRAGMA table_info("${table}")`);

  if (columns.some((column) => column.name === columnName)) {
    return;
  }

  await prisma.$executeRawUnsafe(`ALTER TABLE "${table}" ADD COLUMN ${columnName} ${definition}`);
}

async function ensureDatabaseSchema() {
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "User" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "phone" TEXT NOT NULL,
      "role" TEXT NOT NULL DEFAULT 'passenger',
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS "User_phone_key" ON "User"("phone");
  `);

  await prisma.$executeRawUnsafe(`UPDATE "User" SET "role" = 'agent' WHERE "role" = 'driver'`);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "OtpCode" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "phone" TEXT NOT NULL,
      "code" TEXT NOT NULL,
      "expiresAt" DATETIME NOT NULL,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS "OtpCode_phone_key" ON "OtpCode"("phone");
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "Bus" (
      "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
      "name" TEXT NOT NULL,
      "driver" TEXT,
      "seatsLeft" INTEGER NOT NULL DEFAULT 18,
      "totalSeats" INTEGER NOT NULL DEFAULT 18,
      "status" TEXT NOT NULL,
      "sortOrder" INTEGER NOT NULL DEFAULT 0,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "Registration" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "type" TEXT NOT NULL,
      "title" TEXT NOT NULL,
      "subtitle" TEXT NOT NULL,
      "approved" BOOLEAN NOT NULL DEFAULT false,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "Booking" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "phone" TEXT NOT NULL,
      "busId" INTEGER NOT NULL,
      "status" TEXT NOT NULL DEFAULT 'confirmed',
      "paymentStatus" TEXT NOT NULL DEFAULT 'paid',
      "seatNumber" INTEGER,
      "notes" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "Booking_phone_idx" ON "Booking"("phone");
  `);

  await ensureColumn("User", "role", "TEXT NOT NULL DEFAULT 'passenger'");
  await ensureColumn("Booking", "status", "TEXT NOT NULL DEFAULT 'confirmed'");
  await ensureColumn("Booking", "paymentStatus", "TEXT NOT NULL DEFAULT 'paid'");
  await ensureColumn("Booking", "seatNumber", "INTEGER");
  await ensureColumn("Booking", "notes", "TEXT");

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "SystemState" (
      "id" INTEGER NOT NULL PRIMARY KEY DEFAULT 1,
      "agentMessage" TEXT NOT NULL,
      "agentNote" TEXT NOT NULL,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "SupportTicket" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "phone" TEXT NOT NULL,
      "role" TEXT NOT NULL,
      "subject" TEXT NOT NULL,
      "message" TEXT NOT NULL,
      "status" TEXT NOT NULL DEFAULT 'open',
      "adminNote" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await ensureColumn("User", "name", "TEXT");
  await ensureColumn("Bus", "carNumber", '"carNumber" TEXT');
  await ensureColumn("Bus", "carType", '"carType" TEXT');
  await ensureColumn("Bus", "journeyId", '"journeyId" TEXT');

  // Journey table
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "Journey" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "origin" TEXT NOT NULL,
      "destination" TEXT NOT NULL,
      "departureTime" DATETIME NOT NULL,
      "estimatedArrival" DATETIME,
      "fare" REAL,
      "status" TEXT NOT NULL DEFAULT 'scheduled',
      "notes" TEXT,
      "agentPhone" TEXT NOT NULL,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
  await ensureColumn("Booking", "journeyId", "TEXT");

  await ensureColumn("SystemState", "fare", "REAL NOT NULL DEFAULT 70");

  // ── New feature columns ──
  await ensureColumn("User", "ghanaCard", "TEXT");
  await ensureColumn("User", "isRegistered", "INTEGER NOT NULL DEFAULT 0");
  await ensureColumn("Booking", "isGuestBooking", "INTEGER NOT NULL DEFAULT 0");
  await ensureColumn("Booking", "guestName", "TEXT");
  await ensureColumn("Booking", "guestPhone", "TEXT");
  await ensureColumn("Booking", "reminderSent", "INTEGER NOT NULL DEFAULT 0");
  await ensureColumn("Journey", "departedAt", "DATETIME");
}

async function seedDatabase() {
  const systemState = await prisma.systemState.findUnique({
    where: { id: 1 },
  });

  if (!systemState) {
    await prisma.systemState.create({
      data: {
        id: 1,
        agentMessage: "Agent has opened booking for the next bus. Stay ready.",
        agentNote: "4 seats left. Finalizing boarding details.",
      },
    });
  }

  const busCount = await prisma.bus.count();

  if (busCount === 0) {
    await prisma.bus.createMany({
      data: [
        {
          name: "VIP Sprinter",
          driver: "Kwame Asante",
          seatsLeft: 4,
          totalSeats: 18,
          status: "ACTIVE",
          sortOrder: 1,
        },
        {
          name: "VIP Sprinter 2",
          status: "QUEUED",
          sortOrder: 2,
        },
        {
          name: "VIP Sprinter 3",
          status: "QUEUED",
          sortOrder: 3,
        },
      ],
    });
  }
}

async function getBusState(journeyId?: string): Promise<BusState> {
  await seedDatabase();

  let activeBus: any = null;

  if (journeyId) {
    activeBus = await prisma.bus.findFirst({
      where: { journeyId, status: "ACTIVE" },
      orderBy: { sortOrder: "asc" },
    });
    if (!activeBus) {
      activeBus = await prisma.bus.findFirst({
        where: { journeyId },
        orderBy: { sortOrder: "asc" },
      });
    }
  }

  if (!activeBus) {
    activeBus = await prisma.bus.findFirst({
      where: { status: "ACTIVE" },
      orderBy: { sortOrder: "asc" },
    });
  }

  if (!activeBus) {
    activeBus = await prisma.bus.create({
      data: {
        name: "VIP Sprinter",
        driver: "Kwame Asante",
        seatsLeft: 4,
        totalSeats: 18,
        status: "ACTIVE",
        sortOrder: 1,
      },
    });
  }

  const whereQueued: any = { status: "QUEUED" };
  if (journeyId) {
    whereQueued.journeyId = journeyId;
  }

  const queuedBuses = await prisma.bus.findMany({
    where: whereQueued,
    orderBy: { sortOrder: "asc" },
  });

  const systemState = await prisma.systemState.findUniqueOrThrow({
    where: { id: 1 },
  });

  const pendingRegistrations = await prisma.registration.findMany({
    where: { approved: false },
    orderBy: { createdAt: "desc" },
  });

  // Calculate route-specific fare if available
  let routeFare = (systemState as any).fare ?? 70;
  const targetJourneyId = journeyId || activeBus.journeyId;
  if (targetJourneyId) {
    const journey = await prisma.journey.findUnique({ where: { id: targetJourneyId } }).catch(() => null);
    if (journey?.fare) {
      routeFare = journey.fare;
    }
  }

  return {
    activeBus: {
      id: activeBus.id,
      name: activeBus.name,
      driver: activeBus.driver ?? "TBD Driver",
      carNumber: (activeBus as any).carNumber ?? null,
      carType: (activeBus as any).carType ?? null,
      seatsLeft: activeBus.seatsLeft,
      totalSeats: activeBus.totalSeats,
    },
    queuedBuses: queuedBuses.map((bus) => ({
      id: bus.id,
      name: bus.name,
      driver: bus.driver ?? null,
      carNumber: (bus as any).carNumber ?? null,
      carType: (bus as any).carType ?? null,
      seatsLeft: bus.seatsLeft,
      totalSeats: bus.totalSeats,
    })),
    agentMessage: systemState.agentMessage,
    agentNote: systemState.agentNote,
    fare: routeFare,
    pendingRegistrations: pendingRegistrations.map((registration) => ({
      id: registration.id,
      type: registration.type as "vehicle" | "driver",
      title: registration.title,
      subtitle: registration.subtitle,
    })),
  };
}

async function verifyPaystackPayment(reference: string, expectedAmountKobo: number): Promise<boolean> {
  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  if (!secretKey) {
    // In dev mode without secret key, skip verification
    console.warn('PAYSTACK_SECRET_KEY not set — skipping payment verification (dev mode)');
    return true;
  }
  try {
    const res = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${secretKey}` },
    });
    const data = await res.json() as { status: boolean; data?: { status: string; amount: number } };
    return data.status === true && data.data?.status === 'success' && (data.data?.amount ?? 0) >= expectedAmountKobo;
  } catch (err) {
    console.error('Paystack verification error:', err);
    return false;
  }
}

app.get("/health", async (_req: Request, res: Response) => {
  const start = Date.now();
  let dbStatus = "connected";
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (err: any) {
    dbStatus = `error: ${err.message}`;
  }

  const memory = process.memoryUsage();
  const isHealthy = dbStatus === "connected";

  res.status(isHealthy ? 200 : 503).json({
    ok: isHealthy,
    service: "skipq-backend",
    uptimeSeconds: Math.floor(process.uptime()),
    database: dbStatus,
    dbLatencyMs: Date.now() - start,
    memoryMb: {
      rss: Math.round(memory.rss / (1024 * 1024)),
      heapUsed: Math.round(memory.heapUsed / (1024 * 1024)),
    },
    timestamp: new Date().toISOString(),
  });
});

// ── Paystack Webhook for Real-time Payment Reconciliation ───────────
app.post("/api/webhooks/paystack", async (req: Request, res: Response) => {
  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  if (!secretKey) return res.status(200).send("Webhook received (secret key not set).");

  const signature = req.headers["x-paystack-signature"];
  if (!signature || typeof signature !== "string") {
    return res.status(400).send("Missing signature.");
  }

  // Use cryptographic raw payload buffer for exact HMAC-SHA512 verification
  const rawPayload = (req as any).rawBody || JSON.stringify(req.body);
  const expectedHash = crypto.createHmac("sha512", secretKey).update(rawPayload).digest("hex");

  if (expectedHash !== signature) {
    console.warn("[Paystack Webhook ⚠] Invalid signature attempt.");
    return res.status(400).send("Invalid signature.");
  }

  const event = req.body;
  if (event?.event === "charge.success") {
    const reference = event.data?.reference;
    const amountGhs = (event.data?.amount ?? 0) / 100;
    console.log(`[Paystack Webhook ✓] charge.success verified for ref: ${reference} (GHS ${amountGhs})`);

    // Idempotent reconciliation: mark booking paid/confirmed if matching reference
    if (reference) {
      await prisma.$executeRawUnsafe(
        `UPDATE "Booking" SET "paymentStatus" = 'paid', "status" = 'confirmed', "updatedAt" = CURRENT_TIMESTAMP WHERE "paystackRef" = ?`,
        reference
      ).catch((e) => console.error("[Paystack Webhook DB Error]:", e));
    }
  }

  res.status(200).json({ status: "success", received: true });
});

// ── Send OTP (phone-only; name collected separately for new users) ──
app.post("/auth/send-otp", otpSendLimiter, async (req: Request, res: Response) => {
  const phone = normalizePhone(req.body.phone);

  if (phone.length < 9) {
    return sendError(res, 400, "Enter a valid phone number.");
  }

  const code = createOtp();
  const hashedCode = hashOtp(phone, code);

  await (prisma.otpCode as any).upsert({
    where: { phone },
    update: { code: hashedCode, attempts: 0, expiresAt: new Date(Date.now() + 5 * 60 * 1000) },
    create: { phone, code: hashedCode, attempts: 0, expiresAt: new Date(Date.now() + 5 * 60 * 1000) },
  });

  console.log(`OTP for ${phone}: ${code}`);
  // Real SMS in production
  await sendSms(phone, `Your SkipQ verification code is: ${code}. Valid for 5 minutes. Do not share.`);

  res.json({
    message: "OTP sent successfully.",
    phone,
    ...(process.env.DEV_OTP ? { code } : {}),
  });
});

// ── Verify OTP — returns needsRegistration for brand-new users ──
app.post("/auth/verify-otp", authVerifyLimiter, async (req: Request, res: Response) => {
  const phone = normalizePhone(req.body.phone);
  const code = String(req.body.code ?? "").trim();

  if (!phone || !code) {
    return sendError(res, 400, "Phone and OTP code are required.");
  }

  const record: any = await prisma.otpCode.findUnique({ where: { phone } });
  if (!record) return sendError(res, 400, "Request a new OTP before verifying.");
  if (record.expiresAt < new Date()) {
    await prisma.otpCode.delete({ where: { phone } }).catch(() => {});
    return sendError(res, 400, "OTP has expired. Request a new one.");
  }

  const incomingHash = hashOtp(phone, code);
  if (record.code !== incomingHash) {
    const nextAttempts = Number(record.attempts ?? 0) + 1;
    if (nextAttempts >= 3) {
      await prisma.otpCode.delete({ where: { phone } }).catch(() => {});
      return sendError(res, 429, "Too many incorrect attempts. Code invalidated for your security. Please request a new code.");
    }
    await (prisma.otpCode as any).update({
      where: { phone },
      data: { attempts: nextAttempts },
    }).catch(() => {});
    return sendError(res, 401, `Invalid verification code. ${3 - nextAttempts} attempt(s) remaining.`);
  }

  await prisma.otpCode.delete({ where: { phone } }).catch(() => {});

  // Check if user already exists with a completed registration
  const existingUser = await prisma.$queryRaw<any[]>`SELECT * FROM "User" WHERE "phone" = ${phone} LIMIT 1`;
  const dbUser = existingUser[0];

  if (!dbUser) {
    // Brand-new user — create a skeleton record; they must complete registration
    await prisma.$executeRawUnsafe(
      `INSERT INTO "User" ("id", "phone", "role", "isRegistered", "createdAt", "updatedAt") VALUES (?, ?, 'passenger', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
      `usr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`, phone
    );
    return res.json({ message: "OTP verified.", phone, needsRegistration: true });
  }

  const isRegistered = dbUser.isRegistered === 1 || dbUser.isRegistered === true;
  if (!isRegistered) {
    // Existing skeleton — still needs registration
    return res.json({ message: "OTP verified.", phone, needsRegistration: true });
  }

  // Returning registered user — issue token immediately
  const token = jwt.sign(
    { phone: dbUser.phone, role: dbUser.role ?? 'passenger', name: dbUser.name },
    jwtSecret, { expiresIn: "7d", subject: dbUser.phone }
  );
  res.json({
    message: "OTP verified successfully.",
    token,
    needsRegistration: false,
    user: { phone: dbUser.phone, role: dbUser.role ?? 'passenger', name: dbUser.name },
  });
});

// ── Complete Registration (one-time: name + Ghana Card) ──
app.post("/auth/complete-registration", async (req: Request, res: Response) => {
  const phone = normalizePhone(req.body.phone);
  const name = String(req.body.name ?? "").trim();
  const ghanaCard = String(req.body.ghanaCard ?? "").trim().toUpperCase();

  if (!phone) return sendError(res, 400, "Phone is required.");

  // Name must have at least 2 words (first + last name)
  const nameParts = name.split(/\s+/).filter(Boolean);
  if (nameParts.length < 2) {
    return sendError(res, 400, "Please enter your full name — both first and last name are required.");
  }

  if (!ghanaCard) return sendError(res, 400, "Ghana Card number is required.");

  // Strict Ghana Card format: GHA-XXXXXXXXX-X (9 alphanumeric chars, 1 digit check)
  const ghanaCardPattern = /^GHA-[0-9A-Z]{9}-[0-9]$/;
  if (!ghanaCardPattern.test(ghanaCard)) {
    return sendError(res, 400, "Invalid Ghana Card format. Expected: GHA-123456789-0");
  }

  // Check if this Ghana Card is already registered to a DIFFERENT phone number
  const cardOwnerRows = await prisma.$queryRawUnsafe<any[]>(
    `SELECT phone, name FROM "User" WHERE "ghanaCard" = ? AND "isRegistered" = 1 AND "phone" != ? LIMIT 1`,
    ghanaCard, phone
  ).catch(() => []);

  if (cardOwnerRows.length > 0) {
    return sendError(
      res, 409,
      "This Ghana Card is already linked to another SkipQ account. " +
      "If this is your card, please contact support at support@skipq.app."
    );
  }

  // Live Smile ID (Enhanced KYC / NIA cross-check)
  const smileResult = await verifyGhanaCardWithSmileID({
    idNumber: ghanaCard,
    fullName: name,
    phone,
  });

  if (!smileResult.verified) {
    return sendError(
      res, 400,
      smileResult.message || "Ghana Card verification failed. Please check that your name matches your card details."
    );
  }

  const user = await prisma.$queryRaw<any[]>`SELECT * FROM "User" WHERE "phone" = ${phone} LIMIT 1`;
  if (!user[0]) return sendError(res, 404, "User not found. Please request a new OTP.");

  await prisma.$executeRawUnsafe(
    `UPDATE "User" SET "name" = ?, "ghanaCard" = ?, "isRegistered" = 1, "updatedAt" = CURRENT_TIMESTAMP WHERE "phone" = ?`,
    name, ghanaCard, phone
  );

  const updatedUser = await prisma.$queryRaw<any[]>`SELECT * FROM "User" WHERE "phone" = ${phone} LIMIT 1`;
  const u = updatedUser[0];

  const token = jwt.sign(
    { phone: u.phone, role: u.role ?? 'passenger', name: u.name },
    jwtSecret, { expiresIn: "7d", subject: u.phone }
  );

  res.json({
    message: "Registration complete! Welcome to SkipQ.",
    token,
    user: { phone: u.phone, role: u.role ?? 'passenger', name: u.name },
  });
});

app.get("/auth/me", authenticateRequest, async (req: AuthenticatedRequest, res: Response) => {
  const userRecord = await prisma.user.findUnique({ where: { phone: req.user?.phone ?? "" } });
  res.json({
    ok: true,
    user: {
      phone: req.user?.phone,
      role: req.user?.role,
      name: userRecord?.name ?? null,
    },
  });
});

app.get("/bus-state", authenticateRequest, async (req: Request, res: Response) => {
  const journeyId = typeof req.query.journeyId === 'string' ? req.query.journeyId.trim() : undefined;
  res.json(await getBusState(journeyId));
});

app.post("/bus-state/activate-next", authenticateRequest, async (_req: Request, res: Response) => {
  const nextBus = await prisma.bus.findFirst({
    where: { status: "QUEUED" },
    orderBy: { sortOrder: "asc" },
  });

  if (!nextBus) {
    await prisma.systemState.update({
      where: { id: 1 },
      data: {
        agentMessage: "No scheduled bus is available for activation.",
      },
    });

    return res.json(await getBusState());
  }

  await prisma.$transaction([
    prisma.bus.updateMany({
      where: { status: "ACTIVE" },
      data: { status: "QUEUED" },
    }),
    prisma.bus.update({
      where: { id: nextBus.id },
      data: {
        status: "ACTIVE",
        driver: "TBD Driver",
        seatsLeft: 18,
        totalSeats: 18,
      },
    }),
    prisma.systemState.update({
      where: { id: 1 },
      data: {
        agentMessage: `Agent activated ${nextBus.name}. Loading passengers now.`,
        agentNote: "Next bus is live and ready for boarding.",
      },
    }),
  ]);

  res.json(await getBusState());
});

app.post("/bookings", authenticateRequest, async (req: AuthenticatedRequest, res: Response) => {
  const paystackRef = req.body?.paystackRef ? String(req.body.paystackRef).trim() : null;
  if (process.env.PAYSTACK_SECRET_KEY && paystackRef) {
    const sysState = await prisma.$queryRaw<Array<{fare: number}>>`SELECT fare FROM SystemState WHERE id = 1 LIMIT 1`;
    let fareGhs = sysState?.[0]?.fare ?? 70;
    const reqJourneyId = req.body?.journeyId ? String(req.body.journeyId).trim() : null;
    if (reqJourneyId) {
      const journey = await prisma.journey.findUnique({ where: { id: reqJourneyId } }).catch(() => null);
      if (journey?.fare) fareGhs = journey.fare;
    }
    const verified = await verifyPaystackPayment(paystackRef, fareGhs * 100);
    if (!verified) return sendError(res, 402, 'Payment could not be verified. Please try again.');
  }

  const bookerPhone = normalizePhone(req.user?.phone ?? "");
  if (!bookerPhone) return sendError(res, 400, "Authentication required.");

  // Guest booking fields
  const isGuestBooking = req.body?.isGuestBooking === true || req.body?.isGuestBooking === 'true';
  const guestName  = isGuestBooking ? String(req.body?.guestName  ?? "").trim() : null;
  const guestPhone = isGuestBooking ? normalizePhone(req.body?.guestPhone ?? "") : null;

  if (isGuestBooking && !guestName)  return sendError(res, 400, "Guest full name is required.");
  if (isGuestBooking && !guestPhone) return sendError(res, 400, "Guest phone number is required.");

  // For seat/duplicate checks, the booking phone is the booker's phone
  const phone = bookerPhone;
  const reqJourneyId = req.body?.journeyId ? String(req.body.journeyId).trim() : null;

  let activeBus = null;
  if (reqJourneyId) {
    activeBus = await prisma.bus.findFirst({ where: { journeyId: reqJourneyId, status: "ACTIVE" }, orderBy: { sortOrder: "asc" } });
    if (!activeBus) activeBus = await prisma.bus.findFirst({ where: { journeyId: reqJourneyId, status: "QUEUED" }, orderBy: { sortOrder: "asc" } });
  }
  if (!activeBus) activeBus = await prisma.bus.findFirst({ where: { status: "ACTIVE" }, orderBy: { sortOrder: "asc" } });
  if (!activeBus) return sendError(res, 404, "No active or queued bus is available for this journey.");
  if (activeBus.seatsLeft <= 0) return sendError(res, 400, "This bus has no seats left.");

  const existingBooking = await prisma.booking.findFirst({ where: { phone, busId: activeBus.id } });
  if (existingBooking) return sendError(res, 409, "You already have a booking for this bus.");

  const seatNumber = req.body?.seatNumber ? Number(req.body.seatNumber) : null;
  if (!seatNumber) return sendError(res, 400, "Please select a seat number on the seat map before booking.");

  const bookingNote = isGuestBooking
    ? `Guest booking for ${guestName} (${guestPhone}) by ${phone}`
    : "Booked via SkipQ app";

  const bookingId = `bk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  // Create booking with ACID transaction and seat conflict handling
  try {
    await prisma.$transaction(async (tx) => {
      // 1. Check if seat is already occupied
      const existingSeat = await tx.booking.findFirst({
        where: { busId: activeBus.id, seatNumber },
      });

      if (existingSeat) {
        throw new Error("SEAT_ALREADY_TAKEN");
      }

      // 2. Insert booking record
      await tx.$executeRawUnsafe(
        `INSERT INTO "Booking" ("id", "phone", "busId", "journeyId", "status", "paymentStatus", "paystackRef", "seatNumber", "notes", "isGuestBooking", "guestName", "guestPhone", "reminderSent", "createdAt", "updatedAt")
         VALUES (?, ?, ?, ?, 'confirmed', 'paid', ?, ?, ?, ?, ?, ?, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
        bookingId, phone, activeBus.id, reqJourneyId, paystackRef ?? null, seatNumber, bookingNote,
        isGuestBooking ? 1 : 0, guestName ?? null, guestPhone ?? null
      );

      // 3. Decrement seatsLeft safely
      await tx.bus.update({
        where: { id: activeBus.id },
        data: { seatsLeft: Math.max(0, activeBus.seatsLeft - 1) },
      });

      // 4. Update system state
      await tx.systemState.update({
        where: { id: 1 },
        data: {
          agentMessage: isGuestBooking
            ? `Guest booking: ${guestName} (seat #${seatNumber}) on ${activeBus.name} — booked by ${phone}.`
            : `Passenger ${phone} booked seat #${seatNumber} on ${activeBus.name}.`,
        },
      });
    });
  } catch (err: any) {
    if (
      err.message === "SEAT_ALREADY_TAKEN" ||
      err.code === "P2002" ||
      err.message?.includes("UNIQUE constraint failed") ||
      err.message?.includes("duplicate key value")
    ) {
      return sendError(
        res, 409,
        `Seat #${seatNumber} was just reserved by another passenger. Please select a different seat.`
      );
    }
    console.error("[Booking Transaction Failure]:", err);
    return sendError(res, 500, "Could not complete seat reservation. Please try again.");
  }

  const createdBooking = { id: bookingId };

  // Fetch journey details for SMS
  const journey = reqJourneyId
    ? await prisma.journey.findUnique({ where: { id: reqJourneyId } }).catch(() => null)
    : null;

  const origin = journey?.origin ?? 'Koforidua';
  const destination = journey?.destination ?? 'Accra';
  const deptTime = journey?.departureTime
    ? new Date(journey.departureTime).toLocaleString('en-GH', { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
    : 'As scheduled';

  // SMS confirmation
  const bookerUser = await prisma.$queryRaw<any[]>`SELECT name FROM "User" WHERE "phone" = ${phone} LIMIT 1`;
  const passengerName = bookerUser[0]?.name ?? phone;

  const smsText = bookingConfirmationSms({
    passengerName,
    origin, destination, seatNumber,
    departureTime: deptTime,
    bookingId: createdBooking?.id ?? `BK${Date.now()}`,
    isGuest: isGuestBooking,
    guestName: guestName ?? undefined,
  });

  // Send to guest phone if guest booking, otherwise to booker
  const smsRecipient = isGuestBooking && guestPhone ? guestPhone : phone;
  await sendSms(smsRecipient, smsText);
  // Also notify the booker if it's a guest booking
  if (isGuestBooking && guestPhone && guestPhone !== phone) {
    await sendSms(phone, `SkipQ: Your guest booking for ${guestName} (Seat #${seatNumber}, ${origin}→${destination}) is confirmed! Ref: ${(createdBooking?.id ?? '').slice(-8).toUpperCase()}`);
  }

  res.status(201).json(await getBusState());
});

app.get("/agent/bookings", authenticateRequest, authorizeRoles(["agent", "super_admin"]), async (req: AuthenticatedRequest, res: Response) => {
  const activeBus = await prisma.bus.findFirst({
    where: { status: "ACTIVE" },
    orderBy: { sortOrder: "asc" },
  });

  const where = req.user?.role === "agent" && activeBus
    ? { busId: activeBus.id }
    : {};

  const bookings = await prisma.booking.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  res.json({
    bookings,
    activeBus: activeBus ? { id: activeBus.id, name: activeBus.name } : null,
  });
});

app.post("/agent/bookings/:id/confirm", authenticateRequest, authorizeRoles(["agent", "super_admin"]), async (req: AuthenticatedRequest, res: Response) => {
  const bookingId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const booking = await prisma.booking.findUnique({ where: { id: bookingId } });

  if (!booking) {
    return sendError(res, 404, "Booking not found.");
  }

  const updated = await prisma.booking.update({
    where: { id: bookingId },
    data: {
      status: "boarded",
      notes: `${booking.notes ?? "Booking"} | Confirmed by ${req.user?.role ?? "agent"}`,
    },
  });

  res.json({ ok: true, booking: updated });
});

app.get("/admin/bookings", authenticateRequest, authorizeRoles(["super_admin"]), async (_req: AuthenticatedRequest, res: Response) => {
  const bookings = await prisma.booking.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  res.json({ bookings });
});

// --- Super Admin: Transfer passenger to another car & seat ---
app.patch("/admin/bookings/:id/reassign", authenticateRequest, authorizeRoles(["super_admin"]), async (req: AuthenticatedRequest, res: Response) => {
  const bookingId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const targetBusId = req.body?.targetBusId ? Number(req.body.targetBusId) : null;
  const newSeatNumber = req.body?.seatNumber ? Number(req.body.seatNumber) : null;

  if (!targetBusId || !newSeatNumber) {
    return sendError(res, 400, "Target bus/car and seat number are required.");
  }

  const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!booking) {
    return sendError(res, 404, "Booking not found.");
  }

  const targetBus = await prisma.bus.findUnique({ where: { id: targetBusId } });
  if (!targetBus) {
    return sendError(res, 404, "Target bus/car not found.");
  }

  if (newSeatNumber < 1 || newSeatNumber > targetBus.totalSeats) {
    return sendError(res, 400, `Seat number must be between 1 and ${targetBus.totalSeats}.`);
  }

  const seatOccupied = await prisma.booking.findFirst({
    where: {
      busId: targetBusId,
      seatNumber: newSeatNumber,
      status: { in: ["confirmed", "boarded"] },
      id: { not: bookingId },
    },
  });

  if (seatOccupied) {
    return sendError(res, 400, `Seat #${newSeatNumber} on ${targetBus.name} is already occupied by passenger ${seatOccupied.phone}.`);
  }

  const oldBusId = booking.busId;

  await prisma.$transaction([
    prisma.booking.update({
      where: { id: bookingId },
      data: {
        busId: targetBus.id,
        journeyId: targetBus.journeyId ?? booking.journeyId,
        seatNumber: newSeatNumber,
        notes: `${booking.notes ?? ''} | Transferred to ${targetBus.name} (Seat #${newSeatNumber}) by Super Admin`,
      },
    }),
    ...(oldBusId !== targetBus.id ? [
      prisma.bus.update({
        where: { id: targetBus.id },
        data: { seatsLeft: Math.max(0, targetBus.seatsLeft - 1) },
      }),
      prisma.$executeRawUnsafe(
        `UPDATE "Bus" SET "seatsLeft" = MIN("totalSeats", "seatsLeft" + 1) WHERE "id" = ?`,
        oldBusId
      )
    ] : [])
  ]);

  res.json({
    ok: true,
    message: `Successfully transferred passenger (${booking.phone}) to ${targetBus.name} at Seat #${newSeatNumber}!`,
  });
});

app.post("/bookings/:id/pay", authenticateRequest, async (req: AuthenticatedRequest, res: Response) => {
  const bookingId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const booking = await prisma.booking.findUnique({ where: { id: bookingId } });

  if (!booking) {
    return sendError(res, 404, "Booking not found.");
  }

  const updated = await prisma.booking.update({
    where: { id: bookingId },
    data: {
      paymentStatus: "paid",
      status: "confirmed",
      notes: `${booking.notes ?? "Booking"} | Payment completed`,
    },
  });

  res.json({ ok: true, booking: updated });
});

app.post("/registrations", authenticateRequest, async (req: Request, res: Response) => {
  const type = String(req.body.type ?? "").trim();
  const title = String(req.body.title ?? "").trim();
  const subtitle = String(req.body.subtitle ?? "").trim();

  if (type !== "vehicle" && type !== "driver") {
    return sendError(res, 400, "Registration type must be vehicle or driver.");
  }

  if (!title || !subtitle) {
    return sendError(res, 400, "Title and subtitle are required.");
  }

  await prisma.$transaction([
    prisma.registration.create({
      data: {
        type,
        title,
        subtitle,
      },
    }),
    prisma.systemState.update({
      where: { id: 1 },
      data: {
        agentMessage: `New ${type} registration submitted for approval.`,
      },
    }),
  ]);

  res.status(201).json(await getBusState());
});

app.post("/registrations/:id/approve", authenticateRequest, async (req: Request, res: Response) => {
  const registrationId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;

  const registration = await prisma.registration.findUnique({
    where: { id: registrationId },
  });

  if (!registration || registration.approved) {
    return sendError(res, 404, "Registration request not found.");
  }

  await prisma.$transaction([
    prisma.registration.update({
      where: { id: registrationId },
      data: { approved: true },
    }),
    prisma.systemState.update({
      where: { id: 1 },
      data: {
        agentMessage: "A registration request was approved by super admin.",
      },
    }),
  ]);

  res.json(await getBusState());
});

// --- Passenger: Get own bookings ---
app.get("/my/bookings", authenticateRequest, async (req: AuthenticatedRequest, res: Response) => {
  const bookings = await prisma.booking.findMany({
    where: { phone: req.user?.phone ?? "" },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  res.json({ bookings });
});

// --- Passenger: Cancel booking with 4-hour confirmation penalty check ---
app.delete("/my/bookings/:id", authenticateRequest, async (req: AuthenticatedRequest, res: Response) => {
  const bookingId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const booking = await prisma.booking.findUnique({ where: { id: bookingId } });

  if (!booking || booking.phone !== req.user?.phone) {
    return sendError(res, 404, "Booking not found.");
  }

  if (booking.status === "cancelled" || booking.status === "boarded") {
    return sendError(res, 400, `Cannot cancel a booking that is already ${booking.status}.`);
  }

  // Calculate time elapsed since booking confirmation (createdAt)
  const hoursElapsed = (Date.now() - new Date(booking.createdAt).getTime()) / (1000 * 60 * 60);

  const sysState = await prisma.$queryRaw<Array<{fare: number}>>`SELECT fare FROM SystemState WHERE id = 1 LIMIT 1`;
  const fareGhs = sysState?.[0]?.fare ?? 70;

  const isOverGracePeriod = hoursElapsed > 4;
  const penaltyRate = isOverGracePeriod ? 0.25 : 0;
  const penaltyAmount = fareGhs * penaltyRate;
  const refundAmount = fareGhs - penaltyAmount;

  await prisma.$transaction([
    prisma.booking.update({
      where: { id: bookingId },
      data: {
        status: "cancelled",
        notes: `Cancelled by user after ${hoursElapsed.toFixed(1)}h. ${isOverGracePeriod ? '25% penalty applied (GHS ' + penaltyAmount.toFixed(2) + ')' : 'Full refund (GHS ' + fareGhs.toFixed(2) + ')'}`,
      },
    }),
    prisma.$executeRawUnsafe(
      `UPDATE "Bus" SET "seatsLeft" = "seatsLeft" + 1 WHERE "id" = ?`,
      booking.busId
    ),
  ]);

  res.json({
    ok: true,
    hoursElapsed: Number(hoursElapsed.toFixed(1)),
    isOverGracePeriod,
    penaltyAmount,
    refundAmount,
    fareGhs,
    message: isOverGracePeriod
      ? `Booking cancelled after 4 hours of confirmation. A 25% late cancellation fee (GHS ${penaltyAmount.toFixed(2)}) was applied. Refund amount: GHS ${refundAmount.toFixed(2)}`
      : `Booking cancelled within 4 hours of confirmation. Full refund of GHS ${refundAmount.toFixed(2)} processed.`
  });
});

// --- Passenger: Free rebook for missed bus ---
app.post("/my/bookings/:id/rebook", authenticateRequest, async (req: AuthenticatedRequest, res: Response) => {
  const bookingId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const booking = await prisma.booking.findUnique({ where: { id: bookingId } });

  if (!booking || booking.phone !== req.user?.phone) {
    return sendError(res, 404, "Booking not found.");
  }

  const newJourneyId = req.body?.journeyId ? String(req.body.journeyId).trim() : null;
  if (!newJourneyId) {
    return sendError(res, 400, "Please select a trip for your rebooking.");
  }

  let newBus = await prisma.bus.findFirst({
    where: { journeyId: newJourneyId, status: "ACTIVE" },
    orderBy: { sortOrder: "asc" },
  });
  if (!newBus) {
    newBus = await prisma.bus.findFirst({
      where: { journeyId: newJourneyId, status: "QUEUED" },
      orderBy: { sortOrder: "asc" },
    });
  }
  if (!newBus) {
    return sendError(res, 404, "No bus available for this selected trip.");
  }
  if (newBus.seatsLeft <= 0) {
    return sendError(res, 400, "The selected bus is currently full.");
  }

  const newSeatNumber = req.body?.seatNumber ? Number(req.body.seatNumber) : (newBus.totalSeats - newBus.seatsLeft + 1);

  await prisma.$transaction([
    prisma.booking.update({
      where: { id: bookingId },
      data: {
        busId: newBus.id,
        journeyId: newJourneyId,
        status: "confirmed",
        paymentStatus: "rebooked_free",
        seatNumber: newSeatNumber,
        notes: `Rebooked for free from previous trip`,
      },
    }),
    prisma.bus.update({
      where: { id: newBus.id },
      data: { seatsLeft: newBus.seatsLeft - 1 },
    }),
    prisma.$executeRawUnsafe(
      `UPDATE "Bus" SET "seatsLeft" = "seatsLeft" + 1 WHERE "id" = ?`,
      booking.busId
    ),
  ]);

  res.json({ ok: true, message: `Successfully rebooked onto ${newBus.name} (Seat #${newSeatNumber}) for free!` });
});

// --- Support Tickets ---
app.post("/support/tickets", authenticateRequest, async (req: AuthenticatedRequest, res: Response) => {
  const subject = String(req.body.subject ?? "").trim();
  const message = String(req.body.message ?? "").trim();

  if (!subject || !message) {
    return sendError(res, 400, "Subject and message are required.");
  }

  const ticket = await prisma.supportTicket.create({
    data: {
      phone: req.user?.phone ?? "",
      role: req.user?.role ?? "passenger",
      subject,
      message,
    },
  });

  res.status(201).json({ ok: true, ticket });
});

app.get("/support/tickets", authenticateRequest, async (req: AuthenticatedRequest, res: Response) => {
  const tickets = await prisma.supportTicket.findMany({
    where: { phone: req.user?.phone ?? "" },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  res.json({ tickets });
});

// --- Admin endpoints ---
app.get("/admin/tickets", authenticateRequest, authorizeRoles(["super_admin"]), async (_req: AuthenticatedRequest, res: Response) => {
  const tickets = await prisma.supportTicket.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  res.json({ tickets });
});

app.patch("/admin/tickets/:id", authenticateRequest, authorizeRoles(["super_admin"]), async (req: AuthenticatedRequest, res: Response) => {
  const ticketId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId } });

  if (!ticket) {
    return sendError(res, 404, "Ticket not found.");
  }

  const status = req.body.status ? String(req.body.status).trim() : ticket.status;
  const adminNote = req.body.adminNote !== undefined ? String(req.body.adminNote).trim() : ticket.adminNote;

  const updated = await prisma.supportTicket.update({
    where: { id: ticketId },
    data: { status, adminNote },
  });

  res.json({ ok: true, ticket: updated });
});

app.get("/admin/stats", authenticateRequest, authorizeRoles(["super_admin"]), async (_req: AuthenticatedRequest, res: Response) => {
  const [totalBookings, totalUsers, openTickets, activeBuses, totalJourneys, sysState] = await Promise.all([
    prisma.booking.count(),
    prisma.user.count(),
    prisma.supportTicket.count({ where: { status: "open" } }),
    prisma.bus.count({ where: { status: "ACTIVE" } }),
    prisma.journey.count(),
    prisma.systemState.findUnique({ where: { id: 1 } }),
  ]);

  const globalFare = sysState?.fare ?? 70;
  const totalRevenue = totalBookings * globalFare;

  res.json({
    totalBookings,
    totalUsers,
    totalRevenue,
    openTickets,
    activeBuses,
    totalJourneys,
    globalFare,
  });
});

app.get("/admin/journeys", authenticateRequest, authorizeRoles(["super_admin"]), async (_req: AuthenticatedRequest, res: Response) => {
  const journeys = await prisma.journey.findMany({
    orderBy: { departureTime: 'desc' },
    take: 100,
  });

  const withCounts = await Promise.all(
    journeys.map(async (j) => {
      const booked = await prisma.booking.count({ where: { journeyId: j.id } });
      const buses = await prisma.bus.count({ where: { journeyId: j.id } });
      return { ...j, bookedCount: booked, busCount: buses };
    })
  );

  res.json({ journeys: withCounts });
});

app.get("/admin/users", authenticateRequest, authorizeRoles(["super_admin"]), async (_req: AuthenticatedRequest, res: Response) => {
  const users = await prisma.user.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  res.json({ users });
});

// --- Super Admin: Provision Staff Account (Field Agent or Super Admin) ---
app.post("/admin/users", authenticateRequest, authorizeRoles(["super_admin"]), async (req: AuthenticatedRequest, res: Response) => {
  const phone = normalizePhone(req.body.phone);
  const targetRole = normalizeRole(req.body.role);

  if (!phone || phone.length < 9) {
    return sendError(res, 400, "Valid phone number is required.");
  }

  if (targetRole !== "agent" && targetRole !== "super_admin" && targetRole !== "passenger") {
    return sendError(res, 400, "Invalid role. Role must be field agent ('agent'), super admin ('super_admin'), or passenger.");
  }

  const user = await prisma.user.upsert({
    where: { phone },
    update: { role: targetRole },
    create: { phone, role: targetRole },
  });

  res.json({
    ok: true,
    message: `Account for ${user.phone} successfully assigned role '${user.role}'.`,
    user,
  });
});

app.delete("/admin/users/:id", authenticateRequest, authorizeRoles(["super_admin"]), async (req: AuthenticatedRequest, res: Response) => {
  const userId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const user = await prisma.user.findUnique({ where: { id: userId } });

  if (!user) {
    return sendError(res, 404, "User not found.");
  }

  await prisma.user.delete({ where: { id: userId } });

  res.json({ ok: true, message: "User deleted." });
});

// --- Passenger: Cancel own booking ---
app.delete("/my/bookings/:id", authenticateRequest, async (req: AuthenticatedRequest, res: Response) => {
  const bookingId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const booking = await prisma.booking.findUnique({ where: { id: bookingId } });

  if (!booking || booking.phone !== req.user?.phone) {
    return sendError(res, 404, 'Booking not found.');
  }

  if (booking.status === 'boarded') {
    return sendError(res, 400, 'Cannot cancel a booking that has already boarded.');
  }

  // Restore seat count
  await prisma.$transaction([
    prisma.booking.delete({ where: { id: bookingId } }),
    prisma.bus.update({
      where: { id: booking.busId },
      data: { seatsLeft: { increment: 1 } },
    }),
  ]);

  res.json({ ok: true, message: 'Booking cancelled.' });
});

// --- User: Update own profile name ---
app.patch("/me", authenticateRequest, async (req: AuthenticatedRequest, res: Response) => {
  const name = req.body?.name ? String(req.body.name).trim() : null;
  if (!name || name.length < 2) {
    return sendError(res, 400, 'Name must be at least 2 characters.');
  }

  const user = await prisma.user.update({
    where: { phone: req.user?.phone ?? '' },
    data: { name },
  }).catch(() => null);

  if (!user) {
    return sendError(res, 404, 'User not found.');
  }

  res.json({ ok: true, user });
});

// --- Admin: Get current system state ---
app.get("/admin/system-state", authenticateRequest, authorizeRoles(["super_admin"]), async (_req: AuthenticatedRequest, res: Response) => {
  const state = await prisma.systemState.findUnique({ where: { id: 1 } });
  res.json({ state });
});

// --- Admin: Update station announcement ---
app.patch("/admin/system-state", authenticateRequest, authorizeRoles(["super_admin"]), async (req: AuthenticatedRequest, res: Response) => {
  const agentMessage = req.body?.agentMessage !== undefined ? String(req.body.agentMessage).trim() : null;
  const agentNote = req.body?.agentNote !== undefined ? String(req.body.agentNote).trim() : null;

  const fareInput = req.body?.fare !== undefined ? Number(req.body.fare) : null;
  const data: { agentMessage?: string; agentNote?: string; fare?: number } = {};
  if (agentMessage !== null) data.agentMessage = agentMessage;
  if (agentNote !== null) data.agentNote = agentNote;
  if (fareInput !== null && !isNaN(fareInput) && fareInput > 0) data.fare = fareInput;

  if (Object.keys(data).length === 0) {
    return sendError(res, 400, 'Provide agentMessage or agentNote to update.');
  }

  const state = await prisma.systemState.upsert({
    where: { id: 1 },
    update: data,
    create: { id: 1, agentMessage: data.agentMessage ?? '', agentNote: data.agentNote ?? '' },
  });

  res.json({ ok: true, state });
});

// --- Admin: Add new bus ---
app.post("/admin/buses", authenticateRequest, authorizeRoles(["super_admin"]), async (req: AuthenticatedRequest, res: Response) => {
  const name = String(req.body?.name ?? '').trim();
  const driver = req.body?.driver ? String(req.body.driver).trim() : null;
  const totalSeats = Number(req.body?.totalSeats ?? 18);

  if (!name) {
    return sendError(res, 400, 'Bus name is required.');
  }

  const maxOrder = await prisma.bus.findFirst({ orderBy: { sortOrder: 'desc' } });
  const sortOrder = (maxOrder?.sortOrder ?? 0) + 1;

  const bus = await prisma.bus.create({
    data: { name, driver, totalSeats, seatsLeft: totalSeats, status: 'QUEUED', sortOrder },
  });

  res.status(201).json({ ok: true, bus });
});

// --- Admin: Edit bus ---
app.patch("/admin/buses/:id", authenticateRequest, authorizeRoles(["super_admin"]), async (req: AuthenticatedRequest, res: Response) => {
  const busId = Number(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const bus = await prisma.bus.findUnique({ where: { id: busId } });

  if (!bus) {
    return sendError(res, 404, 'Bus not found.');
  }

  const data: { name?: string; driver?: string | null; totalSeats?: number; status?: string } = {};
  if (req.body?.name) data.name = String(req.body.name).trim();
  if (req.body?.driver !== undefined) data.driver = req.body.driver ? String(req.body.driver).trim() : null;
  if (req.body?.totalSeats) data.totalSeats = Number(req.body.totalSeats);
  if (req.body?.status) data.status = String(req.body.status).trim();

  const updated = await prisma.bus.update({ where: { id: busId }, data });
  res.json({ ok: true, bus: updated });
});

// --- Admin: Delete bus ---
app.delete("/admin/buses/:id", authenticateRequest, authorizeRoles(["super_admin"]), async (req: AuthenticatedRequest, res: Response) => {
  const busId = Number(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const bus = await prisma.bus.findUnique({ where: { id: busId } });

  if (!bus) {
    return sendError(res, 404, 'Bus not found.');
  }

  if (bus.status === 'ACTIVE') {
    return sendError(res, 400, 'Cannot delete the currently active bus.');
  }

  await prisma.bus.delete({ where: { id: busId } });
  res.json({ ok: true, message: 'Bus deleted.' });
});

// --- Admin: Get all buses ---
app.get("/admin/buses", authenticateRequest, authorizeRoles(["super_admin"]), async (_req: AuthenticatedRequest, res: Response) => {
  const buses = await prisma.bus.findMany({ orderBy: { sortOrder: 'asc' } });
  res.json({ buses });
});

// --- Admin: Get bookings per day (last 7 days) for chart ---
app.get("/admin/bookings-chart", authenticateRequest, authorizeRoles(["super_admin"]), async (_req: AuthenticatedRequest, res: Response) => {
  const rows = await prisma.$queryRaw<Array<{ day: string; count: number }>>` 
    SELECT date(createdAt) as day, count(*) as count
    FROM Booking
    WHERE createdAt >= datetime('now', '-7 days')
    GROUP BY date(createdAt)
    ORDER BY day ASC
  `;
  res.json({ chart: rows });
});

// --- Agent: Get full fleet view (active bus + queued buses) ---
app.get("/agent/fleet", authenticateRequest, authorizeRoles(["agent", "super_admin"]), async (_req: AuthenticatedRequest, res: Response) => {
  const activeBus = await prisma.bus.findFirst({
    where: { status: "ACTIVE" },
    orderBy: { sortOrder: "asc" },
  });

  const queuedBuses = await prisma.bus.findMany({
    where: { status: "QUEUED" },
    orderBy: { sortOrder: "asc" },
  });

  res.json({ activeBus, queuedBuses });
});

// --- Agent: Update bus details (carNumber, carType, driver name) ---
app.patch("/agent/buses/:id", authenticateRequest, authorizeRoles(["agent", "super_admin"]), async (req: AuthenticatedRequest, res: Response) => {
  const busId = Number(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const bus = await prisma.bus.findUnique({ where: { id: busId } });

  if (!bus) {
    return sendError(res, 404, "Bus not found.");
  }

  const setClauses: string[] = [];
  const values: unknown[] = [];

  if (req.body?.driver !== undefined) {
    setClauses.push(`"driver" = ?`);
    values.push(String(req.body.driver).trim() || 'TBD Driver');
  }
  if (req.body?.carNumber !== undefined) {
    setClauses.push(`"carNumber" = ?`);
    values.push(String(req.body.carNumber).trim());
  }
  if (req.body?.carType !== undefined) {
    setClauses.push(`"carType" = ?`);
    values.push(String(req.body.carType).trim());
  }

  if (setClauses.length === 0) {
    return sendError(res, 400, 'Provide at least one field to update: driver, carNumber, or carType.');
  }

  values.push(busId);
  await prisma.$executeRawUnsafe(
    `UPDATE "Bus" SET ${setClauses.join(', ')}, "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = ?`,
    ...values
  );

  const updated = await prisma.$queryRaw<any[]>`SELECT * FROM "Bus" WHERE "id" = ${busId} LIMIT 1`;
  res.json({ ok: true, bus: updated[0] ?? null });

});

// --- Agent: Get head count for active bus ---
app.get("/agent/headcount", authenticateRequest, authorizeRoles(["agent", "super_admin"]), async (_req: AuthenticatedRequest, res: Response) => {
  const activeBus = await prisma.bus.findFirst({
    where: { status: "ACTIVE" },
    orderBy: { sortOrder: "asc" },
  });

  if (!activeBus) {
    return res.json({ activeBusId: null, total: 0, boarded: 0, confirmed: 0 });
  }

  const [total, boarded] = await Promise.all([
    prisma.booking.count({ where: { busId: activeBus.id } }),
    prisma.booking.count({ where: { busId: activeBus.id, status: "boarded" } }),
  ]);

  res.json({
    activeBusId: activeBus.id,
    total,
    boarded,
    confirmed: total - boarded,
  });
});

// ================================================================
// JOURNEY ENDPOINTS
// ================================================================

// --- Super Admin: Create a new route with route-specific fare ---
app.post("/admin/journeys", authenticateRequest, authorizeRoles(["super_admin"]), async (req: AuthenticatedRequest, res: Response) => {
  const origin = String(req.body?.origin ?? '').trim();
  const destination = String(req.body?.destination ?? '').trim();
  const departureTime = req.body?.departureTime ? new Date(req.body.departureTime) : null;
  const estimatedArrival = req.body?.estimatedArrival ? new Date(req.body.estimatedArrival) : null;
  const fare = req.body?.fare != null ? Number(req.body.fare) : null;
  const notes = req.body?.notes ? String(req.body.notes).trim() : null;

  if (!origin || !destination) {
    return sendError(res, 400, 'Origin and destination are required.');
  }
  if (!departureTime || isNaN(departureTime.getTime())) {
    return sendError(res, 400, 'A valid departure time is required.');
  }
  if (fare === null || isNaN(fare) || fare <= 0) {
    return sendError(res, 400, 'Route fare price (GHS) is required and must be a positive number.');
  }

  const journey = await prisma.journey.create({
    data: {
      origin,
      destination,
      departureTime,
      estimatedArrival,
      fare,
      notes,
      agentPhone: req.user?.phone ?? 'super_admin',
      status: 'scheduled',
    },
  });

  res.status(201).json({ ok: true, journey });
});

// Alias for backward compatibility (restricted to super_admin)
app.post("/agent/journeys", authenticateRequest, authorizeRoles(["super_admin"]), async (req: AuthenticatedRequest, res: Response) => {
  const origin = String(req.body?.origin ?? '').trim();
  const destination = String(req.body?.destination ?? '').trim();
  const departureTime = req.body?.departureTime ? new Date(req.body.departureTime) : null;
  const estimatedArrival = req.body?.estimatedArrival ? new Date(req.body.estimatedArrival) : null;
  const fare = req.body?.fare != null ? Number(req.body.fare) : null;
  const notes = req.body?.notes ? String(req.body.notes).trim() : null;

  if (!origin || !destination) {
    return sendError(res, 400, 'Origin and destination are required.');
  }
  if (!departureTime || isNaN(departureTime.getTime())) {
    return sendError(res, 400, 'A valid departure time is required.');
  }
  if (fare === null || isNaN(fare) || fare <= 0) {
    return sendError(res, 400, 'Route fare price (GHS) is required and must be a positive number.');
  }

  const journey = await prisma.journey.create({
    data: {
      origin,
      destination,
      departureTime,
      estimatedArrival,
      fare,
      notes,
      agentPhone: req.user?.phone ?? 'super_admin',
      status: 'scheduled',
    },
  });

  res.status(201).json({ ok: true, journey });
});

// --- Agent: List today's journeys ---
app.get("/agent/journeys", authenticateRequest, authorizeRoles(["agent", "super_admin"]), async (_req: AuthenticatedRequest, res: Response) => {
  const journeys = await prisma.journey.findMany({
    orderBy: { createdAt: 'desc' },
  });

  const journeysWithDetails = await Promise.all(
    journeys.map(async (j) => {
      const bookingCount = await prisma.booking.count({ where: { journeyId: j.id } });
      const busRows = await prisma.$queryRaw<any[]>`SELECT * FROM "Bus" WHERE "journeyId" = ${j.id}`;
      const activeBus = busRows.find((b: any) => b.status === "ACTIVE") || busRows[0] || null;
      return {
        ...j,
        bookingCount,
        busCount: busRows.length,
        activeBus,
      };
    })
  );

  res.json({ journeys: journeysWithDetails });
});

// --- Agent: Add bus to journey ---
app.post("/agent/journeys/:id/buses", authenticateRequest, authorizeRoles(["agent", "super_admin"]), async (req: AuthenticatedRequest, res: Response) => {
  const journeyId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const journey = await prisma.journey.findUnique({ where: { id: journeyId } });
  if (!journey) return sendError(res, 404, "Journey not found.");

  const carNumber = String(req.body?.carNumber ?? "").trim();
  const carType = String(req.body?.carType ?? "Sprinter").trim();
  const driver = String(req.body?.driver ?? "").trim() || "TBD Driver";
  const totalSeats = Number(req.body?.totalSeats ?? 18);

  if (!carNumber) {
    return sendError(res, 400, "Car plate number is required.");
  }

  const existingActive = await prisma.$queryRaw<any[]>`SELECT * FROM "Bus" WHERE "journeyId" = ${journeyId} AND "status" = 'ACTIVE' LIMIT 1`;
  const busStatus = existingActive.length === 0 ? "ACTIVE" : "QUEUED";

  const countResult = await prisma.$queryRaw<Array<{ count: number }>>`SELECT COUNT(*) as count FROM "Bus" WHERE "journeyId" = ${journeyId}`;
  const sortOrder = Number(countResult[0]?.count ?? 0) + 1;
  const name = `${carType} (${carNumber})`;

  await prisma.$executeRawUnsafe(
    `INSERT INTO "Bus" ("name", "driver", "journeyId", "carNumber", "carType", "seatsLeft", "totalSeats", "status", "sortOrder", "createdAt", "updatedAt") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
    name, driver, journeyId, carNumber, carType, totalSeats, totalSeats, busStatus, sortOrder
  );

  const createdBus = await prisma.$queryRaw<any[]>`SELECT * FROM "Bus" WHERE "journeyId" = ${journeyId} ORDER BY id DESC LIMIT 1`;

  res.status(201).json({ ok: true, bus: createdBus[0] });
});

// --- Agent: Get journey detail with buses and bookings ---
app.get("/agent/journeys/:id/detail", authenticateRequest, authorizeRoles(["agent", "super_admin"]), async (req: AuthenticatedRequest, res: Response) => {
  const journeyId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const journey = await prisma.journey.findUnique({ where: { id: journeyId } });
  if (!journey) return sendError(res, 404, "Journey not found.");

  const buses = await prisma.$queryRaw<any[]>`SELECT * FROM "Bus" WHERE "journeyId" = ${journeyId} ORDER BY "sortOrder" ASC, id ASC`;
  const bookings = await prisma.booking.findMany({
    where: { journeyId },
    orderBy: { createdAt: "desc" },
  });

  const totalBookings = bookings.length;
  const boardedCount = bookings.filter(b => b.status === "boarded").length;
  const confirmedCount = totalBookings - boardedCount;

  res.json({
    journey,
    buses,
    bookings,
    headCount: { total: totalBookings, boarded: boardedCount, confirmed: confirmedCount }
  });
});

// --- Agent: Activate next bus for journey ---
app.post("/agent/journeys/:id/activate-next", authenticateRequest, authorizeRoles(["agent", "super_admin"]), async (req: AuthenticatedRequest, res: Response) => {
  const journeyId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;

  // Get active bus for this journey
  const activeBuses = await prisma.$queryRaw<any[]>`SELECT id FROM "Bus" WHERE "journeyId" = ${journeyId} AND "status" = 'ACTIVE' LIMIT 1`;
  if (activeBuses.length > 0) {
    const activeBusId = activeBuses[0].id;
    // Mark unboarded passengers on this departing bus as 'missed_bus' so they can rebook for free
    await prisma.booking.updateMany({
      where: { busId: activeBusId, status: "confirmed" },
      data: { status: "missed_bus" },
    });
  }

  await prisma.$executeRawUnsafe(
    `UPDATE "Bus" SET "status" = 'COMPLETED', "updatedAt" = CURRENT_TIMESTAMP WHERE "journeyId" = ? AND "status" = 'ACTIVE'`,
    journeyId
  );

  const queued = await prisma.$queryRaw<any[]>`SELECT id FROM "Bus" WHERE "journeyId" = ${journeyId} AND "status" = 'QUEUED' ORDER BY "sortOrder" ASC, id ASC LIMIT 1`;
  if (queued.length > 0) {
    await prisma.$executeRawUnsafe(
      `UPDATE "Bus" SET "status" = 'ACTIVE', "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = ?`,
      queued[0].id
    );
  }

  const buses = await prisma.$queryRaw<any[]>`SELECT * FROM "Bus" WHERE "journeyId" = ${journeyId} ORDER BY "sortOrder" ASC, id ASC`;
  res.json({ ok: true, buses });
});

// --- Agent: Mark journey as departed ---
app.post("/agent/journeys/:id/depart", authenticateRequest, authorizeRoles(["agent", "super_admin"]), async (req: AuthenticatedRequest, res: Response) => {
  const journeyId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const journey = await prisma.journey.findUnique({ where: { id: journeyId } });
  if (!journey) return sendError(res, 404, "Journey not found.");
  if ((journey as any).departedAt) return sendError(res, 409, "Journey already marked as departed.");

  await prisma.$executeRawUnsafe(
    `UPDATE "Journey" SET "status" = 'departed', "departedAt" = CURRENT_TIMESTAMP, "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = ?`,
    journeyId
  );

  // Mark all confirmed bookings on this journey's active buses as 'boarded'
  const activeBuses = await prisma.$queryRaw<any[]>`SELECT id FROM "Bus" WHERE "journeyId" = ${journeyId} AND "status" = 'ACTIVE'`;
  for (const bus of activeBuses) {
    await prisma.booking.updateMany({
      where: { busId: bus.id, status: 'confirmed' },
      data: { status: 'boarded' },
    });
  }

  const updatedJourney = await prisma.journey.findUnique({ where: { id: journeyId } });
  res.json({ ok: true, journey: updatedJourney });
});

// --- Agent: Get bus manifest + standby list ---
app.get("/agent/buses/:id/manifest", authenticateRequest, authorizeRoles(["agent", "super_admin"]), async (req: AuthenticatedRequest, res: Response) => {
  const busId = Number(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const busRows = await prisma.$queryRaw<any[]>`SELECT * FROM "Bus" WHERE "id" = ${busId} LIMIT 1`;
  if (busRows.length === 0) return sendError(res, 404, "Bus not found.");

  const bus = busRows[0];
  const bookings = await prisma.booking.findMany({
    where: { busId },
    orderBy: { createdAt: "desc" },
  });

  // Get standby passengers for this journey who are assigned to queued buses
  const standbyBookings = bus.journeyId
    ? await prisma.booking.findMany({
        where: {
          journeyId: bus.journeyId,
          busId: { not: busId },
          status: "confirmed",
        },
        orderBy: { createdAt: "asc" },
      })
    : [];

  const total = bookings.length;
  const boarded = bookings.filter(b => b.status === "boarded").length;

  res.json({
    bus,
    bookings,
    standbyBookings,
    headCount: { total, boarded, confirmed: total - boarded }
  });
});

// --- Super Admin: Move passenger booking to another car / seat ---
app.post("/admin/bookings/:id/move", authenticateRequest, authorizeRoles(["super_admin", "agent"]), async (req: AuthenticatedRequest, res: Response) => {
  const bookingId = String(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const targetBusId = Number(req.body?.targetBusId);
  const targetSeatNumber = req.body?.targetSeatNumber ? Number(req.body.targetSeatNumber) : null;
  const reason = req.body?.reason ? String(req.body.reason).trim() : "Transferred by Super Admin";

  if (!targetBusId) {
    return sendError(res, 400, "Target vehicle / bus is required.");
  }

  const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!booking) return sendError(res, 404, "Booking not found.");

  const targetBus = await prisma.bus.findUnique({ where: { id: targetBusId } });
  if (!targetBus) return sendError(res, 404, "Target bus not found.");

  if (targetBus.seatsLeft <= 0 && booking.busId !== targetBusId) {
    return sendError(res, 400, `Target bus ${targetBus.name} has no available seats.`);
  }

  // Determine target seat number
  let finalSeatNumber = targetSeatNumber;
  if (finalSeatNumber) {
    if (finalSeatNumber < 1 || finalSeatNumber > targetBus.totalSeats) {
      return sendError(res, 400, `Seat #${finalSeatNumber} is out of range for ${targetBus.name} (1 - ${targetBus.totalSeats}).`);
    }

    // Check if the requested seat is taken on target bus (excluding this booking)
    const seatOccupied = await prisma.booking.findFirst({
      where: {
        busId: targetBusId,
        seatNumber: finalSeatNumber,
        id: { not: bookingId },
        status: { not: "cancelled" },
      },
    });
    if (seatOccupied) {
      return sendError(res, 409, `Seat #${finalSeatNumber} is already occupied on ${targetBus.name}. Please select an empty seat.`);
    }
  } else {
    // Auto-assign first available seat on target bus
    const occupiedRows = await prisma.booking.findMany({
      where: { busId: targetBusId, status: { not: "cancelled" } },
      select: { seatNumber: true },
    });
    const occupiedSeats = new Set(occupiedRows.map(r => r.seatNumber).filter(Boolean));
    for (let s = 1; s <= targetBus.totalSeats; s++) {
      if (!occupiedSeats.has(s)) {
        finalSeatNumber = s;
        break;
      }
    }
    if (!finalSeatNumber) {
      return sendError(res, 400, `No vacant seat found on ${targetBus.name}.`);
    }
  }

  const isDifferentBus = booking.busId !== targetBusId;
  const oldBusId = booking.busId;

  // Execute atomic move transaction
  await prisma.$transaction(async (tx) => {
    // 1. Update the booking
    await tx.booking.update({
      where: { id: bookingId },
      data: {
        busId: targetBusId,
        journeyId: targetBus.journeyId ?? booking.journeyId,
        seatNumber: finalSeatNumber,
        notes: `${booking.notes ? booking.notes + ' | ' : ''}Reassigned to ${targetBus.name} Seat #${finalSeatNumber} (${reason})`,
      },
    });

    // 2. Adjust seat counts if moving between different buses
    if (isDifferentBus) {
      await tx.bus.update({
        where: { id: oldBusId },
        data: { seatsLeft: { increment: 1 } },
      });
      await tx.bus.update({
        where: { id: targetBusId },
        data: { seatsLeft: { decrement: 1 } },
      });
    }

    // 3. Update system announcement
    await tx.systemState.update({
      where: { id: 1 },
      data: {
        agentMessage: `Admin transferred passenger ${booking.phone} to ${targetBus.name} (Seat #${finalSeatNumber}).`,
      },
    });
  });

  // SMS passenger regarding the reallocation
  const passengerPhone = ((booking as any).isGuestBooking && (booking as any).guestPhone) ? (booking as any).guestPhone : booking.phone;
  await sendSms(
    passengerPhone,
    `SkipQ Trip Update: Your booking has been reassigned to ${targetBus.name} (Seat #${finalSeatNumber}). Departure route: ${targetBus.journeyId || 'Active route'}. Safe travels!`
  );

  res.json({
    ok: true,
    message: `Passenger ${booking.phone} successfully moved to ${targetBus.name} (Seat #${finalSeatNumber})!`,
  });
});

// --- Super Admin: Swap seats between two passengers ---
app.post("/admin/bookings/swap", authenticateRequest, authorizeRoles(["super_admin", "agent"]), async (req: AuthenticatedRequest, res: Response) => {
  const bookingAId = req.body?.bookingAId ? String(req.body.bookingAId).trim() : null;
  const bookingBId = req.body?.bookingBId ? String(req.body.bookingBId).trim() : null;
  const reason = req.body?.reason ? String(req.body.reason).trim() : "Seat swap by Admin (No-show / ready passenger swap)";

  if (!bookingAId || !bookingBId) {
    return sendError(res, 400, "Both Booking A and Booking B IDs are required for a seat swap.");
  }
  if (bookingAId === bookingBId) {
    return sendError(res, 400, "Cannot swap a booking with itself.");
  }

  const [bookingA, bookingB] = await Promise.all([
    prisma.booking.findUnique({ where: { id: bookingAId } }),
    prisma.booking.findUnique({ where: { id: bookingBId } }),
  ]);

  if (!bookingA || !bookingB) {
    return sendError(res, 404, "One or both bookings could not be found.");
  }

  const busA = await prisma.bus.findUnique({ where: { id: bookingA.busId } });
  const busB = await prisma.bus.findUnique({ where: { id: bookingB.busId } });

  // Swap target values
  const newBusForA = bookingB.busId;
  const newSeatForA = bookingB.seatNumber;
  const newJourneyForA = bookingB.journeyId;

  const newBusForB = bookingA.busId;
  const newSeatForB = bookingA.seatNumber;
  const newJourneyForB = bookingA.journeyId;

  await prisma.$transaction(async (tx) => {
    // 1. Swap booking A
    await tx.booking.update({
      where: { id: bookingAId },
      data: {
        busId: newBusForA,
        seatNumber: newSeatForA,
        journeyId: newJourneyForA,
        notes: `${bookingA.notes ? bookingA.notes + ' | ' : ''}Swapped seat with ${bookingB.phone} (${reason})`,
      },
    });

    // 2. Swap booking B
    await tx.booking.update({
      where: { id: bookingBId },
      data: {
        busId: newBusForB,
        seatNumber: newSeatForB,
        journeyId: newJourneyForB,
        notes: `${bookingB.notes ? bookingB.notes + ' | ' : ''}Swapped seat with ${bookingA.phone} (${reason})`,
      },
    });

    // 3. Update system announcement
    await tx.systemState.update({
      where: { id: 1 },
      data: {
        agentMessage: `Admin swapped seats: ${bookingA.phone} (now ${busB?.name || 'Bus'} Seat #${newSeatForA}) ⇄ ${bookingB.phone} (now ${busA?.name || 'Bus'} Seat #${newSeatForB}).`,
      },
    });
  });

  // Notify both passengers via SMS
  const phoneA = ((bookingA as any).isGuestBooking && (bookingA as any).guestPhone) ? (bookingA as any).guestPhone : bookingA.phone;
  const phoneB = ((bookingB as any).isGuestBooking && (bookingB as any).guestPhone) ? (bookingB as any).guestPhone : bookingB.phone;

  await Promise.all([
    sendSms(
      phoneA,
      `SkipQ Notice: Your seat has been reassigned to ${busB?.name || 'Vehicle'} (Seat #${newSeatForA}). Safe travels!`
    ),
    sendSms(
      phoneB,
      `SkipQ Notice: Your seat has been reassigned to ${busA?.name || 'Vehicle'} (Seat #${newSeatForB}). Safe travels!`
    ),
  ]);

  res.json({
    ok: true,
    message: `Seats swapped successfully! ${bookingA.phone} is now on Seat #${newSeatForA}, and ${bookingB.phone} is now on Seat #${newSeatForB}.`,
  });
});

// --- Agent: Delete bus from route ---
app.delete("/agent/buses/:id", authenticateRequest, authorizeRoles(["agent", "super_admin"]), async (req: AuthenticatedRequest, res: Response) => {
  const busId = Number(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const busRows = await prisma.$queryRaw<any[]>`SELECT * FROM "Bus" WHERE "id" = ${busId} LIMIT 1`;
  if (busRows.length === 0) return sendError(res, 404, "Bus not found.");

  const bus = busRows[0];
  await prisma.$executeRawUnsafe(`DELETE FROM "Bus" WHERE "id" = ?`, busId);

  // If deleted bus was ACTIVE, promote next QUEUED bus on same journey
  if (bus.status === "ACTIVE" && bus.journeyId) {
    const queued = await prisma.$queryRaw<any[]>`SELECT id FROM "Bus" WHERE "journeyId" = ${bus.journeyId} AND "status" = 'QUEUED' ORDER BY "sortOrder" ASC LIMIT 1`;
    if (queued.length > 0) {
      await prisma.$executeRawUnsafe(`UPDATE "Bus" SET "status" = 'ACTIVE' WHERE "id" = ?`, queued[0].id);
    }
  }

  res.json({ ok: true, message: "Bus removed successfully." });
});

// --- Agent: Reorder bus position in queue ---
app.patch("/agent/buses/:id/reorder", authenticateRequest, authorizeRoles(["agent", "super_admin"]), async (req: AuthenticatedRequest, res: Response) => {
  const busId = Number(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const direction = String(req.body?.direction ?? "").toLowerCase();

  const busRows = await prisma.$queryRaw<any[]>`SELECT * FROM "Bus" WHERE "id" = ${busId} LIMIT 1`;
  if (busRows.length === 0) return sendError(res, 404, "Bus not found.");
  const currentBus = busRows[0];
  if (!currentBus.journeyId) return sendError(res, 400, "Bus is not linked to a route.");

  const siblings = await prisma.$queryRaw<any[]>`SELECT * FROM "Bus" WHERE "journeyId" = ${currentBus.journeyId} ORDER BY "sortOrder" ASC, id ASC`;
  const currentIndex = siblings.findIndex((b: any) => b.id === busId);

  if (currentIndex === -1) return sendError(res, 404, "Bus not found in queue.");

  let targetIndex = -1;
  if (direction === "up" && currentIndex > 0) targetIndex = currentIndex - 1;
  else if (direction === "down" && currentIndex < siblings.length - 1) targetIndex = currentIndex + 1;

  if (targetIndex !== -1) {
    const targetBus = siblings[targetIndex];
    const currentSort = currentBus.sortOrder;
    const targetSort = targetBus.sortOrder;

    await prisma.$executeRawUnsafe(`UPDATE "Bus" SET "sortOrder" = ? WHERE "id" = ?`, targetSort, currentBus.id);
    await prisma.$executeRawUnsafe(`UPDATE "Bus" SET "sortOrder" = ? WHERE "id" = ?`, currentSort, targetBus.id);
  }

  const updatedBuses = await prisma.$queryRaw<any[]>`SELECT * FROM "Bus" WHERE "journeyId" = ${currentBus.journeyId} ORDER BY "sortOrder" ASC, id ASC`;
  res.json({ ok: true, buses: updatedBuses });
});



// --- Super Admin: Update route details & route fare price ---
app.patch("/admin/journeys/:id", authenticateRequest, authorizeRoles(["super_admin"]), async (req: AuthenticatedRequest, res: Response) => {
  const journeyId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const journey = await prisma.journey.findUnique({ where: { id: journeyId } });

  if (!journey) return sendError(res, 404, 'Route not found.');

  const data: any = {};
  if (req.body?.origin) data.origin = String(req.body.origin).trim();
  if (req.body?.destination) data.destination = String(req.body.destination).trim();
  if (req.body?.departureTime) data.departureTime = new Date(req.body.departureTime);
  if (req.body?.estimatedArrival) data.estimatedArrival = new Date(req.body.estimatedArrival);
  if (req.body?.fare != null) {
    const val = Number(req.body.fare);
    if (isNaN(val) || val <= 0) return sendError(res, 400, 'Fare must be a positive number.');
    data.fare = val;
  }
  if (req.body?.notes !== undefined) data.notes = req.body.notes ? String(req.body.notes).trim() : null;
  if (req.body?.status) data.status = String(req.body.status).trim();

  const updated = await prisma.journey.update({ where: { id: journeyId }, data });
  res.json({ ok: true, message: `Route ${updated.origin} → ${updated.destination} fare updated to GHS ${updated.fare}.`, journey: updated });
});

// Alias for backward compatibility (restricted to super_admin for fare modifications)
app.patch("/agent/journeys/:id", authenticateRequest, authorizeRoles(["super_admin"]), async (req: AuthenticatedRequest, res: Response) => {
  const journeyId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const journey = await prisma.journey.findUnique({ where: { id: journeyId } });

  if (!journey) return sendError(res, 404, 'Journey not found.');

  const data: any = {};
  if (req.body?.origin) data.origin = String(req.body.origin).trim();
  if (req.body?.destination) data.destination = String(req.body.destination).trim();
  if (req.body?.departureTime) data.departureTime = new Date(req.body.departureTime);
  if (req.body?.estimatedArrival) data.estimatedArrival = new Date(req.body.estimatedArrival);
  if (req.body?.fare != null) {
    const val = Number(req.body.fare);
    if (isNaN(val) || val <= 0) return sendError(res, 400, 'Fare must be a positive number.');
    data.fare = val;
  }
  if (req.body?.notes !== undefined) data.notes = req.body.notes ? String(req.body.notes).trim() : null;
  if (req.body?.status) data.status = String(req.body.status).trim();

  const updated = await prisma.journey.update({ where: { id: journeyId }, data });
  res.json({ ok: true, journey: updated });
});

// --- Agent: Delete journey ---
app.delete("/agent/journeys/:id", authenticateRequest, authorizeRoles(["agent", "super_admin"]), async (req: AuthenticatedRequest, res: Response) => {
  const journeyId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const journey = await prisma.journey.findUnique({ where: { id: journeyId } });

  if (!journey) return sendError(res, 404, 'Journey not found.');
  if (journey.status === 'active') return sendError(res, 400, 'Cannot delete an active journey. Cancel it first.');

  await prisma.journey.delete({ where: { id: journeyId } });
  res.json({ ok: true, message: 'Journey deleted.' });
});

// --- Passenger: List available journeys today ---
app.get("/journeys", authenticateRequest, async (req: AuthenticatedRequest, res: Response) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

  const journeys = await prisma.journey.findMany({
    where: {
      status: { in: ['scheduled', 'active'] },
    },
    orderBy: { departureTime: 'asc' },
  });

  // Filter by search client-side (origin or destination)
  const filtered = search
    ? journeys.filter(j =>
        j.origin.toLowerCase().includes(search) ||
        j.destination.toLowerCase().includes(search)
      )
    : journeys;

  // Count bookings per journey so passengers know how full it is
  const withCounts = await Promise.all(
    filtered.map(async (j) => {
      const booked = await prisma.booking.count({ where: { journeyId: j.id } });
      const busRows = await prisma.$queryRaw<any[]>`SELECT * FROM "Bus" WHERE "journeyId" = ${j.id}`;
      return { ...j, bookedCount: booked, busCount: busRows.length };
    })
  );

  // Get global fare as fallback
  const sysState = await prisma.$queryRaw<Array<{fare: number}>>`SELECT fare FROM SystemState WHERE id = 1 LIMIT 1`;
  const globalFare = sysState?.[0]?.fare ?? 70;

  res.json({ journeys: withCounts, globalFare });
});

app.use(
  (
    err: Error,
    _req: Request,
    res: Response,
    next: NextFunction
  ) => {
    if (err instanceof SyntaxError) {
      return sendError(res, 400, "Request body must be valid JSON.");
    }

    console.error(err);
    return next(err);
  }
);

app.use((_req: Request, res: Response) => {
  sendError(res, 404, "Route not found.");
});

ensureDatabaseSchema()
  .then(seedDatabase)
  .then(() => {
    app.listen(port, "0.0.0.0", () => {
      console.log(`SkipQ backend running on http://localhost:${port}`);
    });

    // ── 2-Hour Departure Reminder Scheduler (checks every 5 minutes) ──
    setInterval(async () => {
      try {
        const now = new Date();
        const windowStart = new Date(now.getTime() + 115 * 60 * 1000); // 1h 55m from now
        const windowEnd   = new Date(now.getTime() + 125 * 60 * 1000); // 2h 05m from now

        const upcomingJourneys = await prisma.$queryRawUnsafe<any[]>(
          `SELECT * FROM "Journey" WHERE "status" = 'scheduled'
           AND "departureTime" >= ? AND "departureTime" <= ?`,
          windowStart.toISOString(), windowEnd.toISOString()
        );

        for (const journey of upcomingJourneys) {
          const bookings = await prisma.$queryRawUnsafe<any[]>(
            `SELECT * FROM "Booking" WHERE "journeyId" = ? AND "status" = 'confirmed' AND ("reminderSent" = 0 OR "reminderSent" IS NULL)`,
            journey.id
          );

          const deptTime = new Date(journey.departureTime).toLocaleString('en-GH', {
            weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
          });

          for (const booking of bookings) {
            // Send to guest phone if guest booking, otherwise to booker
            const recipient = (booking.isGuestBooking && booking.guestPhone) ? booking.guestPhone : booking.phone;
            const smsText = departureReminderSms({
              origin: journey.origin,
              destination: journey.destination,
              seatNumber: booking.seatNumber,
              departureTime: deptTime,
            });
            await sendSms(recipient, smsText);
            await prisma.$executeRawUnsafe(
              `UPDATE "Booking" SET "reminderSent" = 1, "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = ?`,
              [booking.id]
            );
            console.log(`[Reminder] Sent 2hr reminder to ${recipient} for journey ${journey.id}`);
          }
        }
      } catch (err) {
        console.error('[Reminder] Scheduler error:', err);
      }
    }, 5 * 60 * 1000); // every 5 minutes
  })
  .catch((error) => {
    console.error("Failed to start SkipQ backend", error);
    process.exit(1);
  });
