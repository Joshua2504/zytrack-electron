const screenshot = require('screenshot-desktop');
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';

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
      const filename = `screenshot-${timestamp}.png`;
      const filePath = path.join(this.screenshotsDir, filename);

      // Capture screenshot from all displays
      await screenshot({ filename: filePath, format: 'png' });
      
      console.log(`Screenshot saved: ${filePath}`);
      return filePath;
    } catch (error) {
      console.error('Error capturing screenshot:', error);
      return null;
    }
  }

  async captureActiveDisplay(): Promise<string | null> {
    try {
      const timestamp = Date.now();
      const filename = `screenshot-${timestamp}.png`;
      const filePath = path.join(this.screenshotsDir, filename);

      // Get list of displays and capture the first one (primary)
      const displays = await screenshot.listDisplays();
      if (displays.length === 0) {
        throw new Error('No displays found');
      }

      await screenshot({ 
        filename: filePath, 
        format: 'png',
        screen: displays[0].id 
      });
      
      console.log(`Screenshot saved: ${filePath}`);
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
