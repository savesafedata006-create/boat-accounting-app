import React, { useEffect, useState } from 'react';
import { Download, Loader2, X } from 'lucide-react';
import { dbGetSlip } from '../db';

export interface LightboxImageItem {
  imageId: string;
  title: string;
  subtitle: string;
  downloadName: string;
}

interface SlipLightboxProps {
  item: LightboxImageItem | null;
  onClose: () => void;
}

export const SlipLightbox: React.FC<SlipLightboxProps> = ({ item, onClose }) => {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!item?.imageId) {
      setImageUrl(null);
      return;
    }
    let active = true;
    setLoading(true);
    dbGetSlip(item.imageId)
      .then((slip) => {
        if (active) {
          setImageUrl(slip?.dataUrl || null);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [item]);

  if (!item) return null;

  const handleDownload = () => {
    if (!imageUrl) return;
    const a = document.createElement('a');
    a.href = imageUrl;
    a.download = `${item.downloadName}.jpg`;
    a.click();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/92 backdrop-blur-sm no-print"
      onClick={onClose}
    >
      {/* Top Bar */}
      <div
        className="flex items-center justify-between px-4 py-3 text-white safe-top"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0">
          <div className="truncate font-semibold text-base">{item.title}</div>
          <div className="text-xs text-slate-300">{item.subtitle}</div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {imageUrl && (
            <button
              onClick={handleDownload}
              className="flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-2 text-xs font-medium text-white active:bg-white/25"
            >
              <Download className="h-4 w-4" />
              บันทึกภาพ
            </button>
          )}
          <button
            onClick={onClose}
            className="rounded-full bg-white/15 p-2 text-white active:bg-white/25"
            aria-label="ปิด"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Image Container */}
      <div className="flex-1 flex items-center justify-center p-4 overflow-auto">
        {loading ? (
          <Loader2 className="h-8 w-8 animate-spin text-sky-400" />
        ) : imageUrl ? (
          <img
            src={imageUrl}
            alt={item.title}
            className="max-h-full max-w-full rounded-xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        ) : (
          <div className="text-slate-400 text-sm">ไม่พบรูปภาพ</div>
        )}
      </div>
    </div>
  );
};
