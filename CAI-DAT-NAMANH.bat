@echo off
REM NAMANH.OS - bam dup file nay de cai. Dung cho ca nguoi tai file ZIP tu GitHub:
REM no tai ban day du (bang git, de tu cap nhat duoc) ve %USERPROFILE%\namanh roi cai, khong dung ban ZIP nay.
title NAMANH.OS - cai dat
echo.
echo  Dang cai NAMANH.OS, vui long doi 5-10 phut. Windows hoi quyen thi bam Yes.
echo.
powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; irm https://raw.githubusercontent.com/tranhoainam14082001-ux/namanh-os/main/namanh/cai-namanh.ps1 | iex"
echo.
pause
