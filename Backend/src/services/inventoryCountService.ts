import {
  CountStatus,
  StockMovementType,
  type PrismaClient,
} from '@prisma/client'

export type CreateInventoryCountInput = {
  itemId: string
  siteId: string
  countedQuantity: number
}

export class InventoryCountError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
  ) {
    super(message)
  }
}

export async function createInventoryCount(
  prisma: PrismaClient,
  input: CreateInventoryCountInput,
) {
  const item = await prisma.item.findUnique({
    where: { id: input.itemId },
    select: {
      quantity: true,
      siteId: true,
    },
  })

  if (!item) {
    throw new InventoryCountError('Item not found', 404)
  }

  if (item.siteId !== input.siteId) {
    throw new InventoryCountError(
      'Item does not belong to the requested site',
      400,
    )
  }

  const status =
    input.countedQuantity === item.quantity
      ? CountStatus.MATCHED
      : CountStatus.PENDING

  return prisma.count.create({
    data: {
      itemId: input.itemId,
      siteId: input.siteId,
      countedQuantity: input.countedQuantity,
      systemQuantity: item.quantity,
      status,
    },
  })
}

export async function approveInventoryCount(
  prisma: PrismaClient,
  countId: string,
) {
  return prisma.$transaction(async (transaction) => {
    const count = await transaction.count.findUnique({
      where: { id: countId },
    })

    if (!count) {
      throw new InventoryCountError('Inventory count not found', 404)
    }

    if (count.status !== CountStatus.PENDING) {
      throw new InventoryCountError(
        'Only PENDING inventory counts can be approved',
        409,
      )
    }

    const quantityDelta = count.countedQuantity - count.systemQuantity

    const movement = await transaction.stockMovement.create({
      data: {
        itemId: count.itemId,
        siteId: count.siteId,
        countId: count.id,
        type: StockMovementType.ADJUSTMENT,
        quantityDelta,
      },
    })

    await transaction.item.update({
      where: { id: count.itemId },
      data: { quantity: count.countedQuantity },
    })

    const approvedCount = await transaction.count.update({
      where: { id: count.id },
      data: {
        status: CountStatus.APPROVED,
        approvedAt: new Date(),
      },
    })

    return {
      count: approvedCount,
      movement,
    }
  })
}
