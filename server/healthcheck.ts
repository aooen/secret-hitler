import { normalizeBasePath } from './config'

const path = normalizeBasePath(process.env.BASE_PATH)
const result = await fetch(`http://127.0.0.1:${process.env.PORT || 3000}${path}/health`)
if (!result.ok) process.exit(1)
