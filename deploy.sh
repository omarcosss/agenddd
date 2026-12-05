#!/bin/sh
set -e

# 1. Back up the database
mkdir -p ../backups
docker exec agenddd-db pg_dump -U agenddd -Fc agenddd > ../backups/agenddd-$(date +%F-%H%M).dump

# 2. Get the changes and make the files readable
git pull --ff-only
chmod -R a+rX package.json pnpm-lock.yaml pnpm-workspace.yaml nest-cli.json tsconfig.json tsconfig.build.json src web

# 3. Keep the current images, to be able to go back
docker tag agenddd-api agenddd-api:previous
docker tag agenddd-web agenddd-web:previous

# 4. Build first: if this fails, the site stays up
docker build -t agenddd-api .
docker build -f web/Dockerfile -t agenddd-web .

# 5. Recreate the containers
docker rm -f agenddd-api agenddd-web
docker run -d --name agenddd-api --network agenddd --restart unless-stopped --env-file .env.production agenddd-api
docker run -d --name agenddd-web --network agenddd --restart unless-stopped -p 127.0.0.1:3010:3000 -e API_URL=http://agenddd-api:3001 agenddd-web