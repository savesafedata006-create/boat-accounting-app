import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  FileSpreadsheet,
  Printer,
  Share2,
} from 'lucide-react';
import { Boat, Category, SlipImage, Transaction } from '../types';
import { dbGetAllSlips } from '../db';
import {
  computeSummary,
  exportTransactionsCSV,
  formatBaht,
  formatNumber,
  formatThaiDate,
  formatThaiDateFull,
  generateLineReportText,
  getTodayISO,
  getTypeLabel,
  isInternalStaffTransfer,
} from '../utils/format';

interface ReportViewProps {
  transactions: Transaction[];
  categories: Category[];
  boats: Boat[];
  selectedBoatId: string;
  onViewSlip: (tx: Transaction) => void;
}

type DatePreset = 'all' | 'this_month' | 'last_month' | 'custom';

export const ReportView: React.FC<ReportViewProps> = ({
  transactions,
  categories,
  boats,
  selectedBoatId,
  onViewSlip,
}) => {
  const [preset, setPreset] = useState<DatePreset>('all');
  const [startDate, setStartDate] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
  });
  const [endDate, setEndDate] = useState(() => getTodayISO());
  const [catFilter, setCatFilter] = useState<string>('all');
  const [copied, setCopied] = useState(false);
  const [slipsMap, setSlipsMap] = useState<Map<string, string>>(new Map());
  const [includeSlipsInPrint, setIncludeSlipsInPrint] = useState(true);
  const [hideInternalStaff, setHideInternalStaff] = useState(true);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const boatMap = useMemo(() => new Map(boats.map((b) => [b.id, b])), [boats]);

  // Compute effective date bounds
  const { effStart, effEnd, dateRangeLabel } = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    if (preset === 'this_month') {
      const s = `${y}-${String(m + 1).padStart(2, '0')}-01`;
      const lastDay = new Date(y, m + 1, 0).getDate();
      const e = `${y}-${String(m + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      return { effStart: s, effEnd: e, dateRangeLabel: `${formatThaiDateFull(s)} - ${formatThaiDateFull(e)}` };
    }
    if (preset === 'last_month') {
      const pm = new Date(y, m - 1, 1);
      const py = pm.getFullYear();
      const pMonth = pm.getMonth();
      const s = `${py}-${String(pMonth + 1).padStart(2, '0')}-01`;
      const lastDay = new Date(py, pMonth + 1, 0).getDate();
      const e = `${py}-${String(pMonth + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      return { effStart: s, effEnd: e, dateRangeLabel: `${formatThaiDateFull(s)} - ${formatThaiDateFull(e)}` };
    }
    if (preset === 'custom') {
      return {
        effStart: startDate,
        effEnd: endDate,
        dateRangeLabel: `${formatThaiDateFull(startDate)} - ${formatThaiDateFull(endDate)}`,
      };
    }
    return { effStart: '', effEnd: '', dateRangeLabel: 'ทั้งหมด' };
  }, [preset, startDate, endDate]);

  const filtered = useMemo(() => {
    return transactions
      .filter((t) => {
        if (selectedBoatId !== 'all' && t.boatId !== selectedBoatId) return false;
        if (catFilter !== 'all' && t.categoryId !== catFilter) return false;
        if (effStart && t.date < effStart) return false;
        if (effEnd && t.date > effEnd) return false;
        return true;
      })
      .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);
  }, [transactions, selectedBoatId, catFilter, effStart, effEnd]);

  const summary = useMemo(() => computeSummary(filtered), [filtered]);
  const displayRows = useMemo(
    () => (hideInternalStaff ? filtered.filter((t) => !isInternalStaffTransfer(t.type)) : filtered),
    [filtered, hideInternalStaff]
  );

  // Load slip images for printable PDF report
  useEffect(() => {
    dbGetAllSlips().then((all: SlipImage[]) => {
      setSlipsMap(new Map(all.map((s) => [s.id, s.dataUrl])));
    });
  }, [transactions]);

  const boatLabel =
    selectedBoatId === 'all'
      ? boats.length === 1
        ? boats[0].name
        : 'เรือทุกลำ'
      : boatMap.get(selectedBoatId)?.name || 'เรือลำหลัก';

  const catLabel =
    catFilter === 'all' ? 'ทุกหมวดหมู่' : catMap.get(catFilter)?.name || 'หมวดหมู่';

  const handleCopyLine = async () => {
    const text = generateLineReportText(
      filtered,
      categories,
      boats,
      dateRangeLabel,
      `${boatLabel}${catFilter !== 'all' ? ` - ${catLabel}` : ''}`,
      hideInternalStaff
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      alert('ไม่สามารถคัดลอกได้อัตโนมัติ กรุณาลองอีกครั้ง');
    }
  };

  const handleNativeShare = async () => {
    const text = generateLineReportText(
      filtered,
      categories,
      boats,
      dateRangeLabel,
      `${boatLabel}${catFilter !== 'all' ? ` - ${catLabel}` : ''}`,
      hideInternalStaff
    );
    if (navigator.share) {
      try {
        await navigator.share({
          title: `สรุปบัญชีเรือ (${dateRangeLabel})`,
          text,
        });
      } catch {
        // user canceled share
      }
    } else {
      handleCopyLine();
    }
  };

  const handleExportCSV = () => {
    exportTransactionsCSV(filtered, categories, boats, `บัญชีเรือ-${catLabel}`, hideInternalStaff);
  };

  const handlePrintPDF = () => {
    window.print();
  };

  const txsWithSlips = displayRows.filter((t) => t.slipImageId && slipsMap.has(t.slipImageId));

  return (
    <div className="space-y-4 pb-24">
      {/* Controls (hidden when printing) */}
      <div className="no-print space-y-3">
        {/* Date Presets */}
        <div className="rounded-2xl bg-white p-4 shadow-xs border border-slate-100 space-y-3">
          <div className="text-xs font-bold text-slate-600">เลือกช่วงวันที่เคลียร์บัญชี</div>
          <div className="grid grid-cols-4 gap-1.5">
            {[
              { id: 'all', label: 'ทั้งหมด' },
              { id: 'this_month', label: 'เดือนนี้' },
              { id: 'last_month', label: 'เดือนก่อน' },
              { id: 'custom', label: 'กำหนดเอง' },
            ].map((p) => (
              <button
                key={p.id}
                onClick={() => setPreset(p.id as DatePreset)}
                className={`rounded-xl py-2 text-xs font-bold transition-colors ${
                  preset === p.id
                    ? 'bg-sky-700 text-white'
                    : 'bg-slate-100 text-slate-700 active:bg-slate-200'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {preset === 'custom' && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  ตั้งแต่วันที่
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  ถึงวันที่
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                />
              </div>
            </div>
          )}

          {/* Category Filter */}
          <div>
            <div className="text-xs font-bold text-slate-600 mb-1.5">
              กรองหมวดหมู่ (เช่น เลือกเฉพาะค่าน้ำมันเพื่อส่งบิลน้ำมัน)
            </div>
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <button
                onClick={() => setCatFilter('all')}
                className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold ${
                  catFilter === 'all'
                    ? 'bg-sky-700 text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                ทุกหมวดหมู่
              </button>
              {categories.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setCatFilter(c.id)}
                  className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold ${
                    catFilter === c.id
                      ? 'bg-sky-700 text-white'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {c.icon} {c.name}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            onClick={handleCopyLine}
            className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3.5 text-xs font-bold text-white shadow-sm active:bg-emerald-700"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? 'คัดลอกแล้ว! วางใน LINE ได้เลย' : 'คัดลอกสรุปส่ง LINE'}
          </button>

          <button
            onClick={handleNativeShare}
            className="flex items-center justify-center gap-2 rounded-2xl bg-sky-700 py-3.5 text-xs font-bold text-white shadow-sm active:bg-sky-800"
          >
            <Share2 className="h-4 w-4" />
            แชร์สรุปยอด
          </button>

          <button
            onClick={handleExportCSV}
            className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-3 text-xs font-bold text-slate-800 shadow-xs active:bg-slate-50"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
            ส่งออก Excel (.csv)
          </button>

          <button
            onClick={handlePrintPDF}
            className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-3 text-xs font-bold text-slate-800 shadow-xs active:bg-slate-50"
          >
            <Printer className="h-4 w-4 text-sky-700" />
            พิมพ์ / บันทึก PDF
          </button>
        </div>

        <div className="space-y-1.5 px-1">
          <label className="flex items-center gap-2 text-xs text-slate-700 font-medium">
            <input
              type="checkbox"
              checked={hideInternalStaff}
              onChange={(e) => setHideInternalStaff(e.target.checked)}
              className="h-4 w-4 rounded accent-sky-700"
            />
            ซ่อนรายการโอนภายใน (ผม ↔ น้องพนักงาน) ในใบส่งบัญชีบริษัท
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={includeSlipsInPrint}
              onChange={(e) => setIncludeSlipsInPrint(e.target.checked)}
              className="h-4 w-4 rounded accent-sky-700"
            />
            แนบรูปสลิปทั้งหมดท้ายเอกสารเมื่อกด "พิมพ์ / บันทึก PDF" ({txsWithSlips.length} รูป)
          </label>
        </div>
      </div>

      {/* Slip Audit Warning */}
      {summary.missingSlipCount > 0 && (
        <div className="no-print flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            ช่วงนี้มี <strong>{summary.missingSlipCount} รายการ</strong> ที่ยังไม่มีรูปสลิปแนบ
          </span>
        </div>
      )}

      {/* Printable Report Sheet */}
      <div className="rounded-3xl bg-white p-5 shadow-xs border border-slate-100 space-y-4">
        <div className="border-b border-slate-200 pb-3">
          <div className="text-base font-extrabold text-slate-900">
            ใบสรุปเคลียร์บัญชีเรือ ({boatLabel})
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            ช่วงวันที่: {dateRangeLabel} • หมวด: {catLabel} • ทั้งหมด {filtered.length} รายการ
          </div>
        </div>

        {/* Summary Numbers */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl bg-emerald-50 p-3">
            <div className="text-[11px] font-semibold text-emerald-800">บริษัทโอนมาทั้งหมด</div>
            <div className="mt-0.5 text-lg font-extrabold text-emerald-700">
              {formatBaht(summary.totalIn)}
            </div>
          </div>
          <div className="rounded-2xl bg-rose-50 p-3">
            <div className="text-[11px] font-semibold text-rose-800">จ่ายจริงตามบิลทั้งหมด</div>
            <div className="mt-0.5 text-lg font-extrabold text-rose-700">
              {formatBaht(summary.totalExpense)}
            </div>
          </div>
          <div className="rounded-2xl bg-sky-50 p-3">
            <div className="text-[11px] font-semibold text-sky-800">โอนคืนบริษัทแล้ว</div>
            <div className="mt-0.5 text-lg font-extrabold text-sky-700">
              {formatBaht(summary.totalReturned)}
            </div>
          </div>
          <div
            className={`rounded-2xl p-3 ${
              summary.netBalance > 0
                ? 'bg-amber-100'
                : summary.netBalance < 0
                  ? 'bg-rose-100'
                  : 'bg-emerald-100'
            }`}
          >
            <div className="text-[11px] font-bold text-slate-800">
              {summary.netBalance > 0
                ? 'เงินคงค้าง (รอคืนบริษัท)'
                : summary.netBalance < 0
                  ? 'สำรองจ่ายเกิน (รอเบิกคืน)'
                  : 'สถานะยอดเคลียร์'}
            </div>
            <div className="mt-0.5 text-lg font-extrabold text-slate-900">
              {summary.netBalance === 0 ? 'ครบ ฿0' : formatBaht(Math.abs(summary.netBalance))}
            </div>
          </div>
        </div>

        {/* Ledger Table */}
        {displayRows.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            ไม่มีรายการในช่วงวันที่ที่เลือก
          </div>
        ) : (
          <div className="overflow-x-auto -mx-2 px-2">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b-2 border-slate-200 text-slate-500">
                  <th className="py-2 pr-2 font-bold">วันที่</th>
                  <th className="py-2 pr-2 font-bold">รายการ</th>
                  <th className="py-2 pr-2 text-right font-bold">รับโอน</th>
                  <th className="py-2 text-right font-bold">จ่าย/คืน</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayRows.map((t) => {
                  const cat = catMap.get(t.categoryId);
                  return (
                    <tr key={t.id} className="align-top">
                      <td className="py-2.5 pr-2 whitespace-nowrap text-slate-600">
                        {formatThaiDate(t.date)}
                      </td>
                      <td className="py-2.5 pr-2">
                        <div className="font-bold text-slate-900">{t.title}</div>
                        <div className="text-[10px] text-slate-500">
                          {cat?.icon} {cat?.name} • {getTypeLabel(t.type)}
                          {t.note ? ` • ${t.note}` : ''}
                        </div>
                        {t.slipImageId && (
                          <button
                            type="button"
                            onClick={() => onViewSlip(t)}
                            className="no-print mt-0.5 text-[10px] font-bold text-sky-700 underline"
                          >
                            ดูรูปสลิป
                          </button>
                        )}
                      </td>
                      <td className="py-2.5 pr-2 text-right whitespace-nowrap font-bold text-emerald-700">
                        {t.type === 'transfer_in' ? formatNumber(t.amount) : '-'}
                      </td>
                      <td
                        className={`py-2.5 text-right whitespace-nowrap font-bold ${
                          t.type === 'return_change' ? 'text-sky-700' : 'text-rose-600'
                        }`}
                      >
                        {t.type !== 'transfer_in' ? formatNumber(t.amount) : '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Attached Slips Gallery (shown in print when checked, or previewed below) */}
        {includeSlipsInPrint && txsWithSlips.length > 0 && (
          <div className="pt-4 border-t border-slate-200">
            <h4 className="text-xs font-extrabold text-slate-800 mb-3">
              เอกสารแนบ / รูปสลิปประกอบบัญชี ({txsWithSlips.length} รายการ)
            </h4>
            <div className="grid grid-cols-2 gap-3">
              {txsWithSlips.map((t) => (
                <div
                  key={t.id}
                  onClick={() => onViewSlip(t)}
                  className="print-break-avoid rounded-xl border border-slate-200 p-2 bg-slate-50 cursor-pointer"
                >
                  <img
                    src={slipsMap.get(t.slipImageId!)}
                    alt={t.title}
                    className="h-44 w-full rounded-lg object-contain bg-white"
                  />
                  <div className="mt-1.5 text-[10px] font-bold text-slate-800 truncate">
                    {formatThaiDate(t.date)} — {t.title}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {getTypeLabel(t.type)} {formatBaht(t.amount)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
