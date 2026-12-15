import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { WinterEnvironment } from './Environment.js';
import { ChristmasTreeSystem } from './TreeSystem.js';
import { PhotoGallery } from './PhotoGallery.js';
import { IntroMeteorSequence } from './IntroMeteor.js';
import { resolveTheme } from '../config/defaultConfig.js';

export const SCENE_STATES = {
  TREE: 'TREE',
  SCATTER: 'SCATTER',
  PHOTO_FOCUS: 'PHOTO_FOCUS',
};

export class ChristmasScene {
  constructor(container, initialConfig, callbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    this.isMobile = window.innerWidth < 768 || /iPad|iPhone|Android/i.test(navigator.userAgent);

    this.state = SCENE_STATES.TREE;
    this.scatterFactor = 0;
    this.targetScatter = 0;
    this.focusDim = 1.0;

    // 相机轨道参数
    this.camYaw = 0;
    this.targetCamYaw = 0;
    this.camPitch = 0.12;
    this.targetCamPitch = 0.12;
    this.camRadius = this.isMobile ? 21.5 : 17.5;
    this.targetCamRadius = this.camRadius;
    this.autoRotateSpeed = 0.11;

    // 手势驱动视角偏移
    this.handOrbitActive = false;
    this.handTargetYawOffset = 0;
    this.handTargetPitchOffset = 0;

    // 指针拖拽与双指缩放状态
    this.isDragging = false;
    this.activePointers = new Map();
    this.pinchStartDist = 0;
    this.pinchStartRadius = this.camRadius;
    this.wasMultiTouch = false;
    this.pointerDownPos = { x: 0, y: 0 };
    this.lastPointer = { x: 0, y: 0 };

    this.raycaster = new THREE.Raycaster();
    this.pointerNDC = new THREE.Vector2();

    const theme = resolveTheme(initialConfig.theme, initialConfig.customColors);
    this._initRenderer();
    this._initLights();

    this.environment = new WinterEnvironment(this.scene, theme, this.isMobile);
    this.treeSystem = new ChristmasTreeSystem(this.scene, theme, this.isMobile);
    this.photoGallery = new PhotoGallery(this.scene);
    this.photoGallery.setPhotos(initialConfig.photos || []);
    this.introMeteor = new IntroMeteorSequence(this.scene, { isMobile: this.isMobile, duration: 9.8 });
    this._lastIntroPhase = '';

    this._bindEvents();
    this.clock = new THREE.Clock();
    this.playIntro();
    this._animate = this._animate.bind(this);
    this._rafId = requestAnimationFrame(this._animate);
  }

