import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Loader2,
  Plus,
  RotateCcw,
  ScanText,
  Send,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  Boat,
  Category,
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  PayerRole,
  Transaction,
  TransactionType,
} from '../types';
import { compressImageToDataUrl, dbGetSlip } from '../db';
import { formatBaht, formatThaiDate, formatThaiDateFull, getTodayISO, shiftDateISO } from '../utils/format';
import { scanReceiptOffline } from '../utils/ocr';

interface TransactionModalProps {
  isOpen: boolean;
  editingTransaction: Transaction | null;
  categories: Category[];
  boats: Boat[];
  knownStaffNames: string[];
  defaultBoatId: string;
  initialType?: TransactionType;
  initialDate?: string;
  autoScanOnUpload?: boolean;
  onClose: () => void;
  onSave: (
    txData: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>,
    slipDataUrl: string | null | undefined,
    existingId?: string,
    keepOpenForNext?: boolean
  ) => Promise<void>;
  onDelete?: (tx: Transaction) => Promise<void>;
  onQuickAddCategory: (cat: Category) => Promise<void>;
}

export const TransactionModal: React.FC<TransactionModalProps> = ({
  isOpen,
  editingTransaction,
  categories,
  boats,
  knownStaffNames,
  defaultBoatId,
  initialType = 'expense',
  initialDate,
  autoScanOnUpload = false,
  onClose,
  onSave,
  onDelete,
  onQuickAddCategory,
}) => {
  const activeCategories = categories.filter((c) => !c.isArchived);

  const [type, setType] = useState<TransactionType>(initialType);
  const [paidBy, setPaidBy] = useState<PayerRole>('staff');
  const [staffName, setStaffName] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [date, setDate] = useState(initialDate || getTodayISO());
  const [categoryId, setCategoryId] = useState(activeCategories[0]?.id || '');
  const [boatId, setBoatId] = useState(defaultBoatId);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [slipPreview, setSlipPreview] = useState<string | null>(null);
  const [slipChanged, setSlipChanged] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Offline OCR scanner state
  const [scanningOcr, setScanningOcr] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrStatus, setOcrStatus] = useState('');
  const [ocrMessage, setOcrMessage] = useState<string | null>(null);
  const [ocrRawText, setOcrRawText] = useState<string | null>(null);
  const [showOcrRaw, setShowOcrRaw] = useState(false);

  // Quick-add category inline form
  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatIcon, setNewCatIcon] = useState('📦');

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setShowNewCat(false);
    setNewCatName('');
    setOcrMessage(null);
    setOcrRawText(null);
    setShowOcrRaw(false);
    setScanningOcr(false);

    if (editingTransaction) {
      setType(editingTransaction.type);
      setPaidBy(editingTransaction.paidBy || 'me');
      setStaffName(editingTransaction.staffName || '');
      setAmountStr(String(editingTransaction.amount));
      setDate(editingTransaction.date);
      setCategoryId(editingTransaction.categoryId);
      setBoatId(editingTransaction.boatId);
      setTitle(editingTransaction.title);
      setNote(editingTransaction.note);
      setSlipChanged(false);
      if (editingTransaction.slipImageId) {
        dbGetSlip(editingTransaction.slipImageId).then((s) => {
          setSlipPreview(s?.dataUrl || null);
        });
      } else {
        setSlipPreview(null);
      }
    } else {
      setType(initialType);
      setPaidBy('staff'); // Default to staff paying (matches user's main workflow)
      setStaffName(knownStaffNames[0] || '');
      setAmountStr('');
      setDate(initialDate || getTodayISO());
      setCategoryId(activeCategories[0]?.id || categories[0]?.id || '');
      setBoatId(defaultBoatId || boats[0]?.id || 'boat-main');
      setTitle('');
      setNote('');
      setSlipPreview(null);
      setSlipChanged(false);
    }
  }, [isOpen, editingTransaction, initialType, initialDate]);

  if (!isOpen) return null;

  const needsStaffName =
    type === 'give_staff' || type === 'staff_return' || (type === 'expense' && paidBy === 'staff');

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressing(true);
    setError('');
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setSlipPreview(dataUrl);
      setSlipChanged(true);
      if (autoScanOnUpload) {
        setCompressing(false);
        runScanOnImage(dataUrl);
        return;
      }
    } catch {
      setError('ไม่สามารถโหลดรูปสลิปได้ กรุณาลองใหม่');
    } finally {
      setCompressing(false);
      e.target.value = '';
    }
  };

  const handleRemoveSlip = () => {
    setSlipPreview(null);
    setSlipChanged(true);
    setOcrMessage(null);
    setOcrRawText(null);
  };

  const runScanOnImage = async (targetDataUrl: string) => {
    if (!targetDataUrl || scanningOcr) return;
    setScanningOcr(true);
    setOcrProgress(5);
    setOcrStatus('กำลังเริ่มอ่านบิลแบบออฟไลน์...');
    setOcrMessage(null);
    setOcrRawText(null);
    setShowOcrRaw(false);

    try {
      const parsed = await scanReceiptOffline(targetDataUrl, (pct, statusText) => {
        setOcrProgress(pct);
        setOcrStatus(statusText);
      });

      const foundParts: string[] = [];
      if (parsed.amount) {
        setAmountStr(String(parsed.amount));
        foundParts.push(`ยอด ${formatBaht(parsed.amount)}`);
      }
      if (parsed.date) {
        setDate(parsed.date);
        foundParts.push(`วันที่ ${formatThaiDate(parsed.date)}`);
      }
      if (parsed.suggestedTitle && !title.trim()) {
        setTitle(parsed.suggestedTitle);
        foundParts.push(parsed.suggestedTitle);
      }
      if (parsed.suggestedNote && !note.trim()) {
        setNote(parsed.suggestedNote);
        foundParts.push(parsed.suggestedNote);
      }
      if (parsed.isFuelReceipt) {
        const fuelCat = categories.find((c) => c.id === 'cat-fuel' && !c.isArchived);
        if (fuelCat) setCategoryId(fuelCat.id);
      }

      setOcrRawText(parsed.rawText || null);
      if (foundParts.length > 0) {
        setOcrMessage(`✅ อ่านพบ: ${foundParts.join(' • ')} (กรุณาเช็กตัวเลขแล้วกดบันทึกด้านล่าง)`);
      } else {
        setOcrMessage('⚠️ อ่านยอดเงินจากภาพนี้ไม่ชัดเจน กรุณากรอกตัวเลขเองครับ');
      }
    } catch {
      setOcrMessage('⚠️ ไม่สามารถอ่านข้อความจากภาพได้ กรุณากรอกตัวเลขเองครับ');
    } finally {
      setScanningOcr(false);
    }
  };

  const handleScanSlipOffline = async () => {
    if (!slipPreview) return;
    await runScanOnImage(slipPreview);
  };

  const handleCreateQuickCategory = async () => {
    const trimmed = newCatName.trim();
    if (!trimmed) return;
    const newCat: Category = {
      id: `cat-${Date.now()}`,
      name: trimmed,
      icon: newCatIcon,
      color: CATEGORY_COLORS[categories.length % CATEGORY_COLORS.length],
    };
    await onQuickAddCategory(newCat);
    setCategoryId(newCat.id);
    setNewCatName('');
    setShowNewCat(false);
  };

  const handleSubmit = async (keepOpenForNext = false) => {
    const numAmount = parseFloat(amountStr.replace(/,/g, ''));
    if (!numAmount || numAmount <= 0 || isNaN(numAmount)) {
      setError('กรุณากรอกจำนวนเงินที่มากกว่า 0');
      return;
    }
    if (!date) {
      setError('กรุณาเลือกวันที่');
      return;
    }

    const selectedCat = categories.find((c) => c.id === categoryId);
    const cleanStaff = staffName.trim() || 'น้องพนักงาน';

    const defaultTitle =
      type === 'transfer_in'
        ? `บริษัทโอนมา (${selectedCat?.name || 'ทั่วไป'})`
        : type === 'give_staff'
          ? `โอนให้${cleanStaff} (${selectedCat?.name || 'ทั่วไป'})`
          : type === 'staff_return'
            ? `${cleanStaff}โอนเงินทอนคืน`
            : type === 'return_change'
              ? `โอนเงินคืนบริษัท (${selectedCat?.name || 'ทั่วไป'})`
              : selectedCat?.name || 'รายจ่ายตามบิล';

    setSaving(true);
    try {
      await onSave(
        {
          date,
          type,
          amount: Math.round(numAmount * 100) / 100,
          categoryId: categoryId || activeCategories[0]?.id || 'cat-misc',
          boatId: boatId || boats[0]?.id || 'boat-main',
          title: title.trim() || defaultTitle,
          note: note.trim(),
          paidBy: type === 'expense' ? paidBy : undefined,
          staffName: needsStaffName ? cleanStaff : undefined,
          slipImageId: editingTransaction?.slipImageId,
        },
        slipChanged ? slipPreview : undefined,
        editingTransaction?.id,
        keepOpenForNext
      );

      if (keepOpenForNext) {
        setAmountStr('');
        setTitle('');
        setNote('');
        setSlipPreview(null);
        setSlipChanged(false);
        setError('');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-xs no-print">
      <div className="w-full max-w-lg max-h-[94dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <h2 className="text-lg font-bold text-slate-900">
            {editingTransaction ? 'แก้ไขรายการ' : 'บันทึกรายการใหม่'}
          </h2>
          <div className="flex items-center gap-1">
            {editingTransaction && onDelete && (
              <button
                type="button"
                onClick={async () => {
                  if (confirm('ยืนยันลบรายการนี้และรูปสลิปใช่หรือไม่?')) {
                    await onDelete(editingTransaction);
                    onClose();
                  }
                }}
                className="rounded-full p-2 text-rose-500 hover:bg-rose-50 active:bg-rose-100"
                aria-label="ลบรายการ"
              >
                <Trash2 className="h-5 w-5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-2 text-slate-400 hover:bg-slate-100 active:bg-slate-200"
              aria-label="ปิด"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Quick Scan Banner when opened from Scan Bill button */}
          {autoScanOnUpload && !slipPreview && (
            <div className="rounded-2xl border-2 border-sky-300 bg-sky-50 p-3.5 space-y-2.5">
              <div className="text-xs font-extrabold text-sky-900 flex items-center gap-1.5">
                <ScanText className="h-4 w-4 text-sky-700" />
                ขั้นที่ 1: ถ่ายรูปบิล หรือเลือกรูปสลิป (ระบบจะสแกนอ่านยอดให้อัตโนมัติ)
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-sky-700 py-2.5 text-xs font-bold text-white active:bg-sky-800"
                >
                  <Camera className="h-4 w-4" />
                  ถ่ายรูปบิล
                </button>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-white border border-sky-300 py-2.5 text-xs font-bold text-sky-800 active:bg-sky-100"
                >
                  <ImagePlus className="h-4 w-4" />
                  เลือกรูปสลิป
                </button>
              </div>
            </div>
          )}

          {/* 5-Way Type Selector in 2 clear rows */}
          <div className="space-y-1.5 rounded-2xl bg-slate-100 p-1.5">
            {/* Row 1: External / Bill */}
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => setType('transfer_in')}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-2 text-[11px] font-bold transition-all ${
                  type === 'transfer_in'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-white/70 text-slate-600 active:bg-slate-200'
                }`}
              >
                <ArrowDownLeft className="h-4 w-4" />
                <span>บริษัทโอนมา</span>
              </button>
              <button
                type="button"
                onClick={() => setType('expense')}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-2 text-[11px] font-bold transition-all ${
                  type === 'expense'
                    ? 'bg-rose-600 text-white shadow-sm'
                    : 'bg-white/70 text-slate-600 active:bg-slate-200'
                }`}
              >
                <ArrowUpRight className="h-4 w-4" />
                <span>จ่ายจริง (บิล)</span>
              </button>
              <button
                type="button"
                onClick={() => setType('return_change')}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-2 text-[11px] font-bold transition-all ${
                  type === 'return_change'
                    ? 'bg-sky-700 text-white shadow-sm'
                    : 'bg-white/70 text-slate-600 active:bg-slate-200'
                }`}
              >
                <RotateCcw className="h-4 w-4" />
                <span>โอนคืนบริษัท</span>
              </button>
            </div>

            {/* Row 2: Internal Staff Transfers */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setType('give_staff')}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-[11px] font-bold transition-all ${
                  type === 'give_staff'
                    ? 'bg-amber-600 text-white shadow-sm'
                    : 'bg-white/70 text-slate-600 active:bg-slate-200'
                }`}
              >
                <Send className="h-3.5 w-3.5" />
                <span>ผมโอนให้น้องพนักงาน</span>
              </button>
              <button
                type="button"
                onClick={() => setType('staff_return')}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-[11px] font-bold transition-all ${
                  type === 'staff_return'
                    ? 'bg-teal-600 text-white shadow-sm'
                    : 'bg-white/70 text-slate-600 active:bg-slate-200'
                }`}
              >
                <UserCheck className="h-3.5 w-3.5" />
                <span>น้องโอนเงินทอนคืนผม</span>
              </button>
            </div>
          </div>

          {/* For Expense: Who paid? */}
          {type === 'expense' && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-2.5">
              <div className="text-[11px] font-bold text-slate-500 mb-1.5">
                บิลนี้ใครเป็นคนจ่ายเงิน? (เพื่อตัดยอดเงินสดให้ถูกคน)
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaidBy('staff')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-all ${
                    paidBy === 'staff'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'bg-white text-slate-600 border border-slate-200'
                  }`}
                >
                  <Users className="h-3.5 w-3.5" />
                  น้องพนักงานจ่าย
                </button>
                <button
                  type="button"
                  onClick={() => setPaidBy('me')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-all ${
                    paidBy === 'me'
                      ? 'bg-sky-700 text-white shadow-xs'
                      : 'bg-white text-slate-600 border border-slate-200'
                  }`}
                >
                  👤 ผมจ่ายเอง
                </button>
              </div>
            </div>
          )}

          {/* Staff Name Input (when staff is involved) */}
          {needsStaffName && (
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">
                ชื่อน้องพนักงาน (เว้นว่างได้ ระบบใส่เป็น "น้องพนักงาน")
              </label>
              <input
                type="text"
                placeholder="เช่น น้องเอ, น้องบี, ช่างเรือ"
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                className="w-full rounded-xl border border-amber-200 bg-amber-50/40 px-3.5 py-2 text-sm font-medium text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none"
              />
              {knownStaffNames.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {knownStaffNames.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => setStaffName(name)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                        staffName === name
                          ? 'bg-amber-600 text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Amount Input */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">
              จำนวนเงิน (บาท)
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-bold text-slate-400">
                ฿
              </span>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                placeholder="0.00"
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                className="w-full rounded-2xl border-2 border-slate-200 bg-slate-50 py-3.5 pl-11 pr-4 text-3xl font-extrabold text-slate-900 focus:border-sky-600 focus:bg-white focus:outline-none"
                autoFocus={!editingTransaction}
              />
            </div>
          </div>

          {/* Date Picker optimized for retroactive entry */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" />
                วันที่ ({formatThaiDateFull(date)})
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setDate(shiftDateISO(date, -1))}
                  className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600 active:bg-slate-200 flex items-center"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  -1 วัน
                </button>
                <button
                  type="button"
                  onClick={() => setDate(getTodayISO())}
                  className={`rounded-lg px-2 py-1 text-xs font-semibold transition-colors ${
                    date === getTodayISO()
                      ? 'bg-sky-700 text-white'
                      : 'bg-sky-50 text-sky-700 active:bg-sky-100'
                  }`}
                >
                  วันนี้
                </button>
                <button
                  type="button"
                  onClick={() => setDate(shiftDateISO(date, 1))}
                  className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600 active:bg-slate-200 flex items-center"
                >
                  +1 วัน
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-800 focus:border-sky-600 focus:bg-white focus:outline-none"
            />
          </div>

          {/* Category Picker + Quick Add */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-500">หมวดหมู่รายการ</label>
              <button
                type="button"
                onClick={() => setShowNewCat((v) => !v)}
                className="flex items-center gap-1 text-xs font-semibold text-sky-700 active:opacity-70"
              >
                <Plus className="h-3.5 w-3.5" />
                เพิ่มหมวดใหม่
              </button>
            </div>

            {showNewCat && (
              <div className="mb-2.5 rounded-xl border border-sky-200 bg-sky-50/70 p-3 space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="ชื่อหมวดใหม่ เช่น ค่าซ่อมเครื่อง, ค่าเสบียง"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    className="flex-1 rounded-lg border border-sky-200 bg-white px-3 py-2 text-sm focus:border-sky-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleCreateQuickCategory}
                    className="rounded-lg bg-sky-700 px-3 py-2 text-xs font-semibold text-white active:bg-sky-800"
                  >
                    เพิ่ม
                  </button>
                </div>
                <div className="flex gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                  {CATEGORY_ICONS.map((ic) => (
                    <button
                      key={ic}
                      type="button"
                      onClick={() => setNewCatIcon(ic)}
                      className={`shrink-0 rounded-lg px-2 py-1 text-base ${
                        newCatIcon === ic ? 'bg-sky-600 ring-2 ring-sky-300' : 'bg-white'
                      }`}
                    >
                      {ic}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {activeCategories.map((cat) => {
                const selected = categoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
                      selected
                        ? 'border-sky-700 bg-sky-700 text-white shadow-xs'
                        : 'border-slate-200 bg-white text-slate-700 active:bg-slate-100'
                    }`}
                  >
                    <span>{cat.icon}</span>
                    <span>{cat.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Boat selector (only shown if more than 1 boat) */}
          {boats.length > 1 && (
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">เรือ</label>
              <select
                value={boatId}
                onChange={(e) => setBoatId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-800 focus:border-sky-600 focus:bg-white focus:outline-none"
              >
                {boats.map((b) => (
                  <option key={b.id} value={b.id}>
                    🚤 {b.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Title / Store & Note */}
          <div className="grid grid-cols-1 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">
                {type === 'transfer_in'
                  ? 'รายละเอียดเงินโอน (เช่น บริษัทโอนค่าน้ำมันรอบ 1)'
                  : type === 'give_staff'
                    ? 'รายละเอียดการโอนให้น้อง (เช่น โอนให้น้องไปเติมน้ำมัน)'
                    : type === 'staff_return'
                      ? 'รายละเอียดเงินทอนที่น้องคืน (เช่น น้องโอนทอนค่าน้ำมันคืน)'
                      : type === 'return_change'
                        ? 'รายละเอียดการโอนคืนบริษัท'
                        : 'ร้านค้า / รายการตามบิล (เช่น ปั๊ม ปตท. ท่าเรือ)'}
              </label>
              <input
                type="text"
                placeholder={
                  type === 'transfer_in'
                    ? 'เช่น บริษัทโอนค่าน้ำมันรอบแรก'
                    : type === 'give_staff'
                      ? 'เช่น โอนให้น้องไปเติมน้ำมันเรือ'
                      : type === 'staff_return'
                        ? 'เช่น น้องโอนเงินทอนคืนเข้าบัญชีผม'
                        : type === 'return_change'
                          ? 'เช่น รวบรวมโอนเงินคงค้างคืนบริษัท'
                          : 'เช่น เติมน้ำมันดีเซล 200 ลิตร'
                }
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">
                หมายเหตุเพิ่มเติม (ถ้ามี)
              </label>
              <input
                type="text"
                placeholder="เลขที่บิล, จำนวนลิตร, หรือบันทึกช่วยจำ"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {/* Slip Attachment */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">
              แนบรูปสลิป / ใบเสร็จ (เก็บไว้ในเครื่อง)
            </label>

            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileChange}
              className="hidden"
            />
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />

            {compressing ? (
              <div className="flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-sky-300 bg-sky-50 py-6 text-sm text-sky-700">
                <Loader2 className="h-5 w-5 animate-spin" />
                กำลังย่อและบันทึกรูปสลิป...
              </div>
            ) : slipPreview ? (
              <div className="relative rounded-2xl border border-slate-200 bg-slate-50 p-2.5 space-y-2.5">
                <img
                  src={slipPreview}
                  alt="ตัวอย่างสลิป"
                  className="mx-auto max-h-52 rounded-xl object-contain"
                />

                {/* Offline OCR Scan Button */}
                {scanningOcr ? (
                  <div className="rounded-xl bg-sky-50 border border-sky-200 p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-bold text-sky-800">
                      <span className="flex items-center gap-1.5">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        {ocrStatus}
                      </span>
                      <span>{ocrProgress}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-sky-200">
                      <div
                        className="h-full bg-sky-700 transition-all duration-200"
                        style={{ width: `${ocrProgress}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleScanSlipOffline}
                    className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-sky-700 py-2.5 text-xs font-bold text-white shadow-xs active:bg-sky-800"
                  >
                    <ScanText className="h-4 w-4" />
                    สแกนอ่านยอด &amp; วันที่จากบิล (ออฟไลน์)
                  </button>
                )}

                {ocrMessage && (
                  <div className="rounded-xl bg-white border border-slate-200 px-3 py-2 text-[11px] text-slate-700 space-y-1">
                    <div className="font-semibold">{ocrMessage}</div>
                    {ocrRawText && (
                      <div>
                        <button
                          type="button"
                          onClick={() => setShowOcrRaw((v) => !v)}
                          className="text-[10px] font-bold text-sky-700 underline"
                        >
                          {showOcrRaw ? 'ซ่อนข้อความที่อ่านได้' : 'ดูข้อความที่อ่านได้จากภาพ'}
                        </button>
                        {showOcrRaw && (
                          <pre className="mt-1 max-h-24 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-2 text-[10px] text-slate-600">
                            {ocrRawText}
                          </pre>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    className="rounded-lg bg-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 active:bg-slate-300"
                  >
                    เปลี่ยนรูป
                  </button>
                  <button
                    type="button"
                    onClick={handleRemoveSlip}
                    className="rounded-lg bg-rose-100 px-3 py-1.5 text-xs font-semibold text-rose-700 active:bg-rose-200"
                  >
                    ลบรูปสลิป
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-sky-300 bg-sky-50/70 py-4 text-sky-800 active:bg-sky-100"
                >
                  <Camera className="h-6 w-6" />
                  <span className="text-xs font-semibold">ถ่ายรูปใบเสร็จ</span>
                </button>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 py-4 text-slate-700 active:bg-slate-100"
                >
                  <ImagePlus className="h-6 w-6" />
                  <span className="text-xs font-semibold">เลือกสลิปจากเครื่อง</span>
                </button>
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="border-t border-slate-100 bg-white px-5 py-3.5 safe-bottom">
          {!editingTransaction ? (
            <div className="flex gap-2">
              <button
                type="button"
                disabled={saving || compressing}
                onClick={() => handleSubmit(true)}
                className="flex-1 rounded-2xl border-2 border-sky-700 bg-white py-3 text-sm font-bold text-sky-800 active:bg-sky-50 disabled:opacity-50"
              >
                บันทึก &amp; เพิ่มต่อ
              </button>
              <button
                type="button"
                disabled={saving || compressing}
                onClick={() => handleSubmit(false)}
                className="flex-[1.3] flex items-center justify-center gap-1.5 rounded-2xl bg-sky-700 py-3 text-sm font-bold text-white shadow-md shadow-sky-700/25 active:bg-sky-800 disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                บันทึก
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={saving || compressing}
              onClick={() => handleSubmit(false)}
              className="w-full flex items-center justify-center gap-1.5 rounded-2xl bg-sky-700 py-3.5 text-sm font-bold text-white shadow-md shadow-sky-700/25 active:bg-sky-800 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              บันทึกการแก้ไข
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
