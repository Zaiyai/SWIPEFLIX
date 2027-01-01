"use client";

import { useTheme } from "@/theme/ThemeProvider";
import Image from "next/image";
import { ReactNode } from "react";

type HeaderProps = {
  leftActions?: ReactNode;
  rightActions?: ReactNode;
  fixed?: boolean;
};

export default function Header({
  leftActions,
  rightActions,
  fixed = true,
}: HeaderProps) {
  const { colors } = useTheme();

  return (
    <header
      className={
        fixed
          ? "fixed top-0 left-0 right-0 z-50 border-b backdrop-blur-md"
          : "z-50 border-b shrink-0"
      }
      style={{
        backgroundColor: `${colors.surface}CC`,
        borderBottomColor: `${colors.surfaceContainerHighest}66`,
      }}
    >
      <div className="h-16 w-full px-4 md:px-8 lg:px-14 flex items-center justify-between gap-6">
        <div className="flex items-center gap-2 min-w-0">
          {leftActions}
          <Image
            src="/logo/Horizontal Header.png"
            width={180}
            height={36}
            alt="SWIPEFLIX"
            className="w-[160px] h-8 lg:w-[180px] lg:h-9 object-contain shrink-0"
          />
        </div>
        {rightActions && (
          <div className="flex items-center gap-2 shrink-0">{rightActions}</div>
        )}
      </div>
    </header>
  );
}
