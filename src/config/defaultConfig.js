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
    auroraColorA: '#1ef2b8',
    auroraColorB: '#38bdf8',
    auroraColorC: '#8b5cf6',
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
  badge: 'Aurora Night · 极光冬夜',
  title: 'Merry Christmas',
  blessing: '愿这个冬天的星光与极光，都落在你眼里 ✨',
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

  let saved = null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      saved = JSON.parse(raw);
    }
  } catch (err) {
    console.warn('读取本地缓存配置失败:', err);
  }

  const merged = {
    ...baseConfig,
    ...(saved || {}),
    photos:
      saved && Array.isArray(saved.photos) && saved.photos.length > 0
        ? saved.photos
        : baseConfig.photos,
    customMusic: baseConfig.customMusic,
  };

  return {
    config: merged,
    baseConfig,
  };
}

export function saveUserConfig(config) {
  const payload = {
    badge: config.badge,
    title: config.title,
    blessing: config.blessing,
    theme: config.theme,
    photos: config.photos,
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return { saved: true, persistedPhotos: true };
  } catch (err) {
    // 如果上传照片太多超出 localStorage 额度，保留文字与主题配置
    try {
      const litePayload = {
        badge: config.badge,
        title: config.title,
        blessing: config.blessing,
        theme: config.theme,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(litePayload));
      return { saved: true, persistedPhotos: false };
    } catch {
      return { saved: false, persistedPhotos: false };
    }
  }
}

export function clearUserConfig() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function compressImageFile(file, maxSize = 960, quality = 0.84) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('解析图片失败'));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
