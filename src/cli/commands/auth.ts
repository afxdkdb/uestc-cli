import type { UestcAuth } from '../../auth/idas.js';
import { AppError } from '../../core/errors.js';
import type { CampusLifeService } from '../../modules/life.js';
import { getBoolFlag, getIntFlag, getStringFlag } from '../args.js';
import { classifyReauthMethod } from '../../auth/reauth.js';
import { writeDiag } from '../../core/output.js';
import { readVerificationCode, resolvePasswordInput } from '../secret.js';

export interface AuthCommandDeps {
  auth: UestcAuth;
  life: CampusLifeService;
  secretCollector: string[];
}

export async function handleAuthCommand(
  subArgs: readonly string[],
  flags: Record<string, string | boolean>,
  deps: AuthCommandDeps
): Promise<unknown> {
  const action = subArgs[0];
  if (!action) {
    throw new AppError('input', '缺少 auth 子命令（login / login-wechat / mfa / whoami / logout / forget-local / doctor）');
  }

  if (action === 'login') {
    const username = getStringFlag(flags, 'username') ?? process.env.UESTC_USERNAME;
    if (!username) {
      throw new AppError('input', '缺少学号/工号，请传入 -u <学号> 或设置环境变量 UESTC_USERNAME');
    }
    const password = await resolvePasswordInput({
      ...(getStringFlag(flags, 'password') !== undefined
        ? { flagPassword: getStringFlag(flags, 'password')! }
        : {}),
      passwordStdin: getBoolFlag(flags, 'password-stdin'),
      secretCollector: deps.secretCollector,
    });
    const res = await deps.auth.loginWithPassword(username, password, {
      rememberPassword: getBoolFlag(flags, 'remember-password'),
      force: getBoolFlag(flags, 'force'),
    });
    return {
      authenticated: true,
      principal: res.principal,
      reusedSession: res.reusedSession,
      rememberedPassword: getBoolFlag(flags, 'remember-password'),
    };
  }

  if (action === 'login-wechat') {
    const isStart = getBoolFlag(flags, 'start');
    const isPoll = getBoolFlag(flags, 'poll');
    const waitSec = getIntFlag(flags, 'wait', 5, 300);

    if (isStart && isPoll) {
      throw new AppError('input', '--start 与 --poll 不能同时使用');
    }
    if (isStart) {
      const started = await deps.auth.startWechatLogin();
      return {
        status: 'qr_ready',
        mode: started.mode,
        qrUrl: started.qrUrl,
        qrAscii: started.qrAscii,
        nextStep: '请扫码确认后运行 `uestc auth login-wechat --poll`',
      };
    }
    if (isPoll) {
      if (waitSec !== undefined) {
        const pending = deps.auth.getState().pendingWechat;
        if (!pending) {
          throw new AppError('input', '当前没有待扫码的微信登录会话，请先执行 `uestc auth login-wechat --start`');
        }
        await deps.auth.pollWechatUntilDone(pending, waitSec);
        return {
          status: 'authenticated',
          ...(deps.auth.getPrincipal() ? { principal: deps.auth.getPrincipal() } : {}),
        };
      }
      return deps.auth.pollWechatOnceAndFinish();
    }
    return deps.auth.loginWithWechatInteractive(waitSec ?? 300);
  }

  if (action === 'mfa') {
    const mfaSub = subArgs[1];
    if (!mfaSub || mfaSub === 'list') {
      const ctx = deps.auth.getPendingReauth();
      return {
        currentType: Number.parseInt(ctx.reAuthType, 10),
        userId: ctx.reAuthUserId,
        createdAt: ctx.createdAt,
        methods: ctx.availableMethods,
      };
    }
    if (mfaSub === 'send') {
      const typeId = getIntFlag(flags, 'type', 1, 99);
      if (typeId === undefined) {
        throw new AppError('input', '请传入 --type <方式编号>（来源：uestc auth mfa list）');
      }
      return deps.auth.mfaSendCode(typeId);
    }
    if (mfaSub === 'verify') {
      const useWechat = getBoolFlag(flags, 'wechat');
      const trustDevice = getBoolFlag(flags, 'trust-device');
      const typeId = getIntFlag(flags, 'type', 1, 99);
      let code = getStringFlag(flags, 'code');
      const codeStdin = getBoolFlag(flags, 'code-stdin');
      if (codeStdin && (code !== undefined || getBoolFlag(flags,'password-stdin') || useWechat))
        throw new AppError('input', '请单独使用 --code-stdin 输入动态码');
      if (code !== undefined) writeDiag('命令行动态码可能留在历史记录中，建议使用隐藏输入或 --code-stdin');
      const waitSec = getIntFlag(flags, 'wait', 5, 300);

      const effectiveTypeId =
        typeId ??
        (!useWechat && deps.auth.getState().pendingReauth?.reAuthType
          ? Number.parseInt(deps.auth.getState().pendingReauth!.reAuthType, 10)
          : undefined);

      const dynamic = !!effectiveTypeId && classifyReauthMethod(effectiveTypeId) === 'dynamic_code';
      if (codeStdin && !dynamic) throw new AppError('input', '请指定学校提供的动态码验证方式');
      if (!useWechat && dynamic && code === undefined) {
        code = await readVerificationCode(codeStdin);
        deps.secretCollector.push(code);
      }
      let password: string | undefined;
      if (!useWechat && effectiveTypeId === 2) {
        password = await resolvePasswordInput({
          ...(getStringFlag(flags, 'password') !== undefined
            ? { flagPassword: getStringFlag(flags, 'password')! }
            : {}),
          passwordStdin: getBoolFlag(flags, 'password-stdin'),
          promptLabel: '请输入二次认证密码（不回显）：',
          secretCollector: deps.secretCollector,
        });
      }

      return deps.auth.mfaVerify({
        ...(typeId !== undefined ? { methodId: typeId } : {}),
        ...(code !== undefined ? { code } : {}),
        ...(password !== undefined ? { password } : {}),
        wechat: useWechat,
        trustDevice,
        ...(waitSec !== undefined ? { waitSec } : {}),
      });
    }
    throw new AppError('input', `未知 mfa 子命令：${mfaSub}（支持 list / send / verify）`);
  }

  if (action === 'whoami') {
    const checkOnline = getBoolFlag(flags, 'online');
    const onlineActive = checkOnline ? await deps.auth.isSessionActive() : undefined;
    if (onlineActive && !deps.auth.getPrincipal()) {
      // 微信免密登录后首次 --online 校验，静默通过融合门户回填学号主体
      try {
        await deps.life.getPortalUserInfo();
      } catch {
        // 静默忽略，不影响 whoami
      }
    }
    const state = deps.auth.getState();
    return {
      principal: state.principal ?? null,
      cookieCount: deps.auth.cookies.size(),
      hasCastgc: deps.auth.cookies.hasCookie('CASTGC', 'idas.uestc.edu.cn'),
      hasTrustedDeviceCookie: deps.auth.cookies.hasCookie(
        'MULTIFACTOR_BROWSER_FINGERPRINT',
        'idas.uestc.edu.cn'
      ),
      hasSavedPassword: Boolean(state.savedPassword),
      hasPendingReauth: Boolean(state.pendingReauth),
      hasPendingWechat: Boolean(state.pendingWechat),
      updatedAt: state.updatedAt,
      configDir: deps.auth.store.dir,
      ...(onlineActive !== undefined ? { onlineActive } : {}),
    };
  }

  if (action === 'forget-local') {
    // Desktop account removal is local. Signing out at the IdP could affect other devices.
    deps.auth.store.clearSession(false);
    return { cleared: true };
  }

  if (action === 'logout') {
    return deps.auth.logout(getBoolFlag(flags, 'forget-device'));
  }

  if (action === 'doctor') {
    return deps.life.runDoctor();
  }

  throw new AppError('input', `未知 auth 子命令：${action}`);
}
