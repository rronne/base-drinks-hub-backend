import jwt from 'jsonwebtoken';
import { User } from '../models/index.js';

export async function authMiddleware(req, res, next) {
  const header = req.headers.authorization;

  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({
      error: 'Token ausente'
    });
  }

  try {
    const token = header.split(' ')[1];

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    // Busca usuário atualizado no banco
    const user = await User.findById(decoded.id)
      .select('-password');

    if (!user) {
      return res.status(401).json({
        error: 'Usuário não encontrado'
      });
    }

    req.user = user;

    next();

  } catch (err) {
    return res.status(401).json({
      error: 'Token inválido'
    });
  }
}

export function adminOnly(req, res, next) {
  if (req.user.role !== 'admin') {
    return res.status(403).json({
      error: 'Acesso negado'
    });
  }

  next();
}