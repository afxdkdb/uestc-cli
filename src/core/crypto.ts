import crypto from 'node:crypto';
import { AppError } from './errors.js';

const IDAS_AES_CHARS = 'ABCDEFGHJKMNPQRSTWXYZabcdefhijkmnprstwxyz2345678';
const WRDF_VPN_KEY = Buffer.from('wrdvpnisthebest!', 'utf8');
const WRDF_VPN_IV = Buffer.from('wrdvpnisthebest!', 'utf8');
const SRUN_BASE64_ALPHA =
  'LVoJPiCN2R8G90yg+hmFHuacZ1OWMnrsSTXkYpUq/3dlbfKwv6xztjI7DeBE45QA';
const LOCAL_BLOB_AAD = Buffer.from('uestc-cli:local-store:v1', 'utf8');

// The HarmonyOS 7 x86_64 runtime can stall in randomInt. Use the same CSPRNG
// byte API as the rest of the client, keeping only whole sets of the alphabet.
function idasRandomText(): string {
  const size = IDAS_AES_CHARS.length;
  const limit = 256 - (256 % size);
  let out = '';
  for (let batch = 0; batch < 3; batch++) {
    for (const byte of crypto.randomBytes(128)) {
      if (byte >= limit) continue;
      out += IDAS_AES_CHARS[byte % size];
      if (out.length === 80) return out;
    }
  }
  throw new AppError('service', '本机无法生成登录所需的随机数据，请重新打开应用');
}

/**
 * 金智教育 CAS / IDAS 密码加密：
 * 64 位随机前缀 + 明文密码，随机 16 字节 IV，AES-128/192/256-CBC + PKCS7，输出 Base64。
 */
export function encryptIdasPassword(password: string, pwdEncryptSalt: string): string {
  const key = Buffer.from(pwdEncryptSalt.trim(), 'utf8');
  let algorithm: 'aes-128-cbc' | 'aes-192-cbc' | 'aes-256-cbc';
  if (key.length === 16) {
    algorithm = 'aes-128-cbc';
  } else if (key.length === 24) {
    algorithm = 'aes-192-cbc';
  } else if (key.length === 32) {
    algorithm = 'aes-256-cbc';
  } else {
    throw new AppError(
      'service',
      `IDAS 加密盐长度异常：收到 ${key.length} 字节（期望 16/24/32 字节）`
    );
  }
  const random = idasRandomText();
  const iv = Buffer.from(random.slice(0, 16), 'utf8');
  const prefix = random.slice(16);
  const cipher = crypto.createCipheriv(algorithm, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(Buffer.from(prefix + password, 'utf8')),
    cipher.final(),
  ]);
  return encrypted.toString('base64');
}

/**
 * 生成 32 位大写十六进制可信浏览器指纹（bfp）。
 */
export function generateBfp(): string {
  return crypto.randomBytes(16).toString('hex').toUpperCase();
}

export interface EncryptedBlob {
  v: 1;
  alg: 'aes-256-gcm';
  kdf: 'scrypt';
  salt: string;
  iv: string;
  tag: string;
  ciphertext: string;
}

export function encryptLocalBlob(plaintext: string, secret: string | Buffer): EncryptedBlob {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(secret, salt, 32, { N: 16384, r: 8, p: 1 });
  try {
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(LOCAL_BLOB_AAD);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return {
      v: 1,
      alg: 'aes-256-gcm',
      kdf: 'scrypt',
      salt: salt.toString('base64'),
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      ciphertext: encrypted.toString('base64'),
    };
  } finally {
    key.fill(0);
  }
}

export function decryptLocalBlob(blob: EncryptedBlob, secret: string | Buffer): string {
  if (
    !blob ||
    blob.v !== 1 ||
    blob.alg !== 'aes-256-gcm' ||
    blob.kdf !== 'scrypt' ||
    typeof blob.salt !== 'string' ||
    typeof blob.iv !== 'string' ||
    typeof blob.tag !== 'string' ||
    typeof blob.ciphertext !== 'string'
  ) {
    throw new AppError('config', '本地加密状态文件格式无效');
  }
  const salt = Buffer.from(blob.salt, 'base64');
  const iv = Buffer.from(blob.iv, 'base64');
  const tag = Buffer.from(blob.tag, 'base64');
  const ciphertext = Buffer.from(blob.ciphertext, 'base64');
  if (salt.length !== 16 || iv.length !== 12 || tag.length !== 16) {
    throw new AppError('config', '本地加密状态文件参数长度异常');
  }
  const key = crypto.scryptSync(secret, salt, 32, { N: 16384, r: 8, p: 1 });
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAAD(LOCAL_BLOB_AAD);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString('utf8');
  } catch (err) {
    throw new AppError(
      'config',
      '无法解密本地会话文件（密钥不匹配或文件已损坏）',
      {
        hint: '请检查 UESTC_CLI_KEY，或删除配置目录中的 session.enc.json 后重新登录',
        cause: err,
      }
    );
  } finally {
    key.fill(0);
  }
}

/**
 * 成电 WrdVPN（webvpn.uestc.edu.cn）AES-128-CFB 域名编码。
 */
export function encodeWrdVpnHost(host: string): string {
  const cipher = crypto.createCipheriv('aes-128-cfb', WRDF_VPN_KEY, WRDF_VPN_IV);
  const enc = Buffer.concat([cipher.update(host.toLowerCase(), 'utf8'), cipher.final()]);
  return WRDF_VPN_IV.toString('hex') + enc.toString('hex');
}

