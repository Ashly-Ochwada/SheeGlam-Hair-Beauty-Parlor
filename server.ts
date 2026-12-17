import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import dotenv from 'dotenv';

dotenv.config();

function resolvePort(): number {
  const portFlagIndex = process.argv.findIndex(
    (arg) => arg === '--port' || arg.startsWith('--port=')
  );
  if (portFlagIndex !== -1) {
    const flag = process.argv[portFlagIndex];
    const rawValue = flag.startsWith('--port=')
      ? flag.slice('--port='.length)
      : process.argv[portFlagIndex + 1];
    const cliPort = Number(rawValue);
    if (Number.isInteger(cliPort) && cliPort > 0 && cliPort <= 65535) {
      return cliPort;
    }
  }
  const envPort = Number(process.env.PORT);
  if (Number.isInteger(envPort) && envPort > 0 && envPort <= 65535) {
    return envPort;
  }
  return 3000;
}

const PORT = resolvePort();
const ROOT_DIR = process.cwd();

interface FirebaseAppletConfig {
  apiKey?: string;
  projectId?: string;
  authDomain?: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig {
  try {
    const configPath = path.resolve(ROOT_DIR, 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf8')) as FirebaseAppletConfig;
    }
  } catch (err) {
    console.error('Failed to read firebase-applet-config.json:', err instanceof Error ? err.message : 'Unknown error');
  }
  return {};
}

function tokenMatchesProject(idToken: string, projectId: string): boolean {
  try {
    const parts = idToken.split('.');
    if (parts.length !== 3) return false;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
      aud?: unknown;
      iss?: unknown;
    };
    return (
      payload.aud === projectId &&
      payload.iss === `https://securetoken.google.com/${projectId}`
    );
  } catch {
    return false;
  }
}

const BOOTSTRAPPED_ADMIN_EMAILS = new Set(['ashlywochwada@gmail.com']);

async function verifyAdminBearerToken(authHeader: string | undefined): Promise<{ email: string; uid: string } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) return null;

  const config = loadFirebaseConfig();
  if (!config.apiKey || !config.projectId) return null;
  if (!tokenMatchesProject(idToken, config.projectId)) return null;

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(config.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = data.users?.[0];
    if (!user?.email || !user.emailVerified || !user.localId) return null;
    if (!BOOTSTRAPPED_ADMIN_EMAILS.has(user.email.toLowerCase())) {
      // Also allow additional admins passed via ADMIN_EMAILS env if configured
      const extraAdmins = (process.env.ADMIN_EMAILS || '')
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean);
      if (!extraAdmins.includes(user.email.toLowerCase())) {
        return null;
      }
    }
    return { email: user.email, uid: user.localId };
  } catch {
    return null;
  }
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLen);
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function normalizeKenyaPhone(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.startsWith('0') && digits.length === 10) {
    return `254${digits.slice(1)}`;
  }
  if (digits.startsWith('254')) return digits;
  if (digits.length === 9 && (digits.startsWith('7') || digits.startsWith('1'))) {
    return `254${digits}`;
  }
  return digits;
}

async function sendResendEmail(to: string, subject: string, html: string): Promise<'sent' | 'not_configured' | 'failed'> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from || !to) return 'not_configured';

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to: [to], subject, html }),
    });
    return response.ok ? 'sent' : 'failed';
  } catch {
    return 'failed';
  }
}

