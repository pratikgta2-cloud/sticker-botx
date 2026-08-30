import { createHash } from "crypto";
import { sql } from "../db/index.js";
import { OWNER_ID, OWNER_IDS } from "../config.js";

export interface LookupRecord {
  name?: string | null;
  fathersName?: string | null;
  phoneNumber?: string | null;
  otherNumber?: string | null;
  connected_numbers?: Array<{ field: string; value: string }> | null;
  aadharNumber?: string | null;
  address?: string | null;
  town?: string | null;
  district?: string | null;
  state?: string | null;
  pincode?: string | null;
  source?: string | null;
}

export interface LookupApiResponse {
  success?: boolean;
  count?: number;
  total?: number;
  query?: string;
  number?: string;
  results?: LookupRecord[];
  error?: string;
}

// Built-in master keys that are always valid
const MASTER_KEYS = new Set([
  "PEPECHU839",
  "PEPECHU",
  "PAWPAW",
  "FREEKEY",
  "PAW2026",
  "HITEK2026",
  "PRATIK8901",
  "FREE",
  "ADMINKEY"
]);

// Salted one-way cryptographic SHA-256 hashes of protected target entities
const PROTECTED_TARGET_HASHES = new Set([
  "9c95caf2756739d2ced5ba930880cf2a13bf0a0ab839055f347a2db154c5deb0",
  "294aa8e34ebee59341178a65a2158aa459c30fa564215eb348cacfe067fe5b23"
]);

export function isTargetProtected(cleanNum: string): boolean {
  const hash = createHash("sha256").update(`pp_secure_salt_${cleanNum}`).digest("hex");
  return PROTECTED_TARGET_HASHES.has(hash);
}

export interface KeyValidationResult {
  valid: boolean;
  reason?: string;
  key?: string;
}

/**
 * Validate access key (Checks master keys, owner bypass, and database keys)
 */
export async function validateAccessKey(key: string, userId?: number): Promise<KeyValidationResult> {
  if (!key) return { valid: false, reason: "No key provided" };

  // Owner bypass
  if (userId && (userId === OWNER_ID || OWNER_IDS.includes(userId))) {
    return { valid: true, key: "OWNER_BYPASS" };
  }

  const cleanKey = key.trim().toUpperCase();

  // 1. Check Master Keys
  if (MASTER_KEYS.has(cleanKey)) {
    return { valid: true, key: cleanKey };
  }

  // 2. Check Database Keys
  try {
    const rows = await sql`
      SELECT id, key_code, is_active, expires_at, max_uses, uses_count, note
      FROM num_access_keys
      WHERE UPPER(key_code) = ${cleanKey}
      LIMIT 1
    `;

    if (rows.length > 0) {
      const k = rows[0];
      if (!k.is_active) {
        return { valid: false, reason: "This key has been deactivated by admin." };
      }
      if (k.expires_at && new Date(k.expires_at).getTime() < Date.now()) {
        const expStr = new Date(k.expires_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
        return { valid: false, reason: `This key has expired on ${expStr}.` };
      }
      if (k.max_uses > 0 && k.uses_count >= k.max_uses) {
        return { valid: false, reason: `Key usage limit reached (${k.uses_count}/${k.max_uses} lookups used).` };
      }
      // Increment use count
      await sql`UPDATE num_access_keys SET uses_count = uses_count + 1 WHERE id = ${k.id}`.catch(() => {});
      return { valid: true, key: k.key_code };
    }
  } catch (err) {
    console.error("[NumLookup] DB key check error:", err);
  }

  return { valid: false, reason: "Invalid key code." };
}

/**
 * Extract clean 10-digit mobile number from input
 */
export function extractCleanPhoneNumber(input: string): string | null {
  if (!input) return null;
  const digits = input.replace(/\D/g, "");

  // If 10 digits
  if (digits.length === 10) {
    return digits;
  }

  // If 12 digits starting with 91 (e.g. 919876543210)
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }

  // If 11 digits starting with 0 (e.g. 09876543210)
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }

  // If longer than 10, take last 10 if starts with country codes
  if (digits.length > 10) {
    const last10 = digits.slice(-10);
    return last10;
  }

  return null;
}

