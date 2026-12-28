import mongoose from 'mongoose'

let pending
const connectDB = async () => {
  if (mongoose.connection.readyState === 1) return
  if (pending) return pending
  pending = openConnection().finally(() => { pending = undefined })
  return pending
}

async function openConnection() {
  try {
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 8000 })
    console.log('✅ MongoDB connected')
  } catch (error) {
    console.error(JSON.stringify({ event: 'mongo.connect.failed', type: error.name }))
    throw error
  }
}

export default connectDB

