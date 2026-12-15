import { compressImageToBlob, THEMES } from '../config/defaultConfig.js';
import { SCENE_STATES } from '../scene/ChristmasScene.js';

export class UIManager {
  constructor(handlers) {
    this.handlers = handlers;
    this.replaceTargetIndex = -1;
    this._toastTimer = null;
    this.uiHidden = false;

    this._cacheElements();
    this._bindEvents();
  }

  _cacheElements() {
    this.el = {
      hudTop: document.getElementById('hud-top'),
      hudBottom: document.getElementById('hud-bottom'),
      displayBadge: document.getElementById('display-badge'),
      displayTitle: document.getElementById('display-title'),
      displayBlessing: document.getElementById('display-blessing'),

      btnCamera: document.getElementById('btn-camera'),
      btnCameraLabel: document.getElementById('btn-camera-label'),
      btnMusicToggle: document.getElementById('btn-music-toggle'),
      btnMusicIcon: document.getElementById('btn-music-icon'),
      btnMusicLabel: document.getElementById('btn-music-label'),
      btnMusicNext: document.getElementById('btn-music-next'),
      btnCustomize: document.getElementById('btn-customize'),
      btnLanShare: document.getElementById('btn-lan-share'),
      lanShareCard: document.getElementById('lan-share-card'),
      btnLanClose: document.getElementById('btn-lan-close'),
      lanUrlList: document.getElementById('lan-url-list'),
      lanShareTip: document.getElementById('lan-share-tip'),
      btnReplayIntro: document.getElementById('btn-replay-intro'),
      introOverlay: document.getElementById('intro-overlay'),
      introCaptionText: document.getElementById('intro-caption-text'),
      btnSkipIntro: document.getElementById('btn-skip-intro'),
      btnHideUi: document.getElementById('btn-hide-ui'),
      btnShowUi: document.getElementById('btn-show-ui'),

      musicNowPlaying: document.getElementById('music-now-playing'),
      musicTrackName: document.getElementById('music-track-name'),

      photoFocusBar: document.getElementById('photo-focus-bar'),
      photoFocusCaption: document.getElementById('photo-focus-caption'),
      btnPhotoPrev: document.getElementById('btn-photo-prev'),
      btnPhotoNext: document.getElementById('btn-photo-next'),
      btnPhotoClose: document.getElementById('btn-photo-close'),

      modePills: Array.from(document.querySelectorAll('.mode-pill')),
      gestureStatusDot: document.getElementById('gesture-status-dot'),
      gestureStatusText: document.getElementById('gesture-status-text'),

      cameraPip: document.getElementById('camera-pip'),
      pipGestureBadge: document.getElementById('pip-gesture-badge'),
      btnPipClose: document.getElementById('btn-pip-close'),

      toast: document.getElementById('toast'),

      drawerBackdrop: document.getElementById('drawer-backdrop'),
      drawer: document.getElementById('customizer-drawer'),
      btnDrawerClose: document.getElementById('btn-drawer-close'),
      drawerTabs: Array.from(document.querySelectorAll('.drawer-tab')),
      tabPanels: Array.from(document.querySelectorAll('.tab-panel')),

      inputBadge: document.getElementById('input-badge'),
      inputTitle: document.getElementById('input-title'),
      inputBlessing: document.getElementById('input-blessing'),
      blessingChips: Array.from(document.querySelectorAll('.chip-btn[data-blessing]')),
      themeCards: Array.from(document.querySelectorAll('.theme-card')),
      btnRandomColor: document.getElementById('btn-random-color'),
      inputColorFoliage: document.getElementById('input-color-foliage'),
      inputColorLight: document.getElementById('input-color-light'),
      inputColorAccent: document.getElementById('input-color-accent'),
      hexColorFoliage: document.getElementById('hex-color-foliage'),
      hexColorLight: document.getElementById('hex-color-light'),
      hexColorAccent: document.getElementById('hex-color-accent'),
      btnExportConfig: document.getElementById('btn-export-config'),
      btnResetAll: document.getElementById('btn-reset-all'),

      inputAddPhotos: document.getElementById('input-add-photos'),
      inputReplacePhoto: document.getElementById('input-replace-photo'),
      btnResetPhotos: document.getElementById('btn-reset-photos'),
      photoList: document.getElementById('photo-list'),

      btnDrawerMusicPrev: document.getElementById('btn-drawer-music-prev'),
      btnDrawerMusicToggle: document.getElementById('btn-drawer-music-toggle'),
      btnDrawerMusicNext: document.getElementById('btn-drawer-music-next'),
      inputVolume: document.getElementById('input-volume'),
      volumeValue: document.getElementById('volume-value'),
      inputAddMusic: document.getElementById('input-add-music'),
      trackList: document.getElementById('track-list'),
    };
  }

