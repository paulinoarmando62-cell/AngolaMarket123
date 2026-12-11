import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { MessageSquarePlus, Pencil, Star, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, isAdminUser, OperationType } from '../firebase';
import { VALIDATION_LIMITS, type Product, type ProductReview, type UserProfile } from '../types';

interface ProductReviewsSectionProps {
  product: Product;
  user: User | null;
  profile: UserProfile | null;
  onRequireAuth: () => Promise<void>;
  onStatsChange?: (stats: { average: number; count: number }) => void;
}

const RATING_LABELS: Record<number, string> = {
  1: 'Muito Fraco',
  2: 'Fraco',
  3: 'Razoável',
  4: 'Bom',
  5: 'Excelente',
};

function formatReviewDate(review: ProductReview): string {
  if (!review.createdAt || typeof review.createdAt.toDate !== 'function') {
    return 'Agora mesmo';
  }
  try {
    return new Intl.DateTimeFormat('pt-AO', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(review.createdAt.toDate());
  } catch {
    return '';
  }
}

export function StarRatingDisplay({
  rating,
  size = 'sm',
}: {
  rating: number;
  size?: 'sm' | 'md';
}) {
  const iconClass = size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';
  return (
    <div className="inline-flex items-center gap-0.5" aria-label={`${rating.toFixed(1)} de 5 estrelas`}>
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= Math.round(rating);
        return (
          <Star
            key={star}
            className={`${iconClass} ${
              filled ? 'fill-amber-500 text-amber-500' : 'fill-transparent text-[#CBD5E1]'
            }`}
            aria-hidden="true"
          />
        );
      })}
    </div>
  );
}

