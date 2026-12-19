@echo off
cd /d "%~dp0"
node tools\connect.cjs
node server.cjs --lan
pause
