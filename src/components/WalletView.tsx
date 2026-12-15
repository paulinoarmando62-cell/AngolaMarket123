import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { collection, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { ArrowDownToLine, CheckCircle2, Wallet, XCircle } from 'lucide-react';
import { db, handleFirestoreError, isAdminUser, OperationType } from '../firebase';
import type {
  AffiliateLinkRecord,
  UserPrivateInfo,
  WalletRecord,
  WithdrawalMethod,
  WithdrawalRecord,
} from '../types';
import {
  formatAoa,
  MIN_WITHDRAWAL_AOA,
  sanitizeId,
  WITHDRAWAL_FEE_AOA,
  WITHDRAWAL_METHOD_LABELS,
  WITHDRAWAL_STATUS_LABELS,
} from '../utils/format';

interface WalletViewProps {
  user: User | null;
  privateInfo: UserPrivateInfo | null;
  wallet: WalletRecord | null;
  affiliateLinks: AffiliateLinkRecord[];
  withdrawals: WithdrawalRecord[];
  onRequireAuth: () => Promise<void>;
  onRefreshWallet: () => Promise<void>;
}

export function WalletView({
  user,
  privateInfo,
  wallet,
  affiliateLinks,
  withdrawals,
  onRequireAuth,
  onRefreshWallet,
}: WalletViewProps) {
  const [amountAoa, setAmountAoa] = useState('1000');
  const [method, setMethod] = useState<WithdrawalMethod>('iban');
  const [destination, setDestination] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (method === 'iban' && privateInfo?.iban) {
      setDestination(privateInfo.iban);
    } else if (method !== 'iban' && privateInfo?.phone) {
      setDestination(privateInfo.phone);
    }
  }, [method, privateInfo]);

  const affiliateEarningsTotal = Math.max(
    wallet?.affiliateBalanceAoa || 0,
    affiliateLinks.reduce((sum, l) => sum + l.earningsAoa, 0)
  );
  const sellerBalanceTotal = wallet?.sellerBalanceAoa || 0;
  const adminPlatformFeesTotal = isAdminUser(user) ? wallet?.platformFeesAoa || 0 : 0;
  const grossEarnings = sellerBalanceTotal + affiliateEarningsTotal + adminPlatformFeesTotal;

  const reservedOrPaidAoa = withdrawals
    .filter((w) => w.status !== 'cancelled')
    .reduce((sum, w) => sum + w.amountAoa, 0);

  const availableBalanceAoa = Math.max(0, grossEarnings - reservedOrPaidAoa);
  const parsedAmountAoa = Math.max(0, Math.round(Number(amountAoa) || 0));
  const netReceiveAoa = Math.max(0, parsedAmountAoa - WITHDRAWAL_FEE_AOA);

  const handleRequestWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!user) {
      await onRequireAuth();
      return;
    }

    const amountNum = Math.round(Number(amountAoa));
    const cleanDestination = destination.trim().slice(0, 80);
    const cleanNote = note.trim().slice(0, 240);

    if (!Number.isFinite(amountNum) || amountNum < MIN_WITHDRAWAL_AOA) {
      setFeedback({
        type: 'err',
        text: `O valor mínimo para levantamento é ${formatAoa(MIN_WITHDRAWAL_AOA)}.`,
      });
      return;
    }

    if (amountNum > availableBalanceAoa) {
      setFeedback({
        type: 'err',
        text: `Saldo disponível insuficiente (${formatAoa(availableBalanceAoa)}).`,
      });
      return;
    }

    if (cleanDestination.length < 6) {
      setFeedback({
        type: 'err',
        text:
          method === 'iban'
            ? 'Indica um IBAN angolano válido (mínimo 6 caracteres).'
            : 'Indica o número de telemóvel associado à conta.',
      });
      return;
    }

    setSubmitting(true);
    const newRef = doc(collection(db, 'withdrawals'));
    const withdrawalId = sanitizeId(newRef.id);
    const netAmountAoa = amountNum - WITHDRAWAL_FEE_AOA;

    try {
      await setDoc(doc(db, 'withdrawals', withdrawalId), {
        uid: user.uid,
        userName: (user.displayName || 'Utilizador AngolaMarket').slice(0, 80),
        amountAoa: amountNum,
        feeAoa: WITHDRAWAL_FEE_AOA,
        netAmountAoa,
        method,
        destination: cleanDestination,
        status: 'pending',
        feeSettled: false,
        ...(cleanNote ? { note: cleanNote } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setNote('');
      setFeedback({
        type: 'ok',
        text: `Pedido de saque de ${formatAoa(amountNum)} enviado! Taxa da plataforma: ${formatAoa(WITHDRAWAL_FEE_AOA)} · Valor líquido a receber: ${formatAoa(netAmountAoa)}.`,
      });
      await onRefreshWallet();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `withdrawals/${withdrawalId}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelWithdrawal = async (w: WithdrawalRecord) => {
    if (!user || w.status !== 'pending') return;
    try {
      await updateDoc(doc(db, 'withdrawals', w.id), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      await onRefreshWallet();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `withdrawals/${w.id}`);
    }
  };

  if (!user) {
    return (
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="max-w-md mx-auto bg-white border border-[#D9E2F3] rounded-2xl p-8 text-center space-y-4">
          <Wallet className="w-10 h-10 text-[#0B4FD9] mx-auto" strokeWidth={1.6} />
          <h1 className="font-display text-2xl font-bold text-[#0F1E3D]">
            Carteira & Levantamentos
          </h1>
          <p className="text-sm text-[#475569] leading-relaxed">
            Inicia sessão para consultar o teu saldo de vendas e comissões de afiliado e solicitar
            levantamentos por IBAN, Multicaixa Express ou PayPay.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="w-full py-3 rounded-lg bg-[#0B4FD9] text-white text-sm font-semibold hover:bg-[#083BA8] transition-colors cursor-pointer"
          >
            Entrar com Conta Google
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="border-b border-[#D9E2F3] pb-6">
        <div className="text-xs font-semibold uppercase tracking-wider text-[#0B4FD9]">
          Carteira Digital AngolaMarket
        </div>
        <h1 className="font-display text-3xl font-bold text-[#0F1E3D] mt-1">
          Carteira & Saques
        </h1>
        <p className="text-sm text-[#475569] mt-1 max-w-2xl">
          Gere os teus rendimentos de vendas e comissões de afiliados em Kwanzas e solicita
          levantamentos diretos para o teu IBAN ou carteira móvel.
        </p>
      </div>

      {/* 4-Column Balance KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0B4FD9] text-white rounded-xl p-5 shadow-sm">
          <div className="text-xs text-white/80">Saldo Disponível</div>
          <div className="font-display text-2xl sm:text-3xl font-bold text-white mt-1 tabular-nums">
            {formatAoa(availableBalanceAoa)}
          </div>
          <div className="text-[11px] text-[#BFDBFE] mt-1">Pronto para levantamento</div>
        </div>
        <div className="bg-white border border-[#D9E2F3] rounded-xl p-5">
          <div className="text-xs text-[#475569]">Receita de Vendas</div>
          <div className="font-display text-2xl font-bold text-[#0F1E3D] mt-1 tabular-nums">
            {formatAoa(sellerBalanceTotal)}
          </div>
          <div className="text-[11px] text-[#64748B] mt-1">Líquido creditado</div>
        </div>
        <div className="bg-white border border-[#D9E2F3] rounded-xl p-5">
          <div className="text-xs text-[#475569]">Comissões Afiliado</div>
          <div className="font-display text-2xl font-bold text-[#0F1E3D] mt-1 tabular-nums">
            {formatAoa(affiliateEarningsTotal)}
          </div>
          <div className="text-[11px] text-[#64748B] mt-1">AngolaMarket Associados</div>
        </div>
        <div className="bg-white border border-[#D9E2F3] rounded-xl p-5">
          <div className="text-xs text-[#475569]">
            {isAdminUser(user) ? 'Taxas Plataforma (Admin)' : 'Saques Solicitados / Pagos'}
          </div>
          <div className="font-display text-2xl font-bold text-[#0F1E3D] mt-1 tabular-nums">
            {isAdminUser(user)
              ? formatAoa(adminPlatformFeesTotal)
              : formatAoa(reservedOrPaidAoa)}
          </div>
          <div className="text-[11px] text-[#64748B] mt-1 tabular-nums">
            {isAdminUser(user)
              ? '10% vendas terceiros + 200 Kz/saque'
              : `${withdrawals.filter((w) => w.status !== 'cancelled').length} pedido(s)`}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Withdrawal Form */}
        <form
          onSubmit={handleRequestWithdrawal}
          className="lg:col-span-5 bg-white border border-[#D9E2F3] rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center gap-2 pb-2 border-b border-[#EFF4FF]">
            <ArrowDownToLine className="w-5 h-5 text-[#0B4FD9]" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-[#0F1E3D]">Sacar Dinheiro</h2>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
              Valor do Levantamento (Kz)
            </label>
            <input
              type="number"
              required
              min={MIN_WITHDRAWAL_AOA}
              max={50000000}
              value={amountAoa}
              onChange={(e) => setAmountAoa(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F3] text-sm tabular-nums focus:outline-none focus:border-[#0B4FD9]"
            />
            <div className="flex items-center justify-between mt-1 text-[11px] text-[#475569]">
              <span>
                Mínimo: {formatAoa(MIN_WITHDRAWAL_AOA)} · Taxa: {formatAoa(WITHDRAWAL_FEE_AOA)}
              </span>
              {availableBalanceAoa >= MIN_WITHDRAWAL_AOA && (
                <button
                  type="button"
                  onClick={() => setAmountAoa(String(availableBalanceAoa))}
                  className="text-[#0B4FD9] font-semibold hover:underline cursor-pointer"
                >
                  Usar saldo total
                </button>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-[#D9E2F3] bg-[#F5F8FF] p-3.5 space-y-1.5 text-xs">
            <div className="flex justify-between text-[#475569]">
              <span>Valor debitado do saldo</span>
              <span className="font-semibold text-[#0F1E3D] tabular-nums">
                {formatAoa(parsedAmountAoa)}
              </span>
            </div>
            <div className="flex justify-between text-[#475569]">
              <span>Taxa da plataforma (automática)</span>
              <span className="font-semibold text-rose-700 tabular-nums">
                - {formatAoa(WITHDRAWAL_FEE_AOA)}
              </span>
            </div>
            <div className="flex justify-between pt-1.5 border-t border-[#D9E2F3] font-bold text-[#0F1E3D]">
              <span>Valor líquido a receber</span>
              <span className="text-[#0B4FD9] tabular-nums">
                {parsedAmountAoa >= MIN_WITHDRAWAL_AOA ? formatAoa(netReceiveAoa) : '0 Kz'}
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F1E3D] mb-1.5">
              Método de Recebimento
            </label>
            <div className="space-y-2">
              {(Object.keys(WITHDRAWAL_METHOD_LABELS) as WithdrawalMethod[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMethod(m)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                    method === m
                      ? 'border-[#0B4FD9] bg-[#EFF4FF] text-[#0B4FD9]'
                      : 'border-[#D9E2F3] bg-white text-[#475569] hover:text-[#0F1E3D]'
                  }`}
                >
                  {WITHDRAWAL_METHOD_LABELS[m]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
              {method === 'iban' ? 'IBAN (AO06...)' : 'Número de Telefone (+244)'}
            </label>
            <input
              type="text"
              required
              minLength={6}
              maxLength={80}
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder={
                method === 'iban' ? 'AO06 0040 0000 1234 5678 9012 3' : '+244 923 000 000'
              }
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F3] text-sm font-mono focus:outline-none focus:border-[#0B4FD9]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
              Observação (opcional)
            </label>
            <input
              type="text"
              maxLength={240}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ex: Conta BAI titular..."
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F3] text-sm focus:outline-none focus:border-[#0B4FD9]"
            />
          </div>

          {feedback && (
            <div
              className={`flex items-start gap-2 text-xs rounded-lg p-3 border ${
                feedback.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {feedback.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || availableBalanceAoa < MIN_WITHDRAWAL_AOA}
            className="w-full py-3 rounded-lg bg-[#0B4FD9] text-white text-sm font-semibold hover:bg-[#083BA8] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            {submitting
              ? 'A enviar solicitação...'
              : availableBalanceAoa < MIN_WITHDRAWAL_AOA
                ? `Saldo mínimo: ${formatAoa(MIN_WITHDRAWAL_AOA)}`
                : 'Solicitar Saque'}
          </button>
        </form>

        {/* Withdrawals History */}
        <div className="lg:col-span-7 bg-white border border-[#D9E2F3] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#D9E2F3] flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#0F1E3D]">
              Histórico de Levantamentos ({withdrawals.length})
            </h2>
          </div>

          {withdrawals.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#475569]">
              Ainda não efetuaste nenhum pedido de saque. Assim que as tuas vendas ou comissões
              forem creditadas, poderás levantar o valor por aqui.
            </div>
          ) : (
            <div className="divide-y divide-[#D9E2F3]">
              {withdrawals.map((w) => {
                const statusInfo = WITHDRAWAL_STATUS_LABELS[w.status];
                return (
                  <div
                    key={w.id}
                    className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-base text-[#0F1E3D] tabular-nums">
                          {formatAoa(w.amountAoa)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${statusInfo.tone}`}
                        >
                          {statusInfo.label}
                        </span>
                      </div>
                      <div className="text-xs text-[#475569] tabular-nums">
                        Taxa plataforma: -{formatAoa(w.feeAoa ?? WITHDRAWAL_FEE_AOA)} ·{' '}
                        <strong className="text-[#0B4FD9]">
                          Líquido: {formatAoa(w.netAmountAoa ?? Math.max(0, w.amountAoa - WITHDRAWAL_FEE_AOA))}
                        </strong>
                      </div>
                      <div className="text-xs text-[#475569]">
                        {WITHDRAWAL_METHOD_LABELS[w.method]} ·{' '}
                        <span className="font-mono">{w.destination}</span>
                      </div>
                      {w.note && <div className="text-xs text-[#64748B]">{w.note}</div>}
                    </div>

                    {w.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => handleCancelWithdrawal(w)}
                        className="shrink-0 text-xs font-semibold text-rose-700 hover:underline cursor-pointer self-start sm:self-center"
                      >
                        Cancelar Pedido
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
