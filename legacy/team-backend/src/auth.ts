import type { Request, Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'

export interface AuthenticatedRequest extends Request {
  user?: {
    userId: number
    companyId: number
  }
}

export function authenticateToken(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' })
  }

  const token = authHeader.split(' ')[1]
  const secret = process.env.JWT_SECRET

  if (!token || !secret) {
    return res.status(401).json({ error: 'Invalid authentication' })
  }

  try {
    const decoded = jwt.verify(token, secret)

    if (
      typeof decoded === 'string' ||
      typeof decoded.sub !== 'string' ||
      !Number.isInteger(decoded.companyId) ||
      !Number.isInteger(Number(decoded.sub)) ||
      Number(decoded.sub) <= 0 ||
      Number(decoded.companyId) <= 0
    ) {
      return res.status(401).json({ error: 'Invalid token' })
    }

 const authenticatedRequest = req as AuthenticatedRequest

authenticatedRequest.user = {
  userId: Number(decoded.sub),
  companyId: Number(decoded.companyId),
}
    next()
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' })
  }
}