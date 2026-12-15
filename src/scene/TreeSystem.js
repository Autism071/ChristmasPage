import * as THREE from 'three';

function randomScatterPosition(minR = 5.5, maxR = 13.5) {
  const u = Math.random();
  const v = Math.random();
  const theta = u * 2.0 * Math.PI;
  const phi = Math.acos(2.0 * v - 1.0);
  const r = minR + Math.pow(Math.random(), 0.78) * (maxR - minR);
  return new THREE.Vector3(
    r * Math.sin(phi) * Math.cos(theta),
    r * Math.cos(phi) * 0.66 + 1.6,
    r * Math.sin(phi) * Math.sin(theta)
  );
}

function createStarShape(outerR = 0.78, innerR = 0.34, points = 5) {
  const shape = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

function createGlowSpriteTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,252,225,1)');
  grad.addColorStop(0.25, 'rgba(255,220,120,0.82)');
  grad.addColorStop(0.6, 'rgba(255,180,60,0.2)');
  grad.addColorStop(1, 'rgba(255,160,30,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

// 创建带松枝锯齿起伏轮廓的实体树冠层几何体（更接近真实松针层次）
function createSculptedTierGeometry(bottomR, topR, height, radialSegs = 28, lobes = 9) {
  const geo = new THREE.CylinderGeometry(topR, bottomR, height, radialSegs, 4, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 0.001) continue;

    const angle = Math.atan2(z, x);
    // 越靠近该层底部，松枝外扩和波浪起伏越明显
    const hNorm = (y + height / 2) / height; // 0=底, 1=顶
    const droopFactor = 1 - hNorm;
    const lobeWave = 1 + (0.14 * Math.sin(angle * lobes) + 0.06 * Math.cos(angle * lobes * 2 + 1.2)) * droopFactor;
    const droopY = -0.22 * droopFactor * droopFactor * (0.6 + 0.4 * Math.sin(angle * lobes));

    pos.setXYZ(i, x * lobeWave, y + droopY, z * lobeWave);
  }
  geo.computeVertexNormals();
  return geo;
}

// 创建单片立体松针枝簇几何体（用于 InstancedMesh 大量铺设外层松针与积雪枝梢）
function createPineBoughGeometry() {
  const geo = new THREE.ConeGeometry(0.46, 1.38, 6, 2);
  // 让顶点朝 +Z 外伸，形成自然微垂的松枝束
  geo.rotateX(Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // 略微扁平化并让枝尖微微下垂，更像真实云杉枝条
    const tipBias = Math.max(0, (z + 0.69) / 1.38);
    pos.setXYZ(i, x * 1.18, y * 0.56 - tipBias * tipBias * 0.22, z);
  }
  geo.computeVertexNormals();
  return geo;
}

export class ChristmasTreeSystem {
  constructor(scene, theme, isMobile = false) {
    this.scene = scene;
    this.isMobile = isMobile;
    this.theme = theme;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.treeBottomY = -3.75;
    this.treeHeight = 9.95;
    this.baseRadius = 4.15;

    this._dummy = new THREE.Object3D();
    this._tmpQuatA = new THREE.Quaternion();
    this._tmpQuatB = new THREE.Quaternion();
    this._tmpEuler = new THREE.Euler();

    this._createTrunkAndSkirt();
    this._createLayeredTreeCore(theme);
    this._createPineBoughs(theme);
    this._createSnowTips(theme);
    this._createTinselGarland(theme);
    this._createFairyBulbs();
    this._createOrnaments(theme);
    this._createMiniStarsAndBows();
    this._createTreeParticles(theme);
    this._createRibbonParticles(theme);
    this._createTopStar();
    this._createGiftBoxes();
  }

  // 实体木质树干 + 底部精致圣诞树裙垫
  _createTrunkAndSkirt() {
    this.solidCoreGroup = new THREE.Group();
    this.group.add(this.solidCoreGroup);

    const trunkGeo = new THREE.CylinderGeometry(0.42, 0.68, 2.2, 14);
    const trunkMat = new THREE.MeshStandardMaterial({
      color: '#4a2e1b',
      roughness: 0.92,
      metalness: 0.05,
    });
    this.trunkMesh = new THREE.Mesh(trunkGeo, trunkMat);
    this.trunkMesh.position.y = -3.65;
    this.solidCoreGroup.add(this.trunkMesh);

    // 树底绒布树裙 + 金属镶边（可随配色联动）
    const skirtGeo = new THREE.CylinderGeometry(1.15, 3.35, 0.16, 40);
    this.skirtMat = new THREE.MeshStandardMaterial({
      color: this.theme.skirtColor || '#7f1d2d',
      roughness: 0.85,
      metalness: 0.08,
    });
    const skirtMesh = new THREE.Mesh(skirtGeo, this.skirtMat);
    skirtMesh.position.y = -4.46;
    this.solidCoreGroup.add(skirtMesh);

    const trimGeo = new THREE.TorusGeometry(3.32, 0.06, 10, 48);
    trimGeo.rotateX(Math.PI / 2);
    this.trimMat = new THREE.MeshStandardMaterial({
      color: this.theme.garlandColor || '#f2c96b',
      roughness: 0.35,
      metalness: 0.65,
    });
    const trimMesh = new THREE.Mesh(trimGeo, this.trimMat);
    trimMesh.position.y = -4.46;
    this.solidCoreGroup.add(trimMesh);
  }

