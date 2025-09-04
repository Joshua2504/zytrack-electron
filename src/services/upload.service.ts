import axios from 'axios';
import * as fs from 'fs';
import FormData from 'form-data';
import { AuthService } from './auth.service';
import { MockApiService } from './mock-api.service';

export class UploadService {
  private readonly apiBaseUrl = process.env.API_BASE_URL || 'https://api.zytrack.com';
  private readonly isDev = process.env.NODE_ENV === 'development' || process.argv.includes('--dev');
  private authService: AuthService;
  private mockApi: MockApiService;

  constructor() {
    this.authService = new AuthService();
    this.mockApi = MockApiService.getInstance();
  }

  async upload(screenshotPath: string, userId: string): Promise<boolean> {
    try {
      const token = await this.authService.getToken();
      if (!token) {
        throw new Error('No authentication token available');
      }

      // Check if file exists
      if (!fs.existsSync(screenshotPath)) {
        throw new Error(`Screenshot file not found: ${screenshotPath}`);
      }

      if (this.isDev) {
        // Use mock API in development
        console.log('Using mock API for upload');
        const result = await this.mockApi.uploadScreenshot(screenshotPath, userId, token);
        if (result) {
          console.log('Screenshot uploaded successfully (mock)');
          this.deleteFile(screenshotPath);
          return true;
        }
        return false;
      } else {
        // Use real API in production
        return await this.uploadToRealApi(screenshotPath, userId, token);
      }
    } catch (error: any) {
      console.error('Error uploading screenshot:', error.message);
      
      // If authentication error, the token might be invalid
      if (error.response?.status === 401) {
        await this.authService.logout();
      }
      
      return false;
    }
  }

  private async uploadToRealApi(screenshotPath: string, userId: string, token: string): Promise<boolean> {
    // Create form data
    const formData = new FormData();
    formData.append('screenshot', fs.createReadStream(screenshotPath));
    formData.append('userId', userId);
    formData.append('timestamp', Date.now().toString());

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
