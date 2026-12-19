"use client";

import Image from "next/image";
import { useState } from "react";
import { initials } from "@/lib/domain/person";
import { cx } from "@/utils/cx";

export function PersonPortrait({ name, imageUrl, className }: { name: string; imageUrl: string | null; className?: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  return <span aria-hidden="true" className={cx("person-initials", "person-portrait", className)}>
    {initials(name)}
    {imageUrl && failedUrl !== imageUrl && <Image src={imageUrl} alt="" fill sizes="(max-width: 640px) 50vw, 280px" unoptimized onError={() => setFailedUrl(imageUrl)} />}
  </span>;
}
