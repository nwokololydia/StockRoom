import { Router } from 'express'
import { Prisma, PrismaClient } from '@prisma/client'

const isId = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0

export function createMovementsRouter(prisma: PrismaClient) {
  const router = Router()

  router.post('/', async (req, res) => {
    const { companyId, siteId, variantId, quantity } = req.body ?? {}
    const actor = req.header('x-actor')?.trim()

    if (!actor) return res.status(401).json({ error: 'actor is required' })
    if (!isId(companyId) || !isId(siteId) || !isId(variantId)) {
      return res.status(400).json({ error: 'companyId, siteId, variantId are required' })
    }
    if (typeof quantity !== 'number' || !Number.isFinite(quantity) || quantity === 0) {
      return res.status(400).json({ error: 'quantity must be a non-zero number' })
    }

    try {
      const movement = await prisma.movement.create({
        data: { companyId, siteId, variantId, quantity, actor },
      })
      res.status(201).json(movement)
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
        return res.status(400).json({ error: 'site or variant not found in this company' })
      }
      console.error(error)
      res.status(500).json({ error: 'could not save movement' })
    }
  })

  router.get('/stock', async (req, res) => {
    const companyId = Number(req.query.companyId)
    const siteId = Number(req.query.siteId)
    const variantId = Number(req.query.variantId)
    if (!isId(companyId) || !isId(siteId) || !isId(variantId)) {
      return res.status(400).json({ error: 'companyId, siteId, variantId are required' })
    }

    try {
      const result = await prisma.movement.aggregate({
        where: { companyId, siteId, variantId },
        _sum: { quantity: true },
      })
      res.json({ stockOnHand: Number(result._sum.quantity ?? 0) })
    } catch (error) {
      console.error(error)
      res.status(500).json({ error: 'could not read stock' })
    }
  })

  // append-only: update/delete not allowed
  router.all(['/', '/:id'], (req, res, next) => {
    if (!['PUT', 'PATCH', 'DELETE'].includes(req.method)) return next()
    res.status(405).json({ error: 'movements are append-only' })
  })

  return router
}