  _bindEvents() {
    this.el.btnCamera.addEventListener('click', () => this.handlers.onToggleCamera());
    this.el.btnPipClose.addEventListener('click', () => this.handlers.onStopCamera());

    this.el.btnMusicToggle.addEventListener('click', () => this.handlers.onToggleMusic());
    this.el.btnMusicNext.addEventListener('click', () => this.handlers.onNextMusic());
    this.el.btnDrawerMusicToggle.addEventListener('click', () => this.handlers.onToggleMusic());
    this.el.btnDrawerMusicNext.addEventListener('click', () => this.handlers.onNextMusic());
    this.el.btnDrawerMusicPrev.addEventListener('click', () => this.handlers.onPrevMusic());

    this.el.inputVolume.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      this.el.volumeValue.textContent = `${Math.round(val * 100)}%`;
      this.handlers.onVolumeChange(val);
    });

    this.el.btnCustomize.addEventListener('click', () => this.openDrawer());
    this.el.btnLanShare.addEventListener('click', () => {
      this.el.lanShareCard.classList.toggle('hidden');
    });
    this.el.btnLanClose.addEventListener('click', () => {
      this.el.lanShareCard.classList.add('hidden');
    });
    this.el.btnReplayIntro.addEventListener('click', () => this.handlers.onReplayIntro());
    this.el.btnSkipIntro.addEventListener('click', () => this.handlers.onSkipIntro());
    this.el.btnDrawerClose.addEventListener('click', () => this.closeDrawer());
    this.el.drawerBackdrop.addEventListener('click', () => this.closeDrawer());

    this.el.btnHideUi.addEventListener('click', () => this.setUiHidden(true));
    this.el.btnShowUi.addEventListener('click', () => this.setUiHidden(false));

    // 模式快捷按钮
    this.el.modePills.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.handlers.onSelectSceneState(btn.dataset.state);
      });
    });

    // 聚焦相片控制条
    this.el.btnPhotoPrev.addEventListener('click', () => this.handlers.onPrevPhoto());
    this.el.btnPhotoNext.addEventListener('click', () => this.handlers.onNextPhoto());
    this.el.btnPhotoClose.addEventListener('click', () => this.handlers.onSelectSceneState(SCENE_STATES.SCATTER));

    // 抽屉 Tab 切换
    this.el.drawerTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.tab;
        this.el.drawerTabs.forEach((t) => t.classList.toggle('active', t === tab));
        this.el.tabPanels.forEach((p) => p.classList.toggle('active', p.dataset.panel === target));
      });
    });

    // 实时编辑祝福语与标题
    const syncText = () => {
      this.handlers.onTextChange({
        badge: this.el.inputBadge.value.trim() || 'Aurora Night',
        title: this.el.inputTitle.value.trim() || 'Merry Christmas',
        blessing: this.el.inputBlessing.value.trim(),
      });
    };
    this.el.inputBadge.addEventListener('input', syncText);
    this.el.inputTitle.addEventListener('input', syncText);
    this.el.inputBlessing.addEventListener('input', syncText);

    this.el.blessingChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        this.el.inputBlessing.value = chip.dataset.blessing;
        syncText();
        this.showToast('已套用祝福语模板');
      });
    });

    // 配色主题切换
    this.el.themeCards.forEach((card) => {
      card.addEventListener('click', () => {
        this.handlers.onThemeChange(card.dataset.theme);
      });
    });

    // 自由取色器实时换色
    const emitCustomColors = () => {
      this.handlers.onCustomColorsChange({
        enabled: true,
        foliage: this.el.inputColorFoliage.value,
        light: this.el.inputColorLight.value,
        accent: this.el.inputColorAccent.value,
      });
    };
    this.el.inputColorFoliage.addEventListener('input', emitCustomColors);
    this.el.inputColorLight.addEventListener('input', emitCustomColors);
    this.el.inputColorAccent.addEventListener('input', emitCustomColors);

    this.el.btnRandomColor.addEventListener('click', () => {
      const randHex = (hMin, hMax, s, l) => {
        const h = hMin + Math.random() * (hMax - hMin);
        const a = s * Math.min(l, 1 - l);
        const f = (n) => {
          const k = (n + h / 30) % 12;
          const c = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
          return Math.round(255 * c)
            .toString(16)
            .padStart(2, '0');
        };
        return `#${f(0)}${f(8)}${f(4)}`;
      };
      const baseHue = Math.random() * 360;
      this.handlers.onCustomColorsChange({
        enabled: true,
        foliage: randHex(baseHue, baseHue + 10, 0.56, 0.36),
        light: randHex((baseHue + 45) % 360, ((baseHue + 65) % 360) + 1, 0.85, 0.78),
        accent: randHex((baseHue + 175) % 360, ((baseHue + 205) % 360) + 1, 0.78, 0.58),
      });
      this.showToast('已生成随机专属树色 🎨');
    });

    this.el.btnExportConfig.addEventListener('click', () => this.handlers.onExportConfig());
    this.el.btnResetAll.addEventListener('click', () => this.handlers.onResetAll());

    // 上传多张新照片（纯本机压缩存入 IndexedDB，不上传服务器）
    this.el.inputAddPhotos.addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      if (files.length === 0) return;

      const added = [];
      for (const file of files) {
        try {
          const { blob, src, isObjectUrl } = await compressImageToBlob(file);
          const cleanName = file.name.replace(/\.[^/.]+$/, '');
          added.push({
            id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            title: cleanName.slice(0, 18) || '珍藏照片',
            src,
            blob,
            isObjectUrl,
          });
        } catch (err) {
          console.warn('处理上传照片失败:', err);
        }
      }
      if (added.length > 0) {
        this.handlers.onAddPhotos(added);
      }
    });

    // 单张替换照片
    this.el.inputReplacePhoto.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file || this.replaceTargetIndex < 0) return;
      try {
        const { blob, src, isObjectUrl } = await compressImageToBlob(file);
        const cleanName = file.name.replace(/\.[^/.]+$/, '');
        this.handlers.onReplacePhoto(this.replaceTargetIndex, { blob, src, isObjectUrl }, cleanName);
      } catch {
        this.showToast('图片解析失败，请尝试其他图片');
      } finally {
        this.replaceTargetIndex = -1;
      }
    });

    this.el.btnResetPhotos.addEventListener('click', () => this.handlers.onResetPhotos());

    // 上传本地音乐
    this.el.inputAddMusic.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      this.handlers.onAddMusicFile(file);
    });
  }

  openDrawer() {
    this.el.drawerBackdrop.classList.remove('hidden');
    this.el.drawer.classList.remove('hidden');
  }

  closeDrawer() {
    this.el.drawerBackdrop.classList.add('hidden');
    this.el.drawer.classList.add('hidden');
  }

  setUiHidden(hidden) {
    this.uiHidden = hidden;
    this.el.hudTop.classList.toggle('hidden', hidden);
    this.el.hudBottom.classList.toggle('hidden', hidden);
    this.el.btnShowUi.classList.toggle('hidden', !hidden);
    if (hidden) this.closeDrawer();
  }

  toggleUiHidden() {
    this.setUiHidden(!this.uiHidden);
  }

  renderConfig(config) {
    this.el.displayBadge.textContent = config.badge;
    this.el.displayTitle.textContent = config.title;
    this.el.displayBlessing.textContent = config.blessing;

    if (document.activeElement !== this.el.inputBadge) this.el.inputBadge.value = config.badge;
    if (document.activeElement !== this.el.inputTitle) this.el.inputTitle.value = config.title;
    if (document.activeElement !== this.el.inputBlessing) this.el.inputBlessing.value = config.blessing;

    const isCustom = Boolean(config.customColors?.enabled);
    this.el.themeCards.forEach((card) => {
      card.classList.toggle('active', !isCustom && card.dataset.theme === config.theme);
    });

    const preset = THEMES[config.theme] || THEMES.classic;
    const foliageHex = (isCustom ? config.customColors.foliage : preset.pickerDefaults.foliage) || '#1a7549';
    const lightHex = (isCustom ? config.customColors.light : preset.pickerDefaults.light) || '#ffd978';
    const accentHex = (isCustom ? config.customColors.accent : preset.pickerDefaults.accent) || '#e63946';

    if (document.activeElement !== this.el.inputColorFoliage) this.el.inputColorFoliage.value = foliageHex;
    if (document.activeElement !== this.el.inputColorLight) this.el.inputColorLight.value = lightHex;
    if (document.activeElement !== this.el.inputColorAccent) this.el.inputColorAccent.value = accentHex;
    this.el.hexColorFoliage.textContent = foliageHex.toUpperCase();
    this.el.hexColorLight.textContent = lightHex.toUpperCase();
    this.el.hexColorAccent.textContent = accentHex.toUpperCase();

    this.renderPhotoList(config.photos || []);
  }

  renderPhotoList(photos) {
    this.el.photoList.innerHTML = '';

    if (photos.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'helper-note';
      empty.textContent = '当前相册为空，请点击上方按钮添加照片或恢复示例图。';
      this.el.photoList.appendChild(empty);
      return;
    }

    photos.forEach((photo, idx) => {
      const item = document.createElement('div');
      item.className = 'photo-item';

      const img = document.createElement('img');
      img.className = 'photo-thumb';
      img.src = photo.src;
      img.alt = photo.title || `照片 ${idx + 1}`;
      img.title = '点击在 3D 场景中聚焦查看';
      img.addEventListener('click', () => {
        this.handlers.onFocusPhoto(idx);
        this.closeDrawer();
      });

      const meta = document.createElement('div');
      meta.className = 'photo-meta';

      const titleInput = document.createElement('input');
      titleInput.type = 'text';
      titleInput.className = 'photo-title-input';
      titleInput.maxLength = 20;
      titleInput.value = photo.title || '';
      titleInput.placeholder = `照片 ${idx + 1} 标题`;
      titleInput.addEventListener('change', () => {
        this.handlers.onRenamePhoto(idx, titleInput.value.trim() || `回忆 ${idx + 1}`);
      });

      const actions = document.createElement('div');
      actions.className = 'photo-item-actions';

      const btnPreview = document.createElement('button');
      btnPreview.type = 'button';
      btnPreview.className = 'mini-btn';
      btnPreview.textContent = '聚焦查看';
      btnPreview.addEventListener('click', () => {
        this.handlers.onFocusPhoto(idx);
        this.closeDrawer();
      });

      const btnReplace = document.createElement('button');
      btnReplace.type = 'button';
      btnReplace.className = 'mini-btn';
      btnReplace.textContent = '替换图片';
      btnReplace.addEventListener('click', () => {
        this.replaceTargetIndex = idx;
        this.el.inputReplacePhoto.click();
      });

      const btnDelete = document.createElement('button');
      btnDelete.type = 'button';
      btnDelete.className = 'mini-btn mini-btn-danger';
      btnDelete.textContent = '删除';
      btnDelete.addEventListener('click', () => {
        this.handlers.onDeletePhoto(idx);
      });

      actions.append(btnPreview, btnReplace, btnDelete);
      meta.append(titleInput, actions);
      item.append(img, meta);
      this.el.photoList.appendChild(item);
    });
  }

  renderSceneState(state, focusedPhoto, focusedIndex, totalPhotos) {
    this.el.modePills.forEach((pill) => {
      pill.classList.toggle('active', pill.dataset.state === state);
    });

    if (state === SCENE_STATES.PHOTO_FOCUS && focusedPhoto) {
      this.el.photoFocusBar.classList.remove('hidden');
      const title = focusedPhoto.title ? ` · ${focusedPhoto.title}` : '';
      this.el.photoFocusCaption.textContent = `${focusedIndex + 1} / ${totalPhotos}${title}`;
    } else {
      this.el.photoFocusBar.classList.add('hidden');
    }
  }

  renderMusicState({ isPlaying, currentIndex, track, tracks, notice }) {
    this.el.btnMusicLabel.textContent = isPlaying ? '暂停音乐' : '播放音乐';
    this.el.btnMusicIcon.textContent = isPlaying ? '⏸' : '🎵';
    this.el.btnDrawerMusicToggle.textContent = isPlaying ? '⏸ 暂停' : '▶ 播放';

    if (track) {
      this.el.musicTrackName.textContent = track.title;
      this.el.musicNowPlaying.classList.toggle('hidden', !isPlaying);
    }

    this.el.trackList.innerHTML = '';
    tracks.forEach((t, idx) => {
      const row = document.createElement('div');
      row.className = `track-item${idx === currentIndex ? ' active' : ''}`;

      const selectBtn = document.createElement('button');
      selectBtn.type = 'button';
      selectBtn.className = 'track-select-btn';
      selectBtn.textContent = `${idx === currentIndex && isPlaying ? '♪ ' : ''}${t.title}`;
      selectBtn.addEventListener('click', () => this.handlers.onSelectTrack(idx));

      const rightWrap = document.createElement('div');
      rightWrap.className = 'track-right';

      const tagSpan = document.createElement('span');
      tagSpan.className = 'track-tag';
      tagSpan.textContent = t.type === 'synth' ? '内置' : t.isUploaded ? '本机' : '自定义';
      rightWrap.appendChild(tagSpan);

      if (t.isUploaded) {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'track-del-btn';
        delBtn.title = '从本机移除该歌曲';
        delBtn.textContent = '✕';
        delBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          this.handlers.onDeleteMusicTrack(t.id);
        });
        rightWrap.appendChild(delBtn);
      }

      row.append(selectBtn, rightWrap);
      this.el.trackList.appendChild(row);
    });

    if (notice) {
      this.showToast(notice);
    }
  }

  renderCameraStatus(status, message) {
    this.el.gestureStatusDot.className = `status-dot ${status}`;
    this.el.gestureStatusText.textContent = message;

    const active = status === 'active';
    const loading = status === 'loading';
    this.el.btnCamera.classList.toggle('active', active);
    this.el.btnCameraLabel.textContent = active ? '关闭手势' : loading ? '启动中…' : '开启手势';
    this.el.cameraPip.classList.toggle('hidden', !active);
  }

  setIntroPlaying(playing) {
    document.body.classList.toggle('intro-playing', playing);
    this.el.introOverlay.classList.toggle('hidden', !playing);
    if (playing) {
      this.setIntroPhase('travel');
      this.closeDrawer();
      this.el.lanShareCard.classList.add('hidden');
    }
  }

  setIntroPhase(phase) {
    if (!this.el.introCaptionText) return;
    if (phase === 'travel') {
      this.el.introCaptionText.textContent = '一颗流星，正穿越浩瀚星河…';
    } else if (phase === 'encounter') {
      this.el.introCaptionText.textContent = '在星河深处，遇见了为你点亮的圣诞树';
    } else {
      this.el.introCaptionText.textContent = '星光落满树梢 · Merry Christmas';
    }
  }

  renderLanInfo(info) {
    if (!info || !Array.isArray(info.urls) || info.urls.length === 0) return;

    this.el.btnLanShare.classList.remove('hidden');
    this.el.lanUrlList.innerHTML = '';

    info.urls.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'lan-url-row';

      const code = document.createElement('span');
      code.className = 'lan-url-text';
      code.textContent = item.url;
      code.title = `${item.url} (${item.name})`;

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'lan-copy-btn';
      copyBtn.textContent = '复制';
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(item.url);
          this.showToast(`已复制连接地址：${item.url}`);
        } catch {
          this.showToast(`请手动复制：${item.url}`);
        }
      });

      row.append(code, copyBtn);
      this.el.lanUrlList.appendChild(row);
    });

    this.el.lanShareTip.textContent = info.isHttps
      ? '已开启局域网 HTTPS：同一 Wi-Fi 下的手机输入上方地址并放行自签名证书即可开启手势。'
      : '当前为 HTTP 模式（手机可浏览与触控）；如需手机开启摄像头手势，请运行 npm run dev:https 或 npm run preview:https。';
  }

  renderDetectedGesture(label) {
    this.el.pipGestureBadge.textContent = label;
  }

  showToast(message, duration = 2400) {
    this.el.toast.textContent = message;
    this.el.toast.classList.remove('hidden');
    if (this._toastTimer) clearTimeout(this._toastTimer);
    this._toastTimer = window.setTimeout(() => {
      this.el.toast.classList.add('hidden');
    }, duration);
  }
}
