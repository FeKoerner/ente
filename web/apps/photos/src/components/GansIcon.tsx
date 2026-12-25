import type React from "react";

export const GansIcon: React.FC<{ size: number }> = ({ size }) => (
    <img
        src="/images/gans.svg"
        width={size}
        height={size}
        alt=""
        aria-hidden
        draggable={false}
        style={{ display: "block" }}
    />
);
