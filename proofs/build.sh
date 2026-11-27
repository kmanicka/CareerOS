#!/bin/sh
# Copies the probe page into the plugin folder (plugins only see their own files).
set -e
cd "$(dirname "$0")"
cp probe.html careeros-probe/probe.html
echo "copied probe.html -> careeros-probe/probe.html"