export function ProductReviewsSection({
  product,
  user,
  profile,
  onRequireAuth,
  onStatsChange,
}: ProductReviewsSectionProps) {
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [loading, setLoading] = useState(true);

  // Form State
  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [comment, setComment] = useState('');
  const [editing, setEditing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    try {
      const q = query(
        collection(db, 'products', product.id, 'reviews'),
        orderBy('createdAt', 'desc'),
        limit(30)
      );
      const snap = await getDocs(q);
      const list: ProductReview[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ProductReview, 'id'>),
      }));
      setReviews(list);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `products/${product.id}/reviews`);
    } finally {
      setLoading(false);
    }
  }, [product.id]);

  useEffect(() => {
    setFeedback(null);
    setEditing(false);
    setConfirmDeleteId(null);
    setComment('');
    setRating(5);
    loadReviews();
  }, [loadReviews]);

  const stats = useMemo(() => {
    const count = reviews.length;
    const breakdown: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    if (count === 0) {
      return { average: 0, count: 0, breakdown };
    }
    let sum = 0;
    for (const r of reviews) {
      const clamped = Math.min(5, Math.max(1, Math.round(r.rating)));
      sum += clamped;
      breakdown[clamped] = (breakdown[clamped] || 0) + 1;
    }
    return {
      average: sum / count,
      count,
      breakdown,
    };
  }, [reviews]);

  useEffect(() => {
    onStatsChange?.({ average: stats.average, count: stats.count });
  }, [stats.average, stats.count, onStatsChange]);

  const myReview = useMemo(
    () => (user ? reviews.find((r) => r.authorId === user.uid || r.id === user.uid) ?? null : null),
    [reviews, user]
  );

  const isSeller = Boolean(user && user.uid === product.sellerId);
  const adminAuthorized = isAdminUser(user);

  const startEditingMine = () => {
    if (!myReview) return;
    setRating(myReview.rating);
    setComment(myReview.comment);
    setEditing(true);
    setFeedback(null);
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!user) {
      await onRequireAuth();
      return;
    }
    if (isSeller) {
      setFeedback({ type: 'err', text: 'Os vendedores não podem avaliar os próprios produtos.' });
      return;
    }

    const cleanComment = comment.trim();
    if (cleanComment.length < VALIDATION_LIMITS.reviewCommentMin) {
      setFeedback({
        type: 'err',
        text: `Escreve pelo menos ${VALIDATION_LIMITS.reviewCommentMin} caracteres no comentário.`,
      });
      return;
    }
    if (cleanComment.length > VALIDATION_LIMITS.reviewCommentMax) {
      setFeedback({
        type: 'err',
        text: `O comentário não pode ultrapassar ${VALIDATION_LIMITS.reviewCommentMax} caracteres.`,
      });
      return;
    }

    const cleanRating = Math.min(5, Math.max(1, Math.round(rating)));
    const rawName = (profile?.displayName || user.displayName || 'Cliente AngolaMarket').trim();
    const cleanAuthorName = (rawName.length >= 2 ? rawName : 'Cliente AngolaMarket').slice(0, 80);

    setSubmitting(true);
    const reviewRef = doc(db, 'products', product.id, 'reviews', user.uid);
    try {
      if (myReview) {
        await updateDoc(reviewRef, {
          authorName: cleanAuthorName,
          rating: cleanRating,
          comment: cleanComment,
          updatedAt: serverTimestamp(),
        });
        setFeedback({ type: 'ok', text: 'A tua avaliação foi atualizada.' });
      } else {
        await setDoc(reviewRef, {
          productId: product.id,
          authorId: user.uid,
          authorName: cleanAuthorName,
          rating: cleanRating,
          comment: cleanComment,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setFeedback({ type: 'ok', text: 'Avaliação publicada. Obrigado pelo teu feedback.' });
      }
      setEditing(false);
      setComment('');
      setRating(5);
      await loadReviews();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `products/${product.id}/reviews/${user.uid}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    if (!user) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await deleteDoc(doc(db, 'products', product.id, 'reviews', reviewId));
      setConfirmDeleteId(null);
      setEditing(false);
      setComment('');
      setFeedback({ type: 'ok', text: 'Avaliação removida.' });
      await loadReviews();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `products/${product.id}/reviews/${reviewId}`);
    } finally {
      setSubmitting(false);
    }
  };

  const activeStarPreview = hoverRating || rating;

  return (
    <section id="pdp-reviews" className="border-t border-[#D9E2F3] bg-[#F5F8FF] p-6 md:p-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-[#0B4FD9]">
            Avaliações de Compradores
          </div>
          <div className="mt-2 flex items-center gap-3">
            <span className="font-display text-3xl font-bold text-[#0F1E3D] tabular-nums">
              {stats.count > 0 ? stats.average.toFixed(1) : '—'}
            </span>
            <div>
              <StarRatingDisplay rating={stats.average} size="md" />
              <div className="text-xs text-[#475569] mt-0.5 tabular-nums">
                {stats.count === 0
                  ? 'Sem avaliações ainda'
                  : stats.count === 1
                    ? '1 avaliação de comprador'
                    : `${stats.count} avaliações de compradores`}
              </div>
            </div>
          </div>
        </div>

        {stats.count > 0 && (
          <div className="w-full md:max-w-xs space-y-1.5">
            {[5, 4, 3, 2, 1].map((star) => {
              const countForStar = stats.breakdown[star] || 0;
              const pct = Math.round((countForStar / stats.count) * 100);
              return (
                <div key={star} className="flex items-center gap-2 text-xs text-[#475569] tabular-nums">
                  <span className="w-7 text-right font-medium">{star} ★</span>
                  <div className="flex-1 h-2 rounded-full bg-[#D9E2F3] overflow-hidden">
                    <div
                      className="h-full bg-amber-500 rounded-full transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-7 text-right">{countForStar}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Review Composer / Gate */}
      <div className="bg-white border border-[#D9E2F3] rounded-xl p-5">
        {!user ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-sm font-semibold text-[#0F1E3D]">
                Já compraste ou usaste este artigo?
              </div>
              <p className="text-xs text-[#475569] mt-0.5">
                Inicia sessão para partilhar a tua classificação e ajudar outros compradores em Angola.
              </p>
            </div>
            <button
              type="button"
              onClick={onRequireAuth}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0B4FD9] text-white text-xs font-semibold hover:bg-[#083BA8] transition-colors whitespace-nowrap cursor-pointer min-h-[40px]"
            >
              <MessageSquarePlus className="w-4 h-4" aria-hidden="true" />
              <span>Entrar para Avaliar</span>
            </button>
          </div>
        ) : isSeller ? (
          <p className="text-xs text-[#475569]">
            Estás a visualizar o teu próprio anúncio. Para garantir a transparência, vendedores não podem avaliar os próprios produtos.
          </p>
        ) : myReview && !editing ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
                  A tua avaliação publicada
                </span>
                <StarRatingDisplay rating={myReview.rating} size="sm" />
              </div>
              <p className="text-sm text-[#0F1E3D] line-clamp-2">{myReview.comment}</p>
            </div>
            <button
              type="button"
              onClick={startEditingMine}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D9E2F3] bg-[#F5F8FF] text-xs font-semibold text-[#0F1E3D] hover:border-[#0B4FD9] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Editar Avaliação</span>
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmitReview} className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-[#0F1E3D]">
                  {editing ? 'Editar a tua avaliação' : 'Deixar uma avaliação'}
                </div>
                <p className="text-xs text-[#475569]">
                  Classifica de 1 a 5 estrelas e descreve a qualidade e entrega do produto.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div
                  className="flex items-center gap-1"
                  onMouseLeave={() => setHoverRating(0)}
                  role="radiogroup"
                  aria-label="Classificação por estrelas"
                >
                  {[1, 2, 3, 4, 5].map((star) => {
                    const active = star <= activeStarPreview;
                    return (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating(star)}
                        onMouseEnter={() => setHoverRating(star)}
                        aria-label={`${star} ${star === 1 ? 'estrela' : 'estrelas'}`}
                        aria-checked={rating === star}
                        role="radio"
                        className="p-1 rounded hover:scale-110 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B4FD9]"
                      >
                        <Star
                          className={`w-6 h-6 ${
                            active
                              ? 'fill-amber-500 text-amber-500'
                              : 'fill-transparent text-[#CBD5E1]'
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                    );
                  })}
                </div>
                <span className="text-xs font-semibold text-[#0F1E3D] min-w-[76px]">
                  {RATING_LABELS[activeStarPreview]}
                </span>
              </div>
            </div>

            <div>
              <textarea
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                minLength={VALIDATION_LIMITS.reviewCommentMin}
                maxLength={VALIDATION_LIMITS.reviewCommentMax}
                placeholder="Ex.: Chegou rápido em Luanda, embalagem original e exatamente como nas fotos..."
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#F5F8FF] border border-[#D9E2F3] text-sm text-[#0F1E3D] focus:outline-none focus:border-[#0B4FD9]"
                required
              />
              <div className="mt-1 flex items-center justify-between text-[11px] text-[#64748B] tabular-nums">
                <span>Mínimo {VALIDATION_LIMITS.reviewCommentMin} caracteres</span>
                <span>
                  {comment.length}/{VALIDATION_LIMITS.reviewCommentMax}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3">
              {editing && (
                <button
                  type="button"
                  onClick={() => {
                    setEditing(false);
                    setComment('');
                    setRating(5);
                  }}
                  className="px-4 py-2 rounded-lg border border-[#D9E2F3] text-xs font-semibold text-[#475569] hover:text-[#0F1E3D] cursor-pointer"
                >
                  Cancelar
                </button>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-lg bg-[#0B4FD9] text-white text-xs font-semibold hover:bg-[#083BA8] disabled:opacity-50 transition-colors cursor-pointer min-h-[40px]"
              >
                {submitting
                  ? 'A guardar...'
                  : editing
                    ? 'Guardar Alterações'
                    : 'Publicar Avaliação'}
              </button>
            </div>
          </form>
        )}

        {feedback && (
          <div
            role="status"
            className={`mt-3 text-xs font-medium px-3 py-2 rounded-lg border ${
              feedback.type === 'ok'
                ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                : 'bg-rose-50 text-rose-900 border-rose-200'
            }`}
          >
            {feedback.text}
          </div>
        )}
      </div>

      {/* Reviews List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((slot) => (
            <div key={slot} className="bg-white border border-[#D9E2F3] rounded-xl p-4 animate-pulse space-y-2">
              <div className="h-3.5 w-36 bg-[#EBF1FC] rounded" />
              <div className="h-3 w-full bg-[#EBF1FC] rounded" />
            </div>
          ))}
        </div>
      ) : reviews.length === 0 ? (
        <div className="bg-white border border-[#D9E2F3] rounded-xl p-8 text-center">
          <Star className="w-7 h-7 text-[#CBD5E1] mx-auto mb-2" strokeWidth={1.5} />
          <p className="text-sm font-semibold text-[#0F1E3D]">Ainda não existem avaliações</p>
          <p className="text-xs text-[#475569] mt-1">
            Sê o primeiro comprador a classificar este produto e ajudar a comunidade AngolaMarket.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {reviews.map((review) => {
            const isMine = Boolean(user && review.authorId === user.uid);
            const canDelete = isMine || adminAuthorized;
            return (
              <article
                key={review.id}
                className="bg-white border border-[#D9E2F3] rounded-xl p-4 sm:p-5 space-y-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#0F1E3D]">
                        {review.authorName}
                      </span>
                      {isMine && (
                        <span className="text-[11px] font-semibold text-[#0B4FD9]">
                          · Tua avaliação
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-2.5">
                      <StarRatingDisplay rating={review.rating} size="sm" />
                      <span className="text-[11px] text-[#64748B]">
                        {formatReviewDate(review)}
                      </span>
                    </div>
                  </div>

                  {canDelete && (
                    <div className="flex items-center gap-2">
                      {isMine && (
                        <button
                          type="button"
                          onClick={startEditingMine}
                          aria-label="Editar avaliação"
                          className="p-1.5 rounded-lg text-[#475569] hover:text-[#0F1E3D] hover:bg-[#EFF4FF] transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {confirmDeleteId === review.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDeleteReview(review.id)}
                            disabled={submitting}
                            className="px-2.5 py-1 rounded bg-rose-700 text-white text-[11px] font-semibold hover:bg-rose-800 cursor-pointer"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded border border-[#D9E2F3] text-[11px] font-medium text-[#475569] cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(review.id)}
                          aria-label="Eliminar avaliação"
                          className="p-1.5 rounded-lg text-[#64748B] hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <p className="text-sm text-[#334155] leading-relaxed whitespace-pre-line">
                  {review.comment}
                </p>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
