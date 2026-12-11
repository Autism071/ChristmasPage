import * as THREE from 'three';

function createPolaroidCanvasTexture(image, caption = '') {
  const width = 560;
  const height = 660;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // 暖白色拍立得纸底
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#fffdf7');
  bgGrad.addColorStop(1, '#f4ebd9');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // 细金边框点缀
  ctx.strokeStyle = 'rgba(232, 189, 98, 0.55)';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, width - 20, height - 20);

  // 照片区域（居中裁剪，保持比例不拉伸）
  const padX = 34;
  const padTop = 34;
  const photoW = width - padX * 2;
  const photoH = 492;

  ctx.save();
  ctx.beginPath();
  ctx.rect(padX, padTop, photoW, photoH);
  ctx.clip();

  if (image) {
    const imgRatio = image.width / image.height;
    const boxRatio = photoW / photoH;
    let drawW, drawH, offsetX, offsetY;
    if (imgRatio > boxRatio) {
      drawH = photoH;
      drawW = photoH * imgRatio;
      offsetX = padX - (drawW - photoW) / 2;
      offsetY = padTop;
    } else {
      drawW = photoW;
      drawH = photoW / imgRatio;
      offsetX = padX;
      offsetY = padTop - (drawH - photoH) / 2;
    }
    ctx.drawImage(image, offsetX, offsetY, drawW, drawH);
  } else {
    ctx.fillStyle = '#182b45';
    ctx.fillRect(padX, padTop, photoW, photoH);
  }
  ctx.restore();

  // 照片内阴影边框
  ctx.strokeStyle = 'rgba(20, 20, 30, 0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(padX, padTop, photoW, photoH);

  // 底部手写感文字标题
  if (caption) {
    ctx.fillStyle = '#473626';
    ctx.font = '600 28px "PingFang SC", "Microsoft YaHei", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const trimmed = caption.length > 16 ? `${caption.slice(0, 15)}…` : caption;
    ctx.fillText(trimmed, width / 2, padTop + photoH + (height - padTop - photoH) / 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createBackGlowTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.12, size / 2, size / 2, size * 0.5);
  grad.addColorStop(0, 'rgba(255, 232, 165, 0.95)');
  grad.addColorStop(0.5, 'rgba(255, 202, 102, 0.45)');
  grad.addColorStop(1, 'rgba(255, 180, 60, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export class PhotoGallery {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.cards = [];
    this.photos = [];
    this.focusedIndex = -1;
    this.lastFocusedIndex = -1;

    this.backGlowTexture = createBackGlowTexture();
    this._tmpVec = new THREE.Vector3();
    this._tmpTargetPos = new THREE.Vector3();
    this._tmpCamForward = new THREE.Vector3();
    this._tmpQuat = new THREE.Quaternion();
    this._dummyObj = new THREE.Object3D();
  }

  setPhotos(photoList) {
    this.photos = Array.isArray(photoList) ? [...photoList] : [];
    this._rebuildCards();
  }

  _disposeCards() {
    for (const card of this.cards) {
      if (card.frontMaterial.map) card.frontMaterial.map.dispose();
      card.frontMaterial.dispose();
      card.glowMaterial.dispose();
      card.backMaterial.dispose();
      card.frameGeo.dispose();
      card.glowGeo.dispose();
      this.group.remove(card.root);
    }
    this.cards = [];
  }

  _rebuildCards() {
    this._disposeCards();

    const total = this.photos.length;
    if (total === 0) {
      this.focusedIndex = -1;
      return;
    }

    if (this.focusedIndex >= total) {
      this.focusedIndex = 0;
    }

    for (let i = 0; i < total; i++) {
      const photo = this.photos[i];
      const root = new THREE.Group();
      root.userData = { photoIndex: i, photoId: photo.id };

      // 拍立得正反面卡片
      const cardW = 1.48;
      const cardH = 1.74;
      const frameGeo = new THREE.BoxGeometry(cardW, cardH, 0.045);

      const placeholderTex = createPolaroidCanvasTexture(null, photo.title || `回忆 ${i + 1}`);
      const frontMaterial = new THREE.MeshBasicMaterial({
        map: placeholderTex,
        color: '#ebe4d8',
        toneMapped: true,
      });
      const sideMaterial = new THREE.MeshStandardMaterial({
        color: '#f5e4bd',
        roughness: 0.4,
        metalness: 0.25,
      });
      const backMaterial = new THREE.MeshStandardMaterial({
        color: '#22334d',
        roughness: 0.5,
        metalness: 0.2,
      });

      const cardMesh = new THREE.Mesh(frameGeo, [
        sideMaterial,
        sideMaterial,
        sideMaterial,
        sideMaterial,
        frontMaterial,
        backMaterial,
      ]);
      cardMesh.userData = { photoIndex: i, photoId: photo.id };
      root.add(cardMesh);

      // 背后金色光晕（聚焦时更璀璨，还原视频里的暖金光框）
      const glowGeo = new THREE.PlaneGeometry(cardW * 1.75, cardH * 1.68);
      const glowMaterial = new THREE.MeshBasicMaterial({
        map: this.backGlowTexture,
        color: '#ffd166',
        transparent: true,
        opacity: 0.18,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const glowMesh = new THREE.Mesh(glowGeo, glowMaterial);
      glowMesh.position.z = -0.04;
      root.add(glowMesh);

      // 树形态环绕位置
      const angle = (i / total) * Math.PI * 2 + 0.35;
      const orbitR = 5.15 + (i % 2) * 0.75;
      const orbitY = -1.6 + ((i % 3) * 1.75) + (Math.random() - 0.5) * 0.4;

      // 散开星云位置
      const scatterAngle = angle + (Math.random() - 0.5) * 0.9;
      const scatterR = 8.0 + (i % 3) * 2.5 + Math.random() * 1.8;
      const scatterY = -1.8 + ((i / Math.max(1, total - 1)) * 6.8) + (Math.random() - 0.5) * 1.6;
      const scatterPos = new THREE.Vector3(
        Math.cos(scatterAngle) * scatterR,
        scatterY,
        Math.sin(scatterAngle) * scatterR
      );

      root.position.set(Math.cos(angle) * orbitR, orbitY, Math.sin(angle) * orbitR);
      this.group.add(root);

      const cardObj = {
        root,
        cardMesh,
        frontMaterial,
        backMaterial,
        glowMaterial,
        frameGeo,
        glowGeo,
        orbitAngle: angle,
        orbitR,
        orbitY,
        scatterPos,
        phase: Math.random() * Math.PI * 2,
      };
      this.cards.push(cardObj);

      // 异步加载真实图片绘制到拍立得画布上
      this._loadPhotoImage(photo, cardObj, i);
    }
  }

  _loadPhotoImage(photo, cardObj, index) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      // 如果卡片已被销毁则忽略
      if (!this.cards.includes(cardObj)) return;
      const oldMap = cardObj.frontMaterial.map;
      cardObj.frontMaterial.map = createPolaroidCanvasTexture(img, photo.title || `回忆 ${index + 1}`);
      cardObj.frontMaterial.needsUpdate = true;
      if (oldMap) oldMap.dispose();
    };
    img.onerror = () => {
      console.warn('照片加载失败:', photo.src);
    };
    img.src = photo.src;
  }

  getInteractiveMeshes() {
    return this.cards.map((c) => c.cardMesh);
  }

  focusPhoto(index) {
    if (this.cards.length === 0) return -1;
    const safeIdx = ((index % this.cards.length) + this.cards.length) % this.cards.length;
    this.focusedIndex = safeIdx;
    this.lastFocusedIndex = safeIdx;
    return safeIdx;
  }

  focusNextPhoto() {
    if (this.cards.length === 0) return -1;
    const next = this.lastFocusedIndex < 0 ? 0 : (this.lastFocusedIndex + 1) % this.cards.length;
    return this.focusPhoto(next);
  }

  focusPrevPhoto() {
    if (this.cards.length === 0) return -1;
    const prev =
      this.lastFocusedIndex <= 0 ? this.cards.length - 1 : (this.lastFocusedIndex - 1) % this.cards.length;
    return this.focusPhoto(prev);
  }

  clearFocus() {
    this.focusedIndex = -1;
  }

  getFocusedPhoto() {
    if (this.focusedIndex < 0 || this.focusedIndex >= this.photos.length) return null;
    return this.photos[this.focusedIndex];
  }

  update(elapsed, dt, scatterFactor, camera) {
    if (this.cards.length === 0) return;

    const lerpRate = 1 - Math.exp(-5.8 * dt);
    const easedScatter = THREE.MathUtils.smoothstep(scatterFactor, 0, 1);

    // 相机前方聚焦点（放在散开半径之外，确保前景无遮挡）
    camera.getWorldDirection(this._tmpCamForward);
    const isNarrow = camera.aspect < 0.85;
    const focusDist = isNarrow ? 4.4 : 3.6;
    const focusTarget = this._tmpTargetPos
      .copy(camera.position)
      .addScaledVector(this._tmpCamForward, focusDist);

    for (let i = 0; i < this.cards.length; i++) {
      const card = this.cards[i];
      const isFocused = i === this.focusedIndex;

      if (isFocused) {
        card.root.position.lerp(focusTarget, 1 - Math.exp(-7.5 * dt));
        // 卡片正对相机并轻微呼吸感摆动
        this._tmpQuat.copy(camera.quaternion);
        card.root.quaternion.slerp(this._tmpQuat, 1 - Math.exp(-8.5 * dt));
        const targetScale = isNarrow ? 0.98 : 1.18;
        const nextScale = THREE.MathUtils.lerp(card.root.scale.x, targetScale, 1 - Math.exp(-7.0 * dt));
        card.root.scale.setScalar(nextScale);
        card.glowMaterial.opacity = THREE.MathUtils.lerp(card.glowMaterial.opacity, 0.56, lerpRate);
      } else {
        // 树形态缓慢环绕
        const liveAngle = card.orbitAngle + elapsed * 0.14;
        const treeX = Math.cos(liveAngle) * card.orbitR;
        const treeY = card.orbitY + Math.sin(elapsed * 1.1 + card.phase) * 0.24;
        const treeZ = Math.sin(liveAngle) * card.orbitR;

        // 散开形态星云漂浮
        const scatX = card.scatterPos.x + Math.sin(elapsed * 0.65 + card.phase) * 0.5;
        const scatY = card.scatterPos.y + Math.cos(elapsed * 0.75 + card.phase) * 0.45;
        const scatZ = card.scatterPos.z + Math.cos(elapsed * 0.55 + card.phase) * 0.5;

        this._tmpVec.set(
          THREE.MathUtils.lerp(treeX, scatX, easedScatter),
          THREE.MathUtils.lerp(treeY, scatY, easedScatter),
          THREE.MathUtils.lerp(treeZ, scatZ, easedScatter)
        );
        card.root.position.lerp(this._tmpVec, lerpRate);

        // 非聚焦时轻轻朝向相机
        this._dummyObj.position.copy(card.root.position);
        this._dummyObj.lookAt(camera.position);
        card.root.quaternion.slerp(this._dummyObj.quaternion, lerpRate);

        const baseScale = this.focusedIndex >= 0 ? 0.72 : THREE.MathUtils.lerp(0.92, 1.08, easedScatter);
        const nextScale = THREE.MathUtils.lerp(card.root.scale.x, baseScale, lerpRate);
        card.root.scale.setScalar(nextScale);

        const targetGlow = this.focusedIndex >= 0 ? 0.08 : THREE.MathUtils.lerp(0.18, 0.26, easedScatter);
        card.glowMaterial.opacity = THREE.MathUtils.lerp(card.glowMaterial.opacity, targetGlow, lerpRate);
      }
    }
  }
}
