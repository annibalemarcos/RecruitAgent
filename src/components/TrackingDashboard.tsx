import React, { useState, useEffect } from 'react';
import {
  Users,
  Building2,
  Mail,
  ExternalLink,
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  FileText,
  Search,
  Filter,
  Download,
  Trash2,
  Edit3,
  Save,
  MessageSquare,
  Sparkles,
  ArrowRight,
  TrendingUp,
  Award,
  XCircle,
  ChevronDown,
  ChevronUp,
  X,
  Copy,
  Check,
} from 'lucide-react';
import { TrackedContactRecord, OutreachStatus, SessionState } from '../types/index.js';
import { rootDomain, sharesOrganizationDomain } from '../utils/domainMatching.js';

interface TrackingDashboardProps {
  session: SessionState | null;
  onNavigateToResults?: () => void;
}

const STATUS_CONFIG: Record<
  OutreachStatus,
  { label: string; bg: string; text: string; border: string; icon: React.FC<{ className?: string }> }
> = {
  contacted: {
    label: 'Contactado / E-mail Enviado',
    bg: 'bg-emerald-500/10',
    text: 'text-emerald-400',
    border: 'border-emerald-500/30',
    icon: CheckCircle2,
  },
  interview: {
    label: 'Entrevista Agendada',
    bg: 'bg-blue-500/10',
    text: 'text-blue-400',
    border: 'border-blue-500/30',
    icon: Calendar,
  },
  offer: {
    label: 'Oferta Recebida',
    bg: 'bg-amber-500/10',
    text: 'text-amber-400',
    border: 'border-amber-500/30',
    icon: Award,
  },
  rejected: {
    label: 'Rejeitado / Sem Retorno',
    bg: 'bg-slate-500/10',
    text: 'text-slate-400',
    border: 'border-slate-500/30',
    icon: XCircle,
  },
  discarded: {
    label: 'Descartado',
    bg: 'bg-rose-500/10',
    text: 'text-rose-400',
    border: 'border-rose-500/30',
    icon: AlertCircle,
  },
  pending: {
    label: 'Pendente / Não Contactado',
    bg: 'bg-slate-800/40',
    text: 'text-slate-400',
    border: 'border-slate-700',
    icon: Clock,
  },
};

