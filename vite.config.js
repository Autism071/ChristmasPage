import os from 'node:os';
import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';

const VIRTUAL_IFACE_PATTERN =
  /vethernet|wsl|vmware|virtualbox|vbox|hyper-v|docker|clash|mihomo|sing-box|meta|tailscale|zerotier|tun|tap|wg|loopback/i;
const PREFERRED_IFACE_PATTERN = /wlan|wi-fi|wifi|wireless|以太网|ethernet|en0|eth0/i;

function getLanIPv4Candidates() {
  const ifaces = os.networkInterfaces();
  const candidates = [];

  for (const [name, list] of Object.entries(ifaces)) {
    for (const info of list || []) {
      if (info.family !== 'IPv4' || info.internal) continue;
      const ip = info.address;
      // 排除代理 TUN 常见保留网段与链路本地地址
      if (ip.startsWith('198.18.') || ip.startsWith('198.19.') || ip.startsWith('169.254.')) continue;

      const isPrivateLan =
        ip.startsWith('192.168.') ||
        ip.startsWith('10.') ||
        /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip);
      if (!isPrivateLan) continue;

      const isVirtual = VIRTUAL_IFACE_PATTERN.test(name);
      const isPreferred = PREFERRED_IFACE_PATTERN.test(name) && !isVirtual;
      let score = 0;
      if (isPreferred) score += 100;
      if (!isVirtual) score += 50;
      if (ip.startsWith('192.168.')) score += 20;

      candidates.push({ name, ip, isVirtual, score });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const realOnes = candidates.filter((c) => !c.isVirtual);
  return realOnes.length > 0 ? realOnes : candidates;
}

function createLanBannerPlugin(isHttps) {
  const protocol = isHttps ? 'https' : 'http';

  const attach = (server, fallbackPort, isPreview) => {
    const getInfo = () => {
      const addr = server.httpServer?.address();
      const port = typeof addr === 'object' && addr?.port ? addr.port : fallbackPort;
      const ips = getLanIPv4Candidates();
      const urls = ips.map((item) => ({
        name: item.name,
        ip: item.ip,
        url: `${protocol}://${item.ip}:${port}/`,
      }));
      return {
        protocol,
        port,
        isHttps,
        mode: isPreview ? 'preview' : 'dev',
        primaryUrl: urls[0]?.url || `${protocol}://localhost:${port}/`,
        urls,
      };
    };

    // 提供轻量接口给前端页面展示「其他设备局域网连接地址」
    server.middlewares.use('/__lan-info.json', (_req, res) => {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify(getInfo()));
    });

    server.httpServer?.once('listening', () => {
      // 稍微延迟，确保打印在 Vite 默认输出之后，清晰醒目
      setTimeout(() => {
        const info = getInfo();
        const line = '================================================================';
        console.log(`\n${line}`);
        console.log('  🎄 局域网部署已就绪！其他设备（手机 / iPad / 电脑）连接地址：');
        if (info.urls.length > 0) {
          info.urls.forEach((item, idx) => {
            const tag = idx === 0 ? '推荐' : '备用';
            console.log(`  👉 [${tag}] ${item.url}  (${item.name})`);
          });
        } else {
          console.log(`  ⚠️ 未检测到局域网 IPv4，请检查 Wi-Fi/网线连接，本机访问：${info.primaryUrl}`);
        }
        console.log('  📡 请确保其他设备与本机连接同一个 Wi-Fi（或热点）');
        if (isHttps) {
          console.log('  📷 已开启局域网 HTTPS：手机首次访问点「高级 → 继续前往」即可用手势');
        } else {
          console.log('  💡 当前为 HTTP（手机可看3D/换图/听歌）；若手机需开摄像头手势请用 npm run dev:https 或 preview:https');
        }
        console.log(`${line}\n`);
      }, 60);
    });
  };

  return {
    name: 'lan-connection-banner',
    configureServer(server) {
      attach(server, 5173, false);
    },
    configurePreviewServer(server) {
      attach(server, 4173, true);
    },
  };
}

export default defineConfig(({ mode }) => {
  const isHttps = mode === 'https';
  return {
    base: './',
    plugins: [...(isHttps ? [basicSsl()] : []), createLanBannerPlugin(isHttps)],
    server: {
      port: 5173,
      open: false,
    },
    preview: {
      port: 4173,
    },
    build: {
      outDir: 'dist',
      assetsInlineLimit: 4096,
    },
  };
});
