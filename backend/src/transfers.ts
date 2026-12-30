import { Router, type Request, type Response } from 'express'
import type { Prisma, PrismaClient } from '@prisma/client'

export function transferRouter(prisma: PrismaClient) {
  const router = Router()

  async function companyOf(request: Request) {
    const { id } = (request as Request & { user: { id: string } }).user
    const staff = await prisma.staff.findUnique({ where: { id } })
    return staff?.companyId ?? null
  }

  const details = {
    item: { select: { sku: true, name: true, unit: true } },
    fromSite: { select: { name: true } },
    toSite: { select: { name: true } },
  }

  router.get('/', async (request, response, next) => {
    try {
      const companyId = await companyOf(request)
      const transfers = companyId
        ? await prisma.stockTransfer.findMany({
            where: { companyId },
            include: details,
            orderBy: { createdAt: 'desc' },
          })
        : []
      response.json(transfers)
    } catch (error) {
      next(error)
    }
  })

  router.get('/sites', async (request, response, next) => {
    try {
      const companyId = await companyOf(request)
      const sites = companyId
        ? await prisma.site.findMany({
            where: { companyId },
            select: { id: true, name: true },
            orderBy: { name: 'asc' },
          })
        : []
      response.json(sites)
    } catch (error) {
      next(error)
    }
  })

  // stock in transit = dispatched but not yet received
  router.get('/in-transit', async (request, response, next) => {
    try {
      const companyId = await companyOf(request)
      const rows = companyId
        ? await prisma.stockTransfer.findMany({
            where: { companyId, status: 'dispatched' },
            include: details,
          })
        : []
      const inTransit = rows.reduce((sum, row) => sum + row.quantity, 0)
      response.json({ inTransit, transfers: rows })
    } catch (error) {
      next(error)
    }
  })

  router.post('/', async (request, response, next) => {
    try {
      const { itemId, toSiteId, quantity } = request.body ?? {}
      if (
        typeof itemId !== 'string' ||
        typeof toSiteId !== 'string' ||
        !Number.isInteger(quantity) ||
        quantity <= 0
      ) {
        response.status(400).json({ error: 'itemId, toSiteId and quantity are required' })
        return
      }
      const companyId = await companyOf(request)
      const item = companyId
        ? await prisma.item.findFirst({ where: { id: itemId, companyId } })
        : null
      const toSite = companyId
        ? await prisma.site.findFirst({ where: { id: toSiteId, companyId } })
        : null
      if (!item || !toSite) {
        response.status(404).json({ error: 'Item or site not found' })
        return
      }
      if (item.siteId === toSite.id) {
        response.status(400).json({ error: 'Choose a different destination site' })
        return
      }
      const transfer = await prisma.stockTransfer.create({
        data: {
          companyId: item.companyId,
          itemId: item.id,
          fromSiteId: item.siteId,
          toSiteId: toSite.id,
          quantity,
        },
      })
      response.status(201).json(transfer)
    } catch (error) {
      next(error)
    }
  })

  class Rejected extends Error {}

  // allowed steps only: draft -> dispatched -> received
  async function move(
    request: Request,
    response: Response,
    from: 'draft' | 'dispatched',
    to: 'dispatched' | 'received',
    moveStock: (tx: Prisma.TransactionClient, id: string) => Promise<void>,
  ) {
    const id = String(request.params.id)
    const companyId = await companyOf(request)
    const found = companyId
      ? await prisma.stockTransfer.findFirst({ where: { id, companyId } })
      : null
    if (!found) {
      response.status(404).json({ error: 'Transfer not found' })
      return
    }
    try {
      const transfer = await prisma.$transaction(async (tx) => {
        const changed = await tx.stockTransfer.updateMany({
          where: { id, status: from },
          data: {
            status: to,
            ...(to === 'dispatched' ? { dispatchedAt: new Date() } : { receivedAt: new Date() }),
          },
        })
        if (changed.count === 0) {
          throw new Rejected(`Only a ${from} transfer can be ${to}`)
        }
        await moveStock(tx, id)
        return tx.stockTransfer.findUniqueOrThrow({ where: { id }, include: details })
      })
      response.json(transfer)
    } catch (error) {
      if (!(error instanceof Rejected)) throw error
      response.status(409).json({ error: error.message })
    }
  }

  router.post('/:id/dispatch', async (request, response, next) => {
    try {
      await move(request, response, 'draft', 'dispatched', async (tx, id) => {
        const t = await tx.stockTransfer.findUniqueOrThrow({ where: { id } })
        const taken = await tx.item.updateMany({
          where: { id: t.itemId, quantity: { gte: t.quantity } },
          data: { quantity: { decrement: t.quantity } },
        })
        if (taken.count === 0) throw new Rejected('Not enough stock')
      })
    } catch (error) {
      next(error)
    }
  })

  router.post('/:id/receive', async (request, response, next) => {
    try {
      await move(request, response, 'dispatched', 'received', async (tx, id) => {
        const t = await tx.stockTransfer.findUniqueOrThrow({ where: { id }, include: { item: true } })
        const { sku, name, unit, grade, companyId } = t.item
        await tx.item.upsert({
          where: { siteId_sku: { siteId: t.toSiteId, sku } },
          update: { quantity: { increment: t.quantity } },
          create: { sku, name, unit, grade, companyId, siteId: t.toSiteId, quantity: t.quantity },
        })
      })
    } catch (error) {
      next(error)
    }
  })

  return router
}
