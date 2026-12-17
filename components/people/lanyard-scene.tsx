"use client";

import { useEffect, useState } from "react";
import Lanyard from "./lanyard-official";
import { initials, type DemoPerson } from "@/lib/demo/person";

interface LanyardSceneProps {
  person: DemoPerson;
  flipped: boolean;
  onFlip: (flipped: boolean) => void;
  onReady: () => void;
  onFailure: () => void;
}
interface BadgeImages { front: string; back: string; color: string; ink: string }

function wrapText(context: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, lineHeight: number, maxLines: number) {
  const words = text.trim().split(/\s+/u);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const parts = context.measureText(word).width > width ? Array.from(word) : [word];
    for (const part of parts) {
      const next = line ? `${line}${parts.length > 1 ? "" : " "}${part}` : part;
      if (context.measureText(next).width > width && line) { lines.push(line); line = part; }
      else line = next;
    }
  }
  if (line) lines.push(line);
  lines.slice(0, maxLines).forEach((value, index) => {
    let display = value;
    if (index === maxLines - 1 && lines.length > maxLines) {
      while (display && context.measureText(`${display}…`).width > width) display = display.slice(0, -1);
      display += "…";
    }
    context.fillText(display, x, y + index * lineHeight);
  });
  return Math.min(lines.length, maxLines) * lineHeight;
}

async function badgeImages(person: DemoPerson): Promise<BadgeImages> {
  await document.fonts.ready;
  const symbol = new Image();
  symbol.src = "/brand/symbol-ink.svg";
  await symbol.decode();
  const tokens = getComputedStyle(document.documentElement);
  const color = tokens.getPropertyValue(`--imet-${person.color}`).trim();
  const ink = tokens.getPropertyValue("--imet-dark-ink").trim();
  const heading = tokens.getPropertyValue("--font-bricolage").trim() || "sans-serif";
  const body = tokens.getPropertyValue("--font-geist").trim() || "sans-serif";
  const face = (back: boolean) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 1440;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Badge printing is unavailable");
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1024, 1440);
    ctx.fillStyle = ink;
    ctx.textBaseline = "top";
    const margin = 88;
    if (back) {
      ctx.font = `550 32px ${body}`;
      ctx.fillText("A memory worth keeping", margin, 220);
      ctx.font = `600 60px ${heading}`;
      const height = wrapText(ctx, person.name, margin, 290, 848, 70, 3);
      ctx.font = `400 43px ${body}`;
      wrapText(ctx, person.memory || "No memory saved yet.", margin, 340 + height, 848, 62, 7);
    } else {
      ctx.globalAlpha = 0.12;
      ctx.beginPath();
      ctx.arc(512, 445, 185, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.textAlign = "center";
      ctx.font = `600 136px ${heading}`;
      ctx.fillText(initials(person.name), 512, 374);
      ctx.textAlign = "left";
      ctx.font = `600 78px ${heading}`;
      const height = wrapText(ctx, person.name, margin, 710, 848, 88, 3);
      ctx.font = `400 43px ${body}`;
      const roleHeight = person.role ? wrapText(ctx, person.role, margin, 744 + height, 848, 56, 2) : 0;
      if (person.city) {
        ctx.font = `400 35px ${body}`;
        wrapText(ctx, person.city, margin, 774 + height + roleHeight, 848, 44, 1);
      }
    }
    ctx.drawImage(symbol, margin, 1270, 70, 70);
    ctx.font = `550 35px ${body}`;
    ctx.fillText("iMet · Demo", margin + 96, 1287);
    return canvas.toDataURL("image/png");
  };
  return { front: face(false), back: face(true), color, ink };
}

export default function LanyardScene({ person, flipped, onFlip, onReady, onFailure }: LanyardSceneProps) {
  const [images, setImages] = useState<BadgeImages | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    setImages(null);
    badgeImages(person).then((result) => { if (active) setImages(result); }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [person]);
  useEffect(() => { if (error) onFailure(); }, [error, onFailure]);
  if (!images || error) return null;
  return <Lanyard frontImage={images.front} backImage={images.back} cardColor={images.color} strapColor={images.ink} finish="matte" cornerRadius={0.3} size={0.62} strapLength={0.28} breeze={0} damping={0.65} flipped={flipped} onFlip={onFlip} onReady={onReady} onFailure={onFailure} />;
}
