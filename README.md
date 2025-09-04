# ZyTrack - Cross-Platform Screenshot Tracking App

A lightweight desktop application that runs in the background and captures screenshots at configurable intervals, uploading them to a secure API endpoint.

## Features

- **Cross-Platform**: Works on Windows, macOS, and Linux
- **Background Operation**: Runs silently in the system tray
- **Secure Authentication**: Login with email/password, tokens stored securely
- **Configurable Intervals**: Screenshot capture every 10s, 30s, 60s, or 300s
- **Auto-Updates**: Silent background updates
- **Lightweight**: Minimal resource usage

## Tech Stack

- **Electron** - Cross-platform desktop framework
- **TypeScript** - Type-safe development
- **screenshot-desktop** - Cross-platform screenshot capture
- **Axios** - HTTP client for API communication
- **Keytar** - Secure credential storage
- **electron-updater** - Auto-update functionality

## Installation

```bash
# Install dependencies
npm install

# Development
npm run dev

# Build
npm run build
npm start

# Package for distribution
npm run dist
```

## API Endpoints

The app expects the following API endpoints:

### Authentication
- `POST /auth/login` - Login with email/password
- `GET /auth/verify` - Verify token validity

### Screenshots
- `POST /api/screenshots/upload` - Upload screenshot (multipart/form-data)

## Environment Variables

- `API_BASE_URL` - Base URL for the API (default: https://api.zytrack.com)

## Usage

1. Run the application
2. Login with your credentials
3. Use the system tray menu to:
   - Start/Pause/Stop tracking
   - Configure screenshot interval
   - Logout

## File Structure

```
src/
├── main/           # Main Electron process
├── services/       # Business logic services
│   ├── auth.service.ts      # Authentication
│   ├── screenshot.service.ts # Screenshot capture
│   └── upload.service.ts    # API uploads
└── index.ts        # Application entry point
```

## Security

- User credentials are never stored locally
- Authentication tokens are stored securely using Keytar
- All API communication uses HTTPS
- Screenshots are deleted after successful upload

## Development

The application uses TypeScript and follows a service-oriented architecture for better maintainability and testing.
