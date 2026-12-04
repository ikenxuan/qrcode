import { execFileSync, spawn } from 'node:child_process';
import { createHash, X509Certificate } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createCertificateHandler, getLanAddresses } from './dev-https-utils.mjs';

const require = createRequire(import.meta.url);
const docsDirectory = dirname(dirname(fileURLToPath(import.meta.url)));
const certificatesDirectory = join(docsDirectory, '.dev-https');
const toolsDirectory = join(process.env.LOCALAPPDATA ?? join(homedir(), '.cache'), 'qrcode-dev-tools');
const caDirectory = join(toolsDirectory, 'ca');
const version = 'v1.4.4';
const windowsHash = 'd2660b50a9ed59eada480750561c96abc2ed4c9a38c6a24d93e30e0977631398';

async function findMkcert() {
  const supplied = process.env.MKCERT_PATH ?? 'mkcert';
  try {
    execFileSync(supplied, ['-version'], { stdio: 'pipe', windowsHide: true });
    return supplied;
  }
  catch (reason) {
    if (process.env.MKCERT_PATH) throw reason;
  }

  if (process.platform !== 'win32' || process.arch !== 'x64') {
    throw new Error('请先安装 mkcert，运行 mkcert -install，再重新执行此命令。');
  }

  const filename = `mkcert-${version}-windows-amd64.exe`;
  const binary = join(toolsDirectory, filename);
  await mkdir(toolsDirectory, { recursive: true });
  let bytes;
  try {
    bytes = await readFile(binary);
  }
  catch (reason) {
    if (reason.code !== 'ENOENT') throw reason;
    console.log(`下载 mkcert ${version}（仅首次运行）…`);
    const response = await fetch(`https://github.com/FiloSottile/mkcert/releases/download/${version}/${filename}`, {
      signal: AbortSignal.timeout(120_000),
    });
    if (!response.ok) throw new Error(`下载 mkcert 失败：HTTP ${response.status}`);
    bytes = Buffer.from(await response.arrayBuffer());
    if (createHash('sha256').update(bytes).digest('hex') !== windowsHash) {
      throw new Error('mkcert 下载文件校验失败。');
    }
    await writeFile(binary, bytes);
  }
  if (createHash('sha256').update(bytes).digest('hex') !== windowsHash) {
    throw new Error(`mkcert 文件校验失败，请删除 ${binary} 后重试。`);
  }
  return binary;
}

function parsePort(value) {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error(`端口必须是 1024–65535 的整数：${value}`);
  }
  return port;
}

async function main() {
  const { values } = parseArgs({ options: {
    port: { type: 'string', default: '3443' },
    'cert-port': { type: 'string', default: '3444' },
  } });
  const port = parsePort(values.port);
  const certificatePort = parsePort(values['cert-port']);
  if (port === certificatePort) throw new Error('HTTPS 端口与证书下载端口必须不同。');

  const addresses = getLanAddresses();
  if (!addresses.length) throw new Error('没有检测到局域网 IPv4 地址，请先连接 Wi-Fi 或以太网。');
  const hosts = ['localhost', '127.0.0.1', '::1', ...addresses];
  const mkcert = await findMkcert();
  const certPath = join(certificatesDirectory, 'server.pem');
  const keyPath = join(certificatesDirectory, 'server-key.pem');
  const rootPath = join(caDirectory, 'rootCA.pem');
  await mkdir(certificatesDirectory, { recursive: true });
  await mkdir(caDirectory, { recursive: true });
  const certificateEnvironment = { ...process.env, CAROOT: caDirectory };
  execFileSync(mkcert, ['-cert-file', certPath, '-key-file', keyPath, ...hosts], {
    env: certificateEnvironment, stdio: 'pipe', windowsHide: true,
  });

  if (process.platform === 'win32') {
    // CurrentUser trust does not require administrator access or alter machine-wide roots.
    execFileSync('certutil.exe', ['-user', '-addstore', '-f', 'Root', rootPath], {
      stdio: 'pipe', windowsHide: true,
    });
  }
  else {
    execFileSync(mkcert, ['-install'], { env: certificateEnvironment, stdio: 'inherit' });
  }

  const certificate = new X509Certificate(await readFile(rootPath));
  await writeFile(join(certificatesDirectory, 'qrcode-dev-ca.cer'), certificate.raw);
  const httpsUrl = `https://${addresses[0]}:${port}/`;
  const certificateServer = createServer(createCertificateHandler(certificate.raw, httpsUrl));
  certificateServer.listen(certificatePort, '0.0.0.0');
  await once(certificateServer, 'listening');

  console.log('\n局域网 HTTPS 扫码测试：');
  for (const address of addresses) {
    console.log(`  主页：https://${address}:${port}/`);
    console.log(`  首次安装手机证书：http://${address}:${certificatePort}/`);
  }
  console.log(`  证书 SHA-256：${certificate.fingerprint256}`);
  console.log('  手机先安装并信任证书，再打开 HTTPS 主页。Ctrl+C 停止两个服务。\n');

  const next = spawn(process.execPath, [
    require.resolve('next/dist/bin/next'), 'dev',
    '--hostname', '0.0.0.0', '--port', String(port),
    '--experimental-https', '--experimental-https-key', keyPath,
    '--experimental-https-cert', certPath,
  ], {
    cwd: docsDirectory,
    env: { ...process.env, NEXT_DIST_DIR: '.next-https', NEXT_DEV_ORIGINS: hosts.join(',') },
    stdio: 'inherit', windowsHide: true,
  });

  const closeCertificateServer = () => {
    certificateServer.closeAllConnections();
    certificateServer.close();
  };
  process.on('SIGINT', () => { next.kill('SIGINT'); closeCertificateServer(); });
  process.on('SIGTERM', () => { next.kill('SIGTERM'); closeCertificateServer(); });
  next.on('error', (reason) => {
    console.error(reason);
    closeCertificateServer();
    process.exitCode = 1;
  });
  next.on('exit', (code) => {
    closeCertificateServer();
    process.exitCode = code ?? 0;
  });
}

main().catch((reason) => {
  console.error(`HTTPS 开发服务启动失败：${reason.message}`);
  process.exitCode = 1;
});
