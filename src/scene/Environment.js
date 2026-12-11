import * as THREE from 'three';

function createSoftCircleTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.7, 'rgba(200,235,255,0.28)');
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

    this.snowTexture = createSoftCircleTexture();
    this.isMobile = isMobile;

    this._createSkyDome();
    this._createAuroraCurtains(theme);
    this._createStarfield();
    this._createMountainRange();
    this._createTreeline();
    this._createSnowyGround(theme);
    this._createSnowfall();
  }

  _createSkyDome() {
    const skyGeo = new THREE.SphereGeometry(120, 32, 24);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTopColor: { value: new THREE.Color('#020714') },
        uMidColor: { value: new THREE.Color('#071a33') },
        uBottomColor: { value: new THREE.Color('#102b47') },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uBottomColor;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          vec3 col = mix(uBottomColor, uMidColor, smoothstep(-0.08, 0.25, h));
          col = mix(col, uTopColor, smoothstep(0.22, 0.78, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    this.group.add(sky);
  }

  _createAuroraCurtains(theme) {
    const auroraMat = new THREE.ShaderMaterial({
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
          float wave = sin(uv.x * 9.0 + uTime * 0.35) * 2.2 + cos(uv.x * 5.0 - uTime * 0.22) * 1.6;
          pos.z += wave;
          pos.y += sin(uv.x * 6.5 + uTime * 0.28) * 1.4;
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
          float x = vUv.x * 7.5;
          float y = vUv.y;

          float band1 = sin(x * 1.3 + uTime * 0.32 + noise(vec2(x * 0.7, uTime * 0.14)) * 3.0);
          float band2 = cos(x * 2.1 - uTime * 0.24 + noise(vec2(x * 1.2, uTime * 0.18)) * 2.4);
          float curtain = smoothstep(-0.35, 0.95, band1 * 0.6 + band2 * 0.4);

          // 垂直光线柱状闪烁
          float streaks = 0.65 + 0.35 * sin(vUv.x * 68.0 + uTime * 0.9 + noise(vec2(x * 2.5, y * 1.5)) * 5.0);

          // 顶部柔和消散、底部清晰亮边
          float verticalFade = smoothstep(0.0, 0.24, y) * (1.0 - smoothstep(0.32, 1.0, y));
          float edgeFade = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));

          vec3 col = mix(uColorA, uColorB, smoothstep(0.12, 0.6, y));
          col = mix(col, uColorC, smoothstep(0.5, 0.95, y) * 0.75);

          float alpha = curtain * streaks * verticalFade * edgeFade * 0.62;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    this.auroraMaterial = auroraMat;

    // 两条错落弯曲的极光幕布，营造立体环绕感
    const createArcMesh = (radius, height, arcAngle, yOffset, rotY) => {
      const geo = new THREE.CylinderGeometry(
        radius,
        radius * 1.05,
        height,
        96,
        16,
        true,
        Math.PI - arcAngle / 2,
        arcAngle
      );
      const mesh = new THREE.Mesh(geo, auroraMat);
      mesh.position.y = yOffset;
      mesh.rotation.y = rotY;
      this.group.add(mesh);
      return mesh;
    };

    createArcMesh(52, 24, Math.PI * 1.35, 13.5, 0);
    createArcMesh(44, 18, Math.PI * 1.05, 16.5, 0.28);
  }

  _createStarfield() {
    const count = this.isMobile ? 800 : 1400;
    const positions = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const phases = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const radius = 58 + Math.random() * 42;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.48;
      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.cos(phi) + 1.5;
      positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
      scales[i] = 0.7 + Math.random() * 2.1;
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
          vTwinkle = 0.45 + 0.55 * sin(uTime * 1.8 + aPhase);
          gl_PointSize = aScale * uPixelRatio * (180.0 / -mvPos.z);
        }
      `,
      fragmentShader: `
        varying float vTwinkle;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          float alpha = smoothstep(0.5, 0.05, d) * vTwinkle;
          gl_FragColor = vec4(0.88, 0.95, 1.0, alpha);
        }
      `,
    });

    const stars = new THREE.Points(geo, this.starMaterial);
    this.group.add(stars);
  }

  _createMountainRange() {
    // 一圈远景雪山剪影，带微微雪线高光
    const segments = 140;
    const radius = 56;
    const positions = [];
    const colors = [];
    const baseColor = new THREE.Color('#051020');
    const midColor = new THREE.Color('#0e2540');
    const peakColor = new THREE.Color('#5f9ec4');

    const getHeight = (angle) => {
      const h1 = Math.abs(Math.sin(angle * 3.0 + 0.6)) * 9.5;
      const h2 = Math.abs(Math.sin(angle * 7.0 - 1.2)) * 5.2;
      const h3 = Math.abs(Math.cos(angle * 13.0 + 0.3)) * 2.1;
      return 3.5 + h1 + h2 + h3;
    };

    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      const aMid = (a0 + a1) * 0.5;

      const x0 = Math.cos(a0) * radius;
      const z0 = Math.sin(a0) * radius;
      const x1 = Math.cos(a1) * radius;
      const z1 = Math.sin(a1) * radius;
      const xm = Math.cos(aMid) * (radius - 1.8);
      const zm = Math.sin(aMid) * (radius - 1.8);

      const h0 = getHeight(a0);
      const h1 = getHeight(a1);
      const hm = getHeight(aMid) * 1.08;
      const yBase = -4.6;

      // 底部两三角形 + 山脊
      const pushVert = (x, y, z, col) => {
        positions.push(x, y, z);
        colors.push(col.r, col.g, col.b);
      };

      const cPeak0 = midColor.clone().lerp(peakColor, THREE.MathUtils.clamp((h0 - 8) / 9, 0, 0.85));
      const cPeak1 = midColor.clone().lerp(peakColor, THREE.MathUtils.clamp((h1 - 8) / 9, 0, 0.85));
      const cPeakM = midColor.clone().lerp(peakColor, THREE.MathUtils.clamp((hm - 8) / 9, 0, 0.95));

      pushVert(x0, yBase, z0, baseColor);
      pushVert(x1, yBase, z1, baseColor);
      pushVert(xm, yBase + hm, zm, cPeakM);

      pushVert(x0, yBase, z0, baseColor);
      pushVert(xm, yBase + hm, zm, cPeakM);
      pushVert(x0, yBase + h0, z0, cPeak0);

      pushVert(x1, yBase, z1, baseColor);
      pushVert(x1, yBase + h1, z1, cPeak1);
      pushVert(xm, yBase + hm, zm, cPeakM);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      fog: true,
    });
    const mountains = new THREE.Mesh(geo, mat);
    this.group.add(mountains);
  }

  _createTreeline() {
    const treeCount = this.isMobile ? 90 : 160;
    const coneGeo = new THREE.ConeGeometry(0.95, 3.6, 6);
    const coneMat = new THREE.MeshBasicMaterial({ color: '#071b2e' });
    const instanced = new THREE.InstancedMesh(coneGeo, coneMat, treeCount);

    const dummy = new THREE.Object3D();
    for (let i = 0; i < treeCount; i++) {
      const angle = (i / treeCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.05;
      const dist = 36 + Math.random() * 14;
      const scaleY = 0.65 + Math.random() * 1.25;
      const scaleXZ = 0.7 + Math.random() * 0.7;
      dummy.position.set(
        Math.cos(angle) * dist,
        -4.5 + (3.6 * scaleY) / 2,
        Math.sin(angle) * dist
      );
      dummy.scale.set(scaleXZ, scaleY, scaleXZ);
      dummy.rotation.y = Math.random() * Math.PI;
      dummy.updateMatrix();
      instanced.setMatrixAt(i, dummy.matrix);
    }
    instanced.instanceMatrix.needsUpdate = true;
    this.group.add(instanced);
  }

  _createSnowyGround(theme) {
    const geo = new THREE.CircleGeometry(64, 64);
    geo.rotateX(-Math.PI / 2);

    this.groundMaterial = new THREE.ShaderMaterial({
      transparent: false,
      uniforms: {
        uCenterGlow: { value: new THREE.Color(theme.groundGlow) },
        uSnowColor: { value: new THREE.Color('#0b1c32') },
        uEdgeColor: { value: new THREE.Color('#040c1a') },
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
        uniform vec3 uCenterGlow;
        uniform vec3 uSnowColor;
        uniform vec3 uEdgeColor;
        uniform float uScatter;
        void main() {
          float dist = length(vPos);
          vec3 base = mix(uSnowColor, uEdgeColor, smoothstep(8.0, 52.0, dist));
          float ring = exp(-dist * dist * 0.032) * mix(0.32, 0.1, uScatter);
          float softHalo = exp(-dist * dist * 0.006) * 0.09;
          vec3 col = base + uCenterGlow * (ring + softHalo);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const ground = new THREE.Mesh(geo, this.groundMaterial);
    ground.position.y = -4.55;
    this.group.add(ground);
  }

  _createSnowfall() {
    const count = this.isMobile ? 650 : 1200;
    const positions = new Float32Array(count * 3);
    this.snowSpeeds = new Float32Array(count);
    this.snowDrift = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 52;
      positions[i * 3 + 1] = -4 + Math.random() * 32;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 52;
      this.snowSpeeds[i] = 0.8 + Math.random() * 1.6;
      this.snowDrift[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.16,
      map: this.snowTexture,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: '#d9f1ff',
    });

    this.snowPoints = new THREE.Points(geo, mat);
    this.group.add(this.snowPoints);
  }

  applyTheme(theme) {
    if (this.auroraMaterial) {
      this.auroraMaterial.uniforms.uColorA.value.set(theme.auroraColorA);
      this.auroraMaterial.uniforms.uColorB.value.set(theme.auroraColorB);
      this.auroraMaterial.uniforms.uColorC.value.set(theme.auroraColorC);
    }
    if (this.groundMaterial) {
      this.groundMaterial.uniforms.uCenterGlow.value.set(theme.groundGlow);
    }
  }

  update(elapsed, dt, scatterFactor) {
    if (this.auroraMaterial) {
      this.auroraMaterial.uniforms.uTime.value = elapsed;
    }
    if (this.starMaterial) {
      this.starMaterial.uniforms.uTime.value = elapsed;
    }
    if (this.groundMaterial) {
      this.groundMaterial.uniforms.uScatter.value = scatterFactor;
    }

    // 飘雪动画
    if (this.snowPoints) {
      const posAttr = this.snowPoints.geometry.attributes.position;
      const arr = posAttr.array;
      for (let i = 0; i < this.snowSpeeds.length; i++) {
        const idx = i * 3;
        arr[idx + 1] -= this.snowSpeeds[i] * dt;
        arr[idx] += Math.sin(elapsed * 0.7 + this.snowDrift[i]) * 0.22 * dt;
        arr[idx + 2] += Math.cos(elapsed * 0.6 + this.snowDrift[i]) * 0.16 * dt;
        if (arr[idx + 1] < -4.5) {
          arr[idx + 1] = 26 + Math.random() * 4;
          arr[idx] = (Math.random() - 0.5) * 52;
          arr[idx + 2] = (Math.random() - 0.5) * 52;
        }
      }
      posAttr.needsUpdate = true;
    }
  }
}