  _initRenderer() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#01030a', 0.0016);

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 320);
    this.camera.position.set(0, 2.2, this.camRadius);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.isMobile ? 1.5 : 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.container.appendChild(this.renderer.domElement);

    // 泛光后处理：较高阈值仅让星芒和灯串发散柔和光晕，避免整棵树过曝
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      this.isMobile ? 0.32 : 0.38, // strength
      0.42, // radius
      0.76 // threshold
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
  }

  _initLights() {
    // 柔冷夜空环境光 + 半球补光，凸显云杉枝叶的立体明暗层次
    const hemi = new THREE.HemisphereLight('#a6d8ff', '#1b2c40', 0.95);
    this.scene.add(hemi);

    // 树内暖金核心光，照亮枝缝与树底礼物盒
    const treeCoreLight = new THREE.PointLight('#ffd17a', 2.4, 24, 1.45);
    treeCoreLight.position.set(0, 1.2, 0);
    this.scene.add(treeCoreLight);
    this.treeCoreLight = treeCoreLight;

    // 前侧暖色主光，让实体松枝、红丝绒蝴蝶结和彩球高光立体鲜明
    const warmFrontLight = new THREE.DirectionalLight('#ffecd2', 1.35);
    warmFrontLight.position.set(8, 12, 16);
    this.scene.add(warmFrontLight);

    // 侧后方极光冷色轮廓光，勾勒树冠边缘与积雪
    const rimLight = new THREE.DirectionalLight('#4cf5d0', 0.72);
    rimLight.position.set(-14, 11, -14);
    this.scene.add(rimLight);
  }

  _bindEvents() {
    this._onResize = () => {
      const width = this.container.clientWidth || window.innerWidth;
      const height = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(width, height);
      this.composer.setSize(width, height);
      if (width < 768 && this.targetCamRadius < 19) {
        this.targetCamRadius = 21.5;
      }
    };
    window.addEventListener('resize', this._onResize);

    const dom = this.renderer.domElement;

    const getPinchDistance = () => {
      const pts = Array.from(this.activePointers.values());
      if (pts.length < 2) return 0;
      return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    };

    dom.addEventListener('pointerdown', (e) => {
      if (this.introMeteor?.isRunning()) return;
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.activePointers.size === 1) {
        this.isDragging = true;
        this.wasMultiTouch = false;
        this.pointerDownPos = { x: e.clientX, y: e.clientY };
        this.lastPointer = { x: e.clientX, y: e.clientY };
      } else if (this.activePointers.size === 2) {
        this.isDragging = false;
        this.wasMultiTouch = true;
        this.pinchStartDist = getPinchDistance();
        this.pinchStartRadius = this.targetCamRadius;
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.activePointers.has(e.pointerId)) return;
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.activePointers.size === 2) {
        const dist = getPinchDistance();
        if (this.pinchStartDist > 10 && dist > 10) {
          const scale = this.pinchStartDist / dist;
          this.targetCamRadius = THREE.MathUtils.clamp(this.pinchStartRadius * scale, 11.5, 30);
        }
        return;
      }

      if (!this.isDragging || this.activePointers.size !== 1) return;
      const dx = e.clientX - this.lastPointer.x;
      const dy = e.clientY - this.lastPointer.y;
      this.lastPointer = { x: e.clientX, y: e.clientY };

      this.targetCamYaw -= dx * 0.0055;
      this.targetCamPitch = THREE.MathUtils.clamp(this.targetCamPitch + dy * 0.004, -0.12, 0.55);
    });

    const handlePointerEnd = (e) => {
      if (!this.activePointers.has(e.pointerId)) return;
      this.activePointers.delete(e.pointerId);

      if (this.activePointers.size === 1) {
        // 双指松开一根手指后平滑切回单指位置，避免跳动
        const remaining = Array.from(this.activePointers.values())[0];
        this.lastPointer = { x: remaining.x, y: remaining.y };
        this.isDragging = true;
        return;
      }

      if (this.activePointers.size === 0) {
        const wasDragging = this.isDragging;
        this.isDragging = false;

        if (wasDragging && !this.wasMultiTouch && e.type === 'pointerup') {
          const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
          if (dist < 8 && e.target === dom) {
            this._handleCanvasClick(e.clientX, e.clientY);
          }
        }
        this.wasMultiTouch = false;
      }
    };

    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);

    dom.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.targetCamRadius = THREE.MathUtils.clamp(this.targetCamRadius + e.deltaY * 0.01, 11.5, 30);
      },
      { passive: false }
    );
  }

  _handleCanvasClick(clientX, clientY) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const hits = this.raycaster.intersectObjects(this.photoGallery.getInteractiveMeshes(), false);

    if (hits.length > 0) {
      const idx = hits[0].object.userData.photoIndex;
      if (this.state === SCENE_STATES.PHOTO_FOCUS && this.photoGallery.focusedIndex === idx) {
        this.setState(SCENE_STATES.SCATTER);
      } else {
        this.focusPhotoByIndex(idx);
      }
    } else if (this.state === SCENE_STATES.PHOTO_FOCUS) {
      this.setState(SCENE_STATES.SCATTER);
    }
  }

  playIntro() {
    this.setState(SCENE_STATES.TREE);
    this.scatterFactor = 0;
    this.targetScatter = 0;
    this.camYaw = 0;
    this.targetCamYaw = 0;
    this.camPitch = 0.12;
    this.targetCamPitch = 0.12;
    this.isDragging = false;
    this.activePointers.clear();

    this.introMeteor.start();
    if (this.callbacks.onIntroStateChange) {
      this.callbacks.onIntroStateChange(true);
    }
  }

  skipIntro() {
    if (!this.introMeteor.isRunning()) return;
    this.introMeteor.stop();
    this.treeSystem.group.scale.setScalar(1);
    this.photoGallery.group.visible = true;
    this.photoGallery.group.scale.setScalar(1);

    const lookY = 1.1;
    const horizR = Math.cos(this.camPitch) * this.camRadius;
    this.camera.position.set(
      Math.sin(this.camYaw) * horizR,
      lookY + Math.sin(this.camPitch) * this.camRadius,
      Math.cos(this.camYaw) * horizR
    );
    this.camera.lookAt(0, lookY, 0);

    if (this.callbacks.onIntroStateChange) {
      this.callbacks.onIntroStateChange(false);
    }
  }

  isIntroRunning() {
    return this.introMeteor.isRunning();
  }

  setState(nextState, options = {}) {
    if (nextState === SCENE_STATES.TREE) {
      this.state = SCENE_STATES.TREE;
      this.targetScatter = 0;
      this.photoGallery.clearFocus();
    } else if (nextState === SCENE_STATES.SCATTER) {
      this.state = SCENE_STATES.SCATTER;
      this.targetScatter = 1;
      this.photoGallery.clearFocus();
    } else if (nextState === SCENE_STATES.PHOTO_FOCUS) {
      this.state = SCENE_STATES.PHOTO_FOCUS;
      this.targetScatter = 1;
      if (typeof options.photoIndex === 'number') {
        this.photoGallery.focusPhoto(options.photoIndex);
      } else if (this.photoGallery.focusedIndex < 0) {
        this.photoGallery.focusNextPhoto();
      }
    }

    if (this.callbacks.onStateChange) {
      this.callbacks.onStateChange(this.state, this.photoGallery.getFocusedPhoto(), this.photoGallery.focusedIndex);
    }
  }

  focusPhotoByIndex(index) {
    this.setState(SCENE_STATES.PHOTO_FOCUS, { photoIndex: index });
  }

  nextPhoto() {
    const idx = this.photoGallery.focusNextPhoto();
    if (idx >= 0) {
      this.setState(SCENE_STATES.PHOTO_FOCUS, { photoIndex: idx });
    }
  }

  prevPhoto() {
    const idx = this.photoGallery.focusPrevPhoto();
    if (idx >= 0) {
      this.setState(SCENE_STATES.PHOTO_FOCUS, { photoIndex: idx });
    }
  }

  setPhotos(photos) {
    this.photoGallery.setPhotos(photos);
    if (this.state === SCENE_STATES.PHOTO_FOCUS && this.callbacks.onStateChange) {
      this.callbacks.onStateChange(this.state, this.photoGallery.getFocusedPhoto(), this.photoGallery.focusedIndex);
    }
  }

  applyTheme(themeId, customColors = null) {
    const theme = resolveTheme(themeId, customColors);
    this.environment.applyTheme(theme);
    this.treeSystem.applyTheme(theme);
  }

  setHandOrbit(active, normX = 0, normY = 0) {
    this.handOrbitActive = active;
    if (active) {
      // normX, normY 范围 [-1, 1]
      this.handTargetYawOffset = normX * 1.45;
      this.handTargetPitchOffset = THREE.MathUtils.clamp(normY * 0.34, -0.15, 0.38);
    }
  }

  _animate() {
    this._rafId = requestAnimationFrame(this._animate);

    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.getElapsedTime();

    // 平滑状态过渡
    const morphRate = 1 - Math.exp(-3.4 * dt);
    this.scatterFactor = THREE.MathUtils.lerp(this.scatterFactor, this.targetScatter, morphRate);

    const targetDim = this.state === SCENE_STATES.PHOTO_FOCUS ? 0.52 : 1.0;
    this.focusDim = THREE.MathUtils.lerp(this.focusDim, targetDim, 1 - Math.exp(-4.5 * dt));

    // 开场流星穿梭星河模式 vs 正常互动模式
    const introRunning = this.introMeteor.isRunning();
    let lightBoost = 0;

    if (introRunning) {
      this.introMeteor.update(dt, this.camera, this.camRadius, this.camPitch, () => {
        this.treeSystem.group.scale.setScalar(1);
        this.photoGallery.group.visible = true;
        this.photoGallery.group.scale.setScalar(1);
        if (this.callbacks.onIntroStateChange) {
          this.callbacks.onIntroStateChange(false);
        }
      });

      const reveal = this.introMeteor.getTreeRevealState();
      this.treeSystem.group.scale.setScalar(reveal.treeScale);
      this.photoGallery.group.visible = reveal.photoReveal > 0.02;
      this.photoGallery.group.scale.setScalar(Math.max(0.01, reveal.photoReveal));
      lightBoost = reveal.lightBoost;
      this.bloomPass.strength = 0.42 + lightBoost * 0.07;

      if (reveal.phase !== this._lastIntroPhase) {
        this._lastIntroPhase = reveal.phase;
        if (this.callbacks.onIntroPhaseChange) {
          this.callbacks.onIntroPhaseChange(reveal.phase);
        }
      }
    } else {
      this.treeSystem.group.scale.setScalar(1);
      this.photoGallery.group.visible = true;
      this.photoGallery.group.scale.setScalar(1);

      // 聚焦时稍微收敛泛光强度，保证照片清晰
      const targetBloom = this.state === SCENE_STATES.PHOTO_FOCUS ? 0.18 : this.isMobile ? 0.34 : 0.4;
      this.bloomPass.strength = THREE.MathUtils.lerp(this.bloomPass.strength, targetBloom, 1 - Math.exp(-4.5 * dt));

      // 自动缓转（非拖拽且非照片聚焦时）
      if (!this.isDragging && this.state !== SCENE_STATES.PHOTO_FOCUS && !this.handOrbitActive) {
        this.targetCamYaw += this.autoRotateSpeed * dt;
      }

      const desiredYaw = this.targetCamYaw + (this.handOrbitActive ? this.handTargetYawOffset : 0);
      const desiredPitch = THREE.MathUtils.clamp(
        this.targetCamPitch + (this.handOrbitActive ? this.handTargetPitchOffset : 0),
        -0.12,
        0.56
      );

      const camLerp = 1 - Math.exp(-4.2 * dt);
      this.camYaw = THREE.MathUtils.lerp(this.camYaw, desiredYaw, camLerp);
      this.camPitch = THREE.MathUtils.lerp(this.camPitch, desiredPitch, camLerp);
      this.camRadius = THREE.MathUtils.lerp(this.camRadius, this.targetCamRadius, camLerp);

      const lookY = THREE.MathUtils.lerp(1.1, 1.5, this.scatterFactor);
      const horizR = Math.cos(this.camPitch) * this.camRadius;
      this.camera.position.set(
        Math.sin(this.camYaw) * horizR,
        lookY + Math.sin(this.camPitch) * this.camRadius,
        Math.cos(this.camYaw) * horizR
      );
      this.camera.lookAt(0, lookY, 0);
    }

    // 树核心暖光强度随聚散与流星点亮变化
    this.treeCoreLight.intensity = THREE.MathUtils.lerp(2.3, 1.25, this.scatterFactor) + lightBoost;

    this.environment.update(elapsed, dt, this.scatterFactor);
    this.treeSystem.update(elapsed, dt, this.scatterFactor, this.focusDim);
    this.photoGallery.update(elapsed, dt, this.scatterFactor, this.camera);

    this.composer.render();
  }

  dispose() {
    cancelAnimationFrame(this._rafId);
    window.removeEventListener('resize', this._onResize);
    this.renderer.dispose();
  }
}
