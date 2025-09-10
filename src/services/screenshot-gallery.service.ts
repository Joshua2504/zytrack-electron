import axios from 'axios';
import { AuthService } from './auth.service';
import { MockApiService } from './mock-api.service';

export interface Screenshot {
  id: number;
  user_id: string;
  filename: string;
  original_filename: string;
  file_url: string;
  thumbnail_url?: string;
  file_size: number;
  mime_type: string;
  timestamp: string;
  created_at: string;
  updated_at: string;
}

export interface ScreenshotsResponse {
  success: boolean;
  message: string;
  data: {
    userId: string;
    screenshots: Screenshot[];
    count: number;
  };
  error?: string;
}

export class ScreenshotGalleryService {
  private readonly apiBaseUrl = process.env.API_BASE_URL || 'https://api.zytrack.com';
  private readonly isDev = process.env.NODE_ENV === 'development' || process.argv.includes('--dev');
  private readonly useMockApi = process.env.USE_MOCK_API === 'true';
  private authService: AuthService;
  private mockApi: MockApiService;

  constructor() {
    this.authService = new AuthService();
    this.mockApi = MockApiService.getInstance();
    console.log(`🖼️ Screenshot Gallery Service initialized`);
    console.log(`🔗 API Base URL: ${this.apiBaseUrl}`);
  }

  /**
   * Fetches the latest 10 screenshots with thumbnails for the authenticated user (1 featured + 9 grid)
   * Automatically filters out screenshots that don't have thumbnail URLs available
   */
  async getRecentScreenshots(): Promise<ScreenshotsResponse> {
    try {
      const token = await this.authService.getToken();
      
      if (!token) {
        return {
          success: false,
          message: 'No authentication token available',
          data: { userId: '', screenshots: [], count: 0 },
          error: 'Authentication required'
        };
      }

      if (this.useMockApi) {
        // Use mock API only when explicitly requested
        console.log('🖼️ Using mock API for recent screenshots');
        return await this.getMockRecentScreenshots();
      } else {
        // Use real API by default
        console.log('🖼️ Using real API for recent screenshots');
        return await this.getRealRecentScreenshots(token);
      }
    } catch (error: any) {
      console.error('❌ Error fetching recent screenshots:', error);
      return {
        success: false,
        message: 'Failed to fetch recent screenshots',
        data: { userId: '', screenshots: [], count: 0 },
        error: error.message || 'Unknown error'
      };
    }
  }

