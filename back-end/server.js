import 'dotenv/config'
import app from './app.js'
import { connectDb } from './db.js'

const port = process.env.PORT || 3000

connectDb()
    .then(() => {
        console.log('Connected to MongoDB')
        app.listen(port, '0.0.0.0', () => {
            console.log(`Server running on http://localhost:${port}`)
        })
    })
    .catch((err) => {
        console.error('Could not connect to MongoDB:', err.message)
        process.exit(1)
    })
