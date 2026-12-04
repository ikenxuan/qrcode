import { createHash } from 'node:crypto';
import { networkInterfaces } from 'node:os';

export function getLanAddresses(interfaces = networkInterfaces()) {
  const addresses = Object.values(interfaces).flatMap((entries) => entries ?? [])
    .filter(({ family, internal, address }) => {
      if (family !== 'IPv4' || internal) return false;
      const [first, second] = address.split('.').map(Number);
      return first === 10 || (first === 172 && second >= 16 && second <= 31)
        || (first === 192 && second === 168);
    })
    .map(({ address }) => address);
  return [...new Set(addresses)];
}

/** This server deliberately has no filesystem routing: it only serves the public CA. */
export function createCertificateHandler(certificate, httpsUrl) {
  const fingerprint = createHash('sha256').update(certificate).digest('hex').toUpperCase().match(/../g).join(':');
  const page = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>扫码测试证书</title>
<style>body{font:16px/1.8 system-ui;margin:32px auto;padding:0 20px;max-width:680px}a{overflow-wrap:anywhere}code{overflow-wrap:anywhere;font-size:12px}</style>
</head><body><h1>局域网扫码测试</h1>
<p>首次测试需要在这台设备上安装并信任开发 CA 证书，之后即可通过 HTTPS 使用摄像头。</p>
<p><a href="/qrcode-dev-ca.cer">下载开发 CA 证书</a></p>
<p><b>iPhone / iPad：</b>用 Safari 下载证书，在“设置 → 通用 → VPN 与设备管理”安装描述文件，
再到“设置 → 通用 → 关于本机 → 证书信任设置”开启该开发 CA 的完全信任。</p>
<p><b>Android：</b>下载后，在系统设置搜索“安装证书”，选择“CA 证书”并安装。安装位置因系统版本而异。
然后使用 Chrome 打开测试站点。</p>
<p><a href="${httpsUrl}">打开 HTTPS 扫码主页：${httpsUrl}</a></p>
<p>电脑与手机需连接同一局域网。允许浏览器使用摄像头后即可拍照扫码，支持的设备会显示闪光灯开关。</p>
<p><b>安全检查：</b>证书指纹必须与电脑开发服务终端显示的 SHA-256 指纹完全一致；否则不要安装。</p>
<p>SHA-256：<br><code>${fingerprint}</code></p>
</body></html>`;

  return (request, response) => {
    const path = new URL(request.url, 'http://localhost').pathname;
    response.setHeader('Cache-Control', 'no-store');
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD' });
      response.end();
      return;
    }
    if (path === '/qrcode-dev-ca.cer') {
      response.writeHead(200, {
        'Content-Type': 'application/x-x509-ca-cert',
        'Content-Disposition': 'attachment; filename="qrcode-dev-ca.cer"',
        'Content-Length': certificate.length,
      });
      response.end(request.method === 'HEAD' ? undefined : certificate);
      return;
    }
    if (path === '/') {
      response.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
      });
      response.end(request.method === 'HEAD' ? undefined : page);
      return;
    }
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end(request.method === 'HEAD' ? undefined : 'Not found');
  };
}
