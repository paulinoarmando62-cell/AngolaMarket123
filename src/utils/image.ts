export function isSupportedImageFile(file: File): boolean {
  if (file.type && file.type.startsWith('image/')) {
    return true;
  }
  return /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(file.name);
}

function readFileAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Não foi possível ler o ficheiro selecionado.'));
      }
    };
    reader.onerror = () => reject(new Error('Falha ao ler a imagem selecionada.'));
    reader.readAsDataURL(blob);
  });
}

async function loadImageSource(
  file: File
): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; cleanup: () => void }> {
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

export async function compressImageToJpegBlob(file: File, maxDim = 960): Promise<Blob> {
  let source: Awaited<ReturnType<typeof loadImageSource>>;
  try {
    source = await loadImageSource(file);
  } catch (err) {
    if (
      file.size <= 10 * 1024 * 1024 &&
      ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)
    ) {
      return file;
    }
    throw err;
  }

  try {
    let targetMax = maxDim;
    const qualities = [0.84, 0.72, 0.58];
    let lastBlob: Blob = file;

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
        return file;
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      source.draw(ctx, width, height);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', quality)
      );
      if (blob && blob.size > 0) {
        lastBlob = blob;
        if (blob.size <= 950 * 1024) {
          return blob;
        }
      }
      targetMax = Math.round(targetMax * 0.75);
    }

    return lastBlob;
  } finally {
    source.cleanup();
  }
}

async function parseUploadResponse(res: Response): Promise<{ url?: string; error?: string; isJson: boolean }> {
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    return { isJson: false };
  }
  try {
    const data = (await res.json()) as { url?: string; error?: string };
    return { url: data.url, error: data.error, isJson: true };
  } catch {
    return { isJson: false };
  }
}

export async function uploadImageFile(file: File, maxDim = 960): Promise<string> {
  if (!isSupportedImageFile(file)) {
    throw new Error('Seleciona um ficheiro de imagem válido (JPEG, PNG ou WebP).');
  }

  const payloadBlob = await compressImageToJpegBlob(file, maxDim);

  // Attempt 1: fast raw binary upload
  try {
    const rawRes = await fetch('/api/upload', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': payloadBlob.type || 'image/jpeg',
        Accept: 'application/json',
      },
      body: payloadBlob,
    });
    const parsedRaw = await parseUploadResponse(rawRes);
    if (rawRes.ok && parsedRaw.url) {
      return parsedRaw.url;
    }
    if (parsedRaw.isJson && parsedRaw.error && rawRes.status === 400) {
      throw new Error(parsedRaw.error);
    }
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Formato')) {
      throw err;
    }
    // Fall through to JSON base64 upload fallback
  }

  // Attempt 2: JSON base64 upload (resilient behind proxies that filter raw binary image POSTs)
  const dataUrl = await readFileAsDataUrl(payloadBlob);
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
    `Falha ao enviar imagem para o servidor (código ${jsonRes.status || 'rede'}). Tenta novamente.`
  );
}
