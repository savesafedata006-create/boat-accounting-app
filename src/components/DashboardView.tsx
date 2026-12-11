import React from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Paperclip,
  RotateCcw,
  ScanText,
  Send,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { Boat, Category, Transaction, TransactionType } from '../types';
import { computeSummary, formatBaht, formatThaiDate, getTypeLabel } from '../utils/format';

interface DashboardViewProps {
  transactions: Transaction[];
  categories: Category[];
  boats: Boat[];
  selectedBoatId: string;
  onSelectBoat: (boatId: string) => void;
  onQuickAdd: (type: TransactionType) => void;
  onQuickScanBill: () => void;
  onEditTransaction: (tx: Transaction) => void;
  onViewSlip: (tx: Transaction) => void;
  onGoToHistory: () => void;
  onGoToReport: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  transactions,
  categories,
  boats,
  selectedBoatId,
  onSelectBoat,
  onQuickAdd,
  onQuickScanBill,
  onEditTransaction,
  onViewSlip,
  onGoToHistory,
  onGoToReport,
}) => {
  const filteredTxs =
    selectedBoatId === 'all'
      ? transactions
      : transactions.filter((t) => t.boatId === selectedBoatId);

  const summary = computeSummary(filteredTxs);
  const catMap = new Map(categories.map((c) => [c.id, c]));

  const categoryStats = categories
    .map((cat) => {
      const txs = filteredTxs.filter((t) => t.categoryId === cat.id);
      const s = computeSummary(txs);
      return { cat, count: txs.length, ...s };
    })
    .filter((item) => item.count > 0 || !item.cat.isArchived);

  const recentTxs = filteredTxs.slice(0, 6);

  return (
    <div className="space-y-4 pb-24">
      {/* Boat filter pills (when more than 1 boat) */}
      {boats.length > 1 && (
        <div className="flex gap-2 overflow-x-auto no-scrollbar pt-1">
          <button
            onClick={() => onSelectBoat('all')}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
              selectedBoatId === 'all'
                ? 'bg-sky-800 text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200'
            }`}
          >
            🚤 เรือทุกลำ
          </button>
          {boats.map((b) => (
            <button
              key={b.id}
              onClick={() => onSelectBoat(b.id)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                selectedBoatId === b.id
                  ? 'bg-sky-800 text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200'
              }`}
            >
              {b.name}
            </button>
          ))}
        </div>
      )}

      {/* Hero Net Balance Card */}
      <div className="rounded-3xl bg-gradient-to-br from-sky-900 via-sky-800 to-cyan-900 p-5 text-white shadow-lg shadow-sky-950/20">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sky-200 text-xs font-medium">
            <Wallet className="h-4 w-4" />
            <span>
              {summary.netBalance > 0
                ? 'ยอดคงค้างรวม (รอคืนบริษัท)'
                : summary.netBalance < 0
                  ? 'สำรองจ่ายเกิน (รอเบิกคืนบริษัท)'
                  : 'ยอดเงินทดรองคงค้างบริษัท'}
            </span>
          </div>
          <button
            onClick={onGoToReport}
            className="rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold text-white active:bg-white/25"
          >
            สรุปส่งบริษัท →
          </button>
        </div>

        <div className="mt-2 flex items-baseline gap-2">
          <span
            className={`text-4xl font-extrabold tracking-tight ${
              summary.netBalance < 0 ? 'text-amber-300' : 'text-white'
            }`}
          >
            {formatBaht(Math.abs(summary.netBalance))}
          </span>
          {summary.netBalance === 0 && filteredTxs.length > 0 && (
            <span className="rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-xs font-semibold text-emerald-200">
              เคลียร์ครบแล้ว
            </span>
          )}
        </div>

        {/* 2-Wallet Split: Cash with Me vs Cash with Staff */}
        <div className="mt-3.5 grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-white/12 px-3 py-2.5 backdrop-blur-xs">
            <div className="text-[11px] text-sky-200">💼 เก็บไว้ที่ผม (รอคืนบริษัท)</div>
            <div className="mt-0.5 text-base font-extrabold text-white">
              {formatBaht(summary.myCashBalance)}
            </div>
          </div>
          <div className="rounded-2xl bg-amber-400/18 px-3 py-2.5 backdrop-blur-xs border border-amber-300/25">
            <div className="text-[11px] text-amber-200">👷 ค้างอยู่ที่น้องพนักงาน</div>
            <div className="mt-0.5 text-base font-extrabold text-amber-200">
              {formatBaht(summary.staffCashBalance)}
            </div>
          </div>
        </div>

        {/* 3 Mini Stats */}
        <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-2xl bg-black/15 p-2.5">
          <div>
            <div className="text-[10px] text-sky-200">บริษัทโอนมา</div>
            <div className="mt-0.5 text-xs font-bold text-emerald-300 truncate">
              +{formatBaht(summary.totalIn)}
            </div>
          </div>
          <div className="border-l border-white/15 pl-2.5">
            <div className="text-[10px] text-sky-200">จ่ายจริงตามบิล</div>
            <div className="mt-0.5 text-xs font-bold text-rose-200 truncate">
              -{formatBaht(summary.totalExpense)}
            </div>
          </div>
          <div className="border-l border-white/15 pl-2.5">
            <div className="text-[10px] text-sky-200">โอนคืนบริษัทแล้ว</div>
            <div className="mt-0.5 text-xs font-bold text-sky-100 truncate">
              {formatBaht(summary.totalReturned)}
            </div>
          </div>
        </div>
      </div>

      {/* Quick Action Buttons (5 actions in 2 clean rows) */}
      <div className="space-y-2">
        <div className="grid grid-cols-3 gap-2">
          <button
            onClick={() => onQuickAdd('transfer_in')}
            className="flex flex-col items-center gap-1.5 rounded-2xl bg-white p-3 shadow-xs border border-slate-100 active:scale-[0.98] transition-transform"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <ArrowDownLeft className="h-5 w-5" />
            </div>
            <span className="text-[11px] font-bold text-slate-800">รับโอนบริษัท</span>
          </button>

          <button
            onClick={() => onQuickAdd('expense')}
            className="flex flex-col items-center gap-1.5 rounded-2xl bg-white p-3 shadow-xs border border-slate-100 active:scale-[0.98] transition-transform"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
              <ArrowUpRight className="h-5 w-5" />
            </div>
            <span className="text-[11px] font-bold text-slate-800">ลงบิลจ่ายจริง</span>
          </button>

          <button
            onClick={() => onQuickAdd('return_change')}
            className="flex flex-col items-center gap-1.5 rounded-2xl bg-white p-3 shadow-xs border border-slate-100 active:scale-[0.98] transition-transform"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
              <RotateCcw className="h-5 w-5" />
            </div>
            <span className="text-[11px] font-bold text-slate-800">โอนคืนบริษัท</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => onQuickAdd('give_staff')}
            className="flex items-center justify-center gap-2 rounded-2xl bg-amber-50 px-3 py-2.5 border border-amber-200 active:scale-[0.98] transition-transform"
          >
            <Send className="h-4 w-4 text-amber-700" />
            <span className="text-xs font-bold text-amber-900">โอนให้น้องพนักงาน</span>
          </button>

          <button
            onClick={() => onQuickAdd('staff_return')}
            className="flex items-center justify-center gap-2 rounded-2xl bg-teal-50 px-3 py-2.5 border border-teal-200 active:scale-[0.98] transition-transform"
          >
            <UserCheck className="h-4 w-4 text-teal-700" />
            <span className="text-xs font-bold text-teal-900">น้องโอนเงินทอนคืนผม</span>
          </button>
        </div>

        <button
          onClick={onQuickScanBill}
          className="w-full flex items-center justify-center gap-2 rounded-2xl bg-sky-700 px-4 py-3 text-xs font-extrabold text-white shadow-sm shadow-sky-800/20 active:bg-sky-800"
        >
          <ScanText className="h-4 w-4" />
          สแกนอ่านบิล / สลิปอัตโนมัติ (ออฟไลน์)
        </button>
      </div>

      {/* Staff Balance Tracking Card (shown whenever staff transfers exist) */}
      {summary.staffBreakdown.length > 0 && (
        <div className="rounded-2xl bg-white p-4 shadow-xs border border-amber-200/80 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-extrabold text-amber-900">
              <Users className="h-4 w-4 text-amber-600" />
              <span>ติดตามยอดเงินทอนกับน้องพนักงาน</span>
            </div>
            <span className="text-[11px] text-slate-500">โอนให้ / บิลจริง / คืนแล้ว</span>
          </div>
          <div className="divide-y divide-slate-100">
            {summary.staffBreakdown.map((st) => (
              <div key={st.staffName} className="flex items-center justify-between py-2 first:pt-0 last:pb-0">
                <div>
                  <div className="text-xs font-bold text-slate-900">👷 {st.staffName}</div>
                  <div className="text-[11px] text-slate-500">
                    โอน {formatBaht(st.given)} • จ่าย {formatBaht(st.spent)} • คืน {formatBaht(st.returned)}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[10px] text-slate-500">
                    {st.balance > 0 ? 'ค้างคืนผม' : st.balance < 0 ? 'น้องสำรองเกิน' : 'เคลียร์แล้ว'}
                  </div>
                  <div
                    className={`text-sm font-extrabold ${
                      st.balance > 0
                        ? 'text-amber-700'
                        : st.balance < 0
                          ? 'text-rose-600'
                          : 'text-emerald-600'
                    }`}
                  >
                    {st.balance === 0 ? '✓ ฿0' : formatBaht(Math.abs(st.balance))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Missing Slips Warning */}
      {summary.missingSlipCount > 0 && (
        <button
          onClick={onGoToHistory}
          className="w-full flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-left active:bg-amber-100"
        >
          <AlertCircle className="h-5 w-5 shrink-0 text-amber-600" />
          <div className="flex-1 min-w-0">
            <div className="text-xs font-bold text-amber-900">
              มี {summary.missingSlipCount} รายการที่ยังไม่ได้แนบรูปสลิป
            </div>
            <div className="text-[11px] text-amber-700">
              แตะเพื่อตรวจสอบและแนบสลิปก่อนส่งบัญชีคืนบริษัท
            </div>
          </div>
        </button>
      )}

      {/* Category Breakdown Cards */}
      <div>
        <div className="flex items-center justify-between mb-2 px-1">
          <h3 className="text-sm font-bold text-slate-800">สรุปแยกตามหมวดหมู่</h3>
          <span className="text-xs text-slate-500">โอนมา / จ่ายจริง / เงินทอน</span>
        </div>
        <div className="space-y-2.5">
          {categoryStats.map((item) => (
            <div
              key={item.cat.id}
              className="rounded-2xl bg-white p-3.5 shadow-xs border border-slate-100"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-lg"
                    style={{ backgroundColor: `${item.cat.color}18` }}
                  >
                    {item.cat.icon}
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-slate-900 truncate">
                      {item.cat.name}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {item.count} รายการ
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[11px] text-slate-500">
                    {item.netBalance > 0
                      ? 'ค้างคืนบริษัท'
                      : item.netBalance < 0
                        ? 'จ่ายเกิน'
                        : 'คงเหลือ'}
                  </div>
                  <div
                    className={`text-sm font-extrabold ${
                      item.netBalance > 0
                        ? 'text-emerald-700'
                        : item.netBalance < 0
                          ? 'text-rose-600'
                          : 'text-slate-600'
                    }`}
                  >
                    {formatBaht(Math.abs(item.netBalance))}
                  </div>
                </div>
              </div>

              {item.count > 0 && (
                <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-100 pt-2 text-[11px] text-slate-600">
                  <span>
                    บริษัทโอน: <strong className="text-emerald-700">{formatBaht(item.totalIn)}</strong>
                  </span>
                  <span>
                    จ่ายจริง: <strong className="text-rose-600">{formatBaht(item.totalExpense)}</strong>
                  </span>
                  {item.totalReturned > 0 && (
                    <span>
                      คืนบริษัท: <strong className="text-sky-700">{formatBaht(item.totalReturned)}</strong>
                    </span>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Recent Transactions */}
      <div>
        <div className="flex items-center justify-between mb-2 px-1">
          <h3 className="text-sm font-bold text-slate-800">รายการล่าสุด</h3>
          {filteredTxs.length > 0 && (
            <button
              onClick={onGoToHistory}
              className="text-xs font-semibold text-sky-700 active:opacity-70"
            >
              ดูทั้งหมด ({filteredTxs.length}) →
            </button>
          )}
        </div>

        {recentTxs.length === 0 ? (
          <div className="rounded-2xl bg-white p-8 text-center border border-dashed border-slate-200">
            <div className="text-3xl mb-2">🚤</div>
            <div className="text-sm font-bold text-slate-700">ยังไม่มีรายการบันทึก</div>
            <div className="mt-1 text-xs text-slate-500">
              เริ่มจากกด "รับโอนบริษัท" → "โอนให้น้องพนักงาน" → "ลงบิลจ่ายจริง" → "น้องโอนเงินทอนคืนผม" ได้เลยครับ
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {recentTxs.map((tx) => {
              const cat = catMap.get(tx.categoryId);
              const colorClass =
                tx.type === 'transfer_in'
                  ? 'text-emerald-700'
                  : tx.type === 'give_staff'
                    ? 'text-amber-700'
                    : tx.type === 'staff_return'
                      ? 'text-teal-700'
                      : tx.type === 'return_change'
                        ? 'text-sky-700'
                        : 'text-rose-600';
              const sign = tx.type === 'transfer_in' || tx.type === 'staff_return' ? '+' : '-';

              return (
                <div
                  key={tx.id}
                  onClick={() => onEditTransaction(tx)}
                  className="flex items-center gap-3 rounded-2xl bg-white p-3.5 shadow-xs border border-slate-100 active:bg-slate-50 cursor-pointer"
                >
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg"
                    style={{ backgroundColor: `${cat?.color || '#64748b'}18` }}
                  >
                    {cat?.icon || '🧾'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="truncate text-sm font-bold text-slate-900">
                      {tx.title}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                      <span>{formatThaiDate(tx.date)}</span>
                      <span>•</span>
                      <span className={`font-semibold ${colorClass}`}>
                        {getTypeLabel(tx.type)}
                      </span>
                      {tx.staffName && (
                        <>
                          <span>•</span>
                          <span>👷 {tx.staffName}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {tx.slipImageId && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onViewSlip(tx);
                        }}
                        className="rounded-lg bg-sky-50 p-1.5 text-sky-700 active:bg-sky-100"
                        title="ดูรูปสลิป"
                      >
                        <Paperclip className="h-4 w-4" />
                      </button>
                    )}
                    <div className={`text-sm font-extrabold ${colorClass}`}>
                      {sign}
                      {formatBaht(tx.amount)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
