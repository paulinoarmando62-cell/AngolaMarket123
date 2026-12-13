import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { deleteField, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  BadgeCheck,
  BellRing,
  Camera,
  CheckCircle2,
  Clock,
  ImagePlus,
  LogOut,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { db, handleFirestoreError, isAdminUser, OperationType } from '../firebase';
import type {
  AccountVerificationRecord,
  OrderRecord,
  Product,
  UserPrivateInfo,
  UserProfile,
  UserRole,
} from '../types';
import { ANGOLA_PROVINCES } from '../utils/format';
import { formatUploadError, isSupportedImageFile, uploadImageFile } from '../utils/image';
import type { AppRoute } from './NavigationDrawer';
import { ResolvedImage } from './ResolvedImage';

interface AccountSettingsViewProps {
  mode: 'profile' | 'verify' | 'promotions';
  user: User | null;
  profile: UserProfile | null;
  privateInfo: UserPrivateInfo | null;
  verification: AccountVerificationRecord | null;
  orders: OrderRecord[];
  sellerProducts: Product[];
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onRefreshAccount: () => Promise<void>;
  onNavigate: (route: AppRoute) => void;
}

export function AccountSettingsView({
  mode,
  user,
  profile,
  privateInfo,
  verification,
  orders,
  sellerProducts,
  onSignIn,
  onSignOut,
  onRefreshAccount,
  onNavigate,
}: AccountSettingsViewProps) {
  // Profile state
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [displayName, setDisplayName] = useState(profile?.displayName || user?.displayName || '');
  const [role, setRole] = useState<UserRole>(profile?.role || 'buyer');
  const [storeName, setStoreName] = useState(profile?.storeName || '');
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatarUrl || '');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState('');
  const [phone, setPhone] = useState(privateInfo?.phone || '');
  const [province, setProvince] = useState(privateInfo?.province || 'Luanda');
  const [address, setAddress] = useState(privateInfo?.address || '');
  const [iban, setIban] = useState(privateInfo?.iban || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState('');

  // Verification state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [accountType, setAccountType] = useState<'particular' | 'empresa'>(
    verification?.accountType || 'particular'
  );
  const [documentNumber, setDocumentNumber] = useState(verification?.documentNumber || '');
  const [verifyPhone, setVerifyPhone] = useState(verification?.phone || privateInfo?.phone || '');
  const [verifyProvince, setVerifyProvince] = useState(
    verification?.province || privateInfo?.province || 'Luanda'
  );
  const [docPhotoUrl, setDocPhotoUrl] = useState(verification?.documentPhotoUrl || '');
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [submittingVerify, setSubmittingVerify] = useState(false);
  const [verifyFeedback, setVerifyFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Promotions / Notification preferences state
  const [promoAlerts, setPromoAlerts] = useState<boolean>(privateInfo?.promoAlerts ?? true);
  const [newsUpdates, setNewsUpdates] = useState<boolean>(privateInfo?.newsUpdates ?? true);
  const [orderAlerts, setOrderAlerts] = useState<boolean>(privateInfo?.orderAlerts ?? true);
  const [affiliateTips, setAffiliateTips] = useState<boolean>(privateInfo?.affiliateTips ?? false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsNotice, setPrefsNotice] = useState('');

  useEffect(() => {
    setDisplayName(profile?.displayName || user?.displayName || '');
    setRole(profile?.role || 'buyer');
    setStoreName(profile?.storeName || '');
    setAvatarUrl(profile?.avatarUrl || '');
  }, [profile, user]);

  useEffect(() => {
    setPhone(privateInfo?.phone || '');
    setProvince(privateInfo?.province || 'Luanda');
    setAddress(privateInfo?.address || '');
    setIban(privateInfo?.iban || '');
    setPromoAlerts(privateInfo?.promoAlerts ?? true);
    setNewsUpdates(privateInfo?.newsUpdates ?? true);
    setOrderAlerts(privateInfo?.orderAlerts ?? true);
    setAffiliateTips(privateInfo?.affiliateTips ?? false);
  }, [privateInfo]);

  useEffect(() => {
    if (verification) {
      setAccountType(verification.accountType);
      setDocumentNumber(verification.documentNumber);
      setVerifyPhone(verification.phone);
      setVerifyProvince(verification.province);
      setDocPhotoUrl(verification.documentPhotoUrl || '');
    }
  }, [verification]);

  if (!user) {
    const titleMap = {
      profile: 'Meu Perfil',
      verify: 'Verificar Minha Conta',
      promotions: 'Promoções e Novidades',
    };
    return (
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="max-w-md mx-auto bg-white border border-[#D9E2F3] rounded-2xl p-8 text-center space-y-4">
          <UserCheck className="w-10 h-10 text-[#0B4FD9] mx-auto" strokeWidth={1.6} />
          <h1 className="font-display text-2xl font-bold text-[#0F1E3D]">{titleMap[mode]}</h1>
          <p className="text-sm text-[#475569] leading-relaxed">
            Inicia sessão com a tua conta Google para gerir o teu perfil, verificar a tua conta e
            configurar as preferências de promoções.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="w-full py-3 rounded-lg bg-[#0B4FD9] text-white text-sm font-semibold hover:bg-[#083BA8] transition-colors cursor-pointer"
          >
            Entrar com Conta Google
          </button>
        </div>
      </section>
    );
  }

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setAvatarError('');
    setProfileNotice('');
    if (!isSupportedImageFile(file)) {
      setAvatarError('Seleciona um ficheiro de imagem válido (JPEG, PNG ou WebP).');
      return;
    }

    setUploadingAvatar(true);
    try {
      const uploadedUrl = (
        await uploadImageFile(file, { maxDim: 512, visibility: 'public' })
      ).slice(0, 300);
      setAvatarUrl(uploadedUrl);
      if (profile) {
        await updateDoc(doc(db, 'users', user.uid), {
          avatarUrl: uploadedUrl,
          updatedAt: serverTimestamp(),
        });
      }
      setProfileNotice('Foto de perfil atualizada com sucesso.');
      await onRefreshAccount();
    } catch (err) {
      setAvatarError(formatUploadError(err, 'Erro ao enviar foto de perfil.'));
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!profile) return;
    setAvatarError('');
    setProfileNotice('');
    setUploadingAvatar(true);
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        avatarUrl: deleteField(),
        updatedAt: serverTimestamp(),
      });
      setAvatarUrl('');
      setProfileNotice('Foto de perfil removida.');
      await onRefreshAccount();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSavingProfile(true);
    setProfileNotice('');
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: (displayName.trim() || user.displayName || 'Utilizador').slice(0, 80),
        role,
        ...(storeName.trim() ? { storeName: storeName.trim().slice(0, 80) } : {}),
        ...(avatarUrl ? { avatarUrl: avatarUrl.slice(0, 300) } : {}),
        updatedAt: serverTimestamp(),
      });

      await setDoc(
        doc(db, 'users', user.uid, 'private', 'info'),
        {
          uid: user.uid,
          email: user.email || '',
          phone: phone.trim().slice(0, 30),
          province: province.slice(0, 60),
          address: address.trim().slice(0, 240),
          iban: iban.trim().slice(0, 40),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      setProfileNotice('Perfil e dados bancários guardados com sucesso.');
      await onRefreshAccount();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUploadVerificationDoc = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setVerifyFeedback(null);
    if (!isSupportedImageFile(file)) {
      setVerifyFeedback({ type: 'err', text: 'Envia uma imagem JPEG, PNG ou WebP do documento.' });
      return;
    }
    setUploadingDoc(true);
    try {
      const url = await uploadImageFile(file, { maxDim: 960, visibility: 'private' });
      setDocPhotoUrl(url);
    } catch (err) {
      setVerifyFeedback({
        type: 'err',
        text: formatUploadError(err, 'Erro ao enviar imagem do documento.'),
      });
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleSubmitVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyFeedback(null);
    const cleanDoc = documentNumber.trim().slice(0, 40);
    const cleanPhone = verifyPhone.trim().slice(0, 30);
    const cleanName = (profile?.displayName || user.displayName || 'Utilizador').slice(0, 80);

    if (cleanDoc.length < 4) {
      setVerifyFeedback({
        type: 'err',
        text: 'Indica o número válido do Bilhete de Identidade (BI) ou NIF.',
      });
      return;
    }
    if (cleanPhone.length < 6) {
      setVerifyFeedback({ type: 'err', text: 'Indica um telefone válido (+244).' });
      return;
    }

    setSubmittingVerify(true);
    try {
      const ref = doc(db, 'verifications', user.uid);
      const snap = await getDoc(ref);
      const payload = {
        uid: user.uid,
        displayName: cleanName.length >= 2 ? cleanName : 'Utilizador AngolaMarket',
        accountType,
        documentNumber: cleanDoc,
        phone: cleanPhone,
        province: verifyProvince,
        ...(docPhotoUrl ? { documentPhotoUrl: docPhotoUrl.slice(0, 300) } : {}),
        status: 'pending' as const,
        updatedAt: serverTimestamp(),
      };
      if (snap.exists()) {
        await updateDoc(ref, payload);
      } else {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
        });
      }
      setVerifyFeedback({
        type: 'ok',
        text: 'Pedido de verificação enviado! A equipa AngolaMarket irá analisar os dados.',
      });
      await onRefreshAccount();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `verifications/${user.uid}`);
    } finally {
      setSubmittingVerify(false);
    }
  };

  const handleSavePromotions = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPrefs(true);
    setPrefsNotice('');
    try {
      await setDoc(
        doc(db, 'users', user.uid, 'private', 'info'),
        {
          uid: user.uid,
          email: user.email || '',
          promoAlerts,
          newsUpdates,
          orderAlerts,
          affiliateTips,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setPrefsNotice('Preferências de promoções e novidades atualizadas.');
      await onRefreshAccount();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/private/info`);
    } finally {
      setSavingPrefs(false);
    }
  };

  if (mode === 'verify') {
    const status = verification?.status;
    return (
      <section className="max-w-4xl mx-auto px-3.5 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
        <div className="border-b border-[#D9E2F3] pb-6">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#0B4FD9]">
            Definições da Conta · Segurança
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F1E3D] mt-1">
            Verificar Minha Conta
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Aumenta a confiança dos compradores e desbloqueia limites superiores de venda e saque.
          </p>
        </div>

        {/* Current Status Card */}
        <div
          className={`rounded-2xl border p-5 flex items-start gap-4 ${
            status === 'verified'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : status === 'pending'
                ? 'bg-[#EFF4FF] border-[#BFDBFE] text-[#0F1E3D]'
                : status === 'rejected'
                  ? 'bg-rose-50 border-rose-200 text-rose-950'
                  : 'bg-white border-[#D9E2F3] text-[#0F1E3D]'
          }`}
        >
          {status === 'verified' ? (
            <BadgeCheck className="w-7 h-7 text-emerald-700 shrink-0 mt-0.5" />
          ) : status === 'pending' ? (
            <Clock className="w-7 h-7 text-[#0B4FD9] shrink-0 mt-0.5" />
          ) : status === 'rejected' ? (
            <XCircle className="w-7 h-7 text-rose-700 shrink-0 mt-0.5" />
          ) : (
            <ShieldAlert className="w-7 h-7 text-[#0B4FD9] shrink-0 mt-0.5" />
          )}
          <div className="space-y-1">
            <div className="font-display text-base font-bold">
              {status === 'verified'
                ? 'Conta Verificada'
                : status === 'pending'
                  ? 'Verificação em Análise'
                  : status === 'rejected'
                    ? 'Verificação Rejeitada — Corrige e reenvia'
                    : 'Conta Ainda Não Verificada'}
            </div>
            <p className="text-xs opacity-85 leading-relaxed">
              {status === 'verified'
                ? 'A tua identidade foi confirmada pela administração do AngolaMarket.'
                : status === 'pending'
                  ? 'Recebemos os teus dados e estamos a validar a documentação enviada.'
                  : status === 'rejected'
                    ? verification?.reviewNote || 'Verifica os dados do BI/NIF e volta a submeter.'
                    : `E-mail Google ${user.emailVerified ? 'verificado' : 'por verificar'} (${user.email}). Submete o teu BI ou NIF abaixo para obter o selo de confiança.`}
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSubmitVerification}
          className="bg-white border border-[#D9E2F3] rounded-2xl p-6 space-y-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
                Tipo de Titular
              </label>
              <select
                disabled={status === 'verified'}
                value={accountType}
                onChange={(e) => setAccountType(e.target.value as 'particular' | 'empresa')}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F3] text-sm bg-white disabled:bg-[#F5F8FF] focus:outline-none focus:border-[#0B4FD9]"
              >
                <option value="particular">Particular (Pessoa Singular)</option>
                <option value="empresa">Empresa / Loja Comercial</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
                {accountType === 'empresa' ? 'NIF da Empresa' : 'Número do BI / NIF'}
              </label>
              <input
                type="text"
                required
                disabled={status === 'verified'}
                maxLength={40}
                value={documentNumber}
                onChange={(e) => setDocumentNumber(e.target.value)}
                placeholder={accountType === 'empresa' ? 'Ex: 5417000000' : 'Ex: 004512389LA042'}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F3] text-sm font-mono disabled:bg-[#F5F8FF] focus:outline-none focus:border-[#0B4FD9]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
                Telefone de Contacto (+244)
              </label>
              <input
                type="tel"
                required
                disabled={status === 'verified'}
                maxLength={30}
                value={verifyPhone}
                onChange={(e) => setVerifyPhone(e.target.value)}
                placeholder="+244 923 000 000"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F3] text-sm disabled:bg-[#F5F8FF] focus:outline-none focus:border-[#0B4FD9]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">Província</label>
              <select
                disabled={status === 'verified'}
                value={verifyProvince}
                onChange={(e) => setVerifyProvince(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F3] text-sm bg-white disabled:bg-[#F5F8FF] focus:outline-none focus:border-[#0B4FD9]"
              >
                {ANGOLA_PROVINCES.map((prov) => (
                  <option key={prov} value={prov}>
                    {prov}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {status !== 'verified' && (
            <div>
              <label className="block text-xs font-semibold text-[#0F1E3D] mb-1.5">
                Foto do Documento (BI ou Alvará — opcional)
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleUploadVerificationDoc}
                className="sr-only"
                id="verify-doc-upload"
              />
              <label
                htmlFor="verify-doc-upload"
                className="flex items-center justify-center gap-2 border border-dashed border-[#93C5FD] rounded-xl p-4 bg-[#F5F8FF] hover:border-[#0B4FD9] cursor-pointer text-xs font-semibold text-[#0F1E3D]"
              >
                <ImagePlus className="w-4 h-4 text-[#0B4FD9]" />
                <span>
                  {uploadingDoc
                    ? 'A enviar documento...'
                    : docPhotoUrl
                      ? 'Documento anexado (clica para substituir)'
                      : 'Anexar foto do BI / Comprovativo'}
                </span>
              </label>
              {docPhotoUrl && (
                <div className="mt-2.5 flex items-center gap-3 p-2.5 rounded-lg border border-[#D9E2F3] bg-[#F5F8FF]">
                  <ResolvedImage
                    src={docPhotoUrl}
                    alt="Pré-visualização do documento"
                    className="w-16 h-12 rounded-md object-cover border border-[#D9E2F3] bg-white shrink-0"
                  />
                  <span className="text-[11px] text-emerald-800 font-medium">
                    Imagem do documento carregada e pronta a submeter.
                  </span>
                </div>
              )}
            </div>
          )}

          {verifyFeedback && (
            <div
              className={`text-xs p-3 rounded-lg border ${
                verifyFeedback.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {verifyFeedback.text}
            </div>
          )}

          {status !== 'verified' && (
            <button
              type="submit"
              disabled={submittingVerify || uploadingDoc}
              className="w-full sm:w-auto px-6 py-3 rounded-lg bg-[#0B4FD9] text-white text-sm font-semibold hover:bg-[#083BA8] disabled:opacity-50 cursor-pointer min-h-[44px]"
            >
              {submittingVerify
                ? 'A enviar...'
                : status === 'pending'
                  ? 'Atualizar Dados da Verificação'
                  : 'Submeter Verificação'}
            </button>
          )}
        </form>
      </section>
    );
  }

  if (mode === 'promotions') {
    return (
      <section className="max-w-4xl mx-auto px-3.5 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
        <div className="border-b border-[#D9E2F3] pb-6">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#0B4FD9]">
            Definições da Conta · Comunicação
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F1E3D] mt-1">
            Promoções e Novidades
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Escolhe que alertas, cupons e campanhas queres receber da AngolaMarket.
          </p>
        </div>

        <div className="bg-[#0B4FD9] text-white rounded-2xl p-6 space-y-2 shadow-sm">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#BFDBFE] uppercase tracking-wider">
            <Sparkles className="w-4 h-4" />
            <span>Campanhas Ativas</span>
          </div>
          <h2 className="font-display text-xl font-bold">
            Usa o cupão BEMVINDO10 e recebe 10% de desconto na tua compra!
          </h2>
          <p className="text-xs text-white/85">
            Podes consultar todos os descontos disponíveis em Compras → Meus Cupons.
          </p>
        </div>

        <form
          onSubmit={handleSavePromotions}
          className="bg-white border border-[#D9E2F3] rounded-2xl p-6 space-y-5"
        >
          <div className="flex items-center gap-2 pb-2 border-b border-[#EFF4FF]">
            <BellRing className="w-5 h-5 text-[#0B4FD9]" />
            <h2 className="font-display text-lg font-bold text-[#0F1E3D]">
              Preferências de Notificações
            </h2>
          </div>

          <div className="divide-y divide-[#EFF4FF]">
            {[
              {
                label: 'Promoções e Cupons Exclusivos',
                desc: 'Alertas sobre descontos relâmpago, cupons e ofertas da semana.',
                checked: promoAlerts,
                onChange: setPromoAlerts,
              },
              {
                label: 'Novidades e Novos Produtos',
                desc: 'Lançamentos de lojas verificadas e novos cursos da AngolaMarket Academy.',
                checked: newsUpdates,
                onChange: setNewsUpdates,
              },
              {
                label: 'Atualizações de Encomendas e Vendas',
                desc: 'Notificações sobre estado de entrega, pagamentos e novos pedidos.',
                checked: orderAlerts,
                onChange: setOrderAlerts,
              },
              {
                label: 'Oportunidades para Afiliados',
                desc: 'Produtos com maiores comissões (até 60%) e dicas de vendas.',
                checked: affiliateTips,
                onChange: setAffiliateTips,
              },
            ].map((item) => (
              <label
                key={item.label}
                className="py-4 flex items-center justify-between gap-4 cursor-pointer"
              >
                <div>
                  <div className="text-sm font-semibold text-[#0F1E3D]">{item.label}</div>
                  <div className="text-xs text-[#475569] mt-0.5">{item.desc}</div>
                </div>
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={(e) => item.onChange(e.target.checked)}
                  className="w-5 h-5 accent-[#0B4FD9] shrink-0"
                />
              </label>
            ))}
          </div>

          {prefsNotice && (
            <div className="flex items-center gap-2 text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{prefsNotice}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={savingPrefs}
            className="w-full sm:w-auto px-6 py-3 rounded-lg bg-[#0B4FD9] text-white text-sm font-semibold hover:bg-[#083BA8] disabled:opacity-50 cursor-pointer min-h-[44px]"
          >
            {savingPrefs ? 'A guardar...' : 'Guardar Preferências'}
          </button>
        </form>
      </section>
    );
  }

  // mode === 'profile'
  const effectiveAvatar = avatarUrl || user.photoURL || '';
  const initials = (profile?.displayName || user.displayName || 'U')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  return (
    <section className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
      <input
        ref={avatarInputRef}
        type="file"
        accept="image/*"
        onChange={handleAvatarUpload}
        className="sr-only"
        id="profile-avatar-upload"
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#D9E2F3] pb-6">
        <div className="flex items-center gap-4 min-w-0">
          <div className="relative shrink-0">
            {effectiveAvatar ? (
              <ResolvedImage
                src={effectiveAvatar}
                fallbackSrc={user.photoURL || ''}
                alt={profile?.displayName || 'Foto de perfil'}
                className="w-20 h-20 sm:w-24 sm:h-24 rounded-full object-cover border-2 border-[#0B4FD9] bg-white shadow-sm"
              />
            ) : (
              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-[#0B4FD9] text-white flex items-center justify-center font-display text-2xl font-bold border-2 border-[#BFDBFE] shadow-sm">
                {initials || 'AM'}
              </div>
            )}
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              disabled={uploadingAvatar}
              aria-label="Alterar foto de perfil"
              className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-[#0B2252] text-white border-2 border-white flex items-center justify-center hover:bg-[#0B4FD9] transition-colors cursor-pointer shadow-sm"
            >
              <Camera className="w-4 h-4" />
            </button>
          </div>

          <div className="min-w-0">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#0B4FD9]">
              Conta AngolaMarket
            </div>
            <div className="flex flex-wrap items-center gap-2.5 mt-1">
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F1E3D] truncate">
                {profile?.displayName || user.displayName || 'Meu Perfil'}
              </h1>
              {verification?.status === 'verified' && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-md">
                  <BadgeCheck className="w-3.5 h-3.5" />
                  Conta Verificada
                </span>
              )}
            </div>
            <p className="text-sm text-[#475569] mt-1 truncate">
              {user.email} · Código afiliado:{' '}
              <span className="font-mono font-semibold text-[#0F1E3D]">
                {profile?.affiliateCode || '—'}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 self-start sm:self-auto">
          {isAdminUser(user) && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0B2252] text-white text-xs font-semibold hover:bg-[#0B4FD9] transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>Painel Admin</span>
            </button>
          )}
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#D9E2F3] bg-white text-xs font-semibold text-[#0F1E3D] hover:bg-[#EFF4FF] cursor-pointer"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>Terminar Sessão</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-7 bg-white border border-[#D9E2F3] rounded-xl p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-[#0F1E3D] pb-2 border-b border-[#EFF4FF]">
            Dados Pessoais & Bancários
          </h2>

          {/* Dedicated Profile Photo Upload Card */}
          <div className="p-4 rounded-xl bg-[#F5F8FF] border border-[#D9E2F3] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              {effectiveAvatar ? (
                <ResolvedImage
                  src={effectiveAvatar}
                  fallbackSrc={user.photoURL || ''}
                  alt="Pré-visualização da foto de perfil"
                  className="w-14 h-14 rounded-full object-cover border border-[#BFDBFE] shrink-0 bg-white"
                />
              ) : (
                <div className="w-14 h-14 rounded-full bg-[#0B4FD9] text-white flex items-center justify-center font-display text-lg font-bold shrink-0">
                  {initials || 'AM'}
                </div>
              )}
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#0F1E3D]">Foto de Perfil</div>
                <div className="text-[11px] text-[#475569]">
                  Formatos JPEG, PNG ou WebP. Visível no teu perfil e menu da conta.
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                disabled={uploadingAvatar}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B4FD9] text-white text-xs font-semibold hover:bg-[#083BA8] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>
                  {uploadingAvatar
                    ? 'A enviar...'
                    : avatarUrl
                      ? 'Alterar Foto'
                      : 'Carregar Foto'}
                </span>
              </button>
              {avatarUrl && (
                <button
                  type="button"
                  onClick={handleRemoveAvatar}
                  disabled={uploadingAvatar}
                  aria-label="Remover foto de perfil"
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-rose-200 bg-white text-rose-700 text-xs font-semibold hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remover</span>
                </button>
              )}
            </div>
          </div>

          {avatarError && (
            <div className="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg p-3">
              {avatarError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
              Nome Completo
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F3] text-sm focus:outline-none focus:border-[#0B4FD9]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
                Perfil Principal
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full px-3 py-2.5 rounded-lg border border-[#D9E2F3] text-sm bg-white focus:outline-none focus:border-[#0B4FD9]"
              >
                <option value="buyer">Comprador</option>
                <option value="seller">Vendedor</option>
                <option value="affiliate">Afiliado</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
                Nome da Loja (opcional)
              </label>
              <input
                type="text"
                maxLength={80}
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                placeholder="Ex: Loja Luanda Sul"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F3] text-sm focus:outline-none focus:border-[#0B4FD9]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">Telefone</label>
              <input
                type="tel"
                maxLength={30}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+244 923 000 000"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F3] text-sm focus:outline-none focus:border-[#0B4FD9]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">Província</label>
              <select
                value={province}
                onChange={(e) => setProvince(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-[#D9E2F3] text-sm bg-white focus:outline-none focus:border-[#0B4FD9]"
              >
                {ANGOLA_PROVINCES.map((prov) => (
                  <option key={prov} value={prov}>
                    {prov}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
              IBAN (para recebimento de saques)
            </label>
            <input
              type="text"
              maxLength={40}
              value={iban}
              onChange={(e) => setIban(e.target.value)}
              placeholder="AO06 0040 0000 ..."
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F3] text-sm font-mono focus:outline-none focus:border-[#0B4FD9]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
              Endereço Principal
            </label>
            <input
              type="text"
              maxLength={240}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Rua, bairro, município..."
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F3] text-sm focus:outline-none focus:border-[#0B4FD9]"
            />
          </div>

          {profileNotice && (
            <div className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
              {profileNotice}
            </div>
          )}

          <button
            type="submit"
            disabled={savingProfile}
            className="w-full py-3 rounded-lg bg-[#0B4FD9] text-white text-sm font-semibold hover:bg-[#083BA8] disabled:opacity-50 transition-colors cursor-pointer min-h-[44px]"
          >
            {savingProfile ? 'A guardar...' : 'Guardar Dados do Perfil'}
          </button>
        </form>

        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-[#D9E2F3] rounded-xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#0F1E3D]">Resumo da Conta</h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-4 rounded-xl bg-[#F5F8FF] border border-[#EBF1FC]">
                <div className="text-xs text-[#475569]">Compras</div>
                <div className="font-display text-2xl font-bold text-[#0F1E3D] tabular-nums mt-0.5">
                  {orders.length}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-[#F5F8FF] border border-[#EBF1FC]">
                <div className="text-xs text-[#475569]">Produtos</div>
                <div className="font-display text-2xl font-bold text-[#0F1E3D] tabular-nums mt-0.5">
                  {sellerProducts.length}
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#D9E2F3] rounded-xl p-6 space-y-3">
            <h3 className="font-display text-base font-bold text-[#0F1E3D]">Ações Rápidas</h3>
            <button
              type="button"
              onClick={() => onNavigate('verify-account')}
              className="w-full flex items-center justify-between px-4 py-3 rounded-lg border border-[#D9E2F3] text-xs font-semibold text-[#0F1E3D] hover:bg-[#EFF4FF] cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <BadgeCheck className="w-4 h-4 text-[#0B4FD9]" />
                <span>Verificar minha conta</span>
              </span>
              <span className="text-[#0B4FD9]">
                {verification?.status === 'verified'
                  ? 'Verificado'
                  : verification?.status === 'pending'
                    ? 'Em análise'
                    : 'Pendente'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('addresses')}
              className="w-full flex items-center justify-between px-4 py-3 rounded-lg border border-[#D9E2F3] text-xs font-semibold text-[#0F1E3D] hover:bg-[#EFF4FF] cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#0B4FD9]" />
                <span>Gerir meus endereços</span>
              </span>
              <span className="text-[#0B4FD9]">Abrir →</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('promotions')}
              className="w-full flex items-center justify-between px-4 py-3 rounded-lg border border-[#D9E2F3] text-xs font-semibold text-[#0F1E3D] hover:bg-[#EFF4FF] cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <BellRing className="w-4 h-4 text-[#0B4FD9]" />
                <span>Promoções e novidades</span>
              </span>
              <span className="text-[#0B4FD9]">Configurar →</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
