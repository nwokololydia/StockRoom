import { Router } from 'express'
import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'

export function createAuthRouter(prisma: PrismaClient) {
  const router = Router()

  router.post('/login', async (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase()
    const password = req.body?.password

    if (!email || typeof password !== 'string' || !password) {
      return res.status(400).json({
        error: 'Email and password are required',
      })
    }

    try {
      const user = await prisma.user.findUnique({
        where: { email },
      })

      if (!user) {
        return res.status(401).json({
          error: 'Invalid email or password',
        })
      }

      const passwordMatches = await bcrypt.compare(
        password,
        user.passwordHash
      )

      if (!passwordMatches) {
        return res.status(401).json({
          error: 'Invalid email or password',
        })
      }

      const secret = process.env.JWT_SECRET

      if (!secret) {
        return res.status(500).json({
          error: 'Authentication is not configured',
        })
      }

      const token = jwt.sign(
        { companyId: user.companyId },
        secret,
        {
          subject: String(user.id),
          expiresIn: '1h',
        }
      )

      return res.status(200).json({
        message: 'Login successful',
        token,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          companyId: user.companyId,
        },
      })
    } catch (error) {
      console.error('Login error:', error)
      return res.status(500).json({
        error: 'Login failed',
      })
    }
  })

  return router
}