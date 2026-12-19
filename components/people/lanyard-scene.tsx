"use client";

import { useEffect, useState } from "react";
import Lanyard from "./lanyard-official";
import { displayDate, displayPhone, initials, type DemoPerson } from "@/lib/demo/person";

interface LanyardSceneProps {
  person: DemoPerson;
  compact: boolean;
  fullSwing: boolean;
  flipped: boolean;
  onFlip: (flipped: boolean) => void;
  onReady: () => void;
  onFailure: () => void;
}
interface BadgeImages { front: HTMLCanvasElement; back: HTMLCanvasElement; strap: HTMLCanvasElement; color: string; ink: string }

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

async function badgeImages(person: DemoPerson, compact: boolean): Promise<BadgeImages> {
  const symbol = new Image();
  symbol.src = "/brand/symbol-ink.svg";
  const photo = person.imageKey ? new Image() : null;
  if (photo && person.imageKey) photo.src = person.imageKey;
  const tokens = getComputedStyle(document.documentElement);
  const color = tokens.getPropertyValue(`--imet-${person.color}`).trim();
  const ink = tokens.getPropertyValue("--imet-dark-ink").trim();
  const heading = tokens.getPropertyValue("--font-bricolage").trim() || "sans-serif";
  const body = tokens.getPropertyValue("--font-geist").trim() || "sans-serif";
  const [portrait] = await Promise.all([
    photo?.decode().then(() => photo).catch(() => null),
    symbol.decode(),
    document.fonts.load(`600 62px ${heading}`),
    document.fonts.load(`500 42px ${body}`),
  ]);
  const face = (back: boolean) => {
    const canvas = document.createElement("canvas");
    const scale = compact ? 0.75 : 1.5;
    canvas.width = 1024 * scale;
    canvas.height = 1440 * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Badge printing is unavailable");
    ctx.scale(scale, scale);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1024, 1440);
    ctx.fillStyle = ink;
    ctx.textBaseline = "top";
    const margin = 84;
    if (back) {
      ctx.font = `600 62px ${heading}`;
      const nameHeight = wrapText(ctx, person.name, margin, 200, 856, 72, 2);
      ctx.font = `600 32px ${body}`;
      ctx.fillText("How you know them", margin, 244 + nameHeight);
      ctx.font = `500 42px ${body}`;
      const memoryTop = 304 + nameHeight;
      const rtl = /[\u0600-\u06ff]/u.test(person.memory);
      ctx.direction = rtl ? "rtl" : "ltr";
      ctx.textAlign = rtl ? "right" : "left";
      wrapText(ctx, person.memory || "No memory saved yet.", rtl ? 940 : margin, memoryTop, 856, 60, 7);
      ctx.direction = "ltr";
      ctx.textAlign = "left";
      ctx.fillRect(margin, 986, 856, 2);
      ctx.font = `600 30px ${body}`;
      ctx.fillText("Where you met", margin, 1018);
      ctx.font = `500 36px ${body}`;
      wrapText(ctx, person.place || "Place not recorded", margin, 1066, 856, 46, 2);
      ctx.font = `500 32px ${body}`;
      const context = [person.metOn ? displayDate(person.metOn) : null, person.introducedBy ? `Through ${person.introducedBy}` : null].filter(Boolean).join(" · ");
      wrapText(ctx, context, margin, 1172, 856, 42, 2);
    } else {
      ctx.globalAlpha = 0.14;
      ctx.beginPath();
      ctx.roundRect(margin, 176, 856, 430, 75);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.textAlign = "center";
      if (portrait) {
        const targetX = margin;
        const targetY = 176;
        const targetWidth = 856;
        const targetHeight = 430;
        const sourceAspect = portrait.naturalWidth / portrait.naturalHeight;
        const targetAspect = targetWidth / targetHeight;
        const sourceWidth = sourceAspect > targetAspect ? portrait.naturalHeight * targetAspect : portrait.naturalWidth;
        const sourceHeight = sourceAspect > targetAspect ? portrait.naturalHeight : portrait.naturalWidth / targetAspect;
        const sourceX = (portrait.naturalWidth - sourceWidth) / 2;
        const sourceY = (portrait.naturalHeight - sourceHeight) / 2;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(targetX, targetY, targetWidth, targetHeight, 75);
        ctx.clip();
        ctx.drawImage(portrait, sourceX, sourceY, sourceWidth, sourceHeight, targetX, targetY, targetWidth, targetHeight);
        ctx.restore();
      } else {
        ctx.font = `600 132px ${heading}`;
        ctx.fillText(initials(person.name), 512, 326);
      }
      ctx.textAlign = "left";
      ctx.font = `700 80px ${heading}`;
      const height = wrapText(ctx, person.name, margin, 660, 856, 88, 3);
      ctx.font = `500 44px ${body}`;
      const roleHeight = person.role ? wrapText(ctx, person.role, margin, 690 + height, 856, 56, 2) : 0;
      ctx.font = `500 36px ${body}`;
      if (person.city) wrapText(ctx, person.city, margin, 720 + height + roleHeight, 856, 46, 1);
      if (person.phone) {
        ctx.font = `600 36px ${body}`;
        ctx.fillText(displayPhone(person.phone), margin, 1188);
      }
    }
    ctx.drawImage(symbol, margin, 1300, 70, 70);
    ctx.font = `600 38px ${heading}`;
    ctx.fillText("iMet", margin + 96, 1314);
    return canvas;
  };
  const strap = document.createElement("canvas");
  strap.width = 1024;
  strap.height = 192;
  const strapContext = strap.getContext("2d");
  if (!strapContext) throw new Error("Ribbon printing is unavailable");
  strapContext.fillStyle = ink;
  strapContext.fillRect(0, 0, 1024, 192);
  strapContext.fillStyle = tokens.getPropertyValue("--imet-paper").trim() || "#F7F6F2";
  strapContext.font = `600 72px ${heading}`;
  strapContext.textBaseline = "middle";
  strapContext.textAlign = "center";
  strapContext.fillText("iMet", 256, 100);
  strapContext.fillText("iMet", 768, 100);
  return { front: face(false), back: face(true), strap, color, ink };
}

export default function LanyardScene({ person, compact, fullSwing, flipped, onFlip, onReady, onFailure }: LanyardSceneProps) {
  const [images, setImages] = useState<BadgeImages | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    badgeImages(person, compact).then((result) => { if (active) setImages(result); }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [compact, person.name, person.role, person.city, person.phone, person.color, person.imageKey, person.memory, person.place, person.metOn, person.introducedBy]);
  useEffect(() => { if (error) onFailure(); }, [error, onFailure]);
  if (!images || error) return null;
  return <Lanyard frontImage={images.front} backImage={images.back} strapImage={images.strap} cardColor={images.color} strapColor={images.ink} finish="matte" cornerRadius={0.3} size={compact ? 0.68 : 0.82} strapLength={compact ? 0.42 : 0.08} fadeStrap={compact} fullSwing={fullSwing} intro={!compact} breeze={0} damping={0.65} flipped={flipped} onFlip={onFlip} onReady={onReady} onFailure={onFailure} />;
}
