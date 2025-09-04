#!/bin/bash

echo "🚀 Starting ZyTrack Electron with debug output..."
echo "📍 Current directory: $(pwd)"
echo "🔧 Node environment: ${NODE_ENV:-development}"

# Set development environment
export NODE_ENV=development

# Start the app and capture output
npm run dev 2>&1 | while IFS= read -r line; do
    echo "[$(date '+%H:%M:%S')] $line"
done