export function decodeWrdVpnHost(encodedHex: string): string {
  const clean = encodedHex.trim().toLowerCase();
  const ivHex = WRDF_VPN_IV.toString('hex');
  if (!clean.startsWith(ivHex) || clean.length <= ivHex.length || clean.length % 2 !== 0) {
    throw new AppError('input', '无效的 WebVPN 编码主机段');
  }
  const cipherHex = clean.slice(ivHex.length);
  if (!/^[0-9a-f]+$/.test(cipherHex)) {
    throw new AppError('input', '无效的 WebVPN 十六进制密文段');
  }
  const payload = Buffer.from(cipherHex, 'hex');
  const decipher = crypto.createDecipheriv('aes-128-cfb', WRDF_VPN_KEY, WRDF_VPN_IV);
  return Buffer.concat([decipher.update(payload), decipher.final()]).toString('utf8');
}

/**
 * 深澜校园网 SRUN 自定义字母表 Base64 编码。
 */
export function srunCustomBase64(data: Buffer): string {
  let out = '';
  const len = data.length;
  for (let i = 0; i < len; i += 3) {
    const b0 = data[i] ?? 0;
    const has1 = i + 1 < len;
    const has2 = i + 2 < len;
    const b1 = has1 ? (data[i + 1] ?? 0) : 0;
    const b2 = has2 ? (data[i + 2] ?? 0) : 0;

    const c0 = b0 >> 2;
    const c1 = ((b0 & 0x03) << 4) | (b1 >> 4);
    const c2 = ((b1 & 0x0f) << 2) | (b2 >> 6);
    const c3 = b2 & 0x3f;

    out += SRUN_BASE64_ALPHA[c0];
    out += SRUN_BASE64_ALPHA[c1];
    out += has1 ? SRUN_BASE64_ALPHA[c2] : '=';
    out += has2 ? SRUN_BASE64_ALPHA[c3] : '=';
  }
  return out;
}

export function srunHmacMd5(password: string, challenge: string): string {
  return crypto.createHmac('md5', challenge).update(password, 'utf8').digest('hex');
}

/**
 * 深澜校园网 SRUN XXTEA 用户信息编码（与 fumiama/go-nd-portal 逐字节对齐）。
 */
export function srunEncodeUserInfo(infoJson: string, challenge: string): string {
  const infoBytes = Buffer.from(infoJson, 'utf8');
  const chalBytes = Buffer.from(challenge, 'utf8');
  if (infoBytes.length === 0 || chalBytes.length === 0) {
    throw new AppError('service', '深澜校园网 challenge 或用户信息不能为空');
  }

  const paddedInfoLen =
    infoBytes.length % 4 === 0 ? infoBytes.length : infoBytes.length + (4 - (infoBytes.length % 4));
  const paddedInfo = Buffer.alloc(paddedInfoLen);
  infoBytes.copy(paddedInfo);

  const v: number[] = [];
  for (let i = 0; i < paddedInfoLen; i += 4) {
    v.push(paddedInfo.readUInt32LE(i));
  }
  v.push(infoBytes.length >>> 0);

  const alignedChalLen =
    chalBytes.length % 4 === 0 ? chalBytes.length : chalBytes.length + (4 - (chalBytes.length % 4));
  const keyLen = Math.max(16, alignedChalLen);
  const paddedKey = Buffer.alloc(keyLen);
  chalBytes.copy(paddedKey);
  const k: number[] = [];
  for (let i = 0; i < keyLen; i += 4) {
    k.push(paddedKey.readUInt32LE(i));
  }

  const n = v.length - 1;
  let z = v[n]! >>> 0;
  let d = 0;
  const delta = 0x9e3779b9;
  const rounds = 6 + Math.floor(52 / (n + 1));

  for (let q = 0; q < rounds; q++) {
    d = (d + delta) >>> 0;
    const e = (d >>> 2) & 3;
    for (let p = 0; p < n; p++) {
      const y = v[p + 1]! >>> 0;
      let m = ((z >>> 5) ^ ((y << 2) >>> 0)) >>> 0;
      m = (m + ((((y >>> 3) ^ ((z << 4) >>> 0)) ^ (d ^ y)) >>> 0)) >>> 0;
      m = (m + (((k[(p & 3) ^ e]! >>> 0) ^ z) >>> 0)) >>> 0;
      v[p] = ((v[p]! >>> 0) + m) >>> 0;
      z = v[p]!;
    }
    const y = v[0]! >>> 0;
    let m = ((z >>> 5) ^ ((y << 2) >>> 0)) >>> 0;
    m = (m + ((((y >>> 3) ^ ((z << 4) >>> 0)) ^ (d ^ y)) >>> 0)) >>> 0;
    m = (m + (((k[(n & 3) ^ e]! >>> 0) ^ z) >>> 0)) >>> 0;
    v[n] = ((v[n]! >>> 0) + m) >>> 0;
    z = v[n]!;
  }

  const out = Buffer.alloc(v.length * 4);
  for (let i = 0; i < v.length; i++) {
    out.writeUInt32LE(v[i]! >>> 0, i * 4);
  }
  return srunCustomBase64(out);
}

export function srunChecksum(
  challenge: string,
  usernameWithDomain: string,
  hmd5: string,
  acid: string,
  clientIp: string,
  encodedInfo: string
): string {
  const payload =
    challenge +
    usernameWithDomain +
    challenge +
    hmd5 +
    challenge +
    acid +
    challenge +
    clientIp +
    challenge +
    '200' +
    challenge +
    '1' +
    challenge +
    '{SRBX1}' +
    encodedInfo;
  return crypto.createHash('sha1').update(payload, 'utf8').digest('hex');
}
