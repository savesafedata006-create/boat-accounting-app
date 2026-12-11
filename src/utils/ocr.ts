import { createWorker, type Worker } from 'tesseract.js';

export interface ParsedReceiptResult {
  amount?: number;
  date?: string; // YYYY-MM-DD
  suggestedTitle?: string;
  suggestedNote?: string;
  isFuelReceipt?: boolean;
  isBankSlip?: boolean;
  rawText: string;
}

let cachedWorkerPromise: Promise<Worker> | null = null;

async function getOcrWorker(onProgress?: (pct: number, statusText: string) => void): Promise<Worker> {
  if (!cachedWorkerPromise) {
    cachedWorkerPromise = createWorker('tha+eng', 1, {
      logger: (m) => {
        if (!onProgress) return;
        if (m.status === 'loading tesseract core' || m.status === 'loading language traineddata') {
          onProgress(Math.round((m.progress || 0) * 35), 'กำลังเตรียมระบบอ่านภาษาไทย (ครั้งแรกเท่านั้น)...');
        } else if (m.status === 'recognizing text') {
          onProgress(40 + Math.round((m.progress || 0) * 58), 'กำลังอ่านตัวเลขและวันที่จากบิล...');
        }
      },
    });
  }
  return cachedWorkerPromise;
}

/**
 * Enhances receipt/slip image before OCR:
 * - Upscales small images to ~1600px width for sharper digits
 * - Converts to grayscale
 * - Applies percentile auto-contrast stretching so faded thermal receipts become crisp black-on-white
 */
function preprocessImageForOcr(imageDataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onerror = () => resolve(imageDataUrl);
    img.onload = () => {
      try {
        let { width, height } = img;
        const targetMinWidth = 1400;
        const targetMaxDim = 2200;

        if (width < targetMinWidth && Math.max(width, height) < targetMaxDim) {
          const scale = Math.min(targetMinWidth / width, targetMaxDim / Math.max(width, height));
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(imageDataUrl);
          return;
        }

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const imgData = ctx.getImageData(0, 0, width, height);
        const data = imgData.data;

        const hist = new Uint32Array(256);
        const totalPixels = width * height;
        for (let i = 0; i < data.length; i += 4) {
          const lum = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
          hist[lum]++;
        }

        let low = 0;
        let high = 255;
        let acc = 0;
        const lowCut = totalPixels * 0.02;
        const highCut = totalPixels * 0.94;
        for (let v = 0; v < 256; v++) {
          acc += hist[v];
          if (acc >= lowCut) {
            low = v;
            break;
          }
        }
        acc = 0;
        for (let v = 0; v < 256; v++) {
          acc += hist[v];
          if (acc >= highCut) {
            high = v;
            break;
          }
        }

        const range = Math.max(20, high - low);
        for (let i = 0; i < data.length; i += 4) {
          const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          let norm = ((lum - low) * 255) / range;
          if (norm > 200) norm = 255;
          else if (norm < 45) norm = 0;
          else norm = Math.max(0, Math.min(255, Math.round(norm)));

          data[i] = norm;
          data[i + 1] = norm;
          data[i + 2] = norm;
        }

        ctx.putImageData(imgData, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(imageDataUrl);
      }
    };
    img.src = imageDataUrl;
  });
}

