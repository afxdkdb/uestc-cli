import { AppError } from './errors.js';
import { stripHtmlTags } from './html.js';
import type { SafeResponse } from './http.js';

// HTTP 202 alone establishes neither a completed read nor a verification requirement.
// Use only explicit instructions visible to a user, never execute or echo the response.
export function looksAntiBotChallenge(resp: SafeResponse): boolean {
  if (resp.status !== 202) return false;
  const body = resp.body.trimStart().slice(0, 8192);
  let text: string;
  if (body.startsWith('{') || body.startsWith('[')) {
    try {
      const data = JSON.parse(body);
      if (typeof data.message !== 'string') return false;
      text = data.message;
    } catch { return false; }
  } else {
    text = stripHtmlTags(body.replace(/<!--[\s\S]*?(?:-->|$)/g, ' '));
  }
  const prompt = text.trim().replace(/\s+/g, ' ');
  return /^(?:安全验证|人机验证|访问验证|验证码|verification required|security check)[。.!！:]?$/i.test(prompt) ||
    /(?:请(?:先)?(?:完成|进行|通过)|^需要(?:先)?(?:完成|进行|通过)?)(?:安全|人机|访问)?验证|请(?:输入|填写)验证码/.test(prompt.replace(/\s/g, '')) ||
    /\b(?:please verify (?:that )?you are (?:a )?human|please complete (?:the )?(?:security check|captcha))\b/i.test(prompt);
}

export function assertNotAntiBotChallenge(resp: SafeResponse, label: string): void {
  if (resp.status !== 202) return;
  const viaWebVpn = new URL(resp.url).hostname === 'webvpn.uestc.edu.cn';
  const source = '「' + label + '」' + (viaWebVpn ? 'WebVPN' : '直连');
  if (!looksAntiBotChallenge(resp)) {
    throw new AppError('service', source + '暂未返回完整数据（HTTP 202），本次请求已停止。请稍后再试。', {
      details: { status: 202 },
    });
  }
  throw new AppError('captcha', source + '收到安全验证提示（HTTP 202），请在学校官方页面完成验证后再试。', {
    hint: viaWebVpn
      ? '请打开 https://webvpn.uestc.edu.cn/ 核实访问权限，完成学校要求的验证后再试'
      : '请在学校官方页面核实访问权限并完成安全验证后再试',
    details: { status: 202 },
  });
}

// No challenge, pending response, HTTP error or unexpected origin may establish an identity.
export function assertAuthResponse(resp: SafeResponse, expectedBase?: string): void {
  assertNotAntiBotChallenge(resp, '身份认证');
  if (resp.status !== 200)
    throw new AppError('service', '身份认证未返回完整结果（HTTP ' + resp.status + '）');
  if (expectedBase && new URL(resp.url).origin !== new URL(expectedBase).origin)
    throw new AppError('security', '身份认证响应来源不符，已停止处理');
}
