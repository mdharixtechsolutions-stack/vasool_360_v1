export function isTimeWithinWindow(nowHHMM, fromHHMM, toHHMM) {
  if (!fromHHMM || !toHHMM) return true;
  if (fromHHMM <= toHHMM) {
    return nowHHMM >= fromHHMM && nowHHMM <= toHHMM;
  }
  return nowHHMM >= fromHHMM || nowHHMM <= toHHMM;
}

export function evaluateLoginWindow({ staff, roleTimeWindows = {}, superAdminOverride = false }) {
  const now = new Date();
  const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const roleWin = roleTimeWindows[staff.role] || {};
  const loginFrom = staff.loginFrom || staff.login_from || roleWin.loginFrom || '00:00';
  const loginTo = staff.loginTo || staff.login_to || roleWin.loginTo || '23:59';

  if (staff.role === 'SuperAdmin') {
    return { allowed: true, nowHHMM, loginFrom, loginTo, needsOverride: false };
  }

  const inWindow = isTimeWithinWindow(nowHHMM, loginFrom, loginTo);
  if (inWindow) {
    return { allowed: true, nowHHMM, loginFrom, loginTo, needsOverride: false };
  }

  if (superAdminOverride) {
    return { allowed: true, nowHHMM, loginFrom, loginTo, needsOverride: false, overridden: true };
  }

  return {
    allowed: false,
    nowHHMM,
    loginFrom,
    loginTo,
    needsOverride: true,
    error: `Login blocked outside permitted window (${loginFrom}–${loginTo}, current time ${nowHHMM}). SuperAdmin override required.`,
  };
}

export function loginWindowGuard(req, res, next) {
  if (!req.user || req.user.role === 'SuperAdmin') return next();
  const check = evaluateLoginWindow({ staff: req.user });
  if (!check.allowed) {
    return res.status(403).json({
      ok: false,
      code: 'OUTSIDE_LOGIN_WINDOW',
      error: check.error,
      needsOverride: true,
    });
  }
  return next();
}
