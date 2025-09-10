import axios from 'axios';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import FormData from 'form-data';
import { AuthService } from './auth.service';

interface QueuedUpload {
  screenshotPath: string;
  userId: string;
  timestamp: string;
  retryCount: number;
}

export class UploadService {
  private readonly apiBaseUrl = process.env.API_BASE_URL || 'https://api.zytrack.com';
  private readonly isDev = process.env.NODE_ENV === 'development' || process.argv.includes('--dev') || true; // Enable dev mode for testing
  private authService: AuthService;
  private uploadQueue: QueuedUpload[] = [];
  private queueFilePath: string;
  private isProcessingQueue: boolean = false;
  private apiCheckInterval: NodeJS.Timeout | null = null;

  constructor() {
    this.authService = new AuthService();
    this.queueFilePath = path.join(os.tmpdir(), 'zytrack-upload-queue.json');
    this.loadQueue();
    this.startApiMonitoring();
  }

  async upload(screenshotPath: string, userId: string): Promise<boolean> {
    try {
      console.log('📤 Starting upload for:', screenshotPath);

      // Check if file exists
      if (!fs.existsSync(screenshotPath)) {
        throw new Error(`Screenshot file not found: ${screenshotPath}`);
      }

      // Always use real API for upload
      console.log('📤 Using real API for upload');
      const token = await this.authService.getToken();
      
      if (!token) {
        console.log('❌ No authentication token available');
        this.addToQueue(screenshotPath, userId);
        return false;
      }
      
      const success = await this.uploadToRealApi(screenshotPath, userId, token);
      
      if (!success) {
        // Add to queue if upload failed
        console.log('📋 Adding to upload queue for later retry');
        this.addToQueue(screenshotPath, userId);
      }
      
      return success;
    } catch (error: any) {
      console.error('❌ Error uploading screenshot:', error.message);
      // Add to queue on error
      this.addToQueue(screenshotPath, userId);
      return false;
    }
  }

  private loadQueue(): void {
    try {
      if (fs.existsSync(this.queueFilePath)) {
        const data = fs.readFileSync(this.queueFilePath, 'utf8');
        this.uploadQueue = JSON.parse(data);
        console.log(`📋 Loaded ${this.uploadQueue.length} queued uploads`);
      }
    } catch (error) {
      console.error('Error loading upload queue:', error);
      this.uploadQueue = [];
    }
  }

  private saveQueue(): void {
    try {
      fs.writeFileSync(this.queueFilePath, JSON.stringify(this.uploadQueue, null, 2));
    } catch (error) {
      console.error('Error saving upload queue:', error);
    }
  }

  private addToQueue(screenshotPath: string, userId: string): void {
    const queueItem: QueuedUpload = {
      screenshotPath,
      userId,
      timestamp: new Date().toISOString(),
      retryCount: 0
    };
    
    this.uploadQueue.push(queueItem);
    this.saveQueue();
    console.log(`📋 Added to queue: ${path.basename(screenshotPath)} (Queue size: ${this.uploadQueue.length})`);
  }

  private startApiMonitoring(): void {
    // Check API status every 30 seconds
    this.apiCheckInterval = setInterval(async () => {
      if (this.uploadQueue.length > 0 && !this.isProcessingQueue) {
        const isOnline = await this.checkApiStatus();
        if (isOnline) {
          console.log('🌐 API is back online, processing queued uploads');
          await this.processQueue();
        }
      }
    }, 30000);
  }

  private async checkApiStatus(): Promise<boolean> {
    try {
      const response = await axios.get(`${this.apiBaseUrl}/health`, { timeout: 5000 });
      return response.status === 200;
    } catch (error) {
      // Try the upload endpoint as fallback
      try {
        await axios.head(`${this.apiBaseUrl}/api/screenshots/upload`, { timeout: 5000 });
        return true;
      } catch (fallbackError) {
        return false;
      }
    }
  }

