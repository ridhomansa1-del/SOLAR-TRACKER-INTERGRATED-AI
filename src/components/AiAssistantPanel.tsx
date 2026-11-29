import React, { useState } from 'react';
import { Bot, Send, Wrench } from 'lucide-react';
import { TelemetryPacket } from '../lib/trackerLogic';

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  actions?: Array<{
    tool: string;
    args: Record<string, unknown>;
    result: string;
  }>;
  isError?: boolean;
}

interface AiAssistantPanelProps {
  telemetry: TelemetryPacket;
}

const QUICK_PROMPTS = [
  'Analisis daya INA219 dan efisiensi solar tracker saat ini',
  'Cek keseimbangan 4 sensor LDR dan arah matahari dominan',
  'Arahkan servo ke Azimuth 120 dan Rotation 65 derajat',
  'Kembalikan ke mode Auto tracking LDR',
];

export const AiAssistantPanel: React.FC<AiAssistantPanelProps> = ({
  telemetry,
}) => {
  const [messages, setMessages] = useState<AiChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Halo! Saya Asisten AI HelioTrack ESP32. Saya membaca data live dari sensor daya INA219 dan 4 modul cahaya LDR, serta dapat menggerakkan servo Azimuth/Rotation atau mengganti mode Auto/Manual sesuai perintah Anda.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;

    const userMsg: AiChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          telemetry,
          history: nextMessages
            .filter((m) => !m.isError)
            .slice(-6)
            .map((m) => ({ role: m.role, text: m.text })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Error ${res.status}`);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.reply,
          actions: data.executedActions,
        },
      ]);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal terhubung ke layanan AI server.';
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: msg,
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      aria-labelledby="ai-assistant-heading"
      className="flex flex-col rounded-xl border border-slate-800 bg-[#111827] p-4 sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bot className="h-4 w-4 text-amber-400" />
          <h2
            id="ai-assistant-heading"
            className="text-xs font-semibold uppercase tracking-wider text-slate-400"
          >
            Asisten AI &amp; Autopilot ESP32
          </h2>
        </div>
        <span className="font-mono text-xs text-slate-400 tabular-nums">
          Konteks Live: {telemetry.power.toFixed(1)} mW · {telemetry.az}°/{telemetry.rot}°
        </span>
      </div>

      {/* Quick Prompt Buttons */}
      <div className="mb-3 flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={loading}
            onClick={() => sendMessage(prompt)}
            className="min-h-[36px] rounded-lg border border-slate-700 bg-[#090d16] px-3 py-1.5 text-left text-xs text-slate-300 hover:border-amber-500/50 hover:text-amber-200 disabled:opacity-50 transition-colors"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Chat Log */}
      <div
        data-testid="ai-chat-messages"
        className="mb-3 flex max-h-80 min-h-[200px] flex-col gap-3 overflow-y-auto rounded-lg border border-slate-800 bg-[#090d16] p-3"
      >
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col gap-1.5 rounded-lg p-3 text-sm leading-relaxed ${
              msg.role === 'user'
                ? 'ml-6 bg-blue-600/20 border border-blue-500/30 text-slate-100'
                : msg.isError
                  ? 'mr-4 bg-rose-500/10 border border-rose-500/40 text-rose-200'
                  : 'mr-4 bg-slate-900 border border-slate-800 text-slate-200'
            }`}
          >
            <div className="text-[11px] font-medium text-slate-400">
              {msg.role === 'user' ? 'Anda' : msg.isError ? 'Peringatan Sistem' : 'HelioTrack AI'}
            </div>
            <div className="whitespace-pre-wrap">{msg.text}</div>

            {msg.actions && msg.actions.length > 0 && (
              <div className="mt-1 flex flex-col gap-1 border-t border-slate-800 pt-2">
                {msg.actions.map((act, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-1.5 font-mono text-xs text-emerald-400"
                  >
                    <Wrench className="h-3.5 w-3.5 shrink-0" />
                    <span>{act.result}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}

        {loading && (
          <div className="mr-4 rounded-lg border border-slate-800 bg-slate-900 p-3 text-xs text-slate-400">
            Menganalisis telemetri ESP32 &amp; menyusun respons...
          </div>
        )}
      </div>

      {/* Chat Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        className="flex items-center gap-2"
      >
        <label htmlFor="ai-prompt-input" className="sr-only">
          Tanya AI atau beri perintah kontrol servo
        </label>
        <input
          id="ai-prompt-input"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Tanya analisis daya atau ketik perintah servo..."
          className="min-h-[44px] flex-1 rounded-lg border border-slate-700 bg-[#090d16] px-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Kirim pesan ke Asisten AI"
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-4 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
        >
          <Send className="h-4 w-4" />
          <span className="hidden sm:inline">Kirim</span>
        </button>
      </form>
    </section>
  );
};
