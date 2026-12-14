import * as THREE from 'three';

function createCometGlowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.2, 'rgba(255,244,195,0.95)');
  grad.addColorStop(0.5, 'rgba(110,235,255,0.45)');
  grad.addColorStop(1, 'rgba(80,170,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export class IntroMeteorSequence {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.duration = options.duration || 9.8;
    this.impactT = 0.82; // 前 8 秒沉浸穿梭星河，随后盘旋汇入树顶星星并点亮圣诞树
    this.isMobile = Boolean(options.isMobile);

    this.active = false;
    this.elapsed = 0;
    this.impactTriggered = false;
    this.phase = 'travel';

    this.group = new THREE.Group();
    this.group.visible = false;
    this.scene.add(this.group);

    this._buildCurve();
    this._createMeteorHead();
    this._createCometTail();
    this._createImpactShockwave();

    this._tmpPos = new THREE.Vector3();
    this._tmpTan = new THREE.Vector3();
    this._tmpRight = new THREE.Vector3();
    this._tmpUp = new THREE.Vector3(0, 1, 0);
    this._tmpCamTarget = new THREE.Vector3();
    this._tmpLookTarget = new THREE.Vector3();
    this._tmpHeroCam = new THREE.Vector3();
    this._tmpHeroLook = new THREE.Vector3(0, 1.1, 0);
  }

  _buildCurve() {
    // 更悠长宏大的星河穿越轨迹：先在深空星河旋臂中蜿蜒飞行，再遇见并盘旋点亮圣诞树
    this.curve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-92, 28, 108),
        new THREE.Vector3(-68, 20, 86),
        new THREE.Vector3(-40, 15.5, 68),
        new THREE.Vector3(-18, 11.2, 51),
        new THREE.Vector3(14, 7.2, 37),
        new THREE.Vector3(-11, 5.2, 23),
        new THREE.Vector3(10.5, 3.0, 13.5),
        new THREE.Vector3(5.8, -0.4, 4.8),
        new THREE.Vector3(-4.5, 1.9, -2.4),
        new THREE.Vector3(2.2, 4.6, 2.0),
        new THREE.Vector3(0, 6.65, 0),
      ],
      false,
      'catmullrom',
      0.5
    );
  }

  _createMeteorHead() {
    this.headGroup = new THREE.Group();

    const coreGeo = new THREE.SphereGeometry(0.18, 16, 16);
    const coreMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      toneMapped: false,
    });
    this.coreMesh = new THREE.Mesh(coreGeo, coreMat);
    this.headGroup.add(this.coreMesh);

    const glowTex = createCometGlowTexture();
    const haloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: '#fff8e1',
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.haloSprite = new THREE.Sprite(haloMat);
    this.haloSprite.scale.set(2.4, 2.4, 1);
    this.headGroup.add(this.haloSprite);

    const outerHaloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: '#93c5fd',
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.outerHalo = new THREE.Sprite(outerHaloMat);
    this.outerHalo.scale.set(4.8, 4.8, 1);
    this.headGroup.add(this.outerHalo);

    // 流星自带动态点光源，掠过圣诞树枝叶时照亮松枝与彩球
    this.meteorLight = new THREE.PointLight('#ffe8a3', 5.0, 26, 1.4);
    this.headGroup.add(this.meteorLight);

    this.group.add(this.headGroup);
  }

  _createCometTail() {
    const count = this.isMobile ? 220 : 380;
    this.tailCount = count;
    this.tailCursor = 0;

    this.tailPositions = new Float32Array(count * 3);
    this.tailVelocities = new Float32Array(count * 3);
    this.tailAges = new Float32Array(count);
    this.tailMaxAges = new Float32Array(count);
    this.tailSizes = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      this.tailAges[i] = 99;
      this.tailMaxAges[i] = 0.8;
      this.tailSizes[i] = 1.0;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.tailPositions, 3));
    geo.setAttribute('aLife', new THREE.BufferAttribute(new Float32Array(count), 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.tailSizes, 1));
    this.tailGeo = geo;

    this.tailMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      },
      vertexShader: `
        attribute float aLife;
        attribute float aSize;
        uniform float uPixelRatio;
        varying float vLife;
        void main() {
          vLife = aLife;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPos;
          float scale = mix(0.15, 1.05, aLife) * aSize;
          float px = scale * uPixelRatio * (56.0 / max(2.2, -mvPos.z));
          gl_PointSize = clamp(px, 1.0 * uPixelRatio, 8.5 * uPixelRatio);
        }
      `,
      fragmentShader: `
        varying float vLife;
        void main() {
          if (vLife <= 0.001) discard;
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float glow = exp(-d * d * 24.0);
          // 真实彗尾色温：白热头部 -> 淡蓝离子尾 -> 暖金微尘
          vec3 col = mix(vec3(0.45, 0.68, 1.0), vec3(1.0, 0.87, 0.58), smoothstep(0.0, 0.58, vLife));
          col = mix(col, vec3(1.0, 0.99, 0.95), smoothstep(0.58, 1.0, vLife));
          gl_FragColor = vec4(col, glow * vLife * 0.92);
        }
      `,
    });

    this.tailPoints = new THREE.Points(geo, this.tailMat);
    this.tailPoints.frustumCulled = false;
    this.group.add(this.tailPoints);
  }

  _createImpactShockwave() {
    // 点亮树顶星时的扩散星环光波
    const ringGeo = new THREE.RingGeometry(0.65, 1.0, 64);
    this.shockwaveMat = new THREE.MeshBasicMaterial({
      color: '#ffe49e',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.shockwaveMesh = new THREE.Mesh(ringGeo, this.shockwaveMat);
    this.shockwaveMesh.position.set(0, 6.65, 0);
    this.group.add(this.shockwaveMesh);

    // 点亮瞬间的放射星尘火花
    const sparkCount = this.isMobile ? 70 : 130;
    this.sparkCount = sparkCount;
    this.sparkPos = new Float32Array(sparkCount * 3);
    this.sparkVel = new Float32Array(sparkCount * 3);
    this.sparkLife = 0;

    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3));
    this.sparkGeo = sparkGeo;

    this.sparkMat = new THREE.PointsMaterial({
      size: 0.28,
      color: '#ffe8a3',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparkPoints = new THREE.Points(sparkGeo, this.sparkMat);
    this.sparkPoints.frustumCulled = false;
    this.group.add(this.sparkPoints);
  }

  _spawnTailParticle(origin, tangent) {
    const idx = this.tailCursor;
    this.tailCursor = (this.tailCursor + 1) % this.tailCount;

    const spread = 0.22;
    this.tailPositions[idx * 3] = origin.x + (Math.random() - 0.5) * spread;
    this.tailPositions[idx * 3 + 1] = origin.y + (Math.random() - 0.5) * spread;
    this.tailPositions[idx * 3 + 2] = origin.z + (Math.random() - 0.5) * spread;

    // 反向略带弥散速度，拉出丝滑写实彗星尘尾
    this.tailVelocities[idx * 3] = -tangent.x * (1.8 + Math.random() * 2.6) + (Math.random() - 0.5) * 0.85;
    this.tailVelocities[idx * 3 + 1] = -tangent.y * (1.8 + Math.random() * 2.6) + (Math.random() - 0.5) * 0.85;
    this.tailVelocities[idx * 3 + 2] = -tangent.z * (1.8 + Math.random() * 2.6) + (Math.random() - 0.5) * 0.85;

    this.tailAges[idx] = 0;
    this.tailMaxAges[idx] = 0.95 + Math.random() * 0.85;
    this.tailSizes[idx] = 0.55 + Math.random() * 1.15;
  }

  _triggerImpactBurst() {
    this.impactTriggered = true;
    this.sparkLife = 1.0;

    for (let i = 0; i < this.sparkCount; i++) {
      this.sparkPos[i * 3] = 0;
      this.sparkPos[i * 3 + 1] = 6.65;
      this.sparkPos[i * 3 + 2] = 0;

      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const speed = 3.5 + Math.random() * 9.5;
      this.sparkVel[i * 3] = Math.sin(phi) * Math.cos(theta) * speed;
      this.sparkVel[i * 3 + 1] = Math.cos(phi) * speed * 0.85;
      this.sparkVel[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * speed;
    }
    this.sparkGeo.attributes.position.needsUpdate = true;
  }

  start() {
    this.active = true;
    this.elapsed = 0;
    this.impactTriggered = false;
    this.phase = 'travel';
    this.sparkLife = 0;
    this.group.visible = true;
    this.headGroup.visible = true;
    this.shockwaveMat.opacity = 0;
    this.sparkMat.opacity = 0;

    for (let i = 0; i < this.tailCount; i++) {
      this.tailAges[i] = 99;
    }
  }

  stop() {
    this.active = false;
    this.group.visible = false;
    this.headGroup.visible = false;
    this.shockwaveMat.opacity = 0;
    this.sparkMat.opacity = 0;
  }

  isRunning() {
    return this.active;
  }

  getProgress() {
    return THREE.MathUtils.clamp(this.elapsed / this.duration, 0, 1);
  }

  // 返回当前开场阶段下圣诞树的显现比例与光晕加成
  getTreeRevealState() {
    if (!this.active) {
      return { treeScale: 1, photoReveal: 1, lightBoost: 0, phase: 'done' };
    }
    const p = this.getProgress();
    // 前半段专注在星河中穿梭；进入中后段后，圣诞树在星河深处逐渐浮现并舒展盛放
    const treeScale = THREE.MathUtils.lerp(0.06, 1.0, THREE.MathUtils.smoothstep(p, 0.36, this.impactT));
    const photoReveal = THREE.MathUtils.smoothstep(p, this.impactT - 0.03, 0.96);
    const impactDist = Math.abs(p - this.impactT);
    const lightBoost = Math.exp(-impactDist * impactDist * 160.0) * 3.8;
    const phase = p < 0.46 ? 'travel' : p < this.impactT ? 'encounter' : 'bloom';
    return { treeScale, photoReveal, lightBoost, phase };
  }

  update(dt, camera, heroCamRadius, heroPitch, onComplete) {
    if (!this.active) return;

    this.elapsed += dt;
    const p = this.getProgress();

    // 计算最终英雄机位（与 ChristmasScene 默认机位完全一致，实现无缝交接）
    const heroY = 1.1 + Math.sin(heroPitch) * heroCamRadius;
    const heroZ = Math.cos(heroPitch) * heroCamRadius;
    this._tmpHeroCam.set(0, heroY, heroZ);

    // 1. 流星沿星河曲线飞向圣诞树
    if (p <= this.impactT) {
      const flightRaw = p / this.impactT;
      // 前 60% 匀速悠然穿越星河，临近圣诞树时柔缓减速盘旋
      const flightT = 1 - Math.pow(1 - flightRaw, 1.32);

      this.curve.getPoint(flightT, this._tmpPos);
      this.curve.getTangent(flightT, this._tmpTan).normalize();

      this.headGroup.visible = true;
      this.headGroup.position.copy(this._tmpPos);
      const pulse = 1 + Math.sin(this.elapsed * 20) * 0.1;
      this.haloSprite.scale.set(2.4 * pulse, 2.4 * pulse, 1);

      // 发射密集细腻的星尘拖尾粒子
      const emitCount = this.isMobile ? 6 : 10;
      for (let i = 0; i < emitCount; i++) {
        this._spawnTailParticle(this._tmpPos, this._tmpTan);
      }

      // 电影感追随镜头：悠然紧随流星穿行在螺旋星河之中，缓慢切向圣诞树全景
      this._tmpRight.crossVectors(this._tmpTan, this._tmpUp).normalize();
      const followBack = THREE.MathUtils.lerp(11.0, 13.8, flightRaw);
      const sideOffset = Math.sin(flightRaw * Math.PI * 1.5) * 4.5;
      const liftY = THREE.MathUtils.lerp(2.4, 3.2, flightRaw);

      this._tmpCamTarget
        .copy(this._tmpPos)
        .addScaledVector(this._tmpTan, -followBack)
        .addScaledVector(this._tmpRight, sideOffset);
      this._tmpCamTarget.y += liftY;

      // 最后阶段平滑向英雄机位过渡
      const approachBlend = THREE.MathUtils.smoothstep(flightRaw, 0.78, 1.0) * 0.55;
      this._tmpCamTarget.lerp(this._tmpHeroCam, approachBlend);

      // 前半段专注凝望流星与前方浩瀚星河，后半段视线逐渐聚焦到远方亮起的圣诞树
      const lookAhead = this._tmpPos.clone().addScaledVector(this._tmpTan, 12);
      const focusTreeBlend = THREE.MathUtils.smoothstep(flightRaw, 0.48, 0.92);
      this._tmpLookTarget.lerpVectors(lookAhead, this._tmpHeroLook, focusTreeBlend);

      const camSmooth = this.elapsed < 0.08 ? 1 : 1 - Math.exp(-5.0 * dt);
      camera.position.lerp(this._tmpCamTarget, camSmooth);
      camera.lookAt(this._tmpLookTarget);
    } else {
      // 2. 流星汇入树顶星 -> 触发星环爆闪，镜头平滑拉远定格全景
      if (!this.impactTriggered) {
        this._triggerImpactBurst();
      }
      this.headGroup.visible = false;

      const settleT = THREE.MathUtils.clamp((p - this.impactT) / (1 - this.impactT), 0, 1);
      const easedSettle = 1 - Math.pow(1 - settleT, 3);
      camera.position.lerp(this._tmpHeroCam, Math.max(easedSettle * 0.16, 1 - Math.exp(-4.8 * dt)));
      camera.lookAt(this._tmpHeroLook);

      // 树顶星环光波扩散
      const waveScale = 0.6 + settleT * 15.0;
      this.shockwaveMesh.scale.setScalar(waveScale);
      this.shockwaveMesh.lookAt(camera.position);
      this.shockwaveMat.opacity = Math.max(0, (1 - settleT) * (1 - settleT) * 0.82);
    }

    // 更新流星拖尾粒子物理与寿命
    const lifeAttr = this.tailGeo.attributes.aLife;
    const sizeAttr = this.tailGeo.attributes.aSize;
    const posAttr = this.tailGeo.attributes.position;
    for (let i = 0; i < this.tailCount; i++) {
      if (this.tailAges[i] < this.tailMaxAges[i]) {
        this.tailAges[i] += dt;
        const remain = Math.max(0, 1 - this.tailAges[i] / this.tailMaxAges[i]);
        lifeAttr.array[i] = remain;
        sizeAttr.array[i] = this.tailSizes[i];
        posAttr.array[i * 3] += this.tailVelocities[i * 3] * dt;
        posAttr.array[i * 3 + 1] += this.tailVelocities[i * 3 + 1] * dt;
        posAttr.array[i * 3 + 2] += this.tailVelocities[i * 3 + 2] * dt;
        // 阻力衰减
        this.tailVelocities[i * 3] *= 0.96;
        this.tailVelocities[i * 3 + 1] *= 0.96;
        this.tailVelocities[i * 3 + 2] *= 0.96;
      } else {
        lifeAttr.array[i] = 0;
      }
    }
    posAttr.needsUpdate = true;
    lifeAttr.needsUpdate = true;
    sizeAttr.needsUpdate = true;

    // 更新点亮瞬间火花
    if (this.sparkLife > 0) {
      this.sparkLife = Math.max(0, this.sparkLife - dt * 0.72);
      this.sparkMat.opacity = this.sparkLife * 0.9;
      for (let i = 0; i < this.sparkCount; i++) {
        this.sparkPos[i * 3] += this.sparkVel[i * 3] * dt;
        this.sparkPos[i * 3 + 1] += this.sparkVel[i * 3 + 1] * dt;
        this.sparkPos[i * 3 + 2] += this.sparkVel[i * 3 + 2] * dt;
        this.sparkVel[i * 3] *= 0.95;
        this.sparkVel[i * 3 + 1] = this.sparkVel[i * 3 + 1] * 0.95 - 0.8 * dt;
        this.sparkVel[i * 3 + 2] *= 0.95;
      }
      this.sparkGeo.attributes.position.needsUpdate = true;
    }

    // 结束开场，无缝交还自由交互
    if (p >= 1) {
      camera.position.copy(this._tmpHeroCam);
      camera.lookAt(this._tmpHeroLook);
      this.stop();
      if (onComplete) onComplete();
    }
  }
}
