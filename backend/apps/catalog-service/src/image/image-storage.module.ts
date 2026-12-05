import { Module, Global } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LocalFileStorage } from './local-file-storage.js';
import { CloudinaryStorage } from './cloudinary-storage.js';
import { ImageStorage, IMAGE_STORAGE } from './image-storage.interface.js';

@Global()
@Module({
  providers: [
    {
      provide: IMAGE_STORAGE,
      useFactory: (config: ConfigService): ImageStorage => {
        const storage = config.get<string>('image.storage') ?? 'local';
        if (storage === 'cloudinary') {
          return new CloudinaryStorage(config);
        }
        return new LocalFileStorage(config);
      },
      inject: [ConfigService],
    },
  ],
  exports: [IMAGE_STORAGE],
})
export class ImageStorageModule {}