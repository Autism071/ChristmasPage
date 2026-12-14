import * as THREE from 'three';

function createSoftStarTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.28, 'rgba(235,245,255,0.88)');
  grad.addColorStop(0.65, 'rgba(170,210,255,0.24)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export class WinterEnvironment {
  constructor(scene, theme, isMobile = false) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.starTexture = createSoftStarTexture();
    this.isMobile = isMobile;

    this._createCosmicSkyDome(theme);
    this._createMilkyWayGalaxy(theme);
    this._createDeepStarfield();
    this._createNebulaRibbons(theme);
    this._createCosmicPedestal(theme);
    this._createFloatingStardust();
    this._createAmbientShootingStars();
  }

  // 深空星云天球 + 斜贯夜空的银河光带 Shader
  _createCosmicSkyDome(theme) {
    const skyGeo = new THREE.SphereGeometry(220, 48, 32);
    this.skyMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uColorA: { value: new THREE.Color(theme.auroraColorA || '#38bdf8') },
        uColorB: { value: new THREE.Color(theme.auroraColorB || '#6366f1') },
        uColorC: { value: new THREE.Color(theme.auroraColorC || '#f472b6') },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vDir;
        uniform float uTime;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform vec3 uColorC;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p = p * 2.05 + vec2(13.4, 7.1);
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 d = normalize(vDir);
          // 极深宇宙底色
          vec3 col = mix(vec3(0.008, 0.015, 0.048), vec3(0.02, 0.036, 0.095), smoothstep(-0.6, 0.7, d.y));

          // 倾斜 28 度的银河主带
          vec3 galAxis = normalize(vec3(0.32, 0.88, 0.35));
          float bandDist = abs(dot(d, galAxis));
          float galacticBand = exp(-bandDist * bandDist * 9.5);

          float lon = atan(d.z, d.x);
          float lat = asin(clamp(d.y, -1.0, 1.0));
          vec2 uv = vec2(lon * 1.45, lat * 2.2);

          float n1 = fbm(uv * 1.8 + vec2(uTime * 0.012, -uTime * 0.008));
          float n2 = fbm(uv * 3.6 - vec2(uTime * 0.016, uTime * 0.01));

          // 银河尘埃暗带与亮核交错
          float dustLane = smoothstep(0.35, 0.78, n2);
          float coreGlow = galacticBand * (0.42 + 0.85 * n1) * (0.55 + 0.45 * dustLane);

          vec3 nebula = mix(uColorB, uColorA, smoothstep(0.25, 0.75, n1));
          nebula = mix(nebula, uColorC, smoothstep(0.45, 0.9, n2) * 0.55);

          col += nebula * coreGlow * 0.42;
          // 银河中心淡淡的暖金星核光
          col += vec3(0.95, 0.82, 0.62) * pow(galacticBand, 2.2) * smoothstep(0.48, 0.88, n1) * 0.16;

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const sky = new THREE.Mesh(skyGeo, this.skyMaterial);
    this.group.add(sky);
  }

  // 环绕圣诞树的 3D 螺旋星河粒子盘（在星河中穿梭时极具纵深感）
  _createMilkyWayGalaxy(theme) {
    const count = this.isMobile ? 2500 : 4800;
    this.galaxyCount = count;

    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const phases = new Float32Array(count);

    const colInner = new THREE.Color('#fff2cf');
    const colArmA = new THREE.Color(theme.auroraColorA || '#5ce1e6');
    const colArmB = new THREE.Color(theme.auroraColorB || '#7c8cff');
    const colAccent = new THREE.Color(theme.auroraColorC || '#f472b6');

    const arms = 4;
    for (let i = 0; i < count; i++) {
      // 从近处星环延伸到 138 单位深空，让更长距离的流星穿梭全程置身璀璨星河
      const isOuterRibbon = i < count * 0.82;
      const radius = isOuterRibbon
        ? 8.5 + Math.pow(Math.random(), 0.7) * 130.0
        : 4.8 + Math.random() * 14.0;

      const armAngle = ((i % arms) / arms) * Math.PI * 2;
      const spinAngle = radius * 0.11;
      const scatter = (Math.random() - 0.5) * (0.65 + radius * 0.025);
      const angle = armAngle + spinAngle + scatter;

      // 微微倾斜的银河平面 + 上下弥散厚度
      const verticalSpread = (Math.random() - 0.5) * Math.pow(Math.random(), 1.35) * (5.5 + radius * 0.24);
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const y = verticalSpread + Math.sin(angle * 1.5) * (radius * 0.09) - 1.0;

      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      const t = THREE.MathUtils.clamp((radius - 6) / 72, 0, 1);
      const c = colInner.clone();
      const armCol = i % 2 === 0 ? colArmA : colArmB;
      c.lerp(armCol, Math.pow(t, 0.55));
      if (Math.random() < 0.16) c.lerp(colAccent, 0.55);

      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;

      scales[i] = Math.random() < 0.1 ? 2.4 + Math.random() * 2.2 : 0.8 + Math.random() * 1.5;
      phases[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    this.galaxyGeo = geo;

    this.galaxyMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aScale;
        attribute float aPhase;
        uniform float uTime;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vTwinkle;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPos;
          vColor = aColor;
          vTwinkle = 0.58 + 0.42 * sin(uTime * 2.1 + aPhase);
          gl_PointSize = aScale * uPixelRatio * (115.0 / max(2.0, -mvPos.z));
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vTwinkle;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float glow = smoothstep(0.5, 0.0, d);
          float core = smoothstep(0.2, 0.0, d);
          vec3 col = vColor + vec3(0.35) * core;
          gl_FragColor = vec4(col, glow * vTwinkle * 0.85);
        }
      `,
    });

    this.galaxyPoints = new THREE.Points(geo, this.galaxyMaterial);
    // 让星河盘略微倾斜，形成电影感宇宙构图
    this.galaxyPoints.rotation.z = 0.24;
    this.galaxyPoints.rotation.x = 0.12;
    this.group.add(this.galaxyPoints);
  }

  // 全方位深空背景繁星
  _createDeepStarfield() {
    const count = this.isMobile ? 1200 : 2200;
    const positions = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const phases = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const radius = 115 + Math.random() * 82;
      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.cos(phi);
      positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
      scales[i] = 0.65 + Math.random() * 2.0;
      phases[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    this.starMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      },
      vertexShader: `
        attribute float aScale;
        attribute float aPhase;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vTwinkle;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPos;
          vTwinkle = 0.45 + 0.55 * sin(uTime * 1.7 + aPhase);
          gl_PointSize = aScale * uPixelRatio * (190.0 / max(5.0, -mvPos.z));
        }
      `,
      fragmentShader: `
        varying float vTwinkle;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          float alpha = smoothstep(0.5, 0.04, d) * vTwinkle;
          gl_FragColor = vec4(0.9, 0.95, 1.0, alpha);
        }
      `,
    });

    const stars = new THREE.Points(geo, this.starMaterial);
    this.group.add(stars);
  }

  // 飘浮在星河深处的柔性星云光带（保留极光梦幻感，与银河融合）
  _createNebulaRibbons(theme) {
    this.auroraMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uColorA: { value: new THREE.Color(theme.auroraColorA) },
        uColorB: { value: new THREE.Color(theme.auroraColorB) },
        uColorC: { value: new THREE.Color(theme.auroraColorC) },
      },
      vertexShader: `
        varying vec2 vUv;
        uniform float uTime;
        void main() {
          vUv = uv;
          vec3 pos = position;
          pos.z += sin(uv.x * 8.0 + uTime * 0.3) * 2.4;
          pos.y += cos(uv.x * 5.0 - uTime * 0.22) * 1.6;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform vec3 uColorC;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        void main() {
          float x = vUv.x * 6.5;
          float y = vUv.y;
          float wave = smoothstep(-0.3, 0.9, sin(x * 1.4 + uTime * 0.28 + noise(vec2(x * 0.8, uTime * 0.12)) * 2.8));
          float vFade = smoothstep(0.0, 0.32, y) * (1.0 - smoothstep(0.55, 1.0, y));
          float hFade = smoothstep(0.0, 0.18, vUv.x) * (1.0 - smoothstep(0.82, 1.0, vUv.x));
          vec3 col = mix(uColorA, uColorB, smoothstep(0.15, 0.65, y));
          col = mix(col, uColorC, smoothstep(0.55, 0.95, y) * 0.7);
          gl_FragColor = vec4(col, wave * vFade * hFade * 0.34);
        }
      `,
    });

    const createArc = (radius, height, arcAngle, yOffset, rotY, rotZ) => {
      const geo = new THREE.CylinderGeometry(
        radius,
        radius * 1.05,
        height,
        72,
        10,
        true,
        Math.PI - arcAngle / 2,
        arcAngle
      );
      const mesh = new THREE.Mesh(geo, this.auroraMaterial);
      mesh.position.y = yOffset;
      mesh.rotation.y = rotY;
      mesh.rotation.z = rotZ;
      this.group.add(mesh);
    };

    createArc(62, 22, Math.PI * 1.4, 9.0, 0.1, 0.18);
    createArc(50, 16, Math.PI * 1.1, -3.5, -0.5, -0.14);
  }

  // 圣诞树脚下的悬浮星河漩涡星盘（替代雪地，让树悬浮在宇宙星环之上）
  _createCosmicPedestal(theme) {
    this.pedestalGroup = new THREE.Group();
    this.pedestalGroup.position.y = -4.56;
    this.group.add(this.pedestalGroup);

    const discGeo = new THREE.CircleGeometry(11.5, 64);
    discGeo.rotateX(-Math.PI / 2);

    this.pedestalMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uCenterGlow: { value: new THREE.Color(theme.groundGlow || '#ffd166') },
        uRingColor: { value: new THREE.Color(theme.auroraColorA || '#38bdf8') },
        uScatter: { value: 0 },
      },
      vertexShader: `
        varying vec2 vPos;
        void main() {
          vPos = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vPos;
        uniform float uTime;
        uniform vec3 uCenterGlow;
        uniform vec3 uRingColor;
        uniform float uScatter;

        void main() {
          float r = length(vPos);
          float angle = atan(vPos.y, vPos.x);

          // 柔和的中心暖星核
          float core = exp(-r * r * 0.048) * 0.36;
          // 旋转的星河细纹光环
          float swirl = 0.5 + 0.5 * sin(angle * 3.0 - r * 1.45 + uTime * 0.7);
          float ring1 = exp(-pow(r - 4.7, 2.0) * 1.8) * (0.34 + 0.22 * swirl);
          float ring2 = exp(-pow(r - 7.4, 2.0) * 0.9) * (0.2 + 0.18 * swirl);
          float outerFade = 1.0 - smoothstep(7.5, 11.4, r);

          vec3 col = uCenterGlow * (core + ring1 * 0.65) + uRingColor * (ring1 * 0.45 + ring2);
          float alpha = (core + ring1 + ring2) * outerFade * mix(1.0, 0.25, uScatter);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const disc = new THREE.Mesh(discGeo, this.pedestalMaterial);
    this.pedestalGroup.add(disc);

    // 两道细微的星轨光环缓慢反向旋转
    const makeOrbitRing = (radius, colorHex, opacity) => {
      const ringGeo = new THREE.TorusGeometry(radius, 0.025, 8, 96);
      ringGeo.rotateX(Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(ringGeo, ringMat);
      this.pedestalGroup.add(mesh);
      return mesh;
    };

    this.orbitRingInner = makeOrbitRing(5.45, theme.groundGlow || '#ffd166', 0.42);
    this.orbitRingOuter = makeOrbitRing(7.8, theme.auroraColorA || '#5ce1e6', 0.24);
  }

  // 飘浮在星河空间中的微光星尘
  _createFloatingStardust() {
    const count = this.isMobile ? 550 : 1000;
    const positions = new Float32Array(count * 3);
    this.dustSpeeds = new Float32Array(count);
    this.dustPhases = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 72;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 42;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 72;
      this.dustSpeeds[i] = 0.22 + Math.random() * 0.5;
      this.dustPhases[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.16,
      map: this.starTexture,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: '#d8eeff',
    });

    this.dustPoints = new THREE.Points(geo, mat);
    this.group.add(this.dustPoints);
  }

  // 远景偶尔划过星河的背景流星，增加宇宙生机
  _createAmbientShootingStars() {
    this.bgMeteors = [];
    const count = this.isMobile ? 2 : 4;

    for (let i = 0; i < count; i++) {
      const geo = new THREE.BufferGeometry();
      const positions = new Float32Array(2 * 3);
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.LineBasicMaterial({
        color: '#e0f4ff',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const line = new THREE.Line(geo, mat);
      this.group.add(line);

      this.bgMeteors.push({
        line,
        mat,
        pos: new THREE.Vector3(),
        dir: new THREE.Vector3(),
        speed: 45,
        length: 6,
        life: 0,
        maxLife: 1.2,
        cooldown: 1.5 + i * 2.8 + Math.random() * 3,
      });
    }
  }

  _respawnBgMeteor(m) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 58 + Math.random() * 26;
    m.pos.set(Math.cos(angle) * radius, 12 + Math.random() * 26, Math.sin(angle) * radius);
    // 沿切线偏下划过夜空
    m.dir
      .set(-Math.sin(angle) + (Math.random() - 0.5) * 0.4, -0.35 - Math.random() * 0.35, Math.cos(angle))
      .normalize();
    m.speed = 42 + Math.random() * 28;
    m.length = 5.5 + Math.random() * 4.5;
    m.life = 0;
    m.maxLife = 0.85 + Math.random() * 0.65;
  }

  applyTheme(theme) {
    if (this.skyMaterial) {
      this.skyMaterial.uniforms.uColorA.value.set(theme.auroraColorA);
      this.skyMaterial.uniforms.uColorB.value.set(theme.auroraColorB);
      this.skyMaterial.uniforms.uColorC.value.set(theme.auroraColorC);
    }
    if (this.auroraMaterial) {
      this.auroraMaterial.uniforms.uColorA.value.set(theme.auroraColorA);
      this.auroraMaterial.uniforms.uColorB.value.set(theme.auroraColorB);
      this.auroraMaterial.uniforms.uColorC.value.set(theme.auroraColorC);
    }
    if (this.pedestalMaterial) {
      this.pedestalMaterial.uniforms.uCenterGlow.value.set(theme.groundGlow);
      this.pedestalMaterial.uniforms.uRingColor.value.set(theme.auroraColorA);
    }
    if (this.orbitRingInner) {
      this.orbitRingInner.material.color.set(theme.groundGlow);
    }
    if (this.orbitRingOuter) {
      this.orbitRingOuter.material.color.set(theme.auroraColorA);
    }

    // 同步更新螺旋星河粒子配色
    if (this.galaxyGeo) {
      const colInner = new THREE.Color('#fff2cf');
      const colArmA = new THREE.Color(theme.auroraColorA);
      const colArmB = new THREE.Color(theme.auroraColorB);
      const colAccent = new THREE.Color(theme.auroraColorC);
      const posArr = this.galaxyGeo.attributes.position.array;
      const colAttr = this.galaxyGeo.attributes.aColor;
      const colArr = colAttr.array;

      for (let i = 0; i < this.galaxyCount; i++) {
        const r = Math.hypot(posArr[i * 3], posArr[i * 3 + 2]);
        const t = THREE.MathUtils.clamp((r - 6) / 72, 0, 1);
        const c = colInner.clone().lerp(i % 2 === 0 ? colArmA : colArmB, Math.pow(t, 0.55));
        if (i % 7 === 0) c.lerp(colAccent, 0.5);
        colArr[i * 3] = c.r;
        colArr[i * 3 + 1] = c.g;
        colArr[i * 3 + 2] = c.b;
      }
      colAttr.needsUpdate = true;
    }
  }

  update(elapsed, dt, scatterFactor) {
    if (this.skyMaterial) {
      this.skyMaterial.uniforms.uTime.value = elapsed;
    }
    if (this.auroraMaterial) {
      this.auroraMaterial.uniforms.uTime.value = elapsed;
    }
    if (this.galaxyMaterial) {
      this.galaxyMaterial.uniforms.uTime.value = elapsed;
    }
    if (this.starMaterial) {
      this.starMaterial.uniforms.uTime.value = elapsed;
    }
    if (this.galaxyPoints) {
      this.galaxyPoints.rotation.y = elapsed * 0.018;
    }

    if (this.pedestalMaterial) {
      this.pedestalMaterial.uniforms.uTime.value = elapsed;
      this.pedestalMaterial.uniforms.uScatter.value = scatterFactor;
    }
    if (this.orbitRingInner) {
      this.orbitRingInner.rotation.y = elapsed * 0.16;
      this.orbitRingInner.material.opacity = THREE.MathUtils.lerp(0.42, 0.08, scatterFactor);
    }
    if (this.orbitRingOuter) {
      this.orbitRingOuter.rotation.y = -elapsed * 0.1;
      this.orbitRingOuter.material.opacity = THREE.MathUtils.lerp(0.24, 0.05, scatterFactor);
    }

    // 漂浮星尘缓慢上浮回旋
    if (this.dustPoints) {
      const posAttr = this.dustPoints.geometry.attributes.position;
      const arr = posAttr.array;
      for (let i = 0; i < this.dustSpeeds.length; i++) {
        const idx = i * 3;
        arr[idx + 1] += Math.sin(elapsed * 0.45 + this.dustPhases[i]) * this.dustSpeeds[i] * dt;
        arr[idx] += Math.cos(elapsed * 0.35 + this.dustPhases[i]) * 0.18 * dt;
      }
      posAttr.needsUpdate = true;
    }

    // 背景远景流星动画
    for (const m of this.bgMeteors) {
      if (m.cooldown > 0) {
        m.cooldown -= dt;
        m.mat.opacity = 0;
        if (m.cooldown <= 0) {
          this._respawnBgMeteor(m);
        }
        continue;
      }

      m.life += dt;
      if (m.life >= m.maxLife) {
        m.cooldown = 3.0 + Math.random() * 5.5;
        m.mat.opacity = 0;
        continue;
      }

      m.pos.addScaledVector(m.dir, m.speed * dt);
      const prog = m.life / m.maxLife;
      const fade = Math.sin(prog * Math.PI);
      m.mat.opacity = fade * 0.65;

      const arr = m.line.geometry.attributes.position.array;
      arr[0] = m.pos.x;
      arr[1] = m.pos.y;
      arr[2] = m.pos.z;
      arr[3] = m.pos.x - m.dir.x * m.length;
      arr[4] = m.pos.y - m.dir.y * m.length;
      arr[5] = m.pos.z - m.dir.z * m.length;
      m.line.geometry.attributes.position.needsUpdate = true;
    }
  }
}
