import { Router, type RequestHandler, type Response } from 'express'
import { PrismaClient } from '@prisma/client'
import {
  approveInventoryCount,
  createInventoryCount,
  InventoryCountError,
} from '../services/inventoryCountService.js'

function sendInventoryCountError(
  response: Response,
  error: unknown,
  fallbackMessage: string,
) {
  if (error instanceof InventoryCountError) {
    response.status(error.statusCode).json({ error: error.message })
    return
  }

  console.error(fallbackMessage, error)
  response.status(500).json({ error: fallbackMessage })
}

export function createInventoryCountRouter(
  authenticate: RequestHandler,
  prisma: PrismaClient,
) {
  const router = Router()

  router.post('/', authenticate, async (request, response) => {
    const itemId =
      typeof request.body?.itemId === 'string'
        ? request.body.itemId.trim()
        : ''
    const siteId =
      typeof request.body?.siteId === 'string'
        ? request.body.siteId.trim()
        : ''
    const countedQuantity = request.body?.countedQuantity

    if (
      !itemId ||
      !siteId ||
      !Number.isInteger(countedQuantity) ||
      countedQuantity < 0
    ) {
      response.status(400).json({
        error:
          'itemId, siteId, and a non-negative integer countedQuantity are required',
      })
      return
    }

    try {
      const count = await createInventoryCount(prisma, {
        itemId,
        siteId,
        countedQuantity,
      })

      response.status(201).json(count)
    } catch (error) {
      sendInventoryCountError(
        response,
        error,
        'Unable to create inventory count',
      )
    }
  })

  router.post('/:id/approve', authenticate, async (request, response) => {
    const countId = request.params.id?.trim()

    if (!countId) {
      response.status(400).json({ error: 'Inventory count ID is required' })
      return
    }

    try {
      const result = await approveInventoryCount(prisma, countId)
      response.json(result)
    } catch (error) {
      sendInventoryCountError(
        response,
        error,
        'Unable to approve inventory count',
      )
    }
  })

  return router
}
