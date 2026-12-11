import { Boat, Category, Transaction, TransactionType } from '../types';

export function formatBaht(amount: number): string {
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString('th-TH', {
    minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${amount < 0 ? '-' : ''}฿${formatted}`;
}

export function formatNumber(amount: number): string {
  return amount.toLocaleString('th-TH', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

const THAI_MONTHS_SHORT = [
  'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
  'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.',
];

export function formatThaiDate(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = parseInt(parts[0], 10);
  const monthIdx = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);
  const buddhistYear = (year + 543) % 100;
  return `${day} ${THAI_MONTHS_SHORT[monthIdx] || ''} ${buddhistYear}`;
}

export function formatThaiDateFull(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = parseInt(parts[0], 10);
  const monthIdx = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);
  return `${day} ${THAI_MONTHS_SHORT[monthIdx] || ''} ${year + 543}`;
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftDateISO(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  const nd = String(dt.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function getTypeLabel(type: TransactionType): string {
  switch (type) {
    case 'transfer_in':
      return 'บริษัทโอนมา';
    case 'give_staff':
      return 'โอนให้น้องพนักงาน';
    case 'expense':
      return 'จ่ายจริงตามบิล';
    case 'staff_return':
      return 'น้องโอนทอนคืนผม';
    case 'return_change':
      return 'โอนคืนบริษัท';
  }
}

export function isInternalStaffTransfer(type: TransactionType): boolean {
  return type === 'give_staff' || type === 'staff_return';
}

export interface StaffBalanceItem {
  staffName: string;
  given: number;
  spent: number;
  returned: number;
  /** Positive = เงินทอนที่ค้างอยู่ที่น้อง (ต้องทวงคืน) | Negative = น้องสำรองจ่ายเกิน */
  balance: number;
}

export interface SummaryStats {
  totalIn: number;
  totalExpense: number;
  totalReturned: number;
  /** Positive = เงินคงค้างรวมที่ต้องคืนบริษัท | Negative = จ่ายเกิน/รอเบิกคืน */
  netBalance: number;
  /** เงินที่เก็บไว้ที่ผมตอนนี้ (รวบรวมรอคืนบริษัท) */
  myCashBalance: number;
  /** เงินที่ค้างอยู่ที่น้องพนักงานทั้งหมด (รอน้องส่งบิล/โอนทอนคืน) */
  staffCashBalance: number;
  staffBreakdown: StaffBalanceItem[];
  missingSlipCount: number;
}

export function computeSummary(transactions: Transaction[]): SummaryStats {
  let totalIn = 0;
  let totalExpense = 0;
  let totalReturned = 0;
  let myCashBalance = 0;
  let staffCashBalance = 0;
  let missingSlipCount = 0;

  const staffMap = new Map<string, StaffBalanceItem>();
  const getStaffEntry = (rawName?: string): StaffBalanceItem => {
    const name = rawName?.trim() || 'น้องพนักงาน';
    let entry = staffMap.get(name);
    if (!entry) {
      entry = { staffName: name, given: 0, spent: 0, returned: 0, balance: 0 };
      staffMap.set(name, entry);
    }
    return entry;
  };

  for (const t of transactions) {
    if (t.type === 'transfer_in') {
      totalIn += t.amount;
      myCashBalance += t.amount;
    } else if (t.type === 'give_staff') {
      myCashBalance -= t.amount;
      staffCashBalance += t.amount;
      const st = getStaffEntry(t.staffName);
      st.given += t.amount;
      st.balance += t.amount;
    } else if (t.type === 'expense') {
      totalExpense += t.amount;
      if (t.paidBy === 'staff') {
        staffCashBalance -= t.amount;
        const st = getStaffEntry(t.staffName);
        st.spent += t.amount;
        st.balance -= t.amount;
      } else {
        myCashBalance -= t.amount;
      }
    } else if (t.type === 'staff_return') {
      staffCashBalance -= t.amount;
      myCashBalance += t.amount;
      const st = getStaffEntry(t.staffName);
      st.returned += t.amount;
      st.balance -= t.amount;
    } else if (t.type === 'return_change') {
      totalReturned += t.amount;
      myCashBalance -= t.amount;
    }

    if (!t.slipImageId) missingSlipCount++;
  }

  // Round to 2 decimals to avoid floating point artifacts
  const round2 = (n: number) => Math.round(n * 100) / 100;

  const staffBreakdown = Array.from(staffMap.values())
    .map((s) => ({
      ...s,
      given: round2(s.given),
      spent: round2(s.spent),
      returned: round2(s.returned),
      balance: round2(s.balance),
    }))
    .sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance));

  return {
    totalIn: round2(totalIn),
    totalExpense: round2(totalExpense),
    totalReturned: round2(totalReturned),
    netBalance: round2(totalIn - totalExpense - totalReturned),
    myCashBalance: round2(myCashBalance),
    staffCashBalance: round2(staffCashBalance),
    staffBreakdown,
    missingSlipCount,
  };
}

export function generateLineReportText(
  transactions: Transaction[],
  categories: Category[],
  boats: Boat[],
  dateRangeLabel: string,
  boatFilterLabel: string,
  hideInternalStaff = true
): string {
  const summary = computeSummary(transactions);
  const displayTxs = hideInternalStaff
    ? transactions.filter((t) => !isInternalStaffTransfer(t.type))
    : transactions;

  const catMap = new Map(categories.map((c) => [c.id, c]));
  const boatMap = new Map(boats.map((b) => [b.id, b]));

  const lines: string[] = [];
  lines.push(`🚤 สรุปบัญชีเรือ (${boatFilterLabel})`);
  lines.push(`📅 ช่วงวันที่: ${dateRangeLabel}`);
  lines.push(`────────────────────`);
  lines.push(`📥 บริษัทโอนมา: ${formatBaht(summary.totalIn)}`);
  lines.push(`🧾 จ่ายจริงตามบิล: ${formatBaht(summary.totalExpense)}`);
  if (summary.totalReturned > 0) {
    lines.push(`↩️ โอนคืนบริษัทแล้ว: ${formatBaht(summary.totalReturned)}`);
  }
  lines.push(`────────────────────`);
  if (summary.netBalance > 0) {
    lines.push(`💰 เงินคงค้าง (รอคืนบริษัท): ${formatBaht(summary.netBalance)}`);
    if (!hideInternalStaff && summary.staffCashBalance !== 0) {
      lines.push(`   • เก็บไว้ที่ผม: ${formatBaht(summary.myCashBalance)}`);
      lines.push(`   • ค้างอยู่ที่น้องพนักงาน: ${formatBaht(summary.staffCashBalance)}`);
    }
  } else if (summary.netBalance < 0) {
    lines.push(`🔴 สำรองจ่ายเกิน (รอเบิกคืน): ${formatBaht(Math.abs(summary.netBalance))}`);
  } else {
    lines.push(`✅ ยอดเคลียร์ครบถ้วน (คงเหลือ ฿0)`);
  }

  // Category breakdown
  const usedCatIds = Array.from(new Set(displayTxs.map((t) => t.categoryId)));
  if (usedCatIds.length > 0) {
    lines.push('');
    lines.push('📊 สรุปแยกตามหมวดหมู่:');
    for (const cid of usedCatIds) {
      const cat = catMap.get(cid);
      const cTxs = transactions.filter((t) => t.categoryId === cid);
      const cs = computeSummary(cTxs);
      const name = cat ? `${cat.icon} ${cat.name}` : 'อื่นๆ';
      const balText =
        cs.netBalance > 0
          ? `เหลือ ${formatBaht(cs.netBalance)}`
          : cs.netBalance < 0
            ? `เกิน ${formatBaht(Math.abs(cs.netBalance))}`
            : 'ครบ ฿0';
      lines.push(`• ${name}: โอน ${formatNumber(cs.totalIn)} | จ่าย ${formatNumber(cs.totalExpense)} | ${balText}`);
    }
  }

  // Detail list (chronological)
  const sorted = [...displayTxs].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);
  if (sorted.length > 0) {
    lines.push('');
    lines.push(`📝 รายการทั้งหมด (${sorted.length} รายการ):`);
    for (const t of sorted) {
      const cat = catMap.get(t.categoryId);
      const boat = boatMap.get(t.boatId);
      const sign = t.type === 'transfer_in' || t.type === 'staff_return' ? '+' : '-';
      const typeTag = `[${getTypeLabel(t.type)}]`;
      const slipTag = t.slipImageId ? ' 📎' : '';
      const boatPrefix = boats.length > 1 && boat ? `(${boat.name}) ` : '';
      const desc = t.title || cat?.name || '';
      lines.push(
        `${formatThaiDate(t.date)} ${typeTag} ${boatPrefix}${desc}: ${sign}${formatNumber(t.amount)} บ.${slipTag}`
      );
    }
  }

  return lines.join('\n');
}

export function exportTransactionsCSV(
  transactions: Transaction[],
  categories: Category[],
  boats: Boat[],
  filenamePrefix = 'boat-accounting',
  hideInternalStaff = true
): void {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const boatMap = new Map(boats.map((b) => [b.id, b]));

  const displayTxs = hideInternalStaff
    ? transactions.filter((t) => !isInternalStaffTransfer(t.type))
    : transactions;

  const sorted = [...displayTxs].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);

  const headers = [
    'วันที่',
    'เรือ',
    'ประเภท',
    'ผู้จ่าย/ผู้รับ',
    'หมวดหมู่',
    'รายละเอียด/ร้านค้า',
    'รับโอนจากบริษัท (บาท)',
    'จ่ายจริง (บาท)',
    'โอนคืนบริษัท (บาท)',
    'มีสลิปแนบ',
    'หมายเหตุ',
  ];

  const escapeCSV = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = sorted.map((t) => {
    const actor =
      t.type === 'give_staff' || t.type === 'staff_return'
        ? t.staffName || 'น้องพนักงาน'
        : t.type === 'expense'
          ? t.paidBy === 'staff'
            ? t.staffName || 'น้องพนักงาน'
            : 'ผมจ่ายเอง'
          : 'ผม';
    return [
      t.date,
      boatMap.get(t.boatId)?.name || '',
      getTypeLabel(t.type),
      actor,
      catMap.get(t.categoryId)?.name || '',
      t.title,
      t.type === 'transfer_in' ? t.amount : 0,
      t.type === 'expense' ? t.amount : 0,
      t.type === 'return_change' ? t.amount : 0,
      t.slipImageId ? 'มีสลิป' : 'ไม่มี',
      t.note,
    ];
  });

  const summary = computeSummary(transactions);
  rows.push([]);
  rows.push([
    'รวมทั้งหมด',
    '',
    '',
    '',
    '',
    '',
    summary.totalIn,
    summary.totalExpense,
    summary.totalReturned,
    '',
    `คงค้างคืนบริษัท: ${summary.netBalance}`,
  ]);

  const csvContent =
    '\uFEFF' + [headers, ...rows].map((row) => row.map(escapeCSV).join(',')).join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filenamePrefix}-${getTodayISO()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
