import { Server as HttpServer } from 'http'
import { Server } from 'socket.io'

let io: Server | null = null

export function initSocket(server: HttpServer) {
  io = new Server(server, { cors: { origin: [process.env.FRONTEND_URL || 'http://localhost:5173', 'http://localhost:5173'] } })
  io.on('connection', (socket) => {
    socket.emit('test:event', { message: 'Socket.io working' })
  })
}

export function emitStockChanged(itemId: string | number) {
  io?.emit('stock:changed', { itemId })
}
