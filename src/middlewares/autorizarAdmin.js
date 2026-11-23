export default function autorizarAdmin(req, res, next) {
  if (req.usuario?.tipo?.toLowerCase() !== 'admin') {
    return res.status(403).json({ erro: 'Acesso restrito a administradores' });
  }

  return next();
}