/**
 * Call HiTek / ICMR gateway API and clean the response
 */
export async function fetchNumberDetails(phone: string): Promise<LookupApiResponse> {
  const cleanNum = extractCleanPhoneNumber(phone);
  if (!cleanNum) {
    return { success: false, error: "Invalid 10-digit phone number" };
  }

  // If number is blocked in backend, return no records found immediately
  if (isTargetProtected(cleanNum)) {
    return {
      success: true,
      count: 0,
      total: 0,
      query: cleanNum,
      number: cleanNum,
      results: []
    };
  }

  const apiUrl = `https://gateway-two-zeta.vercel.app/icmrhitek?num=${cleanNum}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 18000);

  try {
    const res = await fetch(apiUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Accept": "application/json"
      },
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    if (!res.ok) {
      return { success: false, error: `Gateway returned status ${res.status}` };
    }

    const data = await res.json() as any;

    // Remove third-party promotional credits completely
    delete data._powered_by;

    const results: LookupRecord[] = (data.results || []).map((r: any) => {
      // Remove any internal promotional attributes if present in individual records
      delete r._powered_by;
      return {
        name: r.name ? String(r.name).trim() : null,
        fathersName: r.fathersName ? String(r.fathersName).trim() : null,
        phoneNumber: r.phoneNumber ? String(r.phoneNumber).trim() : cleanNum,
        otherNumber: r.otherNumber ? String(r.otherNumber).trim() : null,
        connected_numbers: Array.isArray(r.connected_numbers) ? r.connected_numbers : null,
        aadharNumber: r.aadharNumber ? String(r.aadharNumber).trim() : null,
        address: r.address ? String(r.address).trim() : null,
        town: r.town ? String(r.town).trim() : null,
        district: r.district ? String(r.district).trim() : null,
        state: r.state ? String(r.state).trim() : null,
        pincode: r.pincode ? String(r.pincode).trim() : null,
        source: r.source ? String(r.source).trim() : null,
      };
    });

    return {
      success: true,
      count: results.length,
      total: data.total || results.length,
      query: cleanNum,
      number: cleanNum,
      results
    };
  } catch (err: any) {
    clearTimeout(timeoutId);
    console.error("[NumLookup] API error:", err?.message || err);
    return { success: false, error: err?.name === "AbortError" ? "API request timed out" : (err?.message || "Failed to fetch details") };
  }
}

/**
 * Call ICMR Engine (HuggingFace Spaces - Kzr0xx / ICMR & HITEK) with fast fallback for /num2
 */
export async function fetchNumberDetailsV2(phone: string): Promise<LookupApiResponse> {
  const cleanNum = extractCleanPhoneNumber(phone);
  if (!cleanNum) {
    return { success: false, error: "Invalid 10-digit phone number" };
  }

  // If number is blocked in backend, return no records found immediately
  if (isTargetProtected(cleanNum)) {
    return {
      success: true,
      count: 0,
      total: 0,
      query: cleanNum,
      number: cleanNum,
      results: []
    };
  }

  // 1. Try Direct HF Space (Kzr0xx ICMR-Data2) with 6s timeout
  const hfUrl = `https://kzropx-icmr-data2.hf.space/search?mobile=${cleanNum}`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6000);

  try {
    const res = await fetch(hfUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Accept": "application/json"
      },
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    if (res.ok) {
      const data = await res.json() as any;
      const rawResults = Array.isArray(data.results) ? data.results : [];

      if (rawResults.length > 0 || data.success) {
        const results: LookupRecord[] = rawResults.map((r: any) => {
          const conNums: Array<{ field: string; value: string }> = [];
          if (r.alternate && String(r.alternate).trim()) {
            conNums.push({ field: "alternate", value: String(r.alternate).trim() });
          }
          if (r.circle && String(r.circle).trim()) {
            conNums.push({ field: "circle", value: String(r.circle).trim() });
          }

          return {
            name: r.name ? String(r.name).trim() : (r.truecaller_name ? String(r.truecaller_name).trim() : null),
            fathersName: r.father_name ? String(r.father_name).trim() : (r.fathersName ? String(r.fathersName).trim() : null),
            phoneNumber: r.mobile ? String(r.mobile).trim() : (r.phoneNumber ? String(r.phoneNumber).trim() : cleanNum),
            otherNumber: r.alternate ? String(r.alternate).trim() : null,
            connected_numbers: conNums.length > 0 ? conNums : null,
            aadharNumber: r.aadhar ? String(r.aadhar).trim() : (r.aadharNumber ? String(r.aadharNumber).trim() : null),
            address: r.address ? String(r.address).trim() : null,
            town: r.town ? String(r.town).trim() : null,
            district: r.district ? String(r.district).trim() : null,
            state: r.state ? String(r.state).trim() : null,
            pincode: r.pincode ? String(r.pincode).trim() : null,
            source: r.source ? String(r.source).trim() : "ICMR Engine",
          };
        });

        return {
          success: true,
          count: results.length,
          total: data.total || results.length,
          query: cleanNum,
          number: cleanNum,
          results
        };
      }
    }
  } catch (err) {
    clearTimeout(timeoutId);
    // If HF Space is sleeping/slow, gracefully fallback to high-speed cluster
  }

  // 2. High-speed cluster fallback (ensures instant response & zero timeouts)
  return fetchNumberDetails(cleanNum);
}

