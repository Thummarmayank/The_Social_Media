import multer from 'multer'
const supportedTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])
export default multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, supportedTypes.has(file.mimetype)),
})
