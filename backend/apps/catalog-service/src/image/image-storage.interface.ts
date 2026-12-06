import { Inject, Injectable } from '@nestjs/common';
import 'multer';

/**
 * Image Storage Abstraction.
 * Services should depend on this interface, not a concrete provider.
 * Supports swapping between local disk and Cloudinary without changing
 * business logic.
 */
export interface ImageStorage {
  /**
   * Upload an image file and return the public URL/path.
   */
  upload(file: Express.Multer.File, destination?: string): Promise<string>;

  /**
   * Delete an image by its path/URL.
   */
  delete(imagePath: string): Promise<void>;

  /**
   * Get the public URL for a stored image path.
   */
  getUrl(imagePath: string): string | null;
}

export interface UploadResult {
  url: string;
  path: string;
}

/**
 * Injection token for ImageStorage.
 * Used because ImageStorage is an interface (type-only).
 */
export const IMAGE_STORAGE = 'IMAGE_STORAGE';