import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileCheck2,
  FileText,
  Home,
  ListOrdered,
  Plus,
  Settings,
} from 'lucide-react';
import {
  Boat,
  Category,
  SubmissionRecord,
  Transaction,
  TransactionType,
} from './types';
import {
  dbDeleteSlip,
  dbDeleteSubmission,
  dbDeleteTransaction,
  dbSaveBoat,
  dbSaveCategory,
  dbSaveSlip,
  dbSaveSubmission,
  dbSaveTransaction,
  initializeDatabase,
} from './db';
import { DashboardView } from './components/DashboardView';
import { HistoryView } from './components/HistoryView';
import { SubmissionsView } from './components/SubmissionsView';
import { ReportView } from './components/ReportView';
import { SettingsView } from './components/SettingsView';
import { TransactionModal } from './components/TransactionModal';
import { SubmissionModal } from './components/SubmissionModal';
import { LightboxImageItem, SlipLightbox } from './components/SlipLightbox';
import { formatBaht, formatThaiDateFull, getTodayISO } from './utils/format';

type Tab = 'dashboard' | 'history' | 'submissions' | 'report' | 'settings';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function App() {
  const [tab, setTab] = useState<Tab>('dashboard');
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [boats, setBoats] = useState<Boat[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionRecord[]>([]);
  const [selectedBoatId, setSelectedBoatId] = useState<string>('all');
  const [loading, setLoading] = useState(true);

  // Transaction Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalInitialType, setModalInitialType] = useState<TransactionType>('expense');
  const [modalAutoScan, setModalAutoScan] = useState(false);
  const [lastUsedDate, setLastUsedDate] = useState<string>(getTodayISO());
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  // Submission Modal state
  const [subModalOpen, setSubModalOpen] = useState(false);
  const [editingSub, setEditingSub] = useState<SubmissionRecord | null>(null);

  // Lightbox state
  const [lightboxItem, setLightboxItem] = useState<LightboxImageItem | null>(null);

  // Toast feedback
  const [toast, setToast] = useState<string | null>(null);

  // PWA install prompt
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2400);
  };

  const loadData = useCallback(async () => {
    const data = await initializeDatabase();
    setTransactions(data.transactions);
    setCategories(data.categories);
    setBoats(data.boats);
    setSubmissions(data.submissions);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, [loadData]);

  const submittedTxIds = useMemo(() => {
    const set = new Set<string>();
    for (const sub of submissions) {
      for (const id of sub.transactionIds) {
        set.add(id);
      }
    }
    return set;
  }, [submissions]);

  const handleInstallPWA = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const res = await installPrompt.userChoice;
    if (res.outcome === 'accepted') {
      setInstallPrompt(null);
      showToast('กำลังติดตั้งแอพลงเครื่อง...');
    }
  };

  const openAddModal = (type: TransactionType = 'expense') => {
    setEditingTx(null);
    setModalInitialType(type);
    setModalAutoScan(false);
    setModalOpen(true);
  };

  const openQuickScanModal = () => {
    setEditingTx(null);
    setModalInitialType('expense');
    setModalAutoScan(true);
    setModalOpen(true);
  };

  const openEditModal = (tx: Transaction) => {
    setEditingTx(tx);
    setModalAutoScan(false);
    setModalOpen(true);
  };

  const openTxSlip = (tx: Transaction) => {
    if (!tx.slipImageId) return;
    setLightboxItem({
      imageId: tx.slipImageId,
      title: tx.title || 'สลิปแนบ',
      subtitle: `${formatThaiDateFull(tx.date)} • ${formatBaht(tx.amount)}`,
      downloadName: `slip-${tx.date}-${tx.amount}`,
    });
  };

  const openProofImage = (imageId: string, title: string, subtitle: string) => {
    setLightboxItem({
      imageId,
      title,
      subtitle,
      downloadName: `proof-${getTodayISO()}`,
    });
  };

  const handleSaveTransaction = async (
    txData: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>,
    slipDataUrl: string | null | undefined,
    existingId?: string,
    keepOpenForNext?: boolean
  ) => {
    const now = Date.now();
    let slipImageId = txData.slipImageId;

    if (slipDataUrl !== undefined) {
      if (slipDataUrl === null) {
        if (slipImageId) {
          await dbDeleteSlip(slipImageId);
        }
        slipImageId = undefined;
      } else {
        const newSlipId = slipImageId || `slip-${now}-${Math.random().toString(36).slice(2, 7)}`;
        await dbSaveSlip({
          id: newSlipId,
          dataUrl: slipDataUrl,
          createdAt: now,
        });
        slipImageId = newSlipId;
      }
    }

    const existing = existingId ? transactions.find((t) => t.id === existingId) : undefined;
    const savedTx: Transaction = {
      ...txData,
      slipImageId,
      id: existingId || `tx-${now}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    await dbSaveTransaction(savedTx);
    setLastUsedDate(savedTx.date);
    await loadData();

    if (keepOpenForNext) {
      showToast('บันทึกแล้ว! กรอกรายการถัดไปได้เลย');
    } else {
      setModalOpen(false);
      setEditingTx(null);
      showToast(existingId ? 'บันทึกการแก้ไขเรียบร้อย' : 'บันทึกรายการเรียบร้อย');
    }
  };

  const handleDeleteTransaction = async (tx: Transaction) => {
    await dbDeleteTransaction(tx);
    await loadData();
    showToast('ลบรายการเรียบร้อย');
  };

  const handleSaveSubmission = async (
    data: Omit<SubmissionRecord, 'id' | 'createdAt'>,
    proofDataUrl: string | null | undefined,
    existingId?: string
  ) => {
    const now = Date.now();
    let proofImageId = data.proofImageId;

    if (proofDataUrl !== undefined) {
      if (proofDataUrl === null) {
        if (proofImageId) {
          await dbDeleteSlip(proofImageId);
        }
        proofImageId = undefined;
      } else {
        const newId = proofImageId || `proof-${now}-${Math.random().toString(36).slice(2, 7)}`;
        await dbSaveSlip({
          id: newId,
          dataUrl: proofDataUrl,
          createdAt: now,
        });
        proofImageId = newId;
      }
    }

    const existing = existingId ? submissions.find((s) => s.id === existingId) : undefined;
    const saved: SubmissionRecord = {
      ...data,
      proofImageId,
      id: existingId || `sub-${now}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: existing?.createdAt || now,
    };

    await dbSaveSubmission(saved);
    await loadData();
    setEditingSub(null);
    showToast(existingId ? 'แก้ไขหลักฐานการส่งบิลแล้ว' : 'บันทึกหลักฐานการส่งบิลเรียบร้อย');
  };

  const handleDeleteSubmission = async (sub: SubmissionRecord) => {
    await dbDeleteSubmission(sub);
    await loadData();
    showToast('ลบประวัติการส่งเอกสารแล้ว');
  };

  const handleSaveCategory = async (cat: Category) => {
    await dbSaveCategory(cat);
    await loadData();
  };

  const handleSaveBoat = async (boat: Boat) => {
    await dbSaveBoat(boat);
    await loadData();
  };

  const pageTitles: Record<Tab, string> = {
    dashboard: 'บัญชีเรือ',
    history: 'รายการทั้งหมด',
    submissions: 'ส่งเอกสารบิล (หลักฐาน)',
    report: 'สรุปยอดส่งบัญชี',
    settings: 'ตั้งค่า & หมวดหมู่',
  };

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-100 text-sky-800">
        <div className="text-center">
          <div className="text-4xl mb-2">🚤</div>
          <div className="text-sm font-bold">กำลังโหลดบัญชีเรือ...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-slate-100 text-slate-900">
      {/* Top App Bar */}
      <header className="sticky top-0 z-30 bg-sky-900 text-white shadow-sm no-print safe-top">
        <div className="mx-auto flex max-w-lg items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="text-xl">🚤</span>
            <div>
              <h1 className="text-base font-extrabold leading-tight">{pageTitles[tab]}</h1>
              <p className="text-[11px] text-sky-200 leading-tight">
                {boats.length === 1
                  ? boats[0].name
                  : selectedBoatId === 'all'
                    ? `เรือทั้งหมด (${boats.length} ลำ)`
                    : boats.find((b) => b.id === selectedBoatId)?.name}
              </p>
            </div>
          </div>

          <button
            onClick={() => openAddModal('expense')}
            className="flex items-center gap-1 rounded-full bg-emerald-500 px-3.5 py-2 text-xs font-extrabold text-white shadow-sm active:bg-emerald-600"
          >
            <Plus className="h-4 w-4" />
            บันทึก
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-lg px-4 pt-4">
        {tab === 'dashboard' && (
          <DashboardView
            transactions={transactions}
            categories={categories}
            boats={boats}
            selectedBoatId={selectedBoatId}
            onSelectBoat={setSelectedBoatId}
            onQuickAdd={openAddModal}
            onQuickScanBill={openQuickScanModal}
            onEditTransaction={openEditModal}
            onViewSlip={openTxSlip}
            onGoToHistory={() => setTab('history')}
            onGoToReport={() => setTab('report')}
          />
        )}

        {tab === 'history' && (
          <HistoryView
            transactions={transactions}
            categories={categories}
            boats={boats}
            selectedBoatId={selectedBoatId}
            submittedTxIds={submittedTxIds}
            onEditTransaction={openEditModal}
            onViewSlip={openTxSlip}
          />
        )}

        {tab === 'submissions' && (
          <SubmissionsView
            submissions={submissions}
            transactions={transactions}
            categories={categories}
            submittedTxIds={submittedTxIds}
            onAddSubmission={() => {
              setEditingSub(null);
              setSubModalOpen(true);
            }}
            onEditSubmission={(sub) => {
              setEditingSub(sub);
              setSubModalOpen(true);
            }}
            onViewProofImage={openProofImage}
            onViewTxSlip={openTxSlip}
          />
        )}

        {tab === 'report' && (
          <ReportView
            transactions={transactions}
            categories={categories}
            boats={boats}
            selectedBoatId={selectedBoatId}
            onViewSlip={openTxSlip}
          />
        )}

        {tab === 'settings' && (
          <SettingsView
            categories={categories}
            boats={boats}
            canInstallPWA={Boolean(installPrompt)}
            onInstallPWA={handleInstallPWA}
            onSaveCategory={handleSaveCategory}
            onSaveBoat={handleSaveBoat}
            onReloadAll={loadData}
          />
        )}
      </main>

      {/* Android-style 5-Tab Bottom Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md no-print safe-bottom">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {[
            { id: 'dashboard', label: 'ภาพรวม', icon: Home },
            { id: 'history', label: 'รายการ', icon: ListOrdered },
            { id: 'submissions', label: 'ส่งบิล', icon: FileCheck2 },
            { id: 'report', label: 'สรุปยอด', icon: FileText },
            { id: 'settings', label: 'ตั้งค่า', icon: Settings },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as Tab)}
                className={`flex flex-col items-center justify-center gap-0.5 py-2.5 text-[10px] font-bold transition-colors ${
                  active ? 'text-sky-800' : 'text-slate-400 active:text-slate-600'
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? 'stroke-[2.5]' : 'stroke-[2]'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-lg no-print whitespace-nowrap">
          {toast}
        </div>
      )}

      {/* Add / Edit Transaction Modal */}
      <TransactionModal
        isOpen={modalOpen}
        editingTransaction={editingTx}
        categories={categories}
        boats={boats}
        knownStaffNames={Array.from(
          new Set(transactions.map((t) => t.staffName).filter((n): n is string => Boolean(n)))
        )}
        defaultBoatId={selectedBoatId === 'all' ? boats[0]?.id || 'boat-main' : selectedBoatId}
        initialType={modalInitialType}
        initialDate={lastUsedDate}
        autoScanOnUpload={modalAutoScan}
        onClose={() => {
          setModalOpen(false);
          setEditingTx(null);
        }}
        onSave={handleSaveTransaction}
        onDelete={handleDeleteTransaction}
        onQuickAddCategory={handleSaveCategory}
      />

      {/* Add / Edit Document Submission Modal */}
      <SubmissionModal
        isOpen={subModalOpen}
        editingSubmission={editingSub}
        transactions={transactions}
        categories={categories}
        submittedTxIds={submittedTxIds}
        onClose={() => {
          setSubModalOpen(false);
          setEditingSub(null);
        }}
        onSave={handleSaveSubmission}
        onDelete={handleDeleteSubmission}
      />

      {/* Full-Screen Slip / Proof Image Viewer */}
      <SlipLightbox item={lightboxItem} onClose={() => setLightboxItem(null)} />
    </div>
  );
}

export default App;
