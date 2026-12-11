import './style.css';
import {
  clearUserConfig,
  loadAppConfig,
  saveUserConfig,
} from './config/defaultConfig.js';
import { ChristmasScene, SCENE_STATES } from './scene/ChristmasScene.js';
import { GestureController, GESTURES } from './interaction/GestureController.js';
import { MusicManager } from './audio/MusicManager.js';
import { UIManager } from './ui/UIManager.js';

async function bootstrap() {
  const { config, baseConfig } = await loadAppConfig();
  let appConfig = { ...config, photos: [...(config.photos || [])] };

  const sceneContainer = document.getElementById('scene-container');
  const videoEl = document.getElementById('webcam-video');
  const overlayEl = document.getElementById('webcam-overlay');

  let scene;
  let gestureController;
  let musicManager;
  let ui;

  const persist = (showQuotaWarn = false) => {
    const res = saveUserConfig(appConfig);
    if (showQuotaWarn && !res.persistedPhotos) {
      ui.showToast('照片较多超出浏览器缓存上限，本次展示有效，刷新后需重新上传');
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
    onStopCamera: () => {
      gestureController.stop(true);
    },
    onToggleMusic: () => musicManager.toggle(),
    onNextMusic: () => musicManager.nextTrack(),
    onPrevMusic: () => musicManager.prevTrack(),
    onSelectTrack: (idx) => musicManager.selectTrack(idx, true),
    onVolumeChange: (val) => musicManager.setVolume(val),
    onAddMusicFile: (file) => {
      const track = musicManager.addUploadedTrack(file);
      ui.showToast(`已切换背景音乐：${track.title}`);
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
      persist(false);
    },
    onThemeChange: (themeId) => {
      appConfig.theme = themeId;
      scene.applyTheme(themeId);
      ui.renderConfig(appConfig);
      persist(false);
      ui.showToast('已切换圣诞树主题配色');
    },
    onAddPhotos: (addedList) => {
      appConfig.photos = [...appConfig.photos, ...addedList];
      scene.setPhotos(appConfig.photos);
      ui.renderConfig(appConfig);
      persist(true);
      ui.showToast(`已添加 ${addedList.length} 张照片`);
    },
    onReplacePhoto: (index, dataUrl, newTitle) => {
      if (!appConfig.photos[index]) return;
      appConfig.photos[index] = {
        ...appConfig.photos[index],
        src: dataUrl,
        title: newTitle || appConfig.photos[index].title,
      };
      scene.setPhotos(appConfig.photos);
      ui.renderConfig(appConfig);
      persist(true);
      ui.showToast('照片已替换');
    },
    onRenamePhoto: (index, title) => {
      if (!appConfig.photos[index]) return;
      appConfig.photos[index] = { ...appConfig.photos[index], title };
      scene.setPhotos(appConfig.photos);
      persist(false);
    },
    onDeletePhoto: (index) => {
      if (appConfig.photos.length <= 1) {
        ui.showToast('至少保留 1 张照片，你也可以直接替换它');
        return;
      }
      appConfig.photos = appConfig.photos.filter((_, i) => i !== index);
      scene.setPhotos(appConfig.photos);
      ui.renderConfig(appConfig);
      persist(false);
      ui.showToast('已删除该照片');
    },
    onResetPhotos: () => {
      appConfig.photos = [...baseConfig.photos];
      scene.setPhotos(appConfig.photos);
      ui.renderConfig(appConfig);
      persist(false);
      ui.showToast('已恢复默认示例照片');
    },
    onExportConfig: () => {
      const exportData = {
        badge: appConfig.badge,
        title: appConfig.title,
        blessing: appConfig.blessing,
        theme: appConfig.theme,
        photos: appConfig.photos,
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
    onResetAll: () => {
      clearUserConfig();
      appConfig = { ...baseConfig, photos: [...baseConfig.photos] };
      scene.applyTheme(appConfig.theme);
      scene.setPhotos(appConfig.photos);
      ui.renderConfig(appConfig);
      ui.showToast('已恢复全部默认设置');
    },
  });

  // 初始化 3D 场景
  scene = new ChristmasScene(sceneContainer, appConfig, {
    onStateChange: (state, focusedPhoto, focusedIndex) => {
      ui.renderSceneState(state, focusedPhoto, focusedIndex, appConfig.photos.length);
    },
  });

  // 初始化音乐管理器
  musicManager = new MusicManager(appConfig.customMusic || [], {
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
      scene.setHandOrbit(active, normX, normY);
    },
    onGestureChange: (gesture) => {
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

  // 渲染初始配置与状态
  ui.renderConfig(appConfig);
  ui.renderSceneState(SCENE_STATES.TREE, null, -1, appConfig.photos.length);

  // 键盘快捷键兜底支持
  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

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
