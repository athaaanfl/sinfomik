// frontend/src/utils/imageCompress.js

export const SETTINGS_IMAGE_PRESETS = {
  school_logo: {
    maxWidth: 512,
    maxHeight: 512,
    quality: 0.85,
    maxRawBytes: 15 * 1024 * 1024,
    maxOutputBytes: 2 * 1024 * 1024
  },
  login_background: {
    maxWidth: 1600,
    maxHeight: 1200,
    quality: 0.82,
    maxRawBytes: 15 * 1024 * 1024,
    maxOutputBytes: 5 * 1024 * 1024
  },
  favicon: {
    maxWidth: 128,
    maxHeight: 128,
    quality: 0.9,
    maxRawBytes: 5 * 1024 * 1024,
    maxOutputBytes: 2 * 1024 * 1024
  }
};

export const computeTargetDimensions = (srcWidth, srcHeight, maxWidth, maxHeight) => {
  if (!Number.isFinite(srcWidth) || !Number.isFinite(srcHeight) || srcWidth <= 0 || srcHeight <= 0) {
    throw new Error('Dimensi gambar tidak valid.');
  }
  const scale = Math.min(1, maxWidth / srcWidth, maxHeight / srcHeight);
  return {
    width: Math.max(1, Math.round(srcWidth * scale)),
    height: Math.max(1, Math.round(srcHeight * scale)),
    resized: scale < 1
  };
};

export const resolveOutputFormat = (file, fieldName) => {
  const name = (file?.name || '').toLowerCase();
  const mime = (file?.type || '').toLowerCase();

  if (
    mime === 'image/x-icon' ||
    mime === 'image/vnd.microsoft.icon' ||
    name.endsWith('.ico') ||
    mime === 'image/gif' ||
    name.endsWith('.gif')
  ) {
    return { skip: true };
  }

  if (fieldName === 'favicon') {
    return { skip: false, mime: 'image/png', ext: '.png', fillWhite: false };
  }

  if (fieldName === 'login_background') {
    return { skip: false, mime: 'image/jpeg', ext: '.jpg', fillWhite: true };
  }

  // Keep PNG transparency for school_logo when source is PNG; convert JPEG/other to compact RGB JPEG
  if (mime === 'image/png' || name.endsWith('.png')) {
    return { skip: false, mime: 'image/png', ext: '.png', fillWhite: false };
  }

  return { skip: false, mime: 'image/jpeg', ext: '.jpg', fillWhite: true };
};

export const formatFileSize = (bytes) => {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const replaceExtension = (filename, newExt) => {
  const cleanName = (filename || 'image').trim() || 'image';
  const dotIdx = cleanName.lastIndexOf('.');
  const base = dotIdx > 0 ? cleanName.slice(0, dotIdx) : cleanName;
  return `${base}${newExt}`;
};

export const compressSettingsImage = async (file, fieldName) => {
  if (!file) {
    throw new Error('File gambar tidak ditemukan.');
  }

  const preset = SETTINGS_IMAGE_PRESETS[fieldName] || SETTINGS_IMAGE_PRESETS.school_logo;
  if (file.size > preset.maxRawBytes) {
    throw new Error(`Ukuran file mentah terlalu besar. Maksimal ${formatFileSize(preset.maxRawBytes)}.`);
  }

  const fmt = resolveOutputFormat(file, fieldName);
  if (fmt.skip) {
    if (file.size > preset.maxOutputBytes) {
      throw new Error(`Ukuran file terlalu besar. Maksimal ${formatFileSize(preset.maxOutputBytes)}.`);
    }
    return {
      file,
      originalSize: file.size,
      finalSize: file.size,
      compressed: false
    };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Gagal membaca file gambar. Pastikan file tidak rusak.'));
      image.src = objectUrl;
    });

    const srcWidth = img.naturalWidth || img.width;
    const srcHeight = img.naturalHeight || img.height;
    const { width, height, resized } = computeTargetDimensions(
      srcWidth,
      srcHeight,
      preset.maxWidth,
      preset.maxHeight
    );

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser tidak mendukung pemrosesan gambar kanvas.');
    }

    if (fmt.fillWhite) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) resolve(result);
          else reject(new Error('Gagal mengompres gambar.'));
        },
        fmt.mime,
        preset.quality
      );
    });

    const compressedFile = new File([blob], replaceExtension(file.name, fmt.ext), {
      type: fmt.mime,
      lastModified: Date.now()
    });

    const keepOriginal = !resized && compressedFile.size >= file.size && file.size <= preset.maxOutputBytes;
    const finalFile = keepOriginal ? file : compressedFile;

    if (finalFile.size > preset.maxOutputBytes) {
      throw new Error(
        `Ukuran hasil kompresi masih ${formatFileSize(finalFile.size)} (maksimal ${formatFileSize(preset.maxOutputBytes)}).`
      );
    }

    return {
      file: finalFile,
      originalSize: file.size,
      finalSize: finalFile.size,
      compressed: finalFile !== file,
      width,
      height
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
};
