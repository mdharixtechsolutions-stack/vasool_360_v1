export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ ok: false, error: 'Authentication required' });
    }
    if (req.user.role === 'SuperAdmin' || allowedRoles.includes(req.user.role)) {
      return next();
    }
    return res.status(403).json({
      ok: false,
      error: `Access denied: requires ${allowedRoles.join(' or ')} role`,
    });
  };
}

export function requirePermission(moduleName, action = 'view') {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ ok: false, error: 'Authentication required' });
    }
    if (req.user.role === 'SuperAdmin') return next();
    const perms = req.user.permissions || {};
    if (perms.all === true) return next();
    const modPerms = perms[moduleName];
    if (modPerms && modPerms[action] === false) {
      return res.status(403).json({
        ok: false,
        error: `Permission denied: ${req.user.role} cannot ${action} in ${moduleName}`,
      });
    }
    return next();
  };
}
