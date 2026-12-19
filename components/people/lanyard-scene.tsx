"use client";

import { useEffect, useState } from "react";
import Lanyard from "./lanyard-official";
import { displayDate, displayPhone, initials, type DemoPerson } from "@/lib/demo/person";

interface LanyardSceneProps {
  person: DemoPerson;
  compact: boolean;
  flipped: boolean;
  onFlip: (flipped: boolean) => void;
  onReady: () => void;
  onFailure: () => void;
}
interface BadgeImages { front: string; back: string; strap: string; color: string; ink: string }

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
  let portrait: HTMLImageElement | null = null;
  if (person.imageKey) {
    const image = new Image();
    image.src = person.imageKey;
    try { await image.decode(); portrait = image; } catch { portrait = null; }
  }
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
      ctx.font = `600 60px ${heading}`;
      const nameHeight = wrapText(ctx, person.name, margin, 210, 848, 70, 2);
      ctx.font = `550 30px ${body}`;
      ctx.fillText("How you know them", margin, 250 + nameHeight);
      ctx.font = `400 40px ${body}`;
      const memoryTop = 310 + nameHeight;
      const rtl = /[\u0600-\u06ff]/u.test(person.memory);
      ctx.direction = rtl ? "rtl" : "ltr";
      ctx.textAlign = rtl ? "right" : "left";
      wrapText(ctx, person.memory || "No memory saved yet.", rtl ? 936 : margin, memoryTop, 848, 58, 7);
      ctx.direction = "ltr";
      ctx.textAlign = "left";
      ctx.fillRect(margin, 990, 848, 2);
      ctx.font = `550 29px ${body}`;
      ctx.fillText("Where you met", margin, 1020);
      ctx.font = `400 34px ${body}`;
      wrapText(ctx, person.place || "Place not recorded", margin, 1066, 848, 43, 2);
      ctx.font = `400 30px ${body}`;
      const context = [person.metOn ? displayDate(person.metOn) : null, person.introducedBy ? `Through ${person.introducedBy}` : null].filter(Boolean).join(" · ");
      wrapText(ctx, context, margin, 1170, 848, 40, 2);
    } else {
      ctx.globalAlpha = 0.12;
      ctx.beginPath();
      ctx.roundRect(margin, 180, 848, 430, 75);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.textAlign = "center";
      if (portrait) {
        const targetX = margin;
        const targetY = 180;
        const targetWidth = 848;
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
        ctx.font = `600 128px ${heading}`;
        ctx.fillText(initials(person.name), 512, 331);
      }
      ctx.textAlign = "left";
      ctx.font = `600 76px ${heading}`;
      const height = wrapText(ctx, person.name, margin, 670, 848, 84, 3);
      ctx.font = `400 41px ${body}`;
      const roleHeight = person.role ? wrapText(ctx, person.role, margin, 698 + height, 848, 52, 2) : 0;
      ctx.font = `400 34px ${body}`;
      if (person.city) wrapText(ctx, person.city, margin, 726 + height + roleHeight, 848, 44, 1);
      if (person.phone) {
        ctx.font = `550 34px ${body}`;
        ctx.fillText(displayPhone(person.phone), margin, 1190);
      }
    }
    ctx.drawImage(symbol, margin, 1300, 70, 70);
    ctx.font = `600 38px ${heading}`;
    ctx.fillText("iMet", margin + 96, 1314);
    return canvas.toDataURL("image/png");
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
  return { front: face(false), back: face(true), strap: strap.toDataURL("image/png"), color, ink };
}

export default function LanyardScene({ person, compact, flipped, onFlip, onReady, onFailure }: LanyardSceneProps) {
  const [images, setImages] = useState<BadgeImages | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    badgeImages(person).then((result) => { if (active) setImages(result); }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [person.name, person.role, person.city, person.phone, person.color, person.imageKey, person.memory, person.place, person.metOn, person.introducedBy]);
  useEffect(() => { if (error) onFailure(); }, [error, onFailure]);
  if (!images || error) return null;
  return <Lanyard frontImage={images.front} backImage={images.back} strapImage={images.strap} cardColor={images.color} strapColor={images.ink} finish="matte" cornerRadius={0.3} size={compact ? 0.62 : 0.76} strapLength={compact ? 0.28 : 0.08} breeze={0} damping={0.65} flipped={flipped} onFlip={onFlip} onReady={onReady} onFailure={onFailure} />;
}