const THAI_MONTH_MAP: Record<string, number> = {
  'ม.ค.': 1, 'ม.ค': 1, 'มค.': 1, 'มค': 1, 'มกราคม': 1, 'jan': 1,
  'ก.พ.': 2, 'ก.พ': 2, 'กพ.': 2, 'กพ': 2, 'กุมภาพันธ์': 2, 'feb': 2,
  'มี.ค.': 3, 'มี.ค': 3, 'มีค.': 3, 'มีค': 3, 'มีนาคม': 3, 'mar': 3,
  'เม.ย.': 4, 'เม.ย': 4, 'เมย.': 4, 'เมย': 4, 'เมษายน': 4, 'apr': 4,
  'พ.ค.': 5, 'พ.ค': 5, 'พค.': 5, 'พค': 5, 'พฤษภาคม': 5, 'may': 5,
  'มิ.ย.': 6, 'มิ.ย': 6, 'มิย.': 6, 'มิย': 6, 'มิถุนายน': 6, 'jun': 6,
  'ก.ค.': 7, 'ก.ค': 7, 'กค.': 7, 'กค': 7, 'กรกฎาคม': 7, 'jul': 7,
  'ส.ค.': 8, 'ส.ค': 8, 'สค.': 8, 'สค': 8, 'สิงหาคม': 8, 'aug': 8,
  'ก.ย.': 9, 'ก.ย': 9, 'กย.': 9, 'กย': 9, 'กันยายน': 9, 'sep': 9,
  'ต.ค.': 10, 'ต.ค': 10, 'ตค.': 10, 'ตค': 10, 'ตุลาคม': 10, 'oct': 10,
  'พ.ย.': 11, 'พ.ย': 11, 'พย.': 11, 'พย': 11, 'พฤศจิกายน': 11, 'nov': 11,
  'ธ.ค.': 12, 'ธ.ค': 12, 'ธค.': 12, 'ธค': 12, 'ธันวาคม': 12, 'dec': 12,
};

function normalizeYear(rawYear: number): number {
  let y = rawYear;
  if (y < 100) {
    y = y >= 50 ? 2500 + y - 543 : 2000 + y;
  } else if (y > 2400) {
    y = y - 543;
  }
  return y;
}

