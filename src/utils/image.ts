import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { auth, db } from '../firebase';

const MAX_FIRESTORE_DATA_URL_LENGTH = 440_000;

const mediaDataCache = new Map<string, string>();
const mediaInFlight = new Map<string, Promise<string>>();

export function isSupportedImageFile(file: File): boolean {
  if (file.type && file.type.startsWith('image/')) {
    return true;
  }
  return /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(file.name);
}

function extractReadableError(raw: unknown): string {
  if (!raw) return '';
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed || trimmed === '[object Object]') return '';
    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed) as Record<string, unknown>;
        const nested = extractReadableError(parsed.error ?? parsed.message);
        if (nested) return nested;
      } catch {
        // Ignore invalid JSON string
      }
    }
    return trimmed;
  }
  if (raw instanceof Error) {
    return extractReadableError(raw.message);
  }
  if (typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    return (
      extractReadableError(obj.message) ||
      extractReadableError(obj.error) ||
      extractReadableError(obj.details) ||
      extractReadableError(obj.statusText) ||
      ''
    );
  }
  return '';
}

export function formatUploadError(err: unknown, fallback: string): string {
  const readable = extractReadableError(err);
  if (!readable) return fallback;
  if (readable.toLowerCase().includes('permission')) {
    return 'Sem permissão para enviar a imagem. Verifica se iniciaste sessão com a tua conta Google.';
  }
  if (readable.toLowerCase().includes('quota')) {
    return 'Limite diário de envio atingido. Tenta novamente mais tarde.';
  }
  return readable;
}

function readFileAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:')) {
        resolve(reader.result);
      } else {
        reject(new Error('Não foi possível ler a imagem selecionada.'));
      }
    };
    reader.onerror = () => reject(new Error('Falha ao ler a imagem selecionada.'));
    reader.readAsDataURL(blob);
  });
}

function dataUrlToBlob(dataUrl: string, fallbackType = 'image/jpeg'): Blob {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    return new Blob([], { type: fallbackType });
  }
  const header = dataUrl.slice(0, commaIdx);
  const mimeMatch = header.match(/^data:([^;]+);base64$/i);
  const mime = mimeMatch ? mimeMatch[1] : fallbackType;
  const binary = atob(dataUrl.slice(commaIdx + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

async function loadImageSource(
  file: File
): Promise<{
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width || 800,
        height: bitmap.height || 600,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('decode_error'));
      el.src = objectUrl;
    });
    return {
      width: img.naturalWidth || 800,
      height: img.naturalHeight || 600,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch {
    URL.revokeObjectURL(objectUrl);
    const dataUrl = await readFileAsDataUrl(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(new Error('Formato de imagem não suportado pelo navegador. Usa JPEG, PNG ou WebP.'));
      el.src = dataUrl;
    });
    return {
      width: img.naturalWidth || 800,
      height: img.naturalHeight || 600,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      cleanup: () => {},
    };
  }
}

async function compressImageForStorage(
  file: File,
  maxDim = 960
): Promise<{ dataUrl: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; blob: Blob }> {
  let source: Awaited<ReturnType<typeof loadImageSource>>;
  try {
    source = await loadImageSource(file);
  } catch (err) {
    if (
      file.size <= 310 * 1024 &&
      (file.type === 'image/jpeg' || file.type === 'image/png' || file.type === 'image/webp')
    ) {
      const directDataUrl = await readFileAsDataUrl(file);
      if (directDataUrl.length <= MAX_FIRESTORE_DATA_URL_LENGTH) {
        return {
          dataUrl: directDataUrl,
          mimeType: file.type,
          blob: file,
        };
      }
    }
    throw err;
  }

  try {
    let targetMax = Math.min(maxDim, 960);
    const qualities = [0.82, 0.72, 0.6, 0.46, 0.34];
    let lastDataUrl = '';

    for (const quality of qualities) {
      let width = source.width;
      let height = source.height;
      if (width > targetMax || height > targetMax) {
        if (width >= height) {
          height = Math.max(1, Math.round((height * targetMax) / width));
          width = targetMax;
        } else {
          width = Math.max(1, Math.round((width * targetMax) / height));
          height = targetMax;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        break;
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      source.draw(ctx, width, height);

      const candidateUrl = canvas.toDataURL('image/jpeg', quality);
      if (candidateUrl && candidateUrl.startsWith('data:image/jpeg;base64,')) {
        lastDataUrl = candidateUrl;
        if (candidateUrl.length <= MAX_FIRESTORE_DATA_URL_LENGTH) {
          return {
            dataUrl: candidateUrl,
            mimeType: 'image/jpeg',
            blob: dataUrlToBlob(candidateUrl, 'image/jpeg'),
          };
        }
      }
      targetMax = Math.max(240, Math.round(targetMax * 0.72));
    }

    if (lastDataUrl && lastDataUrl.length <= MAX_FIRESTORE_DATA_URL_LENGTH) {
      return {
        dataUrl: lastDataUrl,
        mimeType: 'image/jpeg',
        blob: dataUrlToBlob(lastDataUrl, 'image/jpeg'),
      };
    }

    throw new Error('A imagem escolhida é demasiado grande. Escolhe uma foto mais leve.');
  } finally {
    source.cleanup();
  }
}

async function parseUploadResponse(
  res: Response
): Promise<{ url?: string; error?: string; isJson: boolean }> {
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    return { isJson: false };
  }
  try {
    const data = (await res.json()) as { url?: unknown; error?: unknown; message?: unknown };
    return {
      url: typeof data.url === 'string' ? data.url : undefined,
      error: extractReadableError(data.error ?? data.message),
      isJson: true,
    };
  } catch {
    return { isJson: false };
  }
}

async function uploadToServerFallback(blob: Blob, dataUrl: string): Promise<string> {
  try {
    const rawRes = await fetch('/api/upload', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': blob.type || 'image/jpeg',
        Accept: 'application/json',
      },
      body: blob,
    });
    const parsedRaw = await parseUploadResponse(rawRes);
    if (rawRes.ok && parsedRaw.url) {
      return parsedRaw.url;
    }
    if (parsedRaw.isJson && parsedRaw.error && rawRes.status === 400) {
      throw new Error(parsedRaw.error);
    }
  } catch (err) {
    const msg = extractReadableError(err);
    if (msg.startsWith('Formato')) {
      throw new Error(msg);
    }
  }

  const jsonRes = await fetch('/api/upload', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ dataUrl }),
  });

  const parsedJson = await parseUploadResponse(jsonRes);
  if (jsonRes.ok && parsedJson.url) {
    return parsedJson.url;
  }

  if (parsedJson.error) {
    throw new Error(parsedJson.error);
  }

  throw new Error(
    `Não foi possível concluir o envio da imagem (código ${jsonRes.status || 'rede'}). Tenta novamente.`
  );
}