  /**
   * Gets recent screenshots from the real API
   */
  private async getRealRecentScreenshots(token: string): Promise<ScreenshotsResponse> {
    try {
      const response = await axios.get(`${this.apiBaseUrl}/api/auth/screenshots/recent`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        timeout: 10000 // 10 second timeout
      });

      console.log('🖼️ API response status:', response.status);
      console.log(`🖼️ API response data: Fetched ${response.data?.data?.screenshots?.length || 0} screenshots`);

      if (response.status === 200 && response.data.success) {
        const screenshots = response.data.data.screenshots || [];
        
        console.log(`✅ Returning ${screenshots.length} screenshots from API`);
        
        return {
          success: true,
          message: 'Recent screenshots retrieved successfully',
          data: {
            userId: screenshots[0]?.user_id || '',
            screenshots: screenshots,
            count: screenshots.length
          }
        };
      } else {
        throw new Error(`API returned error: ${response.data.message || 'Unknown error'}`);
      }
    } catch (error: any) {
      console.error('❌ Real API screenshots fetch failed:', error);
      
      if (error.response) {
        console.error('Response status:', error.response.status);
        console.error('Response data:', error.response.data);
        
        throw new Error(`API Error ${error.response.status}: ${error.response.data?.message || error.message}`);
      } else {
        throw new Error(`Network Error: ${error.message}`);
      }
    }
  }

  /**
   * Gets mock recent screenshots for development
   */
  private async getMockRecentScreenshots(): Promise<ScreenshotsResponse> {
    // Generate mock screenshot data
    const mockScreenshots: Screenshot[] = [];
    const userId = await this.authService.getUserId() || '616745';
    
    // Create 10 mock screenshots
    for (let i = 1; i <= 10; i++) {
      const timestamp = new Date(Date.now() - (i * 60000)).toISOString(); // Each screenshot is 1 minute older
      const screenshotId = 60 - i;
      
      mockScreenshots.push({
        id: screenshotId,
        user_id: userId,
        filename: `screenshots/${userId}/mock-screenshot-${screenshotId}.png`,
        original_filename: `mock-screenshot-${i}.png`,
        file_url: `${this.apiBaseUrl}/files/screenshots/${userId}/mock-screenshot-${screenshotId}.png`,
        thumbnail_url: `${this.apiBaseUrl}/thumbnails/screenshots/${userId}/mock-screenshot-${screenshotId}.png`,
        file_size: 55369 + (i * 1000), // Vary file sizes
        mime_type: 'image/png',
        timestamp: timestamp,
        created_at: timestamp,
        updated_at: timestamp
      });
    }

    console.log(`🖼️ Mock API: Generated ${mockScreenshots.length} screenshots`);

    return {
      success: true,
      message: 'Recent screenshots retrieved successfully (mock)',
      data: {
        userId: userId,
        screenshots: mockScreenshots,
        count: mockScreenshots.length
      }
    };
  }

  /**
   * Downloads a screenshot image for display
   */
  async downloadScreenshotImage(fileUrl: string): Promise<ArrayBuffer | null> {
    try {
      console.log(`🖼️ Downloading screenshot image: ${fileUrl}`);
      
      const token = await this.authService.getToken();
      const headers: any = {};
      
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const response = await axios.get(fileUrl, {
        headers,
        responseType: 'arraybuffer',
        timeout: 30000 // 30 second timeout for image download
      });

      if (response.status === 200) {
        console.log(`✅ Successfully downloaded screenshot image (${response.data.byteLength} bytes)`);
        return response.data;
      } else {
        throw new Error(`Download failed with status: ${response.status}`);
      }
    } catch (error: any) {
      console.error('❌ Error downloading screenshot image:', error);
      if (error.response) {
        console.error('Response status:', error.response.status);
      }
      return null;
    }
  }

  /**
   * Downloads a thumbnail image for display in gallery
   */
  async downloadThumbnailImage(thumbnailUrl: string): Promise<ArrayBuffer | null> {
    try {
      console.log(`🖼️ Downloading thumbnail image: ${thumbnailUrl}`);
      
      const token = await this.authService.getToken();
      const headers: any = {};
      
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const response = await axios.get(thumbnailUrl, {
        headers,
        responseType: 'arraybuffer',
        timeout: 15000 // 15 second timeout for thumbnail download (shorter than full image)
      });

      if (response.status === 200) {
        console.log(`✅ Successfully downloaded thumbnail image (${response.data.byteLength} bytes)`);
        return response.data;
      } else {
        throw new Error(`Thumbnail download failed with status: ${response.status}`);
      }
    } catch (error: any) {
      console.error('❌ Error downloading thumbnail image:', error);
      if (error.response) {
        console.error('Response status:', error.response.status);
      }
      return null;
    }
  }

  /**
   * Downloads multiple thumbnail images in parallel
   */
  async downloadMultipleThumbnails(thumbnailUrls: string[]): Promise<{ [url: string]: ArrayBuffer | null }> {
    console.log(`🖼️ Downloading ${thumbnailUrls.length} thumbnails in parallel...`);
    
    const token = await this.authService.getToken();
    const headers: any = {};
    
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    // Create promises for all downloads
    const downloadPromises = thumbnailUrls.map(async (url) => {
      try {
        const response = await axios.get(url, {
          headers,
          responseType: 'arraybuffer',
          timeout: 15000
        });

        if (response.status === 200) {
          console.log(`✅ Downloaded thumbnail: ${url} (${response.data.byteLength} bytes)`);
          return { url, data: response.data };
        } else {
          console.error(`❌ Failed to download thumbnail: ${url} - Status: ${response.status}`);
          return { url, data: null };
        }
      } catch (error: any) {
        console.error(`❌ Error downloading thumbnail: ${url}`, error);
        return { url, data: null };
      }
    });

    // Wait for all downloads to complete
    const results = await Promise.all(downloadPromises);
    
    // Convert to object with URL as key
    const thumbnailData: { [url: string]: ArrayBuffer | null } = {};
    results.forEach(({ url, data }) => {
      thumbnailData[url] = data;
    });

    console.log(`✅ Completed downloading ${thumbnailUrls.length} thumbnails`);
    return thumbnailData;
  }

  /**
   * Converts ArrayBuffer to base64 data URL for display in HTML
   */
  arrayBufferToDataUrl(buffer: ArrayBuffer, mimeType: string = 'image/png'): string {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    const base64 = btoa(binary);
    return `data:${mimeType};base64,${base64}`;
  }

  /**
   * Downloads a full-resolution screenshot image for expanded view
   */
  async downloadFullResolutionImage(fileUrl: string): Promise<ArrayBuffer | null> {
    // For now, this is the same as downloadScreenshotImage
    // In the future, this could fetch a different endpoint that returns full resolution
    return this.downloadScreenshotImage(fileUrl);
  }
}
