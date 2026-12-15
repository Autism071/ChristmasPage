import './style.css';
import {
  blobToDataUrl,
  clearAllUserConfig,
  clearSavedPhotos,
  loadAppConfig,
  savePhotosConfig,
  saveTextConfig,
  THEMES,
} from './config/defaultConfig.js';
import {
  deleteLocalMusicTrack,
  loadLocalMusicTracks,
  saveLocalMusicTrack,
} from './config/localMediaStore.js';
import { ChristmasScene, SCENE_STATES } from './scene/ChristmasScene.js';
import { GestureController, GESTURES } from './interaction/GestureController.js';
import { MusicManager } from './audio/MusicManager.js';
import { UIManager } from './ui/UIManager.js';

function revokePhotoUrlIfNeeded(photo) {
  if (photo?.isObjectUrl && photo.src) {
    URL.revokeObjectURL(photo.src);
  }
}

async function bootstrap() {
  const [{ config, baseConfig }, localMusicTracks] = await Promise.all([
    loadAppConfig(),
    loadLocalMusicTracks(),
  ]);
  let appConfig = { ...config, photos: [...(config.photos || [])] };

  const sceneContainer = document.getElementById('scene-container');
  const videoEl = document.getElementById('webcam-video');
  const overlayEl = document.getElementById('webcam-overlay');

  let scene;
  let gestureController;
  let musicManager;
  let ui;

  const persistText = () => {
    saveTextConfig(appConfig);
  };

  const persistPhotos = async (showWarn = false) => {
    const ok = await savePhotosConfig(appConfig.photos);
    if (showWarn && !ok) {
      ui.showToast('当前浏览器禁用了本地数据库，照片仅在本次打开有效');
    }
  };

  ui = new UIManager({
    onToggleCamera: async () => {
      if (gestureController.running) {
        gestureController.stop(true);
      } else {
        await gestureController.start();
      }
    },
    onReplayIntro: () => {
      scene.playIntro();
    },
    onSkipIntro: () => {
      scene.skipIntro();
    },
    onStopCamera: () => {
      gestureController.stop(true);
    },
    onToggleMusic: () => musicManager.toggle(),
    onNextMusic: () => musicManager.nextTrack(),
    onPrevMusic: () => musicManager.prevTrack(),
    onSelectTrack: (idx) => musicManager.selectTrack(idx, true),
    onVolumeChange: (val) => musicManager.setVolume(val),
    onAddMusicFile: async (file) => {
      const track = musicManager.addUploadedTrack(file);
      const saved = await saveLocalMusicTrack(track);
      ui.showToast(
        saved
          ? `已切换并保存在本机：${track.title}`
          : `已切换背景音乐（仅本次有效）：${track.title}`
      );
    },
    onDeleteMusicTrack: async (trackId) => {
      musicManager.removeUploadedTrack(trackId);
      await deleteLocalMusicTrack(trackId);
      ui.showToast('已从本机移除该歌曲');
    },
    onSelectSceneState: (targetState) => {
      if (targetState === SCENE_STATES.PHOTO_FOCUS) {
        if (appConfig.photos.length === 0) {
          ui.showToast('相册暂无照片，请先在“自定义内容”中添加照片');
          return;
        }
        scene.nextPhoto();
      } else {
        scene.setState(targetState);
      }
    },
    onPrevPhoto: () => scene.prevPhoto(),
    onNextPhoto: () => scene.nextPhoto(),
    onFocusPhoto: (idx) => scene.focusPhotoByIndex(idx),
    onTextChange: ({ badge, title, blessing }) => {
      appConfig.badge = badge;
      appConfig.title = title;
      appConfig.blessing = blessing;
      ui.renderConfig(appConfig);
      persistText();
    },
    onThemeChange: (themeId) => {
      const preset = THEMES[themeId] || THEMES.classic;
      appConfig.theme = themeId;
      appConfig.customColors = {
        enabled: false,
        ...preset.pickerDefaults,
      };
      scene.applyTheme(themeId, appConfig.customColors);
      ui.renderConfig(appConfig);
      persistText();
      ui.showToast(`已切换配色：${preset.label}`);
    },
    onCustomColorsChange: (customColors) => {
      appConfig.customColors = { ...customColors, enabled: true };
      scene.applyTheme(appConfig.theme, appConfig.customColors);
      ui.renderConfig(appConfig);
      persistText();
    },
    onAddPhotos: async (addedList) => {
      appConfig.photos = [...appConfig.photos, ...addedList];
      scene.setPhotos(appConfig.photos);
      ui.renderConfig(appConfig);
      await persistPhotos(true);
      ui.showToast(`已添加 ${addedList.length} 张照片（仅保存在本机）`);
    },
    onReplacePhoto: async (index, media, newTitle) => {
      const oldPhoto = appConfig.photos[index];
      if (!oldPhoto) return;
      revokePhotoUrlIfNeeded(oldPhoto);
      appConfig.photos[index] = {
        ...oldPhoto,
        src: media.src,
        blob: media.blob,
        isObjectUrl: media.isObjectUrl,
        title: newTitle || oldPhoto.title,
      };
      scene.setPhotos(appConfig.photos);
      ui.renderConfig(appConfig);
      await persistPhotos(true);
      ui.showToast('照片已替换（仅保存在本机）');
    },
    onRenamePhoto: async (index, title) => {
      if (!appConfig.photos[index]) return;
      appConfig.photos[index] = { ...appConfig.photos[index], title };
      scene.setPhotos(appConfig.photos);
      await persistPhotos(false);
    },
    onDeletePhoto: async (index) => {
      if (appConfig.photos.length <= 1) {
        ui.showToast('至少保留 1 张照片，你也可以直接替换它');
        return;
      }
      revokePhotoUrlIfNeeded(appConfig.photos[index]);
      appConfig.photos = appConfig.photos.filter((_, i) => i !== index);
      scene.setPhotos(appConfig.photos);
      ui.renderConfig(appConfig);
      await persistPhotos(false);
      ui.showToast('已删除该照片');
    },
    onResetPhotos: async () => {
      appConfig.photos.forEach(revokePhotoUrlIfNeeded);
      await clearSavedPhotos();
      appConfig.photos = [...baseConfig.photos];
      scene.setPhotos(appConfig.photos);
      ui.renderConfig(appConfig);
      ui.showToast('已恢复默认示例照片');
    },
    onExportConfig: async () => {
      const exportedPhotos = [];
      for (const p of appConfig.photos) {
        let exportedSrc = p.src;
        if (p.blob instanceof Blob) {
          exportedSrc = await blobToDataUrl(p.blob);
        }
        exportedPhotos.push({ id: p.id, title: p.title, src: exportedSrc });
      }
      const exportData = {
        badge: appConfig.badge,
        title: appConfig.title,
        blessing: appConfig.blessing,
        theme: appConfig.theme,
        customColors: appConfig.customColors,
        photos: exportedPhotos,
        customMusic: appConfig.customMusic || [],
      };
      const blob = new Blob([JSON.stringify(exportData, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'config.json';
      a.click();
      URL.revokeObjectURL(url);
      ui.showToast('已导出 config.json，可覆盖到 public/config.json');
    },
    onResetAll: async () => {
      appConfig.photos.forEach(revokePhotoUrlIfNeeded);
      await clearAllUserConfig();
      musicManager.clearUploadedTracks();
      appConfig = {
        ...baseConfig,
        customColors: { ...(baseConfig.customColors || { enabled: false }) },
        photos: [...baseConfig.photos],
      };
      scene.applyTheme(appConfig.theme, appConfig.customColors);
      scene.setPhotos(appConfig.photos);
      ui.renderConfig(appConfig);
      ui.showToast('已清空本机自定义缓存并恢复默认');
    },
  });

  // 初始化 3D 场景
  scene = new ChristmasScene(sceneContainer, appConfig, {
    onStateChange: (state, focusedPhoto, focusedIndex) => {
      ui.renderSceneState(state, focusedPhoto, focusedIndex, appConfig.photos.length);
    },
    onIntroStateChange: (playing) => {
      ui.setIntroPlaying(playing);
    },
    onIntroPhaseChange: (phase) => {
      ui.setIntroPhase(phase);
    },
  });
  ui.setIntroPlaying(scene.isIntroRunning());

  // 初始化音乐管理器（自动恢复本机 IndexedDB 存过的音乐）
  musicManager = new MusicManager(appConfig.customMusic || [], localMusicTracks, {
    onChange: (musicState) => ui.renderMusicState(musicState),
  });
  ui.renderMusicState({
    isPlaying: false,
    currentIndex: 0,
    track: musicManager.getCurrentTrack(),
    tracks: musicManager.getTracks(),
    volume: musicManager.volume,
  });

  // 初始化手势控制器
  gestureController = new GestureController(videoEl, overlayEl, {
    onStatusChange: (status, message) => {
      ui.renderCameraStatus(status, message);
    },
    onHandMove: (active, normX, normY) => {
      if (scene.isIntroRunning()) return;
      scene.setHandOrbit(active, normX, normY);
    },
    onGestureChange: (gesture) => {
      if (scene.isIntroRunning()) return;
      if (gesture === GESTURES.FIST) {
        ui.renderDetectedGesture('✊ 握拳 · 圣诞树');
        scene.setState(SCENE_STATES.TREE);
      } else if (gesture === GESTURES.OPEN) {
        ui.renderDetectedGesture('🖐 张掌 · 散开星河');
        scene.setState(SCENE_STATES.SCATTER);
      } else if (gesture === GESTURES.PINCH) {
        ui.renderDetectedGesture('🤏 捏合 · 聚焦照片');
        if (appConfig.photos.length > 0) {
          scene.nextPhoto();
        }
      } else {
        ui.renderDetectedGesture('等待手势');
      }
    },
  });

  // 默认自动开启手势模式（后台预热模型并请求摄像头；若设备无摄像头或未授权则自动降级为鼠标/触控模式）
  gestureController.start();

  // 渲染初始配置与状态
  ui.renderConfig(appConfig);
  ui.renderSceneState(SCENE_STATES.TREE, null, -1, appConfig.photos.length);

  // 如果是本地 Vite 局域网运行，自动获取并展示其他设备连接地址（公网部署时自动隐藏）
  fetch('./__lan-info.json', { cache: 'no-store' })
    .then((res) => (res.ok ? res.json() : null))
    .then((info) => {
      if (info && info.urls && info.urls.length > 0) {
        ui.renderLanInfo(info);
      }
    })
    .catch(() => {
      // 静态托管环境无此接口，静默忽略
    });

  // 键盘快捷键兜底支持
  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (scene.isIntroRunning()) {
      if (e.key === ' ' || e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        scene.skipIntro();
      }
      return;
    }

    if (e.key === '1') {
      scene.setState(SCENE_STATES.TREE);
    } else if (e.key === '2') {
      scene.setState(SCENE_STATES.SCATTER);
    } else if (e.key === '3') {
      if (appConfig.photos.length > 0) scene.nextPhoto();
    } else if (e.key === ' ') {
      e.preventDefault();
      scene.setState(scene.state === SCENE_STATES.TREE ? SCENE_STATES.SCATTER : SCENE_STATES.TREE);
    } else if (e.key === 'ArrowRight') {
      if (appConfig.photos.length > 0) scene.nextPhoto();
    } else if (e.key === 'ArrowLeft') {
      if (appConfig.photos.length > 0) scene.prevPhoto();
    } else if (e.key.toLowerCase() === 'r') {
      scene.playIntro();
    } else if (e.key.toLowerCase() === 'm') {
      musicManager.toggle();
    } else if (e.key.toLowerCase() === 'h') {
      ui.toggleUiHidden();
    } else if (e.key === 'Escape') {
      ui.closeDrawer();
      if (scene.state === SCENE_STATES.PHOTO_FOCUS) {
        scene.setState(SCENE_STATES.SCATTER);
      }
    }
  });
}

bootstrap();