function toISODate(year: number, month: number, day: number): string | undefined {
  if (month < 1 || month > 12 || day < 1 || day > 31) return undefined;
  const ny = normalizeYear(year);
  if (ny < 2015 || ny > 2040) return undefined;
  return `${ny}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Normalize OCR glitches in numeric strings like "1,250 . 50" or "4,200,50" */
function normalizeNumericLine(line: string): string {
  return line
    .replace(/(\d)\s*\.\s*(\d{2})\b/g, '$1.$2')
    .replace(/(\d)\s*,\s*(\d{3})\b/g, '$1,$2')
    .replace(/(\d+),(\d{2})(?!\d)/g, '$1.$2');
}

function extractNumbersFromLine(line: string): number[] {
  const fixed = normalizeNumericLine(line);
  // Ignore time tokens like 14:25 or date tokens like 11/12/2569
  const withoutTimeDate = fixed
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ')
    .replace(/\b\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}\b/g, ' ');

  const matches = Array.from(
    withoutTimeDate.matchAll(/(?<![\d\-\/])([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{1,2})?|[0-9]{1,6}\.[0-9]{2})(?!\d)/g)
  );
  return matches
    .map((m) => parseFloat(m[1].replace(/,/g, '')))
    .filter((n) => !isNaN(n) && n > 0 && n < 5000000);
}

const SKIP_AMOUNT_LINE_RX =
  /ค่าธรรมเนียม|fee\b|vat\b|ภาษีมูลค่าเพิ่ม|tax\b|มูลค่าสินค้า|ก่อนภาษี|subtotal|เงินทอน|change\b|รับเงิน|เงินสด|cash\s*tender|เลขที่|ref\b|อ้างอิง|รหัส|โทร|tel\b|ราคา\/ลิตร|unit\s*price|จำนวนลิตร|ปริมาณ/i;

const HIGH_PRIORITY_TOTAL_RX =
  /จำนวนเงิน|จำนวน\s*[:\-]|ยอดโอน|ยอดสุทธิ|ยอดชำระ|รวมทั้งสิ้น|รวมสุทธิ|รวมเงิน|ยอดรวม|ชำระเงิน|สุทธิ|grand\s*total|net\s*total|total\s*amount|amount/i;

export function parseThaiReceiptText(rawText: string): ParsedReceiptResult {
  const clean = rawText.replace(/\r/g, '\n');
  const lines = clean
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  // 1. Priority-Scored Amount Extraction (supports same-line AND next-line SCB/BBL formats!)
  const scoredCandidates: Array<{ value: number; score: number }> = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lowerLine = line.toLowerCase();

    if (SKIP_AMOUNT_LINE_RX.test(lowerLine)) {
      continue;
    }

    const nums = extractNumbersFromLine(line);

    // Priority 1: Explicit total / transfer amount keywords
    if (HIGH_PRIORITY_TOTAL_RX.test(lowerLine)) {
      if (nums.length > 0) {
        // On a line like "รวมทั้งสิ้น 6,439.77", take the rightmost/largest number
        scoredCandidates.push({ value: nums[nums.length - 1], score: 110 });
      } else if (i + 1 < lines.length && !SKIP_AMOUNT_LINE_RX.test(lines[i + 1].toLowerCase())) {
        // SCB / BBL style: keyword on line i, amount on line i+1!
        const nextNums = extractNumbersFromLine(lines[i + 1]);
        if (nextNums.length > 0) {
          scoredCandidates.push({ value: nextNums[0], score: 105 });
        }
      }
      continue;
    }

    if (nums.length === 0) continue;

    // Priority 2: Generic "Total" / "รวม" / "ยอดเงิน"
    if (/(?:\btotal\b|รวม|ยอดเงิน)/i.test(lowerLine)) {
      scoredCandidates.push({ value: nums[nums.length - 1], score: 85 });
      continue;
    }

    // Priority 3: Explicitly tagged with บาท / THB / ฿
    if (/บาท|บ\.|thb|฿/i.test(lowerLine)) {
      scoredCandidates.push({ value: nums[nums.length - 1], score: 65 });
      continue;
    }

    // Priority 4: Any decimal currency number (e.g. 4200.50)
    const fixed = normalizeNumericLine(line);
    const decMatches = Array.from(
      fixed.matchAll(/(?<![\d\-\/])([0-9]{1,3}(?:,[0-9]{3})*\.[0-9]{2}|[0-9]{1,6}\.[0-9]{2})(?!\d)/g)
    );
    for (const m of decMatches) {
      const v = parseFloat(m[1].replace(/,/g, ''));
      if (!isNaN(v) && v >= 1 && v < 5000000) {
        scoredCandidates.push({ value: v, score: v >= 20 ? 35 : 15 });
      }
    }
  }

  let amount: number | undefined;
  if (scoredCandidates.length > 0) {
    scoredCandidates.sort((a, b) => b.score - a.score || b.value - a.value);
    amount = scoredCandidates[0].value;
  }

  // 2. Extract Date
  let date: string | undefined;
  const monthKeys = Object.keys(THAI_MONTH_MAP)
    .sort((a, b) => b.length - a.length)
    .map((k) => k.replace(/\./g, '\\.'))
    .join('|');
  const textDateRegex = new RegExp(`(\\d{1,2})\\s*(${monthKeys})\\s*(\\d{2,4})`, 'i');
  const tdMatch = clean.match(textDateRegex);
  if (tdMatch) {
    const d = parseInt(tdMatch[1], 10);
    const mKey = tdMatch[2].toLowerCase().replace(/\s+/g, '');
    const m = THAI_MONTH_MAP[mKey] || THAI_MONTH_MAP[tdMatch[2]];
    const y = parseInt(tdMatch[3], 10);
    if (m) date = toISODate(y, m, d);
  }

  if (!date) {
    const slashMatch = clean.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
    if (slashMatch) {
      const d = parseInt(slashMatch[1], 10);
      const m = parseInt(slashMatch[2], 10);
      const y = parseInt(slashMatch[3], 10);
      date = toISODate(y, m, d);
    }
  }

  // 3. Detect Gas Station / Misc Stores / Bank Slip / Liters
  const lower = clean.toLowerCase();
  let suggestedTitle: string | undefined;
  let isFuelReceipt = false;
  const isBankSlip =
    /โอนเงินสำเร็จ|รายการสำเร็จ|พร้อมเพย์|promptpay|กสิกร|k\s*\+|ไทยพาณิชย์|scb|กรุงไทย|krungthai|กรุงเทพ|กรุงศรี|ttb|ออมสิน|รหัสอ้างอิง/i.test(
      clean
    );

  const stations: Array<[RegExp, string]> = [
    [/ปตท|ptt\b|or\s*station/i, 'เติมน้ำมัน ปตท.'],
    [/บางจาก|bangchak/i, 'เติมน้ำมัน บางจาก'],
    [/เชลล์|shell/i, 'เติมน้ำมัน เชลล์'],
    [/คาลเท็กซ์|caltex/i, 'เติมน้ำมัน คาลเท็กซ์'],
    [/ซัสโก้|susco/i, 'เติมน้ำมัน ซัสโก้'],
    [/\bpt\b|พีที\s*แมกซ์|สถานีบริการ.*พีที/i, 'เติมน้ำมัน พีที (PT)'],
    [/เอสโซ่|esso/i, 'เติมน้ำมัน เอสโซ่'],
  ];

  for (const [rx, label] of stations) {
    if (rx.test(clean)) {
      suggestedTitle = label;
      isFuelReceipt = true;
      break;
    }
  }

  if (!isFuelReceipt && /ดีเซล|diesel|เบนซิน|แก๊สโซฮอล์|gasohol|ลิตร|litre|liter/i.test(lower)) {
    isFuelReceipt = true;
    suggestedTitle = 'เติมน้ำมันเรือ';
  }

  // Common Thai retail / hardware stores (when not fuel)
  if (!suggestedTitle && !isBankSlip) {
    const stores: Array<[RegExp, string]> = [
      [/7-?eleven|cp\s*all|ซีพี\s*ออลล์/i, 'ซื้อของ 7-Eleven'],
      [/ไทวัสดุ|thaiwatsadu/i, 'ซื้อของ ไทวัสดุ'],
      [/โฮมโปร|homepro/i, 'ซื้อของ โฮมโปร'],
      [/แม็คโคร|makro/i, 'ซื้อของ แม็คโคร'],
      [/โลตัส|lotus/i, 'ซื้อของ โลตัส'],
      [/บิ๊กซี|big\s*c/i, 'ซื้อของ บิ๊กซี'],
    ];
    for (const [rx, label] of stores) {
      if (rx.test(clean)) {
        suggestedTitle = label;
        break;
      }
    }
  }

  // Extract liters if present (handles both "195.500 L" and "จำนวนลิตร 150.00")
  let suggestedNote: string | undefined;
  const literAfterMatch = clean.match(/(\d+(?:\.\d{1,3})?)\s*(?:ลิตร|ltr|litre|liter|\bL\b)/i);
  const literBeforeMatch = clean.match(/(?:จำนวนลิตร|ปริมาณ|qty)\s*[:\-]?\s*(\d+(?:\.\d{1,3})?)/i);
  const literVal = literAfterMatch?.[1] || literBeforeMatch?.[1];
  if (literVal) {
    suggestedNote = `${literVal} ลิตร`;
  }

  return {
    amount,
    date,
    suggestedTitle,
    suggestedNote,
    isFuelReceipt,
    isBankSlip,
    rawText: clean.trim(),
  };
}

export async function scanReceiptOffline(
  imageDataUrl: string,
  onProgress?: (pct: number, statusText: string) => void
): Promise<ParsedReceiptResult> {
  onProgress?.(5, 'กำลังปรับความคมชัดของภาพบิล...');
  const enhancedUrl = await preprocessImageForOcr(imageDataUrl);
  onProgress?.(15, 'กำลังเตรียมระบบอ่านภาษาไทย...');
  const worker = await getOcrWorker(onProgress);
  onProgress?.(40, 'กำลังอ่านตัวเลขและวันที่จากบิล...');
  const {
    data: { text },
  } = await worker.recognize(enhancedUrl);
  onProgress?.(100, 'อ่านข้อมูลเสร็จสิ้น');
  return parseThaiReceiptText(text || '');
}
