import {
  clearAllLocalMedia,
  clearLocalPhotos,
  loadLocalPhotos,
  saveLocalPhotos,
} from './localMediaStore.js';

const STORAGE_KEY = 'aurora_gesture_christmas_tree_v1';

// 十六进制颜色明暗混合工具，确保自由取色也能自动生成富有 3D 层次感的 4 阶松枝阴影色板
function hexToRgb(hex) {
  const clean = String(hex || '#1a7549').replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function rgbToHex({ r, g, b }) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

function mixHex(hexA, hexB, ratio) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToHex({
    r: a.r + (b.r - a.r) * ratio,
    g: a.g + (b.g - a.g) * ratio,
    b: a.b + (b.b - a.b) * ratio,
  });
}

export const THEMES = {
  classic: {
    id: 'classic',
    label: '经典暖金',
    pickerDefaults: { foliage: '#1a7549', light: '#ffd978', accent: '#e63946' },
    foliageColors: ['#0b3d26', '#125937', '#1a7549', '#258c59'],
    snowTipColor: '#dff4ff',
    treeColors: ['#15804d', '#22b56e', '#ffd166', '#fff2c2', '#ff4d6d'],
    ribbonColor: '#ffd978',
    garlandColor: '#f5c451',
    ornamentColors: ['#e63946', '#ffd166', '#fff1c9', '#d4a373', '#2ec4b6'],
    bowColor: '#d62839',
    skirtColor: '#7f1d2d',
    auroraColorA: '#38f2d0',
    auroraColorB: '#5b7cfa',
    auroraColorC: '#f472b6',
    groundGlow: '#ffcf70',
  },
  aurora: {
    id: 'aurora',
    label: '冰雪极光',
    pickerDefaults: { foliage: '#2f769c', light: '#bae6fd', accent: '#a78bfa' },
    foliageColors: ['#133b5c', '#1e5478', '#2f769c', '#5fa8d3'],
    snowTipColor: '#f0f9ff',
    treeColors: ['#38bdf8', '#7dd3fc', '#e0f2fe', '#a5f3fc', '#c4b5fd'],
    ribbonColor: '#e0f7ff',
    garlandColor: '#bae6fd',
    ornamentColors: ['#7dd3fc', '#ffffff', '#a78bfa', '#34f5c5', '#93c5fd'],
    bowColor: '#60a5fa',
    skirtColor: '#1e3a5f',
    auroraColorA: '#22d3ee',
    auroraColorB: '#6366f1',
    auroraColorC: '#34f5c5',
    groundGlow: '#7dd3fc',
  },
  rose: {
    id: 'rose',
    label: '玫瑰星光',
    pickerDefaults: { foliage: '#a64b6d', light: '#ffe8a3', accent: '#ff5d8f' },
    foliageColors: ['#592338', '#7a304d', '#a64b6d', '#d47493'],
    snowTipColor: '#fff0f5',
    treeColors: ['#ff8fab', '#ffb3c6', '#ffe5ec', '#ffd166', '#ffc2d1'],
    ribbonColor: '#ffe8a3',
    garlandColor: '#f9d57e',
    ornamentColors: ['#ff5d8f', '#ffd166', '#fff0f3', '#f4a261', '#c77dff'],
    bowColor: '#ff4d88',
    skirtColor: '#6d1f3c',
    auroraColorA: '#fb7185',
    auroraColorB: '#a855f7',
    auroraColorC: '#fde047',
    groundGlow: '#fda4af',
  },
  silver: {
    id: 'silver',
    label: '银白雪松',
    pickerDefaults: { foliage: '#b8cde0', light: '#e8f4ff', accent: '#7dd3fc' },
    foliageColors: ['#5c768d', '#829eb8', '#b8cde0', '#e3effa'],
    snowTipColor: '#ffffff',
    treeColors: ['#cbd5e1', '#e2e8f0', '#ffffff', '#bae6fd', '#fde68a'],
    ribbonColor: '#f0f9ff',
    garlandColor: '#e2e8f0',
    ornamentColors: ['#ffffff', '#93c5fd', '#e2e8f0', '#fde68a', '#7dd3fc'],
    bowColor: '#93c5fd',
    skirtColor: '#334155',
    auroraColorA: '#93c5fd',
    auroraColorB: '#cbd5e1',
    auroraColorC: '#a5b4fc',
    groundGlow: '#bae6fd',
  },
  nebula: {
    id: 'nebula',
    label: '紫梦星云',
    pickerDefaults: { foliage: '#6d3fa8', light: '#e9d5ff', accent: '#f472b6' },
    foliageColors: ['#2e1652', '#49257a', '#6d3fa8', '#9362cc'],
    snowTipColor: '#f5e8ff',
    treeColors: ['#8b5cf6', '#c084fc', '#f472b6', '#fde68a', '#a5f3fc'],
    ribbonColor: '#f3d9ff',
    garlandColor: '#e9b8ff',
    ornamentColors: ['#f472b6', '#c084fc', '#fde68a', '#ffffff', '#818cf8'],
    bowColor: '#ec4899',
    skirtColor: '#3b1566',
    auroraColorA: '#c084fc',
    auroraColorB: '#6366f1',
    auroraColorC: '#f472b6',
    groundGlow: '#d8b4fe',
  },
  champagne: {
    id: 'champagne',
    label: '香槟鎏金',
    pickerDefaults: { foliage: '#9e7a3c', light: '#fff0b3', accent: '#f59e0b' },
    foliageColors: ['#4d3816', '#755825', '#9e7a3c', '#c7a25c'],
    snowTipColor: '#fff9e6',
    treeColors: ['#d4a34f', '#f4d35e', '#fff3c4', '#ffffff', '#fb923c'],
    ribbonColor: '#fff2b2',
    garlandColor: '#ffd166',
    ornamentColors: ['#ffd166', '#fff8e1', '#f59e0b', '#e76f51', '#ffffff'],
    bowColor: '#d97706',
    skirtColor: '#5c3a14',
    auroraColorA: '#fcd34d',
    auroraColorB: '#818cf8',
    auroraColorC: '#fb923c',
    groundGlow: '#fde047',
  },
  mint: {
    id: 'mint',
    label: '薄荷冰绿',
    pickerDefaults: { foliage: '#1d9a7a', light: '#a7f3d0', accent: '#38bdf8' },
    foliageColors: ['#0c473a', '#136e59', '#1d9a7a', '#48c9a7'],
    snowTipColor: '#e6fff7',
    treeColors: ['#10b981', '#34d399', '#a7f3d0', '#fff8d6', '#38bdf8'],
    ribbonColor: '#d1fae5',
    garlandColor: '#6ee7b7',
    ornamentColors: ['#34d399', '#ffffff', '#38bdf8', '#fde68a', '#2dd4bf'],
    bowColor: '#0ea5e9',
    skirtColor: '#114b46',
    auroraColorA: '#34f5c5',
    auroraColorB: '#38bdf8',
    auroraColorC: '#a7f3d0',
    groundGlow: '#6ee7b7',
  },
};

