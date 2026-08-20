#!/bin/sh
set -e

echo "🚀 Checking and applying database migrations..."
npx prisma db push --skip-generate || true

echo "✨ Starting SkipQ Express API..."
exec npx tsx src/server.ts
