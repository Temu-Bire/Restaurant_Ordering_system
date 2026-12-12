export default () => ({
  port: parseInt(process.env.PORT ?? '3002', 10),
  databaseUrl: process.env.DATABASE_URL,
  corsOrigins: process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS
        .split(',')
        .map((origin) => origin.trim().replace(/\/+$/, ''))
        .filter(Boolean)
    : ['http://localhost:5173'],
  jwt: {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },
  appUrl: process.env.APP_URL || 'http://localhost:3012',
  orderServiceUrl: process.env.ORDER_SERVICE_URL || 'http://localhost:3014',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  rabbitmq: {
    url: process.env.RABBITMQ_URL ?? 'amqp://localhost:5672',
    exchange: 'catalog.events',
  },
  image: {
    storage: (process.env.IMAGE_STORAGE || 'local') as 'local' | 'cloudinary',
    uploadDir: process.env.IMAGE_UPLOAD_DIR || 'uploads/menu',
    maxFileSize: parseInt(process.env.IMAGE_MAX_FILE_SIZE ?? '5242880', 10), // 5 MB
    cloudinary: {
      cloudName: process.env.CLOUDINARY_CLOUD_NAME,
      apiKey: process.env.CLOUDINARY_API_KEY,
      apiSecret: process.env.CLOUDINARY_API_SECRET,
      folder: process.env.CLOUDINARY_FOLDER || 'restaurant-ordering',
    },
  },
});