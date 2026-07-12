"use client";

import { Card, CardContent } from "@/components/ui/card";
import { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface ComingSoonProps {
  icon: LucideIcon;
  title: string;
  description: string;
  className?: string;
}

export function ComingSoon({
  icon: Icon,
  title,
  description,
  className,
}: ComingSoonProps) {
  return (
    <div className={cn("flex flex-1 items-center justify-center p-6", className)}>
      <Card className="w-full max-w-md border-dashed">
        <CardContent className="flex flex-col items-center gap-4 p-10 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Icon className="h-7 w-7" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-semibold text-foreground">{title}</h2>
            <p className="text-sm text-muted-foreground">{description}</p>
          </div>
          <span className="inline-flex items-center rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
            Coming soon
          </span>
        </CardContent>
      </Card>
    </div>
  );
}
