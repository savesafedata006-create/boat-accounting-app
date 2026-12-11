import React, { useMemo, useState } from 'react';
import { Paperclip, Search, SlidersHorizontal, X } from 'lucide-react';
import { Boat, Category, Transaction, TransactionType } from '../types';
import { computeSummary, formatBaht, formatThaiDate, getTypeLabel } from '../utils/format';

interface HistoryViewProps {
  transactions: Transaction[];
  categories: Category[];
  boats: Boat[];
  selectedBoatId: string;
  submittedTxIds: Set<string>;
  onEditTransaction: (tx: Transaction) => void;
  onViewSlip: (tx: Transaction) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  transactions,
  categories,
  boats,
  selectedBoatId,
  submittedTxIds,
  onEditTransaction,
  onViewSlip,
}) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [catFilter, setCatFilter] = useState<string>('all');
  const [slipFilter, setSlipFilter] = useState<'all' | 'has_slip' | 'no_slip'>('all');
  const [showFilters, setShowFilters] = useState(false);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const boatMap = useMemo(() => new Map(boats.map((b) => [b.id, b])), [boats]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (selectedBoatId !== 'all' && t.boatId !== selectedBoatId) return false;
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (catFilter !== 'all' && t.categoryId !== catFilter) return false;
      if (slipFilter === 'has_slip' && !t.slipImageId) return false;
      if (slipFilter === 'no_slip' && t.slipImageId) return false;
      if (q) {
        const catName = catMap.get(t.categoryId)?.name.toLowerCase() || '';
        const match =
          t.title.toLowerCase().includes(q) ||
          t.note.toLowerCase().includes(q) ||
          catName.includes(q) ||
          t.date.includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [transactions, selectedBoatId, typeFilter, catFilter, slipFilter, search, catMap]);

  const summary = useMemo(() => computeSummary(filtered), [filtered]);

  // Group by date
  const groupedByDate = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const t of filtered) {
      const list = map.get(t.date) || [];
      list.push(t);
      map.set(t.date, list);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filtered]);

  const activeFilterCount =
    (typeFilter !== 'all' ? 1 : 0) +
    (catFilter !== 'all' ? 1 : 0) +
    (slipFilter !== 'all' ? 1 : 0);

  return (
    <div className="space-y-3 pb-24">
      {/* Search + Filter Toggle */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="ค้นหารายการ, ร้านค้า, หมายเหตุ..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-9 text-sm text-slate-900 focus:border-sky-600 focus:outline-none"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <button
          onClick={() => setShowFilters((v) => !v)}
          className={`relative flex items-center gap-1.5 rounded-2xl border px-3.5 py-2.5 text-xs font-bold transition-colors ${
            showFilters || activeFilterCount > 0
              ? 'border-sky-700 bg-sky-700 text-white'
              : 'border-slate-200 bg-white text-slate-700'
          }`}
        >
          <SlidersHorizontal className="h-4 w-4" />
          <span>ตัวกรอง</span>
          {activeFilterCount > 0 && (
            <span className="ml-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-white text-[10px] font-extrabold text-sky-800">
              {activeFilterCount}
            </span>
          )}
        </button>
      </div>

      {/* Expandable Filter Panel */}
      {showFilters && (
        <div className="rounded-2xl bg-white p-3.5 shadow-xs border border-slate-100 space-y-3">
          {/* Type */}
          <div>
            <div className="text-[11px] font-bold text-slate-500 mb-1.5">ประเภทรายการ</div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'all', label: 'ทั้งหมด' },
                { id: 'transfer_in', label: 'บริษัทโอนมา' },
                { id: 'give_staff', label: 'โอนให้น้อง' },
                { id: 'expense', label: 'จ่ายจริง' },
                { id: 'staff_return', label: 'น้องคืนทอน' },
                { id: 'return_change', label: 'โอนคืนบริษัท' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setTypeFilter(opt.id as 'all' | TransactionType)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                    typeFilter === opt.id
                      ? 'bg-sky-700 text-white'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Category */}
          <div>
            <div className="text-[11px] font-bold text-slate-500 mb-1.5">หมวดหมู่</div>
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => setCatFilter('all')}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                  catFilter === 'all' ? 'bg-sky-700 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                ทุกหมวด
              </button>
              {categories.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setCatFilter(c.id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                    catFilter === c.id ? 'bg-sky-700 text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {c.icon} {c.name}
                </button>
              ))}
            </div>
          </div>

          {/* Slip Status */}
          <div>
            <div className="text-[11px] font-bold text-slate-500 mb-1.5">สถานะรูปสลิป</div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'all', label: 'ทั้งหมด' },
                { id: 'has_slip', label: '📎 มีสลิปแล้ว' },
                { id: 'no_slip', label: '⚠️ ยังไม่มีสลิป' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setSlipFilter(opt.id as 'all' | 'has_slip' | 'no_slip')}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                    slipFilter === opt.id
                      ? 'bg-sky-700 text-white'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Compact Filtered Summary Bar */}
      <div className="rounded-2xl bg-slate-800 px-3.5 py-2.5 text-white">
        <div className="mb-1.5 text-center text-[10px] font-semibold text-slate-400">
          สรุปผลที่กรองทั้งหมด {filtered.length} รายการ
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div>
            <div className="text-[10px] text-slate-300">รับโอน</div>
            <div className="text-xs font-bold text-emerald-300">{formatBaht(summary.totalIn)}</div>
          </div>
          <div className="border-x border-slate-700">
            <div className="text-[10px] text-slate-300">จ่ายจริง</div>
            <div className="text-xs font-bold text-rose-300">{formatBaht(summary.totalExpense)}</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-300">เงินทอน/คงเหลือ</div>
            <div className="text-xs font-bold text-sky-300">{formatBaht(summary.netBalance)}</div>
          </div>
        </div>
      </div>

      {/* Grouped List */}
      {groupedByDate.length === 0 ? (
        <div className="rounded-2xl bg-white p-10 text-center border border-dashed border-slate-200">
          <div className="text-sm font-bold text-slate-600">ไม่พบรายการที่ตรงกับเงื่อนไข</div>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByDate.map(([dateStr, txs]) => (
            <div key={dateStr}>
              <div className="mb-1.5 px-1 text-xs font-bold text-slate-500">
                {formatThaiDate(dateStr)} ({txs.length} รายการ)
              </div>
              <div className="space-y-2">
                {txs.map((tx) => {
                  const cat = catMap.get(tx.categoryId);
                  const boat = boatMap.get(tx.boatId);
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
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-bold text-slate-900">
                            {tx.title}
                          </span>
                          {submittedTxIds.has(tx.id) && (
                            <span className="shrink-0 rounded-md bg-emerald-100 px-1.5 py-0.5 text-[9px] font-extrabold text-emerald-800">
                              ✓ ส่งบิลแล้ว
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500">
                          <span className={`font-semibold ${colorClass}`}>
                            {getTypeLabel(tx.type)}
                          </span>
                          <span>•</span>
                          <span>{cat?.name || 'ทั่วไป'}</span>
                          {tx.staffName && (
                            <>
                              <span>•</span>
                              <span>👷 {tx.staffName}</span>
                            </>
                          )}
                          {tx.type === 'expense' && tx.paidBy === 'me' && (
                            <>
                              <span>•</span>
                              <span>👤 ผมจ่ายเอง</span>
                            </>
                          )}
                          {boats.length > 1 && boat && (
                            <>
                              <span>•</span>
                              <span>🚤 {boat.name}</span>
                            </>
                          )}
                        </div>
                        {tx.note && (
                          <div className="mt-0.5 truncate text-[11px] text-slate-400">
                            {tx.note}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <div className={`text-sm font-extrabold ${colorClass}`}>
                          {sign}
                          {formatBaht(tx.amount)}
                        </div>
                        {tx.slipImageId ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onViewSlip(tx);
                            }}
                            className="flex items-center gap-1 rounded-md bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-700 active:bg-sky-100"
                          >
                            <Paperclip className="h-3 w-3" />
                            ดูสลิป
                          </button>
                        ) : (
                          <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
                            ไม่มีสลิป
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
