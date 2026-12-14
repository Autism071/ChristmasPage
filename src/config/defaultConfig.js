import {
  clearAllLocalMedia,
  clearLocalPhotos,
  loadLocalPhotos,
  saveLocalPhotos,
} from './localMediaStore.js';

const STORAGE_KEY = 'aurora_gesture_christmas_tree_v1';

export const THEMES = {
  classic: {
    id: 'classic',
    label: '经典暖金',
    foliageColors: ['#0b3d26', '#125937', '#1a7549', '#258c59'],
    snowTipColor: '#dff4ff',
    treeColors: ['#15804d', '#22b56e', '#ffd166', '#fff2c2', '#ff4d6d'],
    ribbonColor: '#ffd978',
    garlandColor: '#f5c451',
    ornamentColors: ['#e63946', '#ffd166', '#fff1c9', '#d4a373', '#2ec4b6'],
    auroraColorA: '#38f2d0',
    auroraColorB: '#5b7cfa',
    auroraColorC: '#f472b6',
    groundGlow: '#ffcf70',
  },
  aurora: {
    id: 'aurora',
    label: '冰雪极光',
    foliageColors: ['#133b5c', '#1e5478', '#2f769c', '#5fa8d3'],
    snowTipColor: '#f0f9ff',
    treeColors: ['#38bdf8', '#7dd3fc', '#e0f2fe', '#a5f3fc', '#c4b5fd'],
    ribbonColor: '#e0f7ff',
    garlandColor: '#bae6fd',
    ornamentColors: ['#7dd3fc', '#ffffff', '#a78bfa', '#34f5c5', '#93c5fd'],
    auroraColorA: '#22d3ee',
    auroraColorB: '#6366f1',
    auroraColorC: '#34f5c5',
    groundGlow: '#7dd3fc',
  },
  rose: {
    id: 'rose',
    label: '玫瑰星光',
    foliageColors: ['#592338', '#7a304d', '#a64b6d', '#d47493'],
    snowTipColor: '#fff0f5',
    treeColors: ['#ff8fab', '#ffb3c6', '#ffe5ec', '#ffd166', '#ffc2d1'],
    ribbonColor: '#ffe8a3',
    garlandColor: '#f9d57e',
    ornamentColors: ['#ff5d8f', '#ffd166', '#fff0f3', '#f4a261', '#c77dff'],
    auroraColorA: '#fb7185',
    auroraColorB: '#a855f7',
    auroraColorC: '#fde047',
    groundGlow: '#fda4af',
  },
};

export const FALLBACK_CONFIG = {
  badge: 'Starlight Galaxy · 星河圣诞',
  title: 'Merry Christmas',
  blessing: '一颗流星穿过星河，把整棵圣诞树与星光送给你 ✨',
  theme: 'classic',
  photos: [
    { id: 'preset-1', title: '极光下的冬夜', src: './photos/memory-1.svg' },
    { id: 'preset-2', title: '暖灯圣诞小屋', src: './photos/memory-2.svg' },
    { id: 'preset-3', title: '星河与圣诞树', src: './photos/memory-3.svg' },
    { id: 'preset-4', title: '雪夜里的热可可', src: './photos/memory-4.svg' },
    { id: 'preset-5', title: '给你的圣诞礼物', src: './photos/memory-5.svg' },
    { id: 'preset-6', title: '岁岁常欢愉', src: './photos/memory-6.svg' },
  ],
  customMusic: [],
};

export async function loadAppConfig() {
  let baseConfig = { ...FALLBACK_CONFIG };
  try {
    const res = await fetch('./config.json', { cache: 'no-store' });
    if (res.ok) {
      const json = await res.json();
      baseConfig = {
        ...FALLBACK_CONFIG,
        ...json,
        photos: Array.isArray(json.photos) && json.photos.length > 0 ? json.photos : FALLBACK_CONFIG.photos,
        customMusic: Array.isArray(json.customMusic) ? json.customMusic : [],
      };
    }
  } catch (err) {
    console.warn('读取 public/config.json 失败，使用默认配置:', err);
  }

  let savedText = null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      savedText = JSON.parse(raw);
    }
  } catch (err) {
    console.warn('读取本地文字配置失败:', err);
  }

  // 优先从大容量 IndexedDB 读取访客本机保存的照片；兼容旧版 localStorage 照片数据
  let localPhotos = await loadLocalPhotos();
  if (!localPhotos && savedText && Array.isArray(savedText.photos) && savedText.photos.length > 0) {
    localPhotos = savedText.photos;
    await saveLocalPhotos(localPhotos);
    // 迁移后从 localStorage 移除大图，释放配额
    saveTextConfig({
      badge: savedText.badge || baseConfig.badge,
      title: savedText.title || baseConfig.title,
      blessing: savedText.blessing ?? baseConfig.blessing,
      theme: savedText.theme || baseConfig.theme,
    });
  }

  const merged = {
    ...baseConfig,
    ...(savedText
      ? {
          badge: savedText.badge || baseConfig.badge,
          title: savedText.title || baseConfig.title,
          blessing: savedText.blessing ?? baseConfig.blessing,
          theme: savedText.theme || baseConfig.theme,
        }
      : {}),
    photos: localPhotos && localPhotos.length > 0 ? localPhotos : baseConfig.photos,
    customMusic: baseConfig.customMusic,
  };

  return {
    config: merged,
    baseConfig,
  };
}

export function saveTextConfig(config) {
  const payload = {
    badge: config.badge,
    title: config.title,
    blessing: config.blessing,
    theme: config.theme,
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export async function savePhotosConfig(photos) {
  return saveLocalPhotos(photos);
}

export async function clearSavedPhotos() {
  await clearLocalPhotos();
}

export async function clearAllUserConfig() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  await clearAllLocalMedia();
}

// 压缩为高质量 JPEG Blob（存入 IndexedDB 更省内存、支持数十张高清照）
export function compressImageToBlob(file, maxSize = 1280, quality = 0.88) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('解析图片失败'));
    };
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('压缩图片失败'));
            return;
          }
          resolve({
            blob,
            src: URL.createObjectURL(blob),
            isObjectUrl: true,
          });
        },
        'image/jpeg',
        quality
      );
    };
    img.src = objectUrl;
  });
}

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('转换图片数据失败'));
    reader.readAsDataURL(blob);
  });
}
