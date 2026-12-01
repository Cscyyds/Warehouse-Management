// 浏览器联调专用；不打开浏览器窗口，业务接口由测试拦截。
import { createServer } from 'vite'
const server = await createServer({ server: { host: '127.0.0.1', port: 3041, strictPort: true, open: false }, clearScreen: false })
await server.listen()
