'use client';

import { useEffect, useState } from 'react';
import { Check, Copy, HeartPulse } from 'lucide-react';
import Button from '@/components/ui/Button';

type Status = { active: boolean; lastUsedAt: string | null };

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-2 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 pl-3 pr-1 py-1">
      <div className="flex-1 min-w-0">
        <p className="text-[10px] text-zinc-500 dark:text-zinc-400">{label}</p>
        <p className="text-[12px] font-mono text-zinc-800 dark:text-zinc-100 break-all">{value}</p>
      </div>
      <button
        type="button"
        aria-label={`Copiar ${label}`}
        onClick={() => navigator.clipboard?.writeText(value).then(() => setCopied(true)).catch(() => {})}
        className="h-10 w-10 flex items-center justify-center text-zinc-500 flex-shrink-0"
      >
        {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
      </button>
    </div>
  );
}

/** Apple Health via the Shortcuts app: a web app can't read Health directly. */
export default function HealthSyncCard() {
  const [status, setStatus] = useState<Status | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    fetch('/api/health-sync/token').then((r) => (r.ok ? r.json() : null)).then(setStatus).catch(() => {});
  }, []);
  // Hidden until it loads (or if db/migrations/006 hasn't run).
  if (!status) return null;

  async function change(method: 'POST' | 'DELETE') {
    setBusy(true);
    setError(false);
    const res = await fetch('/api/health-sync/token', { method }).catch(() => null);
    const data = res?.ok ? await res.json().catch(() => null) : null;
    setBusy(false);
    if (!data) { setError(true); return; }
    setToken(data.token ?? null);
    setStatus({ active: method === 'POST', lastUsedAt: null });
  }

  return (
    <div id="saude-apple" className="bg-white dark:bg-zinc-900/80 border border-zinc-200/60 dark:border-zinc-800/60 rounded-2xl p-5 flex flex-col gap-3 shadow-[0_2px_8px_0_rgb(0,0,0,0.06)] dark:shadow-none">
      <div className="flex items-start gap-3">
        <span className="h-8 w-8 rounded-lg bg-rose-50 dark:bg-rose-950/30 flex items-center justify-center flex-shrink-0">
          <HeartPulse size={14} className="text-rose-500" />
        </span>
        <div>
          <p className="text-[13px] font-semibold text-zinc-800 dark:text-zinc-100">Apple Saúde (iPhone)</p>
          <p className="text-[12px] text-zinc-500 dark:text-zinc-400">
            {status.active
              ? status.lastUsedAt
                ? `Última sincronização: ${new Date(status.lastUsedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`
                : 'Chave criada. Falta a primeira sincronização.'
              : 'Envie passos e peso automaticamente com o app Atalhos.'}
          </p>
        </div>
      </div>

      {token && (
        <>
          <p className="text-[12px] text-zinc-600 dark:text-zinc-300">Copie agora: a chave não será mostrada de novo. Não a compartilhe.</p>
          <CopyRow label="Endereço" value={`${window.location.origin}/api/health-sync`} />
          <CopyRow label="Cabeçalho Authorization" value={`Bearer ${token}`} />
        </>
      )}
      {status.active && (
        <details className="text-[12px] text-zinc-600 dark:text-zinc-300" open={!!token}>
          <summary className="cursor-pointer font-medium py-1">Como montar o atalho</summary>
          <ol className="list-decimal pl-5 mt-1 flex flex-col gap-1.5 leading-snug">
            <li>No app Atalhos, crie um atalho e adicione <strong>Buscar Amostras de Saúde</strong>: tipo Passos, data de início é hoje.</li>
            <li>Adicione <strong>Calcular Estatísticas</strong> com a operação Soma.</li>
            <li>Para o peso (opcional), busque a amostra de Peso mais recente, com data de início hoje e limite 1.</li>
            <li>Adicione <strong>Obter Conteúdo de URL</strong> com o endereço acima, método POST, o cabeçalho Authorization e corpo JSON com os campos de texto <code>steps</code> e <code>weight</code>.</li>
            <li>Em <strong>Automação</strong>, faça o atalho rodar todo dia à noite, sem pedir confirmação.</li>
          </ol>
        </details>
      )}
      <div className="flex gap-2">
        <Button type="button" variant="secondary" size="sm" loading={busy} onClick={() => change('POST')}>
          {status.active ? 'Gerar outra chave' : 'Criar chave'}
        </Button>
        {status.active && <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => change('DELETE')}>Revogar</Button>}
      </div>
      {error && <p role="alert" className="text-[12px] text-red-500">Não foi possível concluir. Tente de novo.</p>}
    </div>
  );
}
