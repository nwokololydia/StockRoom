import { Router, type Request } from 'express'
import type { PrismaClient } from '@prisma/client'
import { emitStockChanged } from './socket.js'

export function purchaseOrderRouter(prisma: PrismaClient) {
  const router = Router()

  async function companyOf(request: Request) {
    const { id } = (request as Request & { user: { id: string } }).user
    const staff = await prisma.staff.findUnique({ where: { id } })
    return staff?.companyId ?? null
  }

  const withOpen = <T extends { orderedQty: number; receivedQty: number }>(o: T) => ({
    ...o,
    openQty: o.orderedQty - o.receivedQty,
  })

  const isPositiveInt = (n: unknown): n is number =>
    typeof n === 'number' && Number.isInteger(n) && n > 0

  router.post('/', async (request, response, next) => {
    try {
      const { itemId, orderedQty } = request.body ?? {}
      if (typeof itemId !== 'string' || !isPositiveInt(orderedQty)) {
        response.status(400).json({ error: 'itemId and orderedQty are required' })
        return
      }
      const companyId = await companyOf(request)
      const item = companyId
        ? await prisma.item.findFirst({ where: { id: itemId, companyId } })
        : null
      if (!item) {
        response.status(404).json({ error: 'Item not found' })
        return
      }
      const order = await prisma.purchaseOrder.create({
        data: { itemId, orderedQty, companyId: item.companyId, siteId: item.siteId },
      })
      response.status(201).json(withOpen(order))
    } catch (error) {
      next(error)
    }
  })

  router.get('/', async (request, response, next) => {
    try {
      const companyId = await companyOf(request)
      const orders = companyId
        ? await prisma.purchaseOrder.findMany({
            where: { companyId },
            include: { item: { select: { sku: true, name: true, unit: true } } },
            orderBy: { createdAt: 'desc' },
          })
        : []
      response.json(orders.map(withOpen))
    } catch (error) {
      next(error)
    }
  })
  
  router.get('/:id', async (request, response, next) => {
    try {
      const companyId = await companyOf(request)
      const order = companyId
        ? await prisma.purchaseOrder.findFirst({
            where: { id: String(request.params.id), companyId },
          })
        : null
      if (!order) {
        response.status(404).json({ error: 'Purchase order not found' })
        return
      }
      response.json(withOpen(order))
    } catch (error) {
      next(error)
    }
  })

  router.post('/:id/receive', async (request, response, next) => {
    try {
      const quantity = request.body?.quantity
      if (!isPositiveInt(quantity)) {
        response.status(400).json({ error: 'quantity must be a positive integer' })
        return
      }
      const id = String(request.params.id)
      const companyId = await companyOf(request)

      const result = await prisma.$transaction(async (tx) => {
        const order = companyId
          ? await tx.purchaseOrder.findFirst({ where: { id, companyId } })
          : null
        if (!order) return 'NOT_FOUND' as const

        // check ani update ekach veli, mhanje over-receipt hot nahi
        const updated = await tx.purchaseOrder.updateMany({
          where: { id, receivedQty: { lte: order.orderedQty - quantity } },
          data: { receivedQty: { increment: quantity } },
        })
        if (updated.count === 0) return 'OVER' as const

        await tx.item.update({
          where: { id: order.itemId },
          data: { quantity: { increment: quantity } },
        })
        await tx.stockMovement.create({
          data: { itemId: order.itemId, quantity, type: 'RECEIPT' },
        })
        return tx.purchaseOrder.findUniqueOrThrow({ where: { id } })
            }, { maxWait: 15000, timeout: 20000 })

      if (result === 'NOT_FOUND') {
        response.status(404).json({ error: 'Purchase order not found' })
        return
      }
      if (result === 'OVER') {
        response.status(409).json({ error: 'Over-receipt is not allowed' })
        return
      }
      emitStockChanged(result.itemId)
      response.json(withOpen(result))
    } catch (error) {
      next(error)
    }
  })

  return router
}