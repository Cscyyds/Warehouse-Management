import { createServer } from 'vite'
process.env.VITE_SENSITIVE_FIELDS_ENABLED = 'true'
const server = await createServer({ server: { host: '127.0.0.1', port: 3042, strictPort: true, open: false }, clearScreen: false })
await server.listen()
