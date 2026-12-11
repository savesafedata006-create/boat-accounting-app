import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Camera,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Loader2,
  Paperclip,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { Category, SubmissionRecord, Transaction } from '../types';
import { compressImageToDataUrl, dbGetSlip } from '../db';
import {
  formatBaht,
  formatThaiDate,
  formatThaiDateFull,
  getTodayISO,
  isInternalStaffTransfer,
  shiftDateISO,
} from '../utils/format';

interface SubmissionModalProps {
  isOpen: boolean;
  editingSubmission: SubmissionRecord | null;
  transactions: Transaction[];
  categories: Category[];
  submittedTxIds: Set<string>;
  onClose: () => void;
  onSave: (
    data: Omit<SubmissionRecord, 'id' | 'createdAt'>,
    proofDataUrl: string | null | undefined,
    existingId?: string
  ) => Promise<void>;
  onDelete?: (sub: SubmissionRecord) => Promise<void>;
}

const QUICK_METHODS = [
  'ยื่นกับมือที่ออฟฟิศ',
  'ส่งพัสดุ (Flash/Kerry)',
  'ส่งทาง LINE บัญชี',
  'ฝากคนอื่นส่ง',
];

export const SubmissionModal: React.FC<SubmissionModalProps> = ({
  isOpen,
  editingSubmission,
  transactions,
  categories,
  submittedTxIds,
  onClose,
  onSave,
  onDelete,
}) => {
  const [date, setDate] = useState(getTodayISO());
  const [title, setTitle] = useState('');
  const [method, setMethod] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [proofPreview, setProofPreview] = useState<string | null>(null);
  const [proofChanged, setProofChanged] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showAlreadySubmitted, setShowAlreadySubmitted] = useState(false);

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  // Eligible bills/slips to send to accounting (exclude internal staff transfers)
  const eligibleTxs = useMemo(() => {
    return transactions.filter((t) => !isInternalStaffTransfer(t.type));
  }, [transactions]);

  const unsubmittedTxs = useMemo(() => {
    const editingSet = new Set(editingSubmission?.transactionIds || []);
    return eligibleTxs.filter((t) => !submittedTxIds.has(t.id) || editingSet.has(t.id));
  }, [eligibleTxs, submittedTxIds, editingSubmission]);

  const visibleTxs = showAlreadySubmitted ? eligibleTxs : unsubmittedTxs;

  useEffect(() => {
    if (!isOpen) return;
    setShowAlreadySubmitted(false);

    if (editingSubmission) {
      setDate(editingSubmission.date);
      setTitle(editingSubmission.title);
      setMethod(editingSubmission.method);
      setSelectedIds([...editingSubmission.transactionIds]);
      setNote(editingSubmission.note);
      setProofChanged(false);
      if (editingSubmission.proofImageId) {
        dbGetSlip(editingSubmission.proofImageId).then((s) => {
          setProofPreview(s?.dataUrl || null);
        });
      } else {
        setProofPreview(null);
      }
    } else {
      setDate(getTodayISO());
      setTitle('');
      setMethod('ยื่นกับมือที่ออฟฟิศ');
      // Auto-select unsubmitted expense bills for convenience
      const defaultSelected = eligibleTxs
        .filter((t) => !submittedTxIds.has(t.id) && t.type === 'expense')
        .map((t) => t.id);
      setSelectedIds(defaultSelected);
      setNote('');
      setProofPreview(null);
      setProofChanged(false);
    }
  }, [isOpen, editingSubmission]);

  if (!isOpen) return null;

  const toggleTx = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectAllUnsubmitted = () => {
    setSelectedIds(unsubmittedTxs.map((t) => t.id));
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressing(true);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setProofPreview(dataUrl);
      setProofChanged(true);
    } finally {
      setCompressing(false);
      e.target.value = '';
    }
  };

  const selectedTotalExpense = transactions
    .filter((t) => selectedIds.includes(t.id) && t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);

  const handleSubmit = async () => {
    setSaving(true);
    try {
      await onSave(
        {
          date,
          title: title.trim() || `ส่งเอกสารบิลวันที่ ${formatThaiDate(date)}`,
          method: method.trim() || 'ยื่นกับมือที่ออฟฟิศ',
          transactionIds: selectedIds,
          proofImageId: editingSubmission?.proofImageId,
          note: note.trim(),
        },
        proofChanged ? proofPreview : undefined,
        editingSubmission?.id
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-xs no-print">
      <div className="w-full max-w-lg max-h-[94dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <h2 className="text-base font-extrabold text-slate-900">
            {editingSubmission ? 'แก้ไขหลักฐานการส่งบิล' : 'บันทึกการส่งเอกสารบิลให้บัญชี'}
          </h2>
          <div className="flex items-center gap-1">
            {editingSubmission && onDelete && (
              <button
                type="button"
                onClick={async () => {
                  if (confirm('ยืนยันลบประวัติการส่งเอกสารรอบนี้ใช่หรือไม่? (ตัวบิลจะไม่ถูกลบ)')) {
                    await onDelete(editingSubmission);
                    onClose();
                  }
                }}
                className="rounded-full p-2 text-rose-500 hover:bg-rose-50"
              >
                <Trash2 className="h-5 w-5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-2 text-slate-400 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Date Sent */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" />
                วันที่ส่งเอกสาร ({formatThaiDateFull(date)})
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setDate(shiftDateISO(date, -1))}
                  className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600 flex items-center"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  -1 วัน
                </button>
                <button
                  type="button"
                  onClick={() => setDate(getTodayISO())}
                  className={`rounded-lg px-2 py-1 text-xs font-semibold ${
                    date === getTodayISO()
                      ? 'bg-sky-700 text-white'
                      : 'bg-sky-50 text-sky-700'
                  }`}
                >
                  วันนี้
                </button>
                <button
                  type="button"
                  onClick={() => setDate(shiftDateISO(date, 1))}
                  className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600 flex items-center"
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

          {/* Title */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">
              หัวข้อชุดเอกสาร (เช่น ส่งบิลน้ำมันรอบต้นเดือน)
            </label>
            <input
              type="text"
              placeholder={`ส่งเอกสารบิลวันที่ ${formatThaiDate(date)}`}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:bg-white focus:outline-none"
            />
          </div>

          {/* Method / Recipient */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">
              ช่องทางส่ง / ชื่อผู้รับเอกสาร / เลขพัสดุ
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {QUICK_METHODS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMethod(m)}
                  className={`rounded-xl px-2.5 py-1.5 text-[11px] font-semibold ${
                    method === m
                      ? 'bg-sky-700 text-white'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <input
              type="text"
              placeholder="เช่น ยื่นให้คุณแนน ฝ่ายบัญชี / เลขพัสดุ TH1234..."
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:bg-white focus:outline-none"
            />
          </div>

          {/* Proof Photo Attachment */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">
              รูปหลักฐานการส่ง (ถ่ายรูปกองบิลตัวจริง / ใบเซ็นรับ / สลิปส่งพัสดุ)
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
              <div className="flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-sky-300 bg-sky-50 py-5 text-xs text-sky-700">
                <Loader2 className="h-4 w-4 animate-spin" />
                กำลังบันทึกรูปหลักฐาน...
              </div>
            ) : proofPreview ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-2">
                <img
                  src={proofPreview}
                  alt="หลักฐานการส่งเอกสาร"
                  className="mx-auto max-h-48 rounded-xl object-contain"
                />
                <div className="mt-2 flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    className="rounded-lg bg-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    เปลี่ยนรูป
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProofPreview(null);
                      setProofChanged(true);
                    }}
                    className="rounded-lg bg-rose-100 px-3 py-1.5 text-xs font-semibold text-rose-700"
                  >
                    ลบรูป
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="flex flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-sky-300 bg-sky-50/70 py-3.5 text-sky-800 active:bg-sky-100"
                >
                  <Camera className="h-5 w-5" />
                  <span className="text-xs font-semibold">ถ่ายรูปหลักฐาน</span>
                </button>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="flex flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 py-3.5 text-slate-700 active:bg-slate-100"
                >
                  <ImagePlus className="h-5 w-5" />
                  <span className="text-xs font-semibold">เลือกรูปจากเครื่อง</span>
                </button>
              </div>
            )}
          </div>

          {/* Bill Checklist */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-slate-700">
                เลือกบิล/สลิปที่ส่งไปในรอบนี้ ({selectedIds.length} รายการ)
              </label>
              <div className="flex items-center gap-2">
                {unsubmittedTxs.length > 0 && (
                  <button
                    type="button"
                    onClick={selectAllUnsubmitted}
                    className="text-[11px] font-bold text-sky-700 underline"
                  >
                    เลือกที่ยังไม่ส่งทั้งหมด
                  </button>
                )}
              </div>
            </div>

            {eligibleTxs.length > unsubmittedTxs.length && (
              <label className="mb-2 flex items-center gap-1.5 text-[11px] text-slate-500">
                <input
                  type="checkbox"
                  checked={showAlreadySubmitted}
                  onChange={(e) => setShowAlreadySubmitted(e.target.checked)}
                  className="rounded accent-sky-700"
                />
                แสดงบิลที่เคยบันทึกส่งไปแล้วด้วย
              </label>
            )}

            {visibleTxs.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
                ไม่มีบิลค้างส่ง (สามารถบันทึกรูปหลักฐานอย่างเดียวได้)
              </div>
            ) : (
              <div className="max-h-52 overflow-y-auto rounded-2xl border border-slate-200 divide-y divide-slate-100 bg-slate-50/60">
                {visibleTxs.map((t) => {
                  const checked = selectedIds.includes(t.id);
                  const cat = catMap.get(t.categoryId);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => toggleTx(t.id)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-left transition-colors ${
                        checked ? 'bg-sky-50/90' : 'bg-white active:bg-slate-50'
                      }`}
                    >
                      {checked ? (
                        <CheckSquare className="h-4 w-4 shrink-0 text-sky-700" />
                      ) : (
                        <Square className="h-4 w-4 shrink-0 text-slate-300" />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="truncate text-xs font-bold text-slate-800">
                          {cat?.icon} {t.title}
                        </div>
                        <div className="text-[10px] text-slate-500 flex items-center gap-1.5">
                          <span>{formatThaiDate(t.date)}</span>
                          {t.slipImageId && (
                            <span className="inline-flex items-center gap-0.5 text-sky-700 font-semibold">
                              <Paperclip className="h-2.5 w-2.5" /> มีสลิป
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="text-xs font-extrabold text-slate-800 shrink-0">
                        {formatBaht(t.amount)}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Note */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">
              หมายเหตุเพิ่มเติม (ถ้ามี)
            </label>
            <input
              type="text"
              placeholder="เช่น ส่งบิลตัวจริงครบ 5 ใบ พร้อมเงินทอน"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-slate-100 bg-white px-5 py-3.5 safe-bottom space-y-2">
          {selectedIds.length > 0 && (
            <div className="flex items-center justify-between text-xs text-slate-600 px-1">
              <span>เลือกส่ง {selectedIds.length} รายการ</span>
              <span>
                ยอดบิลจ่ายจริงรวม:{' '}
                <strong className="text-sky-800">{formatBaht(selectedTotalExpense)}</strong>
              </span>
            </div>
          )}
          <button
            type="button"
            disabled={saving || compressing}
            onClick={handleSubmit}
            className="w-full flex items-center justify-center gap-1.5 rounded-2xl bg-sky-700 py-3.5 text-sm font-bold text-white shadow-md shadow-sky-700/25 active:bg-sky-800 disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            บันทึกหลักฐานการส่งเอกสาร
          </button>
        </div>
      </div>
    </div>
  );
};