  // 9 层雕塑感云杉树冠主体，让圣诞树拥有饱满立体的实体骨架
  _createLayeredTreeCore(theme) {
    this.tierMeshes = [];
    const tierCount = 9;
    const palette = (theme.foliageColors || ['#0b3d26', '#125937', '#1a7549', '#258c59']).map(
      (c) => new THREE.Color(c)
    );

    for (let i = 0; i < tierCount; i++) {
      const t = i / (tierCount - 1); // 0=最底层, 1=最顶层
      const yCenter = this.treeBottomY + 0.65 + t * (this.treeHeight - 1.15);
      const bottomR = THREE.MathUtils.lerp(this.baseRadius * 0.94, 0.55, Math.pow(t, 0.92));
      const topR = i === tierCount - 1 ? 0.04 : bottomR * 0.44;
      const height = THREE.MathUtils.lerp(2.15, 1.45, t);
      const lobes = Math.max(6, Math.round(13 - t * 6));

      const geo = createSculptedTierGeometry(bottomR, topR, height, 28, lobes);
      const col = palette[Math.min(palette.length - 1, Math.floor(t * palette.length))];
      const mat = new THREE.MeshStandardMaterial({
        color: col,
        roughness: 0.78,
        metalness: 0.06,
        flatShading: true,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = yCenter;
      mesh.rotation.y = i * 0.62;
      this.solidCoreGroup.add(mesh);
      this.tierMeshes.push({ mesh, t, baseY: yCenter });
    }
  }

  // 外层密集立体的松针枝条簇（聚拢时蓬松饱满，散开时化作漫天飞舞的松枝）
  _createPineBoughs(theme) {
    const count = this.isMobile ? 420 : 720;
    this.boughData = [];

    const boughGeo = createPineBoughGeometry();
    const boughMat = new THREE.MeshStandardMaterial({
      roughness: 0.72,
      metalness: 0.08,
      flatShading: true,
    });

    this.boughMesh = new THREE.InstancedMesh(boughGeo, boughMat, count);
    const palette = (theme.foliageColors || ['#0b3d26', '#125937', '#1a7549', '#258c59']).map(
      (c) => new THREE.Color(c)
    );

    const dummy = this._dummy;
    const layers = 14;

    for (let i = 0; i < count; i++) {
      // 按层级环形排布，让松枝像真实云杉一样层层垂落
      const layerIdx = Math.floor((1 - Math.pow(Math.random(), 0.7)) * layers);
      const t = THREE.MathUtils.clamp((layerIdx + (Math.random() - 0.5) * 0.55) / layers, 0.02, 0.96);
      const y = this.treeBottomY + 0.15 + t * (this.treeHeight - 0.35);

      const layerWave = 1 + 0.1 * Math.sin(t * Math.PI * 10);
      const r = Math.max(0.2, (1 - t) * this.baseRadius * 0.88 * layerWave) * (0.82 + Math.random() * 0.24);
      const angle = (i * 2.399963) + (Math.random() - 0.5) * 0.25; // 黄金角均匀分布

      const treePos = new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
      const scatterPos = randomScatterPosition(5.5, 13.2);

      // 朝外并略微向下垂的角度
      dummy.position.copy(treePos);
      dummy.lookAt(Math.cos(angle) * (r + 3.0), y - 0.95 - (1 - t) * 0.5, Math.sin(angle) * (r + 3.0));
      const treeQuat = dummy.quaternion.clone();

      const scaleXZ = THREE.MathUtils.lerp(1.15, 0.42, t) * (0.85 + Math.random() * 0.3);
      const scaleY = scaleXZ * (0.9 + Math.random() * 0.25);

      const col = palette[Math.min(palette.length - 1, Math.floor((t * 0.75 + Math.random() * 0.35) * palette.length))];
      this.boughMesh.setColorAt(i, col);

      this.boughData.push({
        treePos,
        scatterPos,
        treeQuat,
        scale: new THREE.Vector3(scaleXZ, scaleY, scaleXZ * 1.1),
        phase: Math.random() * Math.PI * 2,
        rotSpeed: 0.4 + Math.random() * 0.7,
        t,
      });

      dummy.scale.copy(this.boughData[i].scale);
      dummy.updateMatrix();
      this.boughMesh.setMatrixAt(i, dummy.matrix);
    }

    this.boughMesh.instanceMatrix.needsUpdate = true;
    if (this.boughMesh.instanceColor) this.boughMesh.instanceColor.needsUpdate = true;
    this.group.add(this.boughMesh);
  }

  // 松枝尖端柔和覆雪小簇，增加冬日真实质感
  _createSnowTips(theme) {
    const count = this.isMobile ? 160 : 280;
    this.snowTipData = [];

    const geo = new THREE.DodecahedronGeometry(0.16, 0);
    geo.scale(1.35, 0.52, 1.1);
    const mat = new THREE.MeshStandardMaterial({
      color: theme.snowTipColor || '#dff4ff',
      roughness: 0.82,
      metalness: 0.05,
    });
    this.snowTipMat = mat;
    this.snowTipMesh = new THREE.InstancedMesh(geo, mat, count);

    for (let i = 0; i < count; i++) {
      const t = 0.05 + Math.pow(Math.random(), 0.78) * 0.88;
      const y = this.treeBottomY + 0.3 + t * (this.treeHeight - 0.5);
      const r = (1 - t) * this.baseRadius * (0.94 + Math.random() * 0.14);
      const angle = i * 2.399963 + Math.random() * 0.4;

      const treePos = new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
      const scatterPos = randomScatterPosition(6.0, 13.4);
      const scale = THREE.MathUtils.lerp(1.05, 0.45, t) * (0.75 + Math.random() * 0.5);

      this.snowTipData.push({
        treePos,
        scatterPos,
        scale,
        angle,
        phase: Math.random() * Math.PI * 2,
      });
    }
    this.group.add(this.snowTipMesh);
  }

  // 实体金色珠链花环（螺旋缠绕整棵圣诞树）
  _createTinselGarland(theme) {
    const beadCount = this.isMobile ? 210 : 340;
    this.garlandData = [];

    const beadGeo = new THREE.OctahedronGeometry(0.11, 1);
    const beadMat = new THREE.MeshStandardMaterial({
      color: theme.garlandColor || '#f5c451',
      emissive: new THREE.Color('#7a4d08'),
      emissiveIntensity: 0.42,
      roughness: 0.22,
      metalness: 0.85,
    });
    this.garlandMat = beadMat;
    this.garlandMesh = new THREE.InstancedMesh(beadGeo, beadMat, beadCount);

    const turns = 5.4;
    for (let i = 0; i < beadCount; i++) {
      const t = i / beadCount;
      const angle = t * Math.PI * 2 * turns;
      // 垂坠弧线效果（花环在枝条间微微下垂）
      const swag = Math.abs(Math.sin(t * Math.PI * 18)) * 0.22;
      const r = Math.max(0.2, (1 - t) * (this.baseRadius * 1.03) + 0.08);
      const y = this.treeBottomY + 0.35 + t * (this.treeHeight - 0.55) - swag;

      const treePos = new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
      const scatterPos = randomScatterPosition(5.8, 13.2);
      const scale = 0.72 + (i % 3 === 0 ? 0.45 : 0.12);

      this.garlandData.push({
        treePos,
        scatterPos,
        scale,
        phase: t * 20,
      });
    }
    this.group.add(this.garlandMesh);
  }

  // 立体暖光小灯泡（镶嵌在松枝表层，带微微闪烁的真实圣诞串灯感）
  _createFairyBulbs() {
    const count = this.isMobile ? 160 : 260;
    this.bulbData = [];

    const bulbGeo = new THREE.SphereGeometry(0.085, 10, 10);
    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#fff6d6',
      emissive: '#ffcf66',
      emissiveIntensity: 1.45,
      roughness: 0.15,
      metalness: 0.1,
    });
    this.bulbMesh = new THREE.InstancedMesh(bulbGeo, bulbMat, count);

    const bulbColors = [
      new THREE.Color('#ffe082'),
      new THREE.Color('#fff4cc'),
      new THREE.Color('#ffaa5a'),
      new THREE.Color('#ffd166'),
    ];

    for (let i = 0; i < count; i++) {
      const t = 0.04 + Math.pow(Math.random(), 0.72) * 0.92;
      const y = this.treeBottomY + 0.25 + t * (this.treeHeight - 0.35);
      const r = Math.max(0.18, (1 - t) * this.baseRadius * (0.98 + Math.random() * 0.12));
      const angle = Math.random() * Math.PI * 2;

      this.bulbData.push({
        treePos: new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r),
        scatterPos: randomScatterPosition(5.6, 13.4),
        phase: Math.random() * Math.PI * 2,
      });
      this.bulbMesh.setColorAt(i, bulbColors[i % bulbColors.length]);
    }
    if (this.bulbMesh.instanceColor) this.bulbMesh.instanceColor.needsUpdate = true;
    this.group.add(this.bulbMesh);
  }

  // 经典金属镜面圣诞彩球（含顶部金属小挂扣）
  _createOrnaments(theme) {
    const count = this.isMobile ? 85 : 135;
    this.ornamentData = [];

    const sphereGeo = new THREE.SphereGeometry(0.21, 18, 18);
    const sphereMat = new THREE.MeshStandardMaterial({
      roughness: 0.18,
      metalness: 0.78,
      emissive: new THREE.Color('#2a1808'),
      emissiveIntensity: 0.22,
    });

    const capGeo = new THREE.CylinderGeometry(0.055, 0.065, 0.08, 8);
    const capMat = new THREE.MeshStandardMaterial({
      color: '#ffd166',
      roughness: 0.25,
      metalness: 0.9,
    });

    this.ornamentMesh = new THREE.InstancedMesh(sphereGeo, sphereMat, count);
    this.ornamentCapMesh = new THREE.InstancedMesh(capGeo, capMat, count);

    const palette = theme.ornamentColors.map((c) => new THREE.Color(c));

    for (let i = 0; i < count; i++) {
      const t = 0.06 + Math.pow(Math.random(), 0.76) * 0.85;
      const y = this.treeBottomY + 0.25 + t * (this.treeHeight - 0.4);
      const r = Math.max(0.28, (1 - t) * this.baseRadius * (0.98 + Math.random() * 0.13));
      const angle = i * 2.399963 + (Math.random() - 0.5) * 0.4;

      const treePos = new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
      const scatterPos = randomScatterPosition(5.6, 13.0);
      const scale = THREE.MathUtils.lerp(1.18, 0.62, t) * (0.8 + Math.random() * 0.42);
      const phase = Math.random() * Math.PI * 2;

      this.ornamentData.push({ treePos, scatterPos, scale, phase });
      this.ornamentMesh.setColorAt(i, palette[i % palette.length]);
    }
    if (this.ornamentMesh.instanceColor) this.ornamentMesh.instanceColor.needsUpdate = true;
    this.group.add(this.ornamentMesh);
    this.group.add(this.ornamentCapMesh);
  }

  // 树身点缀立体小金星与红色缎带蝴蝶结
  _createMiniStarsAndBows() {
    // 1. 立体小五角星挂饰
    const starCount = this.isMobile ? 22 : 36;
    this.miniStarData = [];
    const miniStarGeo = new THREE.ExtrudeGeometry(createStarShape(0.22, 0.1, 5), {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 1,
    });
    miniStarGeo.center();

    const miniStarMat = new THREE.MeshStandardMaterial({
      color: '#ffe599',
      emissive: '#f5a623',
      emissiveIntensity: 0.65,
      roughness: 0.22,
      metalness: 0.85,
    });
    this.miniStarMesh = new THREE.InstancedMesh(miniStarGeo, miniStarMat, starCount);

    for (let i = 0; i < starCount; i++) {
      const t = 0.1 + (i / starCount) * 0.8;
      const y = this.treeBottomY + 0.35 + t * (this.treeHeight - 0.5);
      const r = (1 - t) * this.baseRadius * 1.04;
      const angle = i * 1.9 + 0.4;
      this.miniStarData.push({
        treePos: new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r),
        scatterPos: randomScatterPosition(6.0, 13.0),
        angle,
        scale: 0.72 + Math.random() * 0.45,
        phase: Math.random() * Math.PI * 2,
      });
    }
    this.group.add(this.miniStarMesh);

    // 2. 丝绒蝴蝶结挂饰（可随主题/取色器联动）
    const bowCount = this.isMobile ? 14 : 22;
    this.bowItems = [];
    this.bowMat = new THREE.MeshStandardMaterial({
      color: this.theme.bowColor || '#d62839',
      emissive: new THREE.Color(this.theme.bowColor || '#d62839').multiplyScalar(0.28),
      emissiveIntensity: 0.35,
      roughness: 0.45,
      metalness: 0.18,
    });
    const bowMat = this.bowMat;
    const loopGeo = new THREE.TorusGeometry(0.16, 0.048, 8, 16);
    const knotGeo = new THREE.SphereGeometry(0.065, 8, 8);
    const tailGeo = new THREE.BoxGeometry(0.07, 0.28, 0.025);

    for (let i = 0; i < bowCount; i++) {
      const bow = new THREE.Group();
      const leftLoop = new THREE.Mesh(loopGeo, bowMat);
      leftLoop.position.set(-0.14, 0.02, 0);
      leftLoop.rotation.z = 0.35;
      const rightLoop = new THREE.Mesh(loopGeo, bowMat);
      rightLoop.position.set(0.14, 0.02, 0);
      rightLoop.rotation.z = -0.35;
      const knot = new THREE.Mesh(knotGeo, bowMat);
      const tailL = new THREE.Mesh(tailGeo, bowMat);
      tailL.position.set(-0.08, -0.18, 0);
      tailL.rotation.z = -0.25;
      const tailR = new THREE.Mesh(tailGeo, bowMat);
      tailR.position.set(0.08, -0.18, 0);
      tailR.rotation.z = 0.25;
      bow.add(leftLoop, rightLoop, knot, tailL, tailR);

      const t = 0.08 + (i / bowCount) * 0.74;
      const y = this.treeBottomY + 0.35 + t * (this.treeHeight - 0.5);
      const r = (1 - t) * this.baseRadius * 1.05;
      const angle = i * 2.4 + 0.9;
      const treePos = new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
      const scatterPos = randomScatterPosition(6.2, 13.0);

      bow.position.copy(treePos);
      bow.lookAt(Math.cos(angle) * (r + 5), y, Math.sin(angle) * (r + 5));
      const treeQuat = bow.quaternion.clone();

      this.group.add(bow);
      this.bowItems.push({
        mesh: bow,
        treePos,
        scatterPos,
        treeQuat,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  // 环绕树身的星尘光点（聚拢时做轻盈星光点缀，散开时成为璀璨银河主力）
  _createTreeParticles(theme) {
    const count = this.isMobile ? 2000 : 3400;
    this.particleCount = count;

    const treePositions = new Float32Array(count * 3);
    const scatterPositions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const phases = new Float32Array(count);

    const palette = theme.treeColors.map((c) => new THREE.Color(c));

    for (let i = 0; i < count; i++) {
      const t = 1 - Math.pow(Math.random(), 0.65);
      const y = this.treeBottomY + 0.1 + t * this.treeHeight;
      const layerWave = 1 + 0.12 * Math.sin(t * Math.PI * 10.0);
      const r = Math.max(0.15, (1 - t) * this.baseRadius * 1.06 * layerWave) * (0.86 + Math.random() * 0.22);
      const angle = Math.random() * Math.PI * 2;

      treePositions[i * 3] = Math.cos(angle) * r;
      treePositions[i * 3 + 1] = y + (Math.random() - 0.5) * 0.2;
      treePositions[i * 3 + 2] = Math.sin(angle) * r;

      const sp = randomScatterPosition(5.5, 21.0);
      scatterPositions[i * 3] = sp.x;
      scatterPositions[i * 3 + 1] = sp.y;
      scatterPositions[i * 3 + 2] = sp.z;

      const roll = Math.random();
      let col;
      if (roll < 0.35) col = palette[0];
      else if (roll < 0.58) col = palette[1];
      else if (roll < 0.82) col = palette[2];
      else if (roll < 0.94) col = palette[3];
      else col = palette[4];

      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;

      scales[i] = roll > 0.58 ? 1.2 + Math.random() * 1.4 : 0.75 + Math.random() * 1.0;
      phases[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(treePositions, 3));
    geo.setAttribute('aScatterPos', new THREE.BufferAttribute(scatterPositions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    this.treeParticleGeo = geo;
    this.treeParticleMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uScatter: { value: 0 },
        uDim: { value: 1.0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      },
      vertexShader: `
        attribute vec3 aScatterPos;
        attribute vec3 aColor;
        attribute float aScale;
        attribute float aPhase;

        uniform float uTime;
        uniform float uScatter;
        uniform float uPixelRatio;

        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          float eased = smoothstep(0.0, 1.0, uScatter);
          vec3 pos = mix(position, aScatterPos, eased);

          float driftAmp = mix(0.04, 0.55, eased);
          pos.x += sin(uTime * 0.85 + aPhase) * driftAmp;
          pos.y += cos(uTime * 0.72 + aPhase * 1.3) * driftAmp;
          pos.z += sin(uTime * 0.65 + aPhase * 0.7) * driftAmp;

          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          gl_Position = projectionMatrix * mvPosition;

          float twinkle = 0.65 + 0.35 * sin(uTime * 2.8 + aPhase * 2.0);
          vColor = aColor * (0.72 + 0.34 * twinkle);
          vAlpha = twinkle * mix(0.45, 0.88, eased);

          float sizeBoost = mix(0.85, 1.38, eased);
          gl_PointSize = aScale * sizeBoost * uPixelRatio * (46.0 / -mvPosition.z);
        }
      `,
      fragmentShader: `
        uniform float uDim;
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float core = smoothstep(0.5, 0.05, d);
          gl_FragColor = vec4(vColor, core * vAlpha * uDim);
        }
      `,
    });

    this.treeParticles = new THREE.Points(geo, this.treeParticleMat);
    this.group.add(this.treeParticles);
  }

  // 双螺旋流光灯带粒子
  _createRibbonParticles(theme) {
    const count = this.isMobile ? 480 : 820;
    const treePositions = new Float32Array(count * 3);
    const scatterPositions = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const phases = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const t = i / count;
      const strand = i % 2;
      const turns = 5.4;
      const angle = t * Math.PI * 2 * turns + strand * Math.PI;
      const r = Math.max(0.18, (1 - t) * (this.baseRadius * 1.08));
      const y = this.treeBottomY + 0.3 + t * (this.treeHeight - 0.35);

      treePositions[i * 3] = Math.cos(angle) * r + (Math.random() - 0.5) * 0.12;
      treePositions[i * 3 + 1] = y + (Math.random() - 0.5) * 0.1;
      treePositions[i * 3 + 2] = Math.sin(angle) * r + (Math.random() - 0.5) * 0.12;

      const sp = randomScatterPosition(6.8, 22.0);
      scatterPositions[i * 3] = sp.x;
      scatterPositions[i * 3 + 1] = sp.y;
      scatterPositions[i * 3 + 2] = sp.z;

      scales[i] = 1.15 + Math.random() * 1.5;
      phases[i] = t * 18.0 + Math.random() * 1.5;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(treePositions, 3));
    geo.setAttribute('aScatterPos', new THREE.BufferAttribute(scatterPositions, 3));
    geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    this.ribbonMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uScatter: { value: 0 },
        uDim: { value: 1.0 },
        uColor: { value: new THREE.Color(theme.ribbonColor) },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      },
      vertexShader: `
        attribute vec3 aScatterPos;
        attribute float aScale;
        attribute float aPhase;

        uniform float uTime;
        uniform float uScatter;
        uniform float uPixelRatio;

        varying float vPulse;

        void main() {
          float eased = smoothstep(0.0, 1.0, uScatter);
          vec3 pos = mix(position, aScatterPos, eased);
          pos.y += sin(uTime * 1.1 + aPhase) * mix(0.03, 0.5, eased);
          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          vPulse = 0.6 + 0.4 * sin(uTime * 3.4 - aPhase);
          gl_PointSize = aScale * uPixelRatio * (46.0 / -mvPosition.z);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uDim;
        varying float vPulse;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float glow = smoothstep(0.5, 0.0, d);
          gl_FragColor = vec4(uColor * (0.85 + 0.35 * vPulse), glow * vPulse * 0.58 * uDim);
        }
      `,
    });

    this.ribbonPoints = new THREE.Points(geo, this.ribbonMat);
    this.group.add(this.ribbonPoints);
  }

  // 双层立体精雕树顶金星
  _createTopStar() {
    this.starGroup = new THREE.Group();

    const outerStarGeo = new THREE.ExtrudeGeometry(createStarShape(0.84, 0.34, 5), {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.07,
      bevelSize: 0.05,
      bevelSegments: 2,
    });
    outerStarGeo.center();

    const innerStarGeo = new THREE.ExtrudeGeometry(createStarShape(0.46, 0.19, 5), {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.03,
      bevelSegments: 2,
    });
    innerStarGeo.center();

    const starMat = new THREE.MeshStandardMaterial({
      color: '#ffe899',
      emissive: '#ffb830',
      emissiveIntensity: 1.05,
      roughness: 0.18,
      metalness: 0.82,
    });
    const innerMat = new THREE.MeshStandardMaterial({
      color: '#fff9db',
      emissive: '#ffe082',
      emissiveIntensity: 1.3,
      roughness: 0.15,
      metalness: 0.7,
    });

    const outerMesh = new THREE.Mesh(outerStarGeo, starMat);
    const innerMesh = new THREE.Mesh(innerStarGeo, innerMat);
    innerMesh.rotation.z = Math.PI / 5;
    this.starGroup.add(outerMesh, innerMesh);

    const spriteMat = new THREE.SpriteMaterial({
      map: createGlowSpriteTexture(),
      color: '#ffd166',
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glowSprite = new THREE.Sprite(spriteMat);
    glowSprite.scale.set(2.8, 2.8, 1);
    this.starGroup.add(glowSprite);

    this.starTreePos = new THREE.Vector3(0, this.treeBottomY + this.treeHeight + 0.45, 0);
    this.starScatterPos = new THREE.Vector3(0, 8.8, -3.5);
    this.starGroup.position.copy(this.starTreePos);
    this.group.add(this.starGroup);
  }

  // 树底精美双圈礼物盒（含盒盖、交叉丝带、双蝴蝶结）
  _createGiftBoxes() {
    this.giftItems = [];
    const giftStyles = [
      { box: '#c1121f', ribbon: '#ffd166' },
      { box: '#1b6b52', ribbon: '#ffe599' },
      { box: '#e0b354', ribbon: '#c1121f' },
      { box: '#2b59c3', ribbon: '#f8fafc' },
      { box: '#8b1e3f', ribbon: '#f4d35e' },
      { box: '#d95d39', ribbon: '#fff3b0' },
      { box: '#5e2b97', ribbon: '#ffd166' },
    ];

    const count = this.isMobile ? 16 : 24;
    for (let i = 0; i < count; i++) {
      const style = giftStyles[i % giftStyles.length];
      const w = 0.65 + Math.random() * 0.7;
      const h = 0.52 + Math.random() * 0.68;
      const d = 0.65 + Math.random() * 0.7;

      const giftGroup = new THREE.Group();

      const boxMat = new THREE.MeshStandardMaterial({
        color: style.box,
        roughness: 0.45,
        metalness: 0.14,
        emissive: new THREE.Color(style.box),
        emissiveIntensity: 0.14,
      });
      const ribbonMat = new THREE.MeshStandardMaterial({
        color: style.ribbon,
        roughness: 0.25,
        metalness: 0.62,
        emissive: new THREE.Color(style.ribbon),
        emissiveIntensity: 0.2,
      });

      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), boxMat);
      giftGroup.add(body);

      const lid = new THREE.Mesh(new THREE.BoxGeometry(w * 1.07, h * 0.2, d * 1.07), boxMat);
      lid.position.y = h * 0.43;
      giftGroup.add(lid);

      const bandW = Math.min(w, d) * 0.18;
      const band1 = new THREE.Mesh(new THREE.BoxGeometry(w * 1.09, h * 1.06, bandW), ribbonMat);
      const band2 = new THREE.Mesh(new THREE.BoxGeometry(bandW, h * 1.06, d * 1.09), ribbonMat);
      giftGroup.add(band1, band2);

      const bowGeo = new THREE.TorusGeometry(Math.min(w, d) * 0.17, 0.036, 8, 16);
      const bow1 = new THREE.Mesh(bowGeo, ribbonMat);
      bow1.position.set(-0.08, h * 0.59, 0);
      bow1.rotation.set(0.5, 0.5, 0.6);
      const bow2 = new THREE.Mesh(bowGeo, ribbonMat);
      bow2.position.set(0.08, h * 0.59, 0);
      bow2.rotation.set(0.5, -0.5, -0.6);
      giftGroup.add(bow1, bow2);

      const ring = i < count * 0.52 ? 2.5 + Math.random() * 1.3 : 3.85 + Math.random() * 1.35;
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      const treePos = new THREE.Vector3(Math.cos(angle) * ring, -4.5 + h * 0.5, Math.sin(angle) * ring);
      const treeRot = new THREE.Euler(0, Math.random() * Math.PI * 2, 0);

      const scatterPos = randomScatterPosition(6.0, 12.8);
      const rotSpeed = new THREE.Vector3(
        (Math.random() - 0.5) * 0.8,
        (Math.random() - 0.5) * 0.9,
        (Math.random() - 0.5) * 0.6
      );

      giftGroup.position.copy(treePos);
      giftGroup.rotation.copy(treeRot);
      this.group.add(giftGroup);

      this.giftItems.push({
        mesh: giftGroup,
        treePos,
        treeRot,
        scatterPos,
        rotSpeed,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  applyTheme(theme) {
    this.theme = theme;

    // 1. 更新实体树冠层颜色
    const foliagePalette = (theme.foliageColors || ['#0b3d26', '#125937', '#1a7549', '#258c59']).map(
      (c) => new THREE.Color(c)
    );
    for (const tier of this.tierMeshes) {
      const col = foliagePalette[Math.min(foliagePalette.length - 1, Math.floor(tier.t * foliagePalette.length))];
      tier.mesh.material.color.copy(col);
    }

    // 2. 更新外层松针枝条颜色
    for (let i = 0; i < this.boughData.length; i++) {
      const b = this.boughData[i];
      const idx = Math.min(
        foliagePalette.length - 1,
        Math.floor((b.t * 0.75 + ((i * 73) % 100) / 300) * foliagePalette.length)
      );
      this.boughMesh.setColorAt(i, foliagePalette[idx]);
    }
    if (this.boughMesh.instanceColor) this.boughMesh.instanceColor.needsUpdate = true;

    // 3. 更新覆雪、珠链花环、蝴蝶结、树裙与立体小灯泡颜色
    if (this.snowTipMat && theme.snowTipColor) {
      this.snowTipMat.color.set(theme.snowTipColor);
    }
    if (this.garlandMat && theme.garlandColor) {
      this.garlandMat.color.set(theme.garlandColor);
      this.garlandMat.emissive.set(theme.garlandColor).multiplyScalar(0.35);
    }
    if (this.bowMat && theme.bowColor) {
      this.bowMat.color.set(theme.bowColor);
      this.bowMat.emissive.set(theme.bowColor).multiplyScalar(0.28);
    }
    if (this.skirtMat && theme.skirtColor) {
      this.skirtMat.color.set(theme.skirtColor);
    }
    if (this.trimMat && theme.garlandColor) {
      this.trimMat.color.set(theme.garlandColor);
    }
    if (this.bulbMesh && theme.ribbonColor) {
      const cA = new THREE.Color(theme.ribbonColor);
      const cB = new THREE.Color('#ffffff');
      const cC = new THREE.Color(theme.ornamentColors?.[0] || theme.ribbonColor);
      for (let i = 0; i < this.bulbData.length; i++) {
        const c = i % 4 === 0 ? cB : i % 4 === 3 ? cC.clone().lerp(cB, 0.45) : cA;
        this.bulbMesh.setColorAt(i, c);
      }
      if (this.bulbMesh.instanceColor) this.bulbMesh.instanceColor.needsUpdate = true;
    }

    // 4. 更新星尘粒子颜色
    const palette = theme.treeColors.map((c) => new THREE.Color(c));
    const colAttr = this.treeParticleGeo.attributes.aColor;
    const arr = colAttr.array;
    for (let i = 0; i < this.particleCount; i++) {
      const roll = ((i * 2654435761) % 100) / 100;
      let col;
      if (roll < 0.35) col = palette[0];
      else if (roll < 0.58) col = palette[1];
      else if (roll < 0.82) col = palette[2];
      else if (roll < 0.94) col = palette[3];
      else col = palette[4];
      arr[i * 3] = col.r;
      arr[i * 3 + 1] = col.g;
      arr[i * 3 + 2] = col.b;
    }
    colAttr.needsUpdate = true;

    // 5. 更新螺旋灯带颜色
    this.ribbonMat.uniforms.uColor.value.set(theme.ribbonColor);

    // 6. 更新彩球颜色
    const ornPalette = theme.ornamentColors.map((c) => new THREE.Color(c));
    for (let i = 0; i < this.ornamentData.length; i++) {
      this.ornamentMesh.setColorAt(i, ornPalette[i % ornPalette.length]);
    }
    if (this.ornamentMesh.instanceColor) this.ornamentMesh.instanceColor.needsUpdate = true;
  }

  update(elapsed, dt, scatterFactor, focusDim = 1.0) {
    const eased = THREE.MathUtils.smoothstep(scatterFactor, 0, 1);
    const dummy = this._dummy;

    // 树冠实体内芯与树干：树形态饱满显现，散开时柔和收缩隐去，凸显满天飞舞的枝叶与星河
    const coreScale = Math.max(0.001, 1 - THREE.MathUtils.smoothstep(scatterFactor, 0.05, 0.65));
    this.solidCoreGroup.visible = coreScale > 0.01;
    this.solidCoreGroup.scale.set(coreScale, coreScale, coreScale);

    // 1. 外层 3D 松针枝条簇
    for (let i = 0; i < this.boughData.length; i++) {
      const b = this.boughData[i];
      dummy.position.lerpVectors(b.treePos, b.scatterPos, eased);
      if (eased > 0.02) {
        dummy.position.y += Math.sin(elapsed * 0.85 + b.phase) * 0.45 * eased;
        this._tmpEuler.set(elapsed * b.rotSpeed + b.phase, elapsed * 0.6 + b.phase, b.phase);
        this._tmpQuatB.setFromEuler(this._tmpEuler);
        dummy.quaternion.copy(b.treeQuat).slerp(this._tmpQuatB, eased);
        // 散开后松枝缩成精致小枝叶飘浮，不遮挡照片
        const shrink = THREE.MathUtils.lerp(1.0, 0.34, eased);
        dummy.scale.copy(b.scale).multiplyScalar(shrink);
      } else {
        dummy.quaternion.copy(b.treeQuat);
        dummy.scale.copy(b.scale);
      }
      dummy.updateMatrix();
      this.boughMesh.setMatrixAt(i, dummy.matrix);
    }
    this.boughMesh.instanceMatrix.needsUpdate = true;

    // 2. 枝梢积雪小簇
    for (let i = 0; i < this.snowTipData.length; i++) {
      const s = this.snowTipData[i];
      dummy.position.lerpVectors(s.treePos, s.scatterPos, eased);
      if (eased > 0.02) {
        dummy.position.y += Math.cos(elapsed * 0.9 + s.phase) * 0.4 * eased;
      }
      dummy.rotation.set(0, s.angle + elapsed * 0.5 * eased, 0);
      dummy.scale.setScalar(s.scale * THREE.MathUtils.lerp(1.0, 0.45, eased));
      dummy.updateMatrix();
      this.snowTipMesh.setMatrixAt(i, dummy.matrix);
    }
    this.snowTipMesh.instanceMatrix.needsUpdate = true;

    // 3. 金色珠链花环
    for (let i = 0; i < this.garlandData.length; i++) {
      const g = this.garlandData[i];
      dummy.position.lerpVectors(g.treePos, g.scatterPos, eased);
      if (eased > 0.02) {
        dummy.position.y += Math.sin(elapsed * 0.9 + g.phase) * 0.45 * eased;
      }
      dummy.rotation.set(elapsed * 0.8 + g.phase, elapsed * 0.6, 0);
      dummy.scale.setScalar(g.scale * THREE.MathUtils.lerp(1.0, 0.72, eased));
      dummy.updateMatrix();
      this.garlandMesh.setMatrixAt(i, dummy.matrix);
    }
    this.garlandMesh.instanceMatrix.needsUpdate = true;

    // 4. 立体暖光小灯泡
    for (let i = 0; i < this.bulbData.length; i++) {
      const b = this.bulbData[i];
      dummy.position.lerpVectors(b.treePos, b.scatterPos, eased);
      const twinkle = 0.75 + 0.35 * Math.sin(elapsed * 3.2 + b.phase);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(twinkle * THREE.MathUtils.lerp(1.0, 0.85, eased));
      dummy.updateMatrix();
      this.bulbMesh.setMatrixAt(i, dummy.matrix);
    }
    this.bulbMesh.instanceMatrix.needsUpdate = true;

    // 5. 金属彩球与顶部金属挂扣
    for (let i = 0; i < this.ornamentData.length; i++) {
      const item = this.ornamentData[i];
      dummy.position.lerpVectors(item.treePos, item.scatterPos, eased);
      const drift = THREE.MathUtils.lerp(0.015, 0.4, eased);
      dummy.position.y += Math.sin(elapsed * 0.9 + item.phase) * drift;
      dummy.position.x += Math.cos(elapsed * 0.7 + item.phase) * drift * 0.7;
      dummy.rotation.set(0, 0, 0);
      const curScale = item.scale * THREE.MathUtils.lerp(1.0, 0.95, eased);
      dummy.scale.setScalar(curScale);
      dummy.updateMatrix();
      this.ornamentMesh.setMatrixAt(i, dummy.matrix);

      // 金属挂扣紧贴球顶
      dummy.position.y += 0.21 * curScale;
      dummy.scale.setScalar(curScale);
      dummy.updateMatrix();
      this.ornamentCapMesh.setMatrixAt(i, dummy.matrix);
    }
    this.ornamentMesh.instanceMatrix.needsUpdate = true;
    this.ornamentCapMesh.instanceMatrix.needsUpdate = true;

    // 6. 树身小金星与蝴蝶结
    for (let i = 0; i < this.miniStarData.length; i++) {
      const ms = this.miniStarData[i];
      dummy.position.lerpVectors(ms.treePos, ms.scatterPos, eased);
      if (eased > 0.02) {
        dummy.position.y += Math.sin(elapsed * 1.0 + ms.phase) * 0.45 * eased;
      }
      dummy.rotation.set(0, ms.angle + elapsed * 0.8, 0);
      dummy.scale.setScalar(ms.scale);
      dummy.updateMatrix();
      this.miniStarMesh.setMatrixAt(i, dummy.matrix);
    }
    this.miniStarMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.bowItems.length; i++) {
      const b = this.bowItems[i];
      b.mesh.position.lerpVectors(b.treePos, b.scatterPos, eased);
      if (eased > 0.02) {
        b.mesh.position.y += Math.sin(elapsed * 0.8 + b.phase) * 0.45 * eased;
        this._tmpEuler.set(elapsed * 0.5 + b.phase, elapsed * 0.7 + b.phase, 0);
        this._tmpQuatB.setFromEuler(this._tmpEuler);
        b.mesh.quaternion.copy(b.treeQuat).slerp(this._tmpQuatB, eased);
      } else {
        b.mesh.quaternion.copy(b.treeQuat);
      }
    }

    // 7. 粒子星尘与流光灯带
    this.treeParticleMat.uniforms.uTime.value = elapsed;
    this.treeParticleMat.uniforms.uScatter.value = scatterFactor;
    this.treeParticleMat.uniforms.uDim.value = focusDim;

    this.ribbonMat.uniforms.uTime.value = elapsed;
    this.ribbonMat.uniforms.uScatter.value = scatterFactor;
    this.ribbonMat.uniforms.uDim.value = focusDim;

    // 8. 树顶大金星
    this.starGroup.position.lerpVectors(this.starTreePos, this.starScatterPos, eased);
    this.starGroup.position.y += Math.sin(elapsed * 1.8) * 0.08;
    this.starGroup.rotation.y = elapsed * 0.75;
    const pulse = 1.0 + Math.sin(elapsed * 3.0) * 0.06;
    this.starGroup.scale.setScalar(pulse);

    // 9. 礼物盒
    for (let i = 0; i < this.giftItems.length; i++) {
      const g = this.giftItems[i];
      g.mesh.position.lerpVectors(g.treePos, g.scatterPos, eased);
      if (eased > 0.02) {
        g.mesh.position.y += Math.sin(elapsed * 0.8 + g.phase) * 0.55 * eased;
        g.mesh.rotation.x = THREE.MathUtils.lerp(g.treeRot.x, elapsed * g.rotSpeed.x + g.phase, eased);
        g.mesh.rotation.y = THREE.MathUtils.lerp(g.treeRot.y, g.treeRot.y + elapsed * g.rotSpeed.y, eased);
        g.mesh.rotation.z = THREE.MathUtils.lerp(g.treeRot.z, elapsed * g.rotSpeed.z, eased);
      } else {
        g.mesh.rotation.copy(g.treeRot);
      }
    }
  }
}
