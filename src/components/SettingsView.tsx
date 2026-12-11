import React, { useRef, useState } from 'react';
import {
  Archive,
  Check,
  Download,
  Plus,
  RotateCcw,
  Ship,
  Smartphone,
  Upload,
} from 'lucide-react';
import {
  BackupData,
  Boat,
  Category,
  CATEGORY_COLORS,
  CATEGORY_ICONS,
} from '../types';
import { exportFullBackup, importFullBackup } from '../db';
import { getTodayISO } from '../utils/format';

interface SettingsViewProps {
  categories: Category[];
  boats: Boat[];
  canInstallPWA: boolean;
  onInstallPWA: () => void;
  onSaveCategory: (cat: Category) => Promise<void>;
  onSaveBoat: (boat: Boat) => Promise<void>;
  onReloadAll: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  categories,
  boats,
  canInstallPWA,
  onInstallPWA,
  onSaveCategory,
  onSaveBoat,
  onReloadAll,
}) => {
  // Add new category state
  const [catName, setCatName] = useState('');
  const [catIcon, setCatIcon] = useState('📦');
  const [catColor, setCatColor] = useState(CATEGORY_COLORS[0]);

  // Add / rename boat state
  const [newBoatName, setNewBoatName] = useState('');
  const [editingBoatId, setEditingBoatId] = useState<string | null>(null);
  const [editingBoatName, setEditingBoatName] = useState('');

  // Backup status
  const [backupMsg, setBackupMsg] = useState('');
  const restoreInputRef = useRef<HTMLInputElement>(null);

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = catName.trim();
    if (!trimmed) return;
    await onSaveCategory({
      id: `cat-${Date.now()}`,
      name: trimmed,
      icon: catIcon,
      color: catColor,
    });
    setCatName('');
  };

  const handleToggleArchive = async (cat: Category) => {
    await onSaveCategory({
      ...cat,
      isArchived: !cat.isArchived,
    });
  };

  const handleAddBoat = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newBoatName.trim();
    if (!trimmed) return;
    await onSaveBoat({
      id: `boat-${Date.now()}`,
      name: trimmed,
    });
    setNewBoatName('');
  };

  const handleSaveBoatRename = async (boat: Boat) => {
    const trimmed = editingBoatName.trim();
    if (!trimmed) return;
    await onSaveBoat({ ...boat, name: trimmed });
    setEditingBoatId(null);
  };

  const handleExportBackup = async () => {
    setBackupMsg('กำลังสร้างไฟล์สำรองข้อมูล...');
    try {
      const data = await exportFullBackup();
      const json = JSON.stringify(data);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `boat-accounting-backup-${getTodayISO()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setBackupMsg(`สำรองข้อมูลสำเร็จ (${data.transactions.length} รายการ, ${data.slips.length} รูปสลิป)`);
    } catch {
      setBackupMsg('เกิดข้อผิดพลาดในการสำรองข้อมูล');
    }
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!confirm('การกู้คืนข้อมูลจะแทนที่ข้อมูลปัจจุบันทั้งหมดในเครื่องนี้ ยืนยันหรือไม่?')) {
      e.target.value = '';
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupData;
      if (!Array.isArray(parsed.transactions)) {
        throw new Error('ไฟล์ไม่ถูกต้อง');
      }
      await importFullBackup(parsed);
      await onReloadAll();
      setBackupMsg(`กู้คืนข้อมูลสำเร็จ (${parsed.transactions.length} รายการ)`);
    } catch {
      setBackupMsg('ไฟล์สำรองข้อมูลไม่ถูกต้อง กรุณาตรวจสอบไฟล์');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-4 pb-24">
      {/* Install on Android Card */}
      <div className="rounded-3xl bg-gradient-to-br from-sky-800 to-cyan-900 p-4 text-white shadow-sm">
        <div className="flex items-start gap-3">
          <div className="rounded-2xl bg-white/15 p-2.5">
            <Smartphone className="h-6 w-6 text-sky-200" />
          </div>
          <div className="flex-1">
            <h3 className="text-sm font-extrabold">ติดตั้งแอพลงเครื่อง Android</h3>
            <p className="mt-1 text-xs text-sky-100 leading-relaxed">
              เปิดผ่าน Chrome บนมือถือ Android แล้วกดจุด 3 จุดมุมขวาบน → เลือก{' '}
              <strong>"ติดตั้งแอป"</strong> หรือ <strong>"เพิ่มลงในหน้าจอหลัก"</strong>{' '}
              เพื่อใช้งานแบบออฟไลน์และถ่ายรูปสลิปได้เหมือนแอพแท้
            </p>
            {canInstallPWA && (
              <button
                onClick={onInstallPWA}
                className="mt-3 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-white shadow-sm active:bg-emerald-600"
              >
                ติดตั้งลงเครื่องทันที
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Category Management (Future-Proof) */}
      <div className="rounded-3xl bg-white p-4 shadow-xs border border-slate-100 space-y-3">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900">
            จัดการหมวดหมู่ (รองรับรายการใหม่ในอนาคต)
          </h3>
          <p className="text-xs text-slate-500">
            เพิ่มหมวดค่าใช้จ่ายใหม่ได้เองตลอดเวลา ไม่ต้องแก้แอพ
          </p>
        </div>

        <form onSubmit={handleAddCategory} className="space-y-2.5 rounded-2xl bg-slate-50 p-3">
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="ชื่อหมวดใหม่ เช่น ค่าเช่าอุปกรณ์, ค่าคนงาน"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium focus:border-sky-600 focus:outline-none"
            />
            <button
              type="submit"
              className="flex items-center gap-1 rounded-xl bg-sky-700 px-3.5 py-2 text-xs font-bold text-white active:bg-sky-800"
            >
              <Plus className="h-4 w-4" />
              เพิ่ม
            </button>
          </div>

          <div className="flex gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            {CATEGORY_ICONS.map((ic) => (
              <button
                key={ic}
                type="button"
                onClick={() => setCatIcon(ic)}
                className={`shrink-0 rounded-lg px-2 py-1 text-base ${
                  catIcon === ic ? 'bg-sky-600 ring-2 ring-sky-300' : 'bg-white'
                }`}
              >
                {ic}
              </button>
            ))}
          </div>

          <div className="flex gap-2 pt-0.5">
            {CATEGORY_COLORS.map((col) => (
              <button
                key={col}
                type="button"
                onClick={() => setCatColor(col)}
                className={`h-6 w-6 rounded-full ${
                  catColor === col ? 'ring-2 ring-offset-2 ring-slate-800' : ''
                }`}
                style={{ backgroundColor: col }}
              />
            ))}
          </div>
        </form>

        <div className="divide-y divide-slate-100">
          {categories.map((cat) => (
            <div key={cat.id} className="flex items-center justify-between py-2.5">
              <div className="flex items-center gap-2.5">
                <div
                  className="flex h-8 w-8 items-center justify-center rounded-xl text-base"
                  style={{ backgroundColor: `${cat.color}18` }}
                >
                  {cat.icon}
                </div>
                <span
                  className={`text-sm font-semibold ${
                    cat.isArchived ? 'text-slate-400 line-through' : 'text-slate-800'
                  }`}
                >
                  {cat.name}
                </span>
              </div>
              <button
                onClick={() => handleToggleArchive(cat)}
                className="flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 active:bg-slate-200"
              >
                {cat.isArchived ? (
                  <>
                    <RotateCcw className="h-3 w-3" /> เปิดใช้
                  </>
                ) : (
                  <>
                    <Archive className="h-3 w-3" /> ซ่อน
                  </>
                )}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Boat Management */}
      <div className="rounded-3xl bg-white p-4 shadow-xs border border-slate-100 space-y-3">
        <div className="flex items-center gap-2">
          <Ship className="h-4 w-4 text-sky-700" />
          <h3 className="text-sm font-extrabold text-slate-900">จัดการชื่อเรือ</h3>
        </div>

        <div className="divide-y divide-slate-100">
          {boats.map((boat) => (
            <div key={boat.id} className="flex items-center justify-between py-2 gap-2">
              {editingBoatId === boat.id ? (
                <div className="flex flex-1 gap-2">
                  <input
                    type="text"
                    value={editingBoatName}
                    onChange={(e) => setEditingBoatName(e.target.value)}
                    className="flex-1 rounded-xl border border-sky-300 px-3 py-1.5 text-xs font-semibold"
                  />
                  <button
                    onClick={() => handleSaveBoatRename(boat)}
                    className="rounded-xl bg-sky-700 px-3 py-1.5 text-xs font-bold text-white"
                  >
                    <Check className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <>
                  <span className="text-sm font-semibold text-slate-800">🚤 {boat.name}</span>
                  <button
                    onClick={() => {
                      setEditingBoatId(boat.id);
                      setEditingBoatName(boat.name);
                    }}
                    className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600"
                  >
                    เปลี่ยนชื่อ
                  </button>
                </>
              )}
            </div>
          ))}
        </div>

        <form onSubmit={handleAddBoat} className="flex gap-2 pt-1">
          <input
            type="text"
            placeholder="เพิ่มเรือลำอื่น (ถ้ามี)"
            value={newBoatName}
            onChange={(e) => setNewBoatName(e.target.value)}
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-sky-600 focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-xl bg-slate-800 px-3.5 py-2 text-xs font-bold text-white active:bg-slate-900"
          >
            + เพิ่มเรือ
          </button>
        </form>
      </div>

      {/* Backup & Restore */}
      <div className="rounded-3xl bg-white p-4 shadow-xs border border-slate-100 space-y-3">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900">สำรองและกู้คืนข้อมูล</h3>
          <p className="text-xs text-slate-500">
            ข้อมูลและรูปสลิปทั้งหมดถูกเก็บไว้ในเครื่องของคุณอย่างปลอดภัย แนะนำให้กดสำรองข้อมูลเก็บไว้เป็นระยะ
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            onClick={handleExportBackup}
            className="flex items-center justify-center gap-1.5 rounded-2xl bg-sky-50 py-3 text-xs font-bold text-sky-800 active:bg-sky-100"
          >
            <Download className="h-4 w-4" />
            สำรองข้อมูล (.json)
          </button>

          <button
            onClick={() => restoreInputRef.current?.click()}
            className="flex items-center justify-center gap-1.5 rounded-2xl bg-slate-100 py-3 text-xs font-bold text-slate-700 active:bg-slate-200"
          >
            <Upload className="h-4 w-4" />
            กู้คืนข้อมูล
          </button>
          <input
            ref={restoreInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportBackup}
            className="hidden"
          />
        </div>

        {backupMsg && (
          <div className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
            {backupMsg}
          </div>
        )}
      </div>
    </div>
  );
};
