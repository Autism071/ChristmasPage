import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

export const GESTURES = {
  NONE: 'NONE',
  FIST: 'FIST',
  OPEN: 'OPEN',
  PINCH: 'PINCH',
};

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

function dist2D(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export class GestureController {
  constructor(videoEl, canvasEl, callbacks = {}) {
    this.videoEl = videoEl;
    this.canvasEl = canvasEl;
    this.ctx = canvasEl ? canvasEl.getContext('2d') : null;
    this.callbacks = callbacks;

    this.handLandmarker = null;
    this.stream = null;
    this.running = false;
    this.isInitializing = false;
    this._rafId = null;
    this._lastVideoTime = -1;
    this._lastDetectTs = 0;

    // 防抖滤波状态
    this.currentGesture = GESTURES.NONE;
    this._candidateGesture = GESTURES.NONE;
    this._candidateFrames = 0;
    this._stableThreshold = 4;

    // 平滑手掌位置
    this._smoothHandX = 0;
    this._smoothHandY = 0;
  }

  async _ensureModelLoaded() {
    if (this.handLandmarker) return;

    this._emitStatus('loading', '正在加载手势识别模型…');

    let vision;
    try {
      vision = await FilesetResolver.forVisionTasks('./mediapipe/wasm');
    } catch {
      vision = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm'
      );
    }

    const modelUrls = [
      './mediapipe/hand_landmarker.task',
      'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
    ];

    let lastError = null;
    for (const modelAssetPath of modelUrls) {
      try {
        this.handLandmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath,
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numHands: 1,
          minHandDetectionConfidence: 0.55,
          minHandPresenceConfidence: 0.55,
          minTrackingConfidence: 0.5,
        });
        return;
      } catch (err) {
        lastError = err;
        // 若 GPU delegate 不可用则尝试 CPU
        try {
          this.handLandmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath,
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            numHands: 1,
            minHandDetectionConfidence: 0.55,
            minHandPresenceConfidence: 0.55,
            minTrackingConfidence: 0.5,
          });
          return;
        } catch (cpuErr) {
          lastError = cpuErr;
        }
      }
    }

    throw lastError || new Error('手势模型加载失败');
  }

  async start() {
    if (this.running || this.isInitializing) return true;
    this.isInitializing = true;

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('当前环境不支持摄像头访问（非 localhost 请使用 HTTPS 打开）');
      }

      await this._ensureModelLoaded();
      this._emitStatus('loading', '正在请求摄像头权限…');

      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 480 },
          height: { ideal: 360 },
        },
        audio: false,
      });

      this.videoEl.srcObject = this.stream;
      await this.videoEl.play();

      if (this.canvasEl) {
        this.canvasEl.width = this.videoEl.videoWidth || 320;
        this.canvasEl.height = this.videoEl.videoHeight || 240;
      }

      this.running = true;
      this.isInitializing = false;
      this.currentGesture = GESTURES.NONE;
      this._candidateGesture = GESTURES.NONE;
      this._candidateFrames = 0;

      this._emitStatus('active', '手势已就绪 · 请伸手互动');
      this._loop = this._loop.bind(this);
      this._rafId = requestAnimationFrame(this._loop);
      return true;
    } catch (err) {
      this.isInitializing = false;
      this.stop(false);
      const msg =
        err?.name === 'NotAllowedError'
          ? '摄像头权限被拒绝，可在浏览器地址栏重新允许'
          : err?.name === 'NotFoundError'
            ? '未检测到摄像头设备，可使用鼠标/触控交互'
            : err?.message || '摄像头启动失败';
      this._emitStatus('error', msg);
      return false;
    }
  }

  stop(emitIdle = true) {
    this.running = false;
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.videoEl) {
      this.videoEl.srcObject = null;
    }
    if (this.ctx && this.canvasEl) {
      this.ctx.clearRect(0, 0, this.canvasEl.width, this.canvasEl.height);
    }
    if (this.callbacks.onHandMove) {
      this.callbacks.onHandMove(false, 0, 0);
    }
    if (emitIdle) {
      this._emitStatus('idle', '摄像头未开启（支持鼠标/快捷键）');
    }
  }

  _emitStatus(state, message) {
    if (this.callbacks.onStatusChange) {
      this.callbacks.onStatusChange(state, message);
    }
  }

  _classifyHand(landmarks) {
    const wrist = landmarks[0];
    const middleMcp = landmarks[9];
    const handScale = Math.max(0.06, dist2D(wrist, middleMcp));

    const thumbTip = landmarks[4];
    const indexTip = landmarks[8];
    const middleTip = landmarks[12];
    const ringTip = landmarks[16];
    const pinkyTip = landmarks[20];

    // 判断每根手指是否伸直（指尖到手腕距离 > 指节到手腕距离 * 系数）
    const isExtended = (tipIdx, pipIdx) =>
      dist2D(landmarks[tipIdx], wrist) > dist2D(landmarks[pipIdx], wrist) * 1.12;

    const indexExt = isExtended(8, 6);
    const middleExt = isExtended(12, 10);
    const ringExt = isExtended(16, 14);
    const pinkyExt = isExtended(20, 18);
    const extendedCount = [indexExt, middleExt, ringExt, pinkyExt].filter(Boolean).length;

    // 1. 捏合手势：大拇指与食指指尖靠得很近，且中指/无名指/小指至少有一根未紧握
    const pinchRatio = dist2D(thumbTip, indexTip) / handScale;
    const otherFingersOpen = [middleExt, ringExt, pinkyExt].filter(Boolean).length;
    if (pinchRatio < 0.44 && otherFingersOpen >= 1) {
      return GESTURES.PINCH;
    }

    // 2. 握拳：四指收拢靠近掌心
    const avgTipToWrist =
      (dist2D(indexTip, wrist) +
        dist2D(middleTip, wrist) +
        dist2D(ringTip, wrist) +
        dist2D(pinkyTip, wrist)) /
      (4 * handScale);

    if (extendedCount === 0 || avgTipToWrist < 1.18) {
      return GESTURES.FIST;
    }

    // 3. 张开手掌：至少三根手指伸展
    if (extendedCount >= 3 && avgTipToWrist > 1.48) {
      return GESTURES.OPEN;
    }

    // 过渡态保持上一个稳定手势，避免跳变
    return this.currentGesture === GESTURES.NONE ? GESTURES.OPEN : this.currentGesture;
  }

  _drawOverlay(landmarks, gesture) {
    if (!this.ctx || !this.canvasEl) return;
    const w = this.canvasEl.width;
    const h = this.canvasEl.height;
    this.ctx.clearRect(0, 0, w, h);

    if (!landmarks) return;

    const colorMap = {
      [GESTURES.FIST]: '#ffd166',
      [GESTURES.OPEN]: '#34f5c5',
      [GESTURES.PINCH]: '#ff9f1c',
      [GESTURES.NONE]: '#7dd3fc',
    };
    const strokeColor = colorMap[gesture] || '#34f5c5';

    this.ctx.save();
    // 镜像翻转绘制，和镜像视频一致
    this.ctx.translate(w, 0);
    this.ctx.scale(-1, 1);

    this.ctx.strokeStyle = strokeColor;
    this.ctx.lineWidth = 2.2;
    this.ctx.beginPath();
    for (const [start, end] of HAND_CONNECTIONS) {
      const p1 = landmarks[start];
      const p2 = landmarks[end];
      this.ctx.moveTo(p1.x * w, p1.y * h);
      this.ctx.lineTo(p2.x * w, p2.y * h);
    }
    this.ctx.stroke();

    // 关键点圆点
    for (let i = 0; i < landmarks.length; i++) {
      const p = landmarks[i];
      const isPinchTip = i === 4 || i === 8;
      this.ctx.fillStyle = isPinchTip ? '#ffffff' : strokeColor;
      this.ctx.beginPath();
      this.ctx.arc(p.x * w, p.y * h, isPinchTip ? 4.2 : 2.6, 0, Math.PI * 2);
      this.ctx.fill();
    }
    this.ctx.restore();
  }

  _loop(now) {
    if (!this.running) return;
    this._rafId = requestAnimationFrame(this._loop);

    // 限频到约 24fps，把 GPU 留给 3D 圣诞树 60fps 渲染
    if (now - this._lastDetectTs < 40) return;
    this._lastDetectTs = now;

    if (!this.videoEl || this.videoEl.readyState < 2) return;
    if (this.videoEl.currentTime === this._lastVideoTime) return;
    this._lastVideoTime = this.videoEl.currentTime;

    let result;
    try {
      result = this.handLandmarker.detectForVideo(this.videoEl, now);
    } catch {
      return;
    }

    const landmarks = result?.landmarks?.[0] || null;
    if (!landmarks) {
      this._drawOverlay(null, GESTURES.NONE);
      if (this.callbacks.onHandMove) {
        this.callbacks.onHandMove(false, 0, 0);
      }
      if (this.currentGesture !== GESTURES.NONE) {
        this.currentGesture = GESTURES.NONE;
        if (this.callbacks.onGestureChange) {
          this.callbacks.onGestureChange(GESTURES.NONE);
        }
      }
      return;
    }

    const rawGesture = this._classifyHand(landmarks);
    if (rawGesture === this._candidateGesture) {
      this._candidateFrames += 1;
    } else {
      this._candidateGesture = rawGesture;
      this._candidateFrames = 1;
    }

    if (this._candidateFrames >= this._stableThreshold && rawGesture !== this.currentGesture) {
      this.currentGesture = rawGesture;
      if (this.callbacks.onGestureChange) {
        this.callbacks.onGestureChange(this.currentGesture);
      }
    }

    // 掌心位置映射到 [-1, 1]（镜像处理，手往右移画面自然转动）
    const palm = landmarks[9];
    const normX = (0.5 - palm.x) * 2;
    const normY = (palm.y - 0.5) * 2;
    this._smoothHandX += (normX - this._smoothHandX) * 0.25;
    this._smoothHandY += (normY - this._smoothHandY) * 0.25;

    if (this.callbacks.onHandMove) {
      const enableOrbit = this.currentGesture === GESTURES.OPEN || this.currentGesture === GESTURES.FIST;
      this.callbacks.onHandMove(enableOrbit, this._smoothHandX, this._smoothHandY);
    }

    this._drawOverlay(landmarks, this.currentGesture);
  }
}
