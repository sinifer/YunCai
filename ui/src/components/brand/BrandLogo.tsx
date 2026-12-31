import type { CSSProperties } from "react";

import logoUrl from "@/assets/logo-zhangben.png";
import { cn } from "@/lib/utils";

/**
 * 账本品牌记号：圆角蓝色底的账簿 logo（CoreCode 生成，透明底 PNG），
 * 直接按容器尺寸铺满即可。
 */
export function BrandMark({ className, style }: { className?: string; style?: CSSProperties }) {
    return (
        <img
            src={logoUrl}
            alt=""
            aria-hidden="true"
            draggable={false}
            className={cn("block shrink-0 object-contain select-none", className)}
            style={style}
        />
    );
}

/**
 * 品牌锁定（横向，控制台顶栏用）：裸标 + 双行字标——中文名取父级字色，
 * 英文名小号、宽字距、品牌蓝，与「图形记号 + 字标」的控制台口径一致。
 * 底色交给父级，组件只负责记号与字标的排版关系。
 */
export function BrandLockup({ markSize = 28, className }: { markSize?: number; className?: string }) {
    return (
        <span className={cn("flex items-center", className)} style={{ gap: Math.round(markSize * 0.36) }}>
            <BrandMark style={{ width: markSize, height: markSize }} />
            <span className="flex flex-col justify-center">
                <span className="text-[15px] leading-none font-bold tracking-[0.1em]">账本</span>
                <span className="-mr-[0.24em] mt-1 text-[8.5px] leading-none font-semibold tracking-[0.24em] text-(--brand)">
                    ZHANGBEN
                </span>
            </span>
        </span>
    );
}

/**
 * 品牌方块：账本 logo 自带圆角蓝底与白色账簿图形，按 size 渲染；
 * variant / radius 参数保留兼容旧调用。
 */
export function BrandLogo({
    size = 34,
    className,
}: {
    size?: number;
    variant?: "tile" | "bare";
    radius?: number;
    className?: string;
}) {
    return <BrandMark className={className} style={{ width: size, height: size }} />;
}
