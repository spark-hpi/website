---
title: Spox sensor box
# Built over several weeks: the photos run from mid-May to early June 2026.
# `date` only sorts it. Fix both if you know better.
date: 2026-06-01
when: May–June 2026
location: HPI, Potsdam
kind: workshop
summary: Part two of the Smart Home series. We built the Spox, a sensor box on an ESP32-C6 with mmWave presence and air quality, and brought it into Home Assistant.
cover: spox-workshop
gallery: [spox-workshop-1, spox-workshop-2, spox-workshop-3, spox-workshop-4]
colorway: P14
links:
  - label: Spox on GitHub
    href: https://github.com/spark-hpi/spox
facts:
  - ESP32-C6 in our own 3D-printed case
  - Tracks up to 3 people by mmWave
  - Into Home Assistant with ESPHome
---

Part two of our Smart Home series, after How To Home Server. The Spox reads a
room's temperature, humidity, air pressure and air quality, tracks up to three
people across it with an LD2450 mmWave sensor, and shows it all on its own OLED
and in Home Assistant. It runs on ESPHome, so every sensor is a few lines of
YAML instead of hand-written firmware.

It is built on Alexander Kutschera's Smart Plants PCB, which he gave us for the
workshop. The firmware and the board files are in the Spox repository.
