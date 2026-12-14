import * as THREE from 'three';

function createSoftDustTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,0.65)');
  grad.addColorStop(0.32, 'rgba(220,235,255,0.28)');
  grad.addColorStop(0.68, 'rgba(140,180,240,0.07)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

// 生成写实有机星云云团贴图（多层柔和云雾叠加，用于在星河穿梭时产生真实 3D 视差）
function createNebulaCloudTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, size, size);
  const blobs = [
    { x: 128, y: 128, r: 112, a: 0.24 },
    { x: 96, y: 114, r: 78, a: 0.22 },
    { x: 162, y: 142, r: 74, a: 0.2 },
    { x: 138, y: 92, r: 62, a: 0.16 },
    { x: 108, y: 162, r: 66, a: 0.14 },
  ];
  for (const b of blobs) {
    const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
    g.addColorStop(0, `rgba(255,255,255,${b.a})`);
    g.addColorStop(0.5, `rgba(230,242,255,${b.a * 0.42})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

// 真实天文黑体辐射星色分布（O/B 蓝白星 -> A/F 纯白星 -> G/K 暖黄星 -> M 橙红星）
function pickRealisticStarColor(themeTint, tintStrength = 0.18) {
  const r = Math.random();
  let hex;
  if (r < 0.18) hex = '#b8d4ff'; // B 型蓝白星
  else if (r < 0.48) hex = '#eef4ff'; // A 型纯白星
  else if (r < 0.72) hex = '#fff8ea'; // F 型微暖白
  else if (r < 0.89) hex = '#ffe3b3'; // G 型太阳暖金
  else if (r < 0.97) hex = '#ffc48a'; // K 型橙金星
  else hex = '#ff9d7a'; // M 型红巨星点缀

  const col = new THREE.Color(hex);
  if (themeTint && tintStrength > 0) {
    col.lerp(themeTint, tintStrength);
  }
  return col;
}

export class WinterEnvironment {
  constructor(scene, theme, isMobile = false) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.dustTexture = createSoftDustTexture();
    this.nebulaTexture = createNebulaCloudTexture();
    this.isMobile = isMobile;
    this.theme = theme;

    this._createRealisticMilkyWayDome(theme);
    this._createMilkyWayStarDisk(theme);
    this._createVolumetricNebulaClouds(theme);
    this._createDeepBackgroundStars();
    this._createCosmicPedestal(theme);
    this._createAmbientShootingStars();
  }

  // 1. 写实天文摄影级银河天球 Shader：深邃漆黑宇宙 + 倾斜银河核球 + 暗尘埃裂缝（Great Rift）+ 细密星雾
  _createRealisticMilkyWayDome(theme) {
    const skyGeo = new THREE.SphereGeometry(240, 64, 40);
    this.skyMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uTintA: { value: new THREE.Color(theme.auroraColorA || '#38bdf8') },
        uTintB: { value: new THREE.Color(theme.auroraColorB || '#5b7cfa') },
        uTintC: { value: new THREE.Color(theme.auroraColorC || '#f472b6') },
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
        uniform vec3 uTintA;
        uniform vec3 uTintB;
        uniform vec3 uTintC;

        float hash21(vec2 p) {
          p = fract(p * vec2(234.34, 435.345));
          p += dot(p, p + 34.23);
          return fract(p.x * p.y);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash21(i + vec2(0.0, 0.0)), hash21(i + vec2(1.0, 0.0)), u.x),
            mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float amp = 0.5;
          mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
          for (int i = 0; i < 5; i++) {
            v += amp * noise(p);
            p = rot * p * 2.04 + vec2(11.3, 5.7);
            amp *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 d = normalize(vDir);

          // 极深邃的真实深空背景（几乎纯黑微带冷蓝，拉高星河对比度）
          vec3 col = mix(vec3(0.004, 0.007, 0.018), vec3(0.01, 0.017, 0.038), smoothstep(-0.8, 0.8, d.y));

          // 构建银河坐标系（斜切 32 度横贯天穹）
          vec3 galNormal = normalize(vec3(0.36, 0.86, 0.36));
          vec3 galU = normalize(cross(vec3(0.0, 1.0, 0.0), galNormal));
          vec3 galV = cross(galNormal, galU);

          float lat = dot(d, galNormal); // 距离银道面的垂直距离 [-1, 1]
          float lon = atan(dot(d, galV), dot(d, galU)); // 沿银河的经度 [-PI, PI]
          vec2 gUv = vec2(lon * 2.1, lat * 5.2);

          // 域扭曲（Domain Warping）制造真实天文星云丝缕结构
          vec2 warp = vec2(
            fbm(gUv * 1.15 + vec2(1.7, 3.2)),
            fbm(gUv * 1.15 + vec2(6.4, -2.1))
          );
          float cloudA = fbm(gUv * 1.45 + warp * 1.45 + vec2(uTime * 0.004, 0.0));
          float cloudB = fbm(gUv * 3.1 - warp * 1.2);
          float fineMist = fbm(gUv * 6.8 + warp * 0.7);

          // 银河主带高斯衰减 + 银心核球（Galactic Bulge）增亮
          float bandMask = exp(-lat * lat * 15.5);
          float wideHalo = exp(-lat * lat * 4.5);
          float coreLon = cos(lon + 0.65) * 0.5 + 0.5;
          float bulge = exp(-lat * lat * 9.0) * pow(coreLon, 2.8);

          // 银河中央标志性的「暗尘埃裂缝（Great Rift）」：真实遮挡背后星光！
          float riftCenter = lat + (warp.x - 0.5) * 0.16;
          float riftMask = exp(-riftCenter * riftCenter * 95.0) * smoothstep(0.34, 0.68, cloudB);
          float dustOcclusion = 1.0 - riftMask * 0.78;

          // 真实银河色盘：外缘冷蓝星雾 + 中段淡紫氢云 + 银心暖金尘埃光
          vec3 outerBlue = mix(vec3(0.14, 0.25, 0.48), uTintB * 0.65, 0.35);
          vec3 midCyan = mix(vec3(0.24, 0.44, 0.62), uTintA * 0.6, 0.28);
          vec3 warmCore = vec3(0.86, 0.68, 0.48);
          vec3 hAlphaPink = mix(vec3(0.58, 0.26, 0.44), uTintC * 0.65, 0.35);

          vec3 milkyColor = mix(outerBlue, midCyan, smoothstep(0.32, 0.72, cloudA));
          milkyColor = mix(milkyColor, hAlphaPink, smoothstep(0.58, 0.85, cloudB) * 0.32);
          milkyColor = mix(milkyColor, warmCore, clamp(bulge * 1.15 + smoothstep(0.55, 0.88, fineMist) * 0.35, 0.0, 0.88));

          float intensity = (bandMask * (0.38 + 0.85 * cloudA) + wideHalo * 0.14 * cloudA + bulge * 0.58);
          intensity *= (0.72 + 0.45 * fineMist) * dustOcclusion;

          col += milkyColor * intensity * 0.62;

          // 极细微的远方不可分辨恒星颗粒感（让银道面像真实长曝光星云）
          vec2 microCell = floor(vec2(lon * 260.0, lat * 260.0));
          float microStar = step(0.986, hash21(microCell)) * hash21(microCell + 9.3);
          col += mix(vec3(0.8, 0.88, 1.0), warmCore, hash21(microCell + 3.1)) * microStar * (0.15 + bandMask * 0.85) * dustOcclusion * 0.55;

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const sky = new THREE.Mesh(skyGeo, this.skyMaterial);
    this.group.add(sky);
  }

  // 2. 写实 3D 对数螺旋星河恒星群（近万颗针尖级锐利恒星 + 少量带真实星芒的亮星）
  _createMilkyWayStarDisk(theme) {
    const count = this.isMobile ? 4800 : 10500;
    this.galaxyCount = count;

    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const flares = new Float32Array(count); // 仅极少数一等亮星带精细十字衍射星芒

    const tintA = new THREE.Color(theme.auroraColorA || '#38bdf8');
    const tintB = new THREE.Color(theme.auroraColorB || '#6366f1');

    const arms = 2; // 真实棒旋星系双主旋臂 + 两条次旋臂
    for (let i = 0; i < count; i++) {
      const bandType = Math.random();
      let x, y, z, radius;

      if (bandType < 0.72) {
        // 对数螺旋主银盘星群（延伸至 145 单位深空，流星穿越时星海从身旁流过）
        radius = 7.5 + Math.pow(Math.random(), 0.78) * 138.0;
        const armIdx = i % (arms * 2);
        const isMainArm = armIdx < arms;
        const baseAngle = (armIdx / (arms * 2)) * Math.PI * 2;
        // 对数螺旋缠绕角
        const spiralTwist = Math.log(radius * 0.22 + 1.0) * 3.1;
        // 高斯型随机弥散（主旋臂更集中，次旋臂更弥散）
        const gauss = ((Math.random() + Math.random() + Math.random()) / 3 - 0.5) * 2.0;
        const spread = (isMainArm ? 0.52 : 0.92) + radius * 0.004;
        const angle = baseAngle + spiralTwist + gauss * spread;

        // 银盘越靠近中心越厚，外缘薄如星纱
        const diskThickness = 2.8 + Math.exp(-radius * 0.025) * 11.0 + radius * 0.08;
        const vGauss = ((Math.random() + Math.random() + Math.random()) / 3 - 0.5) * 2.0;

        x = Math.cos(angle) * radius;
        z = Math.sin(angle) * radius;
        y = vGauss * diskThickness - 0.8;
      } else {
        // 弥散在银晕与开场通道周围的立体星团
        radius = 12.0 + Math.pow(Math.random(), 0.65) * 135.0;
        const u = Math.random();
        const v = Math.random();
        const theta = u * Math.PI * 2;
        const phi = Math.acos(2 * v - 1);
        x = radius * Math.sin(phi) * Math.cos(theta);
        y = radius * Math.cos(phi) * 0.52;
        z = radius * Math.sin(phi) * Math.sin(theta);
      }

      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      const tint = i % 2 === 0 ? tintA : tintB;
      const col = pickRealisticStarColor(tint, 0.14);
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;

      // 真实天文星等幂律分布：88% 为极其细腻的针尖微星，10% 中等亮星，2% 璀璨主星
      const magRoll = Math.random();
      if (magRoll < 0.88) {
        sizes[i] = 0.55 + Math.random() * 0.75;
        flares[i] = 0.0;
      } else if (magRoll < 0.982) {
        sizes[i] = 1.3 + Math.random() * 1.1;
        flares[i] = 0.0;
      } else {
        sizes[i] = 2.6 + Math.random() * 1.8;
        flares[i] = 1.0; // 带精细十字衍射星芒
      }

      phases[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aFlare', new THREE.BufferAttribute(flares, 1));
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
        attribute float aSize;
        attribute float aPhase;
        attribute float aFlare;
        uniform float uTime;
        uniform float uPixelRatio;

        varying vec3 vColor;
        varying float vTwinkle;
        varying float vFlare;

        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPos;

          vColor = aColor;
          vFlare = aFlare;
          // 真实大气/星际微闪烁，幅度克制自然
          vTwinkle = 0.72 + 0.28 * sin(uTime * (1.4 + aFlare * 1.5) + aPhase);

          // 严格钳制最大点径，杜绝大圆点塑料感，保持锐利针尖星空质感！
          float distAtten = 42.0 / max(8.0, -mvPos.z);
          float pxSize = aSize * uPixelRatio * clamp(distAtten, 0.55, 2.6);
          float maxCap = mix(4.2, 13.5, aFlare) * uPixelRatio;
          gl_PointSize = clamp(pxSize, 1.15 * uPixelRatio, maxCap);
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vTwinkle;
        varying float vFlare;

        void main() {
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d = length(uv);
          if (d > 0.5) discard;

          // 极锐利的恒星亮点核心（指数衰减模拟真实光学 PSF 点扩散函数）
          float core = exp(-d * d * 48.0);
          float halo = exp(-d * d * 11.0) * 0.38;

          // 仅一等亮星叠加精细十字天文望远镜衍射星芒
          float spikeH = exp(-abs(uv.y) * 34.0) * exp(-abs(uv.x) * 6.5);
          float spikeV = exp(-abs(uv.x) * 34.0) * exp(-abs(uv.y) * 6.5);
          float spikes = (spikeH + spikeV) * 0.55 * vFlare;

          float alpha = clamp((core + halo + spikes) * vTwinkle, 0.0, 1.0);
          vec3 col = vColor * (0.85 + 0.65 * core) + vec3(0.45) * core;
          gl_FragColor = vec4(col, alpha * 0.92);
        }
      `,
    });

    this.galaxyPoints = new THREE.Points(geo, this.galaxyMaterial);
    // 与银河天球倾角一致，形成浑然一体的 3D 银河纵深
    this.galaxyPoints.rotation.z = 0.34;
    this.galaxyPoints.rotation.x = 0.16;
    this.group.add(this.galaxyPoints);
  }

  // 3. 悬浮在 3D 星河旋臂中的半透明体积感星云云团（流星穿梭时真实穿云而过）
  _createVolumetricNebulaClouds(theme) {
    this.nebulaSprites = [];
    this.nebulaGroup = new THREE.Group();
    this.nebulaGroup.rotation.z = 0.34;
    this.nebulaGroup.rotation.x = 0.16;
    this.group.add(this.nebulaGroup);

    const count = this.isMobile ? 26 : 48;
    const baseColors = [
      new THREE.Color('#1d3f72'),
      new THREE.Color('#2c4f8a'),
      new THREE.Color('#4a316e'),
      new THREE.Color('#6b4d3e'), // 银河暖尘埃云
      new THREE.Color(theme.auroraColorA || '#38bdf8').multiplyScalar(0.55),
    ];

    for (let i = 0; i < count; i++) {
      const arm = i % 2;
      const radius = 16 + Math.pow(Math.random(), 0.8) * 105;
      const angle = arm * Math.PI + Math.log(radius * 0.22 + 1.0) * 3.1 + (Math.random() - 0.5) * 0.85;
      const y = (Math.random() - 0.5) * 14;

      const mat = new THREE.SpriteMaterial({
        map: this.nebulaTexture,
        color: baseColors[i % baseColors.length].clone(),
        transparent: true,
        opacity: 0.08 + Math.random() * 0.09, // 极克制的轻纱透明度，绝不发灰浑浊
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const sprite = new THREE.Sprite(mat);
      sprite.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      const scale = 22 + Math.random() * 34;
      sprite.scale.set(scale * 1.45, scale, 1);
      this.nebulaGroup.add(sprite);
      this.nebulaSprites.push({ sprite, idx: i });
    }
  }

  // 4. 极远处全景针尖背景星场（填满非银道面深空区域）
  _createDeepBackgroundStars() {
    const count = this.isMobile ? 1600 : 3200;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const phases = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const radius = 155 + Math.random() * 65;
      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.cos(phi);
      positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

      const c = pickRealisticStarColor(null, 0);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;

      scales[i] = 0.65 + Math.pow(Math.random(), 2.2) * 1.9;
      phases[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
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
          vTwinkle = 0.55 + 0.45 * sin(uTime * 1.5 + aPhase);
          gl_PointSize = clamp(aScale * uPixelRatio, 1.0, 3.2 * uPixelRatio);
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vTwinkle;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          float alpha = exp(-d * d * 26.0) * vTwinkle;
          gl_FragColor = vec4(vColor, alpha * 0.85);
        }
      `,
    });

    const stars = new THREE.Points(geo, this.starMaterial);
    this.group.add(stars);
  }

  // 5. 圣诞树底部精致纤细的悬浮星尘星环（克制柔和，不抢星河风头）
  _createCosmicPedestal(theme) {
    this.pedestalGroup = new THREE.Group();
    this.pedestalGroup.position.y = -4.56;
    this.group.add(this.pedestalGroup);

    const discGeo = new THREE.CircleGeometry(10.5, 64);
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

          float core = exp(-r * r * 0.065) * 0.28;
          float swirl = 0.5 + 0.5 * sin(angle * 3.0 - r * 1.4 + uTime * 0.55);
          float ring1 = exp(-pow(r - 4.9, 2.0) * 3.2) * (0.24 + 0.16 * swirl);
          float ring2 = exp(-pow(r - 7.1, 2.0) * 2.2) * (0.14 + 0.12 * swirl);
          float outerFade = 1.0 - smoothstep(7.2, 10.4, r);

          vec3 col = uCenterGlow * (core + ring1 * 0.72) + uRingColor * (ring1 * 0.32 + ring2 * 0.85);
          float alpha = (core + ring1 + ring2) * outerFade * mix(1.0, 0.2, uScatter);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const disc = new THREE.Mesh(discGeo, this.pedestalMaterial);
    this.pedestalGroup.add(disc);

    // 两道极细的天体星轨光环（水平绕 Y 轴缓慢反向旋转）
    const makeOrbitRing = (radius, colorHex, opacity) => {
      const ringGeo = new THREE.TorusGeometry(radius, 0.014, 8, 128);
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

    this.orbitRingInner = makeOrbitRing(5.45, theme.groundGlow || '#ffd166', 0.34);
    this.orbitRingOuter = makeOrbitRing(7.4, theme.auroraColorA || '#7dd3fc', 0.18);
  }

  // 6. 远方划过深空的真实细流星
  _createAmbientShootingStars() {
    this.bgMeteors = [];
    const count = this.isMobile ? 2 : 4;

    for (let i = 0; i < count; i++) {
      const geo = new THREE.BufferGeometry();
      const positions = new Float32Array(2 * 3);
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.LineBasicMaterial({
        color: '#e8f4ff',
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
        speed: 55,
        length: 7,
        life: 0,
        maxLife: 1.0,
        cooldown: 2.0 + i * 3.4 + Math.random() * 4,
      });
    }
  }

  _respawnBgMeteor(m) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 85 + Math.random() * 42;
    m.pos.set(Math.cos(angle) * radius, 16 + Math.random() * 34, Math.sin(angle) * radius);
    m.dir
      .set(-Math.sin(angle) + (Math.random() - 0.5) * 0.35, -0.32 - Math.random() * 0.3, Math.cos(angle))
      .normalize();
    m.speed = 55 + Math.random() * 35;
    m.length = 7.0 + Math.random() * 6.0;
    m.life = 0;
    m.maxLife = 0.75 + Math.random() * 0.55;
  }

  applyTheme(theme) {
    this.theme = theme;
    if (this.skyMaterial) {
      this.skyMaterial.uniforms.uTintA.value.set(theme.auroraColorA);
      this.skyMaterial.uniforms.uTintB.value.set(theme.auroraColorB);
      this.skyMaterial.uniforms.uTintC.value.set(theme.auroraColorC);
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

    if (this.nebulaSprites) {
      const palette = [
        new THREE.Color('#1d3f72'),
        new THREE.Color(theme.auroraColorB || '#5b7cfa').multiplyScalar(0.5),
        new THREE.Color(theme.auroraColorC || '#a855f7').multiplyScalar(0.45),
        new THREE.Color('#6b4d3e'),
        new THREE.Color(theme.auroraColorA || '#38bdf8').multiplyScalar(0.48),
      ];
      for (const item of this.nebulaSprites) {
        item.sprite.material.color.copy(palette[item.idx % palette.length]);
      }
    }
  }

  update(elapsed, dt, scatterFactor) {
    if (this.skyMaterial) {
      this.skyMaterial.uniforms.uTime.value = elapsed;
    }
    if (this.galaxyMaterial) {
      this.galaxyMaterial.uniforms.uTime.value = elapsed;
    }
    if (this.starMaterial) {
      this.starMaterial.uniforms.uTime.value = elapsed;
    }
    if (this.galaxyPoints) {
      this.galaxyPoints.rotation.y = elapsed * 0.012;
    }
    if (this.nebulaGroup) {
      this.nebulaGroup.rotation.y = elapsed * 0.012;
    }

    if (this.pedestalMaterial) {
      this.pedestalMaterial.uniforms.uTime.value = elapsed;
      this.pedestalMaterial.uniforms.uScatter.value = scatterFactor;
    }
    if (this.orbitRingInner) {
      this.orbitRingInner.rotation.y = elapsed * 0.14;
      this.orbitRingInner.material.opacity = THREE.MathUtils.lerp(0.34, 0.06, scatterFactor);
    }
    if (this.orbitRingOuter) {
      this.orbitRingOuter.rotation.y = -elapsed * 0.09;
      this.orbitRingOuter.material.opacity = THREE.MathUtils.lerp(0.18, 0.04, scatterFactor);
    }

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
        m.cooldown = 3.5 + Math.random() * 6.0;
        m.mat.opacity = 0;
        continue;
      }

      m.pos.addScaledVector(m.dir, m.speed * dt);
      const prog = m.life / m.maxLife;
      const fade = Math.sin(prog * Math.PI);
      m.mat.opacity = fade * 0.72;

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
