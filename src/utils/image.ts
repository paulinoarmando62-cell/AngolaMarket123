export async function compressImageToJpegBlob(file: File, maxDim = 600): Promise<Blob> {
  const imageUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Não foi possível ler a imagem selecionada.'));
      el.src = imageUrl;
    });

    let width = img.naturalWidth || 600;
    let height = img.naturalHeight || 600;
    if (width > maxDim || height > maxDim) {
      if (width >= height) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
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
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.86)
    );
    return blob || file;
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}

export async function uploadImageFile(file: File, maxDim = 600): Promise<string> {
  const compressed = await compressImageToJpegBlob(file, maxDim);
  const contentType = compressed.type || 'image/jpeg';
  const res = await fetch('/api/upload', {
    method: 'POST',
    headers: { 'Content-Type': contentType },
    body: compressed,
  });
  const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !data.url) {
    throw new Error(data.error || 'Não foi possível enviar a imagem para o servidor.');
  }
  return data.url;
}