export const TrackingDashboard: React.FC<TrackingDashboardProps> = ({
  session,
  onNavigateToResults,
}) => {
  const [contacts, setContacts] = useState<TrackedContactRecord[]>([]);
  const [allTrackedContacts, setAllTrackedContacts] = useState<TrackedContactRecord[]>([]);
  const [sections, setSections] = useState<Pick<SessionState, 'sessionId' | 'name' | 'profile'>[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState(session?.sessionId || 'all');
  const [loading, setLoading] = useState<boolean>(true);
  const [filterStatus, setFilterStatus] = useState<OutreachStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [editingNotesId, setEditingNotesId] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState<string>('');
  const [interviewDateDraft, setInterviewDateDraft] = useState<string>('');
  const [viewingMaterialsContact, setViewingMaterialsContact] = useState<TrackedContactRecord | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [bulkStatus, setBulkStatus] = useState<OutreachStatus | null>(null);
  const [bulkEmailText, setBulkEmailText] = useState('');
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkMessage, setBulkMessage] = useState('');
  const [bulkError, setBulkError] = useState('');
  const [selectedContactIds, setSelectedContactIds] = useState<Set<string>>(new Set());
  const [bulkDeleteBusy, setBulkDeleteBusy] = useState(false);
  const [bulkTargetStatus, setBulkTargetStatus] = useState<OutreachStatus | ''>('');
  const [bulkStatusBusy, setBulkStatusBusy] = useState(false);
  const [bulkActionMessage, setBulkActionMessage] = useState('');

  // Load section/profile choices for the CRM scope selector.
  useEffect(() => {
    fetch('/api/sessions')
      .then((res) => res.ok ? res.json() : null)
      .then((data) => {
        const loaded = data?.sessions || [];
        setSections(loaded);
      })
      .catch((err) => console.error('Error loading CRM sections:', err));
  }, []);

  useEffect(() => {
    setSelectedSessionId(session?.sessionId || 'all');
    setSelectedContactIds(new Set());
  }, [session?.sessionId]);

  // Fetch tracked contacts for the selected section, or across every section.
  const loadTrackedContacts = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/tracking${selectedSessionId !== 'all' ? `?sessionId=${encodeURIComponent(selectedSessionId)}` : ''}`);
      if (res.ok) {
        const data = await res.json();
        setContacts(data.contacts || []);
        if (selectedSessionId === 'all') setAllTrackedContacts(data.contacts || []);
        else {
          const allRes = await fetch('/api/tracking');
          if (allRes.ok) setAllTrackedContacts((await allRes.json()).contacts || []);
        }
      }
    } catch (err) {
      console.error('Error loading tracked contacts:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTrackedContacts();
  }, [selectedSessionId]);

  const handleUpdateStatus = async (id: string, newStatus: OutreachStatus) => {
    try {
      const updates: any = {
        id,
        status: newStatus,
        sessionId: contacts.find((contact) => contact.id === id)?.sessionId,
      };

      if (newStatus === 'contacted') {
        updates.contactedAt = new Date().toISOString();
      } else if (newStatus === 'discarded') {
        updates.discardedAt = new Date().toISOString();
      }

      const res = await fetch('/api/tracking/update-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });

      if (res.ok) {
        const data = await res.json();
        setContacts((prev) =>
          prev.map((c) => (c.id === id ? { ...c, ...data.contact } : c))
        );
        setAllTrackedContacts((prev) => prev.map((c) => c.id === id ? { ...c, ...data.contact } : c));
      }
    } catch (err) {
      console.error('Error updating status:', err);
    }
  };

  const handleSaveNotes = async (id: string) => {
    try {
      const res = await fetch('/api/tracking/update-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          notes: notesDraft,
          interviewAt: interviewDateDraft || undefined,
          sessionId: contacts.find((contact) => contact.id === id)?.sessionId,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setContacts((prev) =>
          prev.map((c) => (c.id === id ? { ...c, ...data.contact } : c))
        );
        setAllTrackedContacts((prev) => prev.map((c) => c.id === id ? { ...c, ...data.contact } : c));
        setEditingNotesId(null);
      }
    } catch (err) {
      console.error('Error saving notes:', err);
    }
  };

  const handleDeleteContact = async (id: string) => {
    if (!window.confirm('Deseja remover este contato do histórico de acompanhamento?')) return;
    try {
      const res = await fetch(`/api/tracking/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setContacts((prev) => prev.filter((c) => c.id !== id));
        setAllTrackedContacts((prev) => prev.filter((c) => c.id !== id));
        setSelectedContactIds((prev) => { const next = new Set(prev); next.delete(id); return next; });
      }
    } catch (err) {
      console.error('Error deleting contact:', err);
    }
  };

  const toggleSelectAllVisible = () => {
    const visibleIds = filteredContacts.map((contact) => contact.id);
    const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedContactIds.has(id));
    setSelectedContactIds((prev) => {
      const next = new Set(prev);
      visibleIds.forEach((id) => allVisibleSelected ? next.delete(id) : next.add(id));
      return next;
    });
  };

  const handleBulkDelete = async () => {
    if (!selectedContactIds.size || bulkDeleteBusy) return;
    const ids = [...selectedContactIds];
    if (!window.confirm(`Excluir permanentemente ${ids.length} contato(s) selecionado(s) do acompanhamento?`)) return;
    setBulkDeleteBusy(true);
    try {
      const res = await fetch('/api/tracking/bulk-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Não foi possível excluir os contatos.');
      const deleted = new Set(ids);
      setContacts((prev) => prev.filter((contact) => !deleted.has(contact.id)));
      setAllTrackedContacts((prev) => prev.filter((contact) => !deleted.has(contact.id)));
      setSelectedContactIds(new Set());
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Não foi possível excluir os contatos.');
    } finally {
      setBulkDeleteBusy(false);
    }
  };

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  // Metrics calculation
  const totalTracked = contacts.length;
  const contactedCount = contacts.filter((c) => c.status === 'contacted').length;
  const interviewCount = contacts.filter((c) => c.status === 'interview').length;
  const offerCount = contacts.filter((c) => c.status === 'offer').length;
  const rejectedCount = contacts.filter((c) => c.status === 'rejected').length;
  const discardedCount = contacts.filter((c) => c.status === 'discarded').length;
  const bulkEmails = [...new Set(bulkEmailText.split(/[\r\n,;\s]+/).map((email) => email.trim().toLowerCase()).filter(Boolean))];
  const validBulkEmails = bulkEmails.filter((email) => /^[^\s@]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email));
  const invalidBulkEmails = bulkEmails.filter((email) => !/^[^\s@]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email));
  const bulkDomains = [...new Set(validBulkEmails.map((email) => rootDomain(email)))];
  const bulkDomainWarnings = bulkDomains.flatMap((domain) => {
    const matching = allTrackedContacts.filter((contact) => {
      return sharesOrganizationDomain(contact.email, contact.site, `contato@${domain}`, `https://${domain}`)
        && ['contacted', 'interview', 'offer', 'rejected', 'discarded'].includes(contact.status);
    });
    return matching.length ? [{ domain, contacts: matching }] : [];
  });

  const openBulkInsert = (status: OutreachStatus) => {
    if (bulkStatus === status) {
      setBulkStatus(null);
      return;
    }
    if (!bulkStatus) {
      setBulkEmailText('');
      setBulkMessage('');
      setBulkError('');
    }
    setBulkStatus(status);
    setBulkMessage('');
    setBulkError('');
  };

  const handleBulkInsert = async () => {
    if (!bulkStatus || !validBulkEmails.length) {
      setBulkError('Cole ao menos um e-mail válido, um por linha.');
      return;
    }
    setBulkSaving(true);
    setBulkError('');
    setBulkMessage('');
    try {
      const res = await fetch('/api/tracking/bulk-manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emails: validBulkEmails, status: bulkStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Não foi possível importar os contatos.');
      setBulkMessage(`${data.inserted} contato(s) inserido(s) e ${data.updated} atualizado(s). Domínios derivados automaticamente.`);
      setBulkEmailText('');
      await loadTrackedContacts();
    } catch (err) {
      setBulkError(err instanceof Error ? err.message : 'Não foi possível importar os contatos.');
    } finally {
      setBulkSaving(false);
    }
  };

  // Filtered contacts
  const filteredContacts = contacts.filter((contact) => {
    if (filterStatus !== 'all' && contact.status !== filterStatus) {
      return false;
    }
    if (searchQuery.trim().length > 0) {
      const q = searchQuery.toLowerCase();
      const matchComp = contact.companyName.toLowerCase().includes(q);
      const matchEmail = contact.email.toLowerCase().includes(q);
      const matchJob = (contact.associatedJobTitle || '').toLowerCase().includes(q);
      const matchNotes = (contact.notes || '').toLowerCase().includes(q);
      const matchReason = (contact.discardReason || '').toLowerCase().includes(q);
      return matchComp || matchEmail || matchJob || matchNotes || matchReason;
    }
    return true;
  });

  const selectedContacts = contacts.filter((contact) => selectedContactIds.has(contact.id));
  const selectedEmails = [...new Set(selectedContacts.map((contact) => contact.email.trim()).filter(Boolean))];
  const selectedDomains = [...new Set(selectedContacts.map((contact) => rootDomain(contact.email)).filter(Boolean))];

  const handleBulkStatusUpdate = async () => {
    if (!bulkTargetStatus || !selectedContactIds.size || bulkStatusBusy) return;
    setBulkStatusBusy(true);
    setBulkActionMessage('');
    try {
      const res = await fetch('/api/tracking/bulk-update-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: [...selectedContactIds], status: bulkTargetStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Nao foi possivel atualizar os status.');
      const updatedById = new Map<string, TrackedContactRecord>((data.updated || []).map((contact: TrackedContactRecord) => [contact.id, contact] as const));
      setContacts((prev) => prev.map((contact) => updatedById.get(contact.id) || contact));
      setAllTrackedContacts((prev) => prev.map((contact) => updatedById.get(contact.id) || contact));
      setBulkActionMessage(`${data.updated?.length || 0} contato(s) movido(s) para ${STATUS_CONFIG[bulkTargetStatus].label}.`);
      setSelectedContactIds(new Set());
      setBulkTargetStatus('');
    } catch (err) {
      setBulkActionMessage(err instanceof Error ? err.message : 'Nao foi possivel atualizar os status.');
    } finally {
      setBulkStatusBusy(false);
    }
  };

  const copySelectedValues = async (kind: 'emails' | 'domains') => {
    const values = kind === 'emails' ? selectedEmails : selectedDomains;
    if (!values.length) return;
    try {
      await navigator.clipboard.writeText(values.join('\n'));
      setBulkActionMessage(`${values.length} ${kind === 'emails' ? 'email(s)' : 'dominio(s)'} copiado(s).`);
    } catch {
      setBulkActionMessage('Nao foi possivel copiar. Verifique a permissao da area de transferencia.');
    }
  };

  // Export to CSV
  const handleExportCsv = () => {
    const headers = [
      'Empresa',
      'Site',
      'E-mail',
      'Status',
      'Vaga',
      'Data Contactado',
      'Data Descarte',
      'Data Entrevista',
      'Motivo Descarte',
      'Anotações / Feedback',
    ];

    const rows = filteredContacts.map((c) => [
      `"${c.companyName}"`,
      `"${c.site}"`,
      `"${c.email}"`,
      `"${c.status}"`,
      `"${c.associatedJobTitle || ''}"`,
      `"${c.contactedAt ? new Date(c.contactedAt).toLocaleString('pt-BR') : ''}"`,
      `"${c.discardedAt ? new Date(c.discardedAt).toLocaleString('pt-BR') : ''}"`,
      `"${c.interviewAt ? new Date(c.interviewAt).toLocaleString('pt-BR') : ''}"`,
      `"${(c.discardReason || '').replace(/"/g, '""')}"`,
      `"${(c.notes || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent = '\uFEFF' + [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `crm_acompanhamento_candidaturas_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const formatDate = (isoDate?: string) => {
    if (!isoDate) return 'Não registrada';
    try {
      const d = new Date(isoDate);
      return d.toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return isoDate;
    }
  };

  const getDaysAgo = (isoDate?: string) => {
    if (!isoDate) return '';
    const diff = Date.now() - new Date(isoDate).getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    if (days === 0) return 'Hoje';
    if (days === 1) return 'Ontem';
    return `Há ${days} dias`;
  };

  return (
    <div className="w-full min-w-0 space-y-6">
      {/* Top Banner & Title */}
      <div className="flex min-w-0 flex-col xl:flex-row xl:items-center justify-between gap-4 bg-slate-900/60 p-3 sm:p-5 rounded-2xl border border-slate-800">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <h2 className="min-w-0 flex flex-wrap items-center gap-2 text-base sm:text-lg font-bold leading-tight text-white">
              <TrendingUp className="w-5 h-5 text-emerald-400" />
              CRM & Acompanhamento de Candidaturas
            </h2>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Gerenciamento persistente de todos os contatos realizados, entrevistas agendadas, retornos e motivos de descarte.
          </p>
        </div>

        <div className="flex max-w-full flex-wrap items-center gap-2 xl:shrink-0">
          {onNavigateToResults && (
            <button
              type="button"
              onClick={onNavigateToResults}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 transition flex items-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5 text-blue-400" />
              <span>Ver Materiais Gerados</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredContacts.length === 0}
            className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 transition flex items-center gap-1.5 shadow-md shadow-emerald-500/20"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar CRM (.CSV)</span>
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3 sm:flex-row sm:items-center">
        <label htmlFor="crm-section-filter" className="text-xs font-semibold text-slate-300">Filtrar por seção / perfil</label>
        <select
          id="crm-section-filter"
          value={selectedSessionId}
          onChange={(event) => setSelectedSessionId(event.target.value)}
          className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none sm:w-auto sm:min-w-80"
        >
          <option value="all">Todos os perfis / seções</option>
          {sections.map((item) => {
            const sectionName = item.name?.trim() || 'Seção sem nome';
            const profileName = item.profile?.name?.trim();
            return <option key={item.sessionId} value={item.sessionId}>{profileName ? `${sectionName} — ${profileName}` : sectionName}</option>;
          })}
        </select>
        <span className="text-[11px] text-slate-500">{selectedSessionId === 'all' ? 'Exibindo acompanhamentos de todas as seções.' : 'Exibindo apenas os acompanhamentos da seção selecionada.'}</span>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6 sm:gap-3">
        {([
          { status: 'pending', title: 'Total Rastreado', count: totalTracked, subtitle: 'Clique para inserir pendentes', tone: 'bg-slate-950/70 border-slate-800 text-slate-300' },
          { status: 'contacted', title: 'Contactados', count: contactedCount, subtitle: 'Clique para inserir', tone: 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300' },
          { status: 'interview', title: 'Entrevistas', count: interviewCount, subtitle: 'Clique para inserir', tone: 'bg-blue-500/10 border-blue-500/25 text-blue-300' },
          { status: 'offer', title: 'Ofertas', count: offerCount, subtitle: 'Clique para inserir', tone: 'bg-amber-500/10 border-amber-500/25 text-amber-300' },
          { status: 'rejected', title: 'Rejeitados', count: rejectedCount, subtitle: 'Clique para inserir', tone: 'bg-slate-500/10 border-slate-500/25 text-slate-300' },
          { status: 'discarded', title: 'Descartados', count: discardedCount, subtitle: 'Clique para inserir', tone: 'bg-rose-500/10 border-rose-500/25 text-rose-300' },
        ] as const).map((card) => <button key={card.status} type="button" onClick={() => openBulkInsert(card.status)} aria-expanded={bulkStatus === card.status} className={`rounded-xl border p-3.5 text-left hover:border-blue-400/60 focus:outline-none focus:ring-2 focus:ring-blue-500/40 ${card.tone}`}>
          <span className="block text-[11px] font-semibold">{card.title}</span>
          <span className="mt-1 block font-mono text-2xl font-bold">{card.count}</span>
          <span className="mt-0.5 block text-[10px] opacity-80">{card.subtitle}</span>
        </button>)}
      </div>

      {bulkStatus && <section className="space-y-3 rounded-xl border border-slate-700 bg-slate-950/80 p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div><h3 className="text-sm font-semibold text-white">Inserir contatos em lote - {STATUS_CONFIG[bulkStatus].label}</h3><p className="mt-1 text-xs text-slate-400">Cole um e-mail por linha. O dominio e preenchido automaticamente e os contatos ficarao visiveis em todos os perfis.</p></div>
          <button type="button" onClick={() => setBulkStatus(null)} aria-label="Fechar insercao em lote" className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"><X className="h-4 w-4" /></button>
        </div>
        <label className="block text-xs font-medium text-slate-300">E-mails
          <textarea value={bulkEmailText} onChange={(event) => { setBulkEmailText(event.target.value); setBulkError(''); setBulkMessage(''); }} rows={5} placeholder={'support@kast.xyz\nsupport@metamask.com\nsupport@remotejobs.io'} className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm text-slate-100 placeholder:text-slate-600 focus:border-blue-500 focus:outline-none" />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3"><div className="mb-1 text-[11px] font-semibold text-slate-400">E-mails validos ({validBulkEmails.length})</div><div className="max-h-24 overflow-auto break-all font-mono text-xs text-slate-200">{validBulkEmails.join('\n') || 'Nenhum'}</div></div>
          <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3"><div className="mb-1 text-[11px] font-semibold text-slate-400">Dominios derivados ({bulkDomains.length})</div><div className="max-h-24 overflow-auto break-all font-mono text-xs text-cyan-200">{bulkDomains.join('\n') || 'Nenhum'}</div></div>
        </div>
        {bulkDomainWarnings.length > 0 && <div role="status" className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
          <strong className="block">Aviso: ja existe atividade nesses dominios em qualquer perfil.</strong>
          <ul className="mt-1 list-inside list-disc space-y-1">{bulkDomainWarnings.map(({ domain, contacts: matches }) => <li key={domain}><span className="font-mono">{domain}</span>: {matches.map((contact) => `${contact.email} (${contact.status === 'discarded' ? 'descartado' : contact.status === 'interview' ? 'entrevista' : contact.status === 'offer' ? 'oferta' : contact.status === 'rejected' ? 'rejeitado' : 'contactado'}${sections.find((item) => item.sessionId === contact.sessionId)?.name ? ` - ${sections.find((item) => item.sessionId === contact.sessionId)?.name}` : ''})`).join(', ')}</li>)}</ul>
        </div>}
        {invalidBulkEmails.length > 0 && <p className="text-xs text-amber-300">{invalidBulkEmails.length} linha(s) ignorada(s): formato de e-mail invalido.</p>}
        {bulkError && <p role="alert" className="text-xs text-rose-300">{bulkError}</p>}
        {bulkMessage && <p role="status" className="text-xs text-emerald-300">{bulkMessage}</p>}
        <div className="flex justify-end"><button type="button" onClick={() => void handleBulkInsert()} disabled={bulkSaving || validBulkEmails.length === 0} className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50">{bulkSaving ? 'Salvando...' : `Inserir ${validBulkEmails.length} contato(s)`}</button></div>
      </section>}

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-slate-950/70 p-3 rounded-xl border border-slate-800">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setSelectedContactIds(new Set()); }}
            placeholder="Buscar por empresa, e-mail, vaga, anotações ou motivo..."
            className="w-full bg-slate-900 border border-slate-800 rounded-lg pl-9 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'all', label: 'Todos' },
              { id: 'contacted', label: 'Contactados' },
              { id: 'interview', label: 'Entrevistas' },
              { id: 'offer', label: 'Ofertas' },
              { id: 'rejected', label: 'Rejeitados' },
              { id: 'discarded', label: 'Descartados' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => { setFilterStatus(tab.id); setSelectedContactIds(new Set()); }}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                filterStatus === tab.id
                  ? 'bg-blue-600 text-white shadow'
                  : 'text-slate-400 hover:text-white bg-slate-900 border border-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={toggleSelectAllVisible} disabled={filteredContacts.length === 0} className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50">
            {filteredContacts.length > 0 && filteredContacts.every((contact) => selectedContactIds.has(contact.id)) ? 'Desmarcar visiveis' : `Selecionar todos visiveis (${filteredContacts.length})`}
          </button>
          <span className="text-xs text-slate-400">{selectedContactIds.size} selecionado(s)</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label="Mover contatos selecionados para status" value={bulkTargetStatus} onChange={(event) => setBulkTargetStatus(event.target.value as OutreachStatus | '')} disabled={!selectedContactIds.size} className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 disabled:opacity-50">
              <option value="">Mover para status...</option>
              {(Object.keys(STATUS_CONFIG) as OutreachStatus[]).map((status) => <option key={status} value={status}>{STATUS_CONFIG[status].label}</option>)}
            </select>
            <button type="button" onClick={() => void handleBulkStatusUpdate()} disabled={!selectedContactIds.size || !bulkTargetStatus || bulkStatusBusy} className="rounded-lg border border-blue-500/40 bg-blue-600/20 px-3 py-1.5 text-xs font-semibold text-blue-200 hover:bg-blue-600/30 disabled:cursor-not-allowed disabled:opacity-50">{bulkStatusBusy ? 'Atualizando...' : 'Mover'}</button>
            <button type="button" onClick={() => void copySelectedValues('emails')} disabled={!selectedEmails.length} className="inline-flex items-center gap-1 rounded-lg border border-cyan-700/60 bg-cyan-950/50 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-900/60 disabled:cursor-not-allowed disabled:opacity-50"><Copy className="h-3.5 w-3.5" />Copiar emails ({selectedEmails.length})</button>
            <button type="button" onClick={() => void copySelectedValues('domains')} disabled={!selectedDomains.length} className="inline-flex items-center gap-1 rounded-lg border border-cyan-700/60 bg-cyan-950/50 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-900/60 disabled:cursor-not-allowed disabled:opacity-50"><Copy className="h-3.5 w-3.5" />Copiar dominios ({selectedDomains.length})</button>
            <button type="button" onClick={() => void handleBulkDelete()} disabled={!selectedContactIds.size || bulkDeleteBusy} className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-600 disabled:cursor-not-allowed disabled:opacity-50">
              <Trash2 className="h-3.5 w-3.5" />{bulkDeleteBusy ? 'Excluindo...' : `Excluir selecionados (${selectedContactIds.size})`}
            </button>
          </div>
        </div>
        {bulkActionMessage && <p role="status" className={`text-xs ${bulkActionMessage.startsWith('Nao foi possivel') ? 'text-rose-300' : 'text-emerald-300'}`}>{bulkActionMessage}</p>}
      </div>

      {/* Contacts List */}
      {loading ? (
        <div className="p-12 text-center text-slate-400 text-xs">Carregando contatos salvos...</div>
      ) : filteredContacts.length === 0 ? (
        <div className="p-10 text-center rounded-2xl bg-slate-950/40 border border-dashed border-slate-800 space-y-3">
          <Users className="w-10 h-10 text-slate-600 mx-auto" />
          <div className="text-sm font-bold text-slate-300">
            Nenhum contato encontrado no acompanhamento
          </div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Vá até a aba <strong>3. Contatos & Materiais</strong> e clique em <strong>"✓ Marcar como Contactado"</strong> ou <strong>"✕ Descartar"</strong> para registrar o envio e acompanhar os processos aqui.
          </p>
          {onNavigateToResults && (
            <button
              type="button"
              onClick={onNavigateToResults}
              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 transition shadow-md shadow-blue-500/25"
            >
              <span>Ir para Contatos & Materiais</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredContacts.map((contact) => {
            const config = STATUS_CONFIG[contact.status] || STATUS_CONFIG.pending;
            const StatusIcon = config.icon;
            const isEditing = editingNotesId === contact.id;

            return (
              <div
                key={contact.id}
                data-company-url={contact.site}
                data-company-name={contact.companyName}
                title="Dica: Clique com o botão do meio para abrir o site da empresa em nova aba"
                className={`bg-slate-950/80 rounded-2xl border p-4 sm:p-5 transition shadow-lg space-y-4 ${
                  contact.status === 'contacted'
                    ? 'border-emerald-500/40 hover:border-emerald-500/60'
                    : contact.status === 'discarded'
                    ? 'border-rose-500/40 hover:border-rose-500/60'
                    : contact.status === 'interview'
                    ? 'border-blue-500/40 hover:border-blue-500/60'
                    : contact.status === 'offer'
                    ? 'border-amber-500/40 hover:border-amber-500/60'
                    : 'border-slate-800 hover:border-slate-700'
                }`}
              >
                {/* Header Row */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <input type="checkbox" aria-label={`Selecionar ${contact.email}`} checked={selectedContactIds.has(contact.id)} onChange={() => setSelectedContactIds((prev) => { const next = new Set(prev); if (next.has(contact.id)) next.delete(contact.id); else next.add(contact.id); return next; })} className="h-4 w-4 accent-rose-500" />
                      <span
                        className="text-sm font-bold text-white flex items-center gap-1.5 hover:text-blue-300 transition cursor-pointer"
                        data-url={contact.site}
                        title="Clique com o botão do meio para abrir o site da empresa em nova aba"
                      >
                        <Building2 className="w-4 h-4 text-blue-400 shrink-0" />
                        {contact.companyName}
                      </span>

                      {contact.site && (
                        <a
                          href={contact.site}
                          target="_blank"
                          rel="noreferrer"
                          data-url={contact.site}
                          title="Abrir site (ou botão do meio)"
                          className="text-[11px] text-slate-400 hover:text-blue-400 flex items-center gap-0.5 truncate max-w-xs"
                        >
                          <ExternalLink className="w-3 h-3" />
                          {contact.site.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                        </a>
                      )}

                      {/* Current Status Pill */}
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${config.bg} ${config.text} ${config.border}`}
                      >
                        <StatusIcon className="w-3.5 h-3.5" />
                        {config.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                      <span
                        className="font-mono text-cyan-300 flex items-center gap-1 font-semibold hover:text-cyan-200 cursor-pointer"
                        data-url={`mailto:${contact.email}`}
                        data-email={contact.email}
                        title="E-mail de contato • Clique com o botão do meio para abrir novo e-mail"
                      >
                        <Mail className="w-3.5 h-3.5 text-cyan-400" />
                        {contact.email}
                      </span>
                      {contact.emailSendStatus && <span title={contact.emailSendError || (contact.emailSentAt ? `Enviado em ${new Date(contact.emailSentAt).toLocaleString('pt-BR')}` : '')} className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${contact.emailSendStatus === 'sent' ? 'border-emerald-700 bg-emerald-950/50 text-emerald-300' : 'border-rose-700 bg-rose-950/50 text-rose-300'}`}>{contact.emailSendStatus === 'sent' ? 'Email enviado' : 'Falha no envio'}</span>}
                      <span>•</span>
                      <span className="text-slate-400">
                        {contact.associatedJobTitle ? (
                          contact.associatedJobUrl ? (
                            <a
                              href={contact.associatedJobUrl}
                              target="_blank"
                              rel="noreferrer"
                              data-url={contact.associatedJobUrl}
                              title="Abrir link da vaga (ou botão do meio)"
                              className="text-emerald-400 hover:underline flex items-center gap-1 font-semibold"
                            >
                              <span>Vaga: {contact.associatedJobTitle}</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          ) : (
                            <span className="text-emerald-400 font-semibold">
                              Vaga: {contact.associatedJobTitle}
                            </span>
                          )
                        ) : (
                          <span className="text-slate-400 italic">Candidatura Espontânea</span>
                        )}
                      </span>
                    </div>
                  </div>

                  {/* Actions & Dates */}
                  <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
                    {/* View Sent Material */}
                    {contact.materials && (
                      <button
                        type="button"
                        onClick={() => setViewingMaterialsContact(contact)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-blue-300 border border-slate-700 transition"
                        title="Ver o Cold Email e Carta enviados para esta empresa"
                      >
                        <FileText className="w-3.5 h-3.5 text-blue-400" />
                        <span>Ver Material Enviado</span>
                      </button>
                    )}

                    {/* Delete Contact */}
                    <button
                      type="button"
                      onClick={() => handleDeleteContact(contact.id)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-slate-900 border border-slate-800 transition"
                      title="Excluir do acompanhamento"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Status Bar & Timestamp Summary */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-900/60 p-3 rounded-xl border border-slate-800/80 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold">Contactado em:</span>
                    <span className="font-mono text-emerald-300 block font-semibold mt-0.5">
                      {contact.contactedAt ? (
                        <>
                          {formatDate(contact.contactedAt)}{' '}
                          <span className="text-[10px] text-slate-500 font-sans">({getDaysAgo(contact.contactedAt)})</span>
                        </>
                      ) : (
                        <span className="text-slate-500 italic">Ainda não contactado</span>
                      )}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold">Entrevista Agendada:</span>
                    <span className="font-mono text-blue-300 block font-semibold mt-0.5">
                      {contact.interviewAt ? (
                        formatDate(contact.interviewAt)
                      ) : (
                        <span className="text-slate-500 italic">Nenhuma marcada</span>
                      )}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold">Data de Descarte:</span>
                    <span className="font-mono text-rose-300 block font-semibold mt-0.5">
                      {contact.discardedAt ? (
                        formatDate(contact.discardedAt)
                      ) : (
                        <span className="text-slate-500 italic">Não descartado</span>
                      )}
                    </span>
                  </div>

                  {/* Quick Status Changer Dropdown */}
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold mb-1">Mudar Status do Processo:</span>
                    <select
                      value={contact.status}
                      onChange={(e) => handleUpdateStatus(contact.id, e.target.value as OutreachStatus)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-slate-200 font-semibold focus:outline-none focus:border-blue-500"
                    >
                      <option value="contacted">✓ Contactado (E-mail enviado)</option>
                      <option value="interview">★ Entrevista Agendada</option>
                      <option value="offer">🏆 Oferta Recebida</option>
                      <option value="rejected">✕ Rejeitado / Sem Retorno</option>
                      <option value="discarded">🚫 Descartado</option>
                      <option value="pending">⏳ Pendente</option>
                    </select>
                  </div>
                </div>

                {/* Discard Reason Alert (if discarded) */}
                {contact.discardReason && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <div>
                      <strong className="block font-semibold">Motivo do Descarte:</strong>
                      <p className="text-rose-200 mt-0.5">{contact.discardReason}</p>
                    </div>
                  </div>
                )}

                {/* Notes and Comments Section */}
                <div className="bg-slate-900/40 p-3.5 rounded-xl border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-blue-400" />
                      Anotações, Entrevistas & Próximos Passos
                    </span>

                    {!isEditing && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNotesId(contact.id);
                          setNotesDraft(contact.notes || '');
                          setInterviewDateDraft(contact.interviewAt || '');
                        }}
                        className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>{contact.notes ? 'Editar Anotação' : '+ Adicionar Anotação'}</span>
                      </button>
                    )}
                  </div>

                  {isEditing ? (
                    <div className="space-y-2 pt-1">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="text-[11px] text-slate-400 block mb-1">
                            Data/Hora da Entrevista (Opcional):
                          </label>
                          <input
                            type="datetime-local"
                            value={interviewDateDraft}
                            onChange={(e) => setInterviewDateDraft(e.target.value)}
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500 font-mono"
                          />
                        </div>
                      </div>

                      <textarea
                        value={notesDraft}
                        onChange={(e) => setNotesDraft(e.target.value)}
                        placeholder="Ex: Entrevista com RH marcada para quinta às 14h. Falar sobre projetos com Web3 e liderança LATAM..."
                        rows={3}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500 leading-relaxed placeholder-slate-600"
                      />

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingNotesId(null)}
                          className="px-3 py-1 rounded-lg text-xs font-semibold text-slate-400 hover:text-white"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveNotes(contact.id)}
                          className="px-3 py-1 rounded-lg text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 flex items-center gap-1"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>Salvar Anotação</span>
                        </button>
                      </div>
                    </div>
                  ) : contact.notes ? (
                    <p className="text-xs text-slate-300 whitespace-pre-wrap leading-relaxed bg-slate-950/60 p-2.5 rounded-lg border border-slate-800/80">
                      {contact.notes}
                    </p>
                  ) : (
                    <p className="text-xs text-slate-500 italic">
                      Nenhuma anotação registrada ainda. Clique em "+ Adicionar Anotação" para anotar feedbacks de entrevistas, pretensão salarial e prazos.
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: View Sent Material */}
      {viewingMaterialsContact && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl max-h-[85vh] overflow-y-auto p-5 sm:p-6 shadow-2xl relative space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800 sticky top-0 bg-slate-900 z-10">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <FileText className="w-5 h-5 text-blue-400" />
                  Materiais Enviados para {viewingMaterialsContact.companyName}
                </h3>
                <span className="text-xs font-mono text-cyan-300">{viewingMaterialsContact.email}</span>
              </div>
              <button
                type="button"
                onClick={() => setViewingMaterialsContact(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {viewingMaterialsContact.materials?.pt ? (
              <div className="space-y-4 text-xs">
                {/* Subject */}
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold">Assunto:</span>
                    <span className="font-bold text-slate-200">{viewingMaterialsContact.materials.pt.subject}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy('sub', viewingMaterialsContact.materials?.pt?.subject || '')}
                    className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1"
                  >
                    {copiedKey === 'sub' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedKey === 'sub' ? 'Copiado' : 'Copiar'}</span>
                  </button>
                </div>

                {/* Cold Email */}
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between border-b border-slate-800/80 pb-1.5">
                    <span className="font-bold text-slate-200">Cold Email</span>
                    <button
                      type="button"
                      onClick={() => handleCopy('cold', viewingMaterialsContact.materials?.pt?.coldEmail || '')}
                      className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1"
                    >
                      {copiedKey === 'cold' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedKey === 'cold' ? 'Copiado' : 'Copiar'}</span>
                    </button>
                  </div>
                  <p className="text-slate-300 whitespace-pre-wrap leading-relaxed font-sans">
                    {viewingMaterialsContact.materials.pt.coldEmail}
                  </p>
                </div>

                {/* Cover letter */}
                {viewingMaterialsContact.materials.pt.coverLetter && (
                  <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between border-b border-slate-800/80 pb-1.5">
                      <span className="font-bold text-slate-200">Carta de Apresentação (Cover Letter)</span>
                      <button
                        type="button"
                        onClick={() => handleCopy('cover', viewingMaterialsContact.materials?.pt?.coverLetter || '')}
                        className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1"
                      >
                        {copiedKey === 'cover' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedKey === 'cover' ? 'Copiado' : 'Copiar'}</span>
                      </button>
                    </div>
                    <p className="text-slate-300 whitespace-pre-wrap leading-relaxed font-sans">
                      {viewingMaterialsContact.materials.pt.coverLetter}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-slate-500 text-xs italic py-4 text-center">
                Materiais detalhados não encontrados para este contato.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
