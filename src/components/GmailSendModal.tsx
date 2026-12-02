import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Mail, Send, X } from 'lucide-react';

export interface GmailSendItem {
  key: string;
  to: string;
  subject: string;
  language: 'pt' | 'en';
  resumeLabel: string;
  payload: Record<string, unknown>;
}

type LogEntry = { key: string; to: string; status: 'waiting' | 'sending' | 'sent' | 'failed'; message: string };

export const GmailSendModal: React.FC<{
  items: GmailSendItem[];
  onClose: () => void;
  onSend: (item: GmailSendItem) => Promise<void>;
  onResult?: (item: GmailSendItem, status: 'sent' | 'failed', message: string) => void;
}> = ({ items, onClose, onSend, onResult }) => {
  const [confirmed, setConfirmed] = useState(false);
  const [started, setStarted] = useState(false);
  const [finished, setFinished] = useState(false);
  const [logs, setLogs] = useState<LogEntry[]>(items.map((item) => ({ key: item.key, to: item.to, status: 'waiting', message: 'Aguardando confirmação' })));
  const [currentIndex, setCurrentIndex] = useState(-1);
  const sentCount = logs.filter((log) => log.status === 'sent').length;
  const failedCount = logs.filter((log) => log.status === 'failed').length;

  const sendAll = async () => {
    if (started || !confirmed) return;
    setStarted(true);
    for (let index = 0; index < items.length; index++) {
      const item = items[index];
      setCurrentIndex(index);
      setLogs((current) => current.map((log) => log.key === item.key ? { ...log, status: 'sending', message: 'Enviando pela API do Gmail…' } : log));
      try {
        await onSend(item);
        setLogs((current) => current.map((log) => log.key === item.key ? { ...log, status: 'sent', message: 'Enviado' } : log));
        onResult?.(item, 'sent', 'Enviado');
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Falha no envio.';
        setLogs((current) => current.map((log) => log.key === item.key ? { ...log, status: 'failed', message } : log));
        onResult?.(item, 'failed', message);
      }
    }
    setCurrentIndex(-1);
    setFinished(true);
  };

  return <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-3 sm:p-6" role="presentation">
    <section role="dialog" aria-modal="true" aria-labelledby="gmail-send-title" className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-950 shadow-2xl">
      <header className="flex items-start justify-between gap-3 border-b border-slate-800 p-4 sm:p-5">
        <div className="flex items-start gap-3"><span className="rounded-lg bg-red-500/10 p-2 text-red-300"><Mail className="h-5 w-5" /></span><div><h2 id="gmail-send-title" className="text-base font-bold text-white">{started ? 'Andamento do envio' : `Revisar envio · ${items.length} email${items.length === 1 ? '' : 's'}`}</h2><p className="mt-1 text-xs text-slate-400">{started ? `${sentCount + failedCount} de ${items.length} processados` : 'Confirme os destinatários, idioma e PDF antes do envio.'}</p></div></div>
        <button type="button" disabled={started && !finished} onClick={onClose} aria-label="Fechar" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"><X className="h-4 w-4" /></button>
      </header>

      {!started && <div className="border-b border-slate-800 bg-amber-500/5 px-4 py-3 text-xs leading-5 text-amber-200 sm:px-5">Ao confirmar, o app enviará cada email diretamente pela sua conta Gmail. O envio não pode ser desfeito.</div>}

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4 sm:p-5">
        {logs.map((log, index) => {
          const item = items[index];
          const icon = log.status === 'sent' ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : log.status === 'failed' ? <AlertCircle className="h-4 w-4 text-rose-400" /> : log.status === 'sending' ? <Loader2 className="h-4 w-4 animate-spin text-blue-300" /> : <Mail className="h-4 w-4 text-slate-500" />;
          return <article key={log.key} className={`rounded-lg border p-3 ${log.status === 'sent' ? 'border-emerald-800/60 bg-emerald-950/20' : log.status === 'failed' ? 'border-rose-800/60 bg-rose-950/20' : log.status === 'sending' ? 'border-blue-700/60 bg-blue-950/20' : 'border-slate-800 bg-slate-900/60'}`}>
            <div className="flex min-w-0 items-start gap-2.5">{icon}<div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-1"><p className="break-all text-xs font-semibold text-slate-100">{log.to}</p><span className="shrink-0 text-[10px] text-slate-500">{item.language === 'en' ? 'EN' : 'PT-BR'} · {index + 1}/{items.length}</span></div><p className="mt-1 truncate text-[11px] text-slate-300" title={item.subject}>{item.subject}</p><p className="mt-1 truncate text-[10px] text-slate-500" title={item.resumeLabel}>PDF: {item.resumeLabel}</p><p role={log.status === 'failed' ? 'alert' : 'status'} className={`mt-1 break-words text-[11px] ${log.status === 'sent' ? 'text-emerald-300' : log.status === 'failed' ? 'text-rose-300' : 'text-slate-400'}`}>{log.message}</p></div></div>
          </article>;
        })}
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 bg-slate-950 p-4 sm:px-5">
        {started ? <p className="text-xs text-slate-300">{finished ? <><span className="text-emerald-300">{sentCount} enviado(s)</span>{failedCount > 0 && <> · <span className="text-rose-300">{failedCount} falha(s)</span></>}</> : `Enviando ${currentIndex + 1} de ${items.length}…`}</p> : <label className="flex cursor-pointer items-start gap-2 text-xs text-slate-300"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} className="mt-0.5 h-4 w-4 accent-red-500" /><span>Revisei os destinatários e confirmo o envio direto desses emails.</span></label>}
        <div className="ml-auto flex gap-2"><button type="button" disabled={started && !finished} onClick={onClose} className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 disabled:opacity-40">{finished ? 'Fechar' : 'Cancelar'}</button>{!started && <button type="button" disabled={!confirmed} onClick={() => void sendAll()} className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-40"><Send className="h-3.5 w-3.5" />Confirmar e enviar {items.length}</button>}</div>
      </footer>
    </section>
  </div>;
};
