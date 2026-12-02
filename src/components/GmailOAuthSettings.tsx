import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Download, Key, Loader2, Trash2, Upload } from 'lucide-react';

type ConfigState = { configured: boolean; source: 'settings' | 'environment' | 'missing'; clientId: string; redirectUri: string };
type ResumeSlot = 'en-1' | 'en-2' | 'pt-1' | 'pt-2';
type ResumeState = { slot: ResumeSlot; language: 'pt' | 'en'; configured: boolean; filename: string; size?: number };
const DEFAULT_REDIRECT_URI = 'http://localhost:3000/api/gmail/oauth/callback';

export const GmailOAuthSettings: React.FC = () => {
  const [config, setConfig] = useState<ConfigState | null>(null);
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [redirectUri, setRedirectUri] = useState(DEFAULT_REDIRECT_URI);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [resumes, setResumes] = useState<ResumeState[]>([]);
  const [resumeDefaults, setResumeDefaults] = useState<{ pt?: ResumeSlot; en?: ResumeSlot }>({});
  const [resumeBusy, setResumeBusy] = useState<ResumeSlot | null>(null);
  const [resumeMessage, setResumeMessage] = useState('');
  const [resumeError, setResumeError] = useState('');
  const resumeInputs = useRef<Partial<Record<ResumeSlot, HTMLInputElement | null>>>({});
  const jsonInput = useRef<HTMLInputElement>(null);

  const loadResumes = async () => {
    try {
      const response = await fetch('/api/gmail/resumes');
      const data = await response.json();
      if (response.ok) { setResumes(data.resumes || []); setResumeDefaults(data.defaults || {}); }
    } catch { /* Keep the credential settings available if resume status cannot load. */ }
  };

  const load = async () => {
    try {
      const response = await fetch('/api/gmail/config');
      const data = await response.json() as ConfigState & { error?: string };
      if (!response.ok) throw new Error(data.error || 'Falha ao carregar as credenciais.');
      setConfig(data);
      setClientId(data.clientId || '');
      setRedirectUri(data.redirectUri || DEFAULT_REDIRECT_URI);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Falha ao carregar as credenciais.');
    }
  };

  useEffect(() => { void load(); void loadResumes(); }, []);

  const uploadResume = async (slot: ResumeSlot, file?: File) => {
    if (!file) return;
    const language = slot.slice(0, 2) as 'pt' | 'en';
    setResumeBusy(slot); setResumeError(''); setResumeMessage('');
    try {
      if (file.size > 18 * 1024 * 1024) throw new Error('O PDF deve ter no máximo 18 MB.');
      if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) throw new Error('Selecione um arquivo PDF.');
      const response = await fetch(`/api/gmail/resumes/${slot}?filename=${encodeURIComponent(file.name)}`, { method: 'PUT', headers: { 'Content-Type': 'application/pdf' }, body: file });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Não foi possível salvar o PDF.');
      setResumeMessage(`Currículo ${file.name} salvo nas configurações.`);
      await loadResumes();
    } catch (uploadError) {
      setResumeError(uploadError instanceof Error ? uploadError.message : 'Não foi possível salvar o PDF.');
    } finally {
      setResumeBusy(null);
      if (resumeInputs.current[slot]) resumeInputs.current[slot]!.value = '';
    }
  };

  const removeResume = async (slot: ResumeSlot) => {
    setResumeBusy(slot); setResumeError(''); setResumeMessage('');
    try {
      const response = await fetch(`/api/gmail/resumes/${slot}`, { method: 'DELETE' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Não foi possível remover o PDF.');
      setResumeMessage(`Currículo ${slot} removido das configurações.`);
      await loadResumes();
    } catch (removeError) {
      setResumeError(removeError instanceof Error ? removeError.message : 'Não foi possível remover o PDF.');
    } finally { setResumeBusy(null); }
  };

  const setDefaultResume = async (language: 'pt' | 'en', slot: ResumeSlot, checked: boolean) => {
    setResumeError(''); setResumeMessage('');
    try {
      const response = await fetch('/api/gmail/resume-defaults', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ language, slot: checked ? slot : null }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Não foi possível salvar o padrão.');
      setResumeDefaults(data.defaults || {});
      setResumeMessage(checked ? `${resumes.find((resume) => resume.slot === slot)?.filename || slot} definido como padrão para emails ${language === 'pt' ? 'PT-BR' : 'em inglês'}.` : `Padrão removido para emails ${language === 'pt' ? 'PT-BR' : 'em inglês'}.`);
    } catch (defaultError) { setResumeError(defaultError instanceof Error ? defaultError.message : 'Não foi possível salvar o padrão.'); }
  };

  const importJson = async (file?: File) => {
    if (!file) return;
    setError(''); setMessage('');
    try {
      if (file.size > 1024 * 1024) throw new Error('O JSON de credenciais deve ter até 1 MB.');
      const json = JSON.parse(await file.text());
      const credentials = json?.web || json?.installed || json;
      const importedClientId = typeof credentials?.client_id === 'string' ? credentials.client_id.trim() : '';
      const importedClientSecret = typeof credentials?.client_secret === 'string' ? credentials.client_secret.trim() : '';
      if (!importedClientId || !importedClientSecret) throw new Error('O JSON não contém client_id e client_secret. Baixe o arquivo JSON do cliente OAuth no Google Cloud.');
      if (!importedClientId.endsWith('.apps.googleusercontent.com')) throw new Error('O arquivo não parece ser um JSON de cliente OAuth do Google.');
      setClientId(importedClientId);
      setClientSecret(importedClientSecret);
      const redirectUris = Array.isArray(credentials.redirect_uris) ? credentials.redirect_uris : [];
      const matchingRedirect = redirectUris.find((value: unknown) => typeof value === 'string' && value.endsWith('/api/gmail/oauth/callback'));
      if (matchingRedirect) setRedirectUri(matchingRedirect);
      setMessage(matchingRedirect
        ? 'JSON importado. Confira os campos e clique em Salvar credenciais Gmail.'
        : 'JSON importado. Confira a URI de retorno cadastrada no Google Cloud e clique em Salvar credenciais Gmail.');
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : 'Não foi possível ler esse JSON.');
    } finally {
      if (jsonInput.current) jsonInput.current.value = '';
    }
  };

  const exportJson = async () => {
    if (!config?.configured || clientId !== config.clientId || redirectUri !== config.redirectUri || clientSecret) {
      setError('Salve as alterações antes de exportar para garantir que o JSON contenha a configuração atual.');
      return;
    }
    setBusy(true); setError(''); setMessage('');
    try {
      const response = await fetch('/api/gmail/config/export');
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Não foi possível exportar as credenciais.');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = 'recruitagent-gmail-oauth-client.json';
      document.body.appendChild(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage('JSON de credenciais baixado. Ele contém o Client Secret; mantenha o arquivo privado.');
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : 'Não foi possível exportar as credenciais.');
    } finally { setBusy(false); }
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true); setError(''); setMessage('');
    try {
      const response = await fetch('/api/gmail/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientId, clientSecret, redirectUri }),
      });
      const data = await response.json() as ConfigState & { error?: string };
      if (!response.ok) throw new Error(data.error || 'Não foi possível salvar as credenciais.');
      setConfig(data);
      setClientSecret('');
      setMessage('Credenciais salvas neste computador. Você já pode conectar o Gmail.');
      window.dispatchEvent(new Event('recruitagent:gmail-config-updated'));
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Não foi possível salvar as credenciais.');
    } finally { setBusy(false); }
  };

  const clear = async () => {
    if (!window.confirm('Remover as credenciais OAuth salvas e desconectar o Gmail deste computador?')) return;
    setBusy(true); setError(''); setMessage('');
    try {
      const response = await fetch('/api/gmail/config', { method: 'DELETE' });
      const data = await response.json() as ConfigState & { error?: string };
      if (!response.ok) throw new Error(data.error || 'Não foi possível remover as credenciais.');
      setConfig(data); setClientId(data.clientId || ''); setClientSecret(''); setRedirectUri(data.redirectUri || DEFAULT_REDIRECT_URI);
      setMessage('Credenciais salvas removidas.');
      window.dispatchEvent(new Event('recruitagent:gmail-config-updated'));
    } catch (clearError) {
      setError(clearError instanceof Error ? clearError.message : 'Não foi possível remover as credenciais.');
    } finally { setBusy(false); }
  };

  return <section className="my-5 rounded-xl border border-red-500/30 bg-red-500/5 p-4 space-y-3">
    <div className="flex items-center gap-2"><Key className="h-4 w-4 text-red-300" /><h3 className="font-bold text-slate-100">Gmail OAuth</h3>{config?.configured && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-1 text-[10px] font-semibold text-emerald-300"><CheckCircle2 className="h-3 w-3" />Credenciais configuradas</span>}</div>
    <p className="text-[11px] leading-5 text-slate-400">Importe o JSON baixado do Google Cloud ou preencha os campos manualmente. O segredo fica em arquivo privado no computador e não aparece nos JSONs gerais de configuração.</p>
    <div className="rounded-lg border border-slate-700 bg-slate-950/70 p-3 space-y-3">
      <div className="grid gap-3 md:grid-cols-2">
        {(['en', 'pt'] as const).map((language) => <div key={language} className="space-y-2 rounded-lg border border-slate-800 p-2.5">
          <p className="font-semibold text-slate-200">{language === 'pt' ? 'Português (PT-BR)' : 'Inglês (EN)'}</p>
          {([1, 2] as const).map((number) => {
            const slot = `${language}-${number}` as ResumeSlot;
            const resume = resumes.find((item) => item.slot === slot);
            return <div key={slot} className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/60 p-2">
              <input ref={(node) => { resumeInputs.current[slot] = node; }} type="file" accept="application/pdf,.pdf" className="hidden" onChange={(event) => void uploadResume(slot, event.target.files?.[0])} />
              <div className="min-w-32 flex-1"><p className="truncate text-xs text-slate-200" title={resume?.filename || ''}>{resume?.filename || `Currículo ${number}`}</p><p className={`text-[10px] ${resume?.configured ? 'text-emerald-300' : 'text-slate-500'}`}>{resume?.configured ? `${((resume.size || 0) / (1024 * 1024)).toFixed(1)} MB` : 'Vazio'}</p></div>
              {resume?.configured && <label className="flex items-center gap-1 text-[10px] text-slate-300"><input type="checkbox" checked={resumeDefaults[language] === slot} onChange={(event) => void setDefaultResume(language, slot, event.target.checked)} className="h-3.5 w-3.5 accent-blue-500" />Padrão</label>}
              <button type="button" disabled={resumeBusy !== null} onClick={() => resumeInputs.current[slot]?.click()} className="inline-flex items-center gap-1 rounded-lg border border-blue-500/40 bg-blue-600/10 px-2.5 py-1.5 text-[10px] font-semibold text-blue-200 hover:bg-blue-600/20 disabled:opacity-50"><Upload className="h-3 w-3" />{resumeBusy === slot ? 'Salvando…' : resume?.configured ? 'Trocar' : 'Anexar'}</button>
              {resume?.configured && <button type="button" disabled={resumeBusy !== null} onClick={() => void removeResume(slot)} className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2 py-1.5 text-[10px] font-semibold text-slate-300 hover:bg-slate-800 disabled:opacity-50"><Trash2 className="h-3 w-3" />Excluir</button>}
            </div>;
          })}
        </div>)}
      </div>
      <p className="text-[10px] text-slate-500">Marque um currículo padrão por idioma. O padrão será usado quando você não escolher outro PDF no gerador de emails ou em Contatos &amp; Materiais.</p>
      {resumeMessage && <p role="status" className="text-[11px] text-emerald-300">{resumeMessage}</p>}
      {resumeError && <p role="alert" className="text-[11px] text-rose-300">{resumeError}</p>}
    </div>
    <form onSubmit={(event) => void save(event)} className="space-y-3">
      <input ref={jsonInput} type="file" accept=".json,application/json" className="hidden" onChange={(event) => void importJson(event.target.files?.[0])} />
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => jsonInput.current?.click()} className="inline-flex items-center gap-2 rounded-lg border border-blue-500/40 bg-blue-600/10 px-3 py-2 text-xs font-semibold text-blue-200 hover:bg-blue-600/20 disabled:opacity-50"><Upload className="h-3.5 w-3.5" />Importar JSON do Google</button>
        <button type="button" disabled={busy || !config?.configured} onClick={() => void exportJson()} title="Baixa um JSON com o Client Secret configurado" className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50"><Download className="h-3.5 w-3.5" />Exportar credenciais JSON</button>
      </div>
      <label className="block space-y-1 text-xs font-semibold text-slate-300">Client ID
        <input value={clientId} onChange={(event) => setClientId(event.target.value)} required type="text" autoComplete="off" placeholder="...apps.googleusercontent.com" className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-red-400 focus:outline-none" />
      </label>
      <label className="block space-y-1 text-xs font-semibold text-slate-300">Client Secret
        <input value={clientSecret} onChange={(event) => setClientSecret(event.target.value)} required={!config?.configured} type="password" autoComplete="new-password" placeholder={config?.configured ? 'Segredo salvo; deixe vazio para manter' : 'Cole o client_secret do JSON OAuth'} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-red-400 focus:outline-none" />
      </label>
      <label className="block space-y-1 text-xs font-semibold text-slate-300">URI de redirecionamento autorizada
        <input value={redirectUri} onChange={(event) => setRedirectUri(event.target.value)} required type="url" className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-slate-100 focus:border-red-400 focus:outline-none" />
      </label>
      <p className="text-[10px] text-slate-500">Cadastre esta mesma URI no cliente OAuth do Google Cloud: <code>{redirectUri || DEFAULT_REDIRECT_URI}</code>. Para uso local, mantenha <code>http://localhost:3000/api/gmail/oauth/callback</code>; ngrok não é necessário.</p>
      {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
      {message && <p role="status" className="text-xs text-emerald-300">{message}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-red-600/20 px-3 py-2 text-xs font-bold text-red-100 border border-red-500/30 hover:bg-red-600/30 disabled:opacity-50">{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Key className="h-3.5 w-3.5" />}Salvar credenciais Gmail</button>
        {config?.source === 'settings' && <button type="button" onClick={() => void clear()} disabled={busy} className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" />Remover credenciais</button>}
      </div>
    </form>
  </section>;
};