  private async processQueue(): Promise<void> {
    if (this.isProcessingQueue || this.uploadQueue.length === 0) {
      return;
    }

    this.isProcessingQueue = true;
    console.log(`📋 Processing ${this.uploadQueue.length} queued uploads`);

    const itemsToRemove: number[] = [];

    for (let i = 0; i < this.uploadQueue.length; i++) {
      const item = this.uploadQueue[i];
      
      try {
        // Check if file still exists
        if (!fs.existsSync(item.screenshotPath)) {
          console.log(`📋 File no longer exists, removing from queue: ${item.screenshotPath}`);
          itemsToRemove.push(i);
          continue;
        }

        // Get current token for authenticated upload
        const token = await this.authService.getToken();
        if (!token) {
          console.log('❌ No authentication token available for queued upload');
          break; // Stop processing if no token available
        }

        // Try to upload with authentication
        const success = await this.uploadToRealApi(item.screenshotPath, item.userId, token);
        
        if (success) {
          console.log(`✅ Successfully uploaded queued item: ${path.basename(item.screenshotPath)}`);
          itemsToRemove.push(i);
        } else {
          // Increment retry count
          item.retryCount++;
          if (item.retryCount >= 5) {
            console.log(`❌ Max retries reached, removing from queue: ${item.screenshotPath}`);
            this.deleteFile(item.screenshotPath);
            itemsToRemove.push(i);
          }
        }
      } catch (error) {
        console.error(`❌ Error processing queued upload: ${item.screenshotPath}`, error);
        item.retryCount++;
        if (item.retryCount >= 5) {
          console.log(`❌ Max retries reached, removing from queue: ${item.screenshotPath}`);
          this.deleteFile(item.screenshotPath);
          itemsToRemove.push(i);
        }
      }

      // Small delay between uploads
      await new Promise(resolve => setTimeout(resolve, 1000));
    }

    // Remove processed items (in reverse order to maintain indices)
    for (let i = itemsToRemove.length - 1; i >= 0; i--) {
      this.uploadQueue.splice(itemsToRemove[i], 1);
    }

    this.saveQueue();
    this.isProcessingQueue = false;
    
    if (this.uploadQueue.length > 0) {
      console.log(`📋 ${this.uploadQueue.length} items remaining in queue`);
    } else {
      console.log('✅ Upload queue is now empty');
    }
  }

  public getQueueStatus(): { count: number; items: QueuedUpload[] } {
    return {
      count: this.uploadQueue.length,
      items: [...this.uploadQueue]
    };
  }

  public async forceProcessQueue(): Promise<void> {
    await this.processQueue();
  }

  private async uploadToRealApi(screenshotPath: string, userId: string, token: string): Promise<boolean> {
    // Create form data
    const formData = new FormData();
    formData.append('screenshot', fs.createReadStream(screenshotPath));
    formData.append('userId', userId);
    formData.append('timestamp', new Date().toISOString()); // Use ISO 8601 format

    // Upload to API
    const response = await axios.post(
      `${this.apiBaseUrl}/api/screenshots/upload`,
      formData,
      {
        headers: {
          ...formData.getHeaders(),
          'Authorization': `Bearer ${token}`
        },
        timeout: 30000 // 30 second timeout
      }
    );

    if (response.status === 200 || response.status === 201) {
      console.log('Screenshot uploaded successfully');
      
      // Clean up local file after successful upload
      this.deleteFile(screenshotPath);
      return true;
    }

    throw new Error(`Upload failed with status: ${response.status}`);
  }

  private async uploadToRealApiNoAuth(screenshotPath: string, userId: string): Promise<boolean> {
    try {
      console.log('📤 Uploading to real API without auth...');
      
      // Create form data
      const formData = new FormData();
      formData.append('screenshot', fs.createReadStream(screenshotPath));
      formData.append('userId', userId);
      formData.append('timestamp', new Date().toISOString()); // Use ISO 8601 format

      // Upload to API (no auth headers)
      const response = await axios.post(
        `${this.apiBaseUrl}/api/screenshots/upload`,
        formData,
        {
          headers: {
            ...formData.getHeaders()
          },
          timeout: 30000 // 30 second timeout
        }
      );

      if (response.status === 200 || response.status === 201) {
        console.log('✅ Screenshot uploaded successfully to real API');
        
        // Clean up local file after successful upload
        this.deleteFile(screenshotPath);
        return true;
      }

      throw new Error(`Upload failed with status: ${response.status}`);
    } catch (error: any) {
      console.error('❌ Real API upload failed:', error.message);
      if (error.response) {
        console.error('Response status:', error.response.status);
        console.error('Response data:', error.response.data);
      }
      throw error;
    }
  }

  private deleteFile(filePath: string): void {
    try {
      fs.unlinkSync(filePath);
    } catch (error) {
      console.error('Error deleting uploaded screenshot:', error);
    }
  }

  async uploadBatch(screenshotPaths: string[], userId: string): Promise<void> {
    for (const path of screenshotPaths) {
      await this.upload(path, userId);
      // Small delay between uploads to avoid overwhelming the server
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }
}
