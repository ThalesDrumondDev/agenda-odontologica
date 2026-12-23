import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { AppError } from '../errors';

export interface AuthPayload {
  sub: number;
  email: string;
  name: string;
  role: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthPayload;
    }
  }
}

export function createAuthMiddleware(jwtSecret: string) {
  return function requireAuth(req: Request, _res: Response, next: NextFunction): void {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      next(new AppError(401, 'Autenticação necessária.'));
      return;
    }

    const token = header.slice('Bearer '.length).trim();
    if (!token) {
      next(new AppError(401, 'Token de autenticação ausente.'));
      return;
    }

    try {
      const decoded = jwt.verify(token, jwtSecret) as unknown as AuthPayload;
      req.user = decoded;
      next();
    } catch {
      next(new AppError(401, 'Token inválido ou expirado.'));
    }
  };
}
