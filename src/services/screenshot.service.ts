const screenshot = require('screenshot-desktop');
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';
import { execSync } from 'child_process';

export class ScreenshotService {
  private readonly screenshotsDir: string;

  constructor() {
    this.screenshotsDir = path.join(os.tmpdir(), 'zytrack-screenshots');
    this.ensureDirectoryExists();
  }

  private ensureDirectoryExists(): void {
    if (!fs.existsSync(this.screenshotsDir)) {
      fs.mkdirSync(this.screenshotsDir, { recursive: true });
    }
  }

  async capture(): Promise<string | null> {
    try {
      const timestamp = Date.now();
      const filename = `screenshot-${timestamp}.jpg`; // Use JPG for smaller files
      const filePath = path.join(this.screenshotsDir, filename);

      // Capture screenshot with optimized settings for reasonable quality and file size
      const options: any = {
        filename: filePath,
        format: 'jpg',
        quality: 15,  // Default to 15% quality for good balance of size and readability
      };

      await screenshot(options);

      // Try additional compression if available
      try {
        const compressedPath = await this.postProcessCompress(filePath, timestamp);
        if (compressedPath) {
          const stats = fs.statSync(compressedPath);
          const fileSizeKB = Math.round(stats.size / 1024);
          console.log(`📸 Ultra-compressed screenshot: ${compressedPath} (${fileSizeKB} KB)`);
          return compressedPath;
        }
      } catch (compressionError) {
        console.log('Post-processing compression failed, using original');
      }
      
      const stats = fs.statSync(filePath);
      const fileSizeKB = Math.round(stats.size / 1024);
      console.log(`📸 Screenshot saved: ${filePath} (${fileSizeKB} KB)`);
      return filePath;
    } catch (error) {
      console.error('Error capturing screenshot:', error);
      return null;
    }
  }

  // Post-process compression for even smaller files
  private async postProcessCompress(originalPath: string, timestamp: number): Promise<string | null> {
    try {
      const compressedPath = path.join(this.screenshotsDir, `ultra-${timestamp}.jpg`);
      
      // Try using ImageMagick for aggressive compression + size reduction
      execSync(`convert "${originalPath}" -quality 3 -resize 75% "${compressedPath}"`, { stdio: 'ignore' });
      
      if (fs.existsSync(compressedPath)) {
        fs.unlinkSync(originalPath); // Remove original
        return compressedPath;
      }
    } catch (error) {
      // ImageMagick not available, try using sips (macOS native)
      try {
        const compressedPath = path.join(this.screenshotsDir, `sips-${timestamp}.jpg`);
        execSync(`sips -s format jpeg -s formatOptions 3 "${originalPath}" --out "${compressedPath}"`, { stdio: 'ignore' });
        
        if (fs.existsSync(compressedPath)) {
          fs.unlinkSync(originalPath); // Remove original
          return compressedPath;
        }
      } catch (sipsError) {
        console.log('No additional compression tools available');
      }
    }
    
    return null;
  }

  // Ultra-minimal capture for maximum space saving
  async captureMinimal(): Promise<string | null> {
    try {
      const timestamp = Date.now();
      const filename = `screenshot-${timestamp}.jpg`;
      const filePath = path.join(this.screenshotsDir, filename);

      // Ultra-aggressive settings for absolute minimum file size
      const options: any = {
        filename: filePath,
        format: 'jpg',
        quality: 5,  // Ultra-aggressive: 5% quality for maximum compression
      };

      await screenshot(options);
      
      const stats = fs.statSync(filePath);
      const fileSizeKB = Math.round(stats.size / 1024);
      console.log(`📸 Minimal screenshot saved: ${filePath} (${fileSizeKB} KB)`);
      return filePath;
    } catch (error) {
      console.error('Error capturing minimal screenshot:', error);
      return null;
    }
  }

  async captureActiveDisplay(): Promise<string | null> {
    try {
      const timestamp = Date.now();
      const filename = `screenshot-${timestamp}.jpg`; // Use JPG for smaller files
      const filePath = path.join(this.screenshotsDir, filename);

      // Get list of displays and capture the first one (primary)
      const displays = await screenshot.listDisplays();
      if (displays.length === 0) {
        throw new Error('No displays found');
      }

      // Capture screenshot with optimized settings for reasonable quality and file size
      const options: any = {
        filename: filePath,
        format: 'jpg',
        quality: 15,  // Default to 15% quality for good balance of size and readability
        screen: displays[0].id
      };

      await screenshot(options);
      
      const stats = fs.statSync(filePath);
      const fileSizeKB = Math.round(stats.size / 1024);
      console.log(`📸 Screenshot saved: ${filePath} (${fileSizeKB} KB)`);
      return filePath;
    } catch (error) {
      console.error('Error capturing screenshot:', error);
      return null;
    }
  }

  cleanupOldScreenshots(olderThanHours: number = 24): void {
    try {
      const files = fs.readdirSync(this.screenshotsDir);
      const cutoffTime = Date.now() - (olderThanHours * 60 * 60 * 1000);

      files.forEach((file: string) => {
        const filePath = path.join(this.screenshotsDir, file);
        const stats = fs.statSync(filePath);
        
        if (stats.mtimeMs < cutoffTime) {
          fs.unlinkSync(filePath);
          console.log(`Cleaned up old screenshot: ${file}`);
        }
      });
    } catch (error) {
      console.error('Error cleaning up screenshots:', error);
    }
  }

  deleteScreenshot(filePath: string): void {
    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
        console.log(`Screenshot deleted: ${filePath}`);
      }
    } catch (error) {
      console.error('Error deleting screenshot:', error);
    }
  }
}