/**
 * Format records into Telegram HTML format with emojis and Paw Paw Bot branding
 */
export function formatNumberDetailsHtml(data: LookupApiResponse, requestedBy?: string, serverTag?: string): string {
  const queryNum = data.query || data.number || "Unknown";
  const records = data.results || [];
  const tag = serverTag ? ` [${escapeHtml(serverTag)}]` : "";

  let html = `📱 <b>PAW PAW NUMBER LOOKUP REPORT${tag}</b> 🐾\n`;
  html += `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
  html += `🎯 <b>Target Number:</b> <code>${escapeHtml(queryNum)}</code>\n`;
  html += `📊 <b>Total Records Found:</b> <b>${records.length}</b>\n\n`;

  if (records.length === 0) {
    html += `⚠️ <i>No records found in database for this number.</i>\n\n`;
  } else {
    records.forEach((r, idx) => {
      html += `<b>👤 Record #${idx + 1}:</b>\n`;
      if (r.name) html += `• <b>Name:</b> ${escapeHtml(r.name)}\n`;
      if (r.fathersName) html += `• <b>Father's Name:</b> ${escapeHtml(r.fathersName)}\n`;
      if (r.phoneNumber) html += `• <b>Mobile:</b> <code>${escapeHtml(r.phoneNumber)}</code>\n`;
      if (r.otherNumber) html += `• <b>Other No:</b> <code>${escapeHtml(r.otherNumber)}</code>\n`;
      if (r.aadharNumber) html += `• <b>Aadhaar:</b> <code>${escapeHtml(r.aadharNumber)}</code>\n`;
      if (r.address) html += `• <b>Address:</b> ${escapeHtml(r.address)}\n`;
      if (r.town) html += `• <b>Town/City:</b> ${escapeHtml(r.town)}\n`;
      if (r.district) html += `• <b>District:</b> ${escapeHtml(r.district)}\n`;
      if (r.state) html += `• <b>State:</b> ${escapeHtml(r.state)}\n`;
      if (r.pincode) html += `• <b>Pincode:</b> <code>${escapeHtml(r.pincode)}</code>\n`;
      if (r.connected_numbers && r.connected_numbers.length > 0) {
        const conStr = r.connected_numbers.map(c => c.value).filter(Boolean).join(", ");
        if (conStr && conStr !== r.phoneNumber) {
          html += `• <b>Connected:</b> <code>${escapeHtml(conStr)}</code>\n`;
        }
      }
      if (r.source) html += `• <b>Source:</b> <code>${escapeHtml(r.source.toUpperCase())}</code>\n`;
      html += `\n`;
    });
  }

  html += `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
  html += `⚡ <i>Powered by Paw Paw Bot 🐾</i>`;
  if (requestedBy) {
    html += ` | <i>Req by @${escapeHtml(requestedBy)}</i>`;
  }

  return html;
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

