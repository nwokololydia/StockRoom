import { authenticateToken, AuthenticatedRequest } from './auth.js'
import { Router } from 'express'
import { Prisma, PrismaClient } from '@prisma/client'

const isId = (v: unknown): v is number =>
  Number.isInteger(v) && (v as number) > 0

export function createMovementsRouter(prisma: PrismaClient) {
  const router = Router()

  // Create movement
  router.post('/', authenticateToken, async (req, res) => {
    const { siteId, variantId, quantity } = req.body ?? {}

    const authenticatedUser = (req as AuthenticatedRequest).user!
    const companyId = authenticatedUser.companyId
    const actor = `user:${authenticatedUser.userId}`

    if (!isId(companyId) || !isId(siteId) || !isId(variantId)) {
      return res.status(400).json({
        error: 'siteId and variantId are required',
      })
    }

    if (
      typeof quantity !== 'number' ||
      !Number.isFinite(quantity) ||
      quantity === 0
    ) {
      return res.status(400).json({
        error: 'quantity must be a non-zero number',
      })
    }

    try {
      // Verify that site and variant belong to authenticated company
      const [site, variant] = await Promise.all([
        prisma.site.findFirst({
          where: {
            id: siteId,
            companyId,
          },
          select: { id: true },
        }),

        prisma.itemVariant.findFirst({
          where: {
            id: variantId,
            companyId,
          },
          select: { id: true },
        }),
      ])

      if (!site || !variant) {
        return res.status(404).json({
          error: 'site or variant not found',
        })
      }

      const movement = await prisma.movement.create({
        data: {
          companyId,
          siteId,
          variantId,
          quantity,
          actor,
        },
      })

      return res.status(201).json(movement)
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      ) {
        return res.status(400).json({
          error: 'site or variant not found in this company',
        })
      }

      console.error(error)

      return res.status(500).json({
        error: 'could not save movement',
      })
    }
  })

  // Read stock
  router.get('/stock', authenticateToken, async (req, res) => {
    const companyId = (req as AuthenticatedRequest).user!.companyId

    const siteId = Number(req.query.siteId)
    const variantId = Number(req.query.variantId)

    if (!isId(siteId) || !isId(variantId)) {
      return res.status(400).json({
        error: 'siteId and variantId are required',
      })
    }

    try {
      // Verify both records belong to authenticated company
      const [site, variant] = await Promise.all([
        prisma.site.findFirst({
          where: {
            id: siteId,
            companyId,
          },
          select: { id: true },
        }),

        prisma.itemVariant.findFirst({
          where: {
            id: variantId,
            companyId,
          },
          select: { id: true },
        }),
      ])

      if (!site || !variant) {
        return res.status(404).json({
          error: 'stock not found',
        })
      }

      // Calculate stock only for authenticated company
      const result = await prisma.movement.aggregate({
        where: {
          companyId,
          siteId,
          variantId,
        },
        _sum: {
          quantity: true,
        },
      })

      return res.json({
        stockOnHand: Number(result._sum.quantity ?? 0),
      })
    } catch (error) {
      console.error(error)

      return res.status(500).json({
        error: 'could not read stock',
      })
    }
  })

  // Movements are append-only: update/delete not allowed
  router.all(['/', '/:id'], (req, res, next) => {
    if (!['PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      return next()
    }

    return res.status(405).json({
      error: 'movements are append-only',
    })
  })

  return router
}