"use client";

import { useRef, useState } from "react";
import { CircleCheckIcon, SparklesIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { type VariantProps, cva } from "class-variance-authority";

const pricingCardVariants = cva("rounded-[32px] w-full", {
    variants: {
        variant: {
            default: "",
            highlighted: "text-white",
        },
    },
    defaultVariants: {
        variant: "default",
    },
});

interface Props extends VariantProps<typeof pricingCardVariants> {
    badge?: string | null;
    price: number;
    features: string[];
    title: string | null;
    description?: string | null;
    priceSuffix?: string;
    className?: string;
    buttonText: string;
    onClick: () => void;
}

const TILT_MAX = 12;

export const PricingCard = ({
    variant,
    badge,
    price,
    features,
    title,
    description,
    priceSuffix,
    className,
    buttonText,
    onClick,
}: Props) => {
    const isHighlighted = variant === "highlighted";
    const cardRef = useRef<HTMLDivElement>(null);

    const [hovering, setHovering] = useState(false);
    const [btnHovering, setBtnHovering] = useState(false);
    const [tilt, setTilt] = useState({ rotateX: 0, rotateY: 0, pointerX: 50, pointerY: 50 });

    const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
        const el = cardRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const px = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
        const py = Math.min(Math.max((e.clientY - rect.top) / rect.height, 0), 1);

        setTilt({
            rotateX: (0.5 - py) * 2 * TILT_MAX,
            rotateY: (px - 0.5) * 2 * TILT_MAX,
            pointerX: px * 100,
            pointerY: py * 100,
        });
    };

    const handleMouseEnter = () => setHovering(true);

    const handleMouseLeave = () => {
        setHovering(false);
        setTilt({ rotateX: 0, rotateY: 0, pointerX: 50, pointerY: 50 });
    };

    const shadowX = -tilt.rotateY * 1.4;
    const shadowY = tilt.rotateX * 1.4 + (hovering ? 24 : 14);

    const baseBackground = isHighlighted
        ? "linear-gradient(135deg, #06281c 0%, #093c28 45%, #031510 100%)"
        : "linear-gradient(135deg, #ffffff 0%, #f4f7fb 50%, #e9eff8 100%)";

    const foilGradient = isHighlighted
        ? `linear-gradient(115deg,
            transparent 15%,
            rgba(52, 211, 153, 0.35) 32%,
            rgba(56, 189, 248, 0.35) 46%,
            rgba(250, 204, 21, 0.30) 58%,
            rgba(192, 132, 252, 0.32) 70%,
            transparent 85%)`
        : `linear-gradient(115deg,
            transparent 15%,
            rgba(99, 102, 241, 0.24) 32%,
            rgba(236, 72, 153, 0.22) 48%,
            rgba(34, 211, 238, 0.26) 62%,
            rgba(16, 185, 129, 0.22) 74%,
            transparent 86%)`;

    const glareGradient = `radial-gradient(circle at ${tilt.pointerX}% ${tilt.pointerY}%, ${
        isHighlighted ? "rgba(255,255,255,0.28)" : "rgba(255,255,255,0.75)"
    } 0%, rgba(255,255,255,0.06) 35%, transparent 65%)`;

    const sparklePattern = isHighlighted
        ? "radial-gradient(circle, rgba(255,255,255,0.22) 1px, transparent 1.5px)"
        : "radial-gradient(circle, rgba(99,102,241,0.16) 1px, transparent 1.5px)";

    const secondaryColor = isHighlighted ? "#cbd5e1" : "#475569";

    const iconStyle: React.CSSProperties = {
        width: "20px",
        height: "20px",
        fill: isHighlighted ? "#ffffff" : "#16a34a",
        color: isHighlighted ? "#052e16" : "#ffffff",
        flexShrink: 0,
    };

    const badgeStyle: React.CSSProperties = isHighlighted
        ? { background: "linear-gradient(90deg, #fde68a, #f5b797)", color: "#111827" }
        : { background: "rgba(16,185,129,0.16)", color: "#065f46" };

    const formattedPrice = Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        minimumFractionDigits: 0,
    }).format(price);

    return (
        <div
            className={cn("relative w-full min-w-[280px]", className)}
            style={{ perspective: "1100px" }}
        >
            <div
                ref={cardRef}
                onMouseMove={handleMouseMove}
                onMouseEnter={handleMouseEnter}
                onMouseLeave={handleMouseLeave}
                className={cn(
                    "relative rounded-[32px] p-[1.5px] transition-all duration-300 ease-out will-change-transform",
                    hovering ? "transition-transform duration-75" : "duration-500"
                )}
                style={{
                    borderRadius: "28px",
                    transform: `rotateX(${tilt.rotateX}deg) rotateY(${tilt.rotateY}deg) scale(${
                        hovering ? 1.03 : 1
                    })`,
                    transformStyle: "preserve-3d",
                    background: isHighlighted
                        ? "linear-gradient(135deg, rgba(52,211,153,0.8), rgba(250,204,21,0.55), rgba(56,189,248,0.65), rgba(16,185,129,0.8))"
                        : "linear-gradient(135deg, rgba(148,163,184,0.65), rgba(99,102,241,0.45), rgba(236,72,153,0.4), rgba(34,211,238,0.5))",
                    boxShadow: isHighlighted
                        ? `${shadowX}px ${shadowY}px 40px -12px rgba(16, 185, 129, ${
                              hovering ? 0.5 : 0.3
                          }), 0 8px 24px -8px rgba(0, 0, 0, 0.45)`
                        : `${shadowX}px ${shadowY}px 36px -14px rgba(79, 70, 229, ${
                              hovering ? 0.3 : 0.18
                          }), 0 6px 18px -6px rgba(15, 23, 42, 0.15)`,
                }}
            >
                {/* Inner card surface */}
                <div
                    className="relative overflow-hidden rounded-[26px] p-6 flex flex-col h-full"
                    style={{
                        borderRadius: "26px",
                        background: baseBackground,
                        color: isHighlighted ? "#f8fafc" : "#0f172a",
                    }}
                >
                    {/* Holographic foil shimmer layer */}
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
                        style={{
                            backgroundImage: foilGradient,
                            backgroundSize: "240% 240%",
                            backgroundPosition: `${tilt.pointerX}% ${tilt.pointerY}%`,
                            mixBlendMode: isHighlighted ? "screen" : "multiply",
                            opacity: hovering ? 0.95 : 0.5,
                        }}
                    />

                    {/* Subtle sparkle/dot prism texture */}
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
                        style={{
                            backgroundImage: sparklePattern,
                            backgroundSize: "14px 14px",
                            opacity: hovering ? 0.55 : 0.25,
                        }}
                    />

                    {/* Glossy cursor-tracking spotlight glare */}
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
                        style={{
                            background: glareGradient,
                            opacity: hovering ? 1 : 0,
                        }}
                    />

                    {/* Card Content */}
                    <div className="relative z-10 flex flex-col h-full">
                        {/* Header */}
                        <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                                <h6 className="font-semibold text-xl tracking-tight">
                                    {title}
                                </h6>
                                {badge ? (
                                    <Badge
                                        className="text-[11px] font-semibold px-2 py-0.5 rounded-full border-0 flex items-center gap-1 shadow-sm"
                                        style={badgeStyle}
                                    >
                                        {isHighlighted && <SparklesIcon className="size-3" />}
                                        {badge}
                                    </Badge>
                                ) : null}
                            </div>
                        </div>

                        {description ? (
                            <p
                                className="text-xs mt-1.5 leading-relaxed"
                                style={{ color: secondaryColor }}
                            >
                                {description}
                            </p>
                        ) : null}

                        {/* Price row (never overflows!) */}
                        <div className="mt-5 flex items-baseline gap-1">
                            <span className="text-4xl font-bold tracking-tight">
                                {formattedPrice}
                            </span>
                            <span
                                className="text-sm font-medium"
                                style={{ color: secondaryColor }}
                            >
                                {priceSuffix}
                            </span>
                        </div>

                        <div className="py-5">
                            <Separator
                                style={{
                                    background: isHighlighted
                                        ? "rgba(255,255,255,0.16)"
                                        : "rgba(15,23,42,0.10)",
                                }}
                            />
                        </div>

                        {/* CTA Button */}
                        <Button
                            className="w-full font-semibold shadow-md transition-all duration-150 hover:scale-[1.01]"
                            style={
                                isHighlighted
                                    ? {
                                          backgroundColor: btnHovering ? "#059669" : "#10b981",
                                          color: "#052e16",
                                      }
                                    : {
                                          backgroundColor: btnHovering ? "#e2e8f0" : "#f8fafc",
                                          color: "#000000",
                                          border: "1px solid rgba(15,23,42,0.18)",
                                      }
                            }
                            onMouseEnter={() => setBtnHovering(true)}
                            onMouseLeave={() => setBtnHovering(false)}
                            size="lg"
                            onClick={onClick}
                        >
                            {buttonText}
                        </Button>

                        {/* Features List */}
                        <div className="flex flex-col gap-y-3 mt-6">
                            <p
                                className="text-xs font-semibold uppercase tracking-wider"
                                style={{ color: secondaryColor }}
                            >
                                Features
                            </p>
                            <ul
                                className="flex flex-col gap-y-2.5 text-sm"
                                style={{ color: isHighlighted ? "#e2e8f0" : "#334155" }}
                            >
                                {features.map((feature, index) => (
                                    <li key={index} className="flex items-start gap-x-2.5">
                                        <CircleCheckIcon style={iconStyle} className="mt-0.5" />
                                        <span>{feature}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