export function resolveTheme(themeId, customColors = null) {
  const base = THEMES[themeId] || THEMES.classic;
  if (!customColors || !customColors.enabled) {
    return base;
  }

  const foliage = customColors.foliage || base.pickerDefaults.foliage;
  const light = customColors.light || base.pickerDefaults.light;
  const accent = customColors.accent || base.pickerDefaults.accent;

  return {
    ...base,
    id: 'custom',
    label: '自定义配色',
    foliageColors: [
      mixHex(foliage, '#050b14', 0.56),
      mixHex(foliage, '#08121f', 0.28),
      foliage,
      mixHex(foliage, '#ffffff', 0.24),
    ],
    snowTipColor: mixHex(light, '#ffffff', 0.72),
    treeColors: [
      mixHex(foliage, '#08121f', 0.15),
      mixHex(foliage, '#ffffff', 0.22),
      light,
      mixHex(light, '#ffffff', 0.55),
      accent,
    ],
    ribbonColor: light,
    garlandColor: mixHex(light, '#ffd166', 0.25),
    ornamentColors: [
      accent,
      light,
      '#fff8ea',
      mixHex(accent, light, 0.45),
      mixHex(foliage, '#ffffff', 0.4),
    ],
    bowColor: accent,
    skirtColor: mixHex(accent, '#090d16', 0.52),
    auroraColorA: mixHex(foliage, '#ffffff', 0.3),
    auroraColorB: mixHex(accent, '#3b5bdb', 0.45),
    auroraColorC: light,
    groundGlow: light,
  };
}

export const FALLBACK_CONFIG = {
  badge: 'Starlight Galaxy · 星河圣诞',
  title: 'Merry Christmas',
  blessing: '一颗流星穿过星河，把整棵圣诞树与星光送给你 ✨',
  theme: 'classic',
  customColors: {
    enabled: false,
    foliage: '#1a7549',
    light: '#ffd978',
    accent: '#e63946',
  },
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
  let baseConfig = {
    ...FALLBACK_CONFIG,
    customColors: { ...FALLBACK_CONFIG.customColors },
  };
  try {
    const res = await fetch('./config.json', { cache: 'no-store' });
    if (res.ok) {
      const json = await res.json();
      baseConfig = {
        ...FALLBACK_CONFIG,
        ...json,
        customColors: {
          ...FALLBACK_CONFIG.customColors,
          ...(json.customColors || {}),
        },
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
    saveTextConfig({
      badge: savedText.badge || baseConfig.badge,
      title: savedText.title || baseConfig.title,
      blessing: savedText.blessing ?? baseConfig.blessing,
      theme: savedText.theme || baseConfig.theme,
      customColors: savedText.customColors || baseConfig.customColors,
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
          customColors: {
            ...baseConfig.customColors,
            ...(savedText.customColors || {}),
          },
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
    customColors: config.customColors,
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
