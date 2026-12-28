import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'

import connectDB from './config/db.js'
import { configureLocalKaiwa } from './config/kaiwaLocal.js'
import initCloudinary from './config/cloudinary.js'
import route from "./routes/index.js";

dotenv.config()

if (!process.env.VERCEL) {
  try { await connectDB() } catch { process.exit(1) }
  await configureLocalKaiwa()
}
initCloudinary()

const app = express()

app.use(cors())
app.use(express.json())

if (process.env.VERCEL) {
  app.use(async (_req, res, next) => {
    try {
      await connectDB()
    } catch {
      return res.status(503).json({ success: false, message: 'Database unavailable' })
    }
    next()
  })
}

route(app)

const PORT = process.env.PORT || 6000

export default app

if (!process.env.VERCEL) app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`)
})
