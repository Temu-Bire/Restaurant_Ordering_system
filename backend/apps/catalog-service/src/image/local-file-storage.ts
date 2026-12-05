import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { mkdirSync, unlink } from 'fs';
import { join } from 'path';
import { promisify } from 'util';
import { ImageStorage } from './image-storage.interface.js';

const unlinkAsync = promisify(unlink);

/**
 * Local disk image storage.
 * Stores files on the local filesystem and serves them via APP_URL.
 */
@Injectable()
export class LocalFileStorage implements ImageStorage {
  private readonly logger = new Logger(LocalFileStorage.name);
  private readonly uploadDir: string;
  private readonly appUrl: string;

  constructor(private readonly config: ConfigService) {
    const uploadDir = config.get<string>('image.uploadDir') ?? 'uploads/menu';
    this.uploadDir = join(process.cwd(), uploadDir);
    this.appUrl = config.get<string>('appUrl') ?? 'http://localhost:3002';
    mkdirSync(this.uploadDir, { recursive: true });
  }

  async upload(file: any, destination?: string): Promise<string> {
    const ext = this.extension(file.mimetype);
    if (!ext) {
      throw new BadRequestException('Use a PNG or JPG image');
    }
    const dir = destination ? join(this.uploadDir, destination) : this.uploadDir;
    mkdirSync(dir, { recursive: true });
    const filename = `${randomUUID()}${ext}`;
    const filepath = join(dir, filename);

    // Write file to disk
    await this.writeFile(filepath, file.buffer);

    const relativePath = `/uploads/menu/${destination ? destination + '/' : ''}${filename}`;
    this.logger.debug(`Image stored locally: ${relativePath}`);
    return relativePath;
  }

  async delete(imagePath: string): Promise<void> {
    if (!imagePath) return;
    try {
      const fullPath = join(process.cwd(), imagePath);
      await unlinkAsync(fullPath);
    } catch (err) {
      this.logger.debug(`Could not delete image file ${imagePath}: ${String(err)}`);
    }
  }

  getUrl(imagePath: string): string | null {
    if (!imagePath) return null;
    const base = this.appUrl.replace(/\/+$/, '');
    return `${base}${imagePath}`;
  }

  private extension(mimetype: string): string | null {
    const map: Record<string, string> = {
      'image/png': '.png',
      'image/jpeg': '.jpg',
      'image/jpg': '.jpg',
      'image/webp': '.webp',
    };
    return map[mimetype] ?? null;
  }

  private writeFile(path: string, data: Buffer): Promise<void> {
    return new Promise((resolve, reject) => {
      const fs = require('fs');
      fs.writeFile(path, data, (err: NodeJS.ErrnoException | null) =>
        err ? reject(err) : resolve(),
      );
    });
  }
}