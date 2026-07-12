"use client";

import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface FullScreenLoaderProps {
  className?: string;
  label?: string;
}

export function FullScreenLoader({ className, label }: FullScreenLoaderProps) {
  return (
    <div
      className={cn(
        "flex min-h-screen flex-col items-center justify-center gap-3 bg-background",
        className,
      )}
    >
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
      {label && (
        <p className="text-sm text-muted-foreground">{label}</p>
      )}
    </div>
  );
}
