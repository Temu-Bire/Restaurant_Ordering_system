import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ImageStorage } from './image-storage.interface.js';

/**
 * Cloudinary image storage implementation.
 * Reuses the existing Cloudinary integration configured via environment variables.
 */
@Injectable()
export class CloudinaryStorage implements ImageStorage {
  private readonly logger = new Logger(CloudinaryStorage.name);
  private readonly cloudName: string;
  private readonly apiKey: string;
  private readonly apiSecret: string;
  private readonly folder: string;

  constructor(private readonly config: ConfigService) {
    this.cloudName = config.get<string>('image.cloudinary.cloudName') ?? '';
    this.apiKey = config.get<string>('image.cloudinary.apiKey') ?? '';
    this.apiSecret = config.get<string>('image.cloudinary.apiSecret') ?? '';
    this.folder = config.get<string>('image.cloudinary.folder') ?? 'restaurant-ordering';
  }

  async upload(file: any, destination?: string): Promise<string> {
    if (!this.cloudName || !this.apiKey || !this.apiSecret) {
      throw new BadRequestException('Cloudinary is not configured');
    }

    // Dynamic import to avoid hard dependency on cloudinary package when not configured
    const { v2: cloudinary } = await import('cloudinary');

    cloudinary.config({
      cloud_name: this.cloudName,
      api_key: this.apiKey,
      api_secret: this.apiSecret,
    });

    const publicId = `${this.folder}/${destination ?? 'menu'}/${Date.now()}-${String(file.originalname).replace(/\s+/g, '_')}`;

    return new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { public_id: publicId, folder: this.folder },
        (error: any, uploadResult: any) => {
          if (error) {
            reject(new BadRequestException(`Image upload failed: ${error.message}`));
          } else {
            this.logger.debug(`Image uploaded to Cloudinary: ${uploadResult?.secure_url}`);
            resolve(uploadResult?.secure_url ?? uploadResult?.url ?? '');
          }
        },
      );
      stream.end(file.buffer);
    });
  }

  async delete(imagePath: string): Promise<void> {
    if (!imagePath) return;
    try {
      const { v2: cloudinary } = await import('cloudinary');
      cloudinary.config({
        cloud_name: this.cloudName,
        api_key: this.apiKey,
        api_secret: this.apiSecret,
      });
      const publicId = this.extractPublicId(imagePath);
      if (publicId) {
        await cloudinary.uploader.destroy(publicId);
      }
    } catch (err) {
      this.logger.debug(`Could not delete Cloudinary image ${imagePath}: ${String(err)}`);
    }
  }

  getUrl(imagePath: string): string | null {
    if (!imagePath) return null;
    if (imagePath.startsWith('http')) return imagePath;
    return imagePath;
  }

  private extractPublicId(url: string): string | null {
    try {
      const match = url.match(/\/v\d+\/(.+?)(?:\.\w+)?$/);
      return match ? match[1] : null;
    } catch {
      return null;
    }
  }
}