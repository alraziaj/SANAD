@echo off
REM Start Next dev without npm (avoids PowerShell npm.ps1 + skips extra Prisma work each start).
REM After changing prisma/schema.prisma, run prisma-generate.cmd once.
cd /d "%~dp0"

REM If the PC freezes from Node using too much RAM, uncomment the next line (try 2048 or 3072):
REM set NODE_OPTIONS=--max-old-space-size=3072

node node_modules\next\dist\bin\next dev
