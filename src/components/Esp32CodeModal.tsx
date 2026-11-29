import React, { useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import {
  generateHttpBridgeSnippet,
  generateServerRelaySketch,
} from '../lib/esp32SketchGenerator';

interface Esp32CodeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const Esp32CodeModal: React.FC<Esp32CodeModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [tab, setTab] = useState<'ws-relay' | 'http-post'>('ws-relay');
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const host =
    typeof window !== 'undefined' ? window.location.host : 'localhost:3000';
  const isHttps =
    typeof window !== 'undefined' && window.location.protocol === 'https:';

  const codeText =
    tab === 'ws-relay'
      ? generateServerRelaySketch(host, isHttps)
      : generateHttpBridgeSnippet(origin);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codeText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored if blocked
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="esp32-code-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
    >
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col rounded-t-2xl sm:rounded-2xl border border-slate-800 bg-[#111827] text-slate-100">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div>
            <h2 id="esp32-code-title" className="text-base font-semibold">
              Program Firmware ESP32 (.ino)
            </h2>
            <p className="text-xs text-slate-400">
              Pinout identik: Servo Az 13 · Rot 12 · LDR 32/34/35/33 · INA219 SDA 21/SCL 22
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal kode ESP32"
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-5 py-2.5">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTab('ws-relay')}
              className={`min-h-[36px] rounded-md px-3 text-xs font-semibold ${
                tab === 'ws-relay'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              WebSocket Relay Sketch (.ino)
            </button>
            <button
              type="button"
              onClick={() => setTab('http-post')}
              className={`min-h-[36px] rounded-md px-3 text-xs font-semibold ${
                tab === 'http-post'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              HTTP POST Bridge Snippet
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 text-xs font-semibold text-slate-100 hover:bg-slate-800"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span>Tersalin</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Salin Kode</span>
              </>
            )}
          </button>
        </div>

        <div className="overflow-auto p-4 sm:p-5">
          <pre className="rounded-lg border border-slate-800 bg-[#090d16] p-4 font-mono text-xs leading-relaxed text-slate-200 overflow-x-auto">
            <code>{codeText}</code>
          </pre>
        </div>
      </div>
    </div>
  );
};
