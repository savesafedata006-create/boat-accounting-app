import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Edit3,
  FileCheck2,
  Image as ImageIcon,
  Paperclip,
  Plus,
} from 'lucide-react';
import { Category, SubmissionRecord, Transaction } from '../types';
import {
  formatBaht,
  formatNumber,
  formatThaiDate,
  formatThaiDateFull,
  getTypeLabel,
  isInternalStaffTransfer,
} from '../utils/format';

interface SubmissionsViewProps {
  submissions: SubmissionRecord[];
  transactions: Transaction[];
  categories: Category[];
  submittedTxIds: Set<string>;
  onAddSubmission: () => void;
  onEditSubmission: (sub: SubmissionRecord) => void;
  onViewProofImage: (imageId: string, title: string, subtitle: string) => void;
  onViewTxSlip: (tx: Transaction) => void;
}

export const SubmissionsView: React.FC<SubmissionsViewProps> = ({
  submissions,
  transactions,
  categories,
  submittedTxIds,
  onAddSubmission,
  onEditSubmission,
  onViewProofImage,
  onViewTxSlip,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const txMap = useMemo(() => new Map(transactions.map((t) => [t.id, t])), [transactions]);
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const pendingExpenseBills = useMemo(
    () =>
      transactions.filter(
        (t) => !isInternalStaffTransfer(t.type) && t.type === 'expense' && !submittedTxIds.has(t.id)
      ),
    [transactions, submittedTxIds]
  );

  const pendingTotal = pendingExpenseBills.reduce((sum, t) => sum + t.amount, 0);

  const handleCopyHandoff = async (sub: SubmissionRecord) => {
    const linkedTxs = sub.transactionIds
      .map((id) => txMap.get(id))
      .filter((t): t is Transaction => Boolean(t))
      .sort((a, b) => a.date.localeCompare(b.date));

    const expenseSum = linkedTxs
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0);

    const lines = [
      `📦 แจ้งส่งเอกสารบิลให้ฝ่ายบัญชี`,
      `📋 หัวข้อ: ${sub.title}`,
      `📅 วันที่ส่ง: ${formatThaiDateFull(sub.date)}`,
      `🚚 ช่องทาง/ผู้รับ: ${sub.method}`,
      `🧾 จำนวนรายการ: ${linkedTxs.length} รายการ (ยอดบิลจ่ายจริง ${formatBaht(expenseSum)})`,
    ];

    if (linkedTxs.length > 0) {
      lines.push(`────────────────────`);
      for (const t of linkedTxs) {
        const cat = catMap.get(t.categoryId);
        lines.push(
          `• ${formatThaiDate(t.date)} ${cat?.icon || ''} ${t.title}: ${formatNumber(t.amount)} บ.`
        );
      }
    }
    if (sub.note) {
      lines.push(`────────────────────`);
      lines.push(`หมายเหตุ: ${sub.note}`);
    }

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedId(sub.id);
      setTimeout(() => setCopiedId(null), 2200);
    } catch {
      alert('ไม่สามารถคัดลอกได้อัตโนมัติ');
    }
  };

  return (
    <div className="space-y-4 pb-24">
      {/* Summary Header Card */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-3xl bg-amber-50 border border-amber-200 p-4">
          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800">
            <Clock className="h-4 w-4 text-amber-600" />
            บิลรอส่งบัญชี
          </div>
          <div className="mt-1 text-2xl font-extrabold text-amber-950">
            {pendingExpenseBills.length} <span className="text-xs font-bold">ใบ</span>
          </div>
          <div className="text-[11px] font-semibold text-amber-700">
            ยอดรวม {formatBaht(pendingTotal)}
          </div>
        </div>

        <div className="rounded-3xl bg-emerald-50 border border-emerald-200 p-4">
          <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            ส่งเอกสารแล้ว
          </div>
          <div className="mt-1 text-2xl font-extrabold text-emerald-950">
            {submissions.length} <span className="text-xs font-bold">รอบ</span>
          </div>
          <div className="text-[11px] font-semibold text-emerald-700">
            ส่งบิลไปแล้ว {submittedTxIds.size} รายการ
          </div>
        </div>
      </div>

      {/* Primary Add Submission Button */}
      <button
        onClick={onAddSubmission}
        className="w-full flex items-center justify-center gap-2 rounded-2xl bg-sky-800 py-3.5 text-sm font-extrabold text-white shadow-md shadow-sky-900/20 active:bg-sky-900"
      >
        <Plus className="h-5 w-5" />
        บันทึกการส่งเอกสารบิล (เก็บหลักฐาน)
      </button>

      {/* Submission History List */}
      <div>
        <h3 className="text-sm font-bold text-slate-800 mb-2 px-1">
          ประวัติการส่งเอกสารบิลทั้งหมด
        </h3>

        {submissions.length === 0 ? (
          <div className="rounded-3xl bg-white p-8 text-center border border-dashed border-slate-200">
            <FileCheck2 className="mx-auto h-10 w-10 text-slate-300 mb-2" />
            <div className="text-sm font-bold text-slate-700">ยังไม่มีประวัติการส่งเอกสาร</div>
            <div className="mt-1 text-xs text-slate-500 leading-relaxed">
              เมื่อนำบิลน้ำมันหรือบิลค่าใช้จ่ายส่งให้ฝ่ายบัญชี กดปุ่มด้านบนเพื่อบันทึกวันที่ส่ง ชื่อผู้รับ ติ๊กบิลที่ส่ง และถ่ายรูปหลักฐานเก็บไว้กันลืม/กันบิลหายครับ
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {submissions.map((sub) => {
              const linkedTxs = sub.transactionIds
                .map((id) => txMap.get(id))
                .filter((t): t is Transaction => Boolean(t));
              const expenseSum = linkedTxs
                .filter((t) => t.type === 'expense')
                .reduce((s, t) => s + t.amount, 0);
              const isExpanded = expandedId === sub.id;

              return (
                <div
                  key={sub.id}
                  className="rounded-3xl bg-white p-4 shadow-xs border border-slate-100 space-y-3"
                >
                  {/* Top Row */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="inline-flex items-center rounded-lg bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                          ส่งเมื่อ {formatThaiDate(sub.date)}
                        </span>
                        <span className="text-[11px] font-bold text-slate-500">
                          {linkedTxs.length} รายการ
                        </span>
                      </div>
                      <h4 className="mt-1 text-sm font-extrabold text-slate-900 truncate">
                        {sub.title}
                      </h4>
                      <div className="mt-0.5 text-xs text-slate-600">
                        🚚 {sub.method}
                      </div>
                      {sub.note && (
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          หมายเหตุ: {sub.note}
                        </div>
                      )}
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-[10px] text-slate-400">ยอดบิลจ่ายจริง</div>
                      <div className="text-sm font-extrabold text-sky-800">
                        {formatBaht(expenseSum)}
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons Row */}
                  <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
                    {sub.proofImageId && (
                      <button
                        type="button"
                        onClick={() =>
                          onViewProofImage(
                            sub.proofImageId!,
                            `หลักฐานส่งเอกสาร: ${sub.title}`,
                            `ส่งเมื่อ ${formatThaiDateFull(sub.date)} • ${sub.method}`
                          )
                        }
                        className="flex items-center gap-1.5 rounded-xl bg-sky-50 px-3 py-2 text-xs font-bold text-sky-800 active:bg-sky-100"
                      >
                        <ImageIcon className="h-3.5 w-3.5" />
                        ดูรูปหลักฐาน
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleCopyHandoff(sub)}
                      className="flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 active:bg-emerald-100"
                    >
                      {copiedId === sub.id ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedId === sub.id ? 'คัดลอกแล้ว' : 'คัดลอกใบนำส่ง LINE'}
                    </button>

                    <button
                      type="button"
                      onClick={() => onEditSubmission(sub)}
                      className="flex items-center gap-1 rounded-xl bg-slate-100 px-2.5 py-2 text-xs font-bold text-slate-600 active:bg-slate-200 ml-auto"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      แก้ไข
                    </button>
                  </div>

                  {/* Expandable Linked Bills List */}
                  {linkedTxs.length > 0 && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : sub.id)}
                        className="w-full flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs font-bold text-slate-600 active:bg-slate-100"
                      >
                        <span>ดูรายการบิลที่ส่งในชุดนี้ ({linkedTxs.length} รายการ)</span>
                        {isExpanded ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </button>

                      {isExpanded && (
                        <div className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/50">
                          {linkedTxs.map((t) => {
                            const cat = catMap.get(t.categoryId);
                            return (
                              <div
                                key={t.id}
                                className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="font-bold text-slate-800 truncate">
                                    {cat?.icon} {t.title}
                                  </div>
                                  <div className="text-[10px] text-slate-500">
                                    {formatThaiDate(t.date)} • {getTypeLabel(t.type)}
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  {t.slipImageId && (
                                    <button
                                      type="button"
                                      onClick={() => onViewTxSlip(t)}
                                      className="rounded-lg bg-sky-100 p-1 text-sky-700"
                                      title="ดูสลิปบิลนี้"
                                    >
                                      <Paperclip className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                  <span className="font-extrabold text-slate-900">
                                    {formatBaht(t.amount)}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