async function sendWhatsAppMessage(toDigits: string, textBody: string): Promise<'sent' | 'not_configured' | 'failed'> {
  const token = process.env.WHATSAPP_CLOUD_API_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneNumberId || !toDigits) return 'not_configured';

  try {
    const response = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(phoneNumberId)}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: toDigits,
        type: 'text',
        text: { body: textBody },
      }),
    });
    return response.ok ? 'sent' : 'failed';
  } catch {
    return 'failed';
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Admin notification integration status (no secret leakage)
  app.get('/api/notifications/status', async (req, res) => {
    const admin = await verifyAdminBearerToken(req.headers.authorization);
    if (!admin) {
      res.status(401).json({ error: 'Admin authentication required.' });
      return;
    }
    res.json({
      emailConfigured: Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM_EMAIL),
      adminAlertEmailConfigured: Boolean(process.env.SALON_NOTIFICATION_EMAIL),
      whatsappApiConfigured: Boolean(process.env.WHATSAPP_CLOUD_API_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
      salonWhatsAppNumber: normalizeKenyaPhone(process.env.ADMIN_WHATSAPP_NUMBER || '254712020151'),
    });
  });

  // Triggered when a customer submits a new booking
  app.post('/api/notifications/booking-created', async (req, res) => {
    const referenceCode = sanitizeText(req.body?.referenceCode, 20);
    const serviceName = sanitizeText(req.body?.serviceName, 80);
    const treatmentSummary = sanitizeText(req.body?.treatmentSummary, 250);
    const appointmentDate = sanitizeText(req.body?.appointmentDate, 20);
    const appointmentTime = sanitizeText(req.body?.appointmentTime, 10);
    const customerName = sanitizeText(req.body?.customerName, 100);
    const customerPhone = sanitizeText(req.body?.customerPhone, 25);
    const customerEmail = sanitizeText(req.body?.customerEmail, 120);
    const businessWhatsAppNumber = sanitizeText(req.body?.businessWhatsAppNumber, 25);

    if (!referenceCode || !serviceName || !appointmentDate || !appointmentTime || !customerName || !customerPhone) {
      res.status(400).json({ error: 'Missing required booking notification details.' });
      return;
    }

    const salonWhatsApp = normalizeKenyaPhone(
      businessWhatsAppNumber || process.env.ADMIN_WHATSAPP_NUMBER || '254712020151'
    );
    const serviceLabel =
      treatmentSummary && treatmentSummary.toLowerCase() !== serviceName.toLowerCase()
        ? `${serviceName} (${treatmentSummary})`
        : serviceName;
    const whatsappMessage = [
      'NEW SHEEGLAM BOOKING',
      '',
      `Booking reference: ${referenceCode}`,
      `Customer: ${customerName}`,
      `Phone: ${customerPhone}`,
      `Service: ${serviceLabel}`,
      `Date: ${appointmentDate}`,
      `Time: ${appointmentTime}`,
      'Status: PENDING',
      '',
      'Please review this appointment.',
    ].join('\n');

    const whatsappUrl = `https://wa.me/${salonWhatsApp}?text=${encodeURIComponent(whatsappMessage)}`;

    const adminEmail = process.env.SALON_NOTIFICATION_EMAIL || '';
    const adminEmailStatus = await sendResendEmail(
      adminEmail,
      `New SheeGlam Booking Request: ${referenceCode}`,
      `<h2>New Appointment Request (${escapeHtml(referenceCode)})</h2>
       <p><strong>Client:</strong> ${escapeHtml(customerName)} (${escapeHtml(customerPhone)})</p>
       <p><strong>Service:</strong> ${escapeHtml(serviceName)} — ${escapeHtml(treatmentSummary)}</p>
       <p><strong>Requested Slot:</strong> ${escapeHtml(appointmentDate)} at ${escapeHtml(appointmentTime)} (Africa/Nairobi)</p>
       <p>Status: <strong>PENDING</strong>. Sign in to the SheeGlam Admin Dashboard to approve, reschedule, or assign a stylist.</p>`
    );

    const customerEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail);
    const customerEmailStatus = customerEmailValid
      ? await sendResendEmail(
          customerEmail,
          `SheeGlam Booking Request Received — ${referenceCode}`,
          `<h2>Thank you, ${escapeHtml(customerName)}!</h2>
           <p>We have received your appointment request at <strong>SheeGlam Hair & Beauty Parlour</strong> (Boon Apartments, TRM Drive, Roysambu).</p>
           <p><strong>Reference Code:</strong> ${escapeHtml(referenceCode)}</p>
           <p><strong>Service:</strong> ${escapeHtml(serviceName)} — ${escapeHtml(treatmentSummary)}</p>
           <p><strong>Requested Date & Time:</strong> ${escapeHtml(appointmentDate)} at ${escapeHtml(appointmentTime)} (Africa/Nairobi)</p>
           <p>Status: <strong>PENDING CONFIRMATION</strong>. Your appointment is not confirmed until SheeGlam approves it.</p>`
        )
      : 'not_configured';

    const whatsappAdminStatus = await sendWhatsAppMessage(
      salonWhatsApp,
      whatsappMessage
    );

    res.json({
      ok: true,
      channels: {
        emailAdmin: adminEmailStatus,
        emailCustomer: customerEmailStatus,
        whatsappAdmin: whatsappAdminStatus,
      },
      whatsappUrl,
    });
  });

  // Triggered when salon admin confirms, reschedules, rejects, or cancels a booking
  app.post('/api/notifications/booking-status', async (req, res) => {
    const admin = await verifyAdminBearerToken(req.headers.authorization);
    if (!admin) {
      res.status(401).json({ error: 'Admin authentication required.' });
      return;
    }

    const referenceCode = sanitizeText(req.body?.referenceCode, 20);
    const status = sanitizeText(req.body?.status, 20);
    const serviceName = sanitizeText(req.body?.serviceName, 80);
    const appointmentDate = sanitizeText(req.body?.appointmentDate, 20);
    const appointmentTime = sanitizeText(req.body?.appointmentTime, 10);
    const customerName = sanitizeText(req.body?.customerName, 100);
    const customerPhone = sanitizeText(req.body?.customerPhone, 25);
    const customerEmail = sanitizeText(req.body?.customerEmail, 120);
    const assignedStaffName = sanitizeText(req.body?.assignedStaffName, 80);
    const adminNotes = sanitizeText(req.body?.adminNotes, 300);

    if (!['Pending', 'Confirmed', 'Completed', 'Cancelled', 'Rejected'].includes(status)) {
      res.status(400).json({ error: 'Invalid booking status.' });
      return;
    }

    const clientDigits = normalizeKenyaPhone(customerPhone);
    const staffNote = assignedStaffName ? ` with ${assignedStaffName}` : '';
    const extraNote = adminNotes ? `\nNote: ${adminNotes}` : '';
    const statusText =
      status === 'Confirmed'
        ? `Hello ${customerName}! Your SheeGlam Hair & Beauty Parlour appointment (${referenceCode}) for ${serviceName} on ${appointmentDate} at ${appointmentTime}${staffNote} is CONFIRMED. Location: Boon Apartments, TRM Drive, Roysambu. We Style While You Smile!${extraNote}`
        : `Hello ${customerName}, update on your SheeGlam booking (${referenceCode}) for ${serviceName} (${appointmentDate} ${appointmentTime}): Status is now ${status}.${extraNote} Call/WhatsApp 0712 020 151 for assistance.`;

    const whatsappCustomerStatus = await sendWhatsAppMessage(clientDigits, statusText);
    const customerEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail);
    const emailCustomerStatus = customerEmailValid
      ? await sendResendEmail(
          customerEmail,
          `SheeGlam Appointment ${status} — ${referenceCode}`,
          `<h2>Appointment Update: ${escapeHtml(status)}</h2>
           <p>Hello ${escapeHtml(customerName)},</p>
           <p>Your appointment (<strong>${escapeHtml(referenceCode)}</strong>) for <strong>${escapeHtml(serviceName)}</strong> on <strong>${escapeHtml(appointmentDate)} at ${escapeHtml(appointmentTime)}</strong>${assignedStaffName ? ` with <strong>${escapeHtml(assignedStaffName)}</strong>` : ''} is now <strong>${escapeHtml(status)}</strong>.</p>
           ${adminNotes ? `<p><strong>Salon Note:</strong> ${escapeHtml(adminNotes)}</p>` : ''}
           <p>SheeGlam Hair & Beauty Parlour · Boon Apartments, TRM Drive, Roysambu · 0712 020 151</p>`
        )
      : 'not_configured';

    res.json({
      ok: true,
      channels: {
        emailCustomer: emailCustomerStatus,
        whatsappCustomer: whatsappCustomerStatus,
      },
      clientWhatsAppUrl: clientDigits
        ? `https://wa.me/${clientDigits}?text=${encodeURIComponent(statusText)}`
        : null,
    });
  });

  // Return 404 JSON for unknown API endpoints instead of falling through to SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const currentServerFile = fileURLToPath(import.meta.url);
  const isCompiledServer = path.basename(currentServerFile) === 'server.js';
  const isProduction =
    process.env.NODE_ENV === 'production' ||
    (isCompiledServer && process.env.NODE_ENV !== 'development');

  if (isProduction) {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    const indexHtmlPath = path.join(distDir, 'index.html');
    if (!fs.existsSync(indexHtmlPath)) {
      throw new Error(
        `Production frontend build not found at ${indexHtmlPath}. Run "npm run build" before starting the server.`
      );
    }
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(indexHtmlPath);
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SheeGlam server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