function generateMediaId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `m_${crypto.randomUUID().replace(/-/g, '')}`;
  }
  return `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export interface UploadImageOptions {
  maxDim?: number;
  visibility?: 'public' | 'private';
}

export async function uploadImageFile(
  file: File,
  maxDimOrOptions: number | UploadImageOptions = 960
): Promise<string> {
  const options: UploadImageOptions =
    typeof maxDimOrOptions === 'number' ? { maxDim: maxDimOrOptions } : maxDimOrOptions;
  const maxDim = options.maxDim ?? 960;
  const visibility = options.visibility ?? 'public';

  if (!isSupportedImageFile(file)) {
    throw new Error('Seleciona um ficheiro de imagem válido (JPEG, PNG ou WebP).');
  }

  const { dataUrl, mimeType, blob } = await compressImageForStorage(file, maxDim);

  const currentUser = auth.currentUser;
  if (currentUser) {
    const mediaId = generateMediaId();
    try {
      await setDoc(doc(db, 'media', mediaId), {
        ownerId: currentUser.uid,
        visibility,
        mimeType,
        dataUrl,
        createdAt: serverTimestamp(),
      });
      mediaDataCache.set(mediaId, dataUrl);
      return `media://${mediaId}`;
    } catch (err) {
      throw new Error(
        formatUploadError(err, 'Erro ao guardar a imagem na conta. Tenta novamente.')
      );
    }
  }

  return uploadToServerFallback(blob, dataUrl);
}

export function extractMediaId(url?: string | null): string | null {
  if (!url || !url.startsWith('media://')) return null;
  const id = url.slice('media://'.length).trim();
  return /^[a-zA-Z0-9_-]{1,128}$/.test(id) ? id : null;
}

export async function resolveMediaUrl(url?: string | null): Promise<string> {
  if (!url) return '';
  const mediaId = extractMediaId(url);
  if (!mediaId) return url;

  const cached = mediaDataCache.get(mediaId);
  if (cached) return cached;

  const existingPromise = mediaInFlight.get(mediaId);
  if (existingPromise) return existingPromise;

  const promise = getDoc(doc(db, 'media', mediaId))
    .then((snap) => {
      if (snap.exists()) {
        const data = snap.data() as { dataUrl?: unknown };
        if (typeof data.dataUrl === 'string' && data.dataUrl.startsWith('data:image/')) {
          mediaDataCache.set(mediaId, data.dataUrl);
          return data.dataUrl;
        }
      }
      return '';
    })
    .catch(() => '')
    .finally(() => {
      mediaInFlight.delete(mediaId);
    });

  mediaInFlight.set(mediaId, promise);
  return promise;
}

export function useResolvedImageUrl(src?: string | null): {
  resolvedSrc: string;
  isLoading: boolean;
} {
  const mediaId = extractMediaId(src);
  const initialCached = mediaId ? mediaDataCache.get(mediaId) || '' : src || '';
  const [resolvedSrc, setResolvedSrc] = useState<string>(initialCached);
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(mediaId && !initialCached));

  useEffect(() => {
    if (!src) {
      setResolvedSrc('');
      setIsLoading(false);
      return;
    }
    if (!mediaId) {
      setResolvedSrc(src);
      setIsLoading(false);
      return;
    }

    const cached = mediaDataCache.get(mediaId);
    if (cached) {
      setResolvedSrc(cached);
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    setResolvedSrc('');
    setIsLoading(true);

    resolveMediaUrl(src).then((url) => {
      if (!cancelled) {
        setResolvedSrc(url);
        setIsLoading(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [src, mediaId]);

  return { resolvedSrc, isLoading };
}
