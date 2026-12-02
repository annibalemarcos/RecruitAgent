import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, Loader2, Mail, XCircle } from 'lucide-react';

type GmailStatus = { configured: boolean; connected: boolean; redirectUri: string };

export const GmailConnectionPanel: React.FC<{ onStatusChange?: (connected: boolean) => void }> = ({ onStatusChange }) => {
  const [status, setStatus] = useState<GmailStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const refresh = useCallback(async () => {
    try {
      const response = await fetch('/api/gmail/status');
      const data = await response.json() as GmailStatus;
      if (!response.ok) throw new Error('Falha ao consultar o Gmail.');
      setStatus(data);
      onStatusChange?.(data.connected);
      return data;
    } catch {
      setStatus(null);
      onStatusChange?.(false);
      return null;
    }
  }, [onStatusChange]);

  useEffect(() => {
    const handleConfigChange = () => { void refresh(); };
    void refresh();
    window.addEventListener('recruitagent:gmail-config-updated', handleConfigChange);
    return () => window.removeEventListener('recruitagent:gmail-config-updated', handleConfigChange);
  }, [refresh]);

  const connect = () => {
    if (!status?.configured) {
      setMessage('Preencha o Client ID e o Client Secret em Configurações → Gmail OAuth.');
      return;
    }
    setMessage('');
    const popup = window.open('/api/gmail/connect', 'recruitagent-gmail-oauth', 'popup,width=560,height=720');
    if (!popup) {
      setMessage('O navegador bloqueou a janela de autorização. Permita pop-ups e tente novamente.');
      return;
    }
    setBusy(true);
    const timer = window.setInterval(() => {
      void refresh().then((next) => {
        if (next?.connected) {
          window.clearInterval(timer);
          setBusy(false);
          setMessage('Gmail conectado. Você pode revisar os emails no app e confirmar o envio direto.');
          try { popup.close(); } catch {}
        }
      });
      if (popup.closed) {
        window.clearInterval(timer);
        setBusy(false);
      }
    }, 1500);
  };

  const disconnect = async () => {
    setBusy(true);
    try {
      const response = await fetch('/api/gmail/disconnect', { method: 'POST' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Falha ao desconectar.');
      setMessage('Conta Gmail desconectada deste computador.');
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Falha ao desconectar o Gmail.');
    } finally {
      setBusy(false);
    }
  };

  return <section className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-700 bg-slate-900/80 px-4 py-3">
    <div className="flex min-w-0 items-start gap-3">
      <Mail className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
      <div className="min-w-0">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
          {status?.connected ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : status ? <XCircle className="h-4 w-4 text-amber-400" /> : null}
          Gmail {status?.connected ? 'conectado' : 'não conectado'}
        </div>
        <p className="mt-1 text-xs text-slate-400">
          {status?.connected ? 'O app envia os emails pela API do Gmail após sua confirmação; o PDF do idioma selecionado vai anexado.' : status?.configured ? 'Conecte sua conta para revisar e enviar emails pelo app com currículo em PDF.' : 'Configure as credenciais em Configurações → Gmail OAuth.'}
        </p>
        {message && <p role="status" className="mt-1 text-xs text-blue-300">{message}</p>}
        {status && !status.configured && <p className="mt-1 break-all font-mono text-[10px] text-slate-500">Retorno OAuth: {status.redirectUri}</p>}
      </div>
    </div>
    <div className="flex gap-2">
      {status?.connected ? <button type="button" onClick={() => void disconnect()} disabled={busy} className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50">Desconectar</button> : <button type="button" onClick={connect} disabled={busy || !status} className="inline-flex items-center gap-2 rounded-lg bg-red-600/20 px-3 py-2 text-xs font-semibold text-red-200 border border-red-500/30 hover:bg-red-600/30 disabled:opacity-50">{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ExternalLink className="h-3.5 w-3.5" />}Conectar Gmail</button>}
    </div>
  </section>;
};

