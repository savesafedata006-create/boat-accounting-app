export type TransactionType =
  | 'transfer_in'   // บริษัทโอนมาให้ผม
  | 'give_staff'    // ผมโอนให้น้องพนักงาน
  | 'expense'       // จ่ายจริงตามบิล (ผมจ่ายเอง หรือ น้องพนักงานจ่าย)
  | 'staff_return'  // น้องพนักงานโอนเงินทอนคืนมาเก็บไว้ที่ผม
  | 'return_change'; // ผมรวบรวมโอนคืนบริษัท

export type PayerRole = 'me' | 'staff';

export interface Category {
  id: string;
  name: string;
  icon: string;
  color: string;
  isArchived?: boolean;
}

export interface Boat {
  id: string;
  name: string;
}

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  type: TransactionType;
  amount: number;
  categoryId: string;
  boatId: string;
  title: string;
  note: string;
  paidBy?: PayerRole; // For 'expense': 'me' (default) or 'staff'
  staffName?: string; // For 'give_staff', 'staff_return', or staff 'expense'
  slipImageId?: string;
  createdAt: number;
  updatedAt: number;
}

export interface SlipImage {
  id: string;
  dataUrl: string;
  createdAt: number;
}

export interface SubmissionRecord {
  id: string;
  date: string; // วันที่ส่งเอกสาร YYYY-MM-DD
  title: string; // หัวข้อรอบส่ง เช่น ส่งบิลน้ำมันรอบ 1
  method: string; // ช่องทาง / ผู้รับเอกสาร
  transactionIds: string[]; // รหัสรายการบิลที่ส่งไปในชุดนี้
  proofImageId?: string; // รูปหลักฐานการส่ง (กองบิล / ใบเซ็นรับ / สลิปพัสดุ)
  note: string;
  createdAt: number;
}

export interface BackupData {
  version: number;
  exportedAt: string;
  boats: Boat[];
  categories: Category[];
  transactions: Transaction[];
  slips: SlipImage[];
  submissions?: SubmissionRecord[];
}

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat-fuel', name: 'ค่าน้ำมันเรือ', icon: '⛽', color: '#ea580c' },
  { id: 'cat-misc', name: 'ซื้อของจิปาถะ', icon: '🛒', color: '#0284c7' },
  { id: 'cat-maint', name: 'ค่าซ่อม / อะไหล่', icon: '🔧', color: '#7c3aed' },
  { id: 'cat-food', name: 'เสบียง / น้ำแข็ง', icon: '🧊', color: '#0d9488' },
  { id: 'cat-port', name: 'ค่าท่าเรือ / จอดเรือ', icon: '⚓', color: '#475569' },
];

export const DEFAULT_BOATS: Boat[] = [
  { id: 'boat-main', name: 'เรือลำหลัก' },
];

export const CATEGORY_COLORS = [
  '#ea580c', // orange
  '#0284c7', // sky
  '#059669', // emerald
  '#7c3aed', // violet
  '#db2777', // pink
  '#d97706', // amber
  '#0d9488', // teal
  '#dc2626', // red
  '#475569', // slate
  '#2563eb', // blue
];

export const CATEGORY_ICONS = [
  '⛽', '🛒', '🔧', '🧊', '⚓', '🚤', '🚢', '🧰',
  '📦', '🧾', '💵', '🍽️', '🧼', '🪢', '🔋', '🛠️',
  '📋', '🏥', '📞', '🐟',
];